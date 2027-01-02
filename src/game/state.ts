import { SPECIES, maxPp, type StatKey, type StatusKind } from '../data/species';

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
  pp?: number[];
  held?: 'band' | 'shell' | 'berry';
  nick?: string;
  status?: StatusKind;
  statusTurns?: number;
  stages?: Partial<Record<StatKey, number>>;
  friendship?: number;
  shiny?: boolean;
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
  gender?: 'male' | 'female';
  outfit?: number;
  returnCharges?: number;
  dayCount?: number;
  lastMinigameDay?: number;
  weather?: 'auto' | 'clear' | 'rain' | 'snow';
  alarm?: number | null;
  roomStyle?: number;
  rematches?: Record<string, number>;
  towerBest?: number;
  daycare?: { a: string; b: string; steps: number } | null;
  presets?: string[][];
  bikePark?: { map: string; x: number; z: number; yaw: number } | null;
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

export function createPuki(speciesId: string, level: number, shiny = false): PukiInst {
  const s = SPECIES[speciesId];
  if (!s) throw new Error('Unknown species ' + speciesId);
  const st = statsFor(speciesId, level);
  const moves = [...s.moves];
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
    moves,
    pp: moves.map((m) => maxPp(m)),
    friendship: 70,
    shiny,
  };
}

export function pukiName(p: PukiInst): string {
  return p.nick?.trim() || SPECIES[p.species]?.name || p.species;
}

export function ensurePuki(p: PukiInst): void {
  if (!Array.isArray(p.pp) || p.pp.length !== p.moves.length) {
    p.pp = p.moves.map((m, i) => (Array.isArray(p.pp) && typeof p.pp[i] === 'number' ? p.pp[i] : maxPp(m)));
  }
  if (typeof p.friendship !== 'number') p.friendship = 70;
  if (typeof p.shiny !== 'boolean') p.shiny = false;
  if (p.status && !['burn', 'poison', 'para', 'sleep'].includes(p.status)) delete p.status;
  if (p.held && !['band', 'shell', 'berry'].includes(p.held)) delete p.held;
  if (p.nick !== undefined && (typeof p.nick !== 'string' || !p.nick.trim())) delete p.nick;
}

export function resetStages(p: PukiInst): void {
  delete p.stages;
}

export function learnMove(p: PukiInst, moveId: string, replaceIdx?: number): boolean {
  if (!SPECIES[p.species] || p.moves.includes(moveId)) return false;
  if (!Array.isArray(p.pp)) p.pp = p.moves.map((m) => maxPp(m));
  if (replaceIdx !== undefined && replaceIdx >= 0 && replaceIdx < p.moves.length) {
    p.moves[replaceIdx] = moveId;
    p.pp[replaceIdx] = maxPp(moveId);
    return true;
  }
  if (p.moves.length < 4) {
    p.moves.push(moveId);
    p.pp.push(maxPp(moveId));
    return true;
  }
  return false;
}

export function teachLearnedMoves(p: PukiInst): void {
  ensurePuki(p);
  const learn = (SPECIES[p.species].learnset ?? []).filter((e) => e.level <= p.level).map((e) => e.move);
  for (const mv of learn) {
    if (p.moves.includes(mv) || !SPECIES[p.species]) continue;
    if (p.moves.length < 4) learnMove(p, mv);
    else learnMove(p, mv, p.moves.length - 1);
  }
  ensurePuki(p);
}

export function relearnOptions(p: PukiInst): string[] {
  const sp = SPECIES[p.species];
  if (!sp) return [];
  const all = new Set<string>([...sp.moves, ...(sp.learnset ?? []).filter((e) => e.level <= p.level).map((e) => e.move)]);
  return [...all].filter((m) => !p.moves.includes(m));
}

export const DAYCARE_STEPS = 220;

export function advanceDaycare(s: GameState, steps: number): boolean {
  if (!s.daycare) return false;
  const before = s.daycare.steps;
  s.daycare.steps = Math.min(DAYCARE_STEPS, before + steps);
  return before < DAYCARE_STEPS && s.daycare.steps >= DAYCARE_STEPS;
}

export function hatchDaycare(s: GameState, rng: () => number = Math.random): PukiInst | null {
  const dc = s.daycare;
  if (!dc || dc.steps < DAYCARE_STEPS) return null;
  const all = [...s.party, ...s.box];
  const a = all.find((p) => p.uid === dc.a) ?? s.party[0];
  const b = all.find((p) => p.uid === dc.b) ?? s.party[1] ?? s.party[0];
  if (!a) return null;
  const sp = SPECIES[a.species];
  const species = sp.evolvesTo && rng() < 0.35 ? sp.evolvesTo : a.species;
  const shiny = rng() < (a.shiny || b?.shiny ? 1 / 12 : 1 / 50);
  const child = createPuki(species, 5, shiny);
  const pool = [...new Set([...(a.moves ?? []), ...(b?.moves ?? [])])].filter((m) => m && !child.moves.includes(m));
  if (pool.length) {
    const inherited = pool[Math.floor(rng() * pool.length)];
    if (child.moves.length < 4) learnMove(child, inherited);
    else learnMove(child, inherited, child.moves.length - 1);
  }
  if (rng() < 0.5) child.friendship = 90;
  s.daycare = null;
  return child;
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
  for (const p of state.party) {
    ensurePuki(p);
    p.hp = p.maxHp;
    delete p.status;
    delete p.statusTurns;
    delete p.stages;
    p.pp = p.moves.map((m) => maxPp(m));
  }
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
  p.pp = p.moves.map((m) => maxPp(m));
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
  p.pp = p.moves.map((m) => maxPp(m));
  return from;
}

