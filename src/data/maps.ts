import { generateEmber, generateFrostpeak, generateMosswood, generateTidal } from './worldgen';
import { generateEmberMine, generateEmberMineB2, generateFrostHollow, generateFrostHollowB2, generateMossyCave, generateMossyCaveB2 } from './dungeons';

export interface NpcDef {
  id: string;
  name: string;
  x: number;
  z: number;
  color: number;
  dialog: string[];
  kind?: 'heal' | 'gift' | 'shop' | 'minigame' | 'quest' | 'tower' | 'breed' | 'relearner' | 'legend' | 'clock';
  legendSpecies?: string;
  giftFlag?: string;
  facing?: number;
  team?: { species: string; level: number }[];
  reward?: { orb?: number; potion?: number; coins?: number };
  dialogAfter?: string[];
}

export interface SignDef {
  x: number;
  z: number;
  text: string;
}

export interface WarpDef {
  x: number;
  z: number;
  to: string;
  toX: number;
  toZ: number;
  label?: string;
}

export interface EncounterEntry {
  species: string;
  weight: number;
  min: number;
  max: number;
}

export interface HiddenItemDef {
  x: number;
  z: number;
  item: 'orb' | 'greatorb' | 'potion' | 'coins' | 'evostone' | 'band' | 'shell';
  amount: number;
}

/** Interactive furniture / fixtures placed on indoor maps (bed, kitchen, quest board, ...). */
export type PropKind = 'bed' | 'kitchen' | 'wardrobe' | 'alarm' | 'board' | 'trophy' | 'vane' | 'inn' | 'clock';
export interface PropDef {
  id: string;
  kind: PropKind;
  x: number;
  z: number;
}

export interface MapDef {
  id: string;
  name: string;
  region: string;
  rows: string[];
  warps: WarpDef[];
  npcs: NpcDef[];
  signs: SignDef[];
  encounters: EncounterEntry[];
  hidden?: HiddenItemDef[];
  garden?: { x: number; z: number }[];
  props?: PropDef[];
  /** Tile coordinates where an outdoor NPC heads after dark. */
  nightSpots?: Record<string, { x: number; z: number }>;
  cave?: boolean;
  music: string;
}

