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
}

export interface Bag {
  orb: number;
  potion: number;
  greatorb: number;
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
}

const SAVE_KEY = 'pukimon3d_save_v1';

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

export function firstAliveIndex(party: PukiInst[]): number {
  return party.findIndex((p) => p.hp > 0);
}

export function newGame(starterId: string): GameState {
  return {
    party: [createPuki(starterId, 5)],
    bag: { orb: 5, potion: 3, greatorb: 0 },
    box: [],
    coins: 200,
    map: 'town',
    px: 13.5,
    pz: 16.5,
    camYaw: 0,
    timeOfDay: 0.3,
    flags: { visited_palmwind: true },
    dex: { [starterId]: 'caught' },
  };
}

export function saveGame(state: GameState): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function hasSave(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as GameState;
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
    return data;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}
