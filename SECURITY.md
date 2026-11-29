# Security policy

## Scope

This project is a web client for Biscuit security-research devices. It stores all data locally in the browser (IndexedDB) and does not transmit captures or API keys anywhere except services the operator explicitly configures.

## Reporting a vulnerability

Please **do not** open a public issue for security-sensitive findings. Instead, use GitHub's private vulnerability reporting (Security → Report a vulnerability) on this repository, or contact the maintainer directly.

Include:

- Affected file / component (e.g. `webapp/js/core/ble.js`, `webapp/js/core/protocol.js`)
- Impact and reproduction steps
- Suggested fix, if you have one

## Out of scope

- Vulnerabilities in the Biscuit firmware or official mobile apps — report those to their respective maintainers.
- Findings that require the operator to have already granted a malicious site Bluetooth permission.
- Behavior of third-party browsers that do not implement Web Bluetooth.

## Supported versions

None. This was a one-off project and is not maintained; no versions receive security fixes or triage.
