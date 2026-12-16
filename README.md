# Gapjoon (گپ‌جون)

A very simple **web-based LAN chat** for a small group of friends on the same Wi‑Fi or phone hotspot. No cloud account, no internet service dependency — just open a browser and talk.

## Vision

Friends sit together (café, dorm, trip, living room). One person runs Gapjoon on a laptop or phone hotspot; everyone else opens the printed LAN URL and joins a single shared room. The app stays small, offline-capable once installed (`npm install`), and easy to run on Windows and Linux.

## Branch plan

| Branch | Status | What it is |
|--------|--------|------------|
| `main` | docs only | Project description, roadmap, and repo hygiene. No application code. |
| `onlychat` | **current work** | LAN-only, text-only web chat. Messages in a local JSON file. `npm install` → `npm start`. |
| `media` | future | Photos, videos, and file sharing (see [docs/ROADMAP.md](docs/ROADMAP.md)). **Not implemented on `main` or in this docs commit.** |

Later ideas (docs only — see the roadmap): installable PWA, desktop client (Windows/Linux), remote access via tunnel/VPN, mDNS discovery, room passwords, optional Go/Rust server rewrite.

**Workflow note:** Application work lives on feature branches such as `onlychat`. Those branches are **not** merged into `main` until product decisions say so; `main` stays documentation-focused for now.

## Assumptions (high level)

- One shared public room is enough for the first version.
- Plain HTTP on the LAN is acceptable for a trusted friend group; HTTPS/PWA comes later.
- Node.js LTS (20+) is available on the host machine.

Details for running the chat app live on the `onlychat` branch README once that branch exists.

## License

See [LICENSE](LICENSE).
