// Device session orchestration: command/RSP tracking, operation state,
// streaming DATA handling, time sync, status polling and reconnect resume.
import { bus } from './bus.js';
import { confirmDialog } from '../ui/confirm.js';
import { ble } from './ble.js';
import { frameCommand } from './protocol.js';
import { state, patch, rememberDevice, createSession, finishSession, appendObservation, appendRoute, addCapture, terminalPush, logEvent } from './store.js';

class PendingRSP {
  constructor(name, timeout = 8000) {
    this.name = name;
    this.promise = new Promise((resolve, reject) => {
      this.timer = setTimeout(() => reject(new Error(`No RSP for ${name}`)), timeout);
      this.resolve = resolve;
      this.reject = reject;
    });
  }
  settle(msg) { clearTimeout(this.timer); this.resolve(msg); }
}

export class DeviceSession {
  constructor() {
    this.pending = new Map();
    this.pollTimer = null;
    this.resumeCommand = null;
    this.lastStatus = null;
    this._wire();
  }

  _wire() {
    bus.on('line', msg => this._onLine(msg));
    bus.on('connection', info => {
      patch('connection.status', info.status);
      if (info.status === 'connected' && info.device) {
        patch('connection.device', info.device);
        rememberDevice({ id: info.device.id, name: info.device.name });
        this._startPolling();
        if (this.resumeCommand) {
          setTimeout(() => this._resume(), 400);
        }
      } else {
        this._stopPolling();
      }
    });
    bus.on('statusJson', json => this._onStatusJson(json));
    bus.on('deviceInfo', info => this._onDeviceInfo(info));
    bus.on('disconnected', () => {
      if (state.operation.active) {
        this.resumeCommand = { ...state.operation.active };
        bus.emit('toast', { text: 'Link dropped — operation will resume on reconnect.', kind: 'warn' });
      }
    });
  }

  // -------------------------------------------------------------------------
  // Connection lifecycle
  // -------------------------------------------------------------------------
  async chooseAndConnect() {
    const info = await ble.chooseDevice();
    await ble.connect();
    return info;
  }

  async connectRemembered(record) {
    // Browsers only allow a known device object via getDevices(); try that first.
    const known = await navigator.bluetooth?.getDevices?.().catch(() => []);
    const device = known?.find(d => d.id === record.id);
    if (device) return ble.connect(device);
    // Otherwise the user must pick it again from the chooser.
    return this.chooseAndConnect();
  }

  disconnect() { this.resumeCommand = null; ble.disconnect(); }

  _startPolling() {
    this._stopPolling();
    const interval = state.settings.diagnosticPills ? 5000 : 15000;
    this.pollTimer = setInterval(() => ble.readStatus(), interval);
  }
  _stopPolling() { if (this.pollTimer) clearInterval(this.pollTimer); this.pollTimer = null; }

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------
  async send(name, params = {}, opts = {}) {
    const line = opts.raw ?? frameCommand(name, params);
    const pending = new PendingRSP(name, opts.timeout ?? 8000);
    this.pending.set(name, pending);
    terminalPush({ type: 'SENT', subtype: '', payload: line.trimEnd(), raw: line.trimEnd(), ts: Date.now(), dir: 'out' });
    logEvent({ dir: 'out', line: line.trimEnd() });
    await ble.write(line);
    try { return await pending.promise; }
    finally { this.pending.delete(name); }
  }

  raw(line) {
    return ble.write(line).catch(err => {
      bus.emit('toast', { text: 'Not connected — pair a Biscuit device first.', kind: 'warn' });
      throw err;
    });
  }

  // -------------------------------------------------------------------------
  // Operations
  // -------------------------------------------------------------------------
  async startOperation(spec) {
    if (state.operation.active) {
      bus.emit('toast', { text: 'An operation is already running.', kind: 'warn' });
      return false;
    }
    const op = {
      id: `op-${Date.now()}`,
      label: spec.label || spec.cmd,
      cmd: spec.cmd,
      params: spec.params || {},
      mode: spec.mode || null,
      startedAt: Date.now(),
      counters: {},
    };
    // Reset view counters.
    patch('stats', { ap: 0, bt: 0, flock: 0, unique: 0, packets: 0 });
    patch('operation', { active: op, startedAt: op.startedAt, counters: {} });

    if (spec.cmd.startsWith('wardrive') || spec.cmd === 'btwardrive' || spec.cmd === 'flockwardrive' || spec.cmd === 'btflockwardrive') {
      await createSession({ mode: spec.mode || spec.cmd });
    }

    try {
      await this.send(spec.cmd, spec.params || {});
      bus.emit('toast', { text: `Started ${op.label}`, kind: 'info' });
      return true;
    } catch (err) {
      patch('operation.active', null);
      bus.emit('toast', { text: err.message, kind: 'err' });
      return false;
    }
  }

