import { SPECIES } from '../data/species';

export interface PukiInst {
  uid: string;
  species: string;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  moves: string[];
  held?: 'band' | 'shell';
}

export interface Bag {
  orb: number;
  potion: number;
  greatorb: number;
  berry: number;
  band: number;
  shell: number;
  evostone: number;
}

export interface GardenPlot {
  stage: number;
  readyAt: number;
  watered: boolean;
}

export interface GameStats {
  battles: number;
  catches: number;
  fishing: number;
  hidden: number;
  minigames: number;
  harvests: number;
}

export interface GameState {
  party: PukiInst[];
  bag: Bag;
  box: PukiInst[];
  coins: number;
  map: string;
  px: number;
  pz: number;
  camYaw: number;
  timeOfDay: number;
  flags: Record<string, boolean>;
  dex?: Record<string, 'seen' | 'caught'>;
  stats?: GameStats;
  garden?: Record<string, GardenPlot>;
  outfit?: number;
  rematches?: Record<string, number>;
}

export const SAVE_SLOTS = [1, 2, 3] as const;
export type SaveSlot = (typeof SAVE_SLOTS)[number];

const LEGACY_SAVE_KEY = 'pukimon3d_save_v1';
const slotKey = (slot: number) => `pukimon3d_save_slot_${slot}`;

