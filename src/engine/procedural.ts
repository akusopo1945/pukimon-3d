import * as THREE from 'three';
import { SPECIES, type PukiType, type SpeciesDef } from '../data/species';
import { BOX, CAPSULE, DISC, DROP, OCTA, SPHERE, TORUS, mat, tagPart } from './models';
import type { Finish } from './textures';

/**
 * Procedural Anatomy Grammar for Pukimon 3D.
 *
 * Every creature is synthesised from a deterministic species trait table plus an optional
 * individual seed. All parts are tagged unit-primitive meshes (`tagPart`), so `Instancer`
 * automatically buckets them by geometry × material template × shadow flags — no extra
 * draw calls per creature and no new runtime dependencies.
 */

export function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 = base species, 1 = evolved once, 2 = fully evolved (drives richer procedural detail). */
export function evolutionStage(id: string): number {
  const parent = Object.values(SPECIES).find((s) => s.evolvesTo === id);
  if (!parent) return 0;
  const grand = Object.values(SPECIES).find((s) => s.evolvesTo === parent.id);
  return grand ? 2 : 1;
}

type Pattern = 'spots' | 'stripes' | 'patches' | 'runes';
type Crest = 'flame' | 'fin' | 'leaf' | 'bolt' | 'crystal' | 'tuft';

export interface CreatureTraits {
  stage: number;
  head: number;
  bulk: number;
  sleek: number;
  snout: number;
  earLen: number;
  earTilt: number;
  tailCurl: number;
  eyeSize: number;
  crest: Crest;
  crestCount: number;
  pattern: Pattern;
  patternCount: number;
  ring: boolean;
  furry: boolean;
  r: () => number;
}

const TYPE_CREST: Record<PukiType, Crest> = {
  fire: 'flame', water: 'fin', grass: 'leaf', electric: 'bolt', rock: 'crystal', normal: 'tuft',
};
const TYPE_PATTERN: Record<PukiType, Pattern> = {
  fire: 'stripes', water: 'spots', grass: 'patches', electric: 'runes', rock: 'spots', normal: 'stripes',
};

/** Structural traits come from the species identity; fine variation from the individual seed. */
export function traitsFor(sp: SpeciesDef, seed?: number | string): CreatureTraits {
  const speciesRng = makeRng(hashSeed(sp.id));
  const indRng = makeRng(hashSeed(sp.id + ':' + (seed === undefined ? 'species' : String(seed))));
  const stage = evolutionStage(sp.id);
  const bulk = 0.86 + sp.base.def / 170 + stage * 0.03;
  const sleek = 0.88 + sp.base.spd / 260 + stage * 0.02;
  return {
    stage,
    head: 0.94 + speciesRng() * 0.14 + stage * 0.04,
    bulk,
    sleek,
    snout: 0.9 + speciesRng() * 0.3 + (sp.type === 'normal' ? 0.15 : 0),
    earLen: 0.85 + speciesRng() * 0.35 + stage * 0.08,
    earTilt: (speciesRng() - 0.5) * 0.22,
    tailCurl: (speciesRng() - 0.5) * 0.55,
    eyeSize: 1 + stage * 0.05 + indRng() * 0.08,
    crest: TYPE_CREST[sp.type],
    crestCount: Math.min(4, 1 + stage + (sp.base.atk >= 60 ? 1 : 0)),
    pattern: TYPE_PATTERN[sp.type],
    patternCount: Math.min(7, 2 + stage + Math.floor(indRng() * 3)),
    ring: stage >= 1,
    furry: sp.type === 'normal' || sp.type === 'grass' || indRng() < 0.28,
    r: indRng,
  };
}

type PartOpts = Parameters<typeof mat>[1];
/** Finish applied to parts that do not specify their own; set per creature inside buildProceduralCreature. */
let curFinish: Finish = 'skin';

function part(
  geo: THREE.BufferGeometry, color: number,
  x: number, y: number, z: number,
  sx: number, sy: number, sz: number,
  rx = 0, ry = 0, rz = 0, opts?: PartOpts,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, opts ?? { finish: curFinish }));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  tagPart(m);
  return m;
}

