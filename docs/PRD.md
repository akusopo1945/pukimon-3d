# PUKIMON 3D — Product Requirements Document

Version 2.5.0 · Status: active prototype

## 1. Vision

Bring the feeling of the early-2000s 3D monster-collecting fan game *Pokémon 3D* (pokemon3d.net) to the browser with a new original brand, **PUKIMON 3D**. Players explore a blocky 3D overworld, meet original creatures ("Pukimon"), build a party, and battle in a fast, readable turn-based loop.

## 2. Goals

- Playable entirely in a modern desktop browser with no install.
- Preserve the nostalgic structure: 3D overworld, tall-grass encounters, turn-based battles, catching, healing centers, trainers.
- Ship 100% original names, creatures, maps, and art (procedurally generated 3D models).
- Keep the codebase small, typed, and easy to extend with data files.

## 3. Non-goals (current phase)

- Multiplayer, trading, link battles, online accounts, or cloud saves (saves are local `localStorage` only).
- Global/online leaderboards (Battle Tower keeps a local top-5 board only).
- Backend services of any kind; the game is a static PWA.
- Copying any original Pokémon 3D assets, maps, scripts, or Nintendo IP.

Mobile touch controls, fullscreen, gamepad support, procedural audio, post-processing and advanced battle animations were originally out of scope but are now implemented (see sections 5.31–5.32 and 5.12–5.28). See [AUDIT.md](AUDIT.md) for the current implemented vs. not-yet-realized matrix.

## 4. Target user

Nostalgic monster-collecting fans who want a quick browser session (5–20 minutes) and a familiar loop: explore → encounter → weaken → catch → train → evolve.

## 5. Core experience

1. **Title**: New Game / Continue / Load Game across 3 local save slots, settings, credits, PWA install; auto-fullscreen on start/continue.
2. **Starter choice** (Emberkit / Tidepup / Leafling, Lv.5).
3. **Overworld**: third-person camera, WASD/arrow or left stick movement relative to camera, Shift to run, drag or right stick to orbit, wheel/pinch to zoom, `E`/A to interact, `M`/Esc/Start pause menu; full mobile touch controls and standard gamepad support.
4. **World**: 5 regions / 15 maps (Palmwind hub maps, 4 generated 64×64 regions, 6 cave dungeon floors) with collision, warps, NPCs, signs, tall grass, water, lava, hidden sparkles, garden plots, fast travel (`Tab`), Puki Bike, day/night cycle and night encounter pool.
5. **Encounters**: tall grass roll (14% per 0.55 units walked, 9% while riding, 1.8s cooldown), plus fishing timing minigame near water and trainer sightlines.
6. **Battle**: turn-based 1v1 with FIGHT / BAG / PUKI / RUN (RUN hidden vs trainers, Orbs disabled vs trainers).
   - Damage: `floor(((2*L/5+2) * power * atk / def) / 50) + 2`, STAB ×1.5, type effectiveness, random 0.85–1.0, weather ×1.25, abilities/held items/stat stages, and Bond bonus (+10% damage / −10% damage taken at 200+ friendship); accuracy roll first.
   - Moves have PP, priority, multi-hit, drain, recoil, high crit, status conditions (`burn|poison|para|sleep`) and stat changes; order by speed.
   - Capture chance: `clamp(hpFactor * catchRate/255 * 2.4 + 0.08, 0.05, 0.95)` with status bonus (sleep ×1.5, burn/poison/para ×1.2); Great Orb ×1.6.
   - XP: `floor(level^2 * 1.2 + level * 6)` (trainers ×1.5); level-up curve `level^2 * 6`; evolution at Lv.7 for starters and Cindercub, or via Evolution Stone.
   - Fainting: next alive Pukimon is sent out; blackout heals party, returns to Puki Center and returns the Puki Bike beside Home.
7. **Items & shop**: Puki Orb (100), Great Orb (300), Potion (150, +30 HP), Berry (80, +20 HP or held auto-heal), Power Band (600, +15% atk), Guard Shell (600, +15% def), Evolution Stone, Puki Bike (1500).
8. **Progression & endgame**: 4 region Wardens, cave keepers/guards, 3 Deep Wardens, 3 legendary shrines (Verdantle → Cindrake → Abyssaur), endless Battle Tower with bosses every 5 rounds and local top-5 board, 11 side quests (incl. five-region tour and Frostpeak guardian), 10 achievements/medals + Propeller Hat, daily minigame, nursery/eggs, move tutor relearn (250 coins).
9. **Persistence**: auto-save after battles/healing/actions; manual saves in pause menu; 2 rotating backups per slot; `.puki`/JSON export/import and settings export/import; invalid/blocked positions recover to town spawn.
10. **Platform**: PWA offline cache with PNG 192/512 + maskable icons, EN/ID/JV localization, accessibility (reduce motion, large text, high contrast), remappable keyboard keys, graphics quality presets, procedural WebAudio music/SFX, `npm test` suite in CI.

## 6. Content spec

### Species (26)

| ID | Name | Type | Shape | Evolves at | Evolves to |
| --- | --- | --- | --- | --- | --- |
| emberkit | Emberkit | Fire | quad | 7 | blazefang |
| tidepup | Tidepup | Water | quad | 7 | tidalon |
| leafling | Leafling | Grass | biped | 7 | thornleaf |
| sparkit | Sparkit | Spark | blob | — | — |
| pebblo | Pebblo | Rock | blob | — | — |
| wispurr | Wispurr | Normal | quad | — | — |
| dewfin | Dewfin | Water | quad | — | — |
| blazefang | Blazefang | Fire | biped | — | — |
| tidalon | Tidalon | Water | biped | — | — |
| thornleaf | Thornleaf | Grass | biped | — | — |
| mossling | Mossling | Grass | blob | — | — |
| emberhorn | Emberhorn | Fire | quad | — | — |
| coralisk | Coralisk | Water | quad | — | — |
| cindercub | Cindercub | Fire | quad | 7 | flamemane |
| flamemane | Flamemane | Fire | biped | — | — |
| zapbun | Zapbun | Spark | blob | — | — |
| duneworm | Duneworm | Rock | quad | — | — |
| tidebub | Tidebub | Water | blob | — | — |
| frostkit | Frostkit | Water | quad | — | — |
| snowhare | Snowhare | Normal | blob | — | — |
| icibird | Icibird | Spark | blob | — | — |
| glacierox | Glacierox | Rock | quad | — | — |
| pinewisp | Pinewisp | Grass | blob | — | — |
| cindrake | Cindrake | Fire | biped | — | — |
| verdantle | Verdantle | Grass | quad | — | — |
| abyssaur | Abyssaur | Water | biped | — | — |

**Moves (47), abilities (11), types (6):** see README Content section and `src/data/species.ts`.

### Type chart (attacker → defender multiplier)

- Fire: Grass ×2; Water, Rock, Fire ×0.5
- Water: Fire, Rock ×2; Grass, Water ×0.5
- Grass: Water, Rock ×2; Fire, Grass ×0.5
- Spark (`electric` in code): Water ×2; Grass, Spark ×0.5
- Rock: Fire ×2; Rock, Water, Grass ×0.5
- Normal: Rock ×0.5

### Maps (15)

