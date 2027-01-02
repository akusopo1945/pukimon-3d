# Development Workflow

## 1. Prerequisites

- Node.js 22+ and npm
- Git
- For reverse-engineering work: REA skill (`~/.agents/skills/reverse-engineer-anything`, installed via `npx -y skills add morluto/rea --skill reverse-engineer-anything -g -y`)
- Original game build for analysis only: `/root/game/rea-work/target/0.61.2.Release.zip`

## 2. Repository workflow

```bash
cd /root/game/pukimon-3d
npm install
npm run dev        # local dev on 0.0.0.0:5173
npm run build      # typecheck + build dist/
```

- Commit history is the source of truth: small, conventional commits (`chore:`, `fix:`, `feat:`, `docs:`).
- `node_modules/` and `dist/` are git-ignored; docs and source are tracked.
- Baseline commit: `chore: baseline PUKIMON 3D v0.1.0 web prototype`.
- Update `docs/CHANGELOG.md`, `docs/PRD.md`, and `package.json` version for each feature release.
- Status fitur terealisasi vs. belum ada di [AUDIT.md](AUDIT.md); perbarui audit saat menambah/menyelesaikan fitur.
- Test logika ada di `tests/run.ts` dan dijalankan dengan `npm test` (rolldown + node); CI menjalankan `npm test` sebelum build.

## 3. Verification gates

Before committing:

1. `npm test` — bundles `tests/run.ts` with rolldown and runs data/logic tests: all maps rows/warps/signs/hidden/fast travel, cave dungeons, content counts, economy/tower/quests/achievements, save slots/backups/export/import, settings/pad config/i18n parity, battle/weather/friendship/capture/sturdy, bike model, PWA manifest/icons/SW.
2. `npm run build` — strict TypeScript + Vite production build.
3. If possible, manual browser smoke test: New Game → starter → move → encounter → battle → catch → save/continue, cave entry, sightline challenge, rematch, quest claim, a11y/key remap, mobile touch, gamepad.
4. Public check after deploy: fetch the live URL and confirm the new asset hash returns HTTP 200 (service worker cache is versioned; hard refresh if stale).

## 4. Reverse engineering workflow (REA)

- REA skill installed globally; original game data inspected at `/root/game/rea-work/target/0.61.2.Release.zip`.
- Findings are recorded in `docs/RE-FINDINGS.md`.
- Boundary: use findings only to understand mechanics/formats; never copy original maps, sprites, scripts, names, or binaries into this repo. All shipped content is original.

## 5. Public deployment (GitHub Pages + custom domain)

Live site: **https://pukimon.indo.dev** (repo `akusopo1945/pukimon-3d`, branch `master`).

- Push ke `master` memicu `.github/workflows/pages.yml`: `npm ci` → `npm run build` → deploy `dist/` ke GitHub Pages.
- `public/CNAME` berisi `pukimon.indo.dev`; DNS CNAME di OpenIndo: `pukimon.indo.dev` → `akusopo1945.github.io`.
- `https_enforced` aktif (HTTPS + cert Let's Encrypt untuk `pukimon.indo.dev`).
- `dist/` tetap git-ignored; jangan commit hasil build.
- Detail setup, verifikasi, rollback, dan troubleshooting: [GITHUB_PAGES.md](GITHUB_PAGES.md).

Hosting lama (VPS Altare `tmux` + `altr tunnel 8080`) sudah tidak dipakai. Matikan bila masih jalan:

```bash
tmux kill-session -t pukimon-tunnel
tmux kill-session -t pukimon-web
```

### Troubleshooting

- `502` / blank page (Altare lama): check `tmux ls`, `curl -I http://127.0.0.1:8080/`, restart missing session.
- Stale content: confirm `dist/index.html` references the new hashed asset; hard refresh.
- GitHub Pages / DNS / cert issues: see [GITHUB_PAGES.md](GITHUB_PAGES.md).

## 6. Save data

- Keys: active slots `pukimon3d_save_slot_1..3`, legacy `pukimon3d_save_v1`, settings `pukimon3d_a11y`, `pukimon3d_keys`, `pukimon3d_sound`, `pukimon3d_gfx`, `pukimon3d_fast`, `pukimon3d_pet_hidden`, `pukimon3d_hint_hidden`, tower board `pukimon3d_tower_lb`, language `pukimon3d_lang`, last slot `pukimon3d_last_slot`.
- Shape: `{ party, bag, box, coins, map, px, pz, camYaw, timeOfDay, flags, dex }`; optional fields defaulted on load.
- Broken/blocked positions are reset to `town (13.5, 16.5)`; unknown maps reject the save.
- Big maps are generated deterministically in `src/data/worldgen.ts`; after editing generators re-run map validation (row widths, warps/arrivals, NPC/sign reachability) before committing.

## 7. Transition & rendering notes

- Cross-region warps call `Game.transitionToRegion`: fade → `World.buildAsync` with progress callback (or an instant LRU cache hit) → title card → fade in. Same-region warps call `enterWorld` synchronously.
- `World` batches every static and small-animated part through `Instancer` (`src/engine/world-batch.ts`): growable `InstancedMesh` buckets keyed by geometry × white material template × shadow flags, per-instance colour, slot free-list and dirty-flag uploads; `PartSet`/`adoptModel` mirror group hierarchies so NPC/wild animations drive instanced parts. Real-time point lights come from a 5-light pool assigned to the nearest lamp/torch sites. `dispose()` releases instanced buffers; up to 3 finished `World`s stay in an LRU cache (`Game.worldCache`).
- Day/night is computed in `Game.applyEnvironment()` from `dayTime` (0..1, 4-minute cycle) and the map's region palette.
