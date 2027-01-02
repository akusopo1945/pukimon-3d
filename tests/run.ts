import fs from 'node:fs';
import * as THREE from 'three';
import path from 'node:path';
import { MAPS, FAST_TRAVEL_SPOTS, getMap, tileAt, BLOCKED } from '../src/data/maps';
import { SPECIES, MOVES, STARTERS, effectiveness } from '../src/data/species';
import { canStand, World } from '../src/engine/world';
import { Instancer, adoptModel } from '../src/engine/world-batch';
import { MOVE_FX, TYPE_FX_COLOR } from '../src/engine/move-fx';
import { buildBike } from '../src/engine/models';
import { buildProceduralCreature, evolutionStage, traitsFor, hashSeed } from '../src/engine/procedural';
import { applyToonLook, toonMat } from '../src/engine/toon';
import { applyPbrLook, applyCloseupStyle } from '../src/engine/pbr';
import { finishTextures, finishTextureCount } from '../src/engine/textures';
import { mat, matKey } from '../src/engine/models';
import {
  newGame, createPuki, saveGame, loadGame, hasBackup, loadBackup, restoreBackup,
  exportPuki, importPuki, importSave, exportSave, slotInfo, pukiFileName, PUKI_FILE_FORMAT,
} from '../src/game/state';
import { calcDamage, battleWeatherForMap, makeWild, tryCapture, applyDamage, xpReward, mapHasEncounters } from '../src/game/battle';
import { SHOP_ITEMS, shopPrice, RELEARN_COST, DAILY_MINIGAME_COINS, WILD_COIN_PER_LEVEL } from '../src/game/economy';
import { towerReward, towerTeam, isTowerBoss, TOWER_BOSS_EVERY } from '../src/game/tower';
import { QUESTS, claimQuests } from '../src/game/quests';
import { journalEntries, guideTravelMap, getTrackedObjective, setTrackedObjective } from '../src/game/guide';
import { canFastTravel, isFastTravelDestination, WORLDMAP_PRICE, RETURN_CHARM_PRICE, RETURN_CHARM_USES } from '../src/game/travel';
import { ACHIEVEMENTS, syncAchievements, achievementCount } from '../src/game/achievements';
import { setLang, t, tr, getLang, loadLang, LANG_LABELS } from '../src/i18n';
import { clockHour, formatClock, dayTimeForHour, daylightFactor, isNightTime, partOfDay } from '../src/game/time';
import { ROOM_STYLES, RECIPES, WEATHER_OPTIONS, CLOCK_PRESETS, ALARM_PRESETS, SLEEP_WAKE_HOUR, INN_COST, INN_REST_HOUR, BERRY_TEA_HEAL, BERRY_TEA_FRIENDSHIP, ENERGY_TART_PP, roomStyle, recipeById } from '../src/game/town';
import { DEFAULT_PAD_BUTTONS, DEFAULT_TOUCH, detectDefaultQuality, exportSettings, importSettings, loadFast, loadPadSettings, loadQuality, loadTouchSettings, normalizeTouchSettings, savePadSettings, saveQuality, saveTouchSettings } from '../src/ui/settings';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => { store.clear(); },
  key: () => null,
  length: 0,
} as Storage;

const assert = (c: unknown, m: string) => { if (!c) throw new Error('FAIL ' + m); };

// --- maps & warps ---
for (const [id, m] of Object.entries(MAPS)) {
  const w = m.rows[0].length;
  assert(m.rows.every((r) => r.length === w), id + ' ragged rows');
  for (const wp of m.warps) {
    assert(!!getMap(wp.to), id + ' warp dest missing ' + wp.to);
    assert(!BLOCKED.has(tileAt(m, wp.x, wp.z)), id + ' warp tile blocked ' + wp.x + ',' + wp.z);
    assert(canStand(getMap(wp.to), wp.toX + 0.5, wp.toZ + 0.5), id + ' warp dest blocked ' + wp.to);
    if (!m.cave && getMap(wp.to).cave) {
      const approach = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dz]) => tileAt(m, wp.x + dx, wp.z + dz) === '=');
      assert(approach, id + ' cave entrance lacks approach path ' + wp.x + ',' + wp.z);
    }
  }
  for (const n of m.npcs) assert(canStand(m, n.x + 0.5, n.z + 0.5), id + ' npc blocked ' + n.id);
  for (const sg of m.signs) {
    const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => canStand(m, sg.x + 0.5 + dx, sg.z + 0.5 + dz));
    assert(adj, id + ' sign unreachable ' + sg.x + ',' + sg.z);
  }
  for (const h of m.hidden ?? []) assert(canStand(m, h.x + 0.5, h.z + 0.5), id + ' hidden blocked');
  for (const e of m.encounters) {
    assert(!!SPECIES[e.species], id + ' bad encounter species ' + e.species);
    assert(e.min <= e.max, id + ' bad encounter range');
  }
  for (const wp of m.warps) assert(!!getMap(wp.to), id + ' missing dest');
}
for (const [id, spot] of Object.entries(FAST_TRAVEL_SPOTS)) {
  assert(!!MAPS[id], 'fast travel missing map ' + id);
  assert(canStand(getMap(id), spot.x + 0.5, spot.z + 0.5), 'fast travel blocked ' + id);
}

// --- dungeons ---
const caveIds = ['mossycave', 'mossycave_b2', 'embermine', 'embermine_b2', 'frosthollow', 'frosthollow_b2'];
for (const id of caveIds) {
  const m = getMap(id);
  assert(m.cave === true, id + ' not cave');
  for (const wp of m.warps) {
    assert(tileAt(m, wp.x, wp.z) === 'D', id + ' warp tile not D');
    assert(canStand(getMap(wp.to), wp.toX + 0.5, wp.toZ + 0.5), id + ' warp dest blocked');
  }
}
for (const id of ['mossycave_b2', 'embermine_b2', 'frosthollow_b2']) {
  assert(tileAt(getMap(id), 21, 17) !== 'D', id + ' has dead-end right door');
}
assert(tileAt(getMap('frosthollow'), 21, 17) === 'D', 'frosthollow right door missing');
assert(!!getMap('frostpeak').warps.find((w) => w.to === 'frosthollow'), 'frostpeak -> frosthollow missing');
assert(canStand(getMap('frostpeak'), 34.5, 54.5), 'frosthollow entrance blocked');
const park = { map: 'town', x: 19.5, z: 5.5, yaw: -1.25 };
assert(canStand(getMap(park.map), park.x, park.z), 'home bike park blocked');

