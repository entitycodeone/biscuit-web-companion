# Changelog

All notable changes to this project are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Complete zero-install PWA in `webapp/` (13 screens + settings), Web Bluetooth GATT transport, protocol framing/parser, IndexedDB persistence, exports, themes, confirmation gates, and raw Terminal.
- Design document and wireframes, based on the public [Biscuit Wiki](https://codehedge.github.io/Biscuit-Wiki/) (external source of truth, not vendored).
- GitHub repository scaffolding: README, contributing/security/changelog, issue + PR templates, CI workflow, `.gitignore`.

### Fixed
- Disconnected pill showed `null%` when the device does not report battery level.
- Native dropdown menu items stayed white in dark themes — added `color-scheme` to all themes and explicit `select option` styling.
- Top-bar and Settings theme selectors could get out of sync; `applyTheme()` now updates both.
- Service worker cache could serve stale CSS/JS after edits — assets are versioned and cache bumped to v3.

### Verified
- Live Waveshare Biscuit (`10:BD:A3:E6:42:56`, firmware v1.7.2) discovered via BlueZ and connected over GATT; status/settings/DIS reads and `CMD:status`/`CMD:ping` → `RSP:…:OK` notifications confirmed.
- 25/25 end-to-end UI checks passed with a Web-Bluetooth mock seeded from real captured device data; 6/6 core protocol tests passed; zero runtime errors.
