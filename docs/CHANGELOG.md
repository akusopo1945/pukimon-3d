## v2.16.0 — PBR materials, procedural textures, fur & clearcoat

- **Procedural texture synthesis (`src/engine/textures.ts`):** deterministic tileable 128×128 `DataTexture` normal + roughness maps generated in pure code (works in browser and Node tests) for `skin`, `fur`, `polish`, `scale`, `stone`, `wood`, `metal` and `matte`. Each pair is cached once and tagged with `texKey` so `matKey()` keeps instancing buckets deterministic.
- **PBR material factory (`src/engine/models.ts`):** `mat()` now accepts `finish`, `metalness`, `clearcoat`, `sheen` and defaults to `skin` (organic micro-grain normal + roughness maps). `matKey()` includes map keys and physical properties so textures never collide across instancing buckets. Town stays ~27 meshes and procedural creatures stay within the ≤10 bucket budget.
- **Close-up physical PBR (`src/engine/pbr.ts`):** `applyPbrLook()` / `applyCloseupStyle()` upgrade battle, title and follower models to `MeshPhysicalMaterial` with clearcoat on glossy eyes, accents and crystals, plus warm sheen on fur. Overworld wild creatures and NPCs stay on the cheaper instanced `MeshStandardMaterial` path.
- **Hair & fur detail (`src/engine/procedural.ts`):** deterministic `furry` trait (normal/grass types plus seeded individuals) adds tapered instanced tufts on crown/cheeks and switches body parts to the directional fur normal/roughness finish. Eyes and emissive accents use the `polish` finish for a wet, glossy read.
- **Stylized cel shading toggle (`src/ui/settings.ts`, `src/ui/overlays.ts`, `src/i18n.ts`, `src/main.ts`, `src/engine/title-scene.ts`, `src/engine/battle-scene.ts`):** realistic PBR is the default; `Stylized cel shading` in title graphics / pause display switches close-up heroes and trainers to the 3-band toon look + outlines. Persisted via `loadStyle()`/`saveStyle()` and included in settings export/import.
- **Tests / PWA:** assertions for procedural map generation/caching, finish bucket separation, furry trait and tufts, close-up clearcoat and style switching. Credits version 2.16.0; service worker cache `pukimon3d-v55`.

## v2.15.1 — Eyelid blink realism & calmer graphics quality

- **Eyelid blink (`src/engine/procedural.ts`, `src/main.ts`, `src/engine/battle-scene.ts`, `src/engine/title-scene.ts`):** replaced vertical eye squashing with a sliding body-coloured eyelid + lash line driven by `smoothstep`, `blinkAmount()`, `blinkFromTimer()` and `setCreatureBlink()`. The lid is parked at `y = 100` and `visible = false` by default so `adoptModel()` keeps overworld instancing safe. Open eyes stay unchanged while blinking/squinting reads as a real lid closing.
- **Calmer High quality & opt-in bloom (`src/main.ts`, `src/ui/settings.ts`, `src/ui/overlays.ts`, `src/i18n.ts`):** bloom + colour grading now run only when explicitly enabled (default off), so High renders directly like Low instead of going through `EffectComposer`. High DPR cap lowered from 2 to 1.5; Low/Medium/High differ by shadows, light budget, weather density and resolution. Added a persistent `Cinematic bloom & grading` toggle in title graphics settings and pause display settings, plus `loadBloom()`/`saveBloom()` and settings export/import support.
- **PWA:** service worker cache `pukimon3d-v53`; Credits version 2.15.1.

# Changelog

## v2.15.0 — Procedural modeling, seeded individuals & cel shading

- **Procedural anatomy grammar (`src/engine/procedural.ts`):** `buildProceduralCreature(speciesId, shiny?, seed?)` synthesises all 26 species from deterministic traits derived from `SPECIES` stats, type, evolution stage and an optional individual seed (FNV-1a + mulberry32). Traits drive head/body proportions, ear length & tilt, tail curl, crest style/count and surface pattern; every part is a tagged unit-primitive mesh so `Instancer` buckets stay shared.
- **Instancer-native primitive library (`src/engine/models.ts`):** added `UNIT_CAPSULE`, `UNIT_OCTA`, `UNIT_TORUS`, `UNIT_DISC`, `UNIT_DROP` (lathe teardrop) and extended `geoKey()` with radial/tubular/cap/detail/point-count fields. Richer anatomy costs no extra draw calls per creature (≤10 buckets per model, regression-tested).
- **Surface & silhouette detail:** projected spots/stripes/patches/runes on body ellipsoids, layered eyes with iris ring + twin catchlights, type-specific ears/tails/crests, evolution halo ring, shiny orbiting prism sparkles. `userData.eyes/ears/tail` contracts preserved for existing animations; new `crest` and `sparkles` pivots gently animate on the follower, battle and title hero.
- **Seeded individual variation:** wild Pukimon use a stable tile+slot seed (`src/engine/world.ts`); caught Pukimon pass `uid` from `src/main.ts` into the overworld follower and battle scene (`setCombatants`/`setPlayerSpecies`/`setEnemySpecies` accept an optional `seed` argument), so an individual keeps its markings everywhere.
- **Cel shading & outlines (`src/engine/toon.ts`):** battle & title hero models (creatures + trainers) use 3-band `MeshToonMaterial` (`NearestFilter` gradient) plus normal-pushed inverted-hull outlines; tiny detail parts skip the shell to avoid visual noise. Overworld instanced PBR path is untouched.
- **Tests / PWA:** regression assertions for all 26 species' contracts, seed determinism/variation, shiny sparkles, evolution stages, bucket budget, root transforms, toon gradient and outline shells. Credits version 2.15.0; service worker cache `pukimon3d-v52`.

## v2.14.0 Hotfixes — startup crash & missing NPC bodies

- **Startup crash (`src/main.ts`, commit `3801854`):** `Game` calls `applyQuality()` once in its constructor before the sun `DirectionalLight` is created, so the new `applySunShadow()` helper hit `this.sun.shadow` while `this.sun` was still `undefined` (`Uncaught TypeError: Cannot read properties of undefined (reading 'shadow')`). Added an early `if (!this.sun) return;` guard; the constructor re-calls `applySunShadow()` right after creating the sun, so per-tier shadow settings still apply.
- **Invisible NPC / wild bodies (`src/engine/world-batch.ts`, commit `71964f3`):** `adoptModel()` attaches parts of the model root with `pivot = null` (torso, head, hair, hat, belt, backpack…). `PartSet.flush()` wrote `p.local` directly for those parts, omitting the model root's position, rotation and scale, so they piled up at world origin `(0, y, 0)` while only limb parts under child pivots followed the NPC. Root-level parts now compute `root.matrixWorld × local`. Added a regression assertion in `tests/run.ts` verifying a root-level NPC part's instance matrix stays within 1.5 tiles of the runtime NPC position.

## v2.14.0 — Performance Pass: instanced world, pooled lights, cached maps & smoother frames

- **World instancing (`src/engine/world-batch.ts`, `src/engine/world.ts`, `src/engine/models.ts`):** new `Instancer` batches every static and small-animated world part (terrain, props, landmarks, NPCs, wild Pukimon, garden plots, pickups, flags, smoke, butterflies, birds, clock hands) into growable `InstancedMesh` buckets keyed by geometry × material template × shadow flags, with per-instance colour, a slot free-list and dirty-buffer uploads. Town collapsed from **444 meshes / 107 materials / 289 shadow casters** down to **27 meshes / 27 materials / 9 shadow casters** (~3,100 instances); the big region maps dropped from 300–380 meshes to **13–18 meshes** while keeping 11k–15k instances. Grass sway, water ripple and lava glow are shared vertex/material hooks on the bucket materials. `flatShading: false` on `mat()` gives faceted shapes smoother shading without extra geometry.
- **Pooled point lights (`src/engine/world.ts`):** 12 town PointLights replaced by a pool of at most **5** real-time lights (Low 2, Medium 3, High 5), re-assigned to the nearest lamp/torch sites as the player moves; lamp bodies/halos stay emissive everywhere, so the town still glows at night without 12 dynamic lights. Lantern flames and cave torches flicker on the pooled light they own.
- **Shadows & adaptive resolution (`src/main.ts`):** Medium now uses a 512 shadow map, ±12 frustum and re-renders shadows at 30 Hz (every other frame); Low uses 256; High keeps 1024 + PCFSoft + bloom. Adaptive resolution now also runs on **High** with a 0.75 floor (Low/Medium 0.6/0.65) and only samples walking/dialog/menu frames. Bloom runs at half resolution; desktop asks for `powerPreference: 'high-performance'`; `EffectComposer` still bypassed on Low/Medium.
- **Map cache & reduced per-frame work (`src/main.ts`, `src/ui/overlays.ts`):** recently visited `World`s are kept in a 3-entry LRU cache (re-entering a map is instant; stale `home` copies are invalidated on room-style changes). `applyEnvironment()` now recomputes sky/lamps once per game minute instead of every frame; `findTarget()` + interaction prompt refresh at 10 Hz (or on > 0.1-tile movement); `Overlays.setPrompt()` and `positionEmote()` skip unchanged DOM writes; name-tag/emote projections reuse one `Vector3`; world renders at 30 Hz behind menus and dialogs. Player shirt materials are cloned so outfit changes never tint shared world materials.
- **PWA:** service worker cache `pukimon3d-v51`; Credits version 2.14.0.

