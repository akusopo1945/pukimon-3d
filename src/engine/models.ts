import * as THREE from 'three';
import { SPECIES } from '../data/species';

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
const CONE = new THREE.ConeGeometry(0.5, 1, 6);
const SPHERE = new THREE.SphereGeometry(0.5, 8, 6);

export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, opts?: Parameters<typeof mat>[1]): THREE.Mesh {
  const m = new THREE.Mesh(BOX, mat(color, opts));
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cone(r: number, h: number, color: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(CONE, mat(color));
  m.scale.set(r * 2, h, r * 2);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function sphere(r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = new THREE.Mesh(SPHERE, mat(color));
  m.scale.set(r * 2 * sx, r * 2 * sy, r * 2 * sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function eyes(g: THREE.Group, x: number, y: number, z: number, size = 0.1): void {
  g.add(box(size, size * 1.25, size * 0.6, 0x16202b, -x, y, z));
  g.add(box(size, size * 1.25, size * 0.6, 0x16202b, x, y, z));
  g.add(box(size * 0.35, size * 0.35, size * 0.3, 0xffffff, -x - size * 0.15, y + size * 0.25, z + size * 0.25));
  g.add(box(size * 0.35, size * 0.35, size * 0.3, 0xffffff, x - size * 0.15, y + size * 0.25, z + size * 0.25));
}

/** Builds an original low-poly Pukimon facing +Z. */
export function buildCreature(speciesId: string): THREE.Group {
  const sp = SPECIES[speciesId];
  const g = new THREE.Group();
  if (!sp) return g;
  const { body, accent, belly } = sp.colors;

  if (sp.shape === 'quad') {
    g.add(box(0.85, 0.58, 1.0, body, 0, 0.62, 0));
    g.add(box(0.66, 0.34, 0.86, belly, 0, 0.44, 0.08));
    g.add(box(0.62, 0.56, 0.56, body, 0, 0.98, 0.5));
    g.add(box(0.34, 0.26, 0.24, belly, 0, 0.88, 0.82));
    g.add(box(0.1, 0.08, 0.06, 0x16202b, 0, 0.9, 0.95));
    const earL = box(0.16, 0.3, 0.14, accent, -0.22, 1.36, 0.42);
    earL.rotation.z = 0.22;
    const earR = box(0.16, 0.3, 0.14, accent, 0.22, 1.36, 0.42);
    earR.rotation.z = -0.22;
    g.add(earL, earR);
    eyes(g, 0.18, 1.03, 0.78, 0.11);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(box(0.2, 0.38, 0.24, accent, sx * 0.28, 0.19, sz * 0.33));
      }
    }
    const tail = cone(0.16, 0.55, accent, 0, 0.88, -0.62);
    tail.rotation.x = -1.0;
    g.add(tail);
  } else if (sp.shape === 'biped') {
    g.add(box(0.24, 0.4, 0.26, accent, -0.18, 0.2, 0));
    g.add(box(0.24, 0.4, 0.26, accent, 0.18, 0.2, 0));
    g.add(box(0.64, 0.68, 0.5, body, 0, 0.74, 0));
    g.add(box(0.4, 0.4, 0.12, belly, 0, 0.68, 0.24));
    g.add(box(0.58, 0.52, 0.52, body, 0, 1.3, 0.04));
    g.add(cone(0.14, 0.36, accent, -0.2, 1.68, 0.02));
    g.add(cone(0.14, 0.36, accent, 0.2, 1.68, 0.02));
    eyes(g, 0.16, 1.34, 0.31, 0.11);
    g.add(box(0.14, 0.42, 0.18, accent, -0.42, 0.84, 0));
    g.add(box(0.14, 0.42, 0.18, accent, 0.42, 0.84, 0));
    const tail = cone(0.2, 0.55, accent, 0, 0.8, -0.48);
    tail.rotation.x = 1.05;
    g.add(tail);
  } else {
    g.add(sphere(0.56, body, 0, 0.6, 0, 1, 0.9, 0.95));
    g.add(sphere(0.34, belly, 0, 0.46, 0.3, 1, 0.85, 0.55));
    g.add(cone(0.16, 0.36, accent, -0.3, 1.1, 0));
    g.add(cone(0.16, 0.36, accent, 0.3, 1.1, 0));
    eyes(g, 0.2, 0.72, 0.47, 0.12);
    g.add(box(0.16, 0.12, 0.06, accent, -0.36, 0.56, 0.4));
    g.add(box(0.16, 0.12, 0.06, accent, 0.36, 0.56, 0.4));
    g.add(box(0.22, 0.14, 0.3, accent, -0.24, 0.08, 0.1));
    g.add(box(0.22, 0.14, 0.3, accent, 0.24, 0.08, 0.1));
    g.add(box(0.18, 0.14, 0.3, accent, 0, 0.48, -0.52));
  }
  g.userData.speciesId = speciesId;
  return g;
}

/** Blocky trainer facing +Z with animatable limbs. */
export function buildTrainer(shirtColor: number): THREE.Group {
  const g = new THREE.Group();
  const skin = 0xf2c9a0;
  const pants = 0x2d3f58;

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.16, 0.56, 0);
  legR.position.set(0.16, 0.56, 0);
  for (const [leg, sx] of [[legL, -1], [legR, 1]] as const) {
    const m = box(0.22, 0.54, 0.24, pants, 0, -0.27, 0);
    leg.add(m);
    leg.add(box(0.25, 0.12, 0.34, 0x1d2633, 0, -0.52, 0.06));
    leg.userData.side = sx;
  }
  g.add(legL, legR);

  g.add(box(0.6, 0.6, 0.36, shirtColor, 0, 0.87, 0));
  g.add(box(0.62, 0.1, 0.38, 0xffcf4a, 0, 0.6, 0));
  g.add(box(0.4, 0.42, 0.2, 0x3b4a5c, 0, 0.92, -0.28));

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.4, 1.1, 0);
  armR.position.set(0.4, 1.1, 0);
  for (const arm of [armL, armR]) {
    arm.add(box(0.16, 0.48, 0.18, shirtColor, 0, -0.22, 0));
    arm.add(box(0.17, 0.14, 0.19, skin, 0, -0.5, 0));
  }
  g.add(armL, armR);

  g.add(box(0.48, 0.46, 0.46, skin, 0, 1.42, 0));
  g.add(box(0.52, 0.16, 0.5, 0xffcf4a, 0, 1.68, 0));
  g.add(box(0.5, 0.08, 0.28, 0xffcf4a, 0, 1.61, 0.34));
  g.add(box(0.09, 0.12, 0.06, 0x16202b, -0.13, 1.44, 0.24));
  g.add(box(0.09, 0.12, 0.06, 0x16202b, 0.13, 1.44, 0.24));

  g.userData.legs = [legL, legR];
  g.userData.arms = [armL, armR];
  return g;
}
