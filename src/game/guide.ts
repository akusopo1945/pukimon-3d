import { MAPS, getMap } from '../data/maps';
import { t, tr } from '../i18n';
import { QUESTS } from './quests';
import { isFastTravelDestination } from './travel';
import { loadTowerBoard } from './tower';
import type { GameState } from './state';

export interface ObjectiveGuide {
  mapId: string;
  x: number;
  z: number;
  travelTo?: string;
  steps: string[];
}

export interface JournalEntry {
  id: string;
  title: string;
  hint: string;
  done: boolean;
  guide: ObjectiveGuide;
}

const TRACK_KEY = 'pukimon3d_tracked';

export function getTrackedObjective(): string | null {
  try { return localStorage.getItem(TRACK_KEY) || null; } catch { return null; }
}

export function setTrackedObjective(id: string | null): void {
  try {
    if (id) localStorage.setItem(TRACK_KEY, id);
    else localStorage.removeItem(TRACK_KEY);
  } catch { /* ignore */ }
}

export function guideSteps(entry: JournalEntry): string[] {
  return entry.guide.steps;
}

export function guideTravelMap(entry: JournalEntry, state: GameState): string | null {
  if (!state.flags['has_worldmap']) return null;
  const candidates = [entry.guide.mapId, entry.guide.travelTo, 'town'].filter(Boolean) as string[];
  for (const id of candidates) {
    if (id === state.map) continue;
    if (isFastTravelDestination(id) && state.flags['visited_map_' + id]) return id;
  }
  return null;
}

export function objectiveMarker(entry: JournalEntry): { mapId: string; x: number; z: number; label: string } {
  return { mapId: entry.guide.mapId, x: entry.guide.x, z: entry.guide.z, label: entry.title };
}

export function mapLabel(mapId: string): string {
  return t(getMap(mapId).name);
}

export function isCaveMap(mapId: string): boolean {
  return !!MAPS[mapId]?.cave;
}