| ID | Name | Region | Kind | NPCs | Warps |
| --- | --- | --- | --- | --- | --- |
| town | Palmwind Town | palmwind | hub | 7 | 5 |
| route | Route 29 | palmwind | outdoor | 2 | 2 |
| pond | Stillwater Pond | palmwind | outdoor | 1 | 2 |
| home | Your Home | palmwind | interior | 2 | 1 |
| center | Puki Center | palmwind | interior | 3 | 1 |
| mosswood | Mosswood | mosswood | 64×64 | 3 | 3 |
| ember | Ember Ridge | ember | 64×64 | 3 | 3 |
| tidal | Tidal Shore | tidal | 64×64 | 3 | 3 |
| frostpeak | Frostpeak | frostpeak | 64×64 | 2 | 2 |
| mossycave | Mossy Cave | mosswood | cave | 2 | 2 |
| mossycave_b2 | Mossy Cave — Lower Floor | mosswood | cave | 2 | 1 |
| embermine | Ember Mine | ember | cave | 2 | 2 |
| embermine_b2 | Ember Mine — Lower Floor | ember | cave | 2 | 1 |
| frosthollow | Frost Hollow | frostpeak | cave | 2 | 2 |
| frosthollow_b2 | Frost Hollow — Lower Floor | frostpeak | cave | 1 | 1 |

### Key trainers & bosses

| NPC | Map | Role | Team | Reward |
| --- | --- | --- | --- | --- |
| Camper Bima | route | trainer | Wispurr Lv.4, Sparkit Lv.5 | 2 Orbs, 1 Potion, 120 coins |
| Angler Sari | pond | trainer | Dewfin Lv.6, Tidepup Lv.6 | 3 Orbs, 2 Potions, 180 coins |
| Warden Fern | mosswood | Warden | Mossling Lv.10, Leafling Lv.11, Thornleaf Lv.12 | 3 Orbs, 2 Potions, 550 coins |
| Warden Ignis | ember | Warden | Pebblo Lv.11, Emberhorn Lv.12, Blazefang Lv.13 | 4 Orbs, 2 Potions, 650 coins |
| Warden Coral | tidal | Warden | Dewfin Lv.12, Coralisk Lv.13, Tidalon Lv.13 | 4 Orbs, 3 Potions, 750 coins |
| Warden Bora | frostpeak | Warden | Snowhare Lv.14, Icibird Lv.15, Glacierox Lv.16 | 4 Orbs, 3 Potions, 900 coins |
| Cave Keeper Burl | mossycave | Keeper | Mossling Lv.12, Cindercub Lv.13, Thornleaf Lv.14 | 4 Orbs, 2 Potions, 600 coins |
| Mine Boss Druk | embermine | Keeper | Duneworm Lv.13, Cindercub Lv.14, Emberhorn Lv.15 | 5 Orbs, 3 Potions, 750 coins |
| Hollow Guard Soren | frosthollow | Guard | Snowhare Lv.15, Icibird Lv.16 | 3 Orbs, 2 Potions, 450 coins |
| Deep Warden Mire | mossycave_b2 | Deep Warden | Mossling Lv.15, Thornleaf Lv.16, Pinewisp Lv.17 | 5 Orbs, 3 Potions, 900 coins |
| Deep Warden Cinder | embermine_b2 | Deep Warden | Cindercub Lv.17, Emberhorn Lv.18, Flamemane Lv.19 | 5 Orbs, 3 Potions, 1100 coins |
| Deep Warden Rime | frosthollow_b2 | Deep Warden | Frostkit Lv.19, Icibird Lv.20, Glacierox Lv.21 | 6 Orbs, 4 Potions, 1300 coins |

Other service NPCs: Mom (heal), Breeder Nia (nursery), Nurse Lila (heal), Aide Jono (one-time gift), Move Tutor Odo (relearn), Shopkeeper Mira, Game Host Pip, Quest Clerk Rani, Tower Ace Vex, shrines (Moss/Ember/Tidal), plus region scouts/guides and wandering NPCs.

## 5.10 World expansion (v0.3.0)

- **Regions:** 4 regions (`palmwind`, `mosswood`, `ember`, `tidal`) with palettes, sky/fog, taglines. Region loop: town ↔ Mosswood ↔ Ember Ridge ↔ Tidal Shore ↔ pond ↔ route ↔ town.
- **Big maps:** generated 64×64 tile maps with carved paths, ponds/lava/ocean, tree/rock/grass scatter, reserved NPC/sign clearings, and seeded deterministic layout. Validated with BFS reachability.
- **Instanced renderer (updated in v2.14.0):** originally 32×32 chunk buckets; now the whole world is batched by `Instancer` (`src/engine/world-batch.ts`) into growable `InstancedMesh` buckets keyed by geometry × white material template × shadow flags with per-instance colour, a free-list and dirty uploads; `PartSet`/`adoptModel` keep animated NPCs/wild Pukimon instanced; `dispose()` on eviction, 3-entry LRU cache in `Game`.
- **Cinematics:** `Cinematics` overlay with fade-to-black, loading screen showing real progress from `World.buildAsync` (4 rows per frame → finalize → warm-up, minimum 1.2s), skippable region title card, fade-in. Same-region warps stay instant.
- **Day/night:** 4-minute cycle blending region sky/fog/sun/hemisphere lights; persisted in save; interiors stay fixed.
- **Economy & items:** coins from battles/trainers; shop (Orb 100, Great Orb 300, Potion 150); Great Orb ×1.6 catch multiplier.
- **Box & journal:** overflow catches go to Box; pause menu swaps party↔box; journal tracks starter, region visits, 3 wardens, 3 catches.
- **Wardens:** 3-Pukimon boss teams in Mosswood (Fern), Ember Ridge (Ignis), Tidal Shore (Coral) with coin/orb/potion rewards.

## 5.11 Audio, juice, weather, fishing & hidden items (v0.4.0)

- **Audio:** `GameAudio` WebAudio module with per-theme melody/bass patterns (title, palmwind, mosswood, ember, tidal, center, battle), master mute toggle (`N`), and SFX object covering UI, battle, capture, healing, level-up, evolution, transitions, and fishing. Unlocked on first user input.
- **Battle juice:** damage numbers (`.dmg-num`), screen flash, type-colored burst particles, camera shake, lunge/hurt/faint animations.
- **Weather:** `Weather` Points system with 220 particles; theme per region (petals/leaves/embers/sparkles/none indoors), wrapped around the player in a 20×14 area.
- **Fishing:** `F` near water opens a timing overlay (marker oscillates, random 17% zone); success triggers an encounter from the region's water-capable pool via `forcedEnemy`; Ember Ridge lava rejects fishing.
- **Hidden items:** per-map `hidden` definitions rendered as emissive rotating sparkle meshes; interact with `E` to collect, flagged as `item_<map>_<x>_<z>` and removed from world.
- **World map:** `Tab` opens canvas overlay showing tile colors by region, warp gates, NPCs, player marker, and legend.

## 5.12 Ideas pack (v0.5.0)

