// Device management: node roster and firmware update flow.
import { bus } from '../core/bus.js';
import { state } from '../core/store.js';
import { device } from '../core/device.js';
import { buildOta } from '../core/commands.js';
import { confirmDialog } from './confirm.js';
import { esc, on, toast } from './dom.js';

// ---------------------------------------------------------------------------
// Node Management
// ---------------------------------------------------------------------------
export const nodes = {
  id: 'nodes',
  render() {
    const d = state.connection.detail || {};
    const link = d.nodeLink || d.node || {};
    return `
      <h2>Node Management</h2>
      <div class="notice info">No public GATT command documents node discovery, role assignment or firmware deployment. This page shows the node link data exposed by the Status characteristic and records the documented workflow.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Link status (from Status characteristic)</h3>
          <div class="stat"><span>Node link</span><b>${esc(link.state || d.c5Link || 'unknown')}</b></div>
          <div class="stat"><span>Role</span><b>${esc(link.role || 'not reported')}</b></div>
          <div class="stat"><span>Connected nodes</span><b>${esc(link.count ?? '—')}</b></div>
          <div class="stat"><span>RSSI</span><b>${esc(link.rssi ?? '—')}</b></div>
          <button class="btn ghost sm" id="nodeRefresh">↻ Refresh status</button>
        </div>
        <div class="card">
          <h3>Local roster</h3>
          <div class="empty">No nodes saved in this browser. The native app stores its own roster; no import command is documented.</div>
          <div class="stat"><span>Wardrive role defaults</span><b>All / Node / Manager</b></div>
          <div class="stat"><span>Secure / Extended capacity</span><b>6 / 20</b></div>
          <div class="stat"><span>Concurrent node firmware</span><b>≤ 4</b></div>
        </div>
      </div>`;
  },
  mount(root) {
    const b = root.querySelector('#nodeRefresh');
    if (b) b.onclick = async () => { const { ble } = await import('../core/ble.js'); await ble.readStatus(); toast('Status refreshed'); };
  },
};

// ---------------------------------------------------------------------------
// Firmware Update
// ---------------------------------------------------------------------------
let otaStage = '';
let manifest = null;

bus.on('ota', ({ stage }) => { otaStage = stage || ''; });

function b64(s) { return btoa(unescape(encodeURIComponent(s))); }

export const firmware = {
  id: 'firmware',
  render() {
    const d = state.connection;
    const proto = state.device.otaProtocol || 1;
    const battery = d.battery ?? -1;
    const gate = battery < 0 || battery >= 30;
    const entry = manifest?.firmware?.[0];
    return `
      <h2>Firmware Update</h2>
      <div class="notice">⚠ Do not interrupt power during an update. Keep this tab open; the browser cannot complete an OTA in the background.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Current version</h3>
          <div class="stat"><span>Model</span><b>${esc(d.model || '—')}</b></div>
          <div class="stat"><span>C5 / WROOM</span><b>${esc(d.firmware || '—')} / ${esc(d.software || '—')}</b></div>
          <div class="stat"><span>OTA protocol</span><b>v${proto}</b></div>
          <div class="stat"><span>Battery</span><b class="${gate ? 'ok' : 'warn'}">${battery >= 0 ? battery + '%' : 'unknown'}${gate ? '' : ' — below 30%'}</b></div>
          <div class="stat"><span>Partition</span><b>${esc(state.device.partitions?.c5 || '—')}</b></div>
        </div>
        <div class="card">
          <h3>Manifest</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select id="fwChannel" class="btn ghost"><option value="Prod">Production</option><option value="Beta">Beta</option></select>
            <button class="btn ghost" id="fwCheck">Check for updates</button>
          </div>
          <div id="fwAvailable" style="margin-top:12px">${entry ? `
            <div class="stat"><span>Available</span><b>${esc(entry.version || entry.tag || 'unknown')}</b></div>
            <div class="stat"><span>Size</span><b>${esc(entry.size ?? '—')} bytes</b></div>
            <a href="${esc(entry.notes_url || entry.notes || '#')}" target="_blank" rel="noopener">Release notes</a>` : '<p class="muted">No manifest loaded.</p>'}</div>
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Start update</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="fwSsid" placeholder="WiFi SSID" style="flex:1;min-width:180px">
          <input id="fwPass" placeholder="WiFi password" type="password" style="flex:1;min-width:180px">
          <label><input type="checkbox" id="fwForce"> force reflash</label>
          <button class="btn" id="fwStart" ${gate ? '' : 'disabled'}>Start update</button>
          <button class="btn danger" id="fwCancel">Cancel OTA</button>
        </div>
        ${proto === 1 ? '<p class="warn" style="font-size:12px">OTA v1 cannot represent empty passwords. Leave the password field blank only if the network is open and firmware supports it.</p>' : ''}
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Progress</h3>
        <div class="mono" id="fwStage">${esc(otaStage || 'Idle')}</div>
        <div class="muted" style="font-size:12px;margin-top:8px">The UI remains in “Verifying” across device reboots. Verify the final version and partition after completion.</div>
      </div>`;
  },
  mount(root) {
    root.querySelector('#fwCheck').onclick = async () => {
      const channel = root.querySelector('#fwChannel').value;
      const product = (state.connection.model || 'biscuit').toLowerCase().replace(/\s+/g, '-');
      try {
        const res = await fetch(`https://firmware.biscuitshop.us/${encodeURIComponent(product)}/${channel}/manifest.json`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        manifest = await res.json();
        const entry = manifest?.firmware?.[0];
        const el = root.querySelector('#fwAvailable');
        if (el) el.innerHTML = entry
          ? `<div class="stat"><span>Available</span><b>${esc(entry.version || entry.tag || 'unknown')}</b></div><div class="stat"><span>Size</span><b>${esc(entry.size ?? '—')} bytes</b></div>`
          : '<p class="muted">No firmware entries in manifest.</p>';
        toast('Manifest loaded');
      } catch (err) {
        toast(`Manifest unavailable: ${err.message}`, 'warn');
      }
    };
    root.querySelector('#fwStart').onclick = async () => {
      const ssid = root.querySelector('#fwSsid').value;
      const pass = root.querySelector('#fwPass').value;
      const proto = state.device.otaProtocol || 1;
      const ok = await confirmDialog({ title: 'Start firmware update?', body: 'Keep this tab open and do not power off the device. The update cannot be resumed by the browser after a disconnect.', confirmLabel: 'Start update' });
      if (!ok) return;
      const built = buildOta({
        protocol: proto, ssid, password: pass,
        ssidB64: b64(ssid), passB64: b64(pass),
        channel: root.querySelector('#fwChannel').value.toLowerCase(),
        mode: root.querySelector('#fwForce').checked ? 'force' : 'normal',
      });
      try { await device.send('ota', {}, { raw: built.raw }); toast('OTA accepted — watch progress below'); }
      catch (err) { toast(err.message, 'err'); }
    };
    root.querySelector('#fwCancel').onclick = async () => {
      const ok = await confirmDialog({ title: 'Cancel OTA?', body: 'Cancellation is only accepted before the verified boot partition is committed.', confirmLabel: 'Cancel OTA', danger: true });
      if (ok) device.send('ota', {}, { raw: 'CMD:ota:cancel:\n' });
    };
  },
  refresh(root) {
    const el = root.querySelector('#fwStage');
    if (el) el.textContent = otaStage || (state.device.ota?.result ? `Last: ${state.device.ota.result}` : 'Idle');
  },
};
