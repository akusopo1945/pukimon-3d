# Changelog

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