- **Audio settings:** independent music/SFX enable flags and 0–1 volume sliders, persisted; separate WebAudio gain buses.
- **Combat modifiers:** 1/16 critical hits (×1.5); region battle weather (rain Water, storm Spark, sun Fire ×1.25); 6% enemy distraction turn; silly miss SFX.
- **Emotes:** screen-projected bubble above player, idle random and event-driven.
- **Daily minigame:** one per calendar day per save (`daily_YYYY-MM-DD` flag); dance timing or berry guess; rewards coins/berries.
- **Garden:** home plots with `GameState.garden[key] = {stage, readyAt, watered}`; 15s grow; harvest yields 2 berries; berries heal 20 HP in battle.
- **Medals:** 8 achievements in `src/game/achievements.ts`; `ach_*` flags; 3 medals unlock Propeller Hat cosmetic.
- **Save slots:** `pukimon3d_save_slot_1..3`, title slot picker, pause slot save, JSON export/import, legacy key migration.
- **PWA:** `public/manifest.webmanifest`, `public/sw.js` (precache core, runtime stale-while-revalidate, navigation fallback), SVG icon.

## 5.13 Visual & character polish (v0.6.0)

- **Creature models:** rounded ellipsoid/cone primitives with type-driven ears, tails, crests, paws, snouts; eyes stored in `userData.eyes` for blink animation.
- **Trainer models:** `buildTrainer(shirtColor, opts)` supports skin/hair/pants/hat/hatColor/backpack/cap; `userData.shirtMats` enables live outfit recoloring (5 outfits).
- **Portraits/icons:** procedural SVG portraits (`src/ui/portraits.ts`) and inline SVG icon set (`src/ui/icons.ts`).
- **Sky & lighting:** `Sky` dome shader gradient, 220 stars fading by day factor, 8 drifting clouds; directional rim light; ACES Filmic tone mapping.
- **World effects:** instanced grass sway via `onBeforeCompile` vertex displacement with shared time uniform; foam strips on water edges; procedural region landmarks placed on scanned clear 3×3 grass; footstep dust pool.
- **Battle FX:** `moveFx(side, type, color)` type-specific particle patterns; `sparkle(side)` evolution burst; battle banner overlay.
- **UI:** self-hosted Fredoka variable font, glass panels, entrance animations, touch joystick + buttons (coarse pointer media query).

## 5.14 Gameplay depth & accessibility (v0.7.0)

- **Trainer sightline:** trainers with teams auto-challenge the player when within 4.2 tiles and roughly facing/in front (4s cooldown after battle); defeated trainers can be rematched.
- **Rematch scaling:** `GameState.rematches[npcId]` counts wins; enemy levels rise by +2 per rematch (cap 40); rewards scale with rematch count; banner shows REMATCH / WARDEN REMATCH.
- **Dungeons:** `mossycave` and `embermine` sub-maps (24×20) generated in `src/data/dungeons.ts`, entered via carved warps from Mosswood and Ember Ridge; cave flag switches dark lighting/fog, no weather. Each has a keeper boss, guide NPC, sign, and 3 hidden items.
- **Side quests:** `QUESTS` in `src/game/quests.ts` (catch 2, fish 1, visit 4 regions, catch a Spark-type, defeat both cave keepers); claimed from Quest Clerk Rani in town; rewards include orbs, potions, coins, Power Band, Guard Shell, Evolution Stone; tracked with `quest_*` flags and shown in Journal.
- **New content:** species Cindercub → Flamemane, Zapbun, Duneworm, Tidebub; moves Ember Bite, Aqua Jet, Thorn Whip, Zap Zap, Rock Roll, Comet Tail; held items Power Band (+15% atk) and Guard Shell (+15% def) applied in `calcDamage`; Evolution Stone via `evolveNow(p)` from the party menu.
- **Accessibility:** `pukimon3d_a11y` stores reduceMotion/largeText/contrast, applied as root classes `a11y-reduce-motion`, `a11y-large-text`, `a11y-contrast`; reduce motion suppresses camera shake; key remap `pukimon3d_keys` for interact/fish/journal/map/sound/menu with validated defaults; HUD hint bar and menu button update live.
- **PWA:** service worker cache bumped to `pukimon3d-v4`.

## 5.15 Visual & animation overhaul (v0.8.0)

- **Post-processing:** `EffectComposer` + `RenderPass` + `UnrealBloomPass` + custom `GradeShader` (vignette/contrast/tint) + `OutputPass`; graphics quality `low` (direct render, pixelRatio 1, no shadows), `medium` (grade + vignette, no bloom, pixelRatio ≤1.5), `high` (bloom + all effects, pixelRatio ≤2), persisted in `pukimon3d_gfx`.
- **Title diorama:** `TitleScene` floating island with animated starter, waving trainer, clouds and sparkles behind translucent title/starter overlays.
- **Living world:** roof flags waving, chimney smoke puffs, flapping butterflies, circling birds, additive night fireflies, pulsing lava emissive, flickering cave torches with point lights, rotating lighthouse beam at night, wandering wild Pukimon in tall grass (visual only); `World.setDay(b)` drives night elements.
- **Character animation:** creature rigs expose `userData.tail`, `userData.ears`, `userData.eyes` for tail wag, ear twitch, blink and breathing; trainer limbs animate walk/run with speed-scaled swing, idle arm sway and forward lean; battle trainers throw on send-out/capture.
- **Battle cinematics:** `BattleScene.setArena(region, cave)` builds biome arenas (palmwind, mosswood, ember lava ring, tidal sea ring, cave rocks + torches); `setWeather` drives 3D rain/storm/sun/petal particles; `moveFx` adds arcing projectiles and electric bolts; `burst`/`sparkle`/`sendOut`/`throwOrb` add expanding impact rings; `critZoom()` and hit-stop; dynamic camera sway/cinematics.
- **UI juice:** SVG portraits with `normal|hurt|happy|faint|blink` expressions used in battle; battle HUD slide-in/hurt-shake; typewriter battle and dialog text (click to complete); iris region transition + animated title card ring; confetti on catch/medal/quest/minigame; HP low pulse; dialog slide-in; dynamic camera FOV on sprint; all motion respects `a11y-reduce-motion`.
- **PWA/docs:** service worker cache `pukimon3d-v5`; README/PRD/changelog/workflow updated; package version 0.8.0.

## 5.16 Battle depth & companion (v0.9.0)

