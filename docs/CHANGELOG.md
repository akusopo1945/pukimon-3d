# Changelog

## v0.3.0 — World expansion, regions & cinematics

- Added region system: `palmwind`, `mosswood`, `ember`, `tidal` with per-region palettes, sky/fog, taglines, and visited flags.
- Added 3 generated 64×64 regions: Mosswood, Ember Ridge, Tidal Shore, linked in a loop with Palmwind (town north gate, pond south gate, Mosswood east gate, Ember south gate, Tidal west gate).
- Added cross-region transition cutscene: fade to black → loading screen with real chunk-build progress → region title card (skippable) → fade in; minimum 1.2s display.
- Rewrote world renderer to chunked `InstancedMesh` buckets (32×32 chunks) with region palettes, lava tiles, NPC meshes, water/NPC idle animation, and async progressive build.
- Added day/night cycle (4 minutes) affecting sky, fog, sun and hemisphere light; persisted in save.
- Added 3 species (Mossling, Emberhorn, Coralisk) and 3 moves (Moss Pulse, Flame Horn, Coral Cannon).
- Added 3 region Wardens (Fern, Ignis, Coral) with 3-Pukimon teams and coin/orb/potion rewards.
- Added coins (battle drops + trainer rewards), Shopkeeper Mira in town (Puki Orb 100, Great Orb 300, Potion 150), Great Orb item (×1.6 catch rate).
- Added Puki Box (overflow catches go to box; pause menu swap party↔box) and quest Journal (`J`) tracking region visits, wardens, and catches.
- Updated HUD hint, docs, PRD, and save schema defaults (box, coins, timeOfDay, greatorb).
- Verified: build passes, map validation/BFS passes for all 8 maps, World builder runtime-tested for all maps, async build progress verified.

## v0.2.0 — Content & trainers

- Added evolutions for starters at Lv.7: Emberkit → Blazefang, Tidepup → Tidalon, Leafling → Thornleaf.
- Added Dewfin species and Stillwater Pond map with wild encounters, sign, and Angler Sari trainer.
- Added Home interior map accessible from the right house door; Mom heals the party.
- Added trainer battles: multi-Pukimon teams, sequential send-outs, no run/capture, one-time rewards and post-battle dialog. Camper Bima added to Route 29.
- Added Dex tracking (seen/caught) and display in pause menu.
- Increased XP rewards so evolution is reachable in a short session.
- Added documentation: README, PRD, changelog, workflow, reverse-engineering findings.
- Verified maps via BFS reachability and warp validation; build passes.

## v0.1.1 — Bug fixes

- Fixed character unable to move: spawn `(12.5, 17.5)` was inside sign tile `(12, 17)`; sign moved to `(12, 16)` and spawn moved to `(13.5, 16.5)`.
- Invalid/blocked saved positions reset to town spawn on Continue.
- NPCs now block movement.
- Camera yaw persisted; auto-save after starter selection; save defaults for older saves.
- House windows only render on exposed wall faces.

## v0.1.0 — Baseline prototype

- Initial Three.js + TypeScript + Vite web game branded PUKIMON 3D.
- Title screen, starter selection, 3 outdoor/interior maps (town, route, center), tile collision, camera orbit/zoom, NPC dialog, signs, tall-grass encounters.
- Turn-based battle with 6 species, 12 moves, type chart, capture, potions, switching, XP/level-up, blackout.
- Pause menu, HUD, localStorage save/load.
- Public hosting via VPS Altare (`tmux` static server + `altr tunnel`).
