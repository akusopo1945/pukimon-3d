# PUKIMON 3D

![PUKIMON 3D — Monster Collecting RPG](public/og-image.jpg)

Original browser 3D monster-collecting game inspired by the classic *Pokémon 3D* fan game (pokemon3d.net). Built with Three.js, TypeScript, and Vite. All Pukimon, characters, maps, and names are original creations; no Nintendo / Game Freak / Creatures assets or names are used or shipped.

- **Live demo:** https://pukimon.indo.dev
- **Version:** 2.16.0
- **Rendering:** procedural PBR normal + roughness maps, instanced world batches, optional clearcoat/sheen close-up look, stylized cel shading toggle.
- **Docs:** [PRD](docs/PRD.md) · [Changelog](docs/CHANGELOG.md) · [Workflow](docs/WORKFLOW.md) · [Audit](docs/AUDIT.md) · [RE findings](docs/RE-FINDINGS.md)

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
| `E` | Talk / read sign / collect hidden sparkle / advance dialog (remappable in Menu → Settings) |
| `F` | Fish when standing next to water (timing minigame) |
| `B` | Open bag: view items, use Potion/Evolution Stone, manage held items (remappable) |
| `P` | Show / hide follower (tuck Pukimon into / pop out of bag) (remappable) |
| `H` | Hide / show the on-screen hint bar (remappable) |
| Gamepad | Left stick/D-pad move & UI navigate · right stick camera · A interact/confirm/advance · B back/bag · X fish/advance · Y hint · LB journal · Select/Back map · Start menu · rumble on hits/catches; controller select, deadzone and button remap in Settings → Controls |
| `J` | Quest journal |
| `Tab` | World map (current map overview) |
| `N` | Mute / unmute music & SFX |
| Menu | Music/SFX toggles + volume, Outfit, graphics quality, fast text, hide follower (Pukimon in bag), accessibility, key remap, 3 save slots, Export/Import, Medals |
| Fullscreen | Auto-enters on New Game/Continue/starter pick; HUD top-right button toggles |
| Touch | Floating (spawn under thumb) or Fixed virtual joystick with deadzone/sensitivity/left-handed options, Run toggle + Interact/Fish/Bag/Pet buttons on coarse-pointer devices; adjustable opacity, button/HUD size; Menu and Fullscreen buttons top-right |
| `M` or `Esc` | Pause menu (party, bag, box, journal, save, accessibility & key remap) |
| `Enter` / `Space` / click | Advance battle and dialog messages |

## Gameplay loop

