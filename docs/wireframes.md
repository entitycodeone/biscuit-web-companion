# Biscuit Web Companion — Wireframes

Low-fidelity layout sketches. All screens sit inside the global shell. `▣` = connection/operation control, `◐` = live status, `⏻` = stop.

## Global shell — desktop

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ BISCUIT WEB   ◐ Connected · Biscuit Pro · 87%   ▣ Devices    ⚙  ⋮           │
├──────────┬───────────────────────────────────────────────────────────────────┤
│          │  ┌─────────────────────────────────────────────────────────────┐  │
│ Dashboard│  │ CURRENT OPERATION   Wardrive · All · 00:12:43               │  │
│ Wardrive │  │ AP 1,204  BT 892  Notable 3  Unique 1,731   [Open]  [⏻ Stop] │  │
│ WiFi     │  └─────────────────────────────────────────────────────────────┘  │
│ Bluetooth│                                                                   │
│ Terminal │                     ACTIVE SCREEN CONTENT                         │
│          │                                                                   │
│ ──────── │                                                                   │
│ Tools ▾  │                                                                   │
│ Settings │                                                                   │
└──────────┴───────────────────────────────────────────────────────────────────┘
                                             toast stack ↗ (bottom-right)
```

## Global shell — mobile

```
┌──────────────────────────────┐
│ BISCUIT   ◐ Connected  ▣  ⚙ │
├──────────────────────────────┤
│ ┌──────────────────────────┐ │
│ │ OPERATION  Wardrive 0:42 │ │
│ │ AP 38 BT 12  [Open][⏻]   │ │
│ └──────────────────────────┘ │
│                              │
│      ACTIVE SCREEN           │
│                              │
│                              │
├──────────────────────────────┤
│  ⌂      ◉      📶     📡    ≡ │
│ Home  Wardrive  WiFi   BT  Term│
└──────────────────────────────┘
```

## Device panel (right drawer)

```
┌───────────────────────────────┐
│ Devices                [✕]    │
│ ───────────────────────────── │
│ ▣ Biscuit Pro   ● Connected   │
│   v1.6.0 · last seen now      │
│                               │
│ ▣ Biscuit Ultra  ● Nearby -51 │
│   Connect                     │
│                               │
│ ▣ Biscuit DIY    ○ Out of range│
│   Try connect                 │
│ ───────────────────────────── │
│ + Add new device              │
│   (BLE scan by service UUID)  │
└───────────────────────────────┘
```

## Dashboard

```
┌───────────────────────────────────────────────────────────────┐
│ DEVICE                       Biscuit Pro · v1.6.0 / v1.5.44   │
│ Battery 87%  Temp 41°C  CPU 240/160 MHz  SD —  Partition ota_0│
├───────────────────────────────┬───────────────────────────────┤
│ QUICK ACTIONS         [Edit] │ PERSONAL STATS   [View all →]  │
│ ┌────────┐ ┌────────┐        │ Devices  12,481               │
│ │Wardrive│ │Scan WiFi│        │ Distance 84.2 km               │
│ ├────────┤ ├────────┤        │ Streak   6 days                │
│ │Foxhunt │ │Portal  │        │ Badges   9                      │
│ └────────┘ └────────┘        ├─────────────────────────────────┤
│                               │ UPDATES                         │
│ CURRENT OPERATION             │ ● Firmware update available     │
│ None · Start an action        │ ● Node firmware available       │
└───────────────────────────────┴───────────────────────────────┘
```

## Wardrive — live

```
┌──────────────────────────────────────────────────────────────────────┐
│ [Mode: All ▾] [🛡 CS] [⚙]                       GPS ● fix 3m   [◉]   │
│ ┌─────────────────── STATS ────────────────────────────────────────┐ │
│ │ AP 1,204  BT 892  Cell 61  Notable 3  Unique 1,731  00:12:43     │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────┬──────────────┐ │
│ │                                                  │ NODES  [−]   │ │
│ │              LIVE MAP                            │ ● This dev   │ │
│ │        ● ●─●──●  (route)                         │ ● Node-A  ●   │ │
│ │      ●  🔷   ●                                   │ ● Node-B  ●   │ │
│ │         🟣Flock  🔵BT  🟣WiFi  🟠Cell             ├──────────────┤ │
│ │                                                  │ CS     [−]   │ │
│ │                                                  │ tier: Obs 2  │ │
│ │                                                  │ [Candidates] │ │
│ └──────────────────────────────────────────────────┴──────────────┘ │
│ [Location] [WDG] [Wardrift] [Heatmap]              [⏻ Stop]         │
└──────────────────────────────────────────────────────────────────────┘
```

## WiFi Tools

```
Sniffing tab                Attacks tab                 Scanners tab
┌────────────────┐         ┌────────────────┐         ┌────────────────┐
│ SCAN MODE      │         │ ATTACK         │         │ NETWORK SCAN   │
│ ○ AP scan      │         │ ○ Deauth       │         │ SSID [_______] │
│ ○ Station      │         │ ○ Beacon spam  │         │ Pass [_______] │
│ ○ All          │         │ ○ RickRoll     │         │                │
│ ○ Probe sniff  │         │ ○ Probe spam   │         │ ○ Ping scan    │
│ ○ Beacon sniff │         │ ○ Bad message  │         │ ○ ARP scan     │
│ ○ Deauth sniff │         │ ○ Sleep        │         │ ○ Port scan    │
│ ○ Packet count │         │ ○ Captive      │         │ ○ SSH scan     │
│ ○ Pwnagotchi   │         │   Portal →     │         │ ○ Telnet scan  │
│ ○ Pineapple    │         │                │         │                │
│ ○ Channel an.  │         │ ⚠ Authorized   │         │ [Start] [⏻]    │
│ [Start] [⏻]    │         │ use only       │         │                │
├────────────────┤         │ [Start] [⏻]    │         │ RESULTS        │
│ LIVE RESULTS   │         ├────────────────┤         │ IP / MAC /     │
│ SSID Ch RSSI   │         │ PACKETS  3,201 │         │ Vendor / Ports │
│ Net1 6  -58    │         │ TARGETS  2     │         │ 192.168.1.4 …  │
│ Net2 11 -72    │         │ DURATION 0:19  │         │                │
└────────────────┘         └────────────────┘         └────────────────┘
```

## Captive Portal Hub

```
┌─────────────────────────────────────────────────────────────────────┐
│ My Portals │ Browse │ Custom │ Captures                             │
├─────────────────────────────────────────────────────────────────────┤
│ [Search portals…]                          [Sort: name ▾]  [Select]  │
│ ┌───────────────────────────────────────────────────────────────┐   │
│ │ 📄 hotel-login.html      18 KB   [▶ Evil Portal] [Karma] [⋮]  │   │
│ │ 📄 wifi-captive.html     24 KB   [▶ Evil Portal] [Karma] [⋮]  │   │
│ └───────────────────────────────────────────────────────────────┘   │
│ Attack setup:  Mode [Evil Portal ▾]  Portal [hotel-login.html ▾]    │
│ Source: [From selection ▾] / Manual SSID [______] Channel [1 ▾]     │
│ ☑ Enable deauth (target: Net1, AA:BB:…)                            │
│ ⚠ Authorized testing only                       [Start Attack]      │
├─────────────────────────────────────────────────────────────────────┤
│ LIVE CAPTURES (latest 5)                                            │
│ Portal            Email                 Password      Time          │
│ hotel-login.html  user@example.com      ••••••••      12:04:11       │
└─────────────────────────────────────────────────────────────────────┘
```

## Terminal

```
┌─────────────────────────────────────────────────────────────────────┐
│ TERMINAL   [filter: all ▾] [search…] [pause] [copy] [export] [clear] │
├─────────────────────────────────────────────────────────────────────┤
│ 12:03:59.102  →  CMD:scanap:                                        │
│ 12:03:59.118  ←  RSP:scanap:OK                                      │
│ 12:03:59.204  ←  STATUS:2:Scanning...                               │
│ 12:03:59.881  ←  DATA:AP:MyWiFi,AA:BB:CC:DD:EE:FF,6,-58,[WPA2_PSK]  │
│ 12:04:01.004  ←  DATA:STATS:120,4,0,88,0,-72,-41                    │
│ 12:04:11.550  →  CMD:stopscan:                                      │
│ 12:04:11.566  ←  RSP:stopscan:OK                                    │
│ 12:04:11.902  ←  STATUS:1:Ready                                     │
├─────────────────────────────────────────────────────────────────────┤
│ CMD: [______________________________________] [Send]                 │
└─────────────────────────────────────────────────────────────────────┘
```

## Firmware update

```
┌───────────────────────────────────────────────────────────────┐
│ FIRMWARE UPDATE                       Channel: [Production ▾] │
│ Current: C5 v1.6.0  ·  WROOM v1.5.44                          │
│ Available: v1.6.2                            [Release notes]   │
├───────────────────────────────────────────────────────────────┤
│ WiFi SSID   [____________________]                             │
│ Password    [____________________]  ☐ Show                     │
│ ☐ Force reflash   (battery 87% ✓)                             │
│                                       [Check]  [Start Update]  │
├───────────────────────────────────────────────────────────────┤
│ PROGRESS                                                       │
│ C5 scanner     ████████████████ Installing 78%                  │
│ WROOM gateway  ○ queued                                        │
│ Stage: c5_installing:78                          [Cancel]       │
└───────────────────────────────────────────────────────────────┘
```
