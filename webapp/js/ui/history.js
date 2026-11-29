// Wardrive history: session list, filters, export, delete, report view.
import { state, db } from '../core/store.js';
import { confirmDialog } from './confirm.js';
import { esc, on, fmtNum, fmtDate, toast } from './dom.js';
import { goto } from './shell.js';

let filterText = '';
let selected = null;

export default {
  id: 'history',
  render() {
    const sessions = state.sessions.filter(s => !filterText || (s.label || s.id).toLowerCase().includes(filterText));
    return `
      <h2>Wardrive History</h2>
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
        <input id="histSearch" class="btn ghost sm" placeholder="filter sessions…" value="${esc(filterText)}" style="flex:1;min-width:200px">
        <button class="btn ghost sm" id="histRefresh">↻ Refresh</button>
      </div>
      ${sessions.length ? `<div class="grid g2">${sessions.map(s => `
        <div class="card">
          <h3>${esc(s.label || 'Untitled wardrive')}</h3>
          <div class="stat"><span>Started</span><b>${fmtDate(s.startedAt)}</b></div>
          <div class="stat"><span>Mode</span><b>${esc(s.mode || '—')}</b></div>
          <div class="stat"><span>AP / BT / Flock</span><b>${fmtNum(s.counts?.ap)} / ${fmtNum(s.counts?.bt)} / ${fmtNum(s.counts?.flock)}</b></div>
          <div class="stat"><span>Route points</span><b>${fmtNum((s.route || []).length)}</b></div>
          <div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap">
            <button class="btn ghost sm" data-report="${esc(s.id)}">View report</button>
            <button class="btn ghost sm" data-export-json="${esc(s.id)}">JSON</button>
            <button class="btn ghost sm" data-export-csv="${esc(s.id)}">CSV</button>
            <button class="btn ghost sm danger" data-delete="${esc(s.id)}">Delete</button>
          </div>
        </div>`).join('')}</div>` : '<div class="empty">No saved sessions yet. Start a wardrive from the Wardrive tab.</div>'}
      <div id="histReport" style="margin-top:14px">${this.report()}</div>`;
  },

  report() {
    if (!selected) return '';
    const s = state.sessions.find(x => x.id === selected);
    if (!s) return '';
    return `<div class="card">
      <h3>Report · ${esc(s.label || s.id)}</h3>
      <div class="stat"><span>Duration</span><b>${Math.round(((s.endedAt || Date.now()) - s.startedAt) / 1000)} s</b></div>
      <div class="stat"><span>Unique observations</span><b>${fmtNum(s.counts?.unique || 0)}</b></div>
      <div class="stat"><span>Upload status</span><b>${esc(s.upload?.status || 'not uploaded')}</b></div>
      <p class="muted" style="font-size:12px;margin-top:10px">Detailed WiFi / BLE / notable breakdowns appear in the exported JSON report.</p>
    </div>`;
  },

  mount(root) {
    root.querySelector('#histSearch').oninput = e => {
      filterText = e.target.value.toLowerCase();
      const cards = root.querySelectorAll('.grid.g2 > .card');
      cards.forEach(c => { c.classList.toggle('hidden', !!filterText && !c.textContent.toLowerCase().includes(filterText)); });
    };
    root.querySelector('#histRefresh').onclick = async () => {
      state.sessions = (await db.getAll('sessions')).sort((a, b) => b.startedAt - a.startedAt);
      toast('History refreshed');
      this._rerender?.(root);
      goto('history');
    };
    on(root, 'click', '[data-report]', (_e, b) => { selected = b.dataset.report; const el = root.querySelector('#histReport'); if (el) el.innerHTML = this.report(); });
    on(root, 'click', '[data-export-json]', async (_e, b) => {
      const { exportSession } = await import('../core/exporter.js');
      await exportSession(b.dataset.exportJson, 'json');
    });
    on(root, 'click', '[data-export-csv]', async (_e, b) => {
      const { exportSession } = await import('../core/exporter.js');
      await exportSession(b.dataset.exportCsv, 'csv');
    });
    on(root, 'click', '[data-delete]', async (_e, b) => {
      const ok = await confirmDialog({ title: 'Delete session?', body: 'This removes the session and its observations from this browser.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      await db.delete('sessions', b.dataset.delete);
      const obs = await db.bySession(b.dataset.delete);
      for (const o of obs) await db.delete('observations', o.id);
      state.sessions = state.sessions.filter(s => s.id !== b.dataset.delete);
      goto('history');
    });
  },
};