  async stop() {
    const op = state.operation.active;
    if (!op) return;
    if (state.settings.confirmStop && op.mode?.startsWith('wardrive')) {
      const ok = await confirmDialog({
        title: 'Stop wardrive?',
        body: 'The current session will be saved and no more observations will be recorded.',
        confirmLabel: 'Stop & save',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await this.send('stopscan');
      await finishSession();
      patch('operation.active', null);
      this.resumeCommand = null;
      bus.emit('toast', { text: 'Operation stopped', kind: 'info' });
    } catch (err) {
      bus.emit('toast', { text: err.message, kind: 'err' });
    }
  }

  async _resume() {
    const cmd = this.resumeCommand;
    if (!cmd) return;
    this.resumeCommand = null;
    bus.emit('toast', { text: 'Resuming operation after reconnect…', kind: 'info' });
    try { await this.send(cmd.cmd, cmd.params || {}); }
    catch (err) { bus.emit('toast', { text: `Resume failed: ${err.message}`, kind: 'err' }); }
  }

  // -------------------------------------------------------------------------
  // Inbound handling
  // -------------------------------------------------------------------------
  _onLine(msg) {
    terminalPush({ ...msg, dir: 'in' });
    logEvent({ dir: 'in', line: msg.raw });

    if (msg.type === 'RSP') {
      const p = this.pending.get(msg.cmd) || this.pending.get(msg.subtype);
      if (p) p.settle(msg);
      return;
    }
    if (msg.type === 'STATUS') {
      patch('device.status', msg.code);
      if (msg.code === 1 && state.operation.active) {
        // Natural completion — keep the session saved, clear the op.
        finishSession().catch(() => {});
        patch('operation.active', null);
      }
      bus.emit('status', msg);
      return;
    }
    if (msg.type === 'ERROR') {
      bus.emit('toast', { text: `ERROR: ${msg.payload}`, kind: 'err' });
      return;
    }
    if (msg.type === 'TIME' && /REQUEST/i.test(msg.subtype + msg.payload)) {
      const iso = new Date().toISOString();
      const offset = -new Date().getTimezoneOffset();
      const sign = offset >= 0 ? '+' : '-';
      const hh = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
      const mm = String(Math.abs(offset) % 60).padStart(2, '0');
      const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
      ble.write(`TIME:SYNC:${local}${sign}${hh}:${mm}\n`).catch(() => {});
      return;
    }
    if (msg.type === 'OTA' && msg.subtype === 'STATUS') {
      bus.emit('ota', { stage: msg.payload, raw: msg.raw });
      return;
    }
    if (msg.type === 'DATA' && msg.record) this._onData(msg.record);
  }

  _onData(r) {
    const s = state.stats;
    switch (r.type) {
      case 'AP': case 'NODEAP': s.ap++; break;
      case 'BT': case 'NODEBT': s.bt++; break;
      case 'FLOCK': case 'FLOCKSIG': s.flock++; break;
      case 'STATS': s.packets = r.beacons || 0; break;
      case 'ATTACK': patch('operation.counters', { attack: r }); break;
      case 'CRED':
        addCapture({ portal: r.portal, email: r.email, password: r.password }).catch(() => {});
        bus.emit('toast', { text: `New capture: ${r.email}`, kind: 'info' });
        break;
      default: break;
    }
    // Unique MAC/BSSID approximation for live counters.
    if (r.bssid || r.mac) s.unique++;
    bus.emit('record', r);
    appendObservation(r).catch(() => {});

    if (state.session.recording && (r.type === 'AP' || r.type === 'NODEAP' || r.type === 'BT' || r.type === 'NODEBT' || r.type === 'FLOCK')) {
      const pos = state.geoLast;
      if (pos) appendRoute({ lat: pos.lat, lon: pos.lon, ts: r.ts, type: r.type, mac: r.mac || r.bssid });
    }
  }

  _onStatusJson(json) {
    this.lastStatus = json;
    const patchObj = {
      status: json.status ?? 0,
      battery: json.battery ?? -1,
      temperatureC: json.temperatureC ?? null,
      wroomCpuMhz: json.wroomCpuMhz ?? null,
      c5CpuMhz: json.c5CpuMhz ?? null,
      partitions: { wroom: json.wroomPartition, c5: json.c5Partition },
      ota: json.lastOtaResult ? { result: json.lastOtaResult, route: json.lastOtaRoute, code: json.lastOtaCode } : null,
      otaProtocol: json.otaProtocol,
    };
    Object.assign(state.device, patchObj);
    Object.assign(state.connection, {
      battery: patchObj.battery,
      firmware: json.firmware || state.connection.firmware,
      detail: json,
    });
    bus.emit('render');
  }

  _onDeviceInfo(info) {
    Object.assign(state.connection, {
      model: info.model || state.connection.model,
      firmware: info.firmware || state.connection.firmware,
      software: info.software,
      serial: info.serial,
      manufacturer: info.manufacturer,
    });
    bus.emit('render');
  }
}

export const device = new DeviceSession();
