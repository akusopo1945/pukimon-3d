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
- Catatan: test logika saat ini dijalankan di luar repo (esbuild + node); `npm test` dan test di CI belum tersedia.

## 3. Verification gates

Before committing:

1. `npm run build` — strict TypeScript + Vite production build.
2. Map validation script (esbuild bundle + node, dijalankan ad-hoc — belum ada di repo): every map row width matches, all warp tiles are walkable and reachable, arrival tiles are walkable and not warps, NPCs/signs are reachable and not on blocked tiles, hidden items are walkable and reachable.
3. Runtime test (esbuild bundle + node): save/load round-trip, 3 save slots + export/import + legacy normalize, achievements sync, battle weather/crit/held-item smoke test, quests claim, `evolveNow`, a11y/key/quality/fast-text settings persistence, audio settings persistence, `World.buildSync` for all 15 maps (incl. decor/lava/torches/wilds), `TitleScene` update, `BattleScene` arena/weather/FX/animation stepping, portrait expressions, garden plots update, hidden meshes exist.
3b. v0.9 logic test: PP/friendship/shiny init and legacy normalize, learn/replace moves, STAB/stages/burn/abilities, Sturdy, status ticks, paralysis speed, AI move scoring with PP filtering, type hints, status capture bonus, night/shiny wild spawns, heal reset, fast-text persistence, shiny creature colors.
4. Model test (esbuild bundle + node): `buildCreature` for all 26 species (mesh count + eyes/tail/ears) and `buildTrainer` userData (shirtMats/eyes/arms/legs).
5. Logic checks for battle/state changes: damage/effectiveness, capture bounds, XP/level-up, evolution, encounter tables.
6. If possible, manual browser smoke test: New Game → starter → move → encounter → battle → catch → save/continue, cave entry, sightline challenge, rematch, quest claim, a11y/key remap.
7. Public check after deploy: fetch the live URL and confirm the new asset hash returns HTTP 200 (service worker cache is versioned; hard refresh if stale).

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

- Cross-region warps call `Game.transitionToRegion`: fade → `World.buildAsync` with progress callback → title card → fade in. Same-region warps call `enterWorld` synchronously.
- `World` stores instances in chunked buckets (`32×32`) keyed by geometry/color/material; `dispose()` releases instanced buffers when switching maps.
- Day/night is computed in `Game.applyEnvironment()` from `dayTime` (0..1, 4-minute cycle) and the map's region palette.
