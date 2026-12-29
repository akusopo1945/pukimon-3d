import { MOVES, SPECIES, effectiveness } from '../data/species';
import { getMap, tileAt } from '../data/maps';
import { createPuki, type PukiInst } from './state';

export type BattleWeather = 'clear' | 'rain' | 'storm' | 'sun';

export interface DamageResult {
  dmg: number;
  eff: number;
  missed: boolean;
  crit: boolean;
}

export function battleWeatherForMap(mapId: string): { weather: BattleWeather; label: string } {
  const region = getMap(mapId).region;
  if (region === 'tidal') return { weather: 'rain', label: 'Rain — Water moves are stronger!' };
  if (region === 'mosswood') return { weather: 'storm', label: 'Storm — Spark moves are stronger!' };
  if (region === 'ember') return { weather: 'sun', label: 'Sun — Fire moves are stronger!' };
  return { weather: 'clear', label: '' };
}

export function calcDamage(attacker: PukiInst, defender: PukiInst, moveId: string, rng: () => number = Math.random, weather: BattleWeather = 'clear'): DamageResult {
  const move = MOVES[moveId];
  const defSpecies = SPECIES[defender.species];
  if (!move) return { dmg: 0, eff: 1, missed: true, crit: false };
  if (rng() * 100 >= move.accuracy) return { dmg: 0, eff: 1, missed: true, crit: false };
  const eff = effectiveness(move.type, defSpecies.type);
  const crit = rng() < 1 / 16;
  const boost = (weather === 'rain' && move.type === 'water') || (weather === 'storm' && move.type === 'electric') || (weather === 'sun' && move.type === 'fire') ? 1.25 : 1;
  const atk = attacker.atk * (attacker.held === 'band' ? 1.15 : 1);
  const def = defender.def * (defender.held === 'shell' ? 1.15 : 1);
  const base = Math.floor(((2 * attacker.level) / 5 + 2) * move.power * atk / def / 50) + 2;
  const rand = 0.85 + rng() * 0.15;
  const dmg = Math.max(1, Math.floor(base * eff * rand * boost * (crit ? 1.5 : 1)));
  return { dmg, eff, missed: false, crit };
}

export function chooseEnemyMove(enemy: PukiInst, rng: () => number = Math.random): string {
  const moves = enemy.moves.filter((m) => MOVES[m]);
  return moves[Math.floor(rng() * moves.length)] ?? 'bump';
}

export function tryCapture(enemy: PukiInst, orbBonus = 1, rng: () => number = Math.random): boolean {
  const species = SPECIES[enemy.species];
  const hpFactor = (3 * enemy.maxHp - 2 * enemy.hp) / (3 * enemy.maxHp);
  const chance = Math.min(0.95, Math.max(0.05, hpFactor * (species.catchRate / 255) * 2.4 * orbBonus + 0.08));
  return rng() < chance;
}

export function makeWild(mapId: string, rng: () => number = Math.random): PukiInst {
  const map = getMap(mapId);
  const table = map.encounters;
  const total = table.reduce((s, e) => s + e.weight, 0);
  let roll = rng() * total;
  let pick = table[0];
  for (const e of table) {
    roll -= e.weight;
    if (roll <= 0) { pick = e; break; }
  }
  const level = pick.min + Math.floor(rng() * (pick.max - pick.min + 1));
  return createPuki(pick.species, level);
}

export function xpReward(enemy: PukiInst): number {
  return Math.max(10, Math.floor(enemy.level * enemy.level * 1.2 + enemy.level * 6));
}

export function mapHasEncounters(mapId: string): boolean {
  return getMap(mapId).encounters.length > 0;
}

export function isTallGrass(mapId: string, tileX: number, tileZ: number): boolean {
  return tileAt(getMap(mapId), tileX, tileZ) === ',';
}
