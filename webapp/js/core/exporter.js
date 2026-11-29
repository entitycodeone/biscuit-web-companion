// Streaming-friendly CSV / JSON export helpers for captures and sessions.
import { db, state } from './store.js';
import { esc } from '../ui/confirm.js';

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows, headers) {
  if (!rows.length) return '';
  const keys = headers || Object.keys(rows[0]);
  const head = keys.map(csvCell).join(',');
  const body = rows.map(r => keys.map(k => csvCell(r[k])).join(',')).join('\n');
  return `${head}\n${body}\n`;
}

export function download(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadJSON(filename, data) {
  download(filename, JSON.stringify(data, null, 2), 'application/json');
}

export function exportCaptures(format = 'csv') {
  const rows = state.captures.map(c => ({
    ts: new Date(c.ts).toISOString(), portal: c.portal, email: c.email, password: c.password,
  }));
  if (format === 'json') downloadJSON('biscuit-captures.json', { exportedAt: new Date().toISOString(), captures: rows });
  else download('biscuit-captures.csv', toCSV(rows, ['ts', 'portal', 'email', 'password']), 'text/csv');
}

export async function exportSession(id, format = 'json') {
  const session = state.sessions.find(s => s.id === id) || await db.get('sessions', id);
  if (!session) return;
  const observations = await db.bySession(id);
  const stamp = new Date(session.startedAt).toISOString().replace(/[:.]/g, '-');
  if (format === 'json') {
    downloadJSON(`wardrive-${stamp}.json`, {
      v: 1,
      meta: { name: session.label, mode: session.mode, startedAt: session.startedAt, endedAt: session.endedAt, counts: session.counts },
      route: session.route || [],
      observations,
    });
  } else {
    const rows = observations.map(o => ({
      ts: new Date(o.ts).toISOString(), type: o.type,
      ssid: o.ssid || o.name || '', mac: o.mac || o.bssid || '',
      rssi: o.rssi ?? '', channel: o.channel ?? '', security: o.security || '',
      lat: session.route?.find?.(p => p.ts === o.ts)?.lat ?? '',
      lon: session.route?.find?.(p => p.ts === o.ts)?.lon ?? '',
    }));
    download(`wardrive-${stamp}.csv`, toCSV(rows, ['ts', 'type', 'ssid', 'mac', 'rssi', 'channel', 'security', 'lat', 'lon']), 'text/csv');
  }
}

export function exportWireLog() {
  const lines = state.terminal.map(m => `${new Date(m.ts).toISOString()} ${m.dir === 'out' ? '→' : '←'} ${m.raw}`);
  download(`biscuit-terminal-${Date.now()}.log`, lines.join('\n') + '\n');
}

/** Escape helper re-export so UI modules can use it without importing confirm.js. */
export { esc };
