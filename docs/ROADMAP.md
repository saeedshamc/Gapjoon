# Gapjoon roadmap

This document describes planned branches and future ideas. Implementation happens on feature branches; `main` keeps documentation and hygiene only.

---

## `onlychat` (first implementation branch)

**Goal:** LAN-only, text-only web chat for friends on the same network.

- Node.js (LTS 20+), plain JavaScript ES modules, Express + `ws`, no TypeScript build, no bundler.
- Static HTML/CSS/vanilla JS frontend; works fully offline after `npm install`.
- Username registration with secret token (hashed on disk); auto-login via `localStorage`.
- One public room; messages persisted in `data/chat.json`.
- Online user list, join/leave system notices, rate limiting, graceful shutdown.
- Dark/light/system themes; mixed Persian/English bidi-safe rendering.
- Run: `npm install` then `npm start`. Listen on `0.0.0.0`, print LAN URLs.

**Out of scope for this branch:** files/media, HTTPS/PWA, desktop wrapper, remote access, passwords, private chats, multiple rooms.

---

## `media` (future — do not implement yet)

Sending photos, videos, and files in chat.

### Design notes

- **Separate upload path:** HTTP `POST /upload` streams the file to disk. Never send file bytes over WebSocket.
- **Metadata over WebSocket:** after a successful upload, the client (or server) emits a chat message containing file metadata (id, name, mime, size, optional thumbnail URL) — not the binary payload.
- **Thumbnails:** generate/serve image thumbnails for gallery-like previews in the message list.
- **Video seeking:** serve media with HTTP `Range` support so browsers can seek.
- **Limits:** enforce a maximum file size; reject or truncate accordingly with clear errors.
- **Token-protected file URLs:** downloads require a valid capability token (or session token) so guessing URLs is not enough.
- **Optional cleanup:** periodically or on startup remove old unused files under the data directory to bound disk use.

### Suggested follow-ups when building `media`

- MIME allowlists and content-type sniffing.
- Progress UI for large uploads on mobile.
- Quotas per user or per room.

---

## Later ideas (documentation only)

These are product directions, not scheduled branches yet.

### Installable PWA on phones

Service worker + web app manifest would allow “Add to Home Screen.” Browsers generally require **HTTPS** or **localhost**. On a real LAN that implies either:

- a real domain + Let’s Encrypt, or
- a local CA / trusted certificate distributed to friends’ devices.

Plain HTTP LAN chat (`onlychat`) cannot be a reliable installable PWA without that.

### Desktop client (Windows and Linux only)

Wrap the same web UI with **Tauri** or **Electron**, and add a prominent **“Create room”** / start-server button so a non-technical host does not need the terminal. macOS is intentionally out of scope for this idea unless requirements change.

### Remote access via tunnel / VPN

When friends are not on the same Wi‑Fi:

- Tailscale or WireGuard (peer VPN),
- Cloudflare Tunnel,
- or a small VPS reverse proxy.

Document threat model: once off-LAN, authentication and TLS become more important.

### mDNS auto-discovery

Advertise the chat server on the local network (e.g. `gapjoon.local`) so users do not have to type an IP. Platform support and firewall quirks vary.

### Room passwords

Optional shared password or invite code for the room, especially useful once remote access exists. Still distinct from per-user passwords.

### Server rewrite (Go / Rust)

Optional rewrite of the Node server into a **single static binary** for easier distribution (no `npm install` on the host). Keep the same HTTP/WebSocket protocol and JSON data files where practical so the web UI can stay unchanged.

---

## Suggested sequencing

1. Ship and harden `onlychat` with friends on real LANs/hotspots.
2. Add `media` with streaming upload, Range, and tokenized URLs.
3. Decide on PWA (needs TLS story) vs desktop wrapper vs tunnel based on how the group actually uses the app.