## v2.13.1 — Fix: character kept walking by itself after a battle on mobile

- **Stuck joystick input (`src/main.ts`, `src/ui/overlays.ts`):** on touch devices, walking into a wild encounter kept the left thumb on the joystick while `startBattle()` hid the HUD (`hideHud()`), so the pointer-up never reached the joystick handlers and `touchMove` kept its last non-zero value. When the battle ended and the HUD came back, the character resumed walking forward on its own. The same could happen when a dialog opened while the stick was held.
- **Fix (input authority):** `Game.animate()` now clears `touchMove` on every frame where `mode !== 'world'` (battle, dialog, menu, fishing, transitions), and `startBattle()` zeroes it together with `keys.clear()`.
- **Fix (joystick release):** `Overlays.hideHud()` releases any active joystick drag before removing the HUD (resetting the knob, `floating-active` state and sending `(0, 0)`), `showDialog()` releases it when `.dialog-open` is applied, and window-level `pointerup` / `pointercancel` / `blur` / `visibilitychange` listeners act as safety nets (removed with the HUD). New `Overlays` fields `releaseJoystick` and `hudCleanup`.
- **PWA:** service worker cache `pukimon3d-v50`; Credits version 2.13.1.

## v2.13.0 — Mobile Smooth: auto quality, adaptive resolution, instant multi-touch, custom joystick

- **Auto quality on phones (`src/ui/settings.ts`, `src/main.ts`):** first run now picks a quality tier from the device (`detectDefaultQuality()`): phones with ≤4 cores or ≤4 GB RAM start on **Low**, other touch devices on **Medium**, desktops on **High**. An explicit choice in Settings → Graphics (or an imported settings file) is saved and respected, while the `high` value auto-saved by older versions is ignored on phones so existing players still get the lighter tier; explicit picks are remembered via `pukimon3d_gfx_user`.
- **Lighter quality tiers (`src/main.ts`, `src/engine/weather.ts`):** **Low** = pixel ratio 1, no shadows, no bloom, direct render, 50% weather particles; **Medium** = pixel ratio ≤1.25, `BasicShadowMap`, no bloom, direct render (skips the 4-pass composer), 75% particles; **High** keeps soft shadows, bloom + grading and 100% particles. New `Weather.setDensity(frac)`.
- **Adaptive resolution (`src/main.ts`):** on Low/Medium, when the average frame rate stays under ~45 FPS for ~2.4 s the render scale drops in 0.15 steps (floor 0.6) and recovers in 0.1 steps after ~6 s above ~56 FPS. Resets when quality is changed.
- **Instant multi-touch (`src/ui/overlays.ts`, `src/style.css`):** touch buttons now fire on `pointerdown` (with `touch-action: none`, no tap highlight, text selection, long-press menu or double-tap zoom), so actions register the moment the finger lands and several fingers can press buttons while the joystick is held.
- **Custom joystick (`src/ui/overlays.ts`, `src/style.css`, `src/ui/settings.ts`):** new **Floating** mode (default) spawns the stick under the thumb anywhere in the bottom-left zone; **Fixed** keeps it anchored. Added deadzone (5–30%, default 12%), sensitivity (60–140%), a drag-to-move layout preview with **Reset**, and a **Left-handed** option that mirrors the joystick and button cluster.
- **Run moved beside the actions (`src/ui/overlays.ts`, `src/style.css`):** the Run toggle is now a small button in the right-hand action arc (left of Fish, around Interact) with an orange active state, instead of sitting under the Menu button.
- **Per-frame savings (`src/main.ts`):** NPC name tags are projected at ~10 Hz instead of every frame.
- **i18n / tests / PWA:** 8 new EN/ID/JV strings (`Joystick mode`, `Floating`, `Fixed`, `Sensitivity`, `Left-handed`, `Swap joystick and buttons sides`, `Drag the joystick to move it`, `Reset`) + joystick normalization/clamp/round-trip/legacy-payload assertions in `tests/run.ts`; Credits version 2.13.0; service worker cache `pukimon3d-v49`.

## v2.12.0 — Mobile core: Run button, touch opacity & size, HUD text size

- **Run button (`src/ui/overlays.ts`, `src/main.ts`, `src/style.css`):** mobile now has a pill-shaped **Run** toggle in the top-right HUD, directly under the Menu button (visible only on touch devices). Tap to toggle sprint on/off (gold when active); it works alongside the joystick and bike speed, and resets automatically when a menu, dialog, battle, fishing or transition starts.
- **Touch settings tab (`src/ui/settings.ts`, `src/ui/overlays.ts`, `src/main.ts`):** new **Touch** tab in Title Settings and the Pause Menu with **Button opacity** (25–100%), **Button size** (Small / Normal / Large), **HUD text size** (Compact / Normal / Large) and **Vibration** (short 10 ms buzz on touch buttons). Values persist in `localStorage` (`pukimon3d_touch`), apply live through `--touch-opacity`, `--touch-scale` and `--hud-font-scale`, and are included in Export/Import Settings.
- **Mobile layout polish (`src/style.css`):** joystick, action buttons and Run button fade to the chosen opacity while idle and stay opaque when pressed; button labels and party chips scale with the HUD text setting.
- **i18n / tests / PWA:** 12 new EN/ID/JV strings + touch-settings normalization/round-trip assertions in `tests/run.ts`; Credits version 2.12.0; service worker cache `pukimon3d-v48`.

## v2.11.0 — Clickable party chips & Pukimon detail card

- **HUD party list (`src/ui/overlays.ts`, `src/style.css`):** each party chip under the `Day N · HH:MM` clock is now a real `<button>` with hover/press/focus states. Clicking or tapping one (or pressing `1`–`6` in the world) pauses the world and opens the **Pukimon Details** card for that member.
- **Detail card (`src/ui/overlays.ts`, `src/main.ts`):** shows a large portrait (gold frame when shiny), name + level, type badge, status and Lead pill; HP bar, XP-to-next-level bar and Friendship bar (with a highlighted Bond bonus note at ≥200); Attack / Defense / Speed stats; Ability name + description; held item with effect; and all known moves with type badge, power, PP and short description.
- **Navigation (`src/ui/overlays.ts`, `src/main.ts`):** `◀` / `▶` cycle through the party without closing the card, **Set as Lead** moves the inspected Pukimon to the front of the party (persisted, HUD refreshed, toast `Lead swapped to {name}.`), and Close / Esc / M / B returns to the world.
- **i18n / tests / PWA:** 17 new EN/ID/JV strings + regression keys in `tests/run.ts`; Credits version 2.11.0; service worker cache `pukimon3d-v47`.

## v2.10.0 — Palmwind Town Overhaul (Paket A + B)

