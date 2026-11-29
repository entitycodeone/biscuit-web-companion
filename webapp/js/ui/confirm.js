// Promise-based confirmation / license modal.
// `confirmDialog()` resolves true/false. `alertDialog()` resolves void.

let activeResolve = null;

function close(result) {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  activeResolve?.(result);
  activeResolve = null;
}

/** Show a modal with Confirm / Cancel. Resolves to a boolean. */
export function confirmDialog({ title = 'Confirm', body = '', confirmLabel = 'Confirm', danger = false } = {}) {
  // If one is already open, dismiss it first so we never strand a promise.
  if (activeResolve) close(false);
  return new Promise(resolve => {
    activeResolve = resolve;
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="box">
          <h2>${esc(title)}</h2>
          <div class="muted" style="white-space:pre-wrap;margin:10px 0 20px">${esc(body)}</div>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button class="btn ghost" data-modal="cancel">Cancel</button>
            <button class="btn ${danger ? 'danger' : ''}" data-modal="ok">${esc(confirmLabel)}</button>
          </div>
        </div>
      </div>`;
    root.querySelector('[data-modal="cancel"]').onclick = () => close(false);
    root.querySelector('[data-modal="ok"]').onclick = () => close(true);
    root.querySelector('.modal').addEventListener('click', e => { if (e.target.classList.contains('modal')) close(false); });
  });
}

/** Show an informational modal with a single button. */
export function alertDialog({ title = 'Notice', body = '' } = {}) {
  if (activeResolve) close(false);
  return new Promise(resolve => {
    activeResolve = resolve;
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="box">
          <h2>${esc(title)}</h2>
          <div class="muted" style="white-space:pre-wrap;margin:10px 0 20px">${esc(body)}</div>
          <div style="display:flex;justify-content:flex-end"><button class="btn" data-modal="ok">OK</button></div>
        </div>
      </div>`;
    root.querySelector('[data-modal="ok"]').onclick = () => close(true);
  });
}

/** First-run authorized-use acknowledgement. Resolves true when accepted. */
export function licenseGate(settings) {
  return new Promise(resolve => {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="box">
          <h2>Authorized Use Only</h2>
          <div class="notice">Biscuit is a security research tool. Use it only on networks and devices you own or have explicit written permission to test.</div>
          <p class="muted">By continuing you acknowledge that scanning, capturing, and attack features can disrupt or collect data from real systems, and that you are solely responsible for operating this tool lawfully and ethically.</p>
          <label style="margin:10px 0 18px"><input type="checkbox" id="licenseAck"> I have read and accept these terms.</label>
          <div style="display:flex;justify-content:flex-end"><button class="btn" id="licenseContinue" disabled>Continue</button></div>
        </div>
      </div>`;
    const cb = root.querySelector('#licenseAck');
    const btn = root.querySelector('#licenseContinue');
    cb.onchange = () => { btn.disabled = !cb.checked; };
    btn.onclick = () => { close(true); resolve(true); };
  });
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