// --- content counts ---
assert(Object.keys(SPECIES).length === 26, 'species count');
assert(Object.keys(MOVES).length === 47, 'moves count');
assert(Object.keys(MAPS).length === 16, 'maps count');
assert(STARTERS.length === 3, 'starters');
for (const p of Object.values(SPECIES)) {
  assert(!!MOVES[p.moves[0]], 'species move missing ' + p.species);
  assert(p.moves.every((m) => !!MOVES[m]), 'species moves missing ' + p.species);
}
for (const id of Object.keys(MOVES)) {
  assert(!!TYPE_FX_COLOR[MOVES[id].type], 'missing fx color ' + id);
}
const validFx = new Set(['projectile', 'salvo', 'beam', 'slash', 'shockwave', 'burst', 'trail', 'ground', 'aura', 'drain', 'multi']);
for (const [id, def] of Object.entries(MOVE_FX)) {
  assert(!!MOVES[id], 'fx unknown move ' + id);
  assert(validFx.has(def.kind), 'bad fx kind ' + id);
}

// --- economy, tower, quests, achievements ---
assert(SHOP_ITEMS.length === 9, 'shop count');
assert(shopPrice('orb') === 100 && shopPrice('bike') === 1500 && shopPrice('band') === 600 && shopPrice('berry') === 80, 'shop prices');
assert(RELEARN_COST === 250 && DAILY_MINIGAME_COINS === 200 && WILD_COIN_PER_LEVEL === 12, 'economy consts');
assert(towerReward(1).coins === 440 && towerReward(5).coins === 1200, 'tower rewards');
assert(isTowerBoss(TOWER_BOSS_EVERY - 1) && !isTowerBoss(0), 'tower boss cadence');
assert(towerTeam(0, 0, () => 0.1).length === 2, 'tower team size');
assert(QUESTS.length === 11, 'quests count');
assert(ACHIEVEMENTS.length === 10, 'achievements count');
const explore = QUESTS.find((q) => q.id === 'explore4')!;
const s0 = newGame('emberkit');
s0.flags['visited_mosswood'] = s0.flags['visited_ember'] = s0.flags['visited_tidal'] = true;
assert(!explore.done(s0), 'explore4 must require frostpeak');
s0.flags['visited_frostpeak'] = true;
assert(explore.done(s0), 'explore4 done with 5 regions');
const frostQuest = QUESTS.find((q) => q.id === 'guardian_frost')!;
assert(!!frostQuest, 'guardian_frost missing');
s0.flags['defeated_warden_frost'] = s0.flags['defeated_hollow_guard'] = true;
assert(frostQuest.done(s0), 'guardian_frost done');
const wardenAch = ACHIEVEMENTS.find((a) => a.id === 'warden_trio')!;
const s1 = newGame('emberkit');
s1.flags['defeated_warden_mosswood'] = s1.flags['defeated_warden_ember'] = s1.flags['defeated_warden_tidal'] = true;
assert(!wardenAch.done(s1), 'warden achievement must require Bora');
s1.flags['defeated_warden_frost'] = true;
assert(wardenAch.done(s1), 'warden achievement done');
const claimed = claimQuests(s0);
assert(claimed.some((c) => c.title === frostQuest.title), 'frost quest claim');
assert(achievementCount(s1) >= 1, 'achievement count');
assert(syncAchievements(s0).length > 0, 'sync achievements');
assert(syncAchievements(s0).length === 0, 'sync achievements idempotent');

// --- state / save / export ---
const s = newGame('emberkit');
s.coins = 777;
s.party[0].nick = 'Tes';
s.flags['has_bike'] = true;
s.bikePark = { ...park };
s.presets = [['u1', 'u2'], ['u3'], [], ['extra']];
const raw = exportPuki(s);
const parsed = JSON.parse(raw);
assert(parsed.format === PUKI_FILE_FORMAT && parsed.version === 1 && parsed.state.coins === 777, 'puki wrapper');
const back = importPuki(raw);
assert(!!back && back.coins === 777 && back.party[0].nick === 'Tes', 'puki roundtrip');
assert(!!back?.bikePark && back.bikePark.map === 'town', 'bikePark roundtrip');
assert(importPuki(JSON.stringify(s))?.coins === 777, 'legacy raw import');
assert(importPuki('not json') === null && importPuki('{}') === null, 'invalid puki rejected');
assert(pukiFileName(2).startsWith('pukimon3d-slot2-') && pukiFileName(2).endsWith('.puki'), 'puki filename');
assert(importSave(JSON.stringify({ ...s, bikePark: { map: 'town', x: 'oops' } })).bikePark === null, 'bad bikePark rejected');
assert(newGame('emberkit', 'male').gender === 'male' && newGame('emberkit').gender === 'female', 'newGame gender');
assert(importSave(JSON.stringify({ ...s, gender: 'male' }))?.gender === 'male', 'gender roundtrip');
assert(importSave(JSON.stringify({ ...s, gender: 'other' }))?.gender === 'female', 'gender normalize fallback');
assert(exportSave(s).length > 0, 'exportSave');
saveGame(s, 2);
const s2 = JSON.parse(JSON.stringify(s)); s2.coins = 999; saveGame(s2, 2);
const s3 = JSON.parse(JSON.stringify(s)); s3.coins = 1234; saveGame(s3, 2);
assert(hasBackup(2), 'backup exists');
assert(loadBackup(2, 1)?.coins === 999 && loadBackup(2, 2)?.coins === 777, 'backup rotation');
assert(slotInfo(2).backup === true, 'slotInfo backup');
const restored = restoreBackup(2);
assert(!!restored && restored.coins === 999 && loadGame(2)?.coins === 999, 'restore backup');
const imported = importSave(JSON.stringify(s));
assert(imported?.presets?.length === 3 && imported.presets[0].length === 2, 'presets normalize');

