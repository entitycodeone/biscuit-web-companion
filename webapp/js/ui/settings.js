// Settings: appearance, connection, wardrive, notifications, APIs, data, legal.
import { state, saveSettings, db } from '../core/store.js';
import { applyTheme } from './shell.js';
import { alertDialog, confirmDialog } from './confirm.js';
import { esc, on, THEMES, toast } from './dom.js';

let tab = 'appearance';
const TABS = [['appearance', 'Appearance'], ['connection', 'Connection'], ['wardrive', 'Wardrive'], ['apis', 'API keys'], ['data', 'Data'], ['about', 'About / Legal']];

function toggle(id, label, checked, hint = '') {
  return `<label style="display:block;margin-bottom:12px"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}> ${esc(label)}${hint ? `<br><span class="muted" style="font-size:12px;margin-left:24px">${esc(hint)}</span>` : ''}</label>`;
}

export default {
  id: 'settings',
  render() {
    return `
      <h2>Settings</h2>
      <div class="tabs" id="setTabs">${TABS.map(([id, l]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div id="setBody">${this.body()}</div>`;
  },

  body() {
    const s = state.settings;
    if (tab === 'appearance') return `
      <div class="card">
        <h3>Theme</h3>
        <select id="setTheme" class="btn ghost" style="width:100%;margin-bottom:12px">
          ${THEMES.map(([v, l]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}
        </select>
        <select id="setMapStyle" class="btn ghost" style="width:100%">
          ${['system', 'light', 'dark'].map(v => `<option value="${v}" ${s.mapStyle === v ? 'selected' : ''}>Map: ${v}</option>`).join('')}
        </select>
      </div>`;

    if (tab === 'connection') return `
      <div class="card">
        <h3>Connection</h3>
        ${toggle('setFaster', 'Faster BLE transfers', s.fasterBle, 'Opt-in; may disconnect some devices. The browser negotiates MTU — this only changes write batching.')}
        ${toggle('setPills', 'Show diagnostic pills', s.diagnosticPills, 'Temperature and CPU readings from the device status.')}
        ${toggle('setConfirm', 'Confirm before stopping a wardrive', s.confirmStop)}
        ${toggle('setWake', 'Keep screen awake during operations', s.wakeLock, 'Requires a browser with Wake Lock support and a foreground tab.')}
      </div>`;

    if (tab === 'wardrive') return `
      <div class="card">
        <h3>Wardrive</h3>
        <label style="display:block;margin-bottom:12px">Distance units
          <select id="setUnits" class="btn ghost" style="margin-left:8px"><option value="km" ${s.distanceUnit === 'km' ? 'selected' : ''}>km</option><option value="mi" ${s.distanceUnit === 'mi' ? 'selected' : ''}>mi</option></select>
        </label>
        ${toggle('setAutoSave', 'Auto-save sessions', s.autoSave)}
        ${toggle('setNotify', 'Detection notifications', s.notifications, 'In-app toasts plus optional Web Notifications where supported.')}
        <button class="btn ghost" id="setGeoPerm">Request location permission</button>
      </div>`;

    if (tab === 'apis') return `
      <div class="card">
        <h3>API integrations (stored locally only)</h3>
        <p class="muted" style="font-size:12px">Keys are kept in this browser and are never sent anywhere except the service you configure them for. Nothing is uploaded automatically.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <input id="setWigle" class="btn ghost" placeholder="WiGLE token" value="${esc(s.api?.wigle || '')}" style="flex:1;min-width:180px" type="password">
          <input id="setWdg" class="btn ghost" placeholder="WDG Wars key" value="${esc(s.api?.wdg || '')}" style="flex:1;min-width:180px" type="password">
          <input id="setWardrift" class="btn ghost" placeholder="Wardrift key" value="${esc(s.api?.wardrift || '')}" style="flex:1;min-width:180px" type="password">
        </div>
        <button class="btn" id="setApiSave">Save keys</button>
      </div>`;

    if (tab === 'data') return `
      <div class="card">
        <h3>Data</h3>
        <div class="stat"><span>Saved sessions</span><b>${state.sessions.length}</b></div>
        <div class="stat"><span>Portal captures</span><b>${state.captures.length}</b></div>
        <div class="stat"><span>Remembered devices</span><b>${state.rememberedDevices.length}</b></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="btn ghost" id="setExportAll">Export all captures</button>
          <button class="btn ghost danger" id="setClearCaptures">Clear captures</button>
          <button class="btn ghost danger" id="setReset">Reset local data</button>
        </div>
      </div>`;

    return `
      <div class="card">
        <h3>About</h3>
        <div class="stat"><span>App</span><b>Biscuit Web Companion</b></div>
        <div class="stat"><span>Protocol</span><b>Public Biscuit BLE/GATT v1</b></div>
        <div class="stat"><span>Web Bluetooth</span><b>${navigator.bluetooth ? 'available' : 'unavailable'}</b></div>
        <div class="stat"><span>Secure context</span><b>${window.isSecureContext ? 'yes' : 'no'}</b></div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Authorized use</h3>
        <p class="muted">Biscuit is a security research tool. Use it only where you own the equipment or have explicit written permission. The source documentation is archived under <span class="mono">docs/wiki/</span> in the project folder.</p>
        <button class="btn ghost" id="setLicense">Review acknowledgement</button>
      </div>`;
  },

  mount(root) {
    on(root, 'click', '#setTabs button', (_e, b) => { tab = b.dataset.tab; this.renderBody(root); });
    this.wireBody(root);
  },

  renderBody(root) {
    const body = root.querySelector('#setBody');
    if (body) body.innerHTML = this.body();
    this.wireBody(root);
  },

  wireBody(root) {
    const bind = (sel, key, transform = v => v) => {
      const el = root.querySelector(sel);
      if (el) el.onchange = () => { state.settings[key] = transform(el.type === 'checkbox' ? el.checked : el.value); saveSettings(); };
    };
    const theme = root.querySelector('#setTheme');
    if (theme) theme.onchange = () => { state.settings.theme = theme.value; applyTheme(theme.value); saveSettings(); };
    bind('#setMapStyle', 'mapStyle');
    bind('#setFaster', 'fasterBle');
    bind('#setPills', 'diagnosticPills');
    bind('#setConfirm', 'confirmStop');
    bind('#setWake', 'wakeLock');
    bind('#setUnits', 'distanceUnit');
    bind('#setAutoSave', 'autoSave');
    bind('#setNotify', 'notifications');

    const geo = root.querySelector('#setGeoPerm');
    if (geo) geo.onclick = async () => {
      const { requestGeoPermission } = await import('../core/geo.js');
      toast(await requestGeoPermission() ? 'Location permission granted' : 'Location permission denied or unavailable', 'info');
    };

    const api = root.querySelector('#setApiSave');
    if (api) api.onclick = () => {
      state.settings.api = {
        wigle: root.querySelector('#setWigle').value,
        wdg: root.querySelector('#setWdg').value,
        wardrift: root.querySelector('#setWardrift').value,
      };
      saveSettings();
      toast('API keys saved locally');
    };

    const exp = root.querySelector('#setExportAll');
    if (exp) exp.onclick = async () => { const { exportCaptures } = await import('../core/exporter.js'); exportCaptures('json'); };
    const clear = root.querySelector('#setClearCaptures');
    if (clear) clear.onclick = async () => {
      const ok = await confirmDialog({ title: 'Clear captures?', body: 'Remove all locally stored portal captures?', confirmLabel: 'Clear', danger: true });
      if (!ok) return;
      await db.clear('captures'); state.captures = []; toast('Captures cleared');
    };
    const reset = root.querySelector('#setReset');
    if (reset) reset.onclick = async () => {
      const ok = await confirmDialog({ title: 'Reset local data?', body: 'This deletes all sessions, captures, settings and remembered devices from this browser.', confirmLabel: 'Reset everything', danger: true });
      if (!ok) return;
      for (const name of ['settings', 'devices', 'sessions', 'observations', 'captures', 'events']) await db.clear(name);
      location.reload();
    };
    const license = root.querySelector('#setLicense');
    if (license) license.onclick = () => alertDialog({ title: 'Authorized Use Only', body: 'Use this tool only on systems you own or are explicitly authorized to test. You are responsible for complying with all applicable laws.' });
  },
};
