# Santa's Run — agent notes

Touch-screen endless runner for Tatweer Misr Christmas 2026 (portrait 1080x1920 kiosk). Offline, no backend, no Firebase.

## Stack
SvelteKit 3 + Svelte 5 runes + Tailwind 4 + Vite 8, `@sveltejs/adapter-static` (SPA, `ssr=false`). Game = one `<canvas>` 1080x1920 driven by `requestAnimationFrame` with delta time; DOM overlays for HUD/screens. The 1080x1920 stage is CSS-scaled to fit any window.

## Structure
- `src/lib/engine.ts` — pure rules (physics, jump/double-tap, spawn, canes, sleigh ride, streak, sprint, collisions, score, rating, settings normalisation). No DOM. Tested.
- `src/lib/render.ts` — canvas drawing + **`ASSETS` map** (one place to swap sprites in `static/assets/`), particles, pop-up labels.
- `src/lib/audio.ts` — synthesised effects and sleigh-bell groove. Every candy cane plays the same short coin sound. No sound files.
- `src/routes/+page.svelte` — screen flow (attract → how → countdown → play → thanks → attract), input, idle, `window.__sr()` debug state.
- `src/lib/Admin.svelte` — password-gated settings overlay.
- `tests/engine.test.ts` — `node --test` (Node ≥23 strips TS types).

## Commands (pnpm isn't on PATH)
- install: `npx -y pnpm@12 install`
- dev: `npx -y pnpm@12 dev` · build: `npx -y pnpm@12 build` · preview: `npx -y pnpm@12 preview --port 4317`
- test: `npx -y pnpm@12 test` · typecheck: `npx -y pnpm@12 check`

## Loading and offline (web)
- `src/app.html` holds a splash with a progress bar that shows before any script. `src/lib/preload` loads every picture and font listed by the build, then removes it. New files in `static/` are picked up by themselves.
- `src/service-worker.js` saves the whole game on the first visit, so the site then works offline. Off in the Windows app and in dev. `static/manifest.webmanifest` lets phones add it to the home screen.

## Conventions
- Input: `pointerdown` on the stage (touch/mouse), `Space`/`ArrowUp` for keyboard. 1st tap jumps instantly; a 2nd tap within `dtWindow` ms of the jump boosts to the high apex (no delay on the normal jump).
- Admin: **PageDown**; backups **Ctrl+Shift+A** and a **3 s long-press in the top-left 160x160 corner**. Password = `ADMIN_PASSWORD` in `.env` (default `2013`), baked into the bundle at build time (OK for an offline kiosk; never deploy this build publicly without a server check).
- Settings persist in `localStorage['santas-run.settings']`; play count in `santas-run.plays`. A saved setting overrides new defaults → use Admin **Defaults → Save** on the kiosk after changing defaults.
- QA hooks: `window.__sr()` returns phase/score/y/obstacles; `?only=large|small` forces obstacle size.

## Game rules
- 1 point per 50 px run, small obstacle 50, large 100, candy cane 10, close call 25. Hit = −50 and the streak resets (admin can switch to game over).
- Streak multiplier: x2 / x3 / x4 at 4 / 9 / 16 obstacles in a row. Last 10 s = final sprint, x2.
- Sleigh bell at 25 % and 60 % of the game: 6 s ride, 1.4x speed, smashes obstacles (100 each), pulls in canes. It must stay reachable just by running (tested).
- The first 7 s only has single-jump obstacles. The first two of each size show TAP! / DOUBLE TAP!.
- Stars: 85 % clean + 30 canes = 3, 60 % = 2. "Score to beat" is an admin option, off by default, memory only.
- Look = approved design v3. Montserrat stands in for Fieldwork (see `src/app.css`).

## Windows app (Tauri 2)
- `src-tauri/`: full screen, no window frame, sound without a first click, WebView2 is not bundled: Windows 11 and updated Windows 10 already have it, and the installer downloads it only if it is missing. Close with Alt+F4.
- `.github/workflows/windows.yml` builds on every push to `master` (not for .md-only changes) or by hand from the Actions tab. Caches: compiled Rust crates (`rust-cache`), pnpm store, NSIS + WiX downloads. Keep `src-tauri/Cargo.lock` committed: changing it rebuilds the crates.
- The installers (`.exe` per user, `.msi` for all users; use one, not both) are in the run's artifact, `santas-run-windows`. Optional repository secret `ADMIN_PASSWORD` sets the admin PIN; without it the default is used.
- On a Windows PC: `npm run app`.

## Env / secrets
`.env` (gitignored): `ADMIN_PASSWORD`. Template: `.env.example`.
