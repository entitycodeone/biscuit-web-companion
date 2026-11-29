# Biscuit Web Companion

A browser-based companion app for the Biscuit / DIY Biscuit (including the Waveshare Biscuit),
built from the public [Biscuit Wiki](https://codehedge.github.io/Biscuit-Wiki/) and the design in [`../docs/`](../docs/).
It is a zero-install PWA: plain ES modules, no framework, no build step.

## Run

Web Bluetooth requires a **secure context** (HTTPS or `localhost`). From the repository root:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory webapp
```

Then open **http://127.0.0.1:8765/** in a browser with Web Bluetooth support:

- Chrome / Edge on desktop (Chrome 56+, Edge 79+)
- Chrome on Android

Firefox and Safari do not implement Web Bluetooth; the app detects this and shows a clear
warning. The device chooser must be opened by a **user gesture** (clicking *Devices → Add new
device*), as required by the Web Bluetooth spec.

## Connect

1. Power on the Biscuit. It advertises service UUID `4fafc201-1fb5-459e-8fcc-c5c9c331914b`.
2. Accept the license gate on first launch.
3. Click **▣ Devices → + Add new device** and pick your Biscuit in the browser chooser.
4. The top bar shows a green dot, the device name, firmware badge, and (when reported) battery level.
5. Devices are remembered locally; the app auto-reconnects on reload and resumes an interrupted
   operation if the device supports it.

## Features

Dashboard, live Wardrive map + GPS + session export, WiFi scans/attacks/portal hub, Bluetooth
scans/spoofing/Flock fingerprinting, raw protocol Terminal with filters, session History,
Foxhunt, Counter-Surveillance, Mesh Recon, HID, Node Management, documented OTA flows, and
Settings/themes. Network scanner, HID injection, mesh recon, and node control surfaces are marked
as informational where the wiki defines no public GATT command. No undocumented commands are sent.

## Verified hardware session

A live Waveshare Biscuit (`10:BD:A3:E6:42:56`, firmware `v1.7.2`) was discovered via BlueZ
advertising the correct service UUID and connected over GATT. Confirmed against the running device:

- Status read: `{"status":1,"battery":-1,"otaProtocol":3,"temperatureC":29.70,"c5CpuMhz":240,…}`
  (battery `-1` = not reported, shown as `—` in the UI)
- Settings read, Device Information firmware string `v1.7.2`
- `CMD:status` and `CMD:ping` writes → `RSP:status:OK` / `RSP:ping:OK` notifications
- Device-originated `TIME:REQUEST:` notifications on each command

The full application UI was then exercised end-to-end with a Web Bluetooth mock seeded from these
captured values: all 13 screens render, connection pill/device drawer/firmware badge update
correctly, and `CMD:status:` in the Terminal produces the `TIME:REQUEST:` + `RSP:status:OK` flow
with no runtime errors (25/25 checks).

> **Auto-selection limitation:** Chrome's Web Bluetooth permission chooser is a native browser
> bubble; it cannot be programmatically selected by CDP or XTEST in a headless/automated session.
> In a normal desktop browser the chooser is a one-click manual step, after which everything above
> applies. Note the attached unit also exposes an optional media service `fb1e4001-…` while the
> wiki documents `fb1e5001-…`; this only affects the optional T-Dongle Display panel, not core
> connectivity.

## Layout

- `index.html`, `css/`, `icons/`, `manifest.webmanifest`, `sw.js` — PWA shell (network-first
  service worker so source edits are picked up immediately)
- `js/core/` — protocol framing/parsing, GATT transport, device/operation state, IndexedDB store,
  exports
- `js/ui/` — screens, shell/router, dialogs, theme handling
- `js/main.js` — bootstrap, capability detection, license gate

Protocol details and the parity checklist live in [`../docs/web-companion-design.md`](../docs/web-companion-design.md).
