# Contributing

> **This project is a one-off and is not maintained.** Issues and pull requests are not monitored or reviewed. These notes are kept only as a record of the original development conventions. Fork the repository if you want to continue the work.

## Ground rules

- **Protocol fidelity only.** Do not invent or send undocumented GATT commands. Every wire-format change must cite a page in the [Biscuit Wiki](https://codehedge.github.io/Biscuit-Wiki/) or the companion design in [`docs/web-companion-design.md`](docs/web-companion-design.md).
- **Authorized use.** Keep the first-run acknowledgement, authorization warnings, and confirmation gates intact. Never weaken them to improve "convenience".
- **Honest limitations.** If the browser cannot do something the native app can (background scanning, iOS BLE, true mesh recon), surface it in the UI rather than faking it.

## Making a change

1. Fork / branch from `main`.
2. Keep the app build-free: plain ES modules in `webapp/js/`, no framework, no bundler.
3. If you change protocol framing or parsing, update `docs/web-companion-design.md` and add a case to the core tests mentally (test script is external; describe what you verified in the PR).
4. Run the checks below before opening a PR.

## Checks

```sh
# Syntax-check every JS module
find webapp -name '*.js' -print0 | xargs -0 -n1 node --input-type=module --check

# Serve and smoke-test manually in Chrome/Edge
python3 -m http.server 8765 --bind 127.0.0.1 --directory webapp
# Open http://127.0.0.1:8765/
```

CI runs the JS syntax check on pushes and pull requests.

## Reporting issues

Use the issue templates. For bugs, include: browser + version, OS, secure context (HTTPS/localhost), device model + firmware, steps to reproduce, and the relevant lines from the in-app Terminal (with any sensitive data redacted).