// Legend: . grass  , tall grass  = path  ~ water  T tree  # rock  F flower
//         H house wall  D door (walkable, warps)  f fence  S sign  o Puki Center roof
export const MAPS: Record<string, MapDef> = {
  town: {
    id: 'town',
    name: 'Palmwind Town',
    region: 'palmwind',
    music: 'palmwind',
    rows: [
      'TTTTTTTTTTT.TTTTTTTTTTTT',
      'T......................T',
      'T..HHHHH.......HHHHH...T',
      'T..HHHHH.......HHHHH...T',
      'T..HHDHH.......HHDHH...T',
      'T....=..........S=.....T',
      'T....==============....T',
      'T....=...........=.....T',
      'T....=====...=====.....T',
      'T........=...=.........T',
      'T..,,,,,.=====.F.......T',
      'T..,,,,,.......F.......T',
      'T..,,,,,..ooooo........T',
      'T.........ooooo........T',
      'T.........ooDoo........T',
      'T............=.........T',
      'T...........S=....,,,,.T',
      'T............=....,,,,.T',
      'T............=....,,,,.T',
      'TTTTTTTTTTTTT.TTTTTTTTTT',
    ],
    warps: [
      { x: 5, z: 4, to: 'hall', toX: 8, toZ: 9, label: 'Palmwind Hall' },
      { x: 17, z: 4, to: 'home', toX: 5, toZ: 7, label: 'Home' },
      { x: 12, z: 14, to: 'center', toX: 5, toZ: 7, label: 'Puki Center' },
      { x: 13, z: 19, to: 'route', toX: 8, toZ: 1, label: 'Route 29' },
      { x: 11, z: 0, to: 'mosswood', toX: 32, toZ: 62, label: 'Mosswood' },
    ],
    npcs: [
      { id: 'kid', name: 'Town Kid', x: 9, z: 10, color: 0x4a7bd1, dialog: ['Tall grass hides wild Pukimon!', 'Walk through it and one might jump out.'] },
      { id: 'elder', name: 'Elder Miri', x: 18, z: 8, color: 0x8f5bb8, dialog: ['Palmwind Town is small, but our hearts are big.', 'The Puki Center heals your team for free.', 'Palmwind Hall is on the left — Clockkeeper Oren can set the clock for you.'] },
      { id: 'ranger', name: 'Ranger Tobi', x: 11, z: 17, color: 0x2f8f6b, dialog: ['Route 29 is south of town.', 'Sparkit and Pebblo live there. Watch your step!'] },
      { id: 'shop_mira', name: 'Shopkeeper Mira', x: 15, z: 7, color: 0xe0a53a, kind: 'shop', dialog: ['Welcome to Palmwind Supplies!', 'Stock up before heading into the wild.'] },
      { id: 'host_pip', name: 'Game Host Pip', x: 20, z: 10, color: 0xe05a9a, kind: 'minigame', dialog: ['Daily Game Corner! One round per day.', 'Win a Berry or 200 coins — and maybe a silly dance!'] },
      { id: 'quest_rani', name: 'Quest Clerk Rani', x: 22, z: 8, color: 0x4ad8ff, kind: 'quest', dialog: ['Got proof of your adventures? I hand out rewards for side quests!', 'Come back when you have finished a quest.'] },
      { id: 'tower_vex', name: 'Tower Ace Vex', x: 21, z: 14, color: 0xff6a3d, kind: 'tower', dialog: ['Welcome to Palmwind Battle Tower!', 'Win 3 battles in a row with no healing between rounds.', 'Beat it for coins, orbs and an Evolution Stone!'] },
    ],
    signs: [
      { x: 16, z: 5, text: 'PALMWIND TOWN — Where every journey starts.' },
      { x: 12, z: 16, text: 'ROUTE 29 — South. Wild Pukimon ahead.' },
      { x: 3, z: 5, text: 'PALMWIND HALL — Clockkeeper Oren · Quest Board · Weather Vane' },
    ],
    nightSpots: {
      elder: { x: 4, z: 5 },
      ranger: { x: 19, z: 5 },
      kid: { x: 11, z: 15 },
    },
    encounters: [
      { species: 'wispurr', weight: 60, min: 2, max: 4 },
      { species: 'leafling', weight: 40, min: 2, max: 4 },
    ],
    hidden: [
      { x: 18, z: 12, item: 'orb', amount: 2 },
      { x: 8, z: 15, item: 'coins', amount: 100 },
    ],
  },
  route: {
    id: 'route',
    name: 'Route 29',
    region: 'palmwind',
    music: 'route29',
    rows: [
      'TTTTTTTT.TTTTTTTTT',
      'T................T',
      'T..,,,,,..,,,....T',
      'T..,,,,,..,,,....T',
      'T..,,,,,..,,,..F.T',
      'T.........=......T',
      'T..###....=......T',
      'T..###....=..,,,.T',
      'T.........=..,,,.T',
      'T..,,,....=..,,,.T',
      'T..,,,....=......T',
      'T..,,,....=====..T',
      'T.........=......T',
      'T...~~~...=......T',
      'T..~~~~~..=..,,,,T',
      'T..~~~~~..=..,,,,T',
      'T...~~~...=..,,,,T',
      'T.........=..,,,,T',
      'T.........=......T',
      'T..,,,,,..=......T',
      'T..,,,,,..=..##..T',
      'T..,,,,,..=..##..T',
      'T.........=......T',
      'T..F......=......T',
      'T....,,,,,=,,,,..T',
      'T....,,,,,=,,,,..T',
      'T....,,,,,=,,,,..T',
      'T.........=......T',
      'T........S.......T',
      'TTTTTTTTTT.TTTTTTT',
    ],
    warps: [
      { x: 8, z: 0, to: 'town', toX: 13, toZ: 18, label: 'Palmwind Town' },
      { x: 10, z: 29, to: 'pond', toX: 8, toZ: 1, label: 'Stillwater Pond' },
    ],
    npcs: [
      { id: 'scout', name: 'Scout Nela', x: 10, z: 11, color: 0xd1604a, dialog: ['Wild Pukimon here are stronger than in town.', 'Weaken one first, then toss an Orb!'] },
      {
        id: 'bima',
        name: 'Camper Bima',
        x: 12,
        z: 12,
        color: 0x3f8f5c,
        dialog: ['My team is fired up! Let us battle!'],
        dialogAfter: ['Good match! The pond south of here has rare Pukimon.'],
        team: [
          { species: 'wispurr', level: 4 },
          { species: 'sparkit', level: 5 },
        ],
        reward: { orb: 2, potion: 1, coins: 120 },
      },
    ],
    signs: [{ x: 9, z: 28, text: 'ROUTE 29 — Palmwind Town: North.' }],
    encounters: [
      { species: 'leafling', weight: 30, min: 3, max: 6 },
      { species: 'sparkit', weight: 30, min: 3, max: 6 },
      { species: 'wispurr', weight: 22, min: 3, max: 5 },
      { species: 'pebblo', weight: 18, min: 4, max: 6 },
    ],
    hidden: [{ x: 8, z: 10, item: 'potion', amount: 1 }],
  },
  pond: {
    id: 'pond',
    name: 'Stillwater Pond',
    region: 'palmwind',
    music: 'pond',
    rows: [
      'TTTTTTTT.TTTTTTTTT',
      'T.......=S.......T',
      'T..,,,,,=...~~~..T',
      'T..,,,,,=..~~~~~.T',
      'T..,,,,,=..~~~~~.T',
      'T.......=..~~~~~.T',
      'T.......=...~~~..T',
      'T..###..=........T',
      'T..###..=........T',
      'T.......=..,,,,,.T',
      'T..,,,,,=..,,,,,.T',
      'T..,,,,,=..,,,,,.T',
      'T..,,,,,=........T',
      'T.......=........T',
      'T..F....=........T',
      'T.......=..,,,,,.T',
      'T..###..=..,,,,,.T',
      'T..###..=..,,,,,.T',
      'T.......=........T',
      'T.......=........T',
      'TTTTTTTT.TTTTTTTTT',
    ],
    warps: [
      { x: 8, z: 0, to: 'route', toX: 10, toZ: 28, label: 'Route 29' },
      { x: 8, z: 20, to: 'tidal', toX: 32, toZ: 1, label: 'Tidal Shore' },
    ],
    npcs: [
      {
        id: 'sari',
        name: 'Angler Sari',
        x: 10,
        z: 6,
        color: 0x4a7bd1,
        dialog: ['The pond is calm, but my Pukimon are not!'],
        dialogAfter: ['Dewfin love the morning mist here. Try fishing with an Orb!'],
        team: [
          { species: 'dewfin', level: 6 },
          { species: 'tidepup', level: 6 },
        ],
        reward: { orb: 3, potion: 2, coins: 180 },
      },
    ],
    signs: [{ x: 9, z: 1, text: 'STILLWATER POND — Quiet water, lively Pukimon.' }],
    encounters: [
      { species: 'dewfin', weight: 40, min: 5, max: 8 },
      { species: 'wispurr', weight: 25, min: 4, max: 6 },
      { species: 'leafling', weight: 20, min: 4, max: 6 },
      { species: 'tidepup', weight: 15, min: 5, max: 7 },
    ],
    hidden: [{ x: 3, z: 1, item: 'orb', amount: 1 }],
  },
  home: {
    id: 'home',
    name: 'Your Home',
    region: 'palmwind',
    music: 'home',
    rows: [
      '###########',
      '#.........#',
      '#.........#',
      '#.........#',
      '#.........#',
      '#.........#',
      '#.........#',
      '#.........#',
      '#####=#####',
    ],
    warps: [{ x: 5, z: 8, to: 'town', toX: 17, toZ: 5, label: 'Palmwind Town' }],
    npcs: [
      {
        id: 'mom',
        name: 'Mom',
        x: 5,
        z: 1,
        color: 0xd97a9a,
        kind: 'heal',
        dialog: ['Welcome home! You look tired.', 'Let me patch up your Pukimon.'],
      },
      {
        id: 'breeder',
        name: 'Breeder Nia',
        x: 7,
        z: 1,
        color: 0xe08a4a,
        kind: 'breed',
        dialog: ['I run the Pukimon Nursery!', 'Pick two partners and walk around — an egg may hatch from their bond.'],
      },
    ],
    signs: [],
    encounters: [],
    garden: [{ x: 1, z: 6 }, { x: 2, z: 6 }, { x: 3, z: 6 }],
    props: [
      { id: 'home_bed', kind: 'bed', x: 1, z: 1 },
      { id: 'home_alarm', kind: 'alarm', x: 2, z: 2 },
      { id: 'home_kitchen', kind: 'kitchen', x: 9, z: 1 },
      { id: 'home_wardrobe', kind: 'wardrobe', x: 9, z: 3 },
    ],
  },
  center: {
    id: 'center',
    name: 'Puki Center',
    region: 'palmwind',
    music: 'center',
    rows: [
      '###########',
      '#.........#',
      '#....=....#',
      '#....=....#',
      '#....=....#',
      '#....=....#',
      '#....=....#',
      '#....=....#',
      '#####=#####',
    ],
    warps: [{ x: 5, z: 8, to: 'town', toX: 12, toZ: 15, label: 'Palmwind Town' }],
    npcs: [
      {
        id: 'nurse',
        name: 'Nurse Lila',
        x: 5,
        z: 1,
        color: 0xff7fa8,
        kind: 'heal',
        dialog: ['Welcome to the Puki Center!', 'Let me take care of your Pukimon.'],
      },
      {
        id: 'gifter',
        name: 'Aide Jono',
        x: 2,
        z: 5,
        color: 0x3f9f8f,
        kind: 'gift',
        giftFlag: 'gift_orbs',
        dialog: ['New trainer? Take these Puki Orbs!', 'Press B in battle to open your bag.'],
      },
      {
        id: 'relearner',
        name: 'Move Tutor Odo',
        x: 8,
        z: 2,
        color: 0x7a5bd8,
        kind: 'relearner',
        dialog: ['Forgotten a move? I can help your Pukimon remember.', 'It costs 250 coins per lesson.'],
      },
    ],
    signs: [],
    encounters: [],
  },
  hall: {
    id: 'hall',
    name: 'Palmwind Hall',
    region: 'palmwind',
    music: 'hall',
    rows: [
      '#################',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#.......=.......#',
      '########=########',
    ],
    warps: [{ x: 8, z: 10, to: 'town', toX: 5, toZ: 5, label: 'Palmwind Town' }],
    npcs: [
      {
        id: 'clock_oren',
        name: 'Clockkeeper Oren',
        x: 7,
        z: 1,
        color: 0x3f6f9f,
        kind: 'clock',
        dialog: ['This old clock keeps the whole town ticking.', 'Want me to wind it? I can set the time of day for you.'],
      },
      {
        id: 'clerk_bimo',
        name: 'Clerk Bimo',
        x: 11,
        z: 4,
        color: 0x6f9f4a,
        dialog: ['Welcome to Palmwind Hall!', 'Read the quest board, admire the trophy wall, or try the weather vane.'],
      },
    ],
    signs: [],
    encounters: [],
    props: [
      { id: 'hall_board', kind: 'board', x: 3, z: 1 },
      { id: 'hall_trophy', kind: 'trophy', x: 5, z: 1 },
      { id: 'hall_clock', kind: 'clock', x: 9, z: 1 },
      { id: 'hall_vane', kind: 'vane', x: 12, z: 1 },
      { id: 'hall_inn', kind: 'inn', x: 14, z: 1 },
    ],
  },
};