- **Battle mechanics:** every move has PP (`maxPp`); STAB ×1.5 when move type matches species type; priority moves resolve first; `multi` moves hit 2–3 times; status conditions `burn|poison|para|sleep` (`STATUS_NAMES`) with chip damage `maxHp/16` at end of turn for burn/poison, burn halves attack, paralysis halves speed and has 25% action failure, sleep lasts 1–3 turns; stat stages `atk|def|spd` from −6 to +6 (`stageMultiplier`, `changeStage`).
- **Abilities:** `blaze|torrent|overgrow` (×1.5 matching type under 1/3 HP), `static` (30% para on contact with normal/rock moves), `sturdy` (full-HP lethal hit leaves 1 HP via `applyDamage`), `thickfat` (×0.75 Fire/Rock damage taken), `keeneye` (+10% accuracy); assigned to all species and shown in HUD/party.
- **Moves & learning:** 8 new moves (Growl, Harden, Agility, Willowisp, Thunder Wave, Toxic Spores, Quick Pounce, Double Tap) with `target` (`self|foe`), `status`, `statusChance`, `statChanges`; per-species `learnset` and `movesAtLevel`; level-up auto-learns under 4 moves else `overlays.chooseReplaceMove`; `learnMove`/`ensurePuki`/`resetStages` in `state.ts`; move menu displays PP, priority/multi tags, and effectiveness hints (`▲ Super`/`▼ Weak`/`• Neutral`).
- **AI & capture:** `chooseEnemyMove(enemy, rng, target)` scores usable-PP moves by power × effectiveness × STAB with status/stat utility and rng jitter; capture bonus sleep ×1.5, burn/poison/para ×1.2.
- **Companion & collection:** lead party Pukimon follows player (`updateFollower`); friendship stored on `PukiInst` (start 70, +1 per 120 moved steps lead, +2 per battle win, +2 per level-up, cap 255); wild shiny chance 1/120 with shifted colors, `★` marker, battle intro and `shiny_<species>` flag; `NIGHT_POOL` gives 32% night-specific encounters via `makeWild(mapId, rng, night)`; box sort by level/name/type.
- **QoL/PWA:** fast text toggle `pukimon3d_fast` (`loadFast`/`saveFast`) for battle and dialog typewriters; follower hide toggle "Pukimon in bag" (`pukimon3d_pet_hidden`, `loadPetHidden`/`savePetHidden`) and remappable `pet` key (default `KeyB`) hide the overworld follower; bag in/out animation spins, arcs and scales the follower into the player bag (`followerAnim`); remappable `hint` key (default `KeyH`, `loadHintHidden`/`saveHintHidden`, `pukimon3d_hint_hidden`) toggles the on-screen hint bar; service worker cache `pukimon3d-v9`.

## 5.17 Species identity & endgame (v1.0.0)

- **Species differentiation:** every species has exactly 4 unique moves (no shared generic pools beyond `bump`/`swipe` basics), a distinct per-species `learnset` (`LEARNSETS`), and 13 new signature moves: `flarefang` (fire, high-crit, may burn), `riptide` (water, high-crit), `drainbloom` (grass, drain 0.5, may poison), `staticburst` (electric, 30% para), `ironhide` (rock, self Def +2), `shadowpounce` (normal, high-crit), `bubbleburst` (water, foe Spd −1), `rootdrain` (grass, drain 0.5), `magmacharge` (fire, recoil 0.25), `tidalwave` (water), `voltcrash` (electric, recoil 0.25, may para), `sandtomb` (rock, foe Spd −1), `manecyclone` (fire, recoil 0.25). `MoveDef` gains `drain`, `recoil`, `highCrit` fields.
- **New abilities:** `intimidate` (lowers foe Atk by 1 stage on entry and switch-in, `changeStage`), `regenerator` (heals 25% max HP on player switch-out), `pickup` (+15 coins after wins), `swiftswim` (2× Speed during rain in `effectiveSpeed(p, weather)`). 11 abilities total, reassigned per species for role clarity.
- **Battle mechanics:** high-crit moves use 1/8 crit chance vs 1/16 normal; drain heals attacker `floor(dmg × drain)`, recoil hurts attacker `floor(dmg × recoil)` min 1 HP; stat-change moves animate with stage messages and `changeStage`; AI `chooseEnemyMove` scores high-crit/drain positively and recoil negatively.
- **Battle Tower:** `src/game/tower.ts` exports `TOWER_ROUNDS=3`, `towerTeam(streak, best, rng)` (2 Pukimon rounds 1–2, 3 Pukimon round 3, levels scale with streak and best, capped 45), `towerReward(streak)`. Tower Ace Vex NPC (`kind: 'tower'`) in Palmwind Town triggers `runTower()` in `main.ts` — loops 3 `startBattle` rounds with no healing; blackout ends run, clearing awards coins + orbs + Evolution Stone and confetti. `towerBest` on `GameState`, persisted in save/normalize.
- **Quests & medal:** 4 new quests (`guardian_moss`, `guardian_ember`, `guardian_tidal`, `tower_conqueror`) and a `tower` achievement; Journal shows tower best streak.
- **QoL:** `H` key (remappable "Hide hints", `loadHintHidden`/`saveHintHidden`, `pukimon3d_hint_hidden`) toggles the on-screen hint bar; touch controls gain B and H buttons; `teachLearnedMoves(p)` backfills learned moves for evolved/NPC Pukimon.

## 5.18 Collection, endgame & living world (v1.2.0)

- **Night critters & map borders:** fireflies reduced to 26 points (size 0.24, night opacity 0.65); butterflies 4 and birds 2, hidden when `dayFactor` is low. `World.buildBorder()` fills a 7-tile margin outside every map with biome filler (forests, rock/lava crags, sea/sand, snowy pines, cave/indoor walls) using the existing instanced buckets.
- **Collection & comfort:** `GameState.daycare` stores two party uids and steps; `advanceDaycare(s, moved)` reaches `DAYCARE_STEPS = 220`, `hatchDaycare` creates a Lv.5 child (parent species or 35% evolved form, inherits a parent move, shiny 1/50 or 1/12 with shiny parent, `hatched_egg` flag). `relearnOptions(p)` + Move Tutor Odo (`kind: 'relearner'`, 150 coins, uses `chooseRelearnMove` and `chooseReplaceMove`). `PukiInst.nick` + `pukiName(p)`; rename/release in menu and box (`promptText`, `askConfirm`). `held: 'berry'` (Oran Berry) auto-heals 20 HP below 1/3 HP in battle (consumed). Gamepad polling (`pollGamepad`: left stick, A interact, B bag, X fish, Y hint, Start menu). `overlays.flashSaved()` auto-save HUD chip; `exportSettings`/`importSettings` serialize a11y, keys, quality, fast, petHidden, hintHidden.
- **Battle Tower endless:** `src/game/tower.ts` exports `TOWER_BOSS_EVERY = 5`, `isTowerBoss(streak)`, `towerTeam(streak, best, rng)` (boss every 5th round with boss pool and +4 levels, cap 55), `towerReward(streak)`, `loadTowerBoard`/`recordTowerStreak` (`pukimon3d_tower_lb` top 5). `runTower()` loops until blackout or cash-out (`overlays.askConfirm`), awarding per-round coins/orbs/Evolution Stones. Smarter trainer AI: uses 1–2 potions below 32% HP, switches out when the active Pukimon is weak to the player's type (`effectiveness`) with 3-turn cooldown, and rematch/tower leads hold items.
- **Legendary chain:** shrines `shrine_moss`/`shrine_ember`/`shrine_tidal` (`kind: 'legend'`, `legendSpecies`) in Mosswood/Ember/Tidal; `legendReq` gates on region warden/cave flags and previous legend; battle is a catchable forced wild encounter Lv.30; catching sets `legend_<species>`.
- **Frostpeak:** `generateFrostpeak()` 64×64 map with warps to/from Tidal Shore (Tidal warp at 62,30; Frostpeak warp at 1,32), Warden Bora, Explorer Tala, signs, hidden items, frozen ponds, pines, rocks; `REGIONS.frostpeak` palette; `regionOfMap`; audio theme `frostpeak`; `NIGHT_POOL.frostpeak`; 5 new species and 5 new moves; world map palette.

## 5.19 Main menu revamp & localization (v1.3.0)

