import * as THREE from 'three';
import { SPECIES, type PukiType } from '../data/species';
import { finishTextures, type Finish } from './textures';

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export interface MatOpts {
  emissive?: number;
  opacity?: number;
  transparent?: boolean;
  rough?: number;
  finish?: Finish;
  metalness?: number;
  clearcoat?: number;
  sheen?: number;
}

const FINISH_DEFAULTS: Record<Finish, { rough: number; metalness: number }> = {
  matte:  { rough: 0.85, metalness: 0.05 },
  skin:   { rough: 0.82, metalness: 0.04 },
  fur:    { rough: 0.92, metalness: 0.0 },
  polish: { rough: 0.32, metalness: 0.08 },
  scale:  { rough: 0.62, metalness: 0.08 },
  stone:  { rough: 0.88, metalness: 0.03 },
  wood:   { rough: 0.80, metalness: 0.02 },
  metal:  { rough: 0.34, metalness: 0.62 },
};

/**
 * Shared PBR material factory. Default `skin` finish attaches cached procedural normal +
 * roughness maps; identical finishes share the same texture objects, so instancing buckets
 * stay grouped by geometry × finish × roughness instead of exploding per colour.
 */
export function mat(color: number, opts: MatOpts = {}): THREE.MeshStandardMaterial {
  const finish: Finish = opts.finish ?? 'skin';
  const def = FINISH_DEFAULTS[finish];
  const rough = opts.rough ?? def.rough;
  const metalness = opts.metalness ?? def.metalness;
  const clearcoat = opts.clearcoat ?? 0;
  const sheen = opts.sheen ?? 0;
  const key = `${color}|${opts.emissive ?? 0}|${opts.opacity ?? 1}|${opts.transparent ?? false}|${rough}|${metalness}|${finish}|${clearcoat}|${sheen}`;
  let m = matCache.get(key);
  if (!m) {
    const tex = finishTextures(finish);
    const physical = clearcoat > 0 || sheen > 0;
    const Ctor = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    m = new Ctor({
      color,
      flatShading: false,
      roughness: rough,
      metalness,
      normalMap: tex?.normal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex?.roughness ?? null,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissive ? 0.45 : 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      ...(physical ? { clearcoat, clearcoatRoughness: 0.18, sheen, sheenRoughness: 0.82 } : {}),
    }) as THREE.MeshStandardMaterial;
    m.userData.finish = finish;
    matCache.set(key, m);
  }
  return m;
}

// Unit geometries shared with the world batcher: every part is a scaled copy of one of these,
// so the same geometry uuid is produced on both sides.
export const UNIT_BOX = (): THREE.BufferGeometry => new THREE.BoxGeometry(1, 1, 1);
export const UNIT_CONE = (): THREE.BufferGeometry => new THREE.ConeGeometry(0.5, 1, 6);
export const UNIT_SPHERE = (): THREE.BufferGeometry => new THREE.SphereGeometry(0.5, 8, 6);
// Procedural-modeling primitives: distinct geometry types automatically get their own
// Instancer buckets via geoKey(), so richer anatomy stays batched instead of adding per-part draws.
export const UNIT_CAPSULE = (): THREE.BufferGeometry => new THREE.CapsuleGeometry(0.5, 1, 3, 8);
export const UNIT_OCTA = (): THREE.BufferGeometry => new THREE.OctahedronGeometry(0.5, 0);
export const UNIT_TORUS = (): THREE.BufferGeometry => new THREE.TorusGeometry(0.5, 0.16, 5, 12);
export const UNIT_DISC = (): THREE.BufferGeometry => new THREE.CylinderGeometry(0.5, 0.5, 0.06, 10);
export const UNIT_DROP = (): THREE.BufferGeometry => new THREE.LatheGeometry(
  [new THREE.Vector2(0, 0), new THREE.Vector2(0.32, 0.16), new THREE.Vector2(0.42, 0.44), new THREE.Vector2(0.28, 0.78), new THREE.Vector2(0.08, 1), new THREE.Vector2(0, 1.04)],
  8,
);

/** Geometry identity used to share instancing buckets (serialisable, survives module order). */
export function geoKey(geo: THREE.BufferGeometry): string {
  const p = (geo as unknown as { parameters?: Record<string, unknown> }).parameters ?? {};
  const n = (k: string): number => (typeof p[k] === 'number' ? Math.round(p[k] as number) : 0);
  const pts = Array.isArray(p.points) ? p.points.length : 0;
  return `${geo.type}:${n('segments')}:${n('heightSegments')}:${n('widthSegments')}:${n('radialSegments')}:${n('tubularSegments')}:${n('capSegments')}:${n('detail')}:${pts}`;
}

