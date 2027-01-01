import * as THREE from 'three';
import { SPECIES, type PukiType } from '../data/species';

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: number, opts: { emissive?: number; opacity?: number; transparent?: boolean; rough?: number } = {}): THREE.MeshStandardMaterial {
  const key = `${color}-${opts.emissive ?? 0}-${opts.opacity ?? 1}-${opts.transparent ?? false}-${opts.rough ?? 0.85}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      roughness: opts.rough ?? 0.85,
      metalness: 0.05,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissive ? 0.45 : 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
    matCache.set(key, m);
  }
  return m;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CONE = new THREE.ConeGeometry(0.5, 1, 8);
const SPHERE = new THREE.SphereGeometry(0.5, 10, 8);

export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat(color, opts));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function ellip(r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(SPHERE, mat(color, opts));
  m.scale.set(r * 2 * sx, r * 2 * sy, r * 2 * sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cone(r: number, h: number, color: number, x: number, y: number, z: number, rx = 0, rz = 0, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(CONE, mat(color, opts));
  m.scale.set(r * 2, h, r * 2);
  m.position.set(x, y, z);
  m.rotation.set(rx, 0, rz);
  m.castShadow = true;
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
}

/** Rounded stylized trainer facing +Z with animatable limbs. */
export function buildTrainer(shirtColor: number, opts: TrainerOptions = {}): THREE.Group {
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

  const shirtMat = mat(shirtColor).clone();
  const torso = new THREE.Mesh(SPHERE, shirtMat);
  torso.scale.set(0.68, 0.66, 0.44);
  torso.position.set(0, 0.86, 0);
  torso.castShadow = true;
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
  g.userData.shirtMats = shirtMats;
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
