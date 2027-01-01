import { MOVES, SPECIES, effectiveness, type StatKey, type StatusKind } from '../data/species';
import { getMap, tileAt } from '../data/maps';
import { createPuki, ensurePuki, type PukiInst } from './state';

export type BattleWeather = 'clear' | 'rain' | 'storm' | 'sun' | 'snow';

export interface DamageResult {
  dmg: number;
  eff: number;
  missed: boolean;
  crit: boolean;
  stab: boolean;
}

const NIGHT_POOL: Record<string, string[]> = {
  palmwind: ['wispurr', 'sparkit'],
  mosswood: ['mossling', 'wispurr'],
  ember: ['emberhorn', 'duneworm'],
  tidal: ['tidebub', 'coralisk'],
  frostpeak: ['frostkit', 'snowhare', 'pinewisp'],
};

export function battleWeatherForMap(mapId: string): { weather: BattleWeather; label: string } {
  const region = getMap(mapId).region;
  if (region === 'tidal') return { weather: 'rain', label: 'Rain — Water moves are stronger!' };
  if (region === 'mosswood') return { weather: 'storm', label: 'Storm — Spark moves are stronger!' };
  if (region === 'ember') return { weather: 'sun', label: 'Sun — Fire moves are stronger!' };
  if (region === 'frostpeak') return { weather: 'snow', label: 'Snow — Water and Frost moves are stronger!' };
  return { weather: 'clear', label: '' };
}

