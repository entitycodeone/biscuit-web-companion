// WiFi tools: scanning/sniffing, attacks, network scanners, captive portal hub.
import { bus } from '../core/bus.js';
import { state } from '../core/store.js';
import { device } from '../core/device.js';
import { WIFI_SCANS, WIFI_ATTACKS, buildWifiAttack, buildPortalStart } from '../core/commands.js';
import { confirmDialog } from './confirm.js';
import { goto } from './shell.js';
import { esc, on, fmtNum, fmtTime, toast } from './dom.js';

let tab = 'sniff';
let portalTab = 'mine';
let portalList = [];

const TABS = [['sniff', 'Sniffing'], ['attacks', 'Attacks'], ['scanners', 'Scanners'], ['portal', 'Captive Portal']];

function recordsOf(types, limit = 60) {
  return state.terminal.filter(m => m.type === 'DATA' && types.includes(m.record?.type)).slice(-limit).map(m => m.record).reverse();
}

function scanRows() {
  const rows = recordsOf(['AP', 'NODEAP', 'STA', 'PROBE', 'BEACON', 'DEAUTH', 'PWN', 'PINE'], 80);
  if (!rows.length) return '<div class="empty">No observations yet. Start a scan to populate this table.</div>';
  return `<div class="scroll"><table><thead><tr><th>Type</th><th>SSID / identity</th><th>MAC / BSSID</th><th>Ch</th><th>RSSI</th><th>Detail</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.type)}</td><td>${esc(r.ssid || r.name || r.identity || '')}</td>
      <td class="mono">${esc(r.mac || r.bssid || r.src || '')}</td><td>${r.channel ?? ''}</td>
      <td>${r.rssi ?? ''}</td><td>${esc(r.security || r.kind || r.detection || '')}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function capturesRows() {
  if (!state.captures.length) return '<div class="empty">No captured credentials yet.</div>';
  return `<div class="scroll"><table><thead><tr><th>Time</th><th>Portal</th><th>Email</th><th>Password</th></tr></thead><tbody>
    ${state.captures.slice(0, 100).map(c => `<tr><td>${fmtTime(c.ts)}</td><td>${esc(c.portal)}</td><td>${esc(c.email)}</td><td>${esc('•'.repeat(Math.min(8, String(c.password || '').length)))}</td></tr>`).join('')}
  </tbody></table></div>`;
}

export default {
  id: 'wifi',

  render() {
    return `
      <h2>WiFi Tools</h2>
      <div class="tabs" id="wifiTabs">
        ${TABS.map(([id, label]) => `<button data-tab="${id}" class="${tab === id ? 'active' : ''}">${label}</button>`).join('')}
      </div>
      <div id="wifiBody">${this.body()}</div>`;
  },

  body() {
    if (tab === 'sniff') return `
      <div class="grid g2">
        <div class="card">
          <h3>Scan / sniff mode</h3>
          <select id="wfScan" class="btn ghost" style="width:100%;margin-bottom:10px">
            ${WIFI_SCANS.map(s => `<option value="${s.id}">${esc(s.label)} — ${esc(s.cmd)}</option>`).join('')}
          </select>
          <p class="muted" id="wfHint">${esc(WIFI_SCANS[0].hint)}</p>
          ${state.operation.active ? '<button class="btn danger" id="wfStop">⏻ Stop current operation</button>' : '<button class="btn" id="wfStart">▶ Start scan</button>'}
          <button class="btn ghost" id="wfExport">Export results</button>
        </div>
        <div class="card">
          <h3>Scan statistics</h3>
          <div class="stat"><span>APs</span><b>${fmtNum(state.stats.ap)}</b></div>
          <div class="stat"><span>Bluetooth</span><b>${fmtNum(state.stats.bt)}</b></div>
          <div class="stat"><span>Packets</span><b>${fmtNum(state.stats.packets)}</b></div>
          <div class="stat"><span>Unique devices</span><b>${fmtNum(state.stats.unique)}</b></div>
        </div>
      </div>
      <div class="card" style="margin-top:14px"><h3>Live results</h3><div id="wfRows">${scanRows()}</div></div>`;

    if (tab === 'attacks') return `
      <div class="notice">⚠ Authorized testing only. These attacks disrupt real networks and devices. Confirm you own or have written permission for every target.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Attack</h3>
          <select id="wfAttack" class="btn ghost" style="width:100%;margin-bottom:10px">
            ${WIFI_ATTACKS.map(a => `<option value="${a.id}">${esc(a.label)}</option>`).join('')}
          </select>
          <div id="wfAttackFields"></div>
          <label style="margin:12px 0"><input type="checkbox" id="wfAuth"> I am authorized to test the selected targets</label>
          <br>
          ${state.operation.active ? '<button class="btn danger" id="wfStop">⏻ Stop attack</button>' : '<button class="btn danger" id="wfAttackStart">▶ Start attack</button>'}
        </div>
        <div class="card">
          <h3>Attack telemetry</h3>
          <div class="stat"><span>Type</span><b id="wfAtkType">—</b></div>
          <div class="stat"><span>Packets sent</span><b id="wfAtkPkts">0</b></div>
          <div class="stat"><span>Targets</span><b id="wfAtkTargets">0</b></div>
          <div class="stat"><span>Duration</span><b id="wfAtkDur">0s</b></div>
          <p class="muted" style="font-size:12px;margin-top:12px">Live <span class="mono">DATA:ATTACK</span> lines update every 2s.</p>
        </div>
      </div>`;

    if (tab === 'scanners') return `
      <div class="notice info">These scanners join a target Wi-Fi network from the device side. The public Biscuit GATT command reference does not document a wire command for this feature, so it cannot be driven from the browser without an undocumented command. The form is provided for parity and documentation; use a firmware release that exposes a documented command if you need it.</div>
      <div class="card">
        <h3>Network scanner</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <input id="wfNetSsid" placeholder="WiFi SSID" style="flex:1;min-width:180px">
          <input id="wfNetPass" placeholder="Password" type="password" style="flex:1;min-width:180px">
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <select id="wfNetType" class="btn ghost">
            <option value="ping">Ping scan</option><option value="arp">ARP scan</option>
            <option value="port">Port scan</option><option value="ssh">SSH scan</option><option value="telnet">Telnet scan</option>
          </select>
          <button class="btn" disabled title="No documented GATT command">▶ Start (unavailable)</button>
          <button class="btn ghost" data-go="terminal">Open Terminal →</button>
        </div>
        <p class="muted" style="font-size:12px;margin-top:10px">Credentials entered here are never sent by the web app and are not stored.</p>
      </div>`;

    // Portal hub
    const ptabs = [['mine', 'My Portals'], ['browse', 'Browse'], ['custom', 'Custom'], ['captures', 'Captures']];
    let body = '';
    if (portalTab === 'mine') body = `
      <div class="card">
        <h3>On-device portal library</h3>
        <button class="btn ghost sm" id="wfPortalList">↻ Refresh list</button>
        <div id="wfPortalItems" style="margin-top:12px">${portalList.length ? portalList.map(p => `
          <div class="stat"><span>${esc(p.name || p.file)} <span class="badge">${esc(Math.round((p.size || 0) / 1024))} KB</span></span>
          <span><button class="btn ghost sm" data-portal="${esc(p.file)}">Select</button>
          <button class="btn ghost sm" data-delete="${esc(p.file)}">Delete</button></span></div>`).join('') : '<p class="muted">No portals loaded. Use Browse or Custom to add one.</p>'}</div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Launch Evil Portal</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="wfPortalSsid" placeholder="SSID" value="Free_Airport_WiFi" style="flex:1;min-width:160px">
          <input id="wfPortalBssid" placeholder="BSSID (optional)" style="flex:1;min-width:160px">
          <select id="wfPortalCh" class="btn ghost"><option>1</option><option>6</option><option>11</option></select>
          <input id="wfPortalFile" placeholder="Portal file" style="flex:1;min-width:160px">
          <label><input type="checkbox" id="wfPortalDeauth"> deauth</label>
        </div>
        <label style="margin:12px 0"><input type="checkbox" id="wfAuth"> I am authorized to capture credentials from users of this network</label>
        <br><button class="btn danger" id="wfPortalStart">▶ Start portal</button>
      </div>`;
    else if (portalTab === 'browse') body = `
      <div class="card">
        <h3>Browse remote portal manifest</h3>
        <p class="muted">Downloads the manifest of portals available from the configured upstream server.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="wfRemoteSsid" placeholder="WiFi SSID" style="flex:1;min-width:180px">
          <input id="wfRemotePass" placeholder="WiFi password" type="password" style="flex:1;min-width:180px">
          <button class="btn" id="wfRemoteFetch">Fetch manifest</button>
        </div>
        <div id="wfRemoteList" style="margin-top:12px"></div>
      </div>`;
    else if (portalTab === 'custom') body = `
      <div class="card">
        <h3>Custom portal (device-hosted upload AP)</h3>
        <div class="notice info">Start <span class="mono">Biscuit-Upload</span> on the device, connect to it, then upload an HTML file of at most 30 KB from this page.</div>
        <button class="btn ghost" id="wfUploadStart">Start Biscuit-Upload AP</button>
        <input type="file" id="wfPortalFileInput" accept=".html,text/html" style="display:block;margin:12px 0">
        <button class="btn" id="wfPortalUpload" disabled>Upload portal</button>
      </div>`;
    else body = `
      <div class="card">
        <h3>Captured credentials</h3>
        <button class="btn ghost sm" id="wfCredsFetch">↻ Fetch from device</button>
        <button class="btn ghost sm" data-export="captures">Export CSV</button>
        <button class="btn ghost sm" id="wfCredsClear">Clear</button>
        <div id="wfCaptures" style="margin-top:12px">${capturesRows()}</div>
      </div>`;

    return `
      <div class="notice">⚠ Credential capture. Only deploy portals on networks and users you are explicitly authorized to test.</div>
      <div class="tabs" id="portalTabs">
        ${ptabs.map(([id, label]) => `<button data-ptab="${id}" class="${portalTab === id ? 'active' : ''}">${label}</button>`).join('')}
      </div>
      ${body}`;
  },

  // Root-level listeners are attached once per mounted DOM tree.
  mount(root) {
    if (!root.dataset.wifiWired) {
      root.dataset.wifiWired = '1';
      on(root, 'click', '#wifiTabs button', (_e, btn) => {
        tab = btn.dataset.tab;
        root.querySelectorAll('#wifiTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
        this.renderBody(root);
      });
      on(root, 'click', '#portalTabs button', (_e, btn) => { portalTab = btn.dataset.ptab; this.renderBody(root); });
      on(root, 'click', '[data-go]', (_e, btn) => goto(btn.dataset.go));
      on(root, 'click', '[data-portal]', (_e, btn) => {
        const input = root.querySelector('#wfPortalFile');
        if (input) input.value = btn.dataset.portal;
      });
      on(root, 'click', '[data-delete]', async (_e, btn) => {
        const ok = await confirmDialog({ title: 'Delete portal?', body: `Delete ${btn.dataset.delete} from the device?`, confirmLabel: 'Delete', danger: true });
        if (ok) device.send('portaldelete', { file: btn.dataset.delete });
      });
      on(root, 'click', '[data-export]', async () => {
        const { exportCaptures } = await import('../core/exporter.js');
        exportCaptures('csv');
      });
    }
    this.wireBody(root);
  },

  renderBody(root) {
    const body = root.querySelector('#wifiBody');
    if (body) body.innerHTML = this.body();
    this.wireBody(root);
  },

  wireBody(root) {
    const scanSel = root.querySelector('#wfScan');
    if (scanSel) scanSel.onchange = () => {
      const s = WIFI_SCANS.find(x => x.id === scanSel.value);
      const hint = root.querySelector('#wfHint');
      if (hint && s) hint.textContent = s.hint;
    };
    const start = root.querySelector('#wfStart');
    if (start) start.onclick = () => {
      const s = WIFI_SCANS.find(x => x.id === scanSel.value) || WIFI_SCANS[0];
      device.startOperation({ cmd: s.cmd, label: s.label });
    };
    const stop = root.querySelector('#wfStop');
    if (stop) stop.onclick = () => device.stop();
    const exp = root.querySelector('#wfExport');
    if (exp) exp.onclick = async () => {
      const { exportWireLog } = await import('../core/exporter.js');
      exportWireLog();
    };

    const attackSel = root.querySelector('#wfAttack');
    if (attackSel) {
      const fields = root.querySelector('#wfAttackFields');
      const drawFields = () => {
        const a = WIFI_ATTACKS.find(x => x.id === attackSel.value);
        if (!a) return;
        let html = '';
        if (a.id === 'deauth') html = `<select id="wfAtkMode" class="btn ghost" style="width:100%;margin-bottom:8px"><option value="basic">basic</option><option value="targeted">targeted</option><option value="manual">manual</option></select><input id="wfAtkTargets" placeholder="targets=BSSID,Ch;…" style="width:100%">`;
        else if (a.id === 'beacon') html = `<select id="wfAtkMode" class="btn ghost" style="width:100%;margin-bottom:8px"><option value="random">random</option><option value="list">list</option><option value="aplist">aplist</option><option value="funny">funny</option></select><input id="wfAtkTargets" placeholder="SSID1;SSID2" style="width:100%">`;
        else if (a.id === 'probe') html = '<input id="wfAtkTargets" placeholder="SSID,BSSID,Channel;…" style="width:100%">';
        else if (a.id === 'badmsg' || a.id === 'sleep') html = '<label style="margin-bottom:8px"><input type="checkbox" id="wfAtkTargeted"> targeted</label><input id="wfAtkTargets" placeholder="StationMAC,APBSSID,Channel,APSSID;…" style="width:100%">';
        fields.innerHTML = html;
      };
      drawFields();
      attackSel.onchange = drawFields;
      const atkStart = root.querySelector('#wfAttackStart');
      if (atkStart) atkStart.onclick = async () => {
        if (!root.querySelector('#wfAuth').checked) { toast('Confirm authorization first.', 'warn'); return; }
        const type = attackSel.value;
        const opts = {
          mode: root.querySelector('#wfAtkMode')?.value,
          targets: root.querySelector('#wfAtkTargets')?.value,
          ssids: type === 'beacon' ? root.querySelector('#wfAtkTargets')?.value : undefined,
          targeted: root.querySelector('#wfAtkTargeted')?.checked,
        };
        const ok = await confirmDialog({ title: `Start ${type} attack?`, body: `Type: ${type}\nTargets: ${opts.targets || 'device default'}\nConfirm you are authorized to disrupt these targets.`, confirmLabel: 'Start attack', danger: true });
        if (!ok) return;
        const built = buildWifiAttack(type, opts);
        device.startOperation({ ...built, label: `Attack · ${type}` });
      };
    }

    const listBtn = root.querySelector('#wfPortalList');
    if (listBtn) listBtn.onclick = () => device.send('portallist');
    const pstart = root.querySelector('#wfPortalStart');
    if (pstart) pstart.onclick = async () => {
      if (!root.querySelector('#wfAuth').checked) { toast('Confirm authorization first.', 'warn'); return; }
      const ok = await confirmDialog({ title: 'Start Evil Portal?', body: 'This broadcasts a captive portal and captures submitted credentials. Only proceed on networks you are authorized to test.', confirmLabel: 'Start portal', danger: true });
      if (!ok) return;
      const built = buildPortalStart({
        ssid: root.querySelector('#wfPortalSsid').value,
        bssid: root.querySelector('#wfPortalBssid').value,
        channel: root.querySelector('#wfPortalCh').value,
        file: root.querySelector('#wfPortalFile').value,
        deauth: root.querySelector('#wfPortalDeauth').checked ? 'true' : undefined,
      });
      device.startOperation({ ...built, label: 'Evil Portal' });
    };
    const remote = root.querySelector('#wfRemoteFetch');
    if (remote) remote.onclick = () => device.send('portalremote', {
      ssid: root.querySelector('#wfRemoteSsid').value,
      password: root.querySelector('#wfRemotePass').value,
    });
    const uploadStart = root.querySelector('#wfUploadStart');
    if (uploadStart) uploadStart.onclick = () => {
      device.send('portalstart', { ssid: 'Biscuit-Upload' });
      toast('Upload AP started. Connect to it, then choose a file.', 'info');
    };
    const fileInput = root.querySelector('#wfPortalFileInput');
    if (fileInput) fileInput.onchange = () => {
      const b = root.querySelector('#wfPortalUpload');
      if (b) b.disabled = !fileInput.files.length;
    };
    const upload = root.querySelector('#wfPortalUpload');
    if (upload) upload.onclick = () => { toast('HTTP upload to the device AP must be handled by device firmware; no documented GATT command exists for file upload.', 'warn'); };
    const creds = root.querySelector('#wfCredsFetch');
    if (creds) creds.onclick = () => device.send('portalcreds');
    const clear = root.querySelector('#wfCredsClear');
    if (clear) clear.onclick = async () => {
      const ok = await confirmDialog({ title: 'Clear captures?', body: 'Remove all locally stored captured credentials?', confirmLabel: 'Clear', danger: true });
      if (ok) device.send('portalclearcreds');
    };
  },

  refresh(root) {
    if (tab === 'sniff') {
      const rows = root.querySelector('#wfRows');
      if (rows) rows.innerHTML = scanRows();
    }
    if (tab === 'attacks') {
      const atk = state.operation.counters?.attack;
      const set = (sel, v) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
      set('#wfAtkType', atk?.attack || '—');
      set('#wfAtkPkts', String(atk?.packets ?? 0));
      set('#wfAtkTargets', String(atk?.count ?? 0));
      set('#wfAtkDur', `${atk?.duration ?? 0}s`);
    }
    if (tab === 'portal' && portalTab === 'captures') {
      const el = root.querySelector('#wfCaptures');
      if (el) el.innerHTML = capturesRows();
    }
  },
};

// Populate the on-device portal list when PORTALLIST arrives.
bus.on('line', msg => {
  if (msg.type === 'DATA' && msg.subtype === 'PORTALLIST' && msg.record?.json) {
    const j = msg.record.json;
    portalList = j.portals || j.files || [];
  }
});