// --- settings & i18n ---
assert(loadLang() === 'en' && getLang() === 'en', 'default lang');
setLang('id');
assert(t('Continue') === 'Lanjut', 'id translate');
assert(t('Saved to Slot {slot}.', { slot: 2 }) === 'Tersimpan di Slot 2.', 'id interp');
setLang('jv');
assert(getLang() === 'jv', 'set jv');
assert(t('Continue') === 'Lanjut, cak', 'jv translate');
assert(Object.keys(LANG_LABELS).length === 3, 'lang labels');
const j = exportSettings();
assert(j.includes('"lang":"jv"'), 'export lang');
setLang('en');
const cfg = importSettings(j);
assert(!!cfg && cfg.lang === 'jv' && getLang() === 'jv', 'import lang');
assert(importSettings(JSON.stringify({ v: 1, lang: 'xx' }))!.lang === 'en', 'invalid lang fallback');
assert(loadFast() === false, 'settings defaults');
assert(loadPadSettings().deadzone === 0.22 && loadPadSettings().buttons.confirm === 0 && loadPadSettings().controller === -1, 'pad defaults');
savePadSettings({ deadzone: 0.4, controller: 2, rumble: false, buttons: { ...DEFAULT_PAD_BUTTONS, confirm: 3 } });
const jp = exportSettings();
assert(jp.includes('"controller":2'), 'export pad');
const cfgp = importSettings(jp);
assert(!!cfgp && cfgp.pad.deadzone === 0.4 && cfgp.pad.buttons.confirm === 3 && cfgp.pad.rumble === false, 'import pad');
savePadSettings({ ...loadPadSettings(), deadzone: 0.22, controller: -1, rumble: true, buttons: { ...DEFAULT_PAD_BUTTONS } });
setLang('en');
// --- touch settings ---
const tDef = normalizeTouchSettings(null);
assert(tDef.opacity === DEFAULT_TOUCH.opacity && tDef.size === 'normal' && tDef.hudText === 'normal' && tDef.vibrate === true, 'touch defaults');
assert(normalizeTouchSettings({ opacity: 0.01 }).opacity === 0.25 && normalizeTouchSettings({ opacity: 9 }).opacity === 1, 'touch opacity clamp');
assert(normalizeTouchSettings({ size: 'huge' as never, hudText: 'x' as never }).size === 'normal', 'touch size fallback');
assert(normalizeTouchSettings({ opacity: 0.5, size: 'large', hudText: 'compact', vibrate: false }).hudText === 'compact', 'touch normalize keep');
// v2.13.0 joystick: floating default, sensitivity/deadzone clamps, anchor clamps, lefty flag.
assert(tDef.joyMode === 'floating' && tDef.joySensitivity === 1 && tDef.joyDeadzone === 0.12 && tDef.joyX === 0.2 && tDef.joyY === 0.14 && tDef.lefty === false, 'joystick defaults');
assert(normalizeTouchSettings({ joyMode: 'weird' as never }).joyMode === 'floating' && normalizeTouchSettings({ joyMode: 'fixed' }).joyMode === 'fixed', 'joystick mode fallback');
assert(normalizeTouchSettings({ joySensitivity: 0.1 }).joySensitivity === 0.6 && normalizeTouchSettings({ joySensitivity: 9 }).joySensitivity === 1.4, 'sensitivity clamp');
assert(normalizeTouchSettings({ joyDeadzone: 0.01 }).joyDeadzone === 0.05 && normalizeTouchSettings({ joyDeadzone: 0.9 }).joyDeadzone === 0.3, 'deadzone clamp');
assert(normalizeTouchSettings({ joyX: -3, joyY: 5 }).joyX === 0.08 && normalizeTouchSettings({ joyX: -3, joyY: 5 }).joyY === 0.92, 'joystick anchor clamp');
assert(normalizeTouchSettings({ lefty: 'yes' as never }).lefty === false && normalizeTouchSettings({ lefty: true }).lefty === true, 'lefty flag');
assert(['low', 'medium', 'high'].includes(detectDefaultQuality()), 'default quality detection');
saveQuality('high');
assert(loadQuality() === detectDefaultQuality(), 'auto-saved quality falls back to the detected tier');
saveQuality('medium', true);
assert(loadQuality() === 'medium', 'explicit quality choice is kept');
store.delete('pukimon3d_gfx_user');
store.set('pukimon3d_gfx', 'low');
assert(loadQuality() === 'low', 'stored low quality is kept without marker');
saveQuality('high', true);
saveTouchSettings({ opacity: 0.55, size: 'large', hudText: 'compact', vibrate: false, joyMode: 'fixed', joySensitivity: 1.2, joyDeadzone: 0.2, joyX: 0.7, joyY: 0.4, lefty: true });
const tLoaded = loadTouchSettings();
assert(tLoaded.opacity === 0.55 && tLoaded.size === 'large' && tLoaded.hudText === 'compact' && tLoaded.vibrate === false, 'touch load roundtrip');
assert(tLoaded.joyMode === 'fixed' && tLoaded.joySensitivity === 1.2 && tLoaded.joyDeadzone === 0.2 && tLoaded.joyX === 0.7 && tLoaded.joyY === 0.4 && tLoaded.lefty === true, 'joystick load roundtrip');
assert(exportSettings().includes('"touch"') && exportSettings().includes('"joyMode"'), 'export includes touch');
const tImp = importSettings(JSON.stringify({ v: 2, touch: { opacity: 0.4, size: 'small', hudText: 'large', vibrate: false, joyMode: 'fixed', joySensitivity: 0.8, joyDeadzone: 0.25, joyX: 0.3, joyY: 0.5, lefty: true } }));
assert(!!tImp && tImp.touch.opacity === 0.4 && tImp.touch.size === 'small' && tImp.touch.hudText === 'large' && tImp.touch.vibrate === false, 'import touch');
assert(!!tImp && tImp.touch.joyMode === 'fixed' && tImp.touch.joySensitivity === 0.8 && tImp.touch.joyDeadzone === 0.25 && tImp.touch.joyX === 0.3 && tImp.touch.joyY === 0.5 && tImp.touch.lefty === true, 'import joystick');
const tOld = importSettings(JSON.stringify({ v: 2, touch: { opacity: 0.4, size: 'small', hudText: 'large', vibrate: false } }));
assert(!!tOld && tOld.touch.joyMode === 'floating' && tOld.touch.joyX === 0.2 && tOld.touch.lefty === false, 'old touch payload falls back to joystick defaults');
assert(importSettings(JSON.stringify({ v: 2, touch: { opacity: 'x', size: 'nope' } }))!.touch.size === 'normal', 'import bad touch fallback');
saveTouchSettings(DEFAULT_TOUCH);