export function stageMultiplier(stage: number): number {
  const s = Math.max(-6, Math.min(6, stage));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

export function effectiveSpeed(p: PukiInst, weather: BattleWeather = 'clear'): number {
  const stage = stageMultiplier(p.stages?.spd ?? 0);
  const swim = weather === 'rain' && SPECIES[p.species]?.ability === 'swiftswim' ? 2 : 1;
  return p.spd * stage * swim * (p.status === 'para' ? 0.5 : 1);
}

export function typeHint(moveType: string, defType: string): number {
  return effectiveness(moveType as never, defType as never);
}

export function calcDamage(attacker: PukiInst, defender: PukiInst, moveId: string, rng: () => number = Math.random, weather: BattleWeather = 'clear'): DamageResult {
  const move = MOVES[moveId];
  const defSpecies = SPECIES[defender.species];
  const atkSpecies = SPECIES[attacker.species];
  if (!move) return { dmg: 0, eff: 1, missed: true, crit: false, stab: false };
  if (move.power <= 0) return { dmg: 0, eff: 1, missed: false, crit: false, stab: false };
  const acc = Math.min(100, move.accuracy + (atkSpecies?.ability === 'keeneye' ? 10 : 0));
  if (rng() * 100 >= acc) return { dmg: 0, eff: 1, missed: true, crit: false, stab: false };
  const eff = effectiveness(move.type, defSpecies.type);
  const crit = rng() < (move.highCrit ? 1 / 8 : 1 / 16);
  const weatherBoost = (weather === 'rain' && move.type === 'water') || (weather === 'snow' && (move.type === 'water' || move.id.includes('frost'))) || (weather === 'storm' && move.type === 'electric') || (weather === 'sun' && move.type === 'fire') ? 1.25 : 1;
  const stab = atkSpecies.type === move.type ? 1.5 : 1;
  const lowHp = attacker.hp <= attacker.maxHp / 3;
  const ability = atkSpecies.ability;
  const abilityBoost = lowHp && ((ability === 'blaze' && move.type === 'fire') || (ability === 'torrent' && move.type === 'water') || (ability === 'overgrow' && move.type === 'grass')) ? 1.5 : 1;
  const thickFat = defSpecies.ability === 'thickfat' && (move.type === 'fire' || move.type === 'rock') ? 0.75 : 1;
  const atkStage = stageMultiplier(attacker.stages?.atk ?? 0);
  const defStage = stageMultiplier(defender.stages?.def ?? 0);
  const bondAtk = (attacker.friendship ?? 0) >= 200 ? 1.1 : 1;
  const bondDef = (defender.friendship ?? 0) >= 200 ? 0.9 : 1;
  const atk = attacker.atk * atkStage * (attacker.held === 'band' ? 1.15 : 1) * (attacker.status === 'burn' ? 0.5 : 1);
  const def = defender.def * defStage * (defender.held === 'shell' ? 1.15 : 1);
  const base = Math.floor(((2 * attacker.level) / 5 + 2) * move.power * atk / def / 50) + 2;
  const rand = 0.85 + rng() * 0.15;
  const dmg = Math.max(1, Math.floor(base * eff * rand * weatherBoost * stab * abilityBoost * thickFat * (crit ? 1.5 : 1) * bondAtk * bondDef));
  return { dmg, eff, missed: false, crit, stab: stab > 1 };
}

export function applyDamage(defender: PukiInst, dmg: number): { dmg: number; sturdy: boolean } {
  if (dmg <= 0) return { dmg: 0, sturdy: false };
  const species = SPECIES[defender.species];
  if (defender.hp === defender.maxHp && species?.ability === 'sturdy' && dmg >= defender.hp) {
    defender.hp = 1;
    return { dmg: defender.maxHp - 1, sturdy: true };
  }
  const before = defender.hp;
  defender.hp = Math.max(0, defender.hp - dmg);
  return { dmg: before - defender.hp, sturdy: false };
}

export function applyStatus(target: PukiInst, status: StatusKind, rng: () => number = Math.random): boolean {
  if (target.hp <= 0 || target.status) return false;
  target.status = status;
  target.statusTurns = status === 'sleep' ? 1 + Math.floor(rng() * 3) : 0;
  return true;
}

export function statusTick(target: PukiInst): number {
  if (target.hp <= 0) return 0;
  if (target.status === 'burn' || target.status === 'poison') {
    return Math.max(1, Math.floor(target.maxHp / 16));
  }
  return 0;
}

export function changeStage(p: PukiInst, stat: StatKey, delta: number): number {
  p.stages = p.stages ?? {};
  const cur = p.stages[stat] ?? 0;
  const next = Math.max(-6, Math.min(6, cur + delta));
  p.stages[stat] = next;
  return next - cur;
}

export function chooseEnemyMove(enemy: PukiInst, rng: () => number = Math.random, target?: PukiInst): string {
  ensurePuki(enemy);
  const usable = enemy.moves.map((m, i) => ({ m, i })).filter(({ m, i }) => MOVES[m] && (enemy.pp?.[i] ?? 1) > 0);
  if (!usable.length) return 'bump';
  if (!target) return usable[Math.floor(rng() * usable.length)].m;
  let best = usable[0].m;
  let bestScore = -Infinity;
  for (const { m } of usable) {
    const move = MOVES[m];
    let score = 0;
    if (move.power <= 0) {
      if (move.status) score = target.status ? 0.5 : 9;
      else if (move.statChanges) {
        const self = move.target === 'self';
        const key = Object.keys(move.statChanges)[0] as StatKey;
        const stage = self ? enemy.stages?.[key] ?? 0 : target.stages?.[key] ?? 0;
        const want = move.statChanges[key]! > 0;
        score = (self ? want && stage < 2 : !want && stage > -2) ? 8 : 0.5;
      }
    } else {
      const eff = effectiveness(move.type, SPECIES[target.species].type);
      const stab = SPECIES[enemy.species].type === move.type ? 1.5 : 1;
      score = move.power * eff * stab + (move.priority ? 6 : 0);
      if (move.statusChance && !target.status) score += move.statusChance * 0.12;
      if (move.highCrit) score += 4;
      if (move.drain) score += 4;
      if (move.recoil) score -= 3;
    }
    score += rng() * 4;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function tryCapture(enemy: PukiInst, orbBonus = 1, rng: () => number = Math.random): boolean {
  const species = SPECIES[enemy.species];
  const hpFactor = (3 * enemy.maxHp - 2 * enemy.hp) / (3 * enemy.maxHp);
  const statusBonus = enemy.status === 'sleep' ? 1.5 : enemy.status === 'para' || enemy.status === 'burn' || enemy.status === 'poison' ? 1.2 : 1;
  const chance = Math.min(0.95, Math.max(0.05, hpFactor * (species.catchRate / 255) * 2.4 * orbBonus * statusBonus + 0.08));
  return rng() < chance;
}

export function makeWild(mapId: string, rng: () => number = Math.random, night = false): PukiInst {
  const map = getMap(mapId);
  const table = map.encounters;
  const region = map.region;
  const pool = map.cave ? ['zapbun', 'duneworm'] : NIGHT_POOL[region] ?? [];
  let species = '';
  let min = Math.min(...table.map((e) => e.min));
  let max = Math.max(...table.map((e) => e.max));
  if (night && pool.length && rng() < 0.32) {
    species = pool[Math.floor(rng() * pool.length)];
    if (!SPECIES[species]) species = '';
  }
  if (!species) {
    const total = table.reduce((s, e) => s + e.weight, 0);
    let roll = rng() * total;
    let pick = table[0];
    for (const e of table) {
      roll -= e.weight;
      if (roll <= 0) { pick = e; break; }
    }
    species = pick.species;
    min = pick.min;
    max = pick.max;
  }
  const level = min + Math.floor(rng() * (max - min + 1));
  const shiny = rng() < 1 / 120;
  return createPuki(species, level, shiny);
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