- **Palmwind Hall (`src/data/maps.ts`, `src/engine/world.ts`, `src/main.ts`):** the left `HHHHH` building in Palmwind Town is now its own map, **Palmwind Hall**, reached through the left door. The centre `ooooo` stays the only Puki Center and the right building stays **Your Home**. Inside: Clockkeeper Oren, Clerk Bimo, quest board, trophy wall, animated town clock, weather vane and inn rest corner. A new sign points to the Hall.
- **Your Home (`src/data/maps.ts`, `src/engine/world.ts`):** expanded to an 11×9 room with a bed, alarm clock, kitchen and wardrobe props, plus entry rugs. Mom and Breeder Nia keep their spots; the garden still sits along the bottom wall.
- **Day counter & HUD clock (`src/game/time.ts`, `src/ui/overlays.ts`, `src/style.css`):** `dayCount` persists in the save. The HUD shows `Day N · HH:MM` with a sun or moon icon, refreshed each game-minute. New helpers: `clockHour`, `formatClock`, `dayTimeForHour`, `daylightFactor`, `isNightTime`, `partOfDay`.
- **Sleep cutscene (`src/ui/overlays.ts`, `src/main.ts`):** pressing E at the bed plays a Zzz night→dawn animation, advances `dayCount`, wakes at 06:00, heals the party, auto-saves and toasts `Good morning! Day N begins.` Flags `slept_once` and two new Journal entries (`hall_visit`, `sweet_dreams`, 34 total).
- **Clockkeeper & alarm (`src/main.ts`, `src/ui/overlays.ts`):** Clockkeeper Oren (and the hall clock prop) opens a clock panel with a 0–23 slider and Morning/Noon/Dusk/Midnight presets; the sky, lamps and NPC schedules follow immediately. The home alarm clock offers 06/07/12/18/22 presets and toasts when the hour arrives.
- **Daily resets (`src/main.ts`, `src/game/state.ts`):** Game Host Pip's minigame now resets per `dayCount` (`lastMinigameDay`) instead of per real-world date, so sleeping brings a new round. Dance/Berry-guess still alternates by day parity.
- **NPC night schedules (`src/data/maps.ts`, `src/engine/world.ts`):** `nightSpots` move Elder Miri and Ranger Tobi to Palmwind Hall and the Town Kid to the square after dark.
- **Cooking & room styles (`src/game/town.ts`, `src/main.ts`, `src/ui/overlays.ts`):** Home Kitchen cooks **Berry Tea** (2 Berries: +40 HP and +5 friendship to the whole party) and **Energy Tart** (3 Berries: +10 PP to every move). Wardrobe sells room styles **Meadow** (free), **Sunset** (400), **Ocean** (700) and **Starry** (1000); owned styles persist in `flags['room_owned_{id}']` and recolor walls, trim, floor, bed and curtains.
- **Weather vane & weather types (`src/engine/weather.ts`, `src/game/town.ts`, `src/main.ts`):** Weather Vane offers Auto (by region), Clear, Rain and Snow; `state.weather` persists. Rain drops and snowflakes are new particle kinds; `clear` suppresses particles.
- **Town visuals (`src/engine/world.ts`):** distinct silhouettes for Puki Center (giant Puki-ball emblem, striped canopy, door lantern), Home (chimney smoke, doormat, mailbox, flower boxes, porch light) and Hall (clock tower with animated hands, banner, tower windows, steps, door lanterns). Street lamps light up at night, cobblestone paths vary across four tones, and hall/home interiors have rugs and furniture.
- **Inn (`src/main.ts`, `src/game/town.ts`):** rest at the hall inn for 40 coins to heal the party and advance the clock to 21:00.
- **i18n / tests / PWA:** 80 new EN/ID/JV strings + regression keys in `tests/run.ts`; tests updated to 16 maps and 34 Journal entries with clock, state-normalization and prop assertions; Credits version 2.10.0; service worker cache `pukimon3d-v46`.

## v2.9.1 — Map preview before Enter

- **TAB Map (`src/ui/overlays.ts`, `src/style.css`):** selecting a visited destination now previews that map on the canvas (with `Preview` badge, region header, `Arrival` spawn marker, and the tracked objective marker if present) instead of travelling immediately. Confirm with the pinned `Enter: {name}` button, or return to the current map with `Show Current`. Selectable even before buying the World Map so players can inspect discovered regions, while Enter stays disabled with the purchase hint.
- **i18n / PWA:** 7 new EN/ID/JV strings + regression keys in `tests/run.ts`; Credits version 2.9.1; service worker cache `pukimon3d-v45`.

## v2.9.0 — Purchased Fast Travel & Return Charm

- **Travel rules (`src/game/travel.ts`, `src/game/state.ts`, `src/game/economy.ts`):** Fast Travel is no longer a free unlock. Eligible destinations are Palmwind Town hub + the four complex region gates; basic Palmwind sub-maps and all cave/underground floors are walk-only. Two new coin-priced shop items at Shopkeeper Mira: **World Map** (38,888 coins, one-time permanent unlock of Fast Travel to visited regions) and **Return Charm** (5,000 coins, grants 3 charges to return to Palmwind Town from anywhere via the TAB map). `returnCharges` is persisted and normalized for old saves.
- **Map & Journal (`src/ui/overlays.ts`, `src/main.ts`, `src/game/guide.ts`, `src/style.css`):** TAB map shows the 5 destinations with `Locked · 38888 coins`, `Not visited`, `Here`, or `Fast Travel` status, a purchase hint, cave walk-only note, and Return Charm button. Journal `Fast Travel` respects the same permit and routes cave objectives to the visited region entrance.
- **i18n / tests / PWA:** 9 new EN/ID/JV strings + travel regression assertions in `tests/run.ts`; Credits version 2.9.0; service worker cache `pukimon3d-v44`.

## v2.8.3 — Wider cave interact radius

- **Cave prompt (`src/main.ts`):** `caveWarpAtPlayer()` now uses a 1.3-tile radius around the cave warp center instead of requiring the exact tile, so `[E] Enter/Exit {name}` appears while standing just in front of the cave mouth or glowing door.
- **PWA:** Credits version 2.8.3; service worker cache `pukimon3d-v43`.

## v2.8.2 — Interact-to-enter caves

- **Cave/underground gate (`src/main.ts`):** stepping onto a cave or underground warp no longer teleports automatically. Every warp into or out of a cave map (`map.cave || getMap(warp.to).cave`) now requires pressing the interact button (`E`, touch E, or gamepad Confirm). A contextual prompt `[E] Enter {name}` / `[E] Exit to {name}` appears while standing on the entrance tile. Regular region gates and doors remain automatic.
- **Journal guidance (`src/game/guide.ts`):** cave objective steps now explicitly tell the player to press `E` at the entrance and at the glowing east door.
- **i18n / PWA:** new EN/ID/JV prompt strings + updated guide steps and `tests/run.ts` regression keys; Credits version 2.8.2; service worker cache `pukimon3d-v42`.

## v2.8.1 — Realistic cave & mine entrances

- **Overworld cave mouths (`src/engine/world.ts`, `src/data/worldgen.ts`):** cave-warp tiles on the surface maps (Ember Mine, Mossy Cave, Frost Hollow) now render a full 3D entrance — dark tunnel floor and recessed back wall, rocky arch with lintel and hillside mound, flanking boulders, timber mine supports, glowing lanterns with flickering point lights and an overhead beacon. Mouth orientation follows the approaching path tile. Ember Mine also gets minecart rails and ties leading out to the ridge path. Frost Hollow sign shifted one tile east so it does not clip the arch.
- **Tests/PWA:** added approach-path assertion for every overworld cave warp in `tests/run.ts`; Credits version 2.8.1; service worker cache `pukimon3d-v41`.

## v2.8.0 — Guided Journal & cave discoverability

- **Active Journal (`src/game/guide.ts`, `src/ui/overlays.ts`, `src/style.css`):** new single source of truth for all 20 main checklist entries and 11 side quests, each with concrete step-by-step directions, objective coordinates and a recommended Fast Travel target. Journal is now tabbed (Main / Side Quests) with a pinned Active Guide panel, `Track` button per entry, `Fast Travel`, `Show on Map`, and `Stop Tracking`. Tracked objective persists in `localStorage`.
- **Objective & warp markers (`src/ui/overlays.ts`):** TAB map now labels every warp destination, renders cave doors and cave warps in orange (vs blue gates), adds `Cave` and `Objective` legend entries, and draws a red ring/diamond marker at the tracked objective when on the same map.
- **World signposting (`src/data/worldgen.ts`, `src/data/dungeons.ts`, `src/engine/world.ts`):** added Mosswood → Mossy Cave and Ember Ridge → Ember Mine signposts, extended Miner Darto / Scout Nela / Guide Toma / Scout Eira dialogs to point at the glowing east door, and gave every 3D cave door `D` glowing lanterns plus a floating beacon colored by region.
- **Localization / PWA:** 64 new EN/ID/JV strings (guide steps, signs, dialogs, UI labels) with regression keys in `tests/run.ts`; Credits version 2.8.0; service worker cache `pukimon3d-v40`.

## v2.7.2 — No-scroll world map

- **Map (`src/ui/overlays.ts`, `src/style.css`):** TAB map now uses a 2-column layout (canvas left, legend + Fast Travel right) sized to `dvh`, with Fast Travel as compact 2–4 column tiles and a pinned Close button. No vertical scroll on desktop, mobile, or landscape.
- **Docs/PWA:** Credits version 2.7.2; service worker cache `pukimon3d-v39`.

## v2.7.1 — Press-start splash gate

- **Startup (`src/ui/overlays.ts`, `src/main.ts`, `src/style.css`):** added a centered "Press SPACE or click anywhere to continue" gate before the Main Menu; any key or pointer click dismisses it and calls `audio.unlock()` so title BGM starts reliably. Main Menu itself stays centered.
- **i18n / PWA:** new prompt string in EN/ID/JV + regression key in `tests/run.ts`; Credits version 2.7.1; service worker cache `pukimon3d-v38`.