1. Choose your trainer (**Loki**, chibi silver-haired red Meadow look, or **Ush**, the matching male trainer), then pick a starter: **Emberkit** (Fire), **Tidepup** (Water), or **Leafling** (Grass). Outfit colors remain switchable in the Pause Menu.
2. Explore **5 regions** and **16 maps**: Palmwind Town ↔ Mosswood ↔ Ember Ridge ↔ Tidal Shore ↔ Stillwater Pond ↔ Route 29, plus Frostpeak east of Tidal Shore. Cross-region gates play a fade-to-black cutscene, a real render-progress loading screen, and a region title card.
3. Big regions are 64×64 tiles. The entire world (terrain, props, landmarks, NPCs, wild Pukimon, animated details) is batched into shared `InstancedMesh` buckets by geometry × white material template × shadow flags with per-instance colour, so a town that used 444 meshes now draws in ~27 calls. Real-time point lights are pooled to the nearest 2–5 sites based on quality. The world runs a 4-minute day/night cycle.
4. Walk in tall grass for wild encounters. Weaken a Pukimon and throw a **Puki Orb** or **Great Orb** to catch it; party holds up to 6, extra catches and hatched eggs go to the unlimited **Puki Box** (HUD shows `Party x/6 · Box n`; move Box → party in the Pause Menu).
5. Battle wild Pukimon, route/region trainers, four region Wardens (Fern, Ignis, Coral, Bora), cave keepers/guards and three Deep Wardens in turn-based combat with type effectiveness, potions, switching, XP, level-ups, evolution at Lv.7, and coin drops.
6. Heal at the Puki Center (Nurse Lila) or Home (Mom); buy items from Shopkeeper Mira in town; track goals in the Journal (`J`).
7. Fish at water edges (`F`) for the timing minigame; a win triggers a water-Pukimon encounter. Collect hidden sparkle items (`E`) scattered across regions for orbs, potions, and coins.
8. Region-themed weather particles drift around the player (petals, leaves, embers, sparkles). BGM follows the region/map with four looping tracks (Nature Song for Palmwind/Mosswood/Tidal, Legend of Rock for Ember Ridge, Beyond the Final Gate for Frostpeak/Title, dedicated Battle BGM for battles), smoothly crossfading on transitions; indoor/center areas and fallback tracks use procedural chiptune WebAudio. Capture-success, hidden-item and dialogue SFX use real preloaded/decoded audio clips (zero-latency trigger with leading-silence trim); other SFX are procedural WebAudio with clip fallback.
9. Care for the 3 garden plots in Your Home: plant a Berry (`E`), water it, wait ~15s, then harvest 2 Berries. Berries heal 20 HP in battle.
10. Play the daily minigame with Game Host Pip in Palmwind Town (alternates between Pukimon Dance timing and Berry Guess) for 200 coins + 2 Berries once per real day.
11. Earn Medals for exploration, catches, fishing, hidden sparkles, gardening, minigames, and evolution. Unlock 3 Medals to earn a spinning Propeller Hat cosmetic.
12. Progress saves automatically to the active slot (1–3), keeping 2 rotating backups per slot (`Restore Backup` from Title → Load Game or Pause Menu → Data). Pause menu supports slot saves, `.puki` and JSON export/import, separate music/SFX mute + volume, accessibility options (reduce motion, large text, high contrast) and key remapping, and the game is installable as an offline PWA. Title screen → Load Game can also export any slot as `.puki` and import a `.puki` save (imports into an empty slot, or asks before overwriting the active slot).
13. Challenge trainers by walking into their sightline, rematch them for scaling levels and rewards, and claim side quests from Quest Clerk Rani in Palmwind Town (including the five-region tour and a Frostpeak guardian quest). Explore multi-floor cave dungeons — **Mossy Cave** (Mosswood), **Ember Mine** (Ember Ridge) and **Frost Hollow** (Frostpeak) — each with a keeper/guard, a lower floor, a **Deep Warden** boss, guide NPCs, signs, hidden items and a Deep Warden side quest/medal.
14. Hold **Power Band** (+15% attack) or **Guard Shell** (+15% defense) on a party Pukimon, or use an **Evolution Stone** from the party menu to evolve it immediately.
15. Battle depth: moves have **PP**, STAB (+50%), priority, multi-hit, status conditions (burn/poison/para/sleep), stat stages (Atk/Def/Spd ±6) and species **abilities** (Blaze, Torrent, Overgrow, Static, Sturdy, Thick Fat, Keen Eye, Intimidate, Regenerator, Pickup, Swift Swim). Enemy AI scores moves by effectiveness and utility. Pukimon learn new moves on level-up (pick a move to replace when the 4 slots are full); the move menu shows PP and effectiveness hints. Drain, recoil and high-crit signature moves give each species a distinct role.
16. Living NPCs: NPCs face the player when you approach or talk, roam/patrol with BFS pathfinding, perform idle activities (wave, stretch, read, think, sweep, water, dance, look), chat with each other, show emote bubbles, move to night spots near their home area at night and return to base by day (caves keep a fixed schedule, and night spots never block doors), react to your shiny/follower/outfit, and display name tags with quest markers when nearby; stationary shop/heal/quest NPCs stay at their posts.
17. Companion & collection: your lead Pukimon follows you in the world and builds **friendship** as you walk, win battles, and level up. At 200+ friendship it gains a **Bond bonus**: +10% damage dealt and −10% damage taken. Wild Pukimon can appear as rare **shiny** variants (1/120, alternate colors, ★ marker) and night brings different species. Pause menu has fast-text toggle and **Pukimon in bag** option (or press `P`) — the follower shrinks, spins into your bag and pops back out with a bounce; press `H` to hide the hint bar; Puki Box supports sorting by level/name/type, search/filter, 3 saved party presets (each remembers its own lead), drag-drop party reorder, drag Box↔Party swap, plus **nickname** and **release** for party/box Pukimon.
18. **Battle Tower (endless):** talk to Tower Ace Vex in Palmwind Town for an endless win streak with no healing between rounds. A **Boss** appears every 5 rounds (stronger team, extra rewards); after each win you can continue or cash out. Best streak is saved and a local top-5 leaderboard lives in `localStorage` (`pukimon3d_tower_lb`).
19. **Frostpeak:** a fifth region east of Tidal Shore with snowfields, frozen ponds, pines and 5 new species (**Frostkit, Snowhare, Icibird, Glacierox, Pinewisp**), Warden Bora, and 5 new moves. **Legendary chain:** catch **Verdantle** at Moss Shrine (after Warden Fern + Mossy Cave keeper), then **Cindrake** at Ember Shrine (after Warden Ignis + Ember Mine keeper), then **Abyssaur** at Tidal Shrine (after Warden Coral).
20. **Fast travel & bike:** the World Map (`Tab`) lists every discovered region/map for instant fast travel and marks uncollected hidden sparkles. Buy the **Puki Bike** from Shopkeeper Mira for 1500 coins: it parks beside your Home in Palmwind Town. Walk up and press `E` to mount (`[E] Ride Puki Bike`), press `E` again to park (`[E] Park bike`). While riding: pedaling/wheel/crank animation, dust trail, faster movement (6.6, Shift 8.8), wider FOV and fewer wild encounters. Ride across routes and region gates without dismounting (bike comes with you); entering Home, Puki Center or a cave auto-parks it at the entrance. Auto-dismounts before battles and leaves the bike parked where you left it.
21. **Nursery & Tutor:** leave two Pukimon with **Breeder Nia** in Your Home, walk around to hatch an egg (inherits a move, boosted shiny chance); **Move Tutor Odo** in the Puki Center relearns forgotten moves for 250 coins. **Berry** can be held and auto-heals 20 HP when HP drops below 1/3. Menu also has **Export/Import Settings** and a timestamped auto-save indicator; trainers now switch on type disadvantage and use potions.
22. **Shop & economy balance:** Shopkeeper Mira sells Puki Orbs (100), Great Orbs (300), Potions (150), Berries (80), Power Bands (600), Guard Shells (600) and the Puki Bike (1500). Wild wins give 12 coins per enemy level (+25 with Pickup), trainer battles give 1.5× XP, rematch coin bonuses cap at 3×, and the Battle Tower / side quests / daily minigame pay more to match the added sinks.
23. **Mobile & fullscreen:** starting a New Game or Continue enters fullscreen automatically (Fullscreen API with webkit fallback; HUD has a fullscreen toggle button). Coarse-pointer devices get a redesigned virtual gamepad — large analog stick on the left, primary Interact button plus Fish/Bag/Pet arc on the right, duplicate Menu/Hint buttons removed — compact horizontal party chips, safe-area-aware HUD/dialogs/battle cards, touch controls hidden during dialogs, pinch-to-zoom camera, and larger mobile menus/buttons. `viewport-fit=cover` supports notched screens.
24. **Gamepad support:** plug in a standard controller (D-pad/left stick to move and navigate menus, right stick to orbit the camera, A confirm/interact, B back/bag, X fish/advance, Y hint, LB journal, Select/Back map, Start menu). Menus, starter pick, dialog, battle and fishing timing all work with the pad via spatial focus highlighting. While a gamepad is connected, mobile touch controls are hidden automatically for a clean full-screen view. Settings → Controls lets you pick the active controller, toggle rumble (hits, crits, captures, encounters), tune stick deadzone and remap all gamepad actions; settings export/import includes pad config.
25. **Palmwind Town overhaul (v2.10–v2.11):** Palmwind Hall (Clockkeeper Oren, quest board, trophy wall, weather vane, Inn), clock tower + HUD `Day N · HH:MM`, sleep cutscene, alarm clock, night NPC schedules, home furniture/room styles (Meadow/Sunset/Ocean/Starry), Berry Tea & Energy Tart recipes, Rain/Snow/Auto weather, and clickable HUD party chips opening a **Pukimon Details** card (stats, moves, Set as Lead).
26. **Mobile core & smoothness (v2.12–v2.13.1):** touch Run toggle, Touch settings tab (opacity, button/HUD size, vibration, joystick Floating/Fixed, deadzone, sensitivity, left-handed), auto quality detection on first run (phones start Low/Medium, desktop High), adaptive resolution, instant `pointerdown` multi-touch, and a fix for auto-walk after battles.
27. **Performance Pass (v2.14.0):** world instancing (`src/engine/world-batch.ts`), pooled point lights (Town 12 → ≤5), Medium 512 shadows @30 Hz, High adaptive resolution floor 0.75, half-res bloom, 3-map LRU cache, 10 Hz interaction prompt + 30 Hz world render behind menus, and DOM-write caches.
28. **Procedural modeling & cel shading (v2.15.0):** `src/engine/procedural.ts` synthesises every Pukimon from a deterministic anatomy grammar (species stats, type, evolution stage + individual seed) using 5 shared unit primitives (`CAPSULE`, `OCTA`, `TORUS`, `DISC`, `DROP`) that stay fully compatible with the world `Instancer` — spots/stripes/patches/runes surface markings, type-specific ears/tails/crests, evolution halos, shiny prism sparkles, and living crest flutter. Wild Pukimon vary per tile; caught Pukimon keep their unique look via `uid` across the overworld follower and battle. Battle & title hero models use 3-band `MeshToonMaterial` + normal-pushed inverted-hull outlines (`src/engine/toon.ts`), with zero extra draw calls in the overworld.
29. **Stability & internal modals:** WebGL startup retries safer renderer options (antialias off, low-power) and shows a localized reload screen instead of crashing when context creation fails; context loss pauses rendering and recovers on restore. Copy/paste of save/settings JSON and nickname entry use internal modals (clipboard buttons, gamepad-navigable) — no native `window.prompt`.