/**
 * Material identity with the `color` channel removed: white materials become a shared instancing
 * template and the real colour travels per instance (instanceColor), so hundreds of colours share
 * one draw call. `keepColor` marks materials whose colour must stay on the material.
 */
export function matKey(m: THREE.MeshStandardMaterial): string {
  const color = m.userData.keepColor ? m.color.getHex() : 0xffffff;
  const nm = (m.normalMap?.userData?.texKey as string) ?? '';
  const rm = (m.roughnessMap?.userData?.texKey as string) ?? '';
  const p = m as THREE.MeshPhysicalMaterial;
  const cc = p.clearcoat ?? 0;
  const ccr = p.clearcoatRoughness ?? 0;
  const sh = p.sheen ?? 0;
  return `${m.type}|${color}|${m.emissive.getHex()}|${m.roughness}|${m.metalness}|${m.transparent ? m.opacity : 1}|${m.flatShading ? 1 : 0}|${m.emissiveIntensity.toFixed(3)}|${m.side}|${nm}|${rm}|${cc}|${ccr}|${sh}`;
}

export const BOX = UNIT_BOX();
export const CONE = UNIT_CONE();
export const SPHERE = UNIT_SPHERE();
export const CAPSULE = UNIT_CAPSULE();
export const OCTA = UNIT_OCTA();
export const TORUS = UNIT_TORUS();
export const DISC = UNIT_DISC();
export const DROP = UNIT_DROP();

/** Marks a mesh as a batchable low-poly part (unit geometry + shared material). */
export function tagPart(m: THREE.Mesh): void {
  m.userData.part = true;
}

export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat(color, opts));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  tagPart(m);
  return m;
}

function ellip(r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(SPHERE, mat(color, opts));
  m.scale.set(r * 2 * sx, r * 2 * sy, r * 2 * sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  tagPart(m);
  return m;
}

function cone(r: number, h: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(CONE, mat(color, opts));
  m.scale.set(r * 2, h, r * 2);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  m.castShadow = true;
  tagPart(m);
  return m;
}

function makeEyes(g: THREE.Group, x: number, y: number, z: number, size = 0.12): THREE.Group[] {
  const groups: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * x, y, z);
    const white = ellip(size * 0.72, 0xffffff, 0, 0, 0, 1, 1.15, 0.5);
    const pupil = ellip(size * 0.45, 0x16202b, side * -0.02, 0, size * 0.25, 1, 1.1, 0.45);
    const shine = ellip(size * 0.17, 0xffffff, side * -0.06, size * 0.18, size * 0.42, 1, 1, 1);
    eye.add(white, pupil, shine);
    g.add(eye);
    groups.push(eye);
  }
  return groups;
}

function mouth(g: THREE.Group, y: number, z: number, w = 0.16, color = 0x16202b): THREE.Mesh {
  const m = ellip(w * 0.5, color, 0, y, z, 1, 0.45, 0.35);
  g.add(m);
  return m;
}

function addEars(g: THREE.Group, type: PukiType, accent: number, body: number, x: number, y: number, z: number): THREE.Group[] {
  const pivots: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * x, y, z);
    if (type === 'water') {
      const ear = ellip(0.14, accent, 0, -0.04, 0, 0.7, 1.35, 0.55);
      ear.rotation.z = s * 0.5;
      p.add(ear);
    } else if (type === 'grass') {
      const leaf = ellip(0.13, accent, 0, 0, 0, 0.55, 1.5, 0.4);
      leaf.rotation.z = s * 0.55;
      p.add(leaf);
    } else if (type === 'rock') {
      p.add(cone(0.12, 0.28, accent, 0, 0, 0, 0, s * -0.2));
    } else {
      p.add(cone(0.16, type === 'electric' ? 0.46 : 0.36, type === 'normal' ? body : accent, 0, 0, 0, 0, s * -0.18));
    }
    g.add(p);
    pivots.push(p);
  }
  return pivots;
}

