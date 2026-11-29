// Biscuit Web Companion — application bootstrap.
import { bus } from './core/bus.js';
import { state, loadPersistent, saveSettings } from './core/store.js';
import { bluetoothSupported } from './core/ble.js';
import { geoSupported } from './core/geo.js';
import { initShell } from './ui/shell.js';
import { confirmDialog, licenseGate } from './ui/confirm.js';
import { toast } from './ui/dom.js';

import dashboard from './ui/dashboard.js';
import wardrive from './ui/wardrive.js';
import wifi from './ui/wifi.js';
import bluetooth from './ui/bluetooth.js';
import terminal from './ui/terminal.js';
import { foxhunt, counter, mesh, hid } from './ui/tools.js';
import { nodes, firmware } from './ui/device-panels.js';
import history from './ui/history.js';
import settings from './ui/settings.js';

function detectCapabilities() {
  const cap = {
    secure: window.isSecureContext === true,
    bluetooth: bluetoothSupported(),
    geo: geoSupported(),
    notifications: typeof Notification !== 'undefined',
    wakeLock: 'wakeLock' in navigator,
    indexedDB: 'indexedDB' in window,
  };
  Object.assign(state.capability, cap);
  return cap;
}

let wakeLock = null;
async function updateWakeLock() {
  const want = !!state.operation.active && state.settings.wakeLock && state.capability.wakeLock;
  try {
    if (want && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } else if (!want && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* permission denied — non-critical */ }
}

function wireGlobalEvents() {
  bus.on('render', updateWakeLock);
  bus.on('state', updateWakeLock);
  bus.on('toast', async ({ text, kind }) => {
    if (!state.settings.notifications || !state.capability.notifications) return;
    if (Notification.permission !== 'granted') return;
    if (kind === 'info' && !/capture|update|stopped|started/i.test(text)) return;
    try { new Notification('Biscuit Web Companion', { body: text, tag: 'biscuit-web' }); }
    catch { /* notifications may be blocked in some contexts */ }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateWakeLock();
  });
}

async function registerSW() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  try { await navigator.serviceWorker.register('./sw.js', { scope: './' }); }
  catch (err) { console.warn('[sw] registration failed', err); }
}

async function boot() {
  detectCapabilities();
  await loadPersistent();

  if (!state.settings.authorized) {
    await licenseGate();
    state.settings.authorized = true;
    await saveSettings();
  }

  const screens = new Map([
    ['dashboard', dashboard], ['wardrive', wardrive], ['wifi', wifi],
    ['bluetooth', bluetooth], ['terminal', terminal], ['history', history],
    ['foxhunt', foxhunt], ['counter', counter], ['mesh', mesh], ['hid', hid],
    ['nodes', nodes], ['firmware', firmware], ['settings', settings],
  ]);

  wireGlobalEvents();
  initShell(screens);

  if (!state.capability.secure) {
    toast('Insecure context: Web Bluetooth requires HTTPS or localhost.', 'warn');
  } else if (!state.capability.bluetooth) {
    toast('Web Bluetooth is unavailable in this browser — use Chrome/Edge or Android Chrome.', 'warn');
  }

  if (state.settings.notifications && state.capability.notifications && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }

  await registerSW();
}

boot().catch(err => {
  console.error('[boot] failed', err);
  document.getElementById('app').innerHTML = `<div class="boot">Failed to start: ${err.message}</div>`;
});