export function journalEntries(s: GameState): JournalEntry[] {
  const entries: JournalEntry[] = [];
  const add = (
    id: string,
    title: string,
    hint: string,
    done: boolean,
    mapId: string,
    x: number,
    z: number,
    steps: string[],
    travelTo?: string,
  ) => {
    entries.push({ id, title, hint, done, guide: { mapId, x, z, steps, travelTo } });
  };

  const has = (flag: string) => !!s.flags[flag];
  const caught = Object.values(s.dex ?? {}).filter((v) => v === 'caught').length;
  const caveSteps = (region: string, cave: string, warden: string) => [
    t('In {region}, follow the sign to {cave} and press E at the entrance.', { region, cave }),
    tr('Inside the cave, press E at the glowing east door to descend to the lower floor.'),
    t('Head north to face {warden}.', { warden }),
  ];

  add('starter', tr('Pick a starter Pukimon'), tr('Choose Emberkit, Tidepup or Leafling.'),
    s.party.length + s.box.length > 0, 'center', 2, 5,
    [tr('Talk to Aide Jono in the Puki Center for free Puki Orbs.'), tr('Pick your starter when starting a new game.')]);

  add('visit_mosswood', tr('Visit Mosswood'), tr('Head north from Palmwind Town.'),
    has('visited_mosswood'), 'mosswood', 32, 62,
    [tr('Leave Palmwind Town through the north gate.'), tr('Cross Route 29 into Mosswood.')], 'mosswood');

  add('warden_mosswood', tr('Defeat Warden Fern of Mosswood'), tr('Find her clearing east of the forest path.'),
    has('defeated_warden_mosswood'), 'mosswood', 44, 18,
    [tr('Follow the main Mosswood path north to the junction.'), tr('Take the east branch to the clearing and challenge Warden Fern.')], 'mosswood');

  add('visit_ember', tr('Visit Ember Ridge'), tr('Follow the east gate from Mosswood.'),
    has('visited_ember'), 'ember', 2, 32,
    [tr('In Mosswood, take the east gate to Ember Ridge.')], 'ember');

  add('warden_ember', tr('Defeat Warden Ignis of Ember Ridge'), tr('North-east branch of the ridge path.'),
    has('defeated_warden_ember'), 'ember', 46, 18,
    [tr('At the Ember Ridge junction, take the north-east branch.'), tr('Challenge Warden Ignis at the end of the branch.')], 'ember');

  add('visit_tidal', tr('Visit Tidal Shore'), tr('South from Ember Ridge, or south from Stillwater Pond.'),
    has('visited_tidal'), 'tidal', 2, 32,
    [tr('From Ember Ridge, follow the south path to Tidal Shore.')], 'tidal');

  add('warden_tidal', tr('Defeat Warden Coral of Tidal Shore'), tr('Near the pier on the beach.'),
    has('defeated_warden_tidal'), 'tidal', 40, 29,
    [tr('From the Tidal Shore entrance, head east along the shore to the pier.'), tr('Challenge Warden Coral there.')], 'tidal');

  add('catch3', t('Catch {n} Pukimon', { n: 3 }), t('Caught so far: {n}', { n: caught }),
    caught >= 3, 'route', 8, 8,
    [tr('Walk through tall grass to meet wild Pukimon.'), tr('Weaken it, then throw a Puki Orb from your bag.')], 'route');

  add('visit_frostpeak', tr('Visit Frostpeak'), tr('Head east from Tidal Shore.'),
    has('visited_frostpeak'), 'frostpeak', 2, 32,
    [tr('From Tidal Shore, take the east gate to Frostpeak.')], 'frostpeak');

  add('warden_frost', tr('Defeat Warden Bora of Frostpeak'), tr('Find her near the frozen peak path.'),
    has('defeated_warden_frost'), 'frostpeak', 44, 18,
    [tr('From the Frostpeak entrance, follow the north-east path.'), tr('Challenge Warden Bora at the peak.')], 'frostpeak');

  add('deep_moss', tr('Defeat Deep Warden Mire'),
    tr('From Mosswood, take the south branch to Mossy Cave, then the east door to the lower floor.'),
    has('defeated_warden_deep_moss'), 'mossycave_b2', 19, 5,
    caveSteps(tr('Mosswood'), tr('Mossy Cave'), tr('Deep Warden Mire')), 'mosswood');

  add('deep_ember', tr('Defeat Deep Warden Cinder'),
    tr('From Ember Ridge, take the west branch to Ember Mine, then the east door to the lower floor.'),
    has('defeated_warden_deep_ember'), 'embermine_b2', 19, 5,
    caveSteps(tr('Ember Ridge'), tr('Ember Mine'), tr('Deep Warden Cinder')), 'ember');

  add('deep_frost', tr('Defeat Deep Warden Rime'),
    tr('From Frostpeak, take the south branch to Frost Hollow, then the east door to the lower floor.'),
    has('defeated_warden_deep_frost'), 'frosthollow_b2', 19, 5,
    caveSteps(tr('Frostpeak'), tr('Frost Hollow'), tr('Deep Warden Rime')), 'frostpeak');

  add('tower3', t('Battle Tower best streak: {n}', { n: s.towerBest ?? 0 }),
    t('Endless mode — boss every 5 rounds. Local board: {board}', { board: loadTowerBoard().map((e) => e.streak).join(', ') || 'empty' }),
    (s.towerBest ?? 0) >= 3, 'town', 21, 14,
    [tr('Talk to Tower Ace Vex in Palmwind Town.'), tr('Win 3 straight battles with no healing between rounds.')], 'town');

  add('legend_verdantle', tr('Legend: Verdantle'),
    tr('Defeat Warden Fern and Mossy Cave keeper, then visit Moss Shrine.'),
    has('legend_verdantle'), 'mosswood', 29, 35,
    [tr('Defeat Warden Fern and Cave Keeper Burl in Mossy Cave.'), tr('Visit Moss Shrine in Mosswood.')], 'mosswood');

  add('legend_cindrake', tr('Legend: Cindrake'),
    tr('Defeat Warden Ignis and Ember Mine keeper after Verdantle, then visit Ember Shrine.'),
    has('legend_cindrake'), 'ember', 36, 30,
    [tr('Awaken Verdantle first.'), tr('Defeat Warden Ignis and Mine Boss Druk in Ember Mine.'), tr('Visit Ember Shrine in Ember Ridge.')], 'ember');

  add('legend_abyssaur', tr('Legend: Abyssaur'),
    tr('Defeat Warden Coral after Cindrake, then visit Tidal Shrine.'),
    has('legend_abyssaur'), 'tidal', 46, 32,
    [tr('Awaken Cindrake first.'), tr('Defeat Warden Coral, then visit Tidal Shrine.')], 'tidal');

  add('nursery', tr('Nursery: hatch an egg'),
    tr('Leave two Pukimon with Breeder Nia in Your Home, walk around, then return.'),
    has('hatched_egg'), 'home', 7, 1,
    [tr('Enter Your Home from Palmwind Town.'), tr('Leave two Pukimon with Breeder Nia, walk around, then return for the egg.')], 'home');

  add('minigame', tr('Win a daily minigame'), tr('Talk to Game Host Pip in Palmwind Town.'),
    (s.stats?.minigames ?? 0) >= 1, 'town', 20, 10,
    [tr('Talk to Game Host Pip in Palmwind Town and win one round.')], 'town');

  add('harvest', tr('Harvest berries at home'),
    tr('Plant, water, then harvest a garden plot in Your Home.'),
    (s.stats?.harvests ?? 0) >= 1, 'home', 2, 6,
    [tr('In Your Home, plant a berry in a garden plot.'), tr('Water it, then harvest once grown.')], 'home');

  add('hall_visit', tr('Visit Palmwind Hall'),
    tr('The stone building on the left side of Palmwind Town.'),
    has('visited_map_hall'), 'hall', 7, 2,
    [tr('Enter Palmwind Hall from the left side of Palmwind Town.'), tr('Talk to Clockkeeper Oren or read the quest board inside.')], 'town');

  add('sweet_dreams', tr('Sleep until morning'),
    tr('Press E at the bed in Your Home.'),
    has('slept_once'), 'home', 1, 1,
    [tr('Enter Your Home on the right side of Palmwind Town.'), tr('Press E at your bed to sleep until morning.')], 'town');

  add('sparkles', tr('Collect 3 hidden sparkles'), t('Found so far: {n}', { n: s.stats?.hidden ?? 0 }),
    (s.stats?.hidden ?? 0) >= 3, 'town', 18, 12,
    [tr('Look for white ✦ sparkles on each map and press E to inspect.'), tr('One sparkle hides near the east side of Palmwind Town.')], 'town');

  const questGuides: Record<string, { mapId: string; x: number; z: number; travelTo?: string; steps: string[] }> = {
    catch2: { mapId: 'route', x: 8, z: 8, travelTo: 'route', steps: [tr('Walk through tall grass on Route 29 and catch 2 wild Pukimon.')] },
    fish1: { mapId: 'tidal', x: 46, z: 32, travelTo: 'tidal', steps: [tr('Stand beside water in Tidal Shore or Stillwater Pond and press the Fish button.')] },
    explore4: { mapId: 'frostpeak', x: 2, z: 32, travelTo: 'frostpeak', steps: [tr('Visit Palmwind, Mosswood, Ember Ridge, Tidal Shore and Frostpeak.')] },
    spark1: { mapId: 'route', x: 8, z: 8, travelTo: 'route', steps: [tr('Catch a Spark-type Sparkit in tall grass on Route 29 or Ember Ridge.')] },
    caves2: { mapId: 'mossycave', x: 19, z: 5, travelTo: 'mosswood', steps: [tr('Defeat Cave Keeper Burl in Mossy Cave and Mine Boss Druk in Ember Mine.')] },
    guardian_moss: { mapId: 'mosswood', x: 44, z: 18, travelTo: 'mosswood', steps: [tr('Defeat Warden Fern in Mosswood and Cave Keeper Burl in Mossy Cave.')] },
    guardian_ember: { mapId: 'ember', x: 46, z: 18, travelTo: 'ember', steps: [tr('Defeat Warden Ignis in Ember Ridge and Mine Boss Druk in Ember Mine.')] },
    guardian_tidal: { mapId: 'tidal', x: 40, z: 29, travelTo: 'tidal', steps: [tr('Defeat Warden Coral and catch any Water-type Pukimon.')] },
    guardian_frost: { mapId: 'frosthollow', x: 19, z: 5, travelTo: 'frostpeak', steps: [tr('Defeat Warden Bora in Frostpeak and Hollow Guard Soren in Frost Hollow.')] },
    tower_conqueror: { mapId: 'town', x: 21, z: 14, travelTo: 'town', steps: [tr('Talk to Tower Ace Vex in Palmwind Town and win 3 straight battles.')] },
    deep3: { mapId: 'embermine_b2', x: 19, z: 5, travelTo: 'ember', steps: [tr('Defeat Deep Wardens Mire, Cinder and Rime on the three lower cave floors.')] },
  };

  for (const q of QUESTS) {
    const g = questGuides[q.id];
    add('quest_' + q.id, t('Side Quest: {title}', { title: tr(q.title) }) + (s.flags['quest_' + q.id] ? ` ${tr('(claimed)')}` : ''),
      `${tr(q.desc)} ${tr('Claim rewards from Quest Clerk Rani in Palmwind Town.')}`,
      q.done(s), g.mapId, g.x, g.z, g.steps, g.travelTo);
  }
  return entries;
}