function ellip(r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, opts?: PartOpts): THREE.Mesh {
  return part(SPHERE, color, x, y, z, r * 2 * sx, r * 2 * sy, r * 2 * sz, 0, 0, 0, opts);
}

/** CapsuleGeometry(0.5, 1): total height 2 at scale.y = 1. */
function cap(r: number, len: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, opts?: PartOpts): THREE.Mesh {
  return part(CAPSULE, color, x, y, z, r * 2, len, r * 2, rx, ry, rz, opts);
}

function octa(r: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, opts?: PartOpts): THREE.Mesh {
  return part(OCTA, color, x, y, z, r * 2, r * 2, r * 2, rx, ry, rz, opts);
}

function drop(w: number, len: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, opts?: PartOpts): THREE.Mesh {
  return part(DROP, color, x, y, z, w * 2, len, w * 2, rx, ry, rz, opts);
}

function torus(r: number, tube: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, opts?: PartOpts): THREE.Mesh {
  return part(TORUS, color, x, y, z, r * 2, r * 2, tube, rx, ry, rz, opts);
}

function shiftColor(c: number, hue: number): number {
  const col = new THREE.Color(c);
  col.offsetHSL(hue, 0.12, 0.06);
  return col.getHex();
}

function mixColor(a: number, b: number, t: number): number {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

const UP = new THREE.Vector3(0, 1, 0);

/** Deterministic layered eyes with iris ring, pupil, twin catchlights and a sliding eyelid. */
function procEyes(g: THREE.Group, x: number, y: number, z: number, size: number, brow: number, lidColor: number): THREE.Group[] {
  const groups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * x, y, z);
    // Glossy clearcoat finish gives eyes a wet, lifelike catchlight in close-up PBR.
    eye.add(ellip(size * 0.78, 0xffffff, 0, 0, 0, 1, 1.2, 0.45, { finish: 'polish' }));
    eye.add(ellip(size * 0.54, brow, side * -0.012, -0.006, size * 0.16, 0.95, 1.15, 0.4, { finish: 'polish' }));
    eye.add(ellip(size * 0.34, 0x16202b, side * -0.018, -0.008, size * 0.28, 0.9, 1.05, 0.35, { finish: 'polish' }));
    eye.add(ellip(size * 0.16, 0xffffff, side * -0.055, size * 0.2, size * 0.4, 1, 1, 0.6, { finish: 'polish' }));
    eye.add(ellip(size * 0.08, 0xffffff, side * 0.04, -size * 0.2, size * 0.38, 1, 1, 0.6, { finish: 'polish' }));
    // Eyelid parks off-screen by default: adoptModel() copies transforms but ignores visible flags,
    // so overworld wild creatures never show a lid. setCreatureBlink() lowers it for blink frames.
    const lid = new THREE.Group();
    const openY = size * 1.3;
    const closedY = -size * 0.02;
    lid.position.y = 100;
    lid.visible = false;
    lid.add(ellip(size * 0.92, lidColor, 0, 0, size * 0.02, 1.06, 1.02, 0.58));
    lid.add(ellip(size * 0.88, 0x16202b, 0, -size * 0.84, size * 0.28, 1.02, 0.09, 0.24));
    eye.add(lid);
    eye.userData.lid = lid;
    eye.userData.openY = openY;
    eye.userData.closedY = closedY;
    g.add(eye);
    groups.push(eye);
  }
  return groups;
}

const smoothstep = (v: number): number => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

/** Natural periodic blink amount: 0 = open, 1 = fully closed (fast close, slightly softer open). */
export function blinkAmount(t: number, period = 3.1, phase = 0): number {
  const u = ((t + phase) % period + period) % period;
  const start = period - 0.17;
  if (u < start) return 0;
  if (u < start + 0.065) return smoothstep((u - start) / 0.065);
  if (u < start + 0.17) return 1 - smoothstep((u - start - 0.065) / 0.105);
  return 0;
}

/** Blink amount from a countdown timer (used by the battle scene's randomized blink schedule). */
export function blinkFromTimer(timer: number, dur = 0.14, close = 0.06): number {
  if (timer > 0 || timer <= -dur) return 0;
  const u = -timer;
  return u < close ? smoothstep(u / close) : 1 - smoothstep((u - close) / (dur - close));
}

