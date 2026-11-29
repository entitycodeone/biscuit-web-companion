// Small DOM + formatting helpers shared by the UI modules.
export { esc } from './confirm.js';

export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Delegated event listener: `on(root, 'click', '.foo', fn)`. */
export function on(root, event, selector, fn) {
  root.addEventListener(event, e => {
    const target = e.target.closest(selector);
    if (target && root.contains(target)) fn(e, target);
  });
}

export function fmtNum(n) {
  const v = Number(n) || 0;
  return v.toLocaleString();
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour12: false });
}

export function fmtDate(ts) {
  return new Date(ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export function statusText(code) {
  return ['Booting', 'Ready', 'Busy', 'OK', 'Warning', 'Error', 'Scan complete'][code] || 'Unknown';
}

/** Toast notification into #toast-root. */
export function toast(text, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast ${kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : ''}`;
  node.textContent = text;
  root.appendChild(node);
  setTimeout(() => node.remove(), kind === 'err' ? 6500 : 4200);
}

/** Size-select values shared by settings and tool forms. */
export const THEMES = [
  ['dark', 'Dark'], ['light', 'Light'], ['wdgwars', 'WDG Wars'],
  ['sasquatch', 'Talking Sasquatch Synthwave'], ['midwest', 'Midwest Gadgets Brown'],
  ['ghost', 'Ghost Strats Purple'], ['moonlight', 'Valley Tech Moonlight'],
  ['blackwire', 'Black Wire Militia'], ['frost', 'Frostbyte Ice Blue'],
];