## v2.7.0 — No-scroll tabbed menus

- **Main menu (`src/ui/overlays.ts`, `src/style.css`):** compact logo + 2-column button grid with a full-width primary Continue/New Game, quick EN/ID/JV language toggle, no subtitles or bottom footer. Load/New Game now shows 3 side-by-side slot cards.
- **Settings:** 4 tabs (General, Graphics, Keyboard, Gamepad) in a fixed panel, with Export/Import Settings moved to the header; keyboard and gamepad remaps are 2-column grids instead of a hidden `<details>` accordion.
- **Pause Menu:** 6 tabs (Party, Quick, Display, Keys, Gamepad, Data) with a one-line stats header and a pinned Resume button; no nested scroll containers.
- **Layout guardrails:** removed `overflow-y: auto` from `.title-overlay.main-title`, `.title-settings`, `.panel.menu-tabbed`, and `.menu-list` in menu panels; compact breakpoints for narrow/short screens. Credits version and recorded-SFX description updated.
- **i18n/tests/PWA:** 6 new tab labels in EN/ID/JV added to `tests/run.ts` regression keys; service worker cache `pukimon3d-v37`; version 2.7.0.

## v2.6.0 — Region BGM & trainer selection

- **Region BGM (`src/audio.ts`, `public/bgm/`):** added three looping MP3 tracks mapped by region/map — `Nature Song` (Palmwind, Mosswood, Tidal Shore), `Legend of Rock` (Ember Ridge, Battle), `Beyond the Final Gate` (Frostpeak, Title) — with 800 ms crossfade, volume/mute sync, autoplay unlock on first gesture, and procedural chiptune fallback for indoor/center themes or failed loads.
- **Trainer selection (`src/ui/overlays.ts`, `src/engine/models.ts`, `src/game/state.ts`, `src/main.ts`, `src/engine/title-scene.ts`):** New Game now asks to choose **Loki** (canonical silver-haired bangs + side ponytail, amber eyes, red/white Meadow cap & jacket, denim shorts) or **Ush** (short dark hair, blue/white cap & jacket, navy pants) before the starter pick, with full thighs/hips connecting the legs to the torso. Live 3D preview on hover; `gender` persisted in save state with fallback for existing saves; outfit color cycling preserved with canonical color as outfit 1.
- **Localization:** 9 new EN/ID/JV strings for the character picker; updated About text; i18n regression keys added in `tests/run.ts` alongside gender roundtrip/normalization assertions.
- **Docs/PWA:** README and CHANGELOG updated; service worker cache `pukimon3d-v34` precaches BGM best-effort; version 2.6.0.
- **Follow-up:** trainer names set to **Loki** (♀) and **Ush** (♂); legs rebuilt with hips and upper thighs so the body connects naturally to the lower legs.
- **Audio follow-up:** added dedicated `Battle BGM` for battles (`battle` theme), `caught-a-pukimon` SFX on successful capture, and `yellow-item-found` SFX on hidden sparkle pickups, each with procedural fallback; service worker cache `pukimon3d-v35`.
- **Audio latency & dialogue SFX:** SFX clips are now fetched and decoded into `AudioBuffer` up front (with leading-silence trimming) so hidden-item/capture effects fire instantly instead of waiting on first-load network + decode; added looping `dialogue-sfx.mp3` while a dialogue box is open (`showDialog` start/cleanup), respecting SFX mute/volume. Service worker cache `pukimon3d-v36`.

## v2.5.0 — Gamepad polish, internal modals & WebGL resilience

- **WebGL startup resilience:** renderer creation retries fallback options (`antialias: false`, `powerPreference: 'low-power'`); if all fail, a localized fallback overlay with Reload is shown instead of an uncaught `THREE.WebGLRenderer` error. `webglcontextlost` prevents default, pauses rendering, and `webglcontextrestored` reapplies quality settings. Toasts for context lost/restored in EN/ID/JV.
- **Gamepad polish (`src/ui/gamepad.ts`, `src/ui/settings.ts`):** rumble via `vibrationActuator.playEffect` on encounters, hits/crits, player damage, capture success/fail (toggleable); selectable active controller (`pukimon3d_pad`) with auto fallback; deadzone slider (8–60%); remappable actions (Confirm/Interact, Back/Bag, Special/Fish, Hint, Pet, Journal, Map, Menu); gamepad config included in settings export/import (v2).
- **Internal modals (`src/ui/overlays.ts`):** replaced all `window.prompt` clipboard fallbacks with internal copy/paste modals (`showCopyModal`, `promptTextarea`) with Copy/Paste/OK/Cancel, clipboard fallback to manual select, and gamepad focus/activate support for textareas. Nickname uses the existing internal `promptText`.
- **Gamepad settings UI:** title Settings → Controls and Pause Menu → Accessibility & Controls now include Gamepad section (controller, rumble, deadzone, button remap).
- **i18n:** new strings for gamepad settings, modals and WebGL fallback in EN/ID/JV.
- **Tests:** pad defaults, normalization, export/import roundtrip, and new i18n keys covered in `tests/run.ts`.
- **Docs/PWA:** README/PRD/AUDIT/CHANGELOG updated; service worker cache `pukimon3d-v33`; version 2.5.0.

## v2.4.0 — Audit follow-up

- **Frostpeak integration:** `explore4` now requires visiting Frostpeak (Five Corners / Visit all five regions); `warden_trio` now requires Warden Bora (Warden Quartet / Defeat all four region Wardens); added `guardian_frost` quest (Warden Bora + Hollow Guard Soren, Evolution Stone + 2 Great Orbs + 550 coins). ID/JV translations added.
- **Friendship Bond bonus:** Pukimon with 200+ friendship deal ×1.1 damage and take ×0.9 damage in `calcDamage`.
- **PWA icons:** added PNG 192, PNG 512, and maskable 512 icons; manifest and apple-touch-icon updated; service worker precaches them (cache `pukimon3d-v32`).
- **i18n:** clipboard fallback prompts translated in ID/JV.
- **Tests & CI:** added `tests/run.ts` and `npm test` (rolldown + node); GitHub Actions runs tests before build.
- **Docs:** README/PRD/AUDIT/WORKFLOW updated; version 2.4.0.


## Docs audit — 2027-01-02 (v2.3.2)

- Added `docs/AUDIT.md`: verified inventory, not-yet-realized roadmap items, partial mechanics, doc mismatches, and prioritized recommendations.
- README corrected: Puki Bike price (1500), 10 achievements, 10 side quests, 3 caves / 6 floors, 5 regions incl. Frostpeak, controls table (gamepad/touch/fullscreen), night NPC behavior, list numbering, duplicate Content heading, project structure.
- PRD corrected: non-goals, current core experience, full 26-species / 15-map content spec, trainer/boss table, roadmap linked to audit.
- WORKFLOW updated: 15 maps, 26 species, note that test scripts are ad-hoc and not in repo/CI.


## v2.3.2 — Cave exit blocked by NPC fix

- **Night schedule:** cave NPCs no longer follow the outdoor night relocation; previously `computeNightSpot()` sent Scout Nela/Scout Fen to the tile in front of the cave exit, blocking it. Night spots now stay near the NPC's base and never pick tiles on or adjacent to a warp.
- **Door safety:** warp tiles are exempt from NPC collision blocking.
- **Lower floors:** removed the non-functional decorative right door from shared `DEEP_ROWS`; Scout Fen's dialog now mentions the south door back to the main cave (EN/ID/JV).
- **Docs/PWA:** service worker cache `pukimon3d-v31`; version 2.3.2.


## v2.3.1 — Bike respawn fix

- **Respawn:** blacking out now returns the owned Puki Bike to its park spot beside Home in Palmwind Town (`HOME_BIKE_PARK`), even if it was parked in another map or the player was riding it.
- **Fallback sync:** invalid/missing `bikePark` data falls back to the home spot and updates saved state.
- **Docs/PWA:** service worker cache `pukimon3d-v30`; version 2.3.1.


## v2.3.0 — Gamepad support & clean screen

- **Gamepad module (`src/ui/gamepad.ts`):** `GamepadTracker` polls the first connected standard gamepad for movement, camera, button edges and repeated UI navigation edges; spatial focus helpers navigate menus, starter selection, battle menus, dialogs and fishing timing overlays.
- **Gameplay controls:** left stick/D-pad moves, right stick orbits/pitches camera, A interacts/activates/advances, B opens bag or goes back, X fishes or advances battle messages, Y toggles hint, LB opens journal, Back/Select opens map, Start opens/closes menu.
- **UI navigation:** focused controls show a gold `.gp-focus` outline; selects and sliders adjust with left/right; back buttons close subviews; starter cards are keyboard/gamepad focusable.
- **Clean screen:** connecting a gamepad toggles `html.gamepad-active`, hiding mobile touch controls automatically; connection toast added in EN/ID/JV.
- **Docs/PWA:** service worker cache `pukimon3d-v29`; version 2.3.0.