/** Lowers eyelids + lash line over the eyes instead of flattening them into a bar. */
export function setCreatureBlink(eyes: THREE.Group[] | undefined, k: number): void {
  if (!eyes) return;
  const c = Math.max(0, Math.min(1, k));
  for (const eye of eyes) {
    const lid = eye.userData.lid as THREE.Group | undefined;
    if (lid) {
      const openY = eye.userData.openY as number;
      const closedY = eye.userData.closedY as number;
      lid.visible = c > 0.02;
      lid.position.y = openY + (closedY - openY) * c;
      lid.scale.y = 0.82 + 0.22 * c;
    }
    eye.scale.y = 1 - 0.08 * c;
  }
}

function procMouth(g: THREE.Group, y: number, z: number, w: number, dark: number): void {
  g.add(ellip(w * 0.5, dark, 0, y, z, 1, 0.42, 0.32));
  g.add(ellip(w * 0.16, 0xff9a9a, 0, y - w * 0.12, z + 0.01, 1, 0.55, 0.25));
}

/** Animated ear pivots (rotation.z stays 0 so the existing twitch animation is preserved). */
function procEars(g: THREE.Group, type: PukiType, accent: number, x: number, y: number, z: number, tr: CreatureTraits): THREE.Group[] {
  const pivots: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * x, y, z);
    const l = tr.earLen;
    if (type === 'water') {
      p.add(drop(0.16 * l, 0.42 * l, accent, s * 0.05, -0.08, 0, 0, 0, s * 0.55 + tr.earTilt));
      p.add(drop(0.10 * l, 0.32 * l, mixColor(accent, 0xffffff, 0.45), s * 0.06, -0.06, 0.04, 0, 0, s * 0.55 + tr.earTilt));
    } else if (type === 'grass') {
      p.add(drop(0.14 * l, 0.5 * l, accent, s * 0.03, 0, 0, 0, 0, s * 0.5 + tr.earTilt));
      p.add(cap(0.022 * l, 0.24 * l, mixColor(accent, 0xffffff, 0.5), s * 0.06, 0.16 * l, 0.03, 0, 0, s * 0.5 + tr.earTilt));
    } else if (type === 'rock') {
      p.add(octa(0.16 * l, accent, 0, 0.04, 0, 0.2, 0, s * -0.2 + tr.earTilt));
      p.add(octa(0.09 * l, mixColor(accent, 0xffffff, 0.3), s * 0.07, -0.08, 0.04, 0, 0, s * -0.35));
    } else if (type === 'electric') {
      p.add(part(BOX, accent, s * 0.02, 0.12 * l, 0, 0.08, 0.28 * l, 0.08, 0, 0, s * 0.25 + tr.earTilt, { emissive: accent }));
      p.add(part(BOX, mixColor(accent, 0xffffff, 0.4), s * 0.09, 0.28 * l, 0, 0.07, 0.2 * l, 0.07, 0, 0, s * -0.45));
      p.add(octa(0.07, 0xfff3b0, s * 0.13, 0.39 * l, 0, 0, 0, 0, { emissive: 0xffe066, finish: 'polish' }));
    } else if (type === 'fire') {
      p.add(drop(0.13 * l, 0.42 * l, accent, 0, 0, 0, 0, 0, s * -0.22 + tr.earTilt));
      p.add(drop(0.08 * l, 0.26 * l, 0xffe38a, s * 0.03, 0.1 * l, 0.02, 0, 0, s * -0.3, { emissive: 0xff9a3d, finish: 'polish' }));
    } else {
      p.add(cap(0.11 * l, 0.19 * l, accent, 0, 0, 0, 0, 0, s * -0.18 + tr.earTilt));
      p.add(ellip(0.07 * l, mixColor(accent, 0xffffff, 0.4), s * 0.02, -0.02, 0.06, 0.7, 1.1, 0.4));
    }
    g.add(p);
    pivots.push(p);
  }
  return pivots;
}