- **Title menu:** `Overlays.showTitle` renders a logo diorama plus a vertical main menu: Continue (last used slot via `pukimon3d_last_slot`), New Game (slot picker, overwrite confirm), Load Game (load/delete via `clearSave`), Settings, Credits, Install App (`beforeinstallprompt` capture, fallback toast). Views render in place with Back navigation.
- **Title Settings panel:** Language selector (`LANG_LABELS`), audio toggles/volumes, graphics quality, fast text, Pukimon in bag, accessibility (reduce motion/large text/high contrast), key remap grid, export/import settings. Pause menu adds the same language selector.
- **i18n (`src/i18n.ts`):** `Lang = 'en' | 'id' | 'jv'`, default `'en'`, persisted in `pukimon3d_lang`; `t(key, vars)` with `{var}` interpolation and `tr(text)` exact lookup; `getLang`/`setLang`/`loadLang`/`saveLang`. ID and JV dictionaries cover title/menu/settings/starter/HUD/toasts/dialog/shop/journal/medals/box/map/minigames/battle/quests/map names. JV tone is coarse, slangy, sarcastic Surabaya. Species and move names remain English. Language changes apply immediately without reload.
- **Settings export/import:** `ExportedSettings` adds `lang`.

## 5.20 Bag & pet shortcuts, i18n audit (v1.3.3)

- **Shortcuts:** `KeyMap` adds `bag` (default `KeyB`) and moves `pet` default to `KeyP`; `loadKeys` migrates legacy saves where `pet === 'KeyB'` and `bag` is absent. `Overlays.showBag` renders carried item list + party rows with Potion/Stone/Hold quick actions; `Game.openBag` handles the same logic as pause-menu item actions. Touch controls add `P` pet button (`B` opens bag). Gamepad: A interact, B bag, X fish, Y hint, LB pet, Start menu. HUD hint text includes bag + pet.
- **i18n audit:** `showDialog` translates name via `tr`; Move Tutor party picker, relearn messages, all dynamic toast templates, confirm dialogs, tower/daily/shop/evolution/release flows use `i18nT`. `t`/`tr` keys audited for parity in ID and JV.

## 5.21 Living NPCs & facing (v1.4.0)

- **Initial facing:** `World.initialNpcYaw(npc)` picks the map-center direction or first walkable cardinal neighbor (instead of default `Math.PI`/north), so indoor NPCs face into the room and not walls.
- **Player-facing:** `World.update(dt, active, playerX, playerZ)` rotates NPCs toward the player within 2.3 tiles; `World.faceNpc(id, px, pz)` snaps on interaction. `World.npcPos(id)` exposes live positions; `main.ts` uses it for targeting, collision, and trainer sight.
- **Wander & activities:** `NpcRuntime` tracks state (idle/walk), home base/radius, target, yaw, activity timers, and limb refs. Stationary kinds stay at their post; others roam walkable targets in radius (2.4 / 1.7 trainers / 1.2 wardens+caves). Idle activities: wave, stretch, look, think, read, sweep, water, dance; walking swings legs/arms. Movement pauses when menus/dialogs are open or the player is near.

## 5.22 Brilliant NPC life pack (v1.4.1)

- **Pathfinding & schedule:** `World.findPath` BFS over walkable tiles (excludes `BLOCKED`, `=`, `D`); `startNpcPath` drives waypoints. `setDay(b)` sets `night = b < 0.35`; wandering NPCs move to nearest door-adjacent tile (`computeNightSpot`) at night and back to base by day. Patrollers (trainers, wardens, scout/botanist/miner/fisher/guide/explorer) get 3 patrol waypoints.
- **Chats & reactions:** idle NPCs within 2.0 tiles can start a timed chat (`chatWith`, `chatT`, `chatCd`) with talk pose/emotes. `World.onNpcEmote(x,z,text)` feeds `Game.showEmoteAt`. Reactions to `look` context (shiny, follower, outfit) with `reactCd`.
- **Name tags:** `Game.updateNpcTags` projects nearby NPCs via camera and calls `Overlays.setNpcTags`; markers from `Game.npcMarker` (quest ready `!`/`?`, gift, egg ready, undefeated trainers). CSS `.npc-tags`/`.npc-tag`/`.npc-marker`.

## 5.23 .puki save format & Box clarity (v1.5.0)

- **Format:** `PUKI_FILE_FORMAT = 'pukimon3d-save'`, `PUKI_FILE_VERSION = 1`; file is JSON `{ format, version, savedAt, state }`. `exportPuki(state)` / `importPuki(raw)` (also accepts legacy raw state JSON, returns normalized state or `null`); `pukiFileName(slot)` → `pukimon3d-slotN-YYYYMMDD-HHMM.puki`.
- **UI:** Title Load Game view has per-slot `Export .puki` and header `Import .puki`; Pause Menu Data section has `Export .puki` / `Import .puki`. Import fills an empty slot, otherwise confirms overwrite of active slot. Hidden `<input type=file accept=".puki,application/json">` picker.
- **Storage:** party max 6; Box unlimited. Extra Puki Orb catches and hatched eggs from Breeder Nia go to Box when party is full, with `Sent to Box ({n})` toast. HUD chip shows `Party x/6 · Box n`.

## 5.24 Fast travel, Box QoL, backups & battle juice (v1.6.0)

- **Fast travel:** `visited_map_<id>` set in `enterWorld` and `transitionToRegion`; `FAST_TRAVEL_SPOTS` anchors for all 11 maps; World Map lists discovered maps with `Travel` (cross-region uses `transitionToRegion`), shows uncollected hidden sparkles, current location marker.
- **Box QoL:** client-side search/filter on box rows; 3 party presets stored in `state.presets` (uids, normalized on load) with Save/Load swap; box callbacks persist state.
- **Backups:** `saveGame` rotates current → `..._bak1` → `..._bak2`; `loadBackup`/`restoreBackup`/`hasBackup`; restore buttons on Title Load Game and Pause Menu Data; `flashSaved` shows `Saved HH:MM`.
- **Puki Bike:** shop item 1500 coins sets `has_bike`; holding Shift speed 8.2, FOV 60, wild encounter chance 0.14 → 0.09.
- **Battle juice:** `BattleUI.flash(color, strength)` colored by crit/effectiveness; `BattleScene.setStatusFx(side, status)` orbiting status particles for burn/poison/para/sleep; Frostpeak weather `snow` boosts Water/Frost ×1.25.
- **OG:** `index.html` Open Graph/Twitter metadata, canonical URL, 1200×630 JPEG `public/og-image.jpg`.

## 5.25 Real Puki Bike (v1.7.0)