let uidCounter = 0;
function nextUid(): string {
  uidCounter += 1;
  return `${Date.now().toString(36)}-${uidCounter}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function statsFor(speciesId: string, level: number) {
  const s = SPECIES[speciesId];
  const calc = (base: number) => Math.floor((base * 2 * level) / 100) + 5;
  return {
    maxHp: Math.floor((s.base.hp * 2 * level) / 100) + level + 10,
    atk: calc(s.base.atk),
    def: calc(s.base.def),
    spd: calc(s.base.spd),
  };
}

export function createPuki(speciesId: string, level: number): PukiInst {
  const s = SPECIES[speciesId];
  if (!s) throw new Error('Unknown species ' + speciesId);
  const st = statsFor(speciesId, level);
  return {
    uid: nextUid(),
    species: speciesId,
    level,
    xp: 0,
    hp: st.maxHp,
    maxHp: st.maxHp,
    atk: st.atk,
    def: st.def,
    spd: st.spd,
    moves: [...s.moves],
  };
}

export function xpNeed(level: number): number {
  return level * level * 6;
}

export function gainXp(p: PukiInst, amount: number): number[] {
  const ups: number[] = [];
  p.xp += amount;
  while (p.level < 100 && p.xp >= xpNeed(p.level)) {
    p.xp -= xpNeed(p.level);
    p.level += 1;
    const st = statsFor(p.species, p.level);
    const hpGain = st.maxHp - p.maxHp;
    p.maxHp = st.maxHp;
    p.atk = st.atk;
    p.def = st.def;
    p.spd = st.spd;
    p.hp = Math.min(p.maxHp, p.hp + Math.max(0, hpGain));
    ups.push(p.level);
  }
  return ups;
}

export function healParty(state: GameState): void {
  for (const p of state.party) p.hp = p.maxHp;
}

export function evolveCheck(p: PukiInst): string | null {
  const sp = SPECIES[p.species];
  if (!sp.evolvesTo || p.level < (sp.evolveLevel ?? 999)) return null;
  const from = p.species;
  p.species = sp.evolvesTo;
  const st = statsFor(p.species, p.level);
  const hpGain = st.maxHp - p.maxHp;
  p.maxHp = st.maxHp;
  p.atk = st.atk;
  p.def = st.def;
  p.spd = st.spd;
  p.hp = Math.min(p.maxHp, p.hp + Math.max(0, hpGain));
  p.moves = [...SPECIES[p.species].moves];
  return from;
}

export function evolveNow(p: PukiInst): string | null {
  const sp = SPECIES[p.species];
  if (!sp.evolvesTo || !SPECIES[sp.evolvesTo]) return null;
  const from = p.species;
  p.species = sp.evolvesTo;
  const st = statsFor(p.species, p.level);
  const hpGain = st.maxHp - p.maxHp;
  p.maxHp = st.maxHp;
  p.atk = st.atk;
  p.def = st.def;
  p.spd = st.spd;
  p.hp = Math.min(p.maxHp, p.hp + Math.max(0, hpGain));
  p.moves = [...SPECIES[p.species].moves];
  return from;
}

export function firstAliveIndex(party: PukiInst[]): number {
  return party.findIndex((p) => p.hp > 0);
}

export function newGame(starterId: string): GameState {
  return {
    party: [createPuki(starterId, 5)],
    bag: { orb: 5, potion: 3, greatorb: 0, berry: 2, band: 0, shell: 0, evostone: 0 },
    box: [],
    coins: 200,
    map: 'town',
    px: 13.5,
    pz: 16.5,
    camYaw: 0,
    timeOfDay: 0.3,
    flags: { visited_palmwind: true },
    dex: { [starterId]: 'caught' },
    stats: { battles: 0, catches: 0, fishing: 0, hidden: 0, minigames: 0, harvests: 0 },
    garden: {},
    outfit: 0,
    rematches: {},
  };
}

function normalizeState(raw: unknown): GameState | null {
  const data = raw as GameState;
  if (!data || !Array.isArray(data.party) || data.party.length === 0 || !data.bag) return null;
  for (const p of data.party) {
    if (!SPECIES[p.species] || typeof p.hp !== 'number' || typeof p.level !== 'number') return null;
  }
  if (typeof data.px !== 'number' || typeof data.pz !== 'number') return null;
  if (!data.flags || typeof data.flags !== 'object') data.flags = {};
  if (!data.dex || typeof data.dex !== 'object') data.dex = {};
  if (typeof data.camYaw !== 'number') data.camYaw = 0;
  if (!Array.isArray(data.box)) data.box = [];
  if (typeof data.coins !== 'number') data.coins = 200;
  if (typeof data.timeOfDay !== 'number') data.timeOfDay = 0.3;
  if (typeof data.bag.orb !== 'number') data.bag.orb = 5;
  if (typeof data.bag.potion !== 'number') data.bag.potion = 3;
  if (typeof data.bag.greatorb !== 'number') data.bag.greatorb = 0;
  if (typeof data.bag.berry !== 'number') data.bag.berry = 0;
  if (typeof data.bag.band !== 'number') data.bag.band = 0;
  if (typeof data.bag.shell !== 'number') data.bag.shell = 0;
  if (typeof data.bag.evostone !== 'number') data.bag.evostone = 0;
  const st = data.stats;
  data.stats = {
    battles: typeof st?.battles === 'number' ? st.battles : 0,
    catches: typeof st?.catches === 'number' ? st.catches : 0,
    fishing: typeof st?.fishing === 'number' ? st.fishing : 0,
    hidden: typeof st?.hidden === 'number' ? st.hidden : 0,
    minigames: typeof st?.minigames === 'number' ? st.minigames : 0,
    harvests: typeof st?.harvests === 'number' ? st.harvests : 0,
  };
  if (!data.garden || typeof data.garden !== 'object') data.garden = {};
  if (typeof data.outfit !== 'number') data.outfit = 0;
  if (!data.rematches || typeof data.rematches !== 'object') data.rematches = {};
  return data;
}

export function saveGame(state: GameState, slot: number = 1): boolean {
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function hasSave(slot: number = 1): boolean {
  try {
    if (localStorage.getItem(slotKey(slot)) !== null) return true;
    return slot === 1 && localStorage.getItem(LEGACY_SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadGame(slot: number = 1): GameState | null {
  try {
    let raw = localStorage.getItem(slotKey(slot));
    if (!raw && slot === 1) raw = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function slotInfo(slot: number): { slot: number; exists: boolean; label: string } {
  const s = loadGame(slot);
  if (!s) return { slot, exists: false, label: 'Empty slot' };
  const mapName = s.map.charAt(0).toUpperCase() + s.map.slice(1);
  return { slot, exists: true, label: `${mapName} · ${SPECIES[s.party[0].species]?.name ?? '?'} Lv.${s.party[0].level} · ${s.coins} coins` };
}

export function exportSave(state: GameState): string {
  return JSON.stringify(state);
}

export function importSave(json: string): GameState | null {
  try {
    return normalizeState(JSON.parse(json));
  } catch {
    return null;
  }
}

export function clearSave(slot: number = 1): void {
  try {
    localStorage.removeItem(slotKey(slot));
    if (slot === 1) localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    /* ignore */
  }
}