/** Multi-segment animated tail pivot with type-specific tip and procedural curl. */
function procTail(g: THREE.Group, type: PukiType, accent: number, x: number, y: number, z: number, tr: CreatureTraits, glow: number): THREE.Group {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  const curl = tr.tailCurl;
  const flourish = 1 + tr.stage * 0.16;
  const baseCol = type === 'fire' ? mixColor(accent, 0xff5a2a, 0.4) : accent;

  if (type === 'fire') {
    p.add(cap(0.11, 0.34 * flourish, baseCol, 0, 0.04, -0.16, -1.05, 0, curl * 0.4));
    p.add(drop(0.19 * flourish, 0.42 * flourish, 0xff7a3d, 0, 0.22, -0.42, -0.75, 0, curl, { emissive: glow, finish: 'polish' }));
    p.add(drop(0.11 * flourish, 0.28 * flourish, 0xffd166, 0, 0.42, -0.55, -0.55, 0, curl, { emissive: 0xff9a3d, finish: 'polish' }));
    if (tr.stage >= 1) p.add(drop(0.08, 0.2, 0xffe9a8, 0.12, 0.3, -0.5, -0.8, 0, -0.4, { emissive: 0xffb84d, finish: 'polish' }));
  } else if (type === 'water') {
    p.add(cap(0.12, 0.32 * flourish, baseCol, 0, 0, -0.16, -1.1, 0, curl * 0.5));
    p.add(drop(0.23 * flourish, 0.46 * flourish, mixColor(accent, 0xffffff, 0.25), 0, 0.06, -0.46, -1.25, 0, curl));
    if (tr.stage >= 1) {
      p.add(drop(0.13, 0.32, baseCol, -0.13, 0.02, -0.44, -1.25, 0, -0.35));
      p.add(drop(0.13, 0.32, baseCol, 0.13, 0.02, -0.44, -1.25, 0, 0.35));
    }
  } else if (type === 'grass') {
    p.add(cap(0.09, 0.26 * flourish, baseCol, 0, 0.04, -0.12, -1.0, 0, curl * 0.5));
    p.add(drop(0.18 * flourish, 0.46 * flourish, accent, 0, 0.1, -0.36, -1.2, 0, curl));
    p.add(cap(0.022, 0.22 * flourish, mixColor(accent, 0xffffff, 0.5), 0, 0.18, -0.44, -1.2, 0, curl));
  } else if (type === 'electric') {
    p.add(part(BOX, accent, 0, 0.02, -0.14, 0.12, 0.14, 0.32, -0.3, 0, curl * 0.4, { emissive: glow, finish: 'polish' }));
    p.add(part(BOX, accent, 0.08, 0.13, -0.36, 0.12, 0.14, 0.3, 0.25, 0, -0.3, { emissive: glow, finish: 'polish' }));
    p.add(octa(0.12 * flourish, 0xfff3b0, 0.14, 0.22, -0.54, 0, 0, 0, { emissive: 0xffd23f, finish: 'polish' }));
  } else if (type === 'rock') {
    p.add(octa(0.2 * flourish, baseCol, 0, 0, -0.18, 0.3, 0, curl));
    if (tr.stage >= 1) p.add(octa(0.13, mixColor(baseCol, 0xffffff, 0.25), 0.14, 0.12, -0.3, 0, 0.4, -0.3));
  } else {
    p.add(cap(0.12, 0.3 * flourish, baseCol, 0, 0, -0.16, -1.0, 0, curl * 0.5));
    p.add(ellip(0.16 * flourish, mixColor(baseCol, 0xffffff, 0.3), 0, 0.14, -0.38, 0.8, 1.25, 0.8));
  }
  g.add(p);
  return p;
}