const strings = new Set<string>();
for (const m of Object.values(MAPS)) {
  for (const n of m.npcs) {
    for (const l of [...(n.dialog ?? []), ...(n.dialogAfter ?? [])]) strings.add(l);
    if (!['Ranger Tobi', 'Tower Ace Vex', 'Warden Fern', 'Warden Ignis', 'Warden Coral', 'Warden Bora'].includes(n.name)) strings.add(n.name);
  }
  for (const sg of m.signs) strings.add(sg.text);
}
for (const q of QUESTS) { strings.add(q.title); strings.add(q.desc); }
for (const a of ACHIEVEMENTS) { strings.add(a.title); strings.add(a.desc); }
const extraKeys = ['Fullscreen', 'Exit Fullscreen', 'Move', 'Gamepad connected — touch controls hidden.', 'Copy your save JSON:', 'Paste save JSON:', 'Copy your settings JSON:', 'Paste settings JSON:', 'Five Corners', 'Visit all five regions.', 'Guardian of Frostpeak', 'Defeat Warden Bora and Hollow Guard Soren.', 'Warden Quartet', 'Defeat all four region Wardens.', 'CRITICAL!', 'SUPER EFFECTIVE!', 'NOT VERY EFFECTIVE...', 'STURDY!', '{n} HIT KO!', 'DRAINED HP!', 'BURN!', 'POISON!', 'PARALYZED!', 'ASLEEP!', 'WEATHER BOOST!', 'CLUTCH!', 'FIRST!', 'Daily win! +200 coins, +2 Berries', 'It costs 250 coins per lesson.', 'Need {n} coins for a lesson.', 'Confirm / Interact', 'Back / Bag', 'Special / Fish', 'Gamepad', 'Controller', 'Rumble', 'Deadzone', 'Auto (first connected)', 'Controller {n}', 'Copy', 'Paste', 'Done', 'Copied!', 'Copy failed — select the text and copy manually.', 'Clipboard unavailable — paste manually.', '3D graphics unavailable', 'WebGL could not start. Close other 3D tabs or extensions that block WebGL, then reload.', 'Reload', 'Graphics context lost — restoring...', 'Graphics restored.', 'Unlocked', 'Locked', 'Cosmetic Propeller Hat', 'Equipped on your trainer.', 'Unlocked! Put it on for maximum silliness.', 'Unlock 3 medals to earn the hat.', 'Take Off', 'Wear Hat', 'Choose your trainer', 'Play as Loki or Ush. You can change outfit colors later in the menu.', 'Female', 'Male', 'Silver hair · amber eyes · red Meadow cap', 'Short dark hair · blue trainer cap · navy pants', 'Canonical Loki look', 'Matching trainer', 'Quick', 'Display', 'Keys', 'Keyboard', 'General', 'Data', 'Press SPACE or click anywhere to continue', '[E] Enter {name}', '[E] Exit to {name}', 'World Map', 'Unlocks Fast Travel to visited regions. Caves stay walk-only.', 'Return Charm', '3 uses: return to Palmwind Town from anywhere.', 'Not visited', 'Buy World Map at Shopkeeper Mira ({price} coins) to unlock Fast Travel.', 'Caves and underground floors are walk-only.', 'Fast Travel unlocked! Open the map with TAB.', 'Return Charm ready! Use it from the TAB map.', 'Preview', 'Enter', 'Enter: {name}', 'Show Current', 'Arrival', 'Select a destination to preview, then press Enter to travel.', 'Select a visited destination to preview its map.', '(claimed)', 'Active Guide', 'At the Ember Ridge junction, take the north-east branch.', 'Awaken Cindrake first.', 'Awaken Verdantle first.', 'Battle Tower best streak: {n}', 'Catch a Spark-type Sparkit in tall grass on Route 29 or Ember Ridge.', 'Catch {n} Pukimon', 'Caught so far: {n}', 'Cave', 'Challenge Warden Bora at the peak.', 'Challenge Warden Coral there.', 'Challenge Warden Ignis at the end of the branch.', 'Choose Emberkit, Tidepup or Leafling.', 'Claim rewards from Quest Clerk Rani in Palmwind Town.', 'Collect 3 hidden sparkles', 'Cross Route 29 into Mosswood.', 'Deep Warden Cinder', 'Deep Warden Mire', 'Deep Warden Rime', 'Defeat Cave Keeper Burl in Mossy Cave and Mine Boss Druk in Ember Mine.', 'Defeat Deep Warden Cinder', 'Defeat Deep Warden Mire', 'Defeat Deep Warden Rime', 'Defeat Deep Wardens Mire, Cinder and Rime on the three lower cave floors.', 'Defeat Warden Bora in Frostpeak and Hollow Guard Soren in Frost Hollow.', 'Defeat Warden Bora of Frostpeak', 'Defeat Warden Coral after Cindrake, then visit Tidal Shrine.', 'Defeat Warden Coral and catch any Water-type Pukimon.', 'Defeat Warden Coral of Tidal Shore', 'Defeat Warden Coral, then visit Tidal Shrine.', 'Defeat Warden Fern and Cave Keeper Burl in Mossy Cave.', 'Defeat Warden Fern and Mossy Cave keeper, then visit Moss Shrine.', 'Defeat Warden Fern in Mosswood and Cave Keeper Burl in Mossy Cave.', 'Defeat Warden Fern of Mosswood', 'Defeat Warden Ignis and Ember Mine keeper after Verdantle, then visit Ember Shrine.', 'Defeat Warden Ignis and Mine Boss Druk in Ember Mine.', 'Defeat Warden Ignis in Ember Ridge and Mine Boss Druk in Ember Mine.', 'Defeat Warden Ignis of Ember Ridge', 'Ember Mine', 'Ember Mine — Lower Floor', 'Endless mode — boss every 5 rounds. Local board: {board}', 'Enter Your Home from Palmwind Town.', 'Find her clearing east of the forest path.', 'Find her near the frozen peak path.', 'Follow the east gate from Mosswood.', 'Follow the main Mosswood path north to the junction.', 'Found so far: {n}', 'From Ember Ridge, follow the south path to Tidal Shore.', 'From Ember Ridge, take the west branch to Ember Mine, then the east door to the lower floor.', 'From Frostpeak, take the south branch to Frost Hollow, then the east door to the lower floor.', 'From Mosswood, take the south branch to Mossy Cave, then the east door to the lower floor.', 'From Tidal Shore, take the east gate to Frostpeak.', 'From the Frostpeak entrance, follow the north-east path.', 'From the Tidal Shore entrance, head east along the shore to the pier.', 'Frost Hollow', 'Frost Hollow — Lower Floor', 'Harvest berries at home', 'Head east from Tidal Shore.', 'Head north from Palmwind Town.', 'Head north to face {warden}.', 'Home', 'In Mosswood, take the east gate to Ember Ridge.', 'In Your Home, plant a berry in a garden plot.', 'In {region}, follow the sign to {cave} and press E at the entrance.', 'Inside the cave, press E at the glowing east door to descend to the lower floor.', 'Leave Palmwind Town through the north gate.', 'Leave two Pukimon with Breeder Nia in Your Home, walk around, then return.', 'Leave two Pukimon with Breeder Nia, walk around, then return for the egg.', 'Legend: Abyssaur', 'Legend: Cindrake', 'Legend: Verdantle', 'Look for white ✦ sparkles on each map and press E to inspect.', 'Main', 'Mossy Cave', 'Mossy Cave — Lower Floor', 'Near the pier on the beach.', 'North-east branch of the ridge path.', 'Nursery: hatch an egg', 'Objective', 'One sparkle hides near the east side of Palmwind Town.', 'Palmwind Town', 'Pick a starter Pukimon', 'Pick your starter when starting a new game.', 'Plant, water, then harvest a garden plot in Your Home.', 'Puki Center', 'Route 29', 'Show on Map', 'Side Quests', 'South from Ember Ridge, or south from Stillwater Pond.', 'Stand beside water in Tidal Shore or Stillwater Pond and press the Fish button.', 'Stillwater Pond', 'Stop Tracking', 'Take the east branch to the clearing and challenge Warden Fern.', 'Talk to Aide Jono in the Puki Center for free Puki Orbs.', 'Talk to Game Host Pip in Palmwind Town and win one round.', 'Talk to Game Host Pip in Palmwind Town.', 'Talk to Tower Ace Vex in Palmwind Town and win 3 straight battles.', 'Talk to Tower Ace Vex in Palmwind Town.', 'Track', 'Track any objective to see step-by-step directions and a map marker.', 'Tracking', 'Visit Ember Ridge', 'Visit Ember Shrine in Ember Ridge.', 'Visit Frostpeak', 'Visit Moss Shrine in Mosswood.', 'Visit Mosswood', 'Visit Palmwind, Mosswood, Ember Ridge, Tidal Shore and Frostpeak.', 'Visit Tidal Shore', 'Walk through tall grass on Route 29 and catch 2 wild Pukimon.', 'Walk through tall grass to meet wild Pukimon.', 'Water it, then harvest once grown.', 'Weaken it, then throw a Puki Orb from your bag.', 'Win 3 straight battles with no healing between rounds.', 'Win a daily minigame'];
for (const k of extraKeys) strings.add(k);
const townKeys = [
  'Day {n}',
  'A new morning in Palmwind',
  'Your Pukimon are fully rested!',
  'Town Clock',
  'Wind the great clock to any hour. The sky, street lamps and townsfolk follow the time of day.',
  'Hour',
  'Set time',
  'Morning',
  'Noon',
  'Dusk',
  'Midnight',
  'Alarm Clock',
  'Off',
  'The alarm rings with a toast when the town clock reaches the chosen hour.',
  'Turn Off',
  'Home Kitchen',
  'Berries',
  '{n} Berries',
  'Cook',
  'Cook snacks from your Berries. Effects apply to the whole party right away.',
  'Berry Tea',
  'Energy Tart',
  'Heals 40 HP and adds +5 friendship to the whole party.',
  'Restores 10 PP to every move of the whole party.',
  'Room Style',
  'Change the colors of your walls, floor, bed and curtains. Bought styles stay unlocked.',
  'Use',
  'Current',
  'Meadow',
  'Sunset',
  'Ocean',
  'Starry',
  'Fresh green quilt with sunny cream walls.',
  'Warm orange quilt with peach walls and gold trim.',
  'Cool blue quilt with sea-breeze walls.',
  'Dreamy violet quilt with night-sky walls.',
  'Quest Board',
  'ready to claim',
  'Side quests posted for Palmwind adventurers. Claim rewards from Quest Clerk Rani in the town square.',
  'Claimed',
  'Ready to claim',
  'In progress',
  'Trophy Wall',
  'Day',
  'Battles fought',
  'Pukimon caught',
  'Species caught',
  'Tower best streak',
  'Side quests claimed',
  'Weather Vane',
  'Turn the vane to change the weather in the wild. Auto follows each region.',
  'Auto (by region)',
  'Clear',
  'Rain',
  'Snow',
  '[E] Sleep until morning',
  '[E] Cook with Berries',
  '[E] Change room style',
  '[E] Set alarm',
  '[E] Read quest board',
  '[E] View trophy wall',
  '[E] Set weather',
  '[E] Rest at the inn ({n} coins)',
  '[E] Set the clock',
  'Time set to {time}.',
  'Alarm turned off.',
  'Alarm set for {time}.',
  'Weather set to {name}.',
  'Auto',
  'Not enough coins.',
  'Room style: {name}',
  'Not enough Berries.',
  'Everyone is already at full HP.',
  'Berry Tea! The party healed and grew closer.',
  'Everyone is already at full PP.',
  'Energy Tart! The party recovered PP.',
  'Good morning! Day {n} begins.',
  'Need {n} coins to rest at the inn.',
  'Rested at the inn! Your Pukimon are healed and the clock now reads {time}.',
  'Alarm! It is {time}.',
];
for (const k of townKeys) strings.add(k);
const detailKeys = [
  'Pukimon Details',
  'Stats',
  'Attack',
  'Defense',
  'Speed',
  'Friendship',
  'Ability',
  'Held Item',
  'Moves',
  'No held item.',
  'Set as Lead',
  'Lead swapped to {name}.',
  'Previous Pukimon',
  'Next Pukimon',
  'Bond bonus active: +10% damage dealt, −10% damage taken.',
  'XP to next level: {n}',
  'Inspect {name}',
];
for (const k of detailKeys) strings.add(k);
const touchKeys = [
  'Touch',
  'Touch Controls',
  'Button opacity',
  'Button size',
  'HUD text size',
  'Compact',
  'Small',
  'Normal',
  'Large',
  'Vibration',
  'Short buzz when pressing touch buttons',
  'Run',
  'Joystick mode',
  'Floating',
  'Fixed',
  'Sensitivity',
  'Left-handed',
  'Swap joystick and buttons sides',
  'Drag the joystick to move it',
  'Reset',
];
for (const k of touchKeys) strings.add(k);
for (const lang of ['id', 'jv'] as const) {
  setLang(lang);
  const missing = [...strings].filter((x) => !['Berry', 'Power Band', 'Guard Shell', 'RECOIL!', 'Normal'].includes(x) && t(x) === x);
  assert(missing.length === 0, lang + ' untranslated: ' + missing.join(' | '));
}
assert(tr('Your Pukimon are fully healed!') !== 'Your Pukimon are fully healed!', 'tr translates');
assert(tr('unknown raw text') === 'unknown raw text', 'tr fallback');
setLang('en');

