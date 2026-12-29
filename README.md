# PUKIMON 3D

Original browser 3D monster-collecting game inspired by the classic *Pokémon 3D* fan game (pokemon3d.net). Built with Three.js, TypeScript, and Vite. All Pukimon, characters, maps, and names are original creations; no Nintendo / Game Freak / Creatures assets or names are used or shipped.

- **Live demo:** https://t-tvnq5v9j.go.altare.global
- **Version:** 0.2.0
- **Docs:** [PRD](docs/PRD.md) · [Changelog](docs/CHANGELOG.md) · [Workflow](docs/WORKFLOW.md) · [RE findings](docs/RE-FINDINGS.md)

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build to dist/
npm run preview  # serve dist/
```

## Controls

| Input | Action |
| --- | --- |
| `WASD` / Arrow keys | Move (relative to camera) |
| `Shift` | Run |
| Mouse drag | Orbit camera |
| Mouse wheel | Zoom |
| `E` | Talk / read sign / advance dialog |
| `M` or `Esc` | Pause menu (party, bag, save) |
| `Enter` / `Space` / click | Advance battle and dialog messages |

## Gameplay loop

1. Pick a starter: **Emberkit** (Fire), **Tidepup** (Water), or **Leafling** (Grass).
2. Explore **Palmwind Town**, **Route 29**, **Stillwater Pond**, the **Puki Center**, and your **Home**.
3. Walk in tall grass for wild encounters. Weaken a Pukimon and throw a **Puki Orb** to catch it (party limit 6).
4. Battle wild Pukimon and two trainers (Camper Bima, Angler Sari) in turn-based combat with type effectiveness, potions, switching, XP, level-ups, and evolution at Lv.7.
5. Heal at the Puki Center (Nurse Lila) or Home (Mom); collect rewards from Aide Jono and defeated trainers.
6. Progress saves automatically after battles/heals, and manually from the pause menu (`localStorage` key `pukimon3d_save_v1`).

## Content

- **Species (10):** Emberkit → Blazefang, Tidepup → Tidalon, Leafling → Thornleaf, plus Sparkit, Pebblo, Wispurr, Dewfin.
- **Types:** Normal, Fire, Water, Grass, Spark, Rock with a simple effectiveness chart.
- **Moves (12):** `bump`, `swipe`, `cinder`, `blazepounce`, `splashdash`, `tidalcrash`, `vinelash`, `bloom`, `sparknip`, `thunderroll`, `pebble`, `boulder`.
- **Maps (5):** `town`, `route`, `pond`, `center`, `home`.
- **Dex tracking:** seen/caught counts shown in the pause menu.

## Project structure

```
index.html
src/
  main.ts                 game loop, modes, world controller, battle orchestration
  style.css               UI styling
  data/
    species.ts            species, moves, type chart
    maps.ts               tile maps, warps, NPCs, trainers, signs, encounters
  game/
    state.ts              Puki instances, XP/evolution, save/load, dex
    battle.ts             damage, capture, wild generation, XP rewards
  engine/
    models.ts             procedural low-poly Pukimon + trainer meshes
    world.ts              tile map -> Three.js scene, collision
    battle-scene.ts       battle arena scene + animations
  ui/
    overlays.ts           title, starter picker, HUD, dialog, pause menu
    battle-ui.ts          battle HUD and menus
docs/                     PRD, changelog, workflow, reverse-engineering notes
```

## Public hosting (VPS Altare)

Two `tmux` sessions keep the site online:

```bash
tmux new -d -s pukimon-web 'python3 -m http.server 8080 --bind 127.0.0.1 --directory /root/game/pukimon-3d/dist'
tmux new -d -s pukimon-tunnel 'altr tunnel 8080'
```

`dist/` is rebuilt with `npm run build`; the static server serves the new files immediately. For a custom domain use `altr tunnel 8080 --name pukimon3d --domain game.example.com` (Altare Plus) or Cloudflare Tunnel with the installed `cloudflared`. See [docs/WORKFLOW.md](docs/WORKFLOW.md) for details and troubleshooting.
