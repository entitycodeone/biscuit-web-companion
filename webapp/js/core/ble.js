// Web Bluetooth transport for the Biscuit GATT surface.
// Reference: docs/wiki/3rd-party-integration/gatt-reference.md
import { bus } from './bus.js';
import { LineBuffer, parseLine } from './protocol.js';

export const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
export const MEDIA_SERVICE_UUID = 'fb1e5001-54ae-4a28-9f74-dfccb248601d';

const CHARS = {
  command:  'beb5483e-36e1-4688-b7f5-ea07361b26a8',
  response: 'beb5483e-36e1-4688-b7f5-ea07361b26a9',
  status:   'beb5483e-36e1-4688-b7f5-ea07361b26aa',
  settings: 'beb5483e-36e1-4688-b7f5-ea07361b26ab',
  security: 'beb5483e-36e1-4688-b7f5-ea07361b26ac',
};

const DIS_SERVICE = '0000180a-0000-1000-8000-00805f9b34fb';
const DIS_CHARS = {
  manufacturer: '00002a29-0000-1000-8000-00805f9b34fb',
  model:        '00002a24-0000-1000-8000-00805f9b34fb',
  firmware:     '00002a26-0000-1000-8000-00805f9b34fb',
  software:     '00002a28-0000-1000-8000-00805f9b34fb',
  serial:       '00002a25-0000-1000-8000-00805f9b34fb',
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function bluetoothSupported() {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

export class BiscuitBLE {
  constructor() {
    this.device = null;
    this.gatt = null;
    this.chars = {};
    this.buffer = new LineBuffer();
    this.writeQueue = Promise.resolve();
    this.connected = false;
    this.manualDisconnect = false;
  }

  /** Show the browser device chooser, filtered by the Biscuit service UUID. */
  async chooseDevice() {
    if (!bluetoothSupported()) throw new Error('Web Bluetooth is not supported in this browser.');
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE_UUID] }],
      optionalServices: [DIS_SERVICE, MEDIA_SERVICE_UUID],
      acceptAllDevices: false,
    });
    this.device.addEventListener('gattserverdisconnected', () => this._onDisconnected());
    return { id: this.device.id, name: this.device.name || 'Biscuit' };
  }

  /** Connect to an already chosen device (or a remembered one passed in). */
  async connect(device) {
    if (device) {
      this.device = device;
      this.device.addEventListener?.('gattserverdisconnected', () => this._onDisconnected());
    }
    if (!this.device) throw new Error('No device selected.');

    this.manualDisconnect = false;
    bus.emit('connection', { status: 'connecting' });
    this.gatt = await this.device.gatt.connect();

    const service = await this.gatt.getPrimaryService(SERVICE_UUID);
    for (const [name, uuid] of Object.entries(CHARS)) {
      try { this.chars[name] = await service.getCharacteristic(uuid); }
      catch (err) { console.warn(`[ble] characteristic ${name} unavailable`, err); }
    }
    if (!this.chars.command || !this.chars.response) {
      throw new Error('Required GATT characteristics not found.');
    }

    // CCCD subscribe is mandatory — the device sends nothing before this.
    this.buffer = new LineBuffer();
    this.chars.response.addEventListener('characteristicvaluechanged', e => this._onNotification(e));
    await this.chars.response.startNotifications();

    this.connected = true;
    bus.emit('connection', { status: 'connected', device: { id: this.device.id, name: this.device.name || 'Biscuit' } });

    this._readDeviceInfo().catch(() => {});
    this.readStatus().catch(() => {});
    return true;
  }

  async reconnect() {
    if (!this.device) return false;
    return this.connect(this.device);
  }

  disconnect() {
    this.manualDisconnect = true;
    this.connected = false;
    try { this.gatt?.disconnect(); } catch {}
    bus.emit('connection', { status: 'disconnected' });
  }

  _onDisconnected() {
    this.connected = false;
    this.chars = {};
    bus.emit('connection', { status: this.manualDisconnect ? 'disconnected' : 'reconnecting' });
    bus.emit('disconnected', { manual: this.manualDisconnect });
  }

  _onNotification(event) {
    const value = event.target.value;
    const text = decoder.decode(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
    for (const line of this.buffer.push(text)) {
      const msg = parseLine(line);
      bus.emit('line', msg);
    }
  }

  /** Serialized writes — prevents interleaving of CMD lines. */
  write(line) {
    if (!this.chars.command || !this.connected) return Promise.reject(new Error('Not connected'));
    const data = encoder.encode(line.endsWith('\n') ? line : line + '\n');
    this.writeQueue = this.writeQueue
      .then(() => this.chars.command.writeValueWithResponse?.(data) ?? this.chars.command.writeValue(data))
      .catch(err => { bus.emit('error', { where: 'write', error: err }); });
    bus.emit('sent', line.trimEnd());
    return this.writeQueue;
  }

  async readStatus() {
    if (!this.chars.status) return null;
    try {
      const value = await this.chars.status.readValue();
      const json = JSON.parse(decoder.decode(value));
      bus.emit('statusJson', json);
      return json;
    } catch (err) {
      console.warn('[ble] status read failed', err);
      return null;
    }
  }

  async readSettings() {
    if (!this.chars.settings) return null;
    const value = await this.chars.settings.readValue();
    try { return JSON.parse(decoder.decode(value)); }
    catch { return decoder.decode(value); }
  }

  async writeSettings(obj) {
    if (!this.chars.settings) return;
    await this.chars.settings.writeValueWithResponse?.(encoder.encode(JSON.stringify(obj)))
      ?? this.chars.settings.writeValue(encoder.encode(JSON.stringify(obj)));
  }

  async _readDeviceInfo() {
    if (!this.device?.gatt) return;
    let svc;
    try { svc = await this.device.gatt.getPrimaryService(DIS_SERVICE); }
    catch { return; }
    const info = {};
    for (const [name, uuid] of Object.entries(DIS_CHARS)) {
      try {
        const c = await svc.getCharacteristic(uuid);
        const v = await c.readValue();
        info[name] = decoder.decode(v).trim();
      } catch { /* optional */ }
    }
    bus.emit('deviceInfo', info);
  }
}

export const ble = new BiscuitBLE();