function addTail(g: THREE.Group, type: PukiType, accent: number, x: number, y: number, z: number): THREE.Group {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  if (type === 'fire') {
    p.add(cone(0.16, 0.55, 0xff7a3d, 0, 0.08, 0, -1.0), ellip(0.11, 0xffd166, 0, 0.3, -0.28, 1, 1.25, 1));
  } else if (type === 'water') {
    p.add(cone(0.22, 0.5, accent, 0, 0, 0, -1.1));
  } else if (type === 'grass') {
    const t = ellip(0.16, accent, 0, 0, 0, 0.7, 1.6, 0.5);
    t.rotation.x = -0.8;
    p.add(t);
  } else if (type === 'electric') {
    p.add(box(0.14, 0.16, 0.36, accent, 0, 0, -0.12));
    p.add(box(0.14, 0.16, 0.3, accent, 0.1, 0.12, -0.36));
    p.add(cone(0.1, 0.26, 0xffcf4a, 0.16, 0.2, -0.52, -0.9));
  } else if (type === 'rock') {
    p.add(ellip(0.2, accent, 0, 0, 0, 1, 0.9, 1));
  } else {
    p.add(ellip(0.16, accent, 0, 0, 0, 1, 1, 1));
  }
  g.add(p);
  return p;
}

function shiftColor(c: number, hue: number): number {
  const col = new THREE.Color(c);
  col.offsetHSL(hue, 0.12, 0.06);
  return col.getHex();
}

/** Builds an original rounded low-poly Pukimon facing +Z. */
export function buildCreature(speciesId: string, shiny = false): THREE.Group {
  const sp = SPECIES[speciesId];
  const g = new THREE.Group();
  if (!sp) return g;
  const body = shiny ? shiftColor(sp.colors.body, 0.45) : sp.colors.body;
  const accent = shiny ? shiftColor(sp.colors.accent, 0.5) : sp.colors.accent;
  const belly = shiny ? shiftColor(sp.colors.belly, 0.42) : sp.colors.belly;
  const type = sp.type;
  let eyeGroups: THREE.Group[] = [];
  let earGroups: THREE.Group[] = [];
  let tail: THREE.Group | null = null;

  if (sp.shape === 'quad') {
    g.add(ellip(0.46, body, 0, 0.58, 0, 0.95, 0.78, 1.15));
    g.add(ellip(0.34, belly, 0, 0.46, 0.1, 0.95, 0.7, 0.95));
    g.add(ellip(0.36, body, 0, 0.98, 0.46, 1, 0.95, 0.95));
    g.add(ellip(0.22, belly, 0, 0.9, 0.74, 1, 0.75, 0.75));
    g.add(ellip(0.07, 0x16202b, 0, 0.94, 0.9, 1, 0.8, 0.8));
    earGroups = addEars(g, type, accent, body, 0.22, 1.32, 0.42);
    eyeGroups = makeEyes(g, 0.17, 1.04, 0.78, 0.115);
    mouth(g, 0.84, 0.87, 0.14);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(ellip(0.14, accent, sx * 0.26, 0.26, sz * 0.34, 0.8, 1.1, 0.8));
        g.add(ellip(0.15, body, sx * 0.26, 0.14, sz * 0.36, 0.85, 0.5, 0.9));
      }
    }
    tail = addTail(g, type, accent, 0, 0.8, -0.56);
    if (type === 'rock') {
      for (let i = 0; i < 3; i++) g.add(cone(0.11, 0.24, accent, 0, 0.98 - i * 0.14, -0.22 - i * 0.22, -0.5));
    }
  } else if (sp.shape === 'biped') {
    g.add(ellip(0.16, accent, -0.18, 0.22, 0, 0.9, 1.25, 0.95));
    g.add(ellip(0.16, accent, 0.18, 0.22, 0, 0.9, 1.25, 0.95));
    g.add(ellip(0.15, body, -0.18, 0.1, 0.1, 1, 0.55, 1.25));
    g.add(ellip(0.15, body, 0.18, 0.1, 0.1, 1, 0.55, 1.25));
    g.add(ellip(0.36, body, 0, 0.74, 0, 0.92, 1.08, 0.78));
    g.add(ellip(0.24, belly, 0, 0.68, 0.2, 0.95, 0.95, 0.6));
    g.add(ellip(0.31, body, 0, 1.3, 0.04, 1, 0.96, 0.95));
    g.add(ellip(0.18, belly, 0, 1.2, 0.24, 1, 0.65, 0.55));
    earGroups = addEars(g, type, accent, body, 0.2, 1.64, 0.02);
    eyeGroups = makeEyes(g, 0.15, 1.36, 0.28, 0.105);
    mouth(g, 1.16, 0.34, 0.13);
    for (const s of [-1, 1]) {
      const arm = ellip(0.1, accent, s * 0.42, 0.86, 0.02, 0.85, 1.9, 0.85);
      arm.rotation.z = s * -0.18;
      g.add(arm, ellip(0.11, body, s * 0.48, 0.62, 0.04, 0.95, 0.75, 0.95));
    }
    tail = addTail(g, type, accent, 0, 0.72, -0.34);
    if (type === 'grass') {
      g.add(ellip(0.12, accent, 0, 1.68, 0.02, 0.55, 1.7, 0.4));
      g.add(ellip(0.1, 0x7ed957, 0.1, 1.82, 0.04, 1.1, 0.55, 0.5));
    }
  } else {
    g.add(ellip(0.5, body, 0, 0.58, 0, 1, 0.92, 0.95));
    g.add(ellip(0.32, belly, 0, 0.46, 0.3, 1, 0.82, 0.55));
    earGroups = addEars(g, type, accent, body, 0.28, 1.06, 0);
    eyeGroups = makeEyes(g, 0.19, 0.72, 0.45, 0.12);
    mouth(g, 0.52, 0.5, 0.15);
    for (const s of [-1, 1]) {
      g.add(ellip(0.17, accent, s * 0.32, 0.5, 0.38, 0.7, 0.5, 0.5));
      g.add(ellip(0.17, accent, s * 0.24, 0.1, 0.1, 1, 0.55, 1.1));
    }
    tail = addTail(g, type, accent, 0, 0.46, -0.46);
    if (type === 'electric') {
      g.add(cone(0.1, 0.3, accent, -0.14, 1.3, 0, 0, 0.25));
      g.add(cone(0.1, 0.3, accent, 0.14, 1.3, 0, 0, -0.25));
    }
  }
  g.userData.speciesId = speciesId;
  g.userData.shiny = shiny;
  g.userData.eyes = eyeGroups;
  g.userData.ears = earGroups;
  g.userData.tail = tail;
  return g;
}