// --- battle logic ---
for (const id of Object.keys(SPECIES)) {
  const p = createPuki(id, 10);
  assert(p.moves.length > 0 && p.moves.every((m) => !!MOVES[m]), 'bad moves for ' + id);
  assert(p.hp === p.maxHp && p.friendship === 70, 'puki init ' + id);
}
const fire = createPuki('emberkit', 10);
const grass = createPuki('leafling', 10);
const dmgNormal = calcDamage(fire, grass, 'cinder', () => 0.5).dmg;
fire.friendship = 200;
const dmgBond = calcDamage(fire, grass, 'cinder', () => 0.5).dmg;
assert(dmgBond > dmgNormal, 'friendship attack bond');
grass.friendship = 200;
const dmgBondDef = calcDamage(fire, grass, 'cinder', () => 0.5).dmg;
assert(dmgBondDef < dmgBond, 'friendship defense bond');
assert(effectiveness('fire', 'grass') === 2 && effectiveness('water', 'fire') === 2, 'type chart');
const snow = createPuki('frostkit', 10);
const ember = createPuki('emberkit', 10);
const snowDmg = calcDamage(snow, ember, 'frostfang', () => 0.1, 'snow').dmg;
const clearDmg = calcDamage(snow, ember, 'frostfang', () => 0.1, 'clear').dmg;
assert(snowDmg > clearDmg, 'snow weather boost');
assert(battleWeatherForMap('frostpeak').weather === 'snow' && battleWeatherForMap('town').weather === 'clear', 'weather maps');
const sturdyMon = createPuki('pebblo', 10);
sturdyMon.hp = sturdyMon.maxHp;
assert(applyDamage(sturdyMon, 9999).sturdy && sturdyMon.hp === 1, 'sturdy');
const weak = { ...createPuki('wispurr', 5), hp: 1 };
assert(tryCapture(weak, 1, () => 0.01) && !tryCapture({ ...weak, hp: weak.maxHp }, 1, () => 0.99), 'capture bounds');
assert(mapHasEncounters('route') && !mapHasEncounters('center'), 'encounter maps');
for (let i = 0; i < 20; i++) assert(!!SPECIES[makeWild('mosswood', () => 0.5, true).species], 'night wild');
assert(xpReward(grass) > 0, 'xp reward');
const bike = buildBike();
assert((bike.userData.wheels as unknown[]).length === 2 && !!bike.userData.crank, 'bike parts');