## Content

- **Species (26):** Emberkit → Blazefang, Tidepup → Tidalon, Leafling → Thornleaf, Cindercub → Flamemane, plus Sparkit, Pebblo, Wispurr, Dewfin, Mossling, Emberhorn, Coralisk, Zapbun, Duneworm, Tidebub, Frostkit, Snowhare, Icibird, Glacierox, Pinewisp, and guardians Cindrake, Verdantle, Abyssaur.
- **Types:** Normal, Fire, Water, Grass, Spark, Rock with a simple effectiveness chart.
- **Moves (47):** `bump`, `swipe`, `cinder`, `blazepounce`, `splashdash`, `tidalcrash`, `vinelash`, `bloom`, `sparknip`, `thunderroll`, `pebble`, `boulder`, `mosspulse`, `flamehorn`, `coralcannon`, `emberbite`, `aquajet`, `thornwhip`, `zapzap`, `rockroll`, `comettail`, plus `growl`, `harden`, `agility`, `willowisp`, `thunderwave`, `toxicspores`, `quickpounce`, `doubletap`, and signature moves `flarefang`, `riptide`, `drainbloom`, `staticburst`, `ironhide`, `shadowpounce`, `bubbleburst`, `rootdrain`, `magmacharge`, `tidalwave`, `voltcrash`, `sandtomb`, `manecyclone`, plus `snowpuff`, `icicles`, `frostfang`, `aurorabeam`, `pinecrush`.
- **Abilities (11):** Blaze, Torrent, Overgrow (1.5× same-type move below 1/3 HP), Static (30% para on contact), Sturdy (survive lethal hit at full HP with 1 HP), Thick Fat (−25% Fire/Rock damage), Keen Eye (+10% accuracy), Intimidate (−1 foe Atk on entry), Regenerator (heal 25% on switch-out), Pickup (bonus coins after wins), Swift Swim (2× Speed in rain). Every species has a unique learnset and 4 distinct moves.
- **Regions (5):** Palmwind (town, route, pond, center, home), Mosswood, Ember Ridge, Tidal Shore, Frostpeak.
- **Quests & medals:** 11 side quests (Journal) and 10 achievements/medals; 3 medals unlock the Propeller Hat.
- **Not yet realized:** trading/link battles, online accounts/cloud saves, global leaderboards, and other roadmap items are listed in [docs/AUDIT.md](docs/AUDIT.md).
- **Automated tests:** `npm test` runs `tests/run.ts` (map/dungeon validation, i18n, save/export, settings/pad config, battle logic, PWA assets); CI runs it before build.
- **Maps (16):** 5 small Palmwind maps + 4 generated 64×64 regions (Mosswood, Ember Ridge, Tidal Shore, Frostpeak) with landmarks, trainers, wardens, signs, shrines and encounter tables + 6 cave dungeon floors (Mossy Cave, Mossy Cave B2, Ember Mine, Ember Mine B2, Frost Hollow, Frost Hollow B2).
- **Items:** Puki Orb (100 coins), Great Orb (300, ×1.6 catch), Potion (150, +30 HP), Berry (+20 HP, or held to auto-heal below 1/3 HP), Power Band (+15% atk), Guard Shell (+15% def), Evolution Stone (instant evolution), Puki Bike (1500, parks beside Home; mount/dismount with E for faster travel + fewer encounters). Hidden sparkles on every map and in caves give bonus orbs, potions, coins, and gear.
- **Visual & animation overhaul (v0.8.0):** post-processing pipeline (bloom, color grading, vignette) with Low/Medium/High graphics quality; animated 3D title diorama with starter, trainer and clouds; living world (waving flags, chimney smoke, butterflies, circling birds, night fireflies, pulsing lava, flickering cave torches, rotating lighthouse beam, wild Pukimon wandering in tall grass); procedural character animation (tail wag, ear twitch, breathing, blinking, trainer arm swing/run lean, throw pose); battle cinematics (per-biome 3D arenas, 3D weather particles, projectile arcs, electric bolts, impact rings, crit zoom, hit-stop, dynamic camera); expressive SVG portraits (hurt/happy/faint), battle HUD slide-ins, typewriter battle/dialog text, iris region transitions, animated title card, confetti, HP low pulse, dynamic FOV on sprint; reduces motion and respects accessibility settings.
- **Gameplay depth (v0.7.0):** trainer sightline auto-challenges; rematch scaling (+2 levels per rematch, capped 40, scaled rewards); 11 side quests claimed from Quest Clerk Rani; 6 cave floors across 3 dungeons (Mossy Cave, Ember Mine, Frost Hollow) with dark lighting/fog, keepers/guards, Deep Wardens, and guide NPCs; held items and Evolution Stone; accessibility settings (reduce motion, large text, high contrast) and remappable action keys persisted in localStorage; dynamic HUD key hints.
- **Visual polish (v0.6.0):** rounded low-poly Pukimon with type-specific ears/tails/crests, blinking eyes, rounded stylized trainers with hair/skin/hat/backpack variety and 5-color outfit switching; SVG species portraits in starter picker, HUD, menu, box, and battle; self-hosted Fredoka font; glassmorphism panels, animated menus, gradient HP/XP bars, SVG item/UI icons, battle intro banners; gradient sky dome with stars and drifting clouds; toon-ish rim light, ACES tone mapping, swaying grass, foamy animated water, per-type move FX (fire/water/grass/spark/rock), evolution sparkles, footstep dust, and region landmarks (giant tree, volcano, lighthouse).
- **Audio & juice:** region-specific looping BGM tracks with crossfade + procedural chiptune fallback for center/title, preloaded recorded catch/item/dialogue SFX with procedural fallback + procedural SFX set (including silly cartoon boing/bonk/slide-whistle/giggle), separate music/SFX volume sliders + toggles, damage numbers, critical hits, hit flash, type-colored particle bursts, camera shake, lunge/hurt/faint animations, evolution and Warden battle camera cinematics.
- **Weather in battle:** Rain (Tidal Shore) boosts Water ×1.25, Storm (Mosswood) boosts Spark ×1.25, Sun (Ember Ridge) boosts Fire ×1.25, Snow (Frostpeak) boosts Water/Frost ×1.25; shown as a battle badge and intro message. 6% chance an enemy gets distracted doing a silly dance.
- **Overworld emotes:** floating emote bubbles above the trainer (idle and event reactions).
- **Garden & berries:** 3 plots in Your Home with plant → water → harvest cycle (15s growth); berries heal 20 HP in battle.
- **Daily minigame:** Game Host Pip in Palmwind Town; once per day, alternates Pukimon Dance (timing bar) and Berry Guess.
- **Medals & hat:** 10 achievements with toast unlocks; 3 medals unlock a cosmetic Propeller Hat toggle.
- **Save slots & PWA:** 3 localStorage slots (`pukimon3d_save_slot_N`, legacy slot 1 migration), 2 rotating backups per slot, `.puki`/JSON export/import, manifest with PNG 192/512 + maskable icons, service worker offline cache, Open Graph/Twitter social image (`public/og-image.jpg`).
- **Dex, Box, Journal, Coins:** pause menu shows dex/coins/items, box swaps party↔box, journal tracks quests, warden progress, legends, nursery and tower board.
- **Visual fixes (v1.2.0):** reduced night critters (fireflies 90→26, butterflies 8→4, birds 3→2, butterflies/birds hide at night); map edges are filled with biome-appropriate terrain (forests around Palmwind/Mosswood, rock/lava crags at Ember, sea/sand at Tidal, snowy pines at Frostpeak, rock walls for caves/indoors) instead of empty gray blocks.

