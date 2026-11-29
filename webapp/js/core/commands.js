// Command catalog: UI-facing definitions mapped to documented wire commands.
// Source: docs/wiki/3rd-party-integration/commands.md

export const WIFI_SCANS = [
  { id: 'scanap', label: 'AP scan', cmd: 'scanap', hint: 'Access points with security' },
  { id: 'scansta', label: 'Station scan', cmd: 'scansta', hint: 'Clients of scanned APs' },
  { id: 'scanall', label: 'AP + Station', cmd: 'scanall', hint: 'Combined stream' },
  { id: 'sniffprobe', label: 'Probe sniff', cmd: 'sniffprobe', hint: 'Probe requests' },
  { id: 'sniffbeacon', label: 'Beacon sniff', cmd: 'sniffbeacon', hint: 'Beacon frames' },
  { id: 'sniffdeauth', label: 'Deauth sniff', cmd: 'sniffdeauth', hint: 'Deauth / disassoc' },
  { id: 'packetcount', label: 'Packet stats', cmd: 'packetcount', hint: 'Counters every 5s' },
  { id: 'sniffpwn', label: 'Pwnagotchi detect', cmd: 'sniffpwn', hint: 'Pwnagotchi identities' },
  { id: 'sniffpinescan', label: 'Pineapple detect', cmd: 'sniffpinescan', hint: 'WiFi Pineapple' },
  { id: 'channelanalyze', label: 'Channel analyzer', cmd: 'channelanalyze', hint: 'Activity every 500ms' },
];

export const BT_SCANS = [
  { id: 'all', label: 'All Bluetooth', cmd: 'sniffbt', params: { type: 'all' } },
  { id: 'airtag', label: 'AirTag', cmd: 'sniffbt', params: { type: 'airtag' } },
  { id: 'flipper', label: 'Flipper Zero', cmd: 'sniffbt', params: { type: 'flipper' } },
  { id: 'flock', label: 'Flock', cmd: 'sniffbt', params: { type: 'flock' } },
  { id: 'skim', label: 'Card skimmer', cmd: 'sniffskim', params: {} },
];

export const WARDRIVE_MODES = [
  { id: 'all', label: 'All (WiFi + BT + Flock)', cmd: 'wardriveall' },
  { id: 'wifi', label: 'WiFi 2.4GHz', cmd: 'wardrive' },
  { id: 'wifi5', label: 'WiFi 5GHz', cmd: 'wardrive5g' },
  { id: 'bt', label: 'Bluetooth only', cmd: 'btwardrive' },
  { id: 'flock', label: 'Flock only', cmd: 'flockwardrive' },
  { id: 'btflock', label: 'BT + Flock', cmd: 'btflockwardrive' },
];

export const WIFI_ATTACKS = [
  { id: 'deauth', label: 'Deauthentication', needsTargets: true },
  { id: 'beacon', label: 'Beacon spam', needsSsids: true },
  { id: 'rickroll', label: 'RickRoll', needsSsids: false },
  { id: 'probe', label: 'Probe spam', needsTargets: true },
  { id: 'badmsg', label: 'Bad message', needsTargets: true },
  { id: 'sleep', label: 'Association sleep', needsTargets: true },
];

export const BT_ATTACKS = [
  { id: 'bt_apple', label: 'Apple Continuity popup' },
  { id: 'bt_windows', label: 'Windows Swift Pair' },
  { id: 'bt_samsung', label: 'Samsung pairing' },
  { id: 'bt_google', label: 'Google Fast Pair' },
  { id: 'bt_flipper', label: 'Flipper Zero' },
  { id: 'bt_all', label: 'Cycle all variants' },
  { id: 'bt_airtag', label: 'AirTag spoof (payload)' },
];

export const NETWORK_SCANS = ['ping', 'arp', 'port', 'ssh', 'telnet'];

/** Build attack params from a form-like object. */
export function buildWifiAttack(type, opts = {}) {
  const params = { type };
  if (type === 'deauth') {
    if (opts.mode) params.mode = opts.mode;
    if (opts.targets) params.targets = opts.targets;
  } else if (type === 'beacon') {
    if (opts.mode) params.mode = opts.mode;
    if (opts.ssids) params.ssids = String(opts.ssids).replace(/,/g, '_');
  } else if (type === 'probe') {
    if (opts.targets) params.targets = opts.targets;
  } else if (type === 'badmsg' || type === 'sleep') {
    if (opts.targeted) params.targeted = 'true';
    if (opts.targets) params.targets = opts.targets;
  }
  return { cmd: 'attack', params };
}

export function buildBtAttack(type, opts = {}) {
  const params = { type };
  if (type === 'bt_airtag') {
    if (opts.payload) params.payload = opts.payload;
    else if (opts.mac) params.mac = opts.mac;
  }
  return { cmd: 'attack', params };
}

export function buildFlockSig(opts = {}) {
  return {
    cmd: 'flocksig',
    params: {
      require_oui: String(!!opts.requireOui),
      band: opts.band || 'both',
      full_sweep: String(!!opts.fullSweep),
    },
  };
}

export function buildPortalStart(opts = {}) {
  const params = {};
  for (const k of ['ssid', 'bssid', 'channel', 'file', 'deauth']) {
    if (opts[k] !== undefined && opts[k] !== '') params[k] = opts[k];
  }
  return { cmd: 'portalstart', params };
}

export function buildOta(opts = {}) {
  const { protocol, ssidB64, passB64, channel = 'prod', mode = 'normal' } = opts;
  if (protocol === 3) return { raw: `CMD:ota:start3,${ssidB64},${passB64},${channel},${mode}\n` };
  if (protocol === 2) return { raw: `CMD:ota:start2,${ssidB64},${passB64},${channel}\n` };
  return { raw: `CMD:ota:start,${opts.ssid || ''},${opts.password || ''}${opts.beta ? ',beta' : ''}\n` };
}

export function findScan(id, list = WIFI_SCANS) { return list.find(s => s.id === id); }