export function firstAliveIndex(party: PukiInst[]): number {
  return party.findIndex((p) => p.hp > 0);
}

export function newGame(starterId: string, gender: 'male' | 'female' = 'female'): GameState {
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
    gender,
    outfit: 0,
    returnCharges: 0,
    dayCount: 1,
    lastMinigameDay: 0,
    weather: 'auto',
    alarm: null,
    roomStyle: 0,
    rematches: {},
  };
}

function normalizeState(raw: unknown): GameState | null {
  const data = raw as GameState;
  if (!data || !Array.isArray(data.party) || data.party.length === 0 || !data.bag) return null;
  for (const p of data.party) {
    if (!SPECIES[p.species] || typeof p.hp !== 'number' || typeof p.level !== 'number') return null;
    ensurePuki(p);
  }
  if (!Array.isArray(data.box)) data.box = [];
  for (const p of data.box) {
    if (p && SPECIES[p.species]) ensurePuki(p);
  }
  if (typeof data.px !== 'number' || typeof data.pz !== 'number') return null;
  if (!data.flags || typeof data.flags !== 'object') data.flags = {};
  if (!data.dex || typeof data.dex !== 'object') data.dex = {};
  if (typeof data.camYaw !== 'number') data.camYaw = 0;
  if (typeof data.coins !== 'number') data.coins = 200;
  if (typeof data.returnCharges !== 'number' || data.returnCharges < 0) data.returnCharges = 0;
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
  if (data.gender !== 'male' && data.gender !== 'female') data.gender = 'female';
  if (typeof data.outfit !== 'number') data.outfit = 0;
  if (typeof data.dayCount !== 'number' || data.dayCount < 1) data.dayCount = 1;
  if (typeof data.lastMinigameDay !== 'number' || data.lastMinigameDay < 0) data.lastMinigameDay = 0;
  if (data.weather !== 'auto' && data.weather !== 'clear' && data.weather !== 'rain' && data.weather !== 'snow') data.weather = 'auto';
  if (typeof data.alarm !== 'number' || data.alarm < 0 || data.alarm > 23) data.alarm = null;
  if (typeof data.roomStyle !== 'number' || data.roomStyle < 0 || data.roomStyle > 3) data.roomStyle = 0;
  if (!data.rematches || typeof data.rematches !== 'object') data.rematches = {};
  if (typeof data.towerBest !== 'number') data.towerBest = 0;
  if (data.daycare && (typeof data.daycare !== 'object' || typeof data.daycare.a !== 'string' || typeof data.daycare.b !== 'string' || typeof data.daycare.steps !== 'number')) data.daycare = null;
  const presets = Array.isArray(data.presets) ? data.presets : [];
  data.presets = [0, 1, 2].map((i) => Array.isArray(presets[i]) ? presets[i].filter((u) => typeof u === 'string').slice(0, 6) : []);
  if (data.bikePark && (typeof data.bikePark !== 'object' || typeof data.bikePark.map !== 'string' || typeof data.bikePark.x !== 'number' || typeof data.bikePark.z !== 'number' || typeof data.bikePark.yaw !== 'number')) data.bikePark = null;
  return data;
}

const backupKey = (slot: number, n: number) => `${slotKey(slot)}_bak${n}`;

export function saveGame(state: GameState, slot: number = 1): boolean {
  try {
    const current = localStorage.getItem(slotKey(slot));
    if (current) {
      const bak1 = localStorage.getItem(backupKey(slot, 1));
      if (bak1) localStorage.setItem(backupKey(slot, 2), bak1);
      localStorage.setItem(backupKey(slot, 1), current);
    }
    localStorage.setItem(slotKey(slot), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function hasBackup(slot: number = 1): boolean {
  try {
    return localStorage.getItem(backupKey(slot, 1)) !== null;
  } catch {
    return false;
  }
}

export function loadBackup(slot: number = 1, which: 1 | 2 = 1): GameState | null {
  try {
    const raw = localStorage.getItem(backupKey(slot, which));
    if (!raw) return null;
    return normalizeState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function restoreBackup(slot: number = 1): GameState | null {
  const s = loadBackup(slot, 1);
  if (!s) return null;
  try {
    localStorage.setItem(slotKey(slot), JSON.stringify(s));
    return s;
  } catch {
    return null;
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

export function slotInfo(slot: number): { slot: number; exists: boolean; label: string; backup: boolean } {
  const s = loadGame(slot);
  const backup = hasBackup(slot);
  if (!s) return { slot, exists: false, label: 'Empty slot', backup };
  const mapName = s.map.charAt(0).toUpperCase() + s.map.slice(1);
  return { slot, exists: true, label: `${mapName} · ${SPECIES[s.party[0].species]?.name ?? '?'} Lv.${s.party[0].level} · ${s.coins} coins`, backup };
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

export const PUKI_FILE_FORMAT = 'pukimon3d-save';
export const PUKI_FILE_VERSION = 1;

export function exportPuki(state: GameState): string {
  return JSON.stringify({
    format: PUKI_FILE_FORMAT,
    version: PUKI_FILE_VERSION,
    savedAt: new Date().toISOString(),
    state,
  }, null, 2);
}

export function importPuki(raw: string): GameState | null {
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && data.format === PUKI_FILE_FORMAT && data.state) {
      return normalizeState(data.state);
    }
    return normalizeState(data);
  } catch {
    return null;
  }
}

export function pukiFileName(slot: number): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `pukimon3d-slot${slot}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.puki`;
}

export function clearSave(slot: number = 1): void {
  try {
    localStorage.removeItem(slotKey(slot));
    if (slot === 1) localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    /* ignore */
  }
}