export interface TrainerOptions {
  skin?: number;
  hair?: number;
  pants?: number;
  hat?: boolean;
  hatColor?: number;
  backpack?: boolean;
  cap?: boolean;
  gender?: 'male' | 'female';
  /** 'mira' builds the Pukímon 3D trainer look (female: Loki, canonical Meadow; male: Ush, matching counterpart). */
  style?: 'classic' | 'mira';
}

/** Chibi trainer following the Pukímon 3D character studio: visible bangs, no cat-ear headphones. */
function buildMiraStyleTrainer(shirtColor: number, opts: TrainerOptions): THREE.Group {
  const female = (opts.gender ?? 'female') === 'female';
  const g = new THREE.Group();
  const skin = opts.skin ?? (female ? 0xf6d7c0 : 0xf0c8a2);
  const hair = opts.hair ?? (female ? 0xe9ecf2 : 0x2d2622);
  const hairShade = female ? 0xd9d7e8 : 0x1f1a17;
  const pants = opts.pants ?? (female ? 0x3b6fa8 : 0x2d3f58);
  const accent = female ? 0x2f6fdc : 0x8fd3f0;
  const shoe = female ? 0xe04a4a : 0x2f6fdc;
  const sole = female ? 0x2f6fdc : 0xffffff;
  const shirtMat = mat(shirtColor);
  const recolorable: THREE.Mesh[] = [];

  // hips & legs: full thighs connect under the belt down to knees, then calves/socks/shoes
  g.add(ellip(0.21, pants, 0, 0.54, 0, 1.8, 0.55, 0.95));
  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(female ? -0.15 : -0.16, 0.56, 0);
  legR.position.set(female ? 0.15 : 0.16, 0.56, 0);
  for (const [leg, sx] of [[legL, -1], [legR, 1]] as const) {
    // upper thigh (denim shorts for Loki, long trousers for Ush)
    leg.add(ellip(0.125, pants, 0, female ? -0.11 : -0.10, 0, 1, female ? 1.05 : 1.15, 1.0));
    if (female) {
      leg.add(ellip(0.128, 0xf0a03a, 0, -0.22, 0, 1.02, 0.12, 1.02));
      leg.add(ellip(0.095, skin, 0, -0.29, 0, 1, 1.05, 1));
    } else {
      leg.add(ellip(0.115, pants, 0, -0.27, 0, 1, 1.0, 1));
    }
    leg.add(ellip(0.093, 0xffffff, 0, -0.41, 0, 1, 0.85, 1));
    leg.add(ellip(0.095, accent, 0, -0.375, 0, 1, 0.12, 1.02));
    leg.add(ellip(0.13, shoe, 0, -0.49, 0.06, 0.95, 0.50, 1.35));
    leg.add(ellip(0.135, sole, 0, -0.535, 0.06, 1, 0.16, 1.36));
    leg.add(box(0.09, 0.02, 0.12, 0xffffff, 0, -0.455, 0.11));
    leg.userData.side = sx;
  }
  g.add(legL, legR);

  // torso: zip jacket, tee, collar, shoulder panels, belt & capsule pouches
  const torso = new THREE.Mesh(SPHERE, shirtMat);
  torso.scale.set(female ? 0.68 : 0.72, 0.66, 0.44);
  torso.position.set(0, 0.86, 0);
  torso.castShadow = true;
  tagPart(torso);
  recolorable.push(torso);
  g.add(torso);
  g.add(ellip(0.17, 0xffffff, 0, 0.90, 0.16, 1, 1.15, 0.5));
  g.add(ellip(0.16, 0xffffff, 0, 1.16, 0.04, 1, 0.24, 0.9));
  for (const s of [-1, 1]) {
    g.add(ellip(0.10, 0xffffff, s * (female ? 0.26 : 0.28), 1.06, 0, 1, 0.55, 0.9));
    g.add(ellip(0.055, 0xe04a4a, s * 0.14, 0.58, 0.16, 1, 1, 0.7));
    g.add(ellip(0.057, 0xffffff, s * 0.14, 0.58, 0.16, 1, 0.28, 0.72));
  }
  g.add(ellip(0.17, accent, 0, 0.60, 0.02, 2.05, 0.22, 1.05));
  g.add(ellip(0.17, 0x252f3d, 0, 0.58, 0.02, 2.05, 0.25, 1.1));
  g.add(box(0.09, 0.07, 0.04, 0xffcf4a, 0, 0.58, 0.19));

  if (opts.backpack !== false) {
    g.add(ellip(0.21, 0x3b4a5c, 0, 0.90, -0.26, 1, 1.1, 0.7));
    g.add(ellip(0.10, 0xe0a53a, 0, 0.84, -0.38, 1, 0.6, 0.4));
  }

  // arms
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  const armX = female ? 0.36 : 0.39;
  armL.position.set(-armX, 1.06, 0);
  armR.position.set(armX, 1.06, 0);
  for (const arm of [armL, armR]) {
    const sleeve = ellip(0.085, shirtColor, 0, -0.18, 0, 1, 2.1, 1);
    sleeve.material = shirtMat;
    recolorable.push(sleeve);
    arm.add(sleeve);
    arm.add(ellip(0.086, accent, 0, -0.36, 0, 1, 0.38, 1));
    arm.add(ellip(0.075, skin, 0, -0.44, 0, 1, 1, 1));
  }
  g.add(armL, armR);

  // oversized chibi head
  g.add(ellip(0.30, skin, 0, 1.41, 0, 1, 1.0, 0.98));
  g.add(ellip(0.31, hair, 0, 1.53, -0.03, 1, 0.72, 1.0));

  // signature visible bangs with gaps + curved side strands
  for (const x of [-0.09, -0.03, 0.03, 0.09]) {
    g.add(ellip(0.042, hair, x, 1.545, 0.22 - Math.abs(x) * 0.16, 0.78, 1.45, 0.55));
  }
  for (const s of [-1, 1]) {
    g.add(ellip(0.085, hair, s * 0.24, 1.45, 0.09, 0.65, 1.5, 0.8));
  }
  if (female) {
    // classic silver-white side ponytail on the right
    g.add(ellip(0.055, 0xe04a4a, 0.29, 1.54, -0.06, 1, 0.8, 1));
    g.add(ellip(0.11, hair, 0.31, 1.48, -0.07, 0.9, 1.35, 0.9));
    g.add(ellip(0.12, hair, 0.41, 1.28, -0.12, 0.8, 1.6, 0.8));
    g.add(ellip(0.085, hairShade, 0.44, 1.02, -0.16, 0.7, 1.5, 0.7));
  } else {
    // short textured dark fringe for the male counterpart
    for (const x of [-0.08, 0, 0.08]) {
      g.add(ellip(0.055, hairShade, x, 1.58, 0.20, 0.9, 1.0, 0.5));
    }
  }

  // eyes: large amber-brown for Loki, dark brown for Ush
  const eyes: THREE.Group[] = [];
  const eyeR = female ? 0.065 : 0.055;
  const irisCol = female ? 0x8a4b22 : 0x4a3124;
  const ringCol = female ? 0xd8933c : 0x7a5238;
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.115, 1.42, 0.265);
    eye.add(ellip(eyeR, 0xffffff, 0, 0, 0, 0.95, 1.15, 0.45));
    eye.add(ellip(eyeR * 0.74, irisCol, 0, -0.005, 0.02, 0.95, 1.15, 0.4));
    eye.add(ellip(eyeR * 0.55, ringCol, 0, -0.01, 0.035, 0.9, 1.0, 0.3));
    eye.add(ellip(eyeR * 0.36, 0x231610, 0, -0.005, 0.045, 0.9, 1.05, 0.25));
    eye.add(ellip(0.012, 0xffffff, 0.014, 0.025, 0.06, 1, 1, 0.4));
    g.add(eye);
    eyes.push(eye);
    if (!female) g.add(box(0.10, 0.018, 0.02, hair, s * 0.115, 1.485, 0.28));
    if (female) g.add(ellip(0.04, 0xf3b3a0, s * 0.19, 1.34, 0.25, 1, 0.6, 0.3));
  }
  g.add(ellip(female ? 0.025 : 0.032, 0xd98a72, 0, 1.32, 0.285, 1, 0.55, 0.4));

  // trainer cap raised high enough that every bang lock stays visible; no cat-ear headphones
  if (opts.hat) {
    const hc = opts.hatColor ?? 0xffcf4a;
    g.add(ellip(0.30, hc, 0, 1.74, -0.02, 1, 0.42, 1));
    g.add(ellip(0.25, hc, 0, 1.66, 0.25, 1.05, 0.12, 0.75));
  } else if (opts.cap !== false) {
    const capBase = female ? 0xe04a4a : 0x2f6fdc;
    g.add(ellip(0.30, capBase, 0, 1.74, -0.02, 1, 0.42, 1));
    g.add(ellip(0.21, 0xffffff, 0, 1.70, 0.15, 1, 0.6, 0.65));
    g.add(ellip(0.06, capBase, 0, 1.72, 0.29, 1, 1, 0.35));
    g.add(ellip(0.028, 0xffcf4a, 0, 1.72, 0.315, 1, 1, 0.3));
    g.add(ellip(0.25, capBase, 0, 1.665, 0.25, 1.05, 0.12, 0.75));
  }

  g.userData.legs = [legL, legR];
  g.userData.arms = [armL, armR];
  g.userData.shirtMats = [shirtMat];
  g.userData.shirtColor = shirtColor;
  // The shirt material is the shared template: outfit changes recolour only the listed parts
  // (per-instance colour in the world batcher), never the shared material itself.
  g.userData.recolorable = recolorable;
  g.userData.eyes = eyes;
  g.userData.gender = female ? 'female' : 'male';
  g.userData.style = 'mira';
  return g;
}

