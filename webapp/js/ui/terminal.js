// Terminal: raw bidirectional protocol log + direct command composer.
import { bus } from '../core/bus.js';
import { state, terminalPush } from '../core/store.js';
import { device } from '../core/device.js';
import { esc, on, fmtTime, toast } from './dom.js';

let filter = 'all';
let search = '';
let paused = false;
let autoscroll = true;

function lineHTML(m) {
  const dir = m.dir === 'out' ? '→' : '←';
  let cls = 'in';
  if (m.dir === 'out') cls = 'out';
  else if (m.type === 'STATUS') cls = 'status';
  else if (m.type === 'DATA') cls = 'data';
  else if (m.type === 'RSP') cls = m.ok === false ? 'error' : 'status';
  else if (m.type === 'ERROR') cls = 'error';
  else if (m.type === 'TIME') cls = 'time';
  const when = new Date(m.ts).toLocaleTimeString([], { hour12: false }) + '.' + String(m.ts % 1000).padStart(3, '0');
  return `<div><span class="t">${when}</span> <span class="${cls}">${dir} ${esc(m.raw)}</span></div>`;
}

function matches(m) {
  if (filter !== 'all' && m.type !== filter) return false;
  if (search && !String(m.raw).toLowerCase().includes(search)) return false;
  return true;
}

function renderLines(root) {
  const term = root.querySelector('#termLog');
  if (!term) return;
  const lines = state.terminal.filter(matches);
  term.innerHTML = lines.length
    ? lines.slice(-1500).map(lineHTML).join('')
    : '<div class="muted">No matching lines.</div>';
  if (autoscroll) term.scrollTop = term.scrollHeight;
}

export default {
  id: 'terminal',

  render() {
    return `
      <h2>Terminal</h2>
      <div class="notice info">Commands are written exactly as entered. Every notification is split on newlines before display, matching the device protocol.</div>
      <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <select id="termFilter" class="btn ghost sm">
          ${['all', 'SENT', 'RSP', 'STATUS', 'DATA', 'ERROR', 'TIME', 'OTA', 'UNKNOWN'].map(t => `<option value="${t}" ${filter === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <input id="termSearch" class="btn ghost sm" placeholder="search…" value="${esc(search)}" style="flex:1;min-width:140px">
        <button class="btn ghost sm" id="termPause">${paused ? '▶ Resume' : '❚❚ Pause'}</button>
        <button class="btn ghost sm" id="termCopy">Copy</button>
        <button class="btn ghost sm" id="termExport">Export</button>
        <button class="btn ghost sm" id="termClear">Clear</button>
      </div>
      <div class="term" id="termLog"></div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <input id="termCmd" class="btn ghost" placeholder="CMD:scanap:" style="flex:1">
        <button class="btn" id="termSend">Send</button>
      </div>
      <p class="muted" style="font-size:12px;margin-top:8px">Tip: the universal stop command is <span class="mono">CMD:stopscan:</span>.</p>`;
  },

  mount(root) {
    renderLines(root);
    const log = root.querySelector('#termLog');
    root.querySelector('#termFilter').onchange = e => { filter = e.target.value; renderLines(root); };
    root.querySelector('#termSearch').oninput = e => { search = e.target.value.toLowerCase(); renderLines(root); };
    root.querySelector('#termPause').onclick = e => {
      paused = !paused;
      state.terminalPaused = paused;
      e.target.textContent = paused ? '▶ Resume' : '❚❚ Pause';
    };
    root.querySelector('#termCopy').onclick = async () => {
      const text = state.terminal.filter(matches).map(m => m.raw).join('\n');
      try { await navigator.clipboard.writeText(text); toast('Log copied to clipboard'); }
      catch { toast('Clipboard unavailable in this context', 'warn'); }
    };
    root.querySelector('#termExport').onclick = async () => {
      const { exportWireLog } = await import('../core/exporter.js');
      exportWireLog();
    };
    root.querySelector('#termClear').onclick = () => { state.terminal.length = 0; renderLines(root); };
    const cmd = root.querySelector('#termCmd');
    const send = () => {
      let line = cmd.value.trim();
      if (!line) return;
      if (!line.endsWith('\n')) line += '\n';
      device.raw(line).catch(() => {});
      terminalPush({ type: 'SENT', subtype: '', payload: line.trimEnd(), raw: line.trimEnd(), ts: Date.now(), dir: 'out' });
      cmd.value = '';
      renderLines(root);
    };
    root.querySelector('#termSend').onclick = send;
    cmd.onkeydown = e => { if (e.key === 'Enter') send(); };

    // Live append while this screen is mounted.
    const append = m => {
      if (!document.body.contains(log)) { bus.off('terminal', append); return; }
      if (!matches(m)) return;
      log.insertAdjacentHTML('beforeend', lineHTML(m));
      if (autoscroll) log.scrollTop = log.scrollHeight;
    };
    bus.on('terminal', append);
  },
};