// --- Guided Journal ---
const gState = newGame('emberkit', 'female');
gState.flags['visited_map_ember'] = true;
gState.flags['visited_map_embermine'] = true;
gState.flags['has_worldmap'] = true;
const gEntries = journalEntries(gState);
assert(gEntries.length === 34, 'journal entries count');
assert(gEntries.every((e) => e.guide.steps.length > 0), 'journal guide steps');
const cinder = gEntries.find((e) => e.id === 'deep_ember')!;
assert(cinder.guide.mapId === 'embermine_b2' && cinder.guide.x === 19 && cinder.guide.z === 5, 'cinder objective');
assert(guideTravelMap(cinder, gState) === 'ember', 'cinder travel target');
gState.flags['visited_map_embermine_b2'] = true;
assert(guideTravelMap(cinder, gState) === 'ember', 'caves never teleportable');
setTrackedObjective('deep_ember');
assert(getTrackedObjective() === 'deep_ember', 'tracked objective');
setTrackedObjective(null);
assert(getTrackedObjective() === null, 'untrack objective');

// --- Purchased Fast Travel ---
assert(shopPrice('worldmap') === 38888 && shopPrice('returncharm') === 5000, 'travel shop prices');
assert(WORLDMAP_PRICE === 38888 && RETURN_CHARM_PRICE === 5000 && RETURN_CHARM_USES === 3, 'travel constants');
const tState = newGame('emberkit', 'female');
tState.flags['visited_map_town'] = true;
tState.flags['visited_map_mosswood'] = true;
tState.flags['visited_map_ember'] = true;
assert(!canFastTravel('mosswood', tState), 'worldmap purchase required');
tState.flags['has_worldmap'] = true;
assert(canFastTravel('mosswood', tState) && canFastTravel('town', tState), 'region travel unlocked');
assert(!canFastTravel('route', tState) && !canFastTravel('embermine_b2', tState), 'basic and cave walk-only');
assert(!isFastTravelDestination('pond') && !isFastTravelDestination('frosthollow'), 'travel destination rules');
assert(guideTravelMap(journalEntries(tState).find((e) => e.id === 'deep_ember')!, tState) === 'ember', 'journal cave travel targets region');
tState.returnCharges = 3;
assert(saveGame(tState, 1) && (loadGame(1)?.returnCharges ?? -1) === 3, 'return charges persist');

