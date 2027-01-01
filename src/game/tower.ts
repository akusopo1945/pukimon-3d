import { SPECIES } from '../data/species';

export const TOWER_ROUNDS = 3;
export const TOWER_BOSS_EVERY = 5;

export const TOWER_POOL = Object.keys(SPECIES).filter((id) => !['emberkit', 'tidepup', 'leafling', 'cindrake', 'verdantle', 'abyssaur'].includes(id));
const BOSS_POOL = Object.keys(SPECIES).filter((id) => ['blazefang', 'tidalon', 'thornleaf', 'flamemane', 'glacierox', 'cindrake', 'verdantle', 'abyssaur'].includes(id));

export function isTowerBoss(streak: number): boolean {
  return (streak + 1) % TOWER_BOSS_EVERY === 0;
}

export function towerTeam(streak: number, best: number, rng: () => number = Math.random): { species: string; level: number }[] {
  const boss = isTowerBoss(streak);
  const base = 12 + Math.min(28, best * 2) + streak * 2 + (boss ? 4 : 0);
  const size = boss ? 3 : streak >= 2 ? 3 : 2;
  const picked: string[] = [];
  let guard = 0;
  while (picked.length < size && guard < 200) {
    guard += 1;
    const pool = boss && picked.length === 0 ? BOSS_POOL : TOWER_POOL;
    const sp = pool[Math.floor(rng() * pool.length)];
    if (sp && !picked.includes(sp)) picked.push(sp);
  }
  while (picked.length < size) picked.push(TOWER_POOL[picked.length % TOWER_POOL.length]);
  return picked.map((species, i) => ({ species, level: Math.min(55, base + i * 2) }));
}

export function towerReward(streak: number): { coins: number; orbs: number; evostone: number } {
  const boss = isTowerBoss(streak - 1);
  return { coins: 300 + streak * 80 + (boss ? 300 : 0), orbs: 3 + (boss ? 2 : 0), evostone: boss || streak >= TOWER_ROUNDS ? 1 : 0 };
}

export interface TowerBoardEntry {
  streak: number;
  date: string;
}

const BOARD_KEY = 'pukimon3d_tower_lb';

export function loadTowerBoard(): TowerBoardEntry[] {
  try {
    const raw = localStorage.getItem(BOARD_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as TowerBoardEntry[];
    if (!Array.isArray(arr)) return [];
    return arr.filter((e) => e && typeof e.streak === 'number').sort((a, b) => b.streak - a.streak).slice(0, 5);
  } catch {
    return [];
  }
}

export function recordTowerStreak(streak: number): TowerBoardEntry[] {
  if (streak <= 0) return loadTowerBoard();
  const board = loadTowerBoard();
  board.push({ streak, date: new Date().toISOString().slice(0, 10) });
  const next = board.sort((a, b) => b.streak - a.streak).slice(0, 5);
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
