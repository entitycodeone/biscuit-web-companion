// Analysis tools: Foxhunt, Counter-Surveillance, Mesh Recon, HID Automation.
import { bus } from '../core/bus.js';
import { state, patch, saveSettings } from '../core/store.js';
import { device } from '../core/device.js';
import { esc, on, fmtNum, fmtTime, toast } from './dom.js';
import { goto } from './shell.js';

// ---------------------------------------------------------------------------
// Foxhunt — local RSSI tracker driven by any scan stream.
// ---------------------------------------------------------------------------
let foxTarget = '';
let foxReadings = [];
let foxSmoothed = null;

export const foxhunt = {
  id: 'foxhunt',
  render() {
    return `
      <h2>Foxhunt</h2>
      <div class="notice info">Track a target by RSSI. Start any Bluetooth scan, then enter the target MAC below. Readings are smoothed with an exponential moving average.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Target</h3>
          <div style="display:flex;gap:8px">
            <input id="foxMac" placeholder="AA:BB:CC:DD:EE:FF" value="${esc(foxTarget)}" style="flex:1">
            <button class="btn" id="foxTrack">Track</button>
          </div>
          <p class="muted" style="font-size:12px;margin-top:10px">Recent candidates from the live stream:</p>
          <div id="foxCandidates">${foxCandidates()}</div>
          <button class="btn ghost sm" data-go="bluetooth">Open Bluetooth scan →</button>
        </div>
        <div class="card">
          <h3>Signal</h3>
          <div class="big" id="foxRssi">— dBm</div>
          <div class="muted" id="foxDist">No target</div>
          <div style="height:16px;background:var(--surface2);border-radius:8px;margin:14px 0;overflow:hidden">
            <div id="foxBar" style="height:100%;width:0;background:var(--accent);transition:width .3s"></div>
          </div>
          <div class="stat"><span>Readings</span><b id="foxCount">0</b></div>
          <div class="stat"><span>Status</span><b id="foxStatus">waiting</b></div>
        </div>
      </div>
      <div class="card" style="margin-top:14px"><h3>Last 50 readings (smoothed)</h3><canvas id="foxChart" style="width:100%;height:140px"></canvas></div>`;
  },
  mount(root) {
    this.draw(root);
    on(root, 'click', '[data-go]', (_e, b) => goto(b.dataset.go));
    const setTarget = () => {
      foxTarget = root.querySelector('#foxMac').value.trim().toUpperCase();
      foxReadings = [];
      foxSmoothed = null;
      toast(foxTarget ? `Tracking ${foxTarget}` : 'Tracking cleared');
    };
    root.querySelector('#foxTrack').onclick = setTarget;
    root.querySelector('#foxMac').onkeydown = e => { if (e.key === 'Enter') setTarget(); };
    on(root, 'click', '[data-fox]', (_e, b) => {
      root.querySelector('#foxMac').value = b.dataset.fox;
      setTarget();
    });
  },
  draw(root) {
    const c = root.querySelector('#foxChart');
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.getBoundingClientRect().width, h = 140;
    c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!foxReadings.length) return;
    const vals = foxReadings.slice(-50);
    const min = Math.min(-100, ...vals), max = Math.max(-30, ...vals);
    const pt = (v, i) => [i / Math.max(1, vals.length - 1) * w, h - (v - min) / (max - min) * h];
    g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#39c5cf';
    g.lineWidth = 2; g.beginPath();
    vals.forEach((v, i) => { const [x, y] = pt(v, i); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  },
  refresh(root) {
    const set = (sel, v) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
    if (!foxTarget) {
      set('#foxStatus', 'waiting');
      return;
    }
    const latest = foxReadings.at(-1);
    const age = latest ? Date.now() - latest.ts : Infinity;
    set('#foxStatus', age > 15000 ? 'signal lost' : 'tracking');
    if (latest) {
      set('#foxRssi', `${Math.round(foxSmoothed ?? latest.rssi)} dBm`);
      const r = foxSmoothed ?? latest.rssi;
      set('#foxDist', distanceHint(r));
      const bar = root.querySelector('#foxBar');
      if (bar) { bar.style.width = `${Math.max(0, Math.min(100, (r + 100) * 1.25))}%`; bar.style.background = r > -55 ? 'var(--ok)' : r > -75 ? 'var(--warn)' : 'var(--danger)'; }
    }
    set('#foxCount', String(foxReadings.length));
    const cand = root.querySelector('#foxCandidates');
    if (cand) cand.innerHTML = foxCandidates();
    this.draw(root);
  },
};

bus.on('record', r => {
  if (!foxTarget) return;
  const mac = (r.mac || r.bssid || '').toUpperCase();
  if (mac !== foxTarget || typeof r.rssi !== 'number') return;
  foxSmoothed = foxSmoothed === null ? r.rssi : foxSmoothed * 0.7 + r.rssi * 0.3;
  foxReadings.push({ rssi: r.rssi, smoothed: foxSmoothed, ts: r.ts });
  if (foxReadings.length > 200) foxReadings.shift();
});

function foxCandidates() {
  const seen = new Map();
  for (const m of state.terminal) {
    const r = m.record;
    if (!r || typeof r.rssi !== 'number') continue;
    const mac = (r.mac || r.bssid || '').toUpperCase();
    if (!mac || seen.has(mac)) continue;
    seen.set(mac, { mac, name: r.name || r.ssid || '' });
  }
  const list = [...seen.values()].slice(-12).reverse();
  if (!list.length) return '<p class="muted">No candidates yet.</p>';
  return list.map(c => `<div class="stat"><span class="mono">${esc(c.mac)} ${esc(c.name)}</span><button class="btn ghost sm" data-fox="${esc(c.mac)}">Track</button></div>`).join('');
}

function distanceHint(rssi) {
  if (rssi >= -40) return 'Very close — likely in the same room';
  if (rssi >= -55) return 'Close — a few metres';
  if (rssi >= -70) return 'Nearby — roughly one room away';
  if (rssi >= -85) return 'Distant — weak signal';
  return 'Very weak — far away or obstructed';
}

// ---------------------------------------------------------------------------
// Counter-Surveillance — local evidence analysis of tracker-like signals.
// ---------------------------------------------------------------------------
export const counter = {
  id: 'counter',
  render() {
    const s = state.settings.cs || {};
    const sightings = csSightings();
    return `
      <h2>Counter-Surveillance</h2>
      <div class="notice">Evidence labels are not probabilities. OUI matches indicate <em>suspected</em> tracking infrastructure, not confirmation.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Shield & sensitivity</h3>
          <label style="display:block;margin-bottom:10px"><input type="checkbox" id="csShield" ${s.shield ? 'checked' : ''}> Enable CS shield during wardrive</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="csSens" class="btn ghost">
              ${['High', 'Medium', 'Low'].map(v => `<option ${s.sensitivity === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
            <select id="csTier" class="btn ghost">
              ${['Observation', 'Caution', 'Alert'].map(v => `<option ${s.tier === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
          <label style="display:block;margin:12px 0"><input type="number" id="csCooldown" min="10" max="300" value="${s.cooldown || 60}"> baseline cooldown (10–300 s)</label>
          <button class="btn" id="csSave">Save settings</button>
        </div>
        <div class="card">
          <h3>Session summary</h3>
          <div class="stat"><span>Sightings this session</span><b>${fmtNum(sightings.length)}</b></div>
          <div class="stat"><span>Distinct devices</span><b>${new Set(sightings.map(x => x.mac)).size}</b></div>
          <div class="stat"><span>Flock-family hints</span><b>${fmtNum(sightings.filter(x => x.flock).length)}</b></div>
          <div class="stat"><span> BLE family hints (SF)</span><b>${fmtNum(sightings.filter(x => x.sf).length)}</b></div>
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Candidates</h3>
        ${sightings.length ? `<div class="scroll"><table><thead><tr><th>Time</th><th>Type</th><th>Name</th><th>MAC</th><th>RSSI</th><th>Evidence</th></tr></thead><tbody>
          ${sightings.slice(-80).reverse().map(x => `<tr><td>${fmtTime(x.ts)}</td><td>${esc(x.type)}</td><td>${esc(x.name || '')}</td>
            <td class="mono">${esc(x.mac)}</td><td>${x.rssi ?? ''}</td><td>${esc(x.evidence)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">No tracker-like signals observed yet. Run a wardrive or Bluetooth scan first.</div>'}
      </div>`;
  },
  mount(root) {
    root.querySelector('#csSave').onclick = () => {
      state.settings.cs = {
        shield: root.querySelector('#csShield').checked,
        sensitivity: root.querySelector('#csSens').value,
        tier: root.querySelector('#csTier').value,
        cooldown: Math.max(10, Math.min(300, Number(root.querySelector('#csCooldown').value) || 60)),
      };
      saveSettings();
      toast('Counter-Surveillance settings saved');
    };
  },
  refresh(root) {
    const t = root.querySelector('table');
    if (!t) return;
    // Inputs are preserved; only refresh the candidate region on a slow interval.
  },
};

function csSightings() {
  const out = [];
  for (const m of state.terminal) {
    const r = m.record;
    if (!r) continue;
    const flock = r.type === 'FLOCK' || r.type === 'FLOCKSIG';
    const sf = !!r.sf;
    if (!flock && !sf) continue;
    out.push({
      ts: r.ts, type: r.type, name: r.name || '', mac: r.mac || '', rssi: r.rssi,
      flock, sf, evidence: flock ? `${r.method || 'Flock'} · ${r.radio || 'radio unknown'}` : `BLE family hint SF=${r.sf}`,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Mesh Recon — informational: no documented public GATT command.
// ---------------------------------------------------------------------------
export const mesh = {
  id: 'mesh',
  render() {
    return `
      <h2>Mesh Recon</h2>
      <div class="notice info">The public Biscuit GATT command reference does not define a mesh-recon command, so live channel sweeping cannot be started from this web companion. This page documents the workflow and shows any relevant lines from the Terminal.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Workflow reference</h3>
          <div class="stat"><span>Channels</span><b>11–26 (2.4 GHz)</b></div>
          <div class="stat"><span>Reported fields</span><b>PAN ID, address, role</b></div>
          <div class="stat"><span>Protocols</span><b>Zigbee / Thread / Matter</b></div>
          <div class="stat"><span>Output</span><b>Packet counts by channel</b></div>
        </div>
        <div class="card">
          <h3>Related terminal lines</h3>
          <div id="meshLines" class="mono muted" style="font-size:12px;max-height:220px;overflow:auto">${meshLines()}</div>
          <button class="btn ghost sm" data-go="terminal">Open Terminal →</button>
        </div>
      </div>`;
  },
  mount(root) { on(root, 'click', '[data-go]', (_e, b) => goto(b.dataset.go)); },
  refresh(root) { const el = root.querySelector('#meshLines'); if (el) el.innerHTML = meshLines(); },
};

function meshLines() {
  const lines = state.terminal.filter(m => /mesh|zigbee|thread|matter|pan/i.test(m.raw)).slice(-30).map(m => esc(m.raw));
  return lines.length ? lines.join('<br>') : 'No related lines.';
}

// ---------------------------------------------------------------------------
// HID Automation — informational: host-side actions cannot be driven by web.
// ---------------------------------------------------------------------------
export const hid = {
  id: 'hid',
  render() {
    return `
      <h2>HID Automation</h2>
      <div class="notice">⚠ BadUSB and scripted keystroke injection can compromise hosts. Only use on systems you own or are explicitly authorized to test.</div>
      <div class="notice info">A browser cannot act as a USB/BLE keyboard peripheral, and the GATT command reference documents no HID automation command. File import, node management, and session start/stop are therefore unavailable over this web companion; the workflow is documented here for parity.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Workflow reference</h3>
          <div class="stat"><span>Manage files</span><b>import .txt / .kl, validate, upload</b></div>
          <div class="stat"><span>Nodes</span><b>discover / add HID S3 nodes</b></div>
          <div class="stat"><span>Automation</span><b>script + layout + devices</b></div>
          <div class="stat"><span>Execution</span><b>wait Host connected → Play</b></div>
          <div class="stat"><span>BadBLE</span><b>coming soon (native app)</b></div>
        </div>
        <div class="card">
          <h3>Device compatibility</h3>
          <div class="stat"><span>Model</span><b>${esc(state.connection.model || 'unknown')}</b></div>
          <div class="stat"><span>Firmware</span><b>${esc(state.connection.firmware || 'unknown')}</b></div>
          <p class="muted" style="font-size:12px;margin-top:10px">Check model/firmware gating in the native app before attempting HID workflows.</p>
          <button class="btn ghost sm" data-go="nodes">Open Node Management →</button>
        </div>
      </div>`;
  },
  mount(root) { on(root, 'click', '[data-go]', (_e, b) => goto(b.dataset.go)); },
};