// --- Palmwind Town v2.10.0: clock, hall, home props, town systems ---
assert(clockHour(0) === 6 && clockHour(0.25) === 12 && clockHour(0.5) === 18 && clockHour(0.75) === 0, 'clockHour anchors');
assert(formatClock(0) === '06:00' && formatClock(0.25) === '12:00' && formatClock(0.5) === '18:00' && formatClock(0.75) === '00:00', 'formatClock anchors');
for (const h of [0, 6, 7, 12, 18, 21, 23]) assert(Math.abs(clockHour(dayTimeForHour(h)) - h) < 1e-9, 'dayTimeForHour roundtrip ' + h);
assert(Math.abs(daylightFactor(0.25) - 1) < 1e-9 && Math.abs(daylightFactor(0.75)) < 1e-9, 'daylightFactor anchors');
assert(!isNightTime(0.25) && isNightTime(0.75) && isNightTime(dayTimeForHour(0)) && isNightTime(dayTimeForHour(23)), 'isNightTime');
assert(partOfDay(dayTimeForHour(6)) === 'morning' && partOfDay(dayTimeForHour(12)) === 'day' && partOfDay(dayTimeForHour(18)) === 'evening' && partOfDay(dayTimeForHour(0)) === 'night', 'partOfDay');
assert(ROOM_STYLES.length === 4 && ROOM_STYLES[0].price === 0 && ROOM_STYLES[1].price === 400 && ROOM_STYLES[2].price === 700 && ROOM_STYLES[3].price === 1000, 'room styles');
assert(roomStyle(99).id === 0 && roomStyle(2).name === 'Ocean', 'roomStyle fallback');
assert(RECIPES.length === 2 && recipeById('tea').berries === 2 && recipeById('tart').berries === 3 && recipeById('nope' as never).id === 'tea', 'recipes');
assert(BERRY_TEA_HEAL === 40 && BERRY_TEA_FRIENDSHIP === 5 && ENERGY_TART_PP === 10, 'recipe consts');
assert(SLEEP_WAKE_HOUR === 6 && INN_COST === 40 && INN_REST_HOUR === 21, 'town consts');
assert(CLOCK_PRESETS.length === 4 && ALARM_PRESETS.includes(6) && WEATHER_OPTIONS.length === 4 && WEATHER_OPTIONS[0].id === 'auto', 'town presets');
const hallMap = getMap('hall');
assert(hallMap.props?.length === 5 && hallMap.npcs.some((n) => n.kind === 'clock'), 'hall content');
assert(getMap('town').warps.some((w) => w.to === 'hall' && w.x === 5 && w.z === 4), 'town hall warp');
assert(getMap('town').warps.some((w) => w.to === 'home' && w.x === 17 && w.z === 4), 'town home warp');
assert(getMap('town').warps.filter((w) => w.to === 'center').length === 1, 'single puki center');
assert(getMap('town').nightSpots?.elder?.x === 4 && getMap('town').nightSpots?.ranger?.x === 19 && getMap('town').nightSpots?.kid?.x === 11, 'town night spots');
assert(['bed', 'alarm', 'kitchen', 'wardrobe'].every((k) => getMap('home').props?.some((p) => p.kind === k)), 'home props');
assert(['board', 'trophy', 'clock', 'vane', 'inn'].every((k) => hallMap.props?.some((p) => p.kind === k)), 'hall props');
for (const m of [getMap('home'), hallMap]) {
  for (const pr of m.props ?? []) assert(canStand(m, pr.x + 0.5, pr.z + 0.5), m.id + ' prop on blocked tile ' + pr.id);
}
const sDef = newGame('emberkit');
assert(sDef.dayCount === 1 && sDef.lastMinigameDay === 0 && sDef.weather === 'auto' && sDef.alarm === null && sDef.roomStyle === 0, 'town state defaults');
const sNorm = importSave(JSON.stringify({ ...sDef, dayCount: -5, weather: 'lava', alarm: 99, roomStyle: 42, lastMinigameDay: -3 }));
assert(sNorm?.dayCount === 1 && sNorm.weather === 'auto' && sNorm.alarm === null && sNorm.roomStyle === 0 && sNorm.lastMinigameDay === 0, 'town state normalize');
const sNorm2 = importSave(JSON.stringify({ ...sDef, dayCount: 7, weather: 'rain', alarm: 6, roomStyle: 2, lastMinigameDay: 7 }));
assert(sNorm2?.dayCount === 7 && sNorm2.weather === 'rain' && sNorm2.alarm === 6 && sNorm2.roomStyle === 2 && sNorm2.lastMinigameDay === 7, 'town state roundtrip');

// --- PWA assets ---
const pngInfo = (file: string) => {
  const buf = fs.readFileSync(path.resolve(file));
  assert(buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a', file + ' not png');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
};
assert(pngInfo('public/icon-192.png').w === 192 && pngInfo('public/icon-192.png').h === 192, 'icon 192');
assert(pngInfo('public/icon-512.png').w === 512 && pngInfo('public/icon-512.png').h === 512, 'icon 512');
assert(pngInfo('public/icon-maskable-512.png').w === 512, 'icon maskable');
const manifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.webmanifest'), 'utf8'));
const icons = manifest.icons as { src: string; sizes: string; purpose?: string }[];
assert(icons.some((i) => i.sizes === '192x192' && i.src.includes('icon-192.png')), 'manifest 192');
assert(icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'manifest maskable');
for (const i of icons) {
  if (i.src.endsWith('.png')) assert(fs.existsSync(path.resolve('public', i.src.replace('./', ''))), 'manifest icon missing ' + i.src);
}
const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
assert(html.includes('apple-touch-icon" href="./icon-192.png"'), 'apple touch icon png');
const sw = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
assert(sw.includes('./icon-192.png') && sw.includes('./icon-maskable-512.png'), 'sw precache icons');

// --- v2.14.0 performance pass: instancing buckets, pooled lights & free-list slots ---
const townWorld = new World('town');
townWorld.buildSync();
const townCounts = townWorld.inst.counts();
assert(townCounts.buckets > 0 && townCounts.buckets <= 40, 'town instanced buckets: ' + townCounts.buckets);
assert(townCounts.instances > 2500, 'town instanced parts: ' + townCounts.instances);
let townMeshes = 0;
townWorld.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) townMeshes++; });
assert(townMeshes <= 40, 'town draw calls: ' + townMeshes);
assert((townWorld as unknown as { lightSites: unknown[] }).lightSites.length >= 12, 'town light sites registered');
townWorld.setLightBudget(2);
assert(townWorld.activeLights() <= 2, 'point light budget respected');
townWorld.update(1 / 60, true, 12.5, 16, { outfit: 1 });
assert(townWorld.activeLights() <= 2, 'point light budget respected after focus');
// Adopted NPC root-level parts must inherit the model root's position / rotation / scale.
const rt = (townWorld as unknown as { npcRuntimes: { x: number; z: number; ps: { parts: { ref: { b: number; i: number }; pivot: unknown }[] } }[] }).npcRuntimes[0];
const rootPart = rt.ps.parts.find((p) => p.pivot === null);
assert(!!rootPart, 'NPC has root-level parts');
const rp = rootPart!.ref;
const rMat = townWorld.inst.buckets[rp.b].mesh.instanceMatrix.array as Float32Array;
const rx = rMat[rp.i * 16 + 12];
const rz = rMat[rp.i * 16 + 14];
assert(Math.hypot(rx - rt.x, rz - rt.z) < 1.5, 'NPC root part follows NPC position: ' + rx.toFixed(2) + ',' + rz.toFixed(2) + ' vs ' + rt.x + ',' + rt.z);
townWorld.dispose();

const inst = new Instancer(new THREE.Group());
const geo = new THREE.BoxGeometry(1, 1, 1);
const srcMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
const a = inst.alloc(geo, srcMat, true, true);
const b = inst.alloc(geo, srcMat, true, true);
const tpl = inst.buckets[a.b].material as THREE.MeshStandardMaterial;
assert(a.b === b.b && a.i !== b.i && tpl.color.getHex() === 0xffffff, 'same geometry/material share one white bucket');
inst.setMatrix(a.b, a.i, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0xff0000);
inst.setMatrix(b.b, b.i, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0x00ff00);
inst.release(a.b, a.i);
const c = inst.alloc(geo, srcMat, true, true);
assert(c.b === b.b && c.i === a.i, 'released slot reused from free list');
inst.dispose();