/** Rounded stylized trainer facing +Z with animatable limbs. */
export function buildTrainer(shirtColor: number, opts: TrainerOptions = {}): THREE.Group {
  if (opts.style === 'mira') return buildMiraStyleTrainer(shirtColor, opts);
  const g = new THREE.Group();
  const skin = opts.skin ?? 0xf2c9a0;
  const hair = opts.hair ?? 0x3b2a20;
  const pants = opts.pants ?? 0x2d3f58;
  const shirtMats: THREE.MeshStandardMaterial[] = [];

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.16, 0.56, 0);
  legR.position.set(0.16, 0.56, 0);
  for (const [leg, sx] of [[legL, -1], [legR, 1]] as const) {
    leg.add(ellip(0.12, pants, 0, -0.27, 0, 0.95, 2.2, 1.0));
    leg.add(ellip(0.14, 0x1d2633, 0, -0.53, 0.07, 1, 0.5, 1.35));
    leg.userData.side = sx;
  }
  g.add(legL, legR);

  const recolorable: THREE.Mesh[] = [];
  const shirtMat = mat(shirtColor);
  const torso = new THREE.Mesh(SPHERE, shirtMat);
  torso.scale.set(0.68, 0.66, 0.44);
  torso.position.set(0, 0.86, 0);
  torso.castShadow = true;
  tagPart(torso);
  recolorable.push(torso);
  shirtMats.push(shirtMat);
  g.add(torso);
  g.add(ellip(0.17, 0xffcf4a, 0, 0.58, 0.02, 2.0, 0.35, 1.1));

  if (opts.backpack !== false) {
    g.add(ellip(0.22, 0x3b4a5c, 0, 0.9, -0.26, 1, 1.15, 0.7));
    g.add(ellip(0.12, 0xe0a53a, 0, 0.82, -0.38, 1, 0.6, 0.4));
  }

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.37, 1.08, 0);
  armR.position.set(0.37, 1.08, 0);
  for (const arm of [armL, armR]) {
    const sleeve = ellip(0.085, shirtColor, 0, -0.18, 0, 1, 2.2, 1);
    sleeve.material = shirtMat;
    recolorable.push(sleeve);
    arm.add(sleeve);
    arm.add(ellip(0.09, skin, 0, -0.48, 0, 1, 1.05, 1));
  }
  g.add(armL, armR);

  g.add(ellip(0.26, skin, 0, 1.42, 0, 1, 1.02, 0.98));
  // hair cap
  g.add(ellip(0.27, hair, 0, 1.54, -0.03, 1, 0.72, 1.0));
  g.add(ellip(0.1, hair, -0.22, 1.44, 0.04, 0.7, 1.2, 0.8));
  g.add(ellip(0.1, hair, 0.22, 1.44, 0.04, 0.7, 1.2, 0.8));
  // eyes
  const eyes: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.1, 1.44, 0.235);
    eye.add(ellip(0.05, 0xffffff, 0, 0, 0, 1, 1.1, 0.5));
    eye.add(ellip(0.03, 0x16202b, 0, 0, 0.02, 1, 1.1, 0.5));
    g.add(eye);
    eyes.push(eye);
  }
  g.add(ellip(0.035, 0xe8a17a, 0, 1.35, 0.25, 1, 0.7, 0.5));

  if (opts.hat) {
    const hc = opts.hatColor ?? 0xffcf4a;
    g.add(ellip(0.3, hc, 0, 1.66, 0, 1, 0.35, 1));
    g.add(ellip(0.2, hc, 0, 1.78, 0, 1, 0.6, 1));
    g.add(ellip(0.24, hc, 0, 1.62, 0.24, 1.1, 0.16, 0.8));
  } else if (opts.cap !== false) {
    g.add(ellip(0.27, shirtColor, 0, 1.66, -0.01, 1, 0.45, 1));
    g.add(ellip(0.23, shirtColor, 0, 1.62, 0.22, 1.05, 0.16, 0.85));
  }

  g.userData.legs = [legL, legR];
  g.userData.arms = [armL, armR];
  g.userData.shirtMats = [shirtMat];
  g.userData.shirtColor = shirtColor;
  // The shirt material is the shared template: outfit changes recolour only the listed parts
  // (per-instance colour in the world batcher), never the shared material itself.
  g.userData.recolorable = recolorable;
  g.userData.eyes = eyes;
  return g;
}