- **Model:** `buildBike()` procedural bike group (frame tubes, two spoked wheels, handlebar/grips/bell, saddle, rack, front basket, crank/pedals, kickstand); `userData.wheels` and `userData.crank` drive animation.
- **Parking:** default park spot `town` tile (19,5) beside Home; invalid/missing parks fall back there (`bikePark()` validates map + `canRideInto` + `canStand`); persisted in `state.bikePark { map, x, z, yaw }` (validated in `normalizeState`). Dismounting stores the current position/yaw; `syncParkedBike()` shows the bike only in its parked map when not riding and not in title/battle.
- **Interaction:** `findTarget` returns `{ type: 'bike' }` within 1.9 tiles; `E` mounts (`mountBike`) or parks (`dismountBike`). Prompt `[E] Ride Puki Bike` / `[E] Park bike`. Auto-dismount before `doWarp`, `transitionToRegion`, `fastTravel`, `startBattle`; title resets riding.
- **Animation:** rider pose (legs pedaling ±0.55 rad, arms gripping handlebar, lean), mount hop, player lift 0.16, wheel spin by speed/radius, crank rotation, larger/faster dust (`spawnDust` scale param).
- **Speed/encounters:** riding 6.6, Shift 8.8, FOV 58/62, wild encounter 0.09.
- **Crossing maps (v1.7.1):** `canRideInto(mapId)` = not `center`/`home`/cave. Outdoor `doWarp`, `enterWorld(..., keepRide)`, `transitionToRegion`, and `fastTravel` keep `rideBike` and reattach the bike under the player; indoor/cave destinations dismount and park at the entrance. `persist()` stores `bikePark` at the player position while riding.

## 5.26 Lead Pukimon & Bag drag-drop reorder (v1.8.0)

- **Bag party list:** each party row is `draggable`; dragging onto another row reorders (`onReorder(from, to)` splices `state.party`), dropping on the top `lead-drop` zone moves that Pukimon to index 0. Each non-lead row has a `Set Lead` button for touch/keyboard.
- **Battle/follower coupling:** `firstAliveIndex(s.party)` uses party[0] as the first active Pukimon; `updateFollower(true)` rebuilds the overworld follower from the new lead; HUD party chip and Bag row show a `Lead` badge.
- **Persistence/UI:** reorder calls `persist(s)` immediately, plays click SFX, shows `Lead Pukimon: {mon}` toast when lead changes; `.party-row` drag/drop/lead styles + `.lead-drop` zone.

## 5.27 Lead sync across Box, presets & battle (v1.9.0)

- **Box drag-drop:** `[data-boxdrag]` rows and `[data-party-row]` rows are draggable; party→party reorders, box→party inserts at drop index (respects 6 cap), party→box moves to box (respects min 1). Drop zones `[data-party-zone]`/`[data-box-zone]` accept drops on empty space; `★` button sets party lead.
- **Preset leads:** preset rows compute members in saved uid order and show `Lead: {name}`; Save stores current party order, Load restores it (lead = first) and toasts `Preset {n} loaded — lead: {mon}`. Box `onChange` in `main.ts` now calls `updateFollower(true)` + HUD + persist, keeping follower/battle/HUD synced with party[0].
- **Battle UI:** `BattleUI.chooseParty` appends `★ Lead` on index 0.

## 5.28 Battle FX & cutscene overhaul (v2.0.0)

- **Move FX table:** `src/engine/move-fx.ts` exports `MOVE_FX` and `moveFxFor(moveId)`. `BattleScene.playMoveFx(targetSide, moveId, type, self)` dispatches `projectile`/`salvo`/`beam`/`slash`/`shockwave`/`burst`/`trail`/`ground`/`aura`/`drain`/`multi`; unlisted moves fall back to type-based `moveFx`.
- **Choreography:** `lungePremium`, `hitStop`, `slowMo` (`timeScale` in `BattleScene.update`), `knockback`, `recoilAnim`, `fovPunch`, `zoomTo`, `drainOrb`, `recoilFx`, `multiHitFx`.
- **Cutscenes (main.ts `cutscene()`):** critical (slow-mo 0.25 + zoom + speed lines + cut-in + gold flash + `CRITICAL!`), super/not-very effective, sturdy, multi-hit KO, drain, recoil, status, weather boost, ability boost, low-HP clutch, priority. Fast mode resolves immediately; reduceMotion skips camera/slow-mo/speed lines but keeps banners.
- **UI (battle-ui.ts):** `banner(title, sub, variant, dur)`, `speedLines`, `cutIn`, `combo`, `setVignette`, enhanced `damageNumber` options, delayed HP chip via `prevPct`. CSS: `.battle-speedlines`, `.battle-cutin`, `.battle-combo`, `.battle-ui.low-hp`, `.dmg-num.big`, `.hp-chip`, banner variants.
- **Audio:** `crit`, `whoosh`, `rumble`, `thunder`, `slash`, `splash`, `drain`, `heartbeat`.

## 5.29 Economy & balance pass (v2.1.0)

- **Shared economy constants (`src/game/economy.ts`):** `SHOP_ITEMS`/`shopPrice` (orb 100, greatorb 300, potion 150, berry 80, band 600, shell 600, bike 1500), `RELEARN_COST = 250`, `WILD_COIN_PER_LEVEL = 12`, `PICKUP_BONUS = 25`, `DAILY_MINIGAME_COINS = 200`, `TRAINER_XP_MULT = 1.5`, `REMATCH_COIN_CAP = 3`.
- **Shop sinks:** `Overlays.showShop` now renders all `SHOP_ITEMS` with counts and icons (`band`/`shell` icons added); `main.ts` increments `bag.berry`/`bag.band`/`bag.shell` and uses `shopPrice`.
- **Rewards tuning:** wild win coins = level × 12 (+25 Pickup); trainer battles award 1.5× XP; rematch coins scale up to 3× with fixed half orb/potion rewards; Battle Tower `towerReward` = 350 + 90×streak (+400 boss), 2 orbs (+3 boss); daily minigame = 200 coins + 2 Berries; Move Tutor = 250 coins; quest coin rewards raised (200–800) and trainer/warden/cavekeeper coin rewards increased; hidden coin pickups raised.
- **New side quest/medal:** `deep3` ("Heart of the Hollow", defeat all three Deep Wardens, rewards 3 Great Orbs + 4 Potions + 800 coins) and achievement `deep_wardens` ("Hollow Heart").
- **UI/i18n:** shop item descriptions, relearn cost, minigame dialog/toast and journal entries updated in English, Indonesian and Javanese.

## 5.30 Multi-floor dungeons & Deep Wardens (v2.1.0)

- **New dungeon floors (`src/data/dungeons.ts`):** `generateMossyCaveB2()`, `generateEmberMineB2()`, `generateFrostHollow()`, `generateFrostHollowB2()` — 24×20 cave maps sharing `DEEP_ROWS`, with exit doors back to the upper floor/region and hidden items.
- **Warp chain:** Mossy Cave/Ember Mine lower-floor doors at (21,17) warp to B2 at (11,18); B2 exits at (11,19) return to the upper floor at (21,18). Frostpeak gains a carved path to a new warp at (34,54) leading to Frost Hollow; Frost Hollow's lower door leads to Frost Hollow B2.
- **Deep Wardens:** `warden_deep_moss` (Deep Warden Mire, Lv.15–17), `warden_deep_ember` (Deep Warden Cinder, Lv.17–19), `warden_deep_frost` (Deep Warden Rime, Lv.19–21) with first-win rewards and rematches; floor guides/scouts and Hollow Guard Soren; higher-level encounter tables and hidden evostones/Great Orbs/bands/shells/coins.
- **Registration:** maps added to `MAPS` and `FAST_TRAVEL_SPOTS`; journal entries, Deep Warden quest/achievement, and ID/JV translations for all map names, NPC names, dialogs, signs, quests and achievements.
- **Docs/PWA:** service worker cache `pukimon3d-v27`; version 2.1.0.