## v2.2.0 — Mobile fullscreen, HUD & virtual gamepad

- **Auto fullscreen:** `src/ui/fullscreen.ts` (`enterFullscreen`, `exitFullscreen`, `toggleFullscreen`, `isFullscreen`) with Fullscreen API + webkit fallback; called when clicking New Game/Continue, confirming a slot, or picking a starter. HUD adds a fullscreen toggle button that syncs its icon on `fullscreenchange`; `viewport-fit=cover` added to the viewport meta.
- **Virtual gamepad redesign:** left analog stick enlarged (132px); right side becomes a fixed 190px cluster with a 78px primary Interact button, Fish/Bag medium buttons and Pet small button, each with key letter + translated label; duplicate Menu and Hint touch buttons removed (Menu stays top-right, Hint is desktop-only). Touch controls hide while dialogs are open.
- **Mobile HUD:** compact horizontal wrapping party chips (portrait + name/level + HP bar, secondary row hidden), box chip/save chip/key hints hidden on coarse pointers, safe-area padding on HUD, joystick, buttons, prompts and dialogs; interact prompt moved above touch controls.
- **Mobile menus & battle:** panels scroll within `100dvh`, smaller padding/typography, wrapping menu rows, 42–44px minimum touch targets, starter cards stack compactly; battle info cards move to top corners with weather badge below them, battle message + 2×2 action grid stack in a bottom column with safe-area padding.
- **Camera:** pinch-to-zoom on the canvas (two pointers) in addition to drag orbit/wheel zoom.
- **i18n:** `Fullscreen`, `Exit Fullscreen`, `Move` added in English, Indonesian and Javanese.
- **Docs/PWA:** service worker cache `pukimon3d-v28`; version 2.2.0.

## v2.1.0 — Economy balance & multi-floor dungeons

- **Economy module (`src/game/economy.ts`):** shared `SHOP_ITEMS`/`shopPrice`, `RELEARN_COST`, `WILD_COIN_PER_LEVEL`, `PICKUP_BONUS`, `DAILY_MINIGAME_COINS`, `TRAINER_XP_MULT`, `REMATCH_COIN_CAP`.
- **Shop:** adds Berry (80), Power Band (600) and Guard Shell (600) to Puki Orb (100), Great Orb (300), Potion (150) and Puki Bike (1500); new `band`/`shell` icons; purchase logic increments held-item counts.
- **Balance:** wild win coins level × 12 (+25 Pickup), trainer battles give 1.5× XP, rematch coin multiplier capped at 3× with fixed half orb/potion rewards, Battle Tower rewards 350 + 90×streak (+400 boss) with 2 orbs (+3 boss), daily minigame 200 coins, Move Tutor 250 coins, side quest coins 200–800, increased trainer/warden/cavekeeper rewards and hidden coin pickups.
- **Dungeons:** new lower floors `mossycave_b2`, `embermine_b2`, `frosthollow`, `frosthollow_b2` with exit/descend warps, hidden items, higher-level encounters and Deep Wardens Mire (Lv.15–17), Cinder (Lv.17–19) and Rime (Lv.19–21); Frostpeak gets a carved path and warp to Frost Hollow; fast-travel spots, journal entries, `deep3` side quest ("Heart of the Hollow") and `deep_wardens` medal ("Hollow Heart").
- **i18n:** ID/JV translations for all new map names, NPC names, dialogs, signs, quests, achievements and updated economy strings.
- **Docs/PWA:** service worker cache `pukimon3d-v27`; version 2.1.0.

## v2.0.1 — Bike respawn & price

- **Bike visibility fix:** `syncParkedBike()` now runs in world/menu/dialog modes and allows the parked bike to render while a menu is open, and `closeMenu()` / region transitions resync it. Previously opening any menu (Bag, Map, Shop, etc.) hid the parked bike and it stayed invisible after closing.
- **Respawn beside Home:** `bikePark()` validates the saved park (`MAPS` exists, rideable map, standable tile); invalid/missing data falls back to the Home spot in Palmwind Town (tile 19,5). Buying the bike explicitly stores that Home park, and loading a save with `has_bike` but no park initializes it.
- **Price:** Puki Bike raised from 300 to **1500 coins** (shop display + purchase logic).
- **Docs/PWA:** service worker cache `pukimon3d-v26`; version 2.0.1.

## v2.0.0 — Battle FX & cutscene overhaul

- **Per-move FX (`src/engine/move-fx.ts`):** `MOVE_FX` table maps signature moves to FX primitives — `projectile`, `salvo`, `beam`, `slash`, `shockwave`, `burst`, `trail`, `ground`, `aura`, `drain`, `multi`. Covers Flare Fang, Riptide, Tidal Wave, Magma Charge, Mane Cyclone, Volt Crash, Comet Tail, Thunder Roll, Boulder, Coral Cannon, Aurora Beam, Icicles, Root Drain, Drain Bloom, Pine Crush, Aqua Jet, Quick Pounce, Double Tap and more; other moves fall back to the type-based `moveFx`.
- **Choreography:** `lungePremium` (longer windup for power >= 60/80), `hitStop` freeze frames, `slowMo` time-scale, `knockback` and `recoilAnim` target/attacker animations, `fovPunch` impact punch, `drainOrb` HP orbs flying back to the attacker, `recoilFx`, `multiHitFx`.
- **Cutscenes:** critical hit (hit-stop + slow-mo + attacker zoom + speed lines + cut-in portrait + gold flash + `CRITICAL!` banner + crit SFX), super effective / not very effective, sturdy survive, multi-hit KO, drain heal, recoil, status inflict, weather boost, ability boost (Blaze/Torrent/Overgrow/Static/Intimidate), low-HP clutch, priority `FIRST!`. All auto-skip animation in fast mode and reduceMotion; banners still show in reduceMotion.
- **Premium presentation:** enhanced damage numbers (big/crit/type color/combo), delayed yellow HP chip bar, combo counter, low-HP red vignette pulse, move-name banner at action start, dynamic zoom + FOV punch, banner color variants (gold/red/blue/white).
- **SFX:** new `crit`, `whoosh`, `rumble`, `thunder`, `slash`, `splash`, `drain`, `heartbeat`; move FX table carries optional `sfx`.
- **i18n:** new banner strings in English, Indonesian and Javanese.
- **Docs/PWA:** service worker cache `pukimon3d-v25`; version 2.0.0.

## v1.9.0 — Lead sync: Box drag-drop swap, preset leads & battle lead icon

- **Box drag-drop:** Box rows and party rows are draggable. Drag a party row to reorder (top = lead), drag a Box Pukimon onto the party list/row to add it, and drag a party Pukimon onto the Box list to store it (party keeps at least 1). Party rows also get a `★` set-lead button; touch users keep the To Party / To Box buttons.
- **Lead per preset:** each of the 3 party presets shows its saved lead (`Lead: {name}`); saving captures the current party order including lead, loading restores that order/lead and shows `Preset {n} loaded — lead: {mon}`. Box changes now refresh the overworld follower immediately (`updateFollower(true)`), so follower/battle/HUD stay in sync with the lead.
- **Battle party icon:** the in-battle `PUKI` switch menu marks the party lead with `★ Lead`.
- **Docs/PWA:** service worker cache `pukimon3d-v24`; version 1.9.0.

## v1.8.0 — Lead Pukimon from Bag (drag-drop reorder)

- **Bag → Party lead:** the top party Pukimon is now the lead. Drag any party row onto another row to reorder, or drop it on the top `Drag here to set as Lead` zone to make it lead. Non-lead rows also get a `Set Lead` button for touch/keyboard.
- **Battle & follower:** lead order directly controls the first Pukimon sent out in battle (`firstAliveIndex` picks party[0] when alive) and the overworld follower species.
- **UI:** lead badge on the first Bag row and HUD party chip, drag grip, drag-over/lead highlight styles; toast `Lead Pukimon: {mon}` on lead change; reorder persists immediately.
- **Docs/PWA:** service worker cache `pukimon3d-v23`; version 1.8.0.

## v1.7.1 — Ride across routes and regions

- **Warp while riding:** outdoor warps (routes, towns, region gates) now keep you on the Puki Bike instead of auto-dismounting; the bike travels with you into the new map. Indoor/cave destinations (Home, Puki Center, caves) still auto-dismount and park the bike at the entrance tile.
- **Region transitions & fast travel:** cross-region travel keeps the bike mounted through the loading/title-card cinematic; fast travel to an outdoor map keeps you riding, while indoor/cave fast-travel destinations park the bike first.
- **Save while riding:** autosave stores the bike parked beside the player's current position, so loading a save mid-ride puts the bike next to you.
- **Docs/PWA:** service worker cache `pukimon3d-v22`; version 1.7.1.

