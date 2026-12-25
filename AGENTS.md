# Santa's Run — agent notes

Touch-screen endless runner for Tatweer Misr Christmas 2026 (portrait 1080x1920 kiosk). Offline, no backend, no Firebase.

## Stack
SvelteKit 3 + Svelte 5 runes + Tailwind 4 + Vite 8, `@sveltejs/adapter-static` (SPA, `ssr=false`). Game = one `<canvas>` 1080x1920 driven by `requestAnimationFrame` with delta time; DOM overlays for HUD/screens. The 1080x1920 stage is CSS-scaled to fit any window.

## Structure
- `src/lib/engine.ts` — pure rules (physics, jump/double-tap, spawn, collisions, score, settings normalisation). No DOM. Tested.
- `src/lib/render.ts` — canvas drawing + **`ASSETS` map** (one place to swap sprites; missing files fall back to vector placeholders). Sprites come from `../design/assets/` copied into `static/assets/`.
- `src/routes/+page.svelte` — screen flow (attract → countdown → play → thanks → attract), input, idle, sounds, `window.__sr()` debug state.
- `src/lib/Admin.svelte` — password-gated settings overlay.
- `tests/engine.test.ts` — `node --test` (Node ≥23 strips TS types).

## Commands (pnpm isn't on PATH)
- install: `npx -y pnpm@12 install`
- dev: `npx -y pnpm@12 dev` · build: `npx -y pnpm@12 build` · preview: `npx -y pnpm@12 preview --port 4317`
- test: `npx -y pnpm@12 test` · typecheck: `npx -y pnpm@12 check`

## Conventions
- Input: `pointerdown` on the stage (touch/mouse), `Space`/`ArrowUp` for keyboard. 1st tap jumps instantly; a 2nd tap within `dtWindow` ms of the jump boosts to the high apex (no delay on the normal jump).
- Admin: **PageDown**; backups **Ctrl+Shift+A** and a **3 s long-press in the top-left 160x160 corner**. Password = `ADMIN_PASSWORD` in `.env` (default `2013`), baked into the bundle at build time (OK for an offline kiosk; never deploy this build publicly without a server check).
- Settings persist in `localStorage['santas-run.settings']`; play count in `santas-run.plays`. A saved setting overrides new defaults → use Admin **Defaults → Save** on the kiosk after changing defaults.
- QA hooks: `window.__sr()` returns phase/score/y/obstacles; `?only=large|small` forces obstacle size.
- Sounds: optional files `static/sfx/{start,jump,high,hit,clear,end}.mp3` (none shipped yet; no synthesized tones).

## Env / secrets
`.env` (gitignored): `ADMIN_PASSWORD`. Template: `.env.example`.
