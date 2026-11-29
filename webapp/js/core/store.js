// Reactive app state + IndexedDB persistence.
import { bus } from './bus.js';

const DB_NAME = 'biscuit-web';
const DB_VERSION = 1;
const STORES = ['settings', 'devices', 'sessions', 'observations', 'captures', 'events'];

export const state = {
  capability: { bluetooth: false, geo: false, notifications: false, wakeLock: false, secure: false },
  connection: { status: 'disconnected', device: null, model: null, firmware: null, battery: null, detail: {} },
  device: { status: 0, battery: -1, temperatureC: null, wroomCpuMhz: null, c5CpuMhz: null, partitions: {}, ota: null },
  operation: { active: null, startedAt: null, counters: {}, } ,
  stats: { ap: 0, bt: 0, flock: 0, unique: 0, packets: 0 },
  session: { id: null, recording: false, mode: 'all', route: [], startedAt: null },
  settings: {
    theme: 'dark', mapStyle: 'system', fasterBle: false, diagnosticPills: false,
    themePills: false, distanceUnit: 'km', autoSave: true, confirmStop: true,
    wakeLock: true, notifications: false, authorized: false,
  },
  rememberedDevices: [],
  captures: [],
  sessions: [],
  terminal: [],           // in-memory ring of message objects
  terminalPaused: false,
  settingsLoaded: false,
};

export function setState(patch) {
  Object.assign(state, patch);
  bus.emit('state', state);
  bus.emit('render');
}

export function patch(path, value) {
  const parts = path.split('.');
  let obj = state;
  for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]] ??= {};
  obj[parts.at(-1)] = value;
  bus.emit('state', state);
}

// ---------------------------------------------------------------------------
// IndexedDB
// ---------------------------------------------------------------------------
class DB {
  constructor() { this.db = null; }

  async open() {
    if (this.db) return this.db;
    this.db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            const opts = { keyPath: 'id' };
            if (name === 'observations' || name === 'events') opts.autoIncrement = true;
            const store = db.createObjectStore(name, opts);
            if (name === 'observations') store.createIndex('sessionId', 'sessionId', { unique: false });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  async _tx(storeName, mode, fn) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      try { result = fn(store); }
      catch (err) { reject(err); return; }
      tx.oncomplete = () => resolve(result?.result ?? result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  put(store, value) { return this._tx(store, 'readwrite', s => s.put(value)); }
  add(store, value) { return this._tx(store, 'readwrite', s => s.add(value)); }
  get(store, key) { return this._tx(store, 'readonly', s => s.get(key)); }
  getAll(store) { return this._tx(store, 'readonly', s => s.getAll()); }
  delete(store, key) { return this._tx(store, 'readwrite', s => s.delete(key)); }
  clear(store) { return this._tx(store, 'readwrite', s => s.clear()); }

  async bySession(sessionId) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('observations', 'readonly');
      const idx = tx.objectStore('observations').index('sessionId');
      const req = idx.getAll(sessionId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
}

export const db = new DB();

export async function loadPersistent() {
  try {
    const [settings, devices, sessions, captures] = await Promise.all([
      db.get('settings', 'main'), db.getAll('devices'), db.getAll('sessions'), db.getAll('captures'),
    ]);
    if (settings) Object.assign(state.settings, settings.value || {});
    state.rememberedDevices = devices;
    state.sessions = sessions.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
    state.captures = captures;
  } catch (err) {
    console.warn('[store] load failed', err);
  }
  state.settingsLoaded = true;
  bus.emit('render');
}

export async function saveSettings() {
  try { await db.put('settings', { id: 'main', value: { ...state.settings } }); }
  catch (err) { console.warn('[store] saveSettings failed', err); }
}

export async function rememberDevice(device) {
  const existing = state.rememberedDevices.find(d => d.id === device.id) || {};
  const record = { ...existing, ...device, lastSeen: Date.now() };
  await db.put('devices', record);
  state.rememberedDevices = state.rememberedDevices.filter(d => d.id !== device.id).concat(record);
  bus.emit('render');
}

export async function forgetDevice(id) {
  await db.delete('devices', id);
  state.rememberedDevices = state.rememberedDevices.filter(d => d.id !== id);
  bus.emit('render');
}

export async function createSession(meta = {}) {
  const session = {
    id: `sess-${Date.now()}`,
    startedAt: Date.now(),
    mode: meta.mode || 'all',
    label: meta.label || '',
    status: 'recording',
    counts: { ap: 0, bt: 0, flock: 0, unique: 0 },
    route: [],
    ...meta,
  };
  await db.put('sessions', session);
  state.session = { id: session.id, recording: true, mode: session.mode, route: [], startedAt: session.startedAt };
  state.sessions = [session, ...state.sessions];
  bus.emit('render');
  return session;
}

export async function finishSession() {
  const id = state.session.id;
  if (!id) return null;
  const session = state.sessions.find(s => s.id === id);
  if (!session) return null;
  session.status = 'saved';
  session.endedAt = Date.now();
  session.route = state.session.route.slice();
  session.counts = { ...state.stats };
  await db.put('sessions', session);
  state.session.recording = false;
  bus.emit('render');
  return session;
}

export async function appendObservation(record) {
  if (!state.session.recording || !state.session.id) return;
  try { await db.add('observations', { ...record, sessionId: state.session.id }); }
  catch { /* quota or transient; keep streaming */ }
}

export async function appendRoute(point) {
  state.session.route.push(point);
}

export async function addCapture(record) {
  const cap = { id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now(), ...record };
  await db.put('captures', cap);
  state.captures = [cap, ...state.captures];
  bus.emit('render');
  return cap;
}

export async function logEvent(entry) {
  const e = { ts: Date.now(), ...entry };
  try {
    await db.add('events', e);
    const all = await db.getAll('events');
    if (all.length > 5000) await db.clear('events');
  } catch { /* non-critical */ }
}

export function terminalPush(msg) {
  if (msg.type === 'DATA' && state.terminalPaused) return;
  state.terminal.push(msg);
  if (state.terminal.length > 4000) state.terminal.splice(0, 500);
  bus.emit('terminal', msg);
}