## v1.7.0 — Real Puki Bike: parked model, mounting & riding animation

- **Parked bike:** `buildBike()` in `src/engine/models.ts` builds a procedural bike (frame, spoked wheels, handlebar, bell, saddle, rack, basket, crank/pedals, kickstand). Once bought from Shopkeeper Mira it appears parked beside your Home in Palmwind Town (tile 19,5) and can be left parked anywhere you dismount (`state.bikePark` persisted/validated).
- **Mount/dismount:** walk up to the parked bike and press `E` (`[E] Ride Puki Bike`); press `E` again in the world (`[E] Park bike`) to dismount. Auto-dismounts and parks safely before warps, region transitions, fast travel and battles.
- **Riding animation:** seated rider pose with pedaling legs and handlebar grip arms, forward lean, mount hop, spinning spoked wheels, rotating crank/pedals, bigger/faster dust trail, wider FOV, lower wild encounter rate (9%). Ride speed 6.6, Shift sprint 8.8.
- **Docs/PWA:** service worker cache `pukimon3d-v21`; version 1.7.0.

## v1.6.0 — Fast travel, Box presets, backups & battle juice

- **Fast travel + interactive map:** visiting a map sets `visited_map_<id>`; World Map lists discovered destinations with `Travel` buttons (cross-region travel uses the region transition cinematic), marks uncollected hidden sparkles on the canvas, and highlights the current map.
- **Box QoL:** search/filter box by name/type/level, 3 saved party presets (`presets` in save state) with Save/Load, and Box changes now persist immediately.
- **Backup rotation:** every save rotates the previous save into `..._bak1` and the one before into `..._bak2`; `Restore Backup` is available from Title → Load Game and Pause Menu → Data; save chip shows `Saved HH:MM`.
- **Puki Bike:** buy for 300 coins from Shopkeeper Mira; holding Shift rides at 8.2 speed (vs 6.2 run) with wider FOV and lower wild encounter chance.
- **Snow weather & battle juice:** Frostpeak battles now have snow particles and boost Water/Frost moves ×1.25; type/crit-colored hit flashes and persistent status particle auras (burn/poison/para/sleep) around combatants.
- **Social preview:** Open Graph + Twitter card metadata and 1200×630 `public/og-image.jpg` for `https://pukimon.indo.dev/`.
- **Docs/PWA:** service worker cache `pukimon3d-v20`; version 1.6.0.

## v1.5.0 — .puki save export/import & Box clarity

- **`.puki` format:** `exportPuki` wraps save state as `{ format: 'pukimon3d-save', version: 1, savedAt, state }`; `importPuki` accepts `.puki` files and legacy raw state JSON, normalizes state, and rejects invalid files. Filename `pukimon3d-slotN-YYYYMMDD-HHMM.puki`.
- **Export/Import UI:** Title screen → Load Game has per-slot `Export .puki` and header `Import .puki`; Pause Menu → Data has `Export .puki` / `Import .puki`. Import writes to an empty slot, or asks confirmation before overwriting the active slot.
- **Storage clarity:** HUD shows `Party x/6 · Box n`; catches with full party and hatched eggs now toast `Party full! {mon} sent to Box (n).` / `Sent to Box (n).`. Party max 6, Box unlimited.
- **Docs/PWA:** service worker cache `pukimon3d-v18`; version 1.5.0.

## v1.4.1 — Brilliant NPC life pack

- **Night schedule:** outdoor wandering NPCs walk via BFS pathfinding to the nearest door/warp at night and idle there; at dawn they walk back to their home base. Trainers/wardens/scouts stay on patrol.
- **Patrols:** trainers, wardens, scouts, botanist, miner, fisher, guide, explorer get 3 generated walkable patrol waypoints around their home; other wanderers still pick random walkable targets.
- **NPC-to-NPC chats:** nearby idle NPCs occasionally face each other and chat for a few seconds with gesture animation and alternating emote bubbles (`...`, `♪`, `!`).
- **Emote bubbles:** activities and chats emit floating symbols above NPCs via `World.onNpcEmote` → `Game.showEmoteAt`.
- **Reactions:** NPCs react to a shiny lead (`★`), a follower (`♥`), or a new outfit (`!` + dance), with cooldown.
- **Name tags & markers:** nearby NPCs (<4.8 tiles) show a projected name tag; quest clerk shows `!` when rewards are ready (else `?`), gift/egg-ready/undefeated trainers show `!`. New `.npc-tags` overlay + CSS.
- **Docs/PWA:** service worker cache `pukimon3d-v17`; version 1.4.1.

## v1.4.0 — Living NPCs & facing fix

- **Facing fix:** NPCs no longer default to facing north/walls. Initial yaw is computed toward the map center or nearest walkable neighbor; when the player comes within ~2.3 tiles or starts a conversation, the NPC smoothly turns to face the player (`faceNpc` snaps on interact).
- **Wandering:** Non-stationary NPCs (townsfolk, scouts, trainers, cave keepers, wardens) pick walkable targets within a home radius (2.4 generic, 1.7 trainers, 1.2 wardens/caves), walk with animated legs/arms, avoid blocked tiles/warps/other NPCs/player, and pause while a menu or dialog is open. Stationary service NPCs (heal/shop/quest/tower/minigame/breed/relearner/gift/legend and indoor maps) stay at their posts.
- **Activities:** Idle NPCs periodically perform short activities — wave, stretch, look around, think, read, sweep, water, dance — with limb animation; walking/idle/activity states are handled in `World.update(dt, active, playerX, playerZ)`.
- **Collision/interaction:** `findTarget`, `blockedByNpc`, trainer sight checks, and interactions use live NPC positions via `World.npcPos(id)`.
- **Docs/PWA:** service worker cache `pukimon3d-v16`; version 1.4.0.

## v1.3.3 — Bag & pet shortcuts, localization gaps

- **Bag shortcut:** `B` now opens a dedicated Bag panel listing all carried items (orbs, potion, berry, Evolution Stone, Power Band, Guard Shell) and party quick actions: use Potion (+30 HP), use Evolution Stone, cycle held item. Close with `B`, `M`, `Esc`, or the Close button.
- **Pet shortcut:** `P` now shows/hides the follower (was `B`). Old saves with pet = `B` migrate automatically (`bag` = `B`, `pet` = `P`). Key remap, HUD hints, title/pause settings, touch buttons (`B` bag + new `P` pet), and gamepad (B bag, LB pet) updated.
- **i18n fixes:** Move Tutor party picker (`selected`), `{name} has no moves to relearn.`, relearn/evolve/release/tower/daily/shop toasts, hints hidden prompt, release/tower confirm dialogs, prompt titles, and all remaining template toasts now translate in Indonesia and Jawa.
- **Docs/PWA:** restored README/PRD content; service worker cache `pukimon3d-v15`; version 1.3.3.

## v1.3.2 — Full dialog & battle localization

- All NPC dialog, signs, shop/quest/achievement text, journal entries, battle UI labels/messages, weather labels, prompts, toasts, and dynamic dialog templates now translate in Indonesia and Jawa. Species/move names stay English.
- Service worker cache `pukimon3d-v14`; version 1.3.2.

## v1.3.1 — Language label cleanup

- Language selector now shows **Jawa** instead of "Jawa Suroboyoan (kasar)".
- Service worker cache `pukimon3d-v13`; version 1.3.1.

## v1.3.0 — Main menu revamp & localization

- **Main menu:** title screen rebuilt as a typical game menu with **Continue** (resumes last used slot), **New Game** (slot picker + overwrite confirmation), **Load Game** (load/delete slots), **Settings**, **Credits**, and **Install App** (PWA install prompt, with browser-menu fallback toast). Last slot remembered in `pukimon3d_last_slot`.
- **Settings on title screen:** Language, Audio (music/SFX toggles + volumes), Graphics (quality, fast text, Pukimon in bag), Accessibility (reduce motion, large text, high contrast), Controls (key remap), and Data (export/import settings). Pause menu shares the same language selector.
- **Localization:** new `src/i18n.ts` with **English** (default), **Indonesia**, and **Jawa Suroboyoan (kasar/slengekan)** dictionaries (~260 keys). `t(key, vars)` interpolation, `tr(text)` exact-match translation; `localStorage['pukimon3d_lang']`; switches live without reload. Species/move names stay English. Jawa uses coarse, sarcastic Surabaya slang ("cak/cok", "gas", "ojok", "ngawur"). Wired into title/menu/settings/starter/HUD prompts/toasts/dialog/shop/journal/medals/box/map/minigames/battle messages/quests.
- **Settings export/import** now includes `lang`.
- **Docs/PWA:** service worker cache `pukimon3d-v12`; README/PRD/changelog/workflow updated; package version 1.3.0.
- **Verified:** `npm run build` passes; validate, runtime2–7, i18n test, models pass; live URL serves new asset hash and `sw.js` v12.

