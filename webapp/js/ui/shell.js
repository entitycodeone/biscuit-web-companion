// Global shell: top bar, navigation rail, operation bar, device drawer, router.
import { bus } from '../core/bus.js';
import { state, patch, forgetDevice, saveSettings } from '../core/store.js';
import { ble, bluetoothSupported } from '../core/ble.js';
import { device } from '../core/device.js';
import { esc, qs, qsa, on, fmtNum, fmtDuration, THEMES, toast } from './dom.js';
import { alertDialog, confirmDialog } from './confirm.js';

let screens = new Map();
let screenRoot = null;
let currentPath = 'dashboard';
let refreshTimer = null;

const NAV = [
  { path: 'dashboard', icon: '⌂', label: 'Dashboard' },
  { path: 'wardrive', icon: '◉', label: 'Wardrive' },
  { path: 'wifi', icon: '📶', label: 'WiFi' },
  { path: 'bluetooth', icon: '📡', label: 'Bluetooth' },
  { path: 'terminal', icon: '≡', label: 'Terminal' },
];

const TOOLS = [
  { path: 'history', icon: '🗂', label: 'History' },
  { path: 'foxhunt', icon: '🦊', label: 'Foxhunt' },
  { path: 'counter', icon: '🛡', label: 'Counter-Surv.' },
  { path: 'mesh', icon: '🕸', label: 'Mesh Recon' },
  { path: 'hid', icon: '⌨', label: 'HID' },
  { path: 'nodes', icon: '⬡', label: 'Nodes' },
  { path: 'firmware', icon: '⬆', label: 'Firmware' },
];

function railButton(item, tool = false) {
  return `<button data-path="${item.path}" class="${tool ? 'tool' : ''} ${currentPath === item.path ? 'active' : ''}" title="${esc(item.label)}">
    <span>${item.icon}</span><span>${esc(item.label)}</span></button>`;
}

function buildShell() {
  document.getElementById('app').innerHTML = `
    <header class="topbar">
      <span class="logo">BISCUIT // WEB</span>
      <span class="pill" id="connPill"><span class="dot" id="connDot"></span><span id="connText">Disconnected</span></span>
      <span class="badge hidden" id="fwBadge"></span>
      <span class="spacer"></span>
      <select id="themeSelect" class="btn ghost sm" aria-label="Theme">
        ${THEMES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}
      </select>
      <button class="btn ghost sm" id="devicesBtn">▣ Devices</button>
      <button class="btn ghost sm" id="settingsBtn" title="Settings">⚙</button>
    </header>
    <div class="shell">
      <nav class="rail" id="rail">
        ${NAV.map(i => railButton(i)).join('')}
        <div class="sep"></div>
        <div class="label">Tools</div>
        ${TOOLS.map(i => railButton(i, true)).join('')}
      </nav>
      <main id="view">
        <div class="opbar hidden" id="opbar">
          <span class="title" id="opTitle"></span>
          <span class="stats" id="opStats"></span>
          <span class="badge" id="opTime"></span>
          <span class="spacer"></span>
          <button class="btn ghost sm" id="opOpen">Open</button>
          <button class="btn danger sm" id="opStop">⏻ Stop</button>
        </div>
        <div id="screen"></div>
      </main>
    </div>
    <div class="backdrop" id="backdrop"></div>
    <aside class="drawer" id="devicePanel">
      <h2>Devices <button class="btn ghost sm right" id="closePanel">✕</button></h2>
      <div id="deviceList"></div>
      <button class="btn ghost" id="addDevice" style="width:100%;margin-top:8px">+ Add new device</button>
      <p class="muted" style="font-size:12px;margin-top:16px">
        Discovery filters service UUID <span class="mono">4fafc201-…914b</span>.
        ${bluetoothSupported() ? '' : '<br><span class="warn">Web Bluetooth is unavailable in this browser.</span>'}
      </p>
    </aside>`;

  screenRoot = document.getElementById('screen');
  qs('#themeSelect').value = state.settings.theme;
  applyTheme(state.settings.theme);

  on(qs('#rail'), 'click', 'button[data-path]', (_e, btn) => goto(btn.dataset.path));
  qs('#settingsBtn').onclick = () => goto('settings');
  qs('#themeSelect').onchange = e => {
    state.settings.theme = e.target.value;
    applyTheme(e.target.value);
    saveSettings();
  };
  qs('#devicesBtn').onclick = () => openDrawer(true);
  qs('#closePanel').onclick = () => openDrawer(false);
  qs('#backdrop').onclick = () => openDrawer(false);
  qs('#addDevice').onclick = async () => {
    if (!bluetoothSupported()) {
      await alertDialog({ title: 'Web Bluetooth unavailable', body: 'Use the latest Chrome or Edge on desktop, or Chrome on Android, over HTTPS or localhost. Safari and Firefox do not support Web Bluetooth.' });
      return;
    }
    try {
      toast('Opening device chooser…');
      await device.chooseAndConnect();
      openDrawer(false);
    } catch (err) {
      if (err.name !== 'NotFoundError') toast(err.message, 'err');
    }
  };
  qs('#opStop').onclick = () => device.stop();
  qs('#opOpen').onclick = () => {
    const op = state.operation.active;
    if (!op) return;
    if (op.cmd?.startsWith('wardrive') || op.cmd?.includes('wardrive')) goto('wardrive');
    else if (op.cmd === 'attack' && op.params?.type?.startsWith('bt_')) goto('bluetooth');
    else if (op.cmd === 'attack' || op.cmd?.startsWith('portal') || op.cmd?.includes('attack')) goto('wifi');
    else goto('terminal');
  };

  bus.on('render', updateChrome);
  bus.on('state', updateChrome);
  bus.on('toast', ({ text, kind }) => toast(text, kind));
  bus.on('error', ({ error }) => toast(error?.message || 'Transport error', 'err'));
  window.addEventListener('hashchange', () => routeFromHash());

  refreshTimer = setInterval(() => {
    updateOpBar();
    const mod = screens.get(currentPath);
    mod?.refresh?.(screenRoot);
  }, 1000);
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  const colors = { dark: '#0d1117', light: '#f6f8fa', wdgwars: '#05060a', sasquatch: '#2b0b45', midwest: '#f3ead6', ghost: '#000000', moonlight: '#000000', blackwire: '#000000', frost: '#071426' };
  if (meta) meta.content = colors[theme] || colors.dark;
  // Keep both theme controls in sync — the top bar select and the Settings select.
  for (const sel of document.querySelectorAll('#themeSelect, #setTheme')) {
    if (sel && sel.value !== theme) sel.value = theme;
  }
}

