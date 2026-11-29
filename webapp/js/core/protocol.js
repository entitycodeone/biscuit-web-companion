// Biscuit line protocol: framing, parsing and normalisation.
// Reference: docs/wiki/3rd-party-integration/gatt-reference.md + commands.md

export const STATUS = {
  0: 'Booting', 1: 'Ready', 2: 'Busy', 3: 'OK',
  4: 'Warning', 5: 'Error', 6: 'Scan complete',
};

/** Build a CMD line. Params object -> `CMD:name:k=v,k2=v2:` (trailing colon always present). */
export function frameCommand(name, params = {}) {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${v}`);
  return `CMD:${name}:${parts.length ? parts.join(',') : ''}\n`;
}

/** Reassemble arbitrary notification chunks into complete lines. */
export class LineBuffer {
  constructor() { this.buf = ''; }
  push(chunk) {
    this.buf += chunk;
    const lines = this.buf.split('\n');
    this.buf = lines.pop() ?? '';
    return lines.filter(l => l.length > 0);
  }
  flush() {
    const rest = this.buf;
    this.buf = '';
    return rest ? [rest] : [];
  }
}

/** Parse one protocol line into a typed message object. */
export function parseLine(raw) {
  const ts = Date.now();
  const line = String(raw).trimEnd();
  const idx = line.indexOf(':');
  if (idx < 0) return { type: 'UNKNOWN', subtype: '', payload: line, raw: line, ts };

  const type = line.slice(0, idx);
  const rest = line.slice(idx + 1);
  const idx2 = rest.indexOf(':');
  const subtype = idx2 < 0 ? rest : rest.slice(0, idx2);
  const payload = idx2 < 0 ? '' : rest.slice(idx2 + 1);

  const msg = { type, subtype, payload, raw: line, ts };

  if (type === 'STATUS') {
    msg.code = Number.parseInt(subtype, 10);
    msg.text = payload || STATUS[msg.code] || '';
  }
  if (type === 'RSP') {
    msg.ok = /^OK/i.test(payload);
    msg.cmd = subtype;
  }
  if (type === 'OTA') {
    // OTA:STATUS:<stage>
    msg.stage = payload;
  }
  if (type === 'DATA') {
    msg.record = parseData(subtype, payload, ts);
  }
  return msg;
}

/** Split a comma-separated DATA payload, preserving empty fields. */
function fields(payload) { return payload.split(','); }

/** Normalise DATA records into objects. Unknown types are preserved verbatim. */
export function parseData(type, payload, ts = Date.now()) {
  const f = fields(payload);
  const base = { type, raw: payload, ts };
  const num = v => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : null; };
  const int = v => { const n = Number.parseInt(v, 10); return Number.isFinite(n) ? n : null; };

  switch (type) {
    case 'AP':
    case 'NODEAP': {
      const o = { ...base, ssid: f[0] ?? '', bssid: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]), security: f[4] ?? '' };
      if (type === 'NODEAP') o.nodeMac = f[5] ?? '';
      return o;
    }
    case 'STA':
      return { ...base, mac: f[0] ?? '', bssid: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]) };
    case 'PROBE':
      return { ...base, mac: f[0] ?? '', ssid: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]) };
    case 'BEACON':
      return { ...base, ssid: f[0] ?? '', bssid: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]), security: f[4] ?? '' };
    case 'DEAUTH':
      return { ...base, src: f[0] ?? '', dst: f[1] ?? '', bssid: f[2] ?? '', channel: int(f[3]), rssi: num(f[4]), kind: f[5] ?? '' };
    case 'STATS':
      return { ...base, beacons: int(f[0]), probes: int(f[1]), deauths: int(f[2]), data: int(f[3]), eapol: int(f[4]), minRssi: num(f[5]), maxRssi: num(f[6]) };
    case 'PWN':
      return { ...base, name: f[0] ?? '', mac: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]), identity: f[4] ?? '', pwnd: int(f[5]) };
    case 'PINE':
      return { ...base, ssid: f[0] ?? '', mac: f[1] ?? '', channel: int(f[2]), rssi: num(f[3]), detection: f[4] ?? '' };
    case 'CHANACT':
      return { ...base, sample: payload };
    case 'BT':
    case 'NODEBT': {
      // Name,MAC,RSSI,Type[,Payload][,SF=XX]
      const o = { ...base, name: f[0] ?? '', mac: f[1] ?? '', rssi: num(f[2]), kind: f[3] ?? '', sf: null, payloadHex: '' };
      for (const field of f.slice(4)) {
        if (/^SF=/i.test(field)) o.sf = field.slice(3);
        else if (field) o.payloadHex = field;
      }
      if (type === 'NODEBT') o.nodeMac = f[4] ?? '';
      return o;
    }
    case 'FLOCK': {
      const o = { ...base, mac: f[0] ?? '', name: f[1] ?? '', rssi: num(f[2]), serial: f[3] ?? '', method: f[4] ?? '', radio: f[5] ?? 'UNKNOWN' };
      return o;
    }
    case 'FLOCKSIG':
      return { ...base, mac: f[0] ?? '', rssi: num(f[1]), channel: int(f[2]), method: f[3] ?? '', profile: f[4] ?? '' };
    case 'ATTACK':
      return { ...base, attack: f[0] ?? '', packets: int(f[1]), count: int(f[2]), duration: int(f[3]) };
    case 'CRED':
      return { ...base, portal: f[0] ?? '', email: f[1] ?? '', password: f[2] ?? '' };
    case 'PORTALLIST':
      try { return { ...base, json: JSON.parse(payload) }; }
      catch { return { ...base, json: null }; }
    default:
      return { ...base, fields: f };
  }
}

/** Human label for a DATA record. */
export function describeRecord(r) {
  switch (r.type) {
    case 'AP': case 'NODEAP': return `${r.ssid || '(hidden)'} · ch${r.channel ?? '?'} · ${r.rssi ?? '?'} dBm · ${r.security}`;
    case 'STA': return `STA ${r.mac} · ${r.bssid}`;
    case 'PROBE': return `Probe "${r.ssid || 'broadcast'}" · ${r.mac}`;
    case 'BEACON': return `Beacon ${r.ssid} · ch${r.channel}`;
    case 'DEAUTH': return `${r.kind} ${r.src} → ${r.dst}`;
    case 'BT': case 'NODEBT': return `${r.name || '(unnamed)'} · ${r.mac} · ${r.rssi ?? '?'} dBm`;
    case 'FLOCK': return `Flock ${r.name || r.mac} · ${r.method}`;
    case 'ATTACK': return `${r.attack}: ${r.packets} packets · ${r.count} targets · ${r.duration}s`;
    case 'CRED': return `Capture ${r.email} (${r.portal})`;
    default: return r.raw ?? '';
  }
}