// --- procedural anatomy grammar ---
const partCount = (g: THREE.Group): number => {
  let n = 0;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.part) n++; });
  return n;
};
const partSignature = (g: THREE.Group): string => {
  const xs: string[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.userData.part) xs.push(`${m.geometry.type}:${m.position.x.toFixed(3)},${m.position.y.toFixed(3)},${m.position.z.toFixed(3)}`);
  });
  return xs.join('|');
};
assert(hashSeed('emberkit') === hashSeed('emberkit') && hashSeed('emberkit') !== hashSeed('tidepup'), 'stable species hash');
assert(evolutionStage('emberkit') === 0 && evolutionStage('blazefang') === 1 && evolutionStage('flamemane') === 1 && evolutionStage('cindrake') === 0, 'evolution stages');
assert(traitsFor(SPECIES.blazefang).crestCount > traitsFor(SPECIES.emberkit).crestCount, 'evolved forms gain crest detail');
for (const id of Object.keys(SPECIES)) {
  const g = buildProceduralCreature(id);
  assert(partCount(g) >= 18, id + ' has procedural parts');
  assert((g.userData.eyes as THREE.Group[]).length === 2, id + ' eyes contract');
  assert((g.userData.ears as THREE.Group[]).length === 2, id + ' ears contract');
  assert(!!g.userData.tail, id + ' tail contract');
  let untagged = 0;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.part) untagged++; });
  assert(untagged === 0, id + ' all meshes are instancer-compatible tagged parts');
}
const pa = buildProceduralCreature('emberkit', false, 'alpha');
const pb = buildProceduralCreature('emberkit', false, 'alpha');
const pc = buildProceduralCreature('emberkit', false, 'beta');
assert(partSignature(pa) === partSignature(pb), 'same seed reproduces identical anatomy');
assert(partSignature(pa) !== partSignature(pc), 'different individuals vary procedurally');
assert(partCount(buildProceduralCreature('emberkit', true, 'alpha')) > partCount(pa), 'shiny adds sparkle parts');
const pInst = new Instancer(new THREE.Group());
const pGroup = new THREE.Group();
pGroup.position.set(3, 0, -2);
const adopted = adoptModel(pInst, pGroup, pa);
adopted.ps.flush(pInst);
const bSet = new Set(adopted.ps.parts.map((p) => p.ref.b));
assert(bSet.size <= 10, 'procedural creature stays within a small instancing bucket budget: ' + bSet.size);
const first = adopted.ps.parts[0].ref;
const pm = pInst.buckets[first.b].mesh.instanceMatrix.array as Float32Array;
assert(Math.hypot(pm[first.i * 16 + 12] - 3, pm[first.i * 16 + 14] + 2) < 1.5, 'procedural root parts follow model root');
pInst.dispose();

// --- cel shading & living anatomy ---
assert(!!pa.userData.crest && !!pa.userData.sparkles, 'crest and sparkle pivots exist');
const tMat = toonMat(0xff7a3d);
assert(tMat.isMeshToonMaterial && tMat.gradientMap?.magFilter === THREE.NearestFilter, '3-band toon gradient uses nearest filter');
const toonTarget = buildProceduralCreature('blazefang', true, 'toon-test');
const beforeParts = partCount(toonTarget);
applyToonLook(toonTarget);
let shells = 0;
let toonMeshes = 0;
toonTarget.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh && m.userData.outline) shells++;
  else if (m.isMesh && (m.material as THREE.Material).type === 'MeshToonMaterial') toonMeshes++;
});
assert(shells > 8 && toonMeshes > 8, 'toon shading and inverted hull outlines applied');
assert(partCount(toonTarget) === beforeParts, 'outline shells are not batchable parts');

// --- PBR materials & procedural textures ---
const skinTex = finishTextures('skin')!;
const furTex = finishTextures('fur')!;
assert(!!skinTex && !!skinTex.normal && !!skinTex.roughness, 'procedural skin normal + roughness maps');
assert(skinTex.normal.userData.texKey === 'skin:normal' && skinTex.roughness.userData.texKey === 'skin:rough', 'texture keys are stable');
assert(skinTex.normal === finishTextures('skin')!.normal, 'procedural textures are cached');
assert(finishTextureCount() >= 2, 'multiple procedural finishes generated');
const pbrSkin = mat(0xff8844, { finish: 'skin' });
const pbrFur = mat(0xff8844, { finish: 'fur' });
assert(!!pbrSkin.normalMap && !!pbrSkin.roughnessMap, 'standard materials carry procedural maps');
assert(matKey(pbrSkin) !== matKey(pbrFur), 'finish textures separate instancing buckets');
const furry = buildProceduralCreature('wispurr', false, 'fur-check');
assert(traitsFor(SPECIES.wispurr, 'fur-check').furry, 'furry trait is deterministic');
let glossy = 0;
let furParts = 0;
furry.traverse((o) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || !m.userData.part) return;
  const fin = (m.material as THREE.MeshStandardMaterial).userData.finish;
  if (fin === 'polish') glossy++;
  if (fin === 'fur') furParts++;
});
assert(glossy >= 8 && furParts > 12, 'eyes use glossy finish and furry creatures have fur-textured parts + tufts');
const pbrTarget = buildProceduralCreature('blazefang', true, 'pbr-test');
applyPbrLook(pbrTarget);
let physical = 0;
let clearcoat = 0;
pbrTarget.traverse((o) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || m.userData.outline) return;
  const p = m.material as THREE.MeshPhysicalMaterial;
  if (p.isMeshPhysicalMaterial) physical++;
  if ((p.clearcoat ?? 0) > 0.5) clearcoat++;
});
assert(physical > 8 && clearcoat >= 8, 'close-up PBR uses physical materials with clearcoat');
const styleTarget = buildProceduralCreature('emberkit');
applyCloseupStyle(styleTarget, 'toon');
assert(styleTarget.children.some((c) => (c as THREE.Mesh).isMesh && ((c as THREE.Mesh).material as THREE.Material).type === 'MeshToonMaterial'), 'style toggle selects cel shading');

console.log('PUKIMON TESTS OK', {
  species: Object.keys(SPECIES).length,
  moves: Object.keys(MOVES).length,
  maps: Object.keys(MAPS).length,
  quests: QUESTS.length,
  achievements: ACHIEVEMENTS.length,
});
