// Wardrive: mode setup, live canvas map, GPS/status, stats, session control.
import { bus } from '../core/bus.js';
import { state } from '../core/store.js';
import { device } from '../core/device.js';
import { WARDRIVE_MODES } from '../core/commands.js';
import { startGeo, stopGeo, fmtDistance } from '../core/geo.js';
import { confirmDialog } from './confirm.js';
import { goto } from './shell.js';
import { esc, on, fmtNum, fmtDuration, toast } from './dom.js';

let canvas, ctx2d, zoom = 1, follow = true;
let drawnPoints = [];

function drawMap() {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const c = ctx2d;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = rect.width, H = rect.height;
  c.clearRect(0, 0, W, H);

  // Grid backdrop.
  c.strokeStyle = 'rgba(120,150,180,.12)';
  c.lineWidth = 1;
  const step = 42 * zoom;
  for (let x = (W / 2) % step; x < W; x += step) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  for (let y = (H / 2) % step; y < H; y += step) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }

  const pts = state.session.route || [];
  const geo = state.geoLast;
  if (!pts.length && !geo) {
    c.fillStyle = 'rgba(140,160,180,.6)';
    c.font = '13px system-ui';
    c.textAlign = 'center';
    c.fillText('Waiting for GPS fix and observations…', W / 2, H / 2);
    return;
  }

  const center = follow && geo ? geo : pts.at(-1) || geo;
  const lat0 = center.lat, lon0 = center.lon;
  const scale = 90000 * zoom; // px per degree (approx)
  const project = p => [W / 2 + (p.lon - lon0) * scale, H / 2 - (p.lat - lat0) * scale];

  if (pts.length > 1) {
    c.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#39c5cf';
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.beginPath();
    pts.forEach((p, i) => { const [x, y] = project(p); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.stroke();
  }

  // Draw observation markers from the in-memory record ring (last 400).
  const colors = { AP: '#7c5cff', NODEAP: '#7c5cff', BT: '#39c5cf', NODEBT: '#39c5cf', FLOCK: '#c084fc', FLOCKSIG: '#c084fc' };
  for (const r of state.terminal.filter(m => m.type === 'DATA' && m.record).slice(-400).map(m => m.record)) {
    if (!colors[r.type]) continue;
    // Derive an approximate position: use last route point near the record's timestamp.
    let pos = null;
    for (let i = pts.length - 1; i >= 0; i--) { if (pts[i].ts <= r.ts) { pos = pts[i]; break; } }
    if (!pos) continue;
    const [x, y] = project(pos);
    c.fillStyle = colors[r.type];
    c.globalAlpha = 0.75;
    c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
  }

  if (geo) {
    const [x, y] = project(geo);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#39c5cf'; c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.stroke();
  }
  drawnPoints = pts;
}

export default {
  id: 'wardrive',

  render() {
    const geo = state.geoFix || {};
    const rec = state.session.recording;
    return `
      <h2>Wardrive</h2>
      <div class="notice">Authorized-use only. Wardriving maps radio observations — respect local laws, privacy and property rights.</div>
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
        <select id="wdMode" class="btn ghost sm">
          ${WARDRIVE_MODES.map(m => `<option value="${m.cmd}" ${m.cmd === (state.session.mode || 'wardriveall') ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
        </select>
        <button class="btn ghost sm" id="wdGeo">${geo.ok ? '● GPS fix' : '○ GPS: ' + (geo.reason || 'unknown')} ${geo.accuracy ? `· ${Math.round(geo.accuracy)}m` : ''}</button>
        <span class="spacer"></span>
        ${rec ? '<button class="btn danger" id="wdStop">⏻ Stop & save</button>' : '<button class="btn" id="wdStart">▶ Start wardrive</button>'}
      </div>

      <div class="grid g4" style="margin-bottom:12px">
        <div class="card"><h3>Access points</h3><div class="big" id="wdAp">${fmtNum(state.stats.ap)}</div></div>
        <div class="card"><h3>Bluetooth</h3><div class="big" id="wdBt">${fmtNum(state.stats.bt)}</div></div>
        <div class="card"><h3>Flock / notable</h3><div class="big" id="wdFlock">${fmtNum(state.stats.flock)}</div></div>
        <div class="card"><h3>Elapsed / unique</h3><div class="big" id="wdTime">00:00:00</div><div class="muted" id="wdUnique">${fmtNum(state.stats.unique)} unique</div></div>
      </div>

      <div class="mapwrap">
        <canvas class="map" id="wdCanvas"></canvas>
        <div class="mapctl">
          <button id="wdZoomIn">＋</button><button id="wdZoomOut">－</button><button id="wdFollow">◎</button>
        </div>
        <div class="maplegend">🟣 WiFi &nbsp; 🔵 Bluetooth &nbsp; 🟣 Flock &nbsp; ⚪ GPS</div>
      </div>

      <div class="card" style="margin-top:14px">
        <h3>Current session</h3>
        <div class="stat"><span>Recording</span><b class="${rec ? 'ok' : 'muted'}">${rec ? 'Yes' : 'No'}</b></div>
        <div class="stat"><span>Route points</span><b id="wdRoute">${(state.session.route || []).length}</b></div>
        <div class="stat"><span>Distance</span><b id="wdDist">${fmtDistance(routeDistance(), state.settings.distanceUnit)}</b></div>
        <button class="btn ghost sm" id="wdExport" ${state.session.id ? '' : 'disabled'}>Export current session</button>
        <button class="btn ghost sm" data-go="history">View history →</button>
      </div>`;
  },

  mount(root) {
    canvas = root.querySelector('#wdCanvas');
    if (!canvas) return;
    ctx2d = canvas.getContext('2d');
    drawMap();

    if (!root.dataset.wdWired) {
      root.dataset.wdWired = '1';
      window.addEventListener('resize', drawMap);
      bus.on('geo', () => { if (canvas && document.body.contains(canvas)) drawMap(); });
      bus.on('record', () => { if (canvas && document.body.contains(canvas)) drawMap(); });
      on(root, 'click', '[data-go]', (_e, btn) => goto(btn.dataset.go));
    }

    const bind = (sel, fn) => { const el = root.querySelector(sel); if (el) el.onclick = fn; };
    bind('#wdStart', async () => {
      const cmd = root.querySelector('#wdMode').value;
      const ok = await confirmDialog({ title: 'Start wardrive?', body: 'This records radio observations and your position locally. Only collect where you are authorized.', confirmLabel: 'Start' });
      if (!ok) return;
      startGeo();
      await device.startOperation({ cmd, label: `Wardrive · ${cmd}`, mode: cmd });
    });
    bind('#wdStop', () => device.stop());
    bind('#wdGeo', () => { startGeo(); toast('Requesting high-accuracy location…'); });
    bind('#wdZoomIn', () => { zoom = Math.min(zoom * 1.4, 12); drawMap(); });
    bind('#wdZoomOut', () => { zoom = Math.max(zoom / 1.4, 0.15); drawMap(); });
    bind('#wdFollow', () => { follow = !follow; toast(follow ? 'Following GPS' : 'Map unfollowed'); drawMap(); });
    bind('#wdExport', async () => {
      const { exportSession } = await import('../core/exporter.js');
      exportSession(state.session.id, 'json');
    });
  },

  refresh(root) {
    const set = (sel, v) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
    set('#wdAp', fmtNum(state.stats.ap));
    set('#wdBt', fmtNum(state.stats.bt));
    set('#wdFlock', fmtNum(state.stats.flock));
    set('#wdUnique', `${fmtNum(state.stats.unique)} unique`);
    if (state.operation.active) set('#wdTime', fmtDuration(state.operation.active.startedAt));
    set('#wdRoute', String((state.session.route || []).length));
    set('#wdDist', fmtDistance(routeDistance(), state.settings.distanceUnit));
  },
};

function routeDistance() {
  const pts = state.session.route || [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dLat = (pts[i].lat - pts[i - 1].lat) * 111320;
    const dLon = (pts[i].lon - pts[i - 1].lon) * 111320 * Math.cos(pts[i].lat * Math.PI / 180);
    total += Math.hypot(dLat, dLon);
  }
  return total;
}
