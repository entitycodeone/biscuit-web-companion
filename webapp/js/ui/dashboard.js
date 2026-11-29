// Dashboard: device health, quick actions, stats, updates, current operation.
import { bus } from '../core/bus.js';
import { state } from '../core/store.js';
import { device } from '../core/device.js';
import { goto } from './shell.js';
import { esc, on, fmtNum, fmtDuration } from './dom.js';

const QUICK = [
  { icon: '◉', label: 'Wardrive', path: 'wardrive' },
  { icon: '📶', label: 'Scan WiFi', path: 'wifi' },
  { icon: '📡', label: 'Scan BLE', path: 'bluetooth' },
  { icon: '🦊', label: 'Foxhunt', path: 'foxhunt' },
  { icon: '🌐', label: 'Captive Portal', path: 'wifi' },
  { icon: '📊', label: 'Packet stats', path: 'wifi' },
  { icon: '⬆', label: 'Firmware', path: 'firmware' },
  { icon: '≡', label: 'Terminal', path: 'terminal' },
];

export default {
  id: 'dashboard',
  render() {
    const d = state.connection;
    const dev = state.device;
    const connected = d.status === 'connected';
    const sessions = state.sessions;
    const totalObs = sessions.reduce((n, s) => n + (s.counts?.ap || 0) + (s.counts?.bt || 0), 0);
    const op = state.operation.active;

    return `
      <h2>Dashboard</h2>
      <div class="grid g2">
        <div class="card">
          <h3>Device</h3>
          <div class="stat"><span>Connection</span><b class="${connected ? 'ok' : 'muted'}">${esc(d.status)}</b></div>
          <div class="stat"><span>Name</span><b>${esc(d.device?.name || '—')}</b></div>
          <div class="stat"><span>Model</span><b>${esc(d.model || '—')}</b></div>
          <div class="stat"><span>Firmware</span><b>${esc(d.firmware || '—')}</b></div>
          <div class="stat"><span>Battery</span><b>${d.battery >= 0 ? esc(d.battery) + '%' : '—'}</b></div>
          ${state.settings.diagnosticPills && connected ? `
            <div class="stat"><span>C5 temperature</span><b>${dev.temperatureC ?? '—'}°C</b></div>
            <div class="stat"><span>CPU (WROOM / C5)</span><b>${dev.wroomCpuMhz ?? '—'} / ${dev.c5CpuMhz ?? '—'} MHz</b></div>
          ` : ''}
          ${!connected ? '<p class="muted" style="margin:14px 0 0">Connect a Biscuit device from the Devices panel to begin.</p>' : ''}
        </div>

        <div class="card">
          <h3>Quick Actions</h3>
          <div class="quick">
            ${QUICK.map(q => `<button data-go="${q.path}"><b>${q.icon}</b> ${esc(q.label)}</button>`).join('')}
          </div>
        </div>

        <div class="card">
          <h3>Personal Stats</h3>
          <div class="stat"><span>Saved sessions</span><b>${fmtNum(sessions.length)}</b></div>
          <div class="stat"><span>Observations</span><b>${fmtNum(totalObs)}</b></div>
          <div class="stat"><span>Portal captures</span><b>${fmtNum(state.captures.length)}</b></div>
          <div class="stat"><span>Live APs / BT</span><b>${fmtNum(state.stats.ap)} / ${fmtNum(state.stats.bt)}</b></div>
          <button class="btn ghost sm" data-go="history" style="margin-top:12px">View history →</button>
        </div>

        <div class="card">
          <h3>Current Operation</h3>
          ${op ? `
            <div class="stat"><span>${esc(op.label)}</span><b class="ok">${fmtDuration(op.startedAt)}</b></div>
            <div class="stat"><span>AP / BT / Unique</span><b>${fmtNum(state.stats.ap)} / ${fmtNum(state.stats.bt)} / ${fmtNum(state.stats.unique)}</b></div>
            <div style="display:flex;gap:8px;margin-top:12px">
              <button class="btn ghost sm" data-go="${op.cmd?.includes('wardrive') ? 'wardrive' : 'terminal'}">Open live view</button>
              <button class="btn danger sm" id="dashStop">⏻ Stop</button>
            </div>` : '<p class="muted">No active operation.</p>'}
        </div>

        <div class="card">
          <h3>Tools</h3>
          <div class="quick">
            ${[['counter', '🛡', 'Counter-Surveillance'], ['mesh', '🕸', 'Mesh Recon'], ['hid', '⌨', 'HID Automation'], ['nodes', '⬡', 'Node Management']]
              .map(([p, i, l]) => `<button data-go="${p}"><b>${i}</b> ${esc(l)}</button>`).join('')}
          </div>
        </div>

        <div class="card">
          <h3>Updates</h3>
          ${dev.ota ? `<p class="warn">Last OTA: ${esc(dev.ota.result)} (${esc(dev.ota.route || '')})</p>` : '<p class="muted">No update information from device.</p>'}
          <button class="btn ghost sm" data-go="firmware">Open Firmware Update</button>
        </div>
      </div>`;
  },

  mount(root) {
    on(root, 'click', '[data-go]', (_e, btn) => goto(btn.dataset.go));
    const stop = root.querySelector('#dashStop');
    if (stop) stop.onclick = () => device.stop();
  },

  refresh(root) {
    // Live cards update in place without destroying focus.
    const op = state.operation.active;
    const timeEl = root.querySelector('.stat b.ok');
    if (op && timeEl) timeEl.textContent = fmtDuration(op.startedAt);
  },
};
