// Bluetooth: detection profiles, Flock fingerprinting, spoofing attacks.
import { state } from '../core/store.js';
import { device } from '../core/device.js';
import { BT_SCANS, BT_ATTACKS, buildFlockSig, buildBtAttack } from '../core/commands.js';
import { confirmDialog } from './confirm.js';
import { esc, on, fmtNum, toast } from './dom.js';

let tab = 'scan';

function btRows() {
  const rows = state.terminal.filter(m => m.type === 'DATA' && ['BT', 'NODEBT', 'FLOCK', 'FLOCKSIG', 'PROBE'].includes(m.record?.type)).slice(-80).map(m => m.record).reverse();
  if (!rows.length) return '<div class="empty">No Bluetooth observations yet.</div>';
  return `<div class="scroll"><table><thead><tr><th>Type</th><th>Name</th><th>MAC</th><th>RSSI</th><th>Kind</th><th>SF</th><th>Payload</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.type)}</td><td>${esc(r.name || '')}</td><td class="mono">${esc(r.mac || '')}</td>
      <td>${r.rssi ?? ''}</td><td>${esc(r.kind || r.method || '')}</td><td>${esc(r.sf || '')}</td>
      <td class="mono" style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${esc(r.payloadHex || '')}</td></tr>`).join('')}
  </tbody></table></div>`;
}

export default {
  id: 'bluetooth',

  render() {
    return `
      <h2>Bluetooth</h2>
      <div class="tabs" id="btTabs">
        <button data-tab="scan" class="${tab === 'scan' ? 'active' : ''}">Scanning / Detection</button>
        <button data-tab="attacks" class="${tab === 'attacks' ? 'active' : ''}">Attacks</button>
      </div>
      <div id="btBody">${this.body()}</div>`;
  },

  body() {
    if (tab === 'scan') return `
      <div class="grid g2">
        <div class="card">
          <h3>Detection profile</h3>
          <select id="btProfile" class="btn ghost" style="width:100%;margin-bottom:10px">
            ${BT_SCANS.map(s => `<option value="${s.id}">${esc(s.label)}</option>`).join('')}
            <option value="flocksig">Flock IE fingerprint (isolated)</option>
          </select>
          <div id="btProfileFields"></div>
          ${state.operation.active ? '<button class="btn danger" id="btStop">⏻ Stop scan</button>' : '<button class="btn" id="btStart">▶ Start scan</button>'}
        </div>
        <div class="card">
          <h3>Counters</h3>
          <div class="stat"><span>Bluetooth devices</span><b>${fmtNum(state.stats.bt)}</b></div>
          <div class="stat"><span>Flock / notable</span><b>${fmtNum(state.stats.flock)}</b></div>
          <div class="stat"><span>Unique</span><b>${fmtNum(state.stats.unique)}</b></div>
          <p class="muted" style="font-size:12px;margin-top:10px">Flock classification is evidence-based (OUI matches are “suspected”), not confirmation.</p>
        </div>
      </div>
      <div class="card" style="margin-top:14px"><h3>Live results</h3><div id="btRows">${btRows()}</div></div>`;

    return `
      <div class="notice">⚠ Authorized testing only. Spoofing attacks present pairing prompts to nearby devices. Confirm you have permission before starting.</div>
      <div class="grid g2">
        <div class="card">
          <h3>Bluetooth attack</h3>
          <select id="btAttack" class="btn ghost" style="width:100%;margin-bottom:10px">
            ${BT_ATTACKS.map(a => `<option value="${a.id}">${esc(a.label)}</option>`).join('')}
          </select>
          <div id="btAttackFields"></div>
          <label style="margin:12px 0"><input type="checkbox" id="btAuth"> I am authorized to test nearby devices</label>
          <br>${state.operation.active ? '<button class="btn danger" id="btStop">⏻ Stop attack</button>' : '<button class="btn danger" id="btAttackStart">▶ Start attack</button>'}
        </div>
        <div class="card">
          <h3>Attack telemetry</h3>
          <div class="stat"><span>Type</span><b id="btAtkType">—</b></div>
          <div class="stat"><span>Packets</span><b id="btAtkPkts">0</b></div>
          <div class="stat"><span>Variants</span><b id="btAtkVariants">0</b></div>
          <div class="stat"><span>Duration</span><b id="btAtkDur">0s</b></div>
        </div>
      </div>`;
  },

  mount(root) {
    if (!root.dataset.btWired) {
      root.dataset.btWired = '1';
      on(root, 'click', '#btTabs button', (_e, btn) => {
        tab = btn.dataset.tab;
        root.querySelectorAll('#btTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
        this.renderBody(root);
      });
      on(root, 'click', '#btStop', () => device.stop());
    }
    this.wireBody(root);
  },

  renderBody(root) {
    const body = root.querySelector('#btBody');
    if (body) body.innerHTML = this.body();
    this.wireBody(root);
  },

  wireBody(root) {
    const profileSel = root.querySelector('#btProfile');
    if (profileSel) {
      const fields = root.querySelector('#btProfileFields');
      const draw = () => {
        if (profileSel.value === 'flocksig') {
          fields.innerHTML = `
            <label style="display:block;margin-bottom:8px"><input type="checkbox" id="fsOui" checked> require curated OUI prefix</label>
            <select id="fsBand" class="btn ghost" style="width:100%;margin-bottom:8px"><option value="both">both bands</option><option value="2.4">2.4 GHz</option><option value="5">5 GHz</option></select>
            <label style="display:block"><input type="checkbox" id="fsSweep"> full sweep</label>`;
        } else if (profileSel.value === 'airtag') {
          fields.innerHTML = '<p class="muted">Captured AirTag payloads are retained so they can be used for spoofing later.</p>';
        } else fields.innerHTML = '';
      };
      draw();
      profileSel.onchange = draw;
      const start = root.querySelector('#btStart');
      if (start) start.onclick = async () => {
        if (profileSel.value === 'flocksig') {
          const built = buildFlockSig({
            requireOui: fields.querySelector('#fsOui')?.checked,
            band: fields.querySelector('#fsBand')?.value,
            fullSweep: fields.querySelector('#fsSweep')?.checked,
          });
          await device.startOperation({ ...built, label: 'Flock IE fingerprint' });
        } else {
          const s = BT_SCANS.find(x => x.id === profileSel.value) || BT_SCANS[0];
          await device.startOperation({ cmd: s.cmd, params: s.params, label: `BT scan · ${s.label}` });
        }
      };
    }

    const attackSel = root.querySelector('#btAttack');
    if (attackSel) {
      const fields = root.querySelector('#btAttackFields');
      const draw = () => {
        fields.innerHTML = attackSel.value === 'bt_airtag'
          ? '<input id="btPayload" placeholder="22-byte payload hex (preferred)" style="width:100%;margin-bottom:8px"><input id="btMac" placeholder="or MAC from last scan" style="width:100%">'
          : '';
      };
      draw();
      attackSel.onchange = draw;
      const start = root.querySelector('#btAttackStart');
      if (start) start.onclick = async () => {
        if (!root.querySelector('#btAuth').checked) { toast('Confirm authorization first.', 'warn'); return; }
        const type = attackSel.value;
        const opts = {
          payload: fields.querySelector('#btPayload')?.value,
          mac: fields.querySelector('#btMac')?.value,
        };
        const ok = await confirmDialog({ title: `Start ${type}?`, body: 'This spoofs Bluetooth pairing advertisements to nearby devices. Confirm you are authorized to test this area.', confirmLabel: 'Start attack', danger: true });
        if (!ok) return;
        const built = buildBtAttack(type, opts);
        device.startOperation({ ...built, label: `Attack · ${type}` });
      };
    }
  },

  refresh(root) {
    if (tab === 'scan') {
      const rows = root.querySelector('#btRows');
      if (rows) rows.innerHTML = btRows();
    } else {
      const atk = state.operation.counters?.attack;
      const set = (sel, v) => { const el = root.querySelector(sel); if (el) el.textContent = v; };
      set('#btAtkType', atk?.attack || '—');
      set('#btAtkPkts', String(atk?.packets ?? 0));
      set('#btAtkVariants', String(atk?.count ?? 0));
      set('#btAtkDur', `${atk?.duration ?? 0}s`);
    }
  },
};