export function buildBike(): THREE.Group {
  const g = new THREE.Group();
  const frame = 0x2f8fd6;
  const tire = 0x1d2633;
  const metal = 0xb8c4cf;
  const seatCol = 0x4a3222;
  const basket = 0xd9b36a;

  const tube = (y1: number, z1: number, y2: number, z2: number, w: number, color: number, x = 0): THREE.Mesh => {
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.hypot(dy, dz);
    const m = new THREE.Mesh(BOX, mat(color));
    m.scale.set(w, len, w);
    m.position.set(x, (y1 + y2) / 2, (z1 + z2) / 2);
    m.rotation.x = Math.atan2(dz, dy);
    m.castShadow = true;
    return m;
  };

  const wheels: THREE.Group[] = [];
  for (const z of [0.52, -0.52]) {
    const wheel = new THREE.Group();
    wheel.position.set(0, 0.32, z);
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 6, 14), mat(tire));
    t.rotation.y = Math.PI / 2;
    t.castShadow = true;
    wheel.add(t);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 12), mat(metal));
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);
    const spokeA = new THREE.Mesh(BOX, mat(metal));
    spokeA.scale.set(0.02, 0.5, 0.02);
    const spokeB = new THREE.Mesh(BOX, mat(metal));
    spokeB.scale.set(0.02, 0.02, 0.5);
    const hub = new THREE.Mesh(SPHERE, mat(0x6f7c88));
    hub.scale.setScalar(0.09);
    wheel.add(spokeA, spokeB, hub);
    g.add(wheel);
    wheels.push(wheel);
  }

  // frame
  g.add(tube(0.36, 0.0, 0.86, -0.18, 0.05, frame));
  g.add(tube(0.36, 0.0, 0.82, 0.4, 0.055, frame));
  g.add(tube(0.86, -0.18, 0.92, 0.34, 0.05, frame));
  for (const sx of [-0.055, 0.055]) {
    g.add(tube(0.36, 0.0, 0.32, -0.52, 0.035, frame, sx));
    g.add(tube(0.86, -0.18, 0.32, -0.52, 0.035, frame, sx));
    g.add(tube(0.92, 0.34, 0.32, 0.52, 0.04, frame, sx));
  }
  g.add(tube(0.92, 0.34, 1.06, 0.34, 0.045, metal));

  // handlebar + grips + bell
  const bar = new THREE.Mesh(BOX, mat(tire));
  bar.scale.set(0.54, 0.045, 0.045);
  bar.position.set(0, 1.06, 0.34);
  bar.castShadow = true;
  g.add(bar);
  for (const sx of [-0.24, 0.24]) {
    const grip = new THREE.Mesh(BOX, mat(0x2a3340));
    grip.scale.set(0.11, 0.055, 0.065);
    grip.position.set(sx, 1.06, 0.34);
    g.add(grip);
  }
  const bell = new THREE.Mesh(SPHERE, mat(0xffcf4a));
  bell.scale.setScalar(0.09);
  bell.position.set(0.14, 1.12, 0.34);
  g.add(bell);

  // seat, rear rack, front basket
  const saddle = new THREE.Mesh(BOX, mat(seatCol));
  saddle.scale.set(0.24, 0.07, 0.32);
  saddle.position.set(0, 0.9, -0.2);
  saddle.rotation.x = -0.05;
  saddle.castShadow = true;
  g.add(saddle);
  const rack = new THREE.Mesh(BOX, mat(metal));
  rack.scale.set(0.2, 0.03, 0.3);
  rack.position.set(0, 0.7, -0.58);
  rack.castShadow = true;
  g.add(rack);
  const basketMesh = new THREE.Mesh(BOX, mat(basket));
  basketMesh.scale.set(0.32, 0.22, 0.26);
  basketMesh.position.set(0, 0.82, 0.5);
  basketMesh.castShadow = true;
  g.add(basketMesh);
  const basketInner = new THREE.Mesh(BOX, mat(0x8a6a3a));
  basketInner.scale.set(0.26, 0.04, 0.2);
  basketInner.position.set(0, 0.93, 0.5);
  g.add(basketInner);

  // crank + pedals
  const crank = new THREE.Group();
  crank.position.set(0, 0.36, 0);
  const armA = new THREE.Mesh(BOX, mat(metal));
  armA.scale.set(0.03, 0.035, 0.34);
  armA.position.set(-0.1, 0, 0);
  const armB = new THREE.Mesh(BOX, mat(metal));
  armB.scale.set(0.03, 0.035, 0.34);
  armB.position.set(0.1, 0, 0);
  const pedalA = new THREE.Mesh(BOX, mat(tire));
  pedalA.scale.set(0.14, 0.035, 0.09);
  pedalA.position.set(-0.16, 0, 0.17);
  const pedalB = new THREE.Mesh(BOX, mat(tire));
  pedalB.scale.set(0.14, 0.035, 0.09);
  pedalB.position.set(0.16, 0, -0.17);
  crank.add(armA, armB, pedalA, pedalB);
  g.add(crank);

  // kickstand
  const stand = new THREE.Mesh(BOX, mat(0x3b4652));
  stand.scale.set(0.03, 0.03, 0.32);
  stand.position.set(0.1, 0.18, -0.08);
  stand.rotation.x = 0.5;
  stand.rotation.z = 0.35;
  g.add(stand);

  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  g.userData.wheels = wheels;
  g.userData.crank = crank;
  return g;
}