## 5.31 Mobile fullscreen, HUD & virtual gamepad (v2.2.0)

- **Fullscreen (`src/ui/fullscreen.ts`):** `enterFullscreen()` uses `requestFullscreen({ navigationUI: 'hide' })` with `webkitRequestFullscreen` fallback and ignores rejections; called from `onNewGame()`, starter pick and `onContinue()`. HUD fullscreen button toggles it and `fullscreenchange`/`webkitfullscreenchange` listeners swap `fullscreen`/`fullscreenExit` icons. Viewport meta adds `viewport-fit=cover`.
- **Touch controls (`overlays.createHud` + CSS):** left 132px joystick; right 190px cluster with 78px Interact primary, 58px Fish/Bag, 50px Pet, each showing key letter and translated action label; Menu/Hint duplicates removed. `.hud.dialog-open` hides `.touch-controls` and `.interact-prompt` during dialogs.
- **HUD/mobile layout:** coarse-pointer party chips become compact horizontal wrapping chips (portrait, name/level, HP bar); `.box-chip`, `.save-chip`, `.key-hint`, `.hint-bar` hidden on touch; `env(safe-area-inset-*)` applied to HUD corners, joystick, button cluster, interact prompt and dialog box. Panels get `max-height: calc(100dvh - 20px)`, scrollable lists, wrapping rows, min 42–44px buttons, stacked compact starter cards; battle info cards pinned to top corners, weather badge below them, bottom column message + 2×2 menu with safe-area padding.
- **Pinch zoom:** canvas tracks active pointers in a `Map`; two-pointer distance scales `camDist` between 5 and 14; single pointer drag still orbits.
- **i18n:** `Fullscreen`, `Exit Fullscreen`, `Move` in ID/JV.
- **Docs/PWA:** service worker cache `pukimon3d-v28`; version 2.2.0.

## 5.32 Gamepad support & clean screen (v2.3.0)

- **Tracker (`src/ui/gamepad.ts`):** `GamepadTracker.poll(dt)` reads the first connected standard-mapping gamepad: left stick/D-pad movement (deadzone 0.22, Y inverted), right stick camera (deadzone 0.22), per-button edges, and UI direction edges from D-pad or left stick (0.55 threshold, 0.38s hold then 0.13s repeat).
- **Spatial UI navigation:** `currentUiContainer()` resolves the topmost visible `.fish-overlay`, `.overlay` or `.battle-ui`; `uiFocusables()` filters visible focusable controls; `moveFocus(dir)` picks the nearest control in that direction; `adjustFocused(±1)` changes selects/ranges; `activateFocused()` clicks buttons/checkboxes/roles/text-input OK; `clickBack()` clicks `[data-close]`/`[data-cancel]`/`[data-back]`/`[data-no]`/`[data-skip]`/battle Back; `padAdvance()` dispatches Space for dialog/battle messages/fishing timing. Focused controls get `.gp-focus` outline/glow. Starter cards are focusable (`role="button" tabindex="0"`).
- **Mappings:** in world — A interact, B bag, X fish, Y hint, LB journal, Back/Select map, Start menu, right stick orbit/pitch; in UI — A activate/advance, B back, X advance battle messages, Start close menu, D-pad/left stick navigate.
- **Clean screen:** `html.gamepad-active` is toggled on connection; CSS hides `.touch-controls` while active. Connecting shows a toast; disconnecting clears focus. `handleGamepad` runs every frame for all modes.
- **i18n:** `Gamepad connected — touch controls hidden.` in ID/JV.
- **Docs/PWA:** service worker cache `pukimon3d-v29`; version 2.3.0.

## 5.33 Bike respawn fix (v2.3.1)

- **Respawn:** blackout/faint now resets `bikePark` to `HOME_BIKE_PARK` when the player owns the bike, so the bike returns beside Home in Palmwind Town instead of staying on the route/cave where the player fainted.
- **Fallback sync:** `bikePark()` writes the home fallback back into `state.bikePark` when stored park data is missing/invalid, keeping saves consistent.
- **Docs/PWA:** service worker cache `pukimon3d-v30`; version 2.3.1.

## 5.34 Cave door blocking & night schedule fix (v2.3.2)

- **Root cause:** cave NPCs (Scout Nela, Scout Fen) followed the outdoor night schedule. `computeNightSpot()` picked the walkable tile adjacent to the nearest warp, so at night they stood in front of the 1-tile cave exit and blocked it (`blockedByNpc` radius 0.55).
- **Fix (`src/engine/world.ts`):** night relocation now skips cave maps entirely; `computeNightSpot()` searches walkable tiles near the NPC's base and excludes all tiles on or adjacent to any warp.
- **Door safety (`src/main.ts`):** `blockedByNpc()` never blocks warp tiles, so NPCs cannot seal a doorway.
- **Lower floors (`src/data/dungeons.ts`):** `DEEP_ROWS` no longer has a decorative dead-end right door; Scout Fen's dialog now points to the south door back up.
- **i18n:** new Scout Fen line in ID/JV.
- **Docs/PWA:** service worker cache `pukimon3d-v31`; version 2.3.2.

## 5.35 Audit follow-up (v2.4.0)

- **Frostpeak integration:** `explore4` now requires `visited_frostpeak` (title "Five Corners", desc "Visit all five regions."); `warden_trio` requires `defeated_warden_frost` (title "Warden Quartet", desc "Defeat all four region Wardens."); new quest `guardian_frost` ("Guardian of Frostpeak", defeat Warden Bora + Hollow Guard Soren, reward Evolution Stone + 2 Great Orbs + 550 coins). EN/ID/JV translations added.
- **Friendship Bond bonus:** in `calcDamage`, attacker with `friendship >= 200` deals ×1.1 damage and defender with `friendship >= 200` takes ×0.9 damage.
- **PWA icons:** generated `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png` (full-bleed maskable, content in safe zone); manifest lists PNG + maskable icons; `apple-touch-icon` uses PNG; SW precaches all icons.
- **i18n:** 4 clipboard fallback `window.prompt` labels translated in ID/JV.
- **Tests/CI:** `tests/run.ts` bundled by rolldown and run via `npm test`; covers maps/warps/signs, dungeons, content counts, economy/tower/quests/achievements, save/backup/export, settings/i18n parity, battle/friendship/weather/capture/sturdy, bike model, PWA manifest/icons/SW. GitHub Actions runs `npm test` before build.
- **Docs/PWA (at v2.4.0):** service worker cache `pukimon3d-v32`; version 2.4.0.

## 5.36 Gamepad polish, internal modals & WebGL resilience (v2.5.0)

