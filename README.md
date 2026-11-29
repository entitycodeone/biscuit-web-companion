# Biscuit Web Companion

A browser-based companion application for [Biscuit](https://codehedge.github.io/Biscuit-Wiki/) security-research devices — including the DIY Biscuit and Waveshare Biscuit — built from the public Biscuit Wiki and companion specification.

It aims for parity with the iOS/Android companion's user-facing abilities: connect over BLE, run scans and documented attacks, capture and export wardrive data, control settings/themes, and manage firmware updates. It is a zero-install PWA: plain HTML/CSS/ES modules, with no framework or build step.

> **Project status — one-off, not maintained.** This was built as a one-off project and **will not be maintained**. No bug fixes, feature work, compatibility updates, or support should be expected. Issues and pull requests are not monitored; fork the repository if you want to continue development.

> **Authorized use only.** Biscuit is a security research tool. Use it only on equipment you own or have explicit written permission to test. The app shows a first-run authorization acknowledgement and confirmation gates before disruptive or data-collecting actions. See [docs/web-companion-design.md](docs/web-companion-design.md) §11–12.

## Quick start

Web Bluetooth requires a **secure context** (HTTPS or `localhost`). From this folder:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory webapp
```

Open <http://127.0.0.1:8765/> in **Chrome or Edge** on desktop, or Chrome on Android. Firefox and Safari do not implement Web Bluetooth; the app detects this and shows a clear compatibility warning.

1. Accept the first-run authorization gate.
2. Click **▣ Devices → + Add new device** and pick your Biscuit in the browser chooser. The chooser must be opened by a user gesture — this is a Web Bluetooth requirement, not an app limitation.
3. The top bar shows connection state, device name, firmware badge, and battery when the device reports one.

Full instructions, verification notes, and limitations are in [webapp/README.md](webapp/README.md).

## Features

| Area | What works in the browser |
| --- | --- |
| Connection | Web Bluetooth GATT, CCCD notifications, reconnect/resume, Device Information read |
| Dashboard | Live device status, quick actions, operation bar, personal stats |
| Wardrive | Live map, GPS tracking, session save/export, history |
| WiFi | Documented scans/attacks, Evil Portal hub, packet stats |
| Bluetooth | BLE scans, Flock fingerprinting, documented spoofing attacks |
| Terminal | Raw bidirectional protocol log with filters and command composer |
| Tools | Foxhunt, Counter-Surveillance, Mesh Recon, HID, Node Management |
| Firmware | Documented `ota:start3/start2/start/cancel` flows |
| Settings | Themes (9), map style, BLE options, exports, API keys (local only) |

Where the wiki defines no public GATT command (e.g. network scanners, mesh recon, node control), the UI is explicitly informational — the app never invents or sends undocumented commands.

## Repository layout

```
.
├── webapp/            # Runnable PWA (index.html, css/, js/, icons/, sw.js)
├── prototype/         # Static design prototype (single HTML file)
├── docs/              # Design and wireframes
│   ├── web-companion-design.md
│   └── wireframes.md
└── .github/           # Issue/PR templates and CI workflow
```

## Browser & platform support

- **Required:** Web Bluetooth (Chrome/Edge desktop, Chrome Android), secure context, user gesture for device selection.
- **Optional:** Geolocation (wardrive), Notifications, Wake Lock, Bluetooth scanning (still experimental).
- **Not supported:** iOS Safari / Firefox for BLE; background/locked-screen radio operation; watch/CarPlay targets. These limits are surfaced in-product.

## Documentation sources

- [Biscuit Wiki](https://codehedge.github.io/Biscuit-Wiki/) — the external source of truth for protocol and wire formats; not vendored in this repository. See [`docs/README.md`](docs/README.md) for the key reference pages.
- Companion design — [`docs/web-companion-design.md`](docs/web-companion-design.md) and [`docs/wireframes.md`](docs/wireframes.md).

The Biscuit Wiki belongs to its respective authors. This repository does not claim ownership of the Biscuit project, firmware, or official companion apps.

## Contributing

This is a one-off, unmaintained project — contributions, issues, and pull requests are not being accepted or reviewed. The files are here as a reference implementation; feel free to fork them for your own use. See [CONTRIBUTING.md](CONTRIBUTING.md) for the original development notes and [SECURITY.md](SECURITY.md) for the disclosure policy.
