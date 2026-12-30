import { SPECIES } from '../data/species';

export const TOWER_ROUNDS = 3;

export const TOWER_POOL = Object.keys(SPECIES).filter((id) => !['emberkit', 'tidepup', 'leafling'].includes(id));

export function towerTeam(streak: number, best: number, rng: () => number = Math.random): { species: string; level: number }[] {
  const base = 12 + Math.min(24, best * 2) + streak * 3;
  const size = streak >= 2 ? 3 : 2;
  const picked: string[] = [];
  while (picked.length < size) {
    const sp = TOWER_POOL[Math.floor(rng() * TOWER_POOL.length)];
    if (!picked.includes(sp)) picked.push(sp);
  }
  return picked.map((species, i) => ({ species, level: Math.min(45, base + i * 2) }));
}

export function towerReward(streak: number): { coins: number; orbs: number; evostone: number } {
  return { coins: 400 + streak * 100, orbs: 3, evostone: streak >= TOWER_ROUNDS ? 1 : 0 };
}