function updateChrome() {
  const pill = qs('#connPill');
  if (!pill) return;
  const c = state.connection;
  const dot = qs('#connDot');
  dot.className = 'dot ' + (c.status === 'connected' ? 'on' : c.status === 'connecting' || c.status === 'reconnecting' ? 'busy' : c.status === 'error' ? 'err' : '');
  const label = {
    disconnected: 'Disconnected', connecting: 'Connecting…', connected: 'Connected',
    reconnecting: 'Reconnecting…', error: 'Link error',
  }[c.status] || c.status;
  const hasBattery = typeof c.battery === 'number' && c.battery >= 0;
  qs('#connText').textContent = `${label}${c.device ? ` · ${c.device.name}` : ''}${hasBattery ? ` · ${c.battery}%` : ''}`;
  const fw = qs('#fwBadge');
  if (c.firmware) { fw.textContent = `v${c.firmware}`; fw.classList.remove('hidden'); }
  else fw.classList.add('hidden');
  updateOpBar();
  updateDeviceList();
}

function updateOpBar() {
  const bar = qs('#opbar');
  if (!bar) return;
  const op = state.operation.active;
  if (!op) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  qs('#opTitle').textContent = op.label;
  qs('#opStats').textContent = `AP ${fmtNum(state.stats.ap)} · BT ${fmtNum(state.stats.bt)} · Flock ${fmtNum(state.stats.flock)} · Unique ${fmtNum(state.stats.unique)}`;
  qs('#opTime').textContent = fmtDuration(op.startedAt);
}

function updateDeviceList() {
  const list = qs('#deviceList');
  if (!list) return;
  const connectedId = state.connection.device?.id;
  if (!state.rememberedDevices.length) {
    list.innerHTML = '<div class="empty">No remembered devices.<br>Use “Add new device” to pair one.</div>';
    return;
  }
  list.innerHTML = state.rememberedDevices.map(d => `
    <div class="dev">
      <b>${esc(d.name || 'Biscuit')}</b>
      ${d.id === connectedId ? '<span class="badge ok">Connected</span>' : '<span class="badge">Saved</span>'}
      <div class="muted mono" style="font-size:11px;margin:4px 0 8px">${esc(String(d.id).slice(0, 18))}… · ${d.lastSeen ? new Date(d.lastSeen).toLocaleDateString() : '—'}</div>
      <button class="btn sm" data-connect="${esc(d.id)}">${d.id === connectedId ? 'Reconnect' : 'Connect'}</button>
      <button class="btn ghost sm" data-forget="${esc(d.id)}">Forget</button>
    </div>`).join('');
  on(list, 'click', '[data-connect]', async (_e, btn) => {
    const rec = state.rememberedDevices.find(d => d.id === btn.dataset.connect);
    if (!rec) return;
    try { await device.connectRemembered(rec); openDrawer(false); }
    catch (err) { toast(err.message, 'err'); }
  });
  on(list, 'click', '[data-forget]', async (_e, btn) => {
    const ok = await confirmDialog({ title: 'Forget device?', body: 'This removes the local record. You can pair it again later.', confirmLabel: 'Forget', danger: true });
    if (ok) await forgetDevice(btn.dataset.forget);
  });
}

function openDrawer(open) {
  qs('#devicePanel')?.classList.toggle('open', open);
  qs('#backdrop')?.classList.toggle('show', open);
}

export function goto(path) {
  if (!screens.has(path)) path = 'dashboard';
  if (location.hash !== `#/${path}`) {
    location.hash = `#/${path}`;
    return; // hashchange handler renders
  }
  render(path);
}

function routeFromHash() {
  const path = location.hash.replace(/^#\/?/, '') || 'dashboard';
  render(path);
}

function render(path) {
  if (!screens.has(path)) path = 'dashboard';
  currentPath = path;
  const mod = screens.get(path);
  qsa('#rail button[data-path]').forEach(b => b.classList.toggle('active', b.dataset.path === path));
  screenRoot.innerHTML = mod.render();
  try { mod.mount?.(screenRoot); }
  catch (err) { console.error(`[shell] mount ${path} failed`, err); screenRoot.innerHTML = `<div class="notice">This screen failed to load: ${esc(err.message)}</div>`; }
  screenRoot.scrollTop = 0;
  document.getElementById('view').scrollTop = 0;
  updateChrome();
}

export function initShell(screenMap) {
  screens = screenMap;
  buildShell();
  routeFromHash();
}

export function currentScreen() { return currentPath; }