MAPS.mosswood = generateMosswood();
MAPS.ember = generateEmber();
MAPS.tidal = generateTidal();
MAPS.frostpeak = generateFrostpeak();
MAPS.mossycave = generateMossyCave();
MAPS.embermine = generateEmberMine();
MAPS.mossycave_b2 = generateMossyCaveB2();
MAPS.embermine_b2 = generateEmberMineB2();
MAPS.frosthollow = generateFrostHollow();
MAPS.frosthollow_b2 = generateFrostHollowB2();

export function getMap(id: string): MapDef {
  const m = MAPS[id];
  if (!m) throw new Error('Unknown map: ' + id);
  return m;
}

export const FAST_TRAVEL_SPOTS: Record<string, { x: number; z: number }> = {
  town: { x: 13, z: 18 },
  route: { x: 8, z: 1 },
  pond: { x: 8, z: 1 },
  home: { x: 4, z: 5 },
  center: { x: 5, z: 7 },
  mosswood: { x: 32, z: 62 },
  ember: { x: 2, z: 32 },
  tidal: { x: 2, z: 32 },
  frostpeak: { x: 2, z: 32 },
  mossycave: { x: 11, z: 18 },
  embermine: { x: 11, z: 18 },
  mossycave_b2: { x: 11, z: 18 },
  embermine_b2: { x: 11, z: 18 },
  frosthollow: { x: 11, z: 18 },
  frosthollow_b2: { x: 11, z: 18 },
};

export function tileAt(map: MapDef, x: number, z: number): string {
  if (z < 0 || z >= map.rows.length) return 'T';
  const row = map.rows[z];
  if (x < 0 || x >= row.length) return 'T';
  return row[x];
}

export const BLOCKED = new Set(['T', '#', 'H', 'o', '~', 'f', 'S', 'L']);