/** Back / crown crest: the main silhouette differentiator across species and evolution stages. */
function procCrest(g: THREE.Group, tr: CreatureTraits, accent: number, light: number, y0: number, z0: number, glow: number): void {
  const n = tr.crestCount;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const x = t * 0.42;
    const y = y0 + (1 - Math.abs(t) * 1.2) * 0.1;
    const z = z0 - Math.abs(t) * 0.12;
    const sc = 1 + (1 - Math.abs(t)) * 0.28 + tr.stage * 0.08;
    if (tr.crest === 'flame') {
      g.add(drop(0.11 * sc, 0.28 * sc, accent, x, y, z, -0.35, 0, t * 0.5, { emissive: glow, finish: 'polish' }));
      g.add(drop(0.06 * sc, 0.17 * sc, 0xffd166, x, y + 0.12 * sc, z - 0.03, -0.35, 0, t * 0.5, { emissive: 0xffa03d, finish: 'polish' }));
    } else if (tr.crest === 'fin') {
      g.add(drop(0.12 * sc, 0.3 * sc, accent, x, y, z, -0.45, 0, t * 0.65));
    } else if (tr.crest === 'leaf') {
      g.add(drop(0.1 * sc, 0.32 * sc, accent, x, y, z, -0.3, 0, t * 0.7));
      g.add(cap(0.015, 0.16 * sc, light, x, y + 0.08 * sc, z + 0.02, -0.3, 0, t * 0.7));
    } else if (tr.crest === 'bolt') {
      g.add(part(BOX, accent, x, y + 0.06 * sc, z, 0.07, 0.22 * sc, 0.07, -0.2, 0, t * 0.7, { emissive: glow, finish: 'polish' }));
      g.add(octa(0.05 * sc, light, x, y + 0.19 * sc, z - 0.03, 0, 0, 0, { emissive: glow, finish: 'polish' }));
    } else if (tr.crest === 'crystal') {
      g.add(octa(0.13 * sc, accent, x, y + 0.05 * sc, z, 0.25, 0, t * 0.6));
      g.add(octa(0.07 * sc, light, x + 0.03, y + 0.14 * sc, z, 0, 0.4, -0.2));
    } else {
      g.add(drop(0.09 * sc, 0.22 * sc, accent, x, y, z, -0.2, 0, t * 0.55));
    }
  }
}

/** Surface markings projected onto the body ellipsoid: spots, stripes, patches or glowing runes. */
function procPattern(
  g: THREE.Group, tr: CreatureTraits,
  center: THREE.Vector3, radii: THREE.Vector3,
  accent: number, belly: number, light: number, glow: number,
): void {
  const q = new THREE.Quaternion();
  const normal = new THREE.Vector3();
  for (let i = 0; i < tr.patternCount; i++) {
    // Keep markings on flanks/back, away from the face (+Z front) and belly (-Y).
    const side = i % 2 ? 1 : -1;
    const az = side * (0.65 + tr.r() * 1.15);
    const pol = 0.65 + tr.r() * 1.25;
    normal.set(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az)).normalize();
    const x = center.x + normal.x * radii.x * 0.97;
    const y = center.y + normal.y * radii.y * 0.97;
    const z = center.z + normal.z * radii.z * 0.97;
    const sz = 0.06 + tr.r() * 0.045 + tr.stage * 0.01;
    q.setFromUnitVectors(UP, normal);
    let p: THREE.Mesh;
    if (tr.pattern === 'runes') {
      p = octa(sz * 0.8, accent, x, y, z, 0, 0, 0, { emissive: glow, finish: 'polish' });
      p.quaternion.copy(q);
    } else if (tr.pattern === 'stripes') {
      p = part(DISC, accent, x, y, z, sz * 0.4, 1, sz * 2.1);
      p.quaternion.copy(q);
      p.rotateY(0.35 + tr.r() * 0.4);
    } else {
      const s = tr.pattern === 'patches' ? 1.55 : 1;
      p = part(DISC, tr.pattern === 'patches' ? belly : light, x, y, z, sz * s, 1, sz * s * (0.85 + tr.r() * 0.4));
      p.quaternion.copy(q);
    }
    g.add(p);
  }
}

/** Optional hair/fur silhouette detail: tapered tufts on crown/cheeks, all instancer-tagged. */
function procFur(g: THREE.Group, tr: CreatureTraits, body: number, accent: number, yTop: number, r: number): void {
  const n = 6 + Math.floor(tr.r() * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + tr.r() * 0.4;
    const rad = r * (0.42 + tr.r() * 0.42);
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad * 0.85;
    const col = i % 3 === 0 ? mixColor(body, accent, 0.45) : body;
    g.add(drop(0.032 + tr.r() * 0.018, 0.11 + tr.r() * 0.09, col, x, yTop, z,
      (tr.r() - 0.5) * 0.4, a, (tr.r() - 0.5) * 0.5, { finish: 'fur' }));
  }
}

