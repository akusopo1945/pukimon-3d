import type { PukiType } from '../data/species';

export type MoveFxKind =
  | 'projectile'
  | 'salvo'
  | 'beam'
  | 'slash'
  | 'shockwave'
  | 'burst'
  | 'trail'
  | 'ground'
  | 'aura'
  | 'drain'
  | 'multi';

export interface MoveFxDef {
  kind: MoveFxKind;
  color?: number;
  count?: number;
  scale?: number;
  travel?: number;
  arc?: number;
  gravity?: number;
  spin?: number;
  geo?: 'sphere' | 'box' | 'cone' | 'dodeca';
  sfx?: string;
  windup?: number;
  recoil?: boolean;
}

export const TYPE_FX_COLOR: Record<PukiType, number> = {
  normal: 0xd8d2c4,
  fire: 0xff7a45,
  water: 0x4aa3ff,
  grass: 0x5cc46a,
  electric: 0xffd23f,
  rock: 0xb08968,
};

export const MOVE_FX: Record<string, MoveFxDef> = {
  // --- signature / high power ---
  flarefang: { kind: 'slash', color: 0xff5a1f, count: 18, sfx: 'slash', windup: 160 },
  riptide: { kind: 'slash', color: 0x2f7fe0, count: 18, sfx: 'slash', windup: 140 },
  shadowpounce: { kind: 'slash', color: 0x9fb2c8, count: 16, sfx: 'slash', windup: 120 },
  frostfang: { kind: 'slash', color: 0x8fd8f0, count: 18, sfx: 'slash', windup: 140 },
  tidalwave: { kind: 'shockwave', color: 0x4aa3ff, count: 3, scale: 2.6, sfx: 'splash', windup: 180 },
  tidalcrash: { kind: 'shockwave', color: 0x4aa3ff, count: 2, scale: 2.0, sfx: 'splash', windup: 130 },
  magmacharge: { kind: 'trail', color: 0xff3a00, count: 18, sfx: 'rumble', windup: 160, recoil: true },
  manecyclone: { kind: 'trail', color: 0xff7a2a, count: 20, spin: 12, sfx: 'whoosh', windup: 160, recoil: true },
  voltcrash: { kind: 'trail', color: 0xffd23f, count: 18, sfx: 'thunder', windup: 160, recoil: true },
  comettail: { kind: 'projectile', color: 0xffe8a0, geo: 'sphere', scale: 1.5, arc: 3.0, travel: 0.42, sfx: 'whoosh', windup: 150 },
  thunderroll: { kind: 'projectile', color: 0xffd23f, geo: 'sphere', scale: 1.3, arc: 0.8, travel: 0.34, sfx: 'thunder', windup: 110 },
  boulder: { kind: 'projectile', color: 0xb08968, geo: 'dodeca', scale: 1.6, arc: 2.6, travel: 0.44, sfx: 'rumble', windup: 160 },
  rockroll: { kind: 'projectile', color: 0xb08968, geo: 'dodeca', scale: 1.1, arc: 0.5, travel: 0.34, sfx: 'rumble', windup: 100 },
  pebble: { kind: 'projectile', color: 0xb08968, geo: 'dodeca', scale: 0.8, arc: 1.8, travel: 0.3, windup: 80 },
  flamehorn: { kind: 'projectile', color: 0xff7a45, geo: 'cone', scale: 1.2, arc: 0.9, travel: 0.32, sfx: 'whoosh', windup: 120 },
  coralcannon: { kind: 'beam', color: 0x4aa3ff, count: 2, travel: 0.34, sfx: 'splash', windup: 150 },
  aurorabeam: { kind: 'beam', color: 0xffe36a, count: 2, travel: 0.34, sfx: 'whoosh', windup: 140 },
  zapzap: { kind: 'beam', color: 0xffd23f, count: 2, travel: 0.16, sfx: 'thunder', windup: 80 },
  sparknip: { kind: 'beam', color: 0xffd23f, count: 1, travel: 0.16, sfx: 'thunder', windup: 70 },
  staticburst: { kind: 'shockwave', color: 0xffd23f, count: 2, scale: 2.2, sfx: 'thunder', windup: 120 },
  icicles: { kind: 'salvo', color: 0xbfe8ff, count: 5, scale: 0.9, travel: 0.34, sfx: 'whoosh', windup: 120 },
  blazepounce: { kind: 'trail', color: 0xff7a45, count: 14, sfx: 'whoosh', windup: 120 },
  // --- drain ---
  rootdrain: { kind: 'drain', color: 0x5cc46a, count: 4, travel: 0.34, sfx: 'drain', windup: 120 },
  drainbloom: { kind: 'drain', color: 0x9fe07a, count: 4, travel: 0.34, sfx: 'drain', windup: 120 },
  pinecrush: { kind: 'ground', color: 0x3f8f6a, sfx: 'rumble', windup: 140 },
  sandtomb: { kind: 'ground', color: 0xd9b382, sfx: 'rumble', windup: 120 },
  // --- priority / multi ---
  aquajet: { kind: 'trail', color: 0x4aa3ff, count: 12, travel: 0.18, sfx: 'whoosh', windup: 60 },
  quickpounce: { kind: 'trail', color: 0xf1e9dc, count: 12, travel: 0.18, sfx: 'whoosh', windup: 60 },
  doubletap: { kind: 'multi', color: 0xd8d2c4, count: 3, travel: 0.12, windup: 70 },
  // --- grass / water burst ---
  vinelash: { kind: 'slash', color: 0x5cc46a, count: 10, sfx: 'whoosh', windup: 80 },
  thornwhip: { kind: 'slash', color: 0x5cc46a, count: 12, sfx: 'whoosh', windup: 90 },
  bloom: { kind: 'burst', color: 0x5cc46a, count: 18, sfx: 'pop', windup: 100 },
  mosspulse: { kind: 'shockwave', color: 0x5cc46a, count: 2, scale: 1.9, windup: 100 },
  bubbleburst: { kind: 'burst', color: 0x4aa3ff, count: 18, sfx: 'splash', windup: 100 },
  snowpuff: { kind: 'burst', color: 0xbfe8ff, count: 18, sfx: 'pop', windup: 90 },
  splashdash: { kind: 'burst', color: 0x4aa3ff, count: 14, sfx: 'splash', windup: 80 },
  cinder: { kind: 'burst', color: 0xff7a45, count: 14, sfx: 'whoosh', windup: 70 },
  emberbite: { kind: 'slash', color: 0xff7a45, count: 10, sfx: 'slash', windup: 80 },
  // --- status / self ---
  growl: { kind: 'aura', color: 0xd8d2c4, count: 12, windup: 100 },
  harden: { kind: 'aura', color: 0xb08968, count: 14, windup: 100 },
  ironhide: { kind: 'aura', color: 0xb08968, count: 18, windup: 110 },
  agility: { kind: 'aura', color: 0x9fd8ff, count: 14, windup: 90 },
  willowisp: { kind: 'aura', color: 0xff7a45, count: 14, windup: 100 },
  thunderwave: { kind: 'aura', color: 0xffd23f, count: 14, windup: 100 },
  toxicspores: { kind: 'aura', color: 0xb46bff, count: 14, windup: 100 },
};

export function moveFxFor(moveId: string): MoveFxDef | undefined {
  return MOVE_FX[moveId];
}