## v1.2.1 — Talk crash hotfix

- **Fix:** `Game.persist()` accidentally called itself (from a bulk saveGame replacement), causing `RangeError: Maximum call stack size exceeded` whenever talking to any NPC. It now calls `saveGame` + `flashSaved`.
- **Fix:** Nursery egg now actually inherits a parent move even when the child starts with 4 moves (replaces the last slot); Move Tutor cancel now restores `world` mode; battle tower cash-out confirm pauses world updates.
- **PWA:** service worker cache `pukimon3d-v11`.
- **Verified:** `npm run build` passes; runtime7 passes; live URL serves new asset hash and `sw.js` v11.

## v1.2.0 — Collection, endgame & living world

- **Visual fixes:** night critters toned down (fireflies 26 instead of 90, butterflies 4, birds 2; butterflies/birds hide at night). Map borders now render biome filler tiles around every map: forests (Palmwind/Mosswood), rock/lava crags (Ember), sea/sand (Tidal), snowy pines (Frostpeak), cave/indoor rock walls — no more gray void edges.
- **Collection & comfort:** Pukimon Nursery with Breeder Nia in Home (pick two party partners, walk 220 steps, hatch an egg inheriting a move with boosted shiny chance); Move Tutor Odo in Puki Center (150 coins to relearn learnset moves); nickname & release for party/box Pukimon (`pukiName`); Oran Berry as held item auto-heals 20 HP below 1/3 HP; gamepad support (stick + A/B/X/Y/Start); auto-save HUD indicator; Export/Import Settings (`exportSettings`/`importSettings`).
- **Endgame+:** Battle Tower is now endless with a Boss every 5 rounds, cash-out prompt after each win, scaled rewards, and a local top-5 leaderboard (`pukimon3d_tower_lb`). Legendary chain: Verdantle (Moss Shrine) → Cindrake (Ember Shrine) → Abyssaur (Tidal Shrine), each requiring the region warden/cave flags and previous guardian, caught in a wild-style battle. Smarter trainers: switch out on type disadvantage, use potions at low HP, and hold items on rematch/tower teams.
- **Frostpeak:** new 64×64 region east of Tidal Shore (snow palette, frozen ponds, pines, Warden Bora, explorer, hidden items) with 5 new species (Frostkit, Snowhare, Icibird, Glacierox, Pinewisp) and 5 new moves (Snow Puff, Icicle Volley, Frost Fang, Aurora Beam, Pine Crush); 26 species / 47 moves total. Night pool for Frostpeak; world map colors; audio theme.
- **Docs/PWA:** service worker cache `pukimon3d-v10`; README/PRD/changelog/workflow updated; package version 1.2.0.
- **Verified:** `npm run build` passes; validate (11 maps ALL OK), runtime2–7, models (26 species / 563 meshes) pass; live URL serves new asset hashes and `sw.js` v10.

## v1.0.0 — Species identity & endgame

- **Species differentiation:** every species now has 4 unique moves (no shared generic pools), a distinct per-species `learnset`, and 4 new signature moves with drain, recoil, high-crit, and stat-changing effects (`flarefang`, `riptide`, `drainbloom`, `staticburst`, `ironhide`, `shadowpounce`, `bubbleburst`, `rootdrain`, `magmacharge`, `tidalwave`, `voltcrash`, `sandtomb`, `manecyclone`). Total moves 42.
- **New abilities (11 total):** added Intimidate (−1 foe Atk on entry/switch-in), Regenerator (heal 25% HP on switch-out), Pickup (bonus coins after wins), Swift Swim (2× Speed in rain). Abilities reassigned so every species feels distinct.
- **Battle mechanics:** high-crit moves use 1/8 crit chance; drain heals attacker, recoil hurts attacker; stat-change moves (e.g. Bubble Burst lowers Speed, Sand Tomb lowers Speed, Iron Hide raises Def +2) animate with stage messages; Swift Swim doubles Speed during rain via `effectiveSpeed(p, weather)`.
- **Battle Tower:** Tower Ace Vex NPC in Palmwind Town runs a 3-round gauntlet (no healing between rounds). Teams scale with streak and best streak; rewards coins + Puki Orbs + Evolution Stone. `towerBest` saved on `GameState`; `runTower()` in `main.ts`, `src/game/tower.ts`.
- **New quests & medal:** 4 new quests (Guardian of Mosswood/Ember/Tidal + Tower Conqueror) and a Tower Conqueror medal. Journal shows tower best streak.
- **QoL:** `H` key (remappable "Hide hints") toggles the on-screen hint bar; touch controls gain B and H buttons; tower NPC dialog and banner ("BATTLE TOWER").
- **Docs/PWA:** service worker cache `pukimon3d-v9`; README/PRD/changelog/workflow updated; package version 1.0.0.
- **Verified:** `npm run build` passes; validate/runtime2/3/4/5/6/models tests pass (42 moves, 11 abilities, 18 species/394 meshes); live URL serves new asset hash and `sw.js` v9.

## v0.9.2 — Bag shortcut & follower animation

- **Bag shortcut:** `B` (remappable as "Pet bag" in key settings, default `KeyB`) toggles follower hidden state from the world; hint bar updated.
- **Bag animation:** hiding makes the follower spin, arc and shrink into the player's bag; showing pops it out from the bag with a bounce/overshoot and scale-in; click + boing SFX and toast feedback; reduce-motion still works (short animation, no camera shake).
- **Docs/PWA:** service worker cache `pukimon3d-v8`; README/PRD/changelog/workflow updated; package version 0.9.2.
- **Verified:** `npm run build` passes; runtime/validate/model tests pass; live URL serves new asset hash and `sw.js` v8.

## v0.9.1 — Hide follower

- **Pukimon in bag:** pause menu checkbox hides/shows the follower as if tucked into the bag, persisted in `pukimon3d_pet_hidden`; toast feedback and click SFX.
- **Docs/PWA:** service worker cache `pukimon3d-v7`; README/PRD/changelog/workflow updated; package version 0.9.1.
- **Verified:** `npm run build` passes; runtime tests pass (including pet-hidden persistence); live URL serves new asset hash and `sw.js` v7.

## v0.9.0 — Battle depth & companion

- **Battle depth:** PP per move with 0-PP lockout and restore on heal/evolve; STAB ×1.5; move priority (`aquajet`, `quickpounce`); multi-hit (`doubletap` 2–3 hits); status conditions burn/poison/para/sleep with end-of-turn chip damage (max HP/16), burn attack halving, paralysis speed halving and 25% action fail, sleep turn counter; stat stages Atk/Def/Spd ±6 with battle UI arrows; 8 new moves (`growl`, `harden`, `agility`, `willowisp`, `thunderwave`, `toxicspores`, `quickpounce`, `doubletap`).
- **Abilities:** Blaze, Torrent, Overgrow, Static, Sturdy, Thick Fat, Keen Eye assigned to all 18 species, displayed in battle HUD and party menu.
- **AI & moves:** `chooseEnemyMove` scores damage by power × effectiveness × STAB, values priority/status/stat moves, and skips 0-PP moves; level-up learnsets (`movesAtLevel`) with auto-learn or replace prompt (`chooseReplaceMove`); move menu shows PP and type hints; capture chance boosted by status (sleep ×1.5, others ×1.2).
- **Companion & collection:** lead party Pukimon follows the player; friendship (start 70, +1 per 120 moved steps for lead, +2 per win, +2 per level-up, cap 255) shown in HUD/party; shiny wild Pukimon 1/120 with shifted colors, ★ marker and dex flag; night encounter pools per region; Puki Box sorting by level/name/type; fast-text toggle persisted in `pukimon3d_fast`.
- **Docs/PWA:** service worker cache `pukimon3d-v6`; README/PRD/changelog/workflow updated; package version 0.9.0.
- **Verified:** `npm run build` passes; runtime test covers PP/friendship init, legacy save normalize, learn/replace moves, STAB/stages/burn/abilities, Sturdy, status ticks, para speed, AI move scoring, type hints, status capture bonus, night/shiny wild spawns, heal reset, fast-text persistence, shiny creature colors; prior map BFS, v0.7/v0.8 runtime and model tests still pass.

## v0.8.0 — Visual & animation overhaul