/**
 * Builds an original rounded low-poly Pukimon facing +Z with seeded procedural anatomy.
 * Signature is backwards compatible: omitting `seed` keeps one stable look per species.
 */
export function buildProceduralCreature(speciesId: string, shiny = false, seed?: number | string): THREE.Group {
  const sp = SPECIES[speciesId];
  const g = new THREE.Group();
  if (!sp) return g;

  const body = shiny ? shiftColor(sp.colors.body, 0.45) : sp.colors.body;
  const accent = shiny ? shiftColor(sp.colors.accent, 0.5) : sp.colors.accent;
  const belly = shiny ? shiftColor(sp.colors.belly, 0.42) : sp.colors.belly;
  const light = mixColor(accent, 0xffffff, 0.45);
  const dark = 0x16202b;
  const glow = shiny ? accent : (sp.type === 'electric' || sp.type === 'fire' ? accent : 0x000000);
  const tr = traitsFor(sp, seed);
  curFinish = tr.furry ? 'fur' : 'skin';
  const h = tr.head;
  const b = tr.bulk;
  const s = tr.sleek;

  let eyeGroups: THREE.Group[] = [];
  let earGroups: THREE.Group[] = [];
  let tail: THREE.Group | null = null;
  let patternCenter = new THREE.Vector3();
  let patternRadii = new THREE.Vector3();
  let crestY = 1.2;
  let crestZ = -0.2;
  let furY = 1.0;
  let furR = 0.3;

  if (sp.shape === 'quad') {
    g.add(ellip(0.46 * b, body, 0, 0.58, 0, 0.95, 0.78 * b, 1.15 * s));
    g.add(ellip(0.34 * b, belly, 0, 0.46, 0.1, 0.95, 0.7, 0.95));
    g.add(ellip(0.36 * h, body, 0, 0.98 * h, 0.46, 1, 0.95, 0.95));
    g.add(ellip(0.22 * tr.snout, belly, 0, 0.9 * h, 0.74 + 0.03 * tr.snout, 1, 0.75, 0.8));
    g.add(ellip(0.07, dark, 0, 0.94 * h, 0.92 + 0.03 * tr.snout, 1, 0.8, 0.8));
    earGroups = procEars(g, sp.type, accent, 0.22 * h, 1.32 * h, 0.42, tr);
    eyeGroups = procEyes(g, 0.17 * h, 1.04 * h, 0.78 + 0.02 * tr.snout, 0.115 * tr.eyeSize, accent, body);
    procMouth(g, 0.84 * h, 0.87 + 0.02 * tr.snout, 0.14, dark);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(cap(0.11 * s, 0.16 * s, accent, sx * 0.26 * b, 0.28, sz * 0.34, 0, 0, 0));
        g.add(ellip(0.15 * b, body, sx * 0.26 * b, 0.14, sz * 0.36, 0.85, 0.5, 0.9));
        if (tr.stage >= 1) g.add(octa(0.045, light, sx * 0.32 * b, 0.38, sz * 0.34, 0, 0, 0, { emissive: glow, finish: 'polish' }));
      }
    }
    tail = procTail(g, sp.type, accent, 0, 0.8, -0.56 * s, tr, glow);
    patternCenter = new THREE.Vector3(0, 0.58, 0);
    patternRadii = new THREE.Vector3(0.44 * b, 0.36 * b, 0.53 * s);
    crestY = 1.05;
    crestZ = -0.28;
    furY = 1.22 * h;
    furR = 0.26 * h;
  } else if (sp.shape === 'biped') {
    for (const sx of [-1, 1]) {
      g.add(cap(0.13 * s, 0.18 * s, accent, sx * 0.18, 0.23, 0, 0, 0, sx * -0.06));
      g.add(ellip(0.15 * b, body, sx * 0.18, 0.1, 0.1, 1, 0.55, 1.25));
    }
    g.add(ellip(0.36 * b, body, 0, 0.74, 0, 0.92, 1.08 * b, 0.78 * s));
    g.add(ellip(0.24 * b, belly, 0, 0.68, 0.2, 0.95, 0.95, 0.6));
    g.add(ellip(0.31 * h, body, 0, 1.3 * h, 0.04, 1, 0.96, 0.95));
    g.add(ellip(0.18 * tr.snout, belly, 0, 1.2 * h, 0.24, 1, 0.65, 0.6));
    earGroups = procEars(g, sp.type, accent, 0.2 * h, 1.64 * h, 0.02, tr);
    eyeGroups = procEyes(g, 0.15 * h, 1.36 * h, 0.28, 0.105 * tr.eyeSize, accent, body);
    procMouth(g, 1.16 * h, 0.34, 0.13, dark);
    for (const sx of [-1, 1]) {
      const arm = cap(0.09 * s, 0.2, accent, sx * 0.42 * b, 0.88, 0.02, 0, 0, sx * -0.18);
      g.add(arm, ellip(0.11 * b, body, sx * 0.48 * b, 0.62, 0.04, 0.95, 0.75, 0.95));
    }
    tail = procTail(g, sp.type, accent, 0, 0.72, -0.34 * s, tr, glow);
    patternCenter = new THREE.Vector3(0, 0.74, 0);
    patternRadii = new THREE.Vector3(0.33 * b, 0.39 * b, 0.28 * s);
    crestY = 1.58 * h;
    crestZ = -0.02;
    furY = 1.52 * h;
    furR = 0.22 * h;
  } else {
    g.add(ellip(0.5 * b, body, 0, 0.58, 0, 1, 0.92 * b, 0.95 * s));
    g.add(ellip(0.32 * b, belly, 0, 0.46, 0.3, 1, 0.82, 0.55));
    earGroups = procEars(g, sp.type, accent, 0.28 * h, 1.06 * h, 0, tr);
    eyeGroups = procEyes(g, 0.19 * h, 0.72 * h, 0.45, 0.12 * tr.eyeSize, accent, body);
    procMouth(g, 0.52 * h, 0.5, 0.15, dark);
    for (const sx of [-1, 1]) {
      g.add(ellip(0.17 * b, accent, sx * 0.32 * b, 0.5, 0.38, 0.7, 0.5, 0.5));
      g.add(ellip(0.17 * b, body, sx * 0.24 * b, 0.1, 0.1, 1, 0.55, 1.1));
    }
    tail = procTail(g, sp.type, accent, 0, 0.46, -0.46 * s, tr, glow);
    patternCenter = new THREE.Vector3(0, 0.58, 0);
    patternRadii = new THREE.Vector3(0.5 * b, 0.46 * b, 0.48 * s);
    crestY = 0.96;
    crestZ = -0.08;
    furY = 0.98 * h;
    furR = 0.38 * h;
  }

  if (tr.furry) procFur(g, tr, body, accent, furY, furR);

  const crest = new THREE.Group();
  g.add(crest);
  procCrest(crest, tr, accent, light, crestY, crestZ, glow);
  procPattern(g, tr, patternCenter, patternRadii, accent, belly, light, glow);

  // Evolved silhouettes gain a crest halo; shiny individuals get orbiting prism sparkles.
  const sparkles = new THREE.Group();
  g.add(sparkles);
  if (tr.ring) {
    crest.add(torus(0.34 * h, 0.65, accent, 0, crestY + 0.22, crestZ, Math.PI / 2, 0, 0, { emissive: glow, finish: 'polish' }));
  }
  if (shiny) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + tr.r() * 0.5;
      sparkles.add(octa(0.045, light, Math.cos(a) * 0.52, 0.75 + (i % 2) * 0.45, Math.sin(a) * 0.52, 0, a, 0.4, { emissive: accent }));
    }
  }

  g.userData.speciesId = speciesId;
  g.userData.shiny = shiny;
  g.userData.seed = seed ?? null;
  g.userData.eyes = eyeGroups;
  g.userData.ears = earGroups;
  g.userData.tail = tail;
  g.userData.crest = crest;
  g.userData.sparkles = sparkles;
  g.userData.traitStage = tr.stage;
  return g;
}
