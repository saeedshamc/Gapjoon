# Gapjoon (گپ‌جون) — `onlychat`

LAN-only, **text-only** group chat for friends on the same Wi‑Fi or phone hotspot. No cloud, no accounts beyond a username stored on the host machine.

> This README is for the **`onlychat`** branch. `main` holds docs-only history; see [docs/ROADMAP.md](docs/ROADMAP.md) for `media` and later ideas.

## Requirements

- **Node.js 20+** (LTS). See `.nvmrc` (`20`) and `package.json` `engines`.
- Windows or Linux. No OS-specific scripts.

## Install and run

```bash
npm install
npm start
```

Development (auto-restart on file changes):

```bash
npm run dev
```

Tests:

```bash
npm test
```

The server listens on **`0.0.0.0`** so other devices on the LAN can connect. On start it prints every LAN URL, for example:

```text
  LAN:     http://192.168.1.5:3000
```

Open that URL on phones/laptops on the **same network**. Share it with friends. Choose a username once and chat in one shared room.

### Phone hotspot

1. One person enables a hotspot (or everyone joins the same Wi‑Fi).
2. Run Gapjoon on a laptop (or any machine) connected to that network.
3. Friends open the printed `http://<lan-ip>:3000` URL in a mobile browser.

### Firewall tips

- **Windows:** when Node.js first listens, allow it through Windows Defender Firewall (Private networks). If friends cannot connect, check inbound rules for Node / port 3000.
- **Linux (ufw example):** `sudo ufw allow 3000/tcp` (or your chosen port).

## Configuration

| Source | Meaning | Default |
|--------|---------|---------|
| `PORT` or `--port` | HTTP + WebSocket port | `3000` |
| `DATA_DIR` or `--data` | Directory for `chat.json` / `users.json` | `./data` |

Examples:

```bash
PORT=8080 npm start
node server/index.js --port 8080 --data ./my-data
```

## Data on disk

Created automatically (git-ignored):

- `data/chat.json` — chat messages (JSON array)
- `data/users.json` — usernames + **hashed** tokens (not the raw tokens)

Writes are atomic (temp file + rename), debounced while chatting, and flushed on `SIGINT` / `SIGTERM`.

## How login works (no passwords)

1. First visit: pick a username (2–24 characters; Persian and English OK; ZWNJ allowed).
2. Server creates a random secret token, stores only its hash, returns the token once.
3. Browser keeps `username` + `token` in `localStorage` and reconnects automatically.
4. **Log out / change user** clears local storage.

**Limitation:** a new device, another browser, or cleared site data cannot reclaim the old username without the token — you must pick a **new** username. There is no password recovery in this version.

## Themes

Default follows `prefers-color-scheme`. The **Theme** button cycles **system → light → dark** and remembers the choice in `localStorage`. Theme is applied in `<head>` before paint to avoid a flash.

## Fonts

UI uses **Vazirmatn** (SIL Open Font License) embedded as `public/fonts/Vazirmatn-Variable.woff2`, with system fallbacks. No CDN / Google Fonts.

Stack: `"Vazirmatn", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.

## Manual bidi checklist (mixed Persian / English)

Use these in real messages and confirm alignment/`dir="auto"` look right:

| Case | Sample |
|------|--------|
| Pure Persian | `سلام دوستان، حالتون چطوره؟` |
| Pure English | `Deploy finished on port 3000.` |
| Persian + English word | `سلام، برای deploy کردن باید npm start بزنی` |
| English + Persian word | `Please open گپ‌جون on your phone.` |
| Numbers / punctuation at line ends | `نسخه 2.0 آماده است.` / `Ready in 5 minutes.` |
| URL inside Persian | `ببین https://example.com/docs خوبه` |
| Code in backticks (plain text) | `بعدش \`npm test\` رو اجرا کن` |
| Persian username | register as `سارا` |
| English username | register as `Alex` |
| Multi-line mix | one line Persian, next line English in the same message |

Also check: your own bubbles differ from others; timestamps stay LTR; Enter sends, Shift+Enter newline; IME composition does not send early.

## Known limitations

- No passwords / no reclaiming a name without the browser token.
- Plain **HTTP** (fine on trusted LAN) — not an installable PWA yet (needs HTTPS or localhost).
- No push notifications when the tab is closed.
- One public room; text only (no files — see `media` in the roadmap).
- Token is bearer-like in `localStorage`; anyone with physical access to that browser profile can chat as you.

## Assumptions

- Friends on the same LAN/hotspot are a trusted group; we prioritize simplicity over TLS.
- One shared room is enough for v1.
- Host keeps the Node process running while the hangout lasts.
- Uniqueness of usernames is case-insensitive and normalizes Arabic/Persian Yeh (ي→ی) and Kaf (ك→ک) for comparison only; message text is never normalized or stripped (including ZWNJ).
- Replacing an open WebSocket with a second login for the same user disconnects the older tab.

## Project layout

```text
server/     Node HTTP + WebSocket
public/     Static UI (HTML/CSS/JS) + fonts
data/       Runtime JSON (git-ignored)
test/       node:test unit tests
docs/       Roadmap
```

## Branch plan (summary)

| Branch | Role |
|--------|------|
| `main` | Docs + hygiene only |
| `onlychat` | This text chat (do not merge into `main` unless agreed) |
| `media` | Future file/photo/video uploads — see [docs/ROADMAP.md](docs/ROADMAP.md) |

## License

See [LICENSE](LICENSE). Vazirmatn font: SIL OFL (upstream project).