## Project structure

```
index.html
src/
  main.ts                 game loop, modes, world controller, battle orchestration
  audio.ts                region BGM + preloaded/decoded SFX playback with crossfade + procedural WebAudio fallback, separate music/SFX gains
  style.css               UI styling
  i18n.ts                 English / Indonesia / Jawa Suroboyoan localization + t()/tr()
  data/
    species.ts            species, moves, type chart
    maps.ts               tile maps, warps, NPCs, trainers, signs, encounters
    dungeons.ts           Mossy Cave, Ember Mine, Frost Hollow dungeon generators (2 floors each)
    regions.ts            region metadata + palettes
    worldgen.ts           seeded 64x64 region generators (Mosswood, Ember, Tidal, Frostpeak)
  game/
    state.ts              Puki instances, XP/evolution/evolveNow, held items, save/load, dex, box, coins, rematches
    battle.ts             damage, crits, weather boosts, capture, wild generation, XP rewards
    achievements.ts       medal definitions + unlock sync
    quests.ts             side quest definitions + claim rewards
    economy.ts            shared shop prices, coin/XP/relearn constants
    tower.ts              Battle Tower teams, rewards, local top-5 board
  engine/
    models.ts             rounded procedural Pukimon + customizable trainer meshes, shared unit geometries & material cache
    sky.ts                gradient sky dome, stars, drifting clouds
    title-scene.ts        animated 3D title diorama
    world-batch.ts        Instancer (growable InstancedMesh buckets, per-instance colour, free-list), PartSet/adoptModel (instanced animated NPC/wild models via pivot trees)
    world.ts              tile map -> instanced world, pooled point lights, collision, NPC AI & animations
    battle-scene.ts       battle arena scene + animations, shake, particle bursts
    weather.ts            region-themed particle weather system
  ui/
    overlays.ts           title, starter picker, HUD, dialog, menu, shop, journal, box, fishing, world map, touch controls
    battle-ui.ts          battle HUD, banners, portraits, menus, damage numbers, flash
    portraits.ts          procedural SVG species portraits
    icons.ts              inline SVG UI/item icons
    settings.ts           accessibility, key remap, graphics quality persistence
    cinematics.ts         fade-to-black transitions, loading bar, region title cards
    fullscreen.ts         Fullscreen API + webkit fallback helper
    gamepad.ts            standard gamepad polling + spatial UI focus navigation
public/                   PWA manifest, service worker, icon, Fredoka font (OFL)
docs/                     PRD, changelog, workflow, audit, reverse-engineering notes
tests/run.ts              bundled logic/data test suite (npm test)
```

## Public hosting (GitHub Pages)

Live at **https://pukimon.indo.dev**, deployed automatically from `master` by `.github/workflows/pages.yml` (GitHub Actions → GitHub Pages). Custom domain is declared in `public/CNAME`; DNS CNAME at OpenIndo points `pukimon.indo.dev` to `akusopo1945.github.io`.

```bash
npm run build        # verify locally
git add -A && git commit -m "feat: ..."
git push origin master   # triggers deploy
```

See [docs/GITHUB_PAGES.md](docs/GITHUB_PAGES.md) for full setup, verification, rollback, and troubleshooting (and [docs/WORKFLOW.md](docs/WORKFLOW.md) for the development workflow).