- **WebGL resilience (`src/main.ts`):** `createRenderer()` tries `antialias: true`, `antialias: false`, then low-power without major performance caveat; if all fail, `showWebGLFallback()` renders a localized message + Reload button in `#ui` instead of throwing. `webglcontextlost` calls `preventDefault()`, sets `contextLost` (pauses `renderFrame`/`applyQuality`), and `webglcontextrestored` reapplies quality; toasts announce lost/restored.
- **Gamepad config (`src/ui/settings.ts`):** `PadSettings { deadzone, controller, rumble, buttons }` persisted in `pukimon3d_pad`; `PAD_ACTIONS` (confirm, back, special, hint, pet, journal, map, menu), `PAD_BUTTON_OPTIONS` (0–15), `DEFAULT_PAD_BUTTONS` (0,1,2,3,4,5,8,9), `normalizePadSettings` clamps deadzone 0.08–0.6. Exported settings schema v2 includes `pad`; v1 imports normalize to defaults.
- **Gamepad runtime (`src/ui/gamepad.ts`):** `GamepadTracker` selects configured controller index or first connected, derives logical `actions` from remapped physical edges, uses configurable deadzone (UI threshold = clamp(deadzone+0.3, 0.45, 0.85)), and exposes `rumble(strong, weak, ms)` via `vibrationActuator.playEffect('dual-rumble', ...)` respecting the rumble toggle. Main hooks rumble on encounter, damage hits/crits, player damage, capture success/fail.
- **Gamepad settings UI (`src/ui/overlays.ts`):** shared `padSettingsHtml()` rendered in Title → Settings → Controls and Pause Menu → Accessibility & Controls: controller select (Auto + connected pads), Rumble checkbox, deadzone range with live %, and 8 action remap selects. Callbacks `onPad` persist and reconfigure tracker live.
- **Internal modals:** `showCopyModal(title, text)` shows readonly textarea + Copy (clipboard API with `execCommand` fallback) + Done; `promptTextarea(title, placeholder)` shows textarea + Cancel/Paste/OK (clipboard readText with manual fallback). All four `window.prompt` fallbacks removed from `src/main.ts`; `activateFocused()` supports textarea via `[data-ok]`, and readonly fields are skipped in focus navigation.
- **Tests/docs/PWA:** `tests/run.ts` covers pad defaults/export/import and new i18n keys; service worker cache `pukimon3d-v33`; version 2.5.0.

## 5.37 Town overhaul, mobile polish & Performance Pass (v2.10.0–v2.14.0)

- **Palmwind Town & QoL (v2.10–v2.11):** `src/game/time.ts` (`clockHour`, `dayTimeForHour`, `daylightFactor`, `isNightTime`, `partOfDay`, 4-minute day/night cycle with `dayTime 0 = 06:00`), `src/game/town.ts` (`ROOM_STYLES` Meadow/Sunset/Ocean/Starry, `RECIPES`, `CLOCK_PRESETS`, `ALARM_PRESETS`, `WEATHER_OPTIONS`, `INN_COST 40`), new `hall` map (Clockkeeper Oren, quest board, trophy wall, weather vane, Inn) and expanded `home` with bed/alarm/kitchen/wardrobe props; HUD `Day N · HH:MM`, sleep cutscene, daily minigame reset by `dayCount`, night NPC spots, room cosmetics, Rain/Snow/Auto weather, animated clock tower/flags/smoke; clickable HUD party chips → **Pukimon Details** card with Set as Lead.
- **Mobile core & smoothness (v2.12–v2.13.1):** `TouchSettings` (opacity 25–100%, button size S/M/L, HUD text scale, vibration, Floating/Fixed joystick, deadzone, sensitivity, left-handed, drag-to-move layout preview) persisted in `pukimon3d_touch` and included in export/import; touch Run toggle in the action arc; `detectDefaultQuality()` in `src/ui/settings.ts` picks Low/Medium on phones and High on desktop, with explicit picks tracked via `pukimon3d_gfx_user`; Low/Medium bypass the composer, `Weather.setDensity(frac)` scales particles, adaptive resolution scales `renderScale`; `pointerdown` touch buttons and ~10 Hz NPC name tags; auto-walk-after-battle fix (input authority + `releaseJoystick()` + window safety listeners).
- **Performance Pass (v2.14.0):** `src/engine/world-batch.ts` (`Instancer`, `PartSet`, `adoptModel`, `pivotNode`) batches the world into shared `InstancedMesh` buckets (Town 444 → 27 meshes, 107 → 27 materials, 289 → 9 casters; region maps 13–18 meshes), with shared vertex hooks for grass sway / water ripple, dirty-buffer uploads and free-list slot recycling. Pooled point lights (`LIGHT_POOL = 5`, Low 2 / Medium 3 / High 5) replace 12 town lights, re-picked when the player crosses half a tile while lamp bodies remain emissive. `Game.applySunShadow()` sets High 1024/±16, Medium 512/±12 @30 Hz shadows, Low 256; half-res bloom; adaptive resolution on High (floor 0.75); desktop `powerPreference: 'high-performance'`; 3-entry LRU `worldCache`; `applyEnvironment()` once per game minute; `findTarget()`/prompt at 10 Hz; `setPrompt`/`positionEmote` DOM caches; 30 Hz world render behind menus/dialogs; player shirt materials cloned so outfit swaps never tint shared world materials.
- **Hotfixes:** `applySunShadow()` guards `this.sun` during constructor quality init (`3801854`); `PartSet.flush()` multiplies `root.matrixWorld × local` for root-level model parts so NPC/wild bodies follow their root pivot (`71964f3`).
- **Tests/docs/PWA:** instancing, free-list, pooled-light budget and NPC-root-part assertions in `tests/run.ts`; service worker cache `pukimon3d-v51`; version 2.14.0.

## 7. Technical architecture

- **Rendering:** Three.js, low-poly flat-shaded procedural meshes, shadows, fog, separate overworld and battle scenes, single WebGL renderer.
- **State:** in-memory `GameState` (`party`, `bag`, `map`, `px`, `pz`, `camYaw`, `flags`, `dex`), serialized to `localStorage`.
- **Data-driven content:** species/moves in `src/data/species.ts`; maps/NPCs/trainers in `src/data/maps.ts`.
- **Pure logic:** `src/game/battle.ts` and `src/game/state.ts` are UI-free for testability.
- **UI:** DOM overlays with promise-based dialog/battle flows; no UI framework.
- **Build:** Vite, TypeScript strict mode, `base: './'` for static hosting under any path.

## 8. Non-functional requirements

- Production build passes `tsc --noEmit` and Vite build.
- Map validation: row widths, warp/arrival tiles walkable, no arrival on a warp, NPC/sign reachability via BFS.
- Works over HTTPS static hosting; no backend required.
- Save data tolerant of missing optional fields; blocked positions recovered.

## 9. Roadmap & implementation audit

- **Not yet realized:** trading/link battles, online accounts/cloud saves, global leaderboards, more regions/dungeons, manual browser QA pass, economy/level balance tuning, further animation polish from browser feedback.
- **Partial mechanisms:** storage is local-only (manual `.puki`/JSON export/import); everything else from the previous partial list is resolved.
- **Resolved in v2.4.0:** friendship Bond bonus; Frostpeak in `explore4` + `warden_trio` + new `guardian_frost` quest; PNG/maskable PWA icons; prompt fallback i18n; committed `tests/run.ts` + `npm test` + CI.
- **Resolved in v2.5.0:** WebGL startup fallback + context-loss recovery; gamepad rumble, controller selection, deadzone and button remap with settings UI/export; internal copy/paste modals replacing `window.prompt`.
- **Resolved in v2.10.0–v2.14.0:** Palmwind Town overhaul & living clock, clickable party chips, mobile touch/quality polish, and the Performance Pass (instancing, pooled lights, map LRU, shadow/render throttling).
- Full evidence, file references and prioritized gaps: [AUDIT.md](AUDIT.md).