- **Post-processing & quality:** EffectComposer pipeline with UnrealBloom, custom color-grade/vignette shader and OutputPass; Low/Medium/High graphics quality selector in pause menu persisted in `pukimon3d_gfx` (controls bloom, shadows, pixel ratio).
- **Title diorama:** new `TitleScene` floating island with animated starter, waving trainer, clouds and sparkles behind translucent title/starter overlays.
- **Living world:** waving roof flags, chimney smoke, butterflies, circling birds, night fireflies, pulsing lava, flickering cave torches with lights, rotating lighthouse beam, wild Pukimon wandering tall grass.
- **Character & battle animation:** creature tail/ear/breath/blink rigs; trainer run swing, idle sway, lean and throw pose; biome battle arenas (palmwind/mosswood/ember/tidal/cave) with torches and sea/lava rings; 3D battle weather particles; projectile arcs, electric bolts, impact rings, crit zoom, hit-stop; capture orb throw.
- **UI & transitions:** expressive SVG portraits (hurt/happy/faint), battle HUD slide-ins and hurt shake, typewriter battle/dialog text, iris transition + animated title card, confetti on catch/medal/quest/minigame, HP low pulse, sprint FOV kick; reduce-motion respected.
- **Docs/PWA:** service worker cache `pukimon3d-v5`; README/PRD/changelog/workflow updated; package version 0.8.0.
- **Verified:** build passes; runtime tests pass for all 10 World builds with decor, TitleScene, BattleScene arena/weather/FX/animations, portrait expressions, quality persistence; prior map BFS and v0.7 runtime tests still pass.

## v0.7.0 — Gameplay depth & accessibility

- **Trainer sightline:** trainers with teams spot the player within 4.2 tiles and auto-challenge (4s cooldown); post-battle dialog reflects rematches.
- **Rematch scaling:** `rematches[npcId]` increments per win; enemy levels +2 per rematch (cap 40), scaled coin/orb rewards, REMATCH / WARDEN REMATCH banners.
- **Dungeons:** new `mossycave` and `embermine` 24×20 sub-maps (`src/data/dungeons.ts`) with carved warps from Mosswood and Ember Ridge, dark cave rendering/fog, keeper bosses (Burl, Druk), guide NPCs, signs, and hidden items (band, shell, evostone, greatorb).
- **Side quests:** 5 quests (`src/game/quests.ts`) claimed from Quest Clerk Rani in Palmwind Town; rewards orbs, potions, coins, Power Band, Guard Shell, Evolution Stone; shown in Journal.
- **New content:** 4 species (Cindercub → Flamemane, Zapbun, Duneworm, Tidebub), 6 moves (Ember Bite, Aqua Jet, Thorn Whip, Zap Zap, Rock Roll, Comet Tail), held items Power Band (+15% atk) and Guard Shell (+15% def), Evolution Stone instant-evolve via `evolveNow`.
- **Accessibility:** reduce motion (suppresses camera shake), large text, high contrast toggles persisted in `pukimon3d_a11y`; remappable action keys (`pukimon3d_keys`) with validated options and live-updating HUD hints/menu label.
- **PWA/docs:** service worker cache bumped to v4; README/PRD/changelog/workflow updated; package version 0.7.0.
- **Verified:** `npm run build` passes; BFS validation passes for all 10 maps; runtime tests pass (quests, evolveNow, held item damage, a11y/key settings persistence, old-save normalize, cave World builds).

## v0.6.0 — Visual & character polish

- **Characters:** rebuilt Pukimon meshes with rounded forms, type-specific ears, tails, crests, snouts, paws, and expressive eyes with blink animation in battle; rounded trainers with varied skin/hair/pants, hats, backpacks, and per-NPC scaling (kid/elder); player outfit switching (5 colors) in pause menu.
- **Portraits & icons:** procedural SVG species portraits used in starter picker, HUD party chips, pause menu, box, and battle info; inline SVG icons for orbs, potions, berries, coins, map, journal, box, medals, hat.
- **World visuals:** gradient sky dome with day/night colors, stars at night, drifting clouds; rim light; ACES tone mapping; swaying grass shader; foamy animated water edges; region landmarks (Mosswood giant tree, Ember volcano, Tidal lighthouse); footstep dust particles.
- **Battle & effects:** per-type move particle FX (fire/water/grass/spark/rock), evolution sparkle bursts + flash, battle intro banners (WILD PUKIMON / TRAINER BATTLE / WARDEN BATTLE), XP bar in battle HUD.
- **UI polish:** self-hosted Fredoka font (OFL) with fallback; glassmorphism panels, rounded buttons, hover/entrance animations, gradient animated HP/XP bars, styled scrollbars; touch controls (virtual joystick + E/F/M buttons) for coarse pointers.
- **Docs/PWA:** README, PRD, changelog updated; service worker cache bumped to v3 with font precache; package version 0.6.0.
- **Verified:** build passes, map BFS validation passes, runtime tests pass (slots/import/achievements/weather/audio/World), model builder test passes for all 13 species + trainer.

## v0.5.0 — All-in ideas pack

- **Audio settings:** separate music/SFX mute toggles and volume sliders in pause menu, persisted in localStorage; `GameAudio` now routes music and SFX through independent gain buses.
- **Battle depth & silly juice:** critical hits (1/16, ×1.5) with CRIT damage numbers/messages; weather boosts (Rain ×1.25 Water in Tidal, Storm ×1.25 Spark in Mosswood, Sun ×1.25 Fire in Ember) with battle badge + intro message; 6% enemy silly-dance distraction; random silly SFX on misses.
- **Overworld emotes:** floating emote bubble above player with idle random emotes and event reactions.
- **Daily minigame:** Game Host Pip NPC in Palmwind Town; one attempt per real day, alternates Pukimon Dance timing bar and Berry Guess; win = 150 coins + 2 Berries; tracked in Journal and Medals.
- **Berry garden:** 3 plots in Your Home with plant → water → 15s growth → harvest (2 Berries); Berry item heals 20 HP in battle; World renders plot stages and updates live.
- **Medals & cosmetic hat:** 8 achievements (`src/game/achievements.ts`), unlock toasts, Medals panel in pause menu; 3 medals unlock toggleable Propeller Hat with spinning blades on the player model.
- **Save slots & export/import:** 3 save slots with slot picker on title screen and pause menu, legacy slot-1 migration, JSON export (clipboard/prompt) and import.
- **PWA offline:** web manifest, SVG icon, service worker with core precache and stale-while-revalidate runtime cache; registered on HTTPS.
- **Camera cinematics:** evolution orbit camera and Warden battle intro sweep in `BattleScene`.
- Updated README, PRD, workflow, journal quests, and package version 0.5.0.
- Verified: `npm run build` passes; BFS map validation passes (including garden plots and new NPC); runtime tests pass for slots/import/achievements/weather/crit/audio settings/World garden + region builds.

## v0.4.0 — Audio, juice, weather, fishing & hidden items

- Added procedural WebAudio audio (`src/audio.ts`): 7 chiptune themes (title, palmwind, mosswood, ember, tidal, center, battle) with square melody + triangle bass scheduler, and SFX for click, confirm, error, hit (type effectiveness), orb throw, catch success/fail, heal, level-up, evolution, encounter, transition, buy, cast, fishing success/fail. Toggle with `N`; persisted in `localStorage["pukimon3d_sound"]`.
- Added battle juice: floating damage numbers, hit flash, type-colored particle bursts, camera shake, and SFX wired into damage, capture, potion, level-up, and evolution flows.
- Added original silly/cartoon SFX: boing (switch-in), bonk (super-effective hit / failed escape), slide whistle (escape), pop (hidden item), giggle (catch / trainer win), sad trombone (blackout).
- Added region-themed weather particles (`src/engine/weather.ts`): petals (Palmwind), leaves (Mosswood), embers (Ember Ridge), sparkles (Tidal Shore), none indoors; particles wrap around the player.
- Added fishing minigame (`F` near water): moving marker vs random green zone; success casts a water-Pukimon encounter, failure ends the attempt; lava in Ember Ridge cannot be fished.
- Added hidden sparkle items (`E`) on every map: town, route, pond, Mosswood, Ember Ridge, Tidal Shore (orbs, potions, Great Orb, coins); collected state stored in flags and removed from the world mesh.
- Added world map overlay (`Tab`): canvas tile map of current map with region colors, warps, NPCs, player marker, and legend.
- Added 2 new hidden item spots and repositioned two to walkable ground (Mosswood orb to `(34,50)`, Tidal potion to `(54,36)`).
- Updated HUD hint, docs, PRD, workflow, and package version to 0.4.0.
- Verified: `npm run build` passes, map/BFS validation passes (hidden items reachable, warps valid), runtime test passes (save/load, World async build + hidden meshes for all 3 regions, battle logic).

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
