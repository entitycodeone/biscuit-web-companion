# Biscuit Web Companion — Interface Design

**Goal:** a browser-based interface that exposes the same user-facing abilities as the Biscuit Manager iOS/Android companion app, driven entirely by the public BLE/GATT surface documented in the [Biscuit Wiki](https://codehedge.github.io/Biscuit-Wiki/). This is the consolidated design document for the companion.

> **Legal / ethical baseline.** Biscuit is for authorized security testing and research only. The UI must show a first-run license/use agreement, prominent authorization warnings, and explicit confirmation gates before any disruptive or data-collecting action (deauth, beacon/probe/spoofing attacks, Evil Portal, HID Automation, credential capture, wardrive uploads). Never frame any capability as usable against networks or devices the operator does not own or have written permission to test.

---

## 1. Goals and non-goals

### 1.1 Goals

- **Capability parity:** expose every companion ability documented in the wiki — connection/device management, Dashboard, Wardrive, WiFi Tools, Bluetooth, Terminal, plus the "Misc" tools (Foxhunt, Counter-Surveillance, Mesh Recon, HID Automation), data/history, exports/uploads, firmware and node management, and settings.
- **Protocol fidelity:** implement the documented connection lifecycle and line-delimited protocol (`CMD` / `RSP` / `STATUS` / `DATA` / `ERROR` / `TIME`), packed-notification splitting, optional services, and `CMD:stopscan:` as the universal stop. No invented/private behavior.
- **Local-first PWA:** installable, offline-capable shell; IndexedDB for sessions/captures/settings; no cloud backend required for core control.
- **Operator clarity:** always show connection state, active operation, risks, and web-platform limitations.
- **Resilient sessions:** survive reconnects predictably; persist intent; autosave; never silently lose a wardrive.

### 1.2 Non-goals (v1)

- Replacing native-only OS integrations: iOS Live Activities / Dynamic Island / Watch / CarPlay, Android Foreground Service notification channel, true always-on background BLE/GPS.
- Implementing undocumented/private app protocols.
- Server-side custody of raw captures or credentials by default.
- Bypassing browser permission models or platform security prompts.

---

## 2. Platform constraints and strategy

| Area | Browser reality | Design strategy |
| --- | --- | --- |
| BLE transport | Web Bluetooth (`navigator.bluetooth`); secure context (HTTPS/localhost) + user gesture; mainly Chromium (desktop/Android). Not in Safari/iOS or Firefox. | Primary transport behind a `TransportAdapter`. Runtime capability gate with "Use Chrome/Edge or Android Chrome" guidance; document Bluefy/WebBLE wrappers as best-effort only. Keep the protocol layer browser-agnostic. |
| MTU / throughput | Stack-managed; cannot force 517. Notifications may be fragmented and packed. | Accept defaults; **always split each notification on `\n`** and parse lines independently; never assume 1 notification = 1 record. Show negotiated MTU (where exposed) in diagnostics. |
| Device reconnection | Browser chooser is gesture-bound; `getDevices()` support varies; no silent background reconnect guarantee. | Explicit Connect/Reconnect UI, fast-then-patient retry while page lives, persist remembered metadata locally, re-subscribe CCCD then re-send active command on reconnect (device does not auto-resume streams). No periodic pings/connection-priority bumps. |
| Background execution | Tabs throttle/suspend; BLE and timers unreliable when backgrounded. | Optimize for foreground: PWA install, Screen Wake Lock during active ops, persistent operation banner, periodic autosave, resumable sessions, "keep this tab open" warnings. Clearly state we do not match native background parity. |
| GPS / wardriving | `watchPosition` high-accuracy works in foreground; accuracy varies; locked-screen tracking limited. | Show fix state/accuracy, filter bad fixes, detect gaps, manual pause/resume, web-capture marked best-effort. |
| Maps | No native MapKit/Google SDK; tiles/overlays need a provider. | MapLibre GL JS or Leaflet with pluggable tiles (OpenStreetMap default). Offline-tolerant rendering of locally stored points. Gate WiGLE/WDG Wars/Wardrift overlays on configured API keys. |
| Storage | Quotas vary; large wardrives can be big. | IndexedDB with append-only chunk stores + indexes, storage meter, prune/merge/export, streaming exports. |
| Files / share | Downloads always; File System Access and Web Share are partial. | Blob downloads as baseline; progressively enhance with File System Access API and Web Share API. |
| Notifications | Web Notifications require permission, not lock-screen equivalent. | In-app toasts + optional Web Notifications for key events/detections; never rely on them for correctness. |
| HID Automation | No browser equivalent for acting as a USB/BLE keyboard peripheral. | Expose only the device-managed parts that the documented BLE/app-driven flow supports (script import/list, node management, session start/stop). Mark host-side physical steps and unsupported transport as such. |
| Themes / watch / CarPlay | No watch or car targets. | Full in-app theming (§9) and responsive layouts; omit watch/car. |

**Compatibility baseline:** latest Chrome/Edge desktop, Chrome on Android, PWA-capable. Pre-flight check reports: Secure Context, Web Bluetooth, Geolocation, Notifications, Wake Lock, IndexedDB, map provider. Unsupported browsers get a read-only demo mode over saved local data.

---

## 3. Information architecture and navigation

### 3.1 Global shell

- **Top app bar:** app name/logo; connection pill (Disconnected / Connecting… / Connected / Scanning / Reconnecting…); device name + model; battery/health mini-indicators; overflow menu (Settings, theme, help/legal).
- **Device panel** (right drawer): remembered devices with model icon, name, last seen, live *Nearby* badge + RSSI, *Connected* marker; Add new device (filter service UUID `4fafc201-1fb5-459e-8fcc-c5c9c331914b`); Connect/Switch/Forget; reconnect banner with cancel (X). First launch with no remembered devices auto-opens it.
- **Primary navigation — 5 tabs** mirroring the app: **Dashboard · Wardrive · WiFi · Bluetooth · Terminal** (bottom bar on mobile, left rail on desktop).
- **Current Operation bar** (persistent): active scan/attack/wardrive/portal/upload/update, elapsed timer, live counters, distinct **Open** and **Stop** controls (Stop → `CMD:stopscan:` or operation-specific stop). Tapping Open returns to the live screen.
- **Toast/notification stack:** connect/disconnect, `RSP`/`ERROR`, upload progress, detection alerts, authorization reminders.

### 3.2 Route map

```
/                         Dashboard
/wardrive                 Live map + setup
/wardrive/history         Sessions list (filters, merge, sync)
/wardrive/history/:id     Saved session map + report
/wifi/sniff               Scanning & capture modes
/wifi/attacks             Deauth / beacon / probe / badmsg / sleep / portal
/wifi/scanners            Ping / ARP / port / SSH / Telnet
/wifi/portal              Captive Portal Hub (My Portals/Browse/Custom/Captures)
/bluetooth/scan           BLE discovery + detection profiles
/bluetooth/attacks        Spoofing / AirTag spoof
/tools/foxhunt            Live RSSI tracker
/tools/counter-surveillance
/tools/mesh-recon
/tools/hid                HID Automation
/device/nodes             Node Management
/device/firmware          Firmware Update
/terminal                 Raw protocol log
/settings/*               Appearance, Connection, Wardrive, Notifications, APIs, Data, About/Legal
```

Tools are reachable from Dashboard quick actions and their relevant tabs so capability parity is preserved without adding top-level tabs.

---

## 4. System architecture

### 4.1 Modules

```
┌───────────────────────────────────────────────────────────────┐
│ PWA UI (React/Vue/Svelte + router + state)                    │
│ Dashboard | Wardrive | WiFi | Bluetooth | Terminal | Tools    │
├──────────────────────┬──────────────────────┬─────────────────┤
│ Domain services      │ Data/storage         │ Platform        │
│ - DeviceSession      │ - IndexedDB repos    │ - WebBleAdapter │
│ - CommandClient      │ - Session/captures   │ - GeoAdapter    │
│ - OperationController│ - Settings/themes    │ - WakeLock      │
│ - WardriveEngine     │ - Export/import      │ - Notifications │
│ - Parser/Normalizer  │ - Upload clients     │ - MapAdapter    │
├──────────────────────┴──────────────────────┴─────────────────┤
│ Biscuit BLE GATT Transport                                    │
│ Service 4faf…914b: Command(write) · Response(notify) ·        │
│ Status(read) · Settings(r/w/n) · Security(read) ·             │
│ optional T-Dongle media service fb1e5001…                     │
└───────────────────────────────────────────────────────────────┘
```

### 4.2 Transport / protocol layer

- **Discover/connect:** `requestDevice({ filters: [{ services: ['4fafc201-1fb5-459e-8fcc-c5c9c331914b'] }] })`, GATT connect, resolve characteristics, **subscribe Response CCCD (`0x0001`) before any command**.
- **Notification pipeline:** line buffer; split every notification on `\n`; classify each line `RSP`/`STATUS`/`DATA`/`ERROR`/`TIME`/`OTA`; dispatch to operation handlers. Packed records handled naturally.
- **Command pipeline:** serialize writes of `CMD:<command>:[params]\n` (trailing colon always present). `RSP:*:OK` = accepted (expect ≤100 ms); `STATUS` = execution truth. Universal stop `CMD:stopscan:`; wait for `STATUS:1:Ready` as the real end signal (queued `DATA` may still arrive).
- **Time sync:** on `TIME:REQUEST:` reply `TIME:SYNC:<ISO-8601 with offset>`; retry-safe; non-blocking.
- **Status characteristic:** poll JSON every 15 s idle / 5 s active-diagnostics, plus on demand; tolerate missing/optional keys (battery, temps, CPU, heap, partitions, OTA, SD, c5 link).
- **Device info:** read DIS `2A29`/`2A24`/`2A26`/`2A28`/`2A25` for manufacturer, model, revisions, serial.
- **Optional services:** opportunistic Security read for LE Secure Connections pairing trigger (single read, no second read / no explicit bond call); T-Dongle Display Media service when present (`fb1e5001…`, encrypted Control/Data RX) behind its own UI.
- **Binary wardrive:** opt-in only, phase-gated; default text `DATA:*`.
- **Reconnection:** no keepalive pings. On drop: mark stream stopped, keep UI/session intent, re-request device, re-subscribe, re-send active command.

### 4.3 Normalized state model

- **Device:** connection state, name, model, firmware per chip, serial, capabilities, battery, temp/CPU/SD/heap/partition/OTA fields, node-link state.
- **Operation:** `{ id, kind, command, startedAt, statusCode, counters, target, source }`.
- **Observation:** normalized `{ type, rawFields, timestamp, position? }` for AP/STA/PROBE/BEACON/DEAUTH/STATS/PWN/PINE/BT/FLOCK/FLOCKSIG/CHANACT/NODEAP/NODEBT/CRED/ATTACK`.
- **Session:** ordered chunks of observations + route points + metadata + upload status.
- **Settings/Theme:** persisted user choices; per-device remembered metadata.
- **Event log:** every inbound/outbound protocol line with timestamps (backs the Terminal).

---

## 5. Screen-by-screen behavior

### 5.1 Dashboard

- Connection status card, battery, model/firmware (per chip), quick actions grid (up to 8, editable/reorderable via drag), personal/wardrive stats cards, update banners (firmware / node firmware), current operation card.
- Optional diagnostic pills: temperature (C5 reading, labeled as such) and CPU MHz — clear on disconnect/stale.
- Quick actions deep-link to every tool so all abilities are one tap away.

### 5.2 Wardrive

- **Setup:** mode picker WiFi Only / BT Only / All; gear for Wardrive Settings; Counter-Surveillance shield toggle; Node role assignment (All mode); geofence preview; startup cooldown indicator.
- **Live map:** real-time position, clustered/color-coded markers (green = WiFi+BT, blue = BT, purple = WiFi, orange = cell), notable teardrop pins (Flock purple, Meta teal, Axon orange), heatmap toggle, tap-for-details, GPS/battery readout, collapsible **Nodes** and **CS** panels, WDG Wars / Wardrift overlays when configured.
- **Stats bar:** AP, BLE, cell, notable, unique, distance, elapsed.
- **History:** cards with map snapshot, name/date, stats, API-sync dot, ⋮ menu (View Report / Upload / Export / Rename / Delete / Repair Metadata); filter, merge (≤400k observations), Sync/Upload All.
- **Report:** summary + WiFi / BLE / Notable tabs, charts, Node performance, unique BSSID vs SSID, CS summary; auto-open toggle.

### 5.3 WiFi Tools

- **Sniffing:** `scanap`, `scansta`, `scanall` (export CSV/JSON), `sniffprobe`, `sniffbeacon`, `sniffdeauth`, `packetcount`, `sniffpwn`, `sniffpinescan`, `channelanalyze`, EAPOL/PMKID capture, packet capture, channel analyzer. Live table + per-scan stats; results persist.
- **Attacks:** `attack:type=deauth` (basic/targeted/manual, Node Deauth when compatible nodes online), `beacon` (random/list/aplist/funny), `rickroll`, `probe`, `badmsg`, `sleep`. Each shows `DATA:ATTACK` counters every 2 s. Authorization gate + explicit Start/Stop.
- **Scanners:** Ping / ARP / port / SSH / Telnet. SSID/password entry (saved locally), results table with IP/MAC/vendor/ports.
- **Captive Portal Hub:** four tabs — My Portals (search/sort/multi-delete), Browse (fetch manifest / preview / download with inline status), Custom (start `Biscuit-Upload` AP, upload ≤30 KB HTML), Captures (persisted even offline; search, CSV/JSON export, clear). Attack screen with Evil Portal (from selection with optional deauth, or manual SSID/channel) and Karma (probe sniff → SSID chips) modes; live latest-five captures.

### 5.4 Bluetooth

- **Scanning/Detection:** `sniffbt:type=all|airtag|flipper|flock`, `flocksig` (all three mandatory args), `sniffskim`. Results with name/MAC/RSSI/type/payload/`SF=XX` hints; AirTag payload retained for spoofing.
- **Attacks:** `bt_apple`, `bt_windows`, `bt_samsung`, `bt_google`, `bt_flipper`, `bt_all`, `bt_airtag` (payload > mac > target priority). Live `DATA:ATTACK` counters; authorization gate.

### 5.5 Terminal

- Raw bidirectional log with timestamps, message-type colouring, line filtering/search, pause/autoscroll, copy/export, and a command composer that writes `CMD:` lines directly (power-user escape hatch). Shows `RSP`/`STATUS`/`DATA`/`ERROR`/`TIME`/`OTA` exactly as received.

### 5.6 Tools

- **Foxhunt:** choose target from scan or MAC; live RSSI gauge + colour scale, smoothed trend chart (last 50 readings), plain-language distance, signal-lost after 15 s.
- **Counter-Surveillance:** shield toggle on Wardrive; configurable baseline cooldown (10–300 s), sensitivity (High/Medium/Low thresholds), alert tier. Dashboard over 7/14/30 days: coverage, activity chart, tier distribution, most-tracked devices, infrastructure (Flock/Axon) separated, trusted devices, detail view with per-session map paths. Analysis stays local; tiers are evidence labels, not probabilities.
- **Mesh Recon:** channel 11–26 sweep; PAN ID, address, role (coordinator/router/end device), protocol (Zigbee/Thread/Matter), packet count, channel; interactive topology tree.
- **HID Automation:** gate by model/firmware; Manage Files (import `.txt`/`.kl`, validate, upload/replace/cleanup), Node Management (discover/add HID S3 nodes), Automation (script + layout + one or more devices, BadUSB, Start Session → wait Host connected → Play), autorun options, multi-device group readiness, cancel/server recovery. Clearly mark physical steps and BadBLE as coming soon.

### 5.7 Device management

- **Node Management:** role Off/Manager (Secure 6 / Extended 20) / Node, single-chip "Act as a Node"; Nearby 30 s discovery + Add to Memory/Add All/Ignore; Saved roster (capacity, online state, battery, roles, rename, identify, remove, firmware); wardrive role defaults; Node Deauth; dedicated-node firmware (≤4 concurrent).
- **Firmware Update:** check manifest (Prod/Beta), release notes, SSID/password entry, battery gate (≥30% Pro/Ultra), `ota:start3|start2|start` selection by `otaProtocol`, progress stages (`OTA:STATUS:<stage>`), cancel, keep-UI-in-Verifying across reboots, verify version/partition/health. Unknown version → Force Reflash / Install Anyway. Node firmware section.

---

## 6. Command-to-UI coverage (parity checklist)

| Companion ability | Wire command / surface | Web screen |
| --- | --- | --- |
| AP/STA/all scan, probe/beacon/deauth sniff, packet stats, pwn/pine, channel analyzer | `scanap`, `scansta`, `scanall`, `sniffprobe`, `sniffbeacon`, `sniffdeauth`, `packetcount`, `sniffpwn`, `sniffpinescan`, `channelanalyze` | WiFi › Sniffing |
| Deauth / beacon / rickroll / probe / badmsg / sleep | `attack:type=…` | WiFi › Attacks |
| Ping/ARP/port/SSH/Telnet | network scanner command family (device-side) | WiFi › Scanners |
| Evil Portal / Karma / portals / captures | `portallist`, `portalremote`, `portaldownload`, `portaldelete`, `portalstart`, `portalstop`, `portalcreds`, `portalclearcreds` | WiFi › Portal Hub |
| BLE detection profiles / flocksig / skimmer | `sniffbt:type=…`, `flocksig`, `sniffskim` | Bluetooth › Scanning |
| BT spam / AirTag spoof | `attack:type=bt_*`, `bt_airtag` | Bluetooth › Attacks |
| Wardrive (all/single-radio/full Flock) | `wardriveall`, `wardrive`, `wardrive5g`, `btwardrive`, `flockwardrive`, `btflockwardrive` | Wardrive |
| Universal stop | `stopscan` | Current Operation › Stop |
| Status / settings / time / info | Status char, Settings char, `TIME:SYNC:`, DIS | shell/Diagnostics |
| Firmware / cancel / bonds | `ota:*`, `bondclearall` | Device › Firmware / Settings |
| T-Dongle media | media service JSON + Data RX | optional advanced panel |

---

## 7. Data model and storage

- **IndexedDB stores:** `devices`, `sessions`, `observations` (chunked by session), `captures`, `portals/meta`, `settings`, `events`, `uploads`. Index by session id, type, timestamp, MAC/BSSID.
- **Wardrive session file:** versioned JSON `{ v, meta, route[], observations[] }` with observed radio/provenance preserved (NodeAP/NODEBT carry NodeMAC; Flock radio known vs UNKNOWN kept distinct — export BLE only when radio known).
- **Exports:** AP/STA CSV + JSON; wardrive CSV/JSON/WiGLE-compatible; CS report; portal captures CSV/JSON; PCAP artifacts where firmware provides them. Streaming generation to avoid memory spikes.
- **Import:** CSV history import with provenance flag (imported sessions cannot be merged/uploaded, matching app rule).
- **Privacy:** geofences are app-only and never written to sessions/exports/uploads; startup cooldown identities excluded for the whole session; blacklists applied before storage/upload; built-in upload blacklist applied only on upload.

---

## 8. Settings

- **Appearance:** 11 themes (System, Light, Dark, WDGWars, Talking Sasquatch Synthwave, Midwest Gadgets Brown, Ghost Strats Purple, Valley Tech Moonlight, Black Wire Militia, Frostbyte Ice Blue) with color previews; map appearance independent (System/Light/Dark).
- **Connection:** Faster BLE Transfers opt-in (with disconnect caveat), diagnostics pills, reconnect behavior.
- **Wardrive:** geofences (≤10), distance units, RSSI re-log thresholds (WiFi 5 dB / BT 25 dB), SSID/BSSID/BT blacklists, startup cooldown, cluster size, path interval, auto-start, auto-save, confirm-before-stop, keep-screen-on, report-after-drive, detection notifications, API integrations (WiGLE credentials/stats/cooldown, WDG Wars key, Wardrift), auto-upload.
- **Counter-Surveillance:** report range, sensitivity, baseline cooldown, alert tier, sound, trusted devices.
- **Notifications / Data / About-Legal:** permissions, storage meter/prune, license & supporters.

---

## 9. Theming

CSS custom properties drive every surface; theme presets map to the app's 11 palettes. Fixed-dark partner themes do not follow OS light/dark; System/Light/Dark do. Map style is a separate token set. Persist selection immediately.

---

## 10. Security, safety, and trust

- First-run license modal; per-feature authorization checkboxes; confirmation summary (targets, count, band) before attacks and portal launches.
- Never auto-upload; explicit destination choice; show upload results/rejections and cooldowns.
- Credentials (WiFi, WiGLE, APIs) stored locally, masked in UI, never logged to Terminal.
- Clear labeling of evidence confidence (Flock OUI = suspected, not confirmed; CS tiers = evidence, not certainty).
- Browser permission UX explains why Bluetooth/Location/Notifications/Wake Lock are requested.

---

## 11. Implementation roadmap

1. **Foundation:** PWA shell, routing, capability gate, theme system, IndexedDB schema, event log.
2. **Transport:** BLE connect, CCCD subscribe, line parser, command queue, status polling, device info, time sync, reconnect/resume.
3. **Core parity:** Dashboard, WiFi sniffing, Bluetooth scanning, Terminal, universal stop, CSV/JSON export.
4. **Wardrive:** geolocation, map, live stats, history, report, settings, uploads.
5. **Offensive tools:** attacks, portal hub, scanners, authorization gates.
6. **Device mgmt:** firmware update, node management, Foxhunt, CS, mesh recon, HID.
7. **Polish:** PWA install, wake lock, notifications, themes, storage/pruning, i18n-ready strings, accessibility.

### Verification

- Protocol conformance: golden `CMD`/`RSP`/`STATUS` sequences and packed-notification fixtures from the wiki.
- Browser matrix: Chrome/Edge desktop + Android Chrome; graceful unsupported-browser mode.
- Long-run soak: simulated high-rate wardrive stream with reconnect mid-scan; verify no data loss after resume.
- Safety review: every attack/portal/HID/upload path has an authorization gate and a working stop.

---

## 12. Known limitations (must be surfaced in-product)

- No Safari/iOS Web Bluetooth; no Background/Live Activity/Foreground Service parity; background GPS is best-effort.
- Map tiles and upload APIs need connectivity/keys.
- Large sessions are bounded by browser storage quotas; export/prune tools are essential.
- HID host-side actions and some node/OTA verification steps require physical or device-side behavior the browser cannot perform; those are marked in-place rather than hidden.
