import * as THREE from 'three';

/**
 * Procedural PBR texture synthesis (normal + roughness maps) with zero external assets.
 * Pure DataTexture generation works in both the browser and the Node test runner.
 * Maps are tileable, cached once per finish, and tagged with `texKey` so `matKey()`
 * keeps instancing buckets deterministic and collision-free.
 */

export type Finish = 'matte' | 'skin' | 'fur' | 'polish' | 'scale' | 'stone' | 'wood' | 'metal';

const SIZE = 128;

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function tileNoise(x: number, y: number, period: number, seed: number): number {
  const fx = x * period;
  const fy = y * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0 % period, y0 % period, seed);
  const b = hash2(x1, y0 % period, seed);
  const c = hash2(x0 % period, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 3, base = 8): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = base;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(x, y, p, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function heightField(finish: Finish): Float32Array {
  const h = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      let val = 0.5;
      switch (finish) {
        case 'skin':
          val = fbm(u, v, 11, 3, 10) * 0.78 + fbm(u, v, 53, 2, 24) * 0.22;
          break;
        case 'fur': {
          // Directional hair strands with a gentle organic wobble.
          const wobble = (fbm(u, v, 71, 2, 8) - 0.5) * 0.04;
          const strands = Math.sin((u + wobble) * Math.PI * 2 * 34) * 0.5 + 0.5;
          val = strands * 0.56 + fbm(u, v, 19, 2, 16) * 0.44;
          break;
        }
        case 'polish':
          val = fbm(u, v, 31, 2, 16) * 0.6 + 0.2;
          break;
        case 'scale': {
          const sx = Math.sin((u * 14 + v * 7) * Math.PI * 2);
          const sy = Math.sin((v * 14 - u * 7) * Math.PI * 2);
          val = Math.pow(Math.abs(sx * sy), 0.65) * 0.7 + fbm(u, v, 41, 2, 16) * 0.3;
          break;
        }
        case 'stone': {
          const coarse = fbm(u, v, 23, 3, 6);
          const crack = Math.abs(fbm(u, v, 89, 2, 12) - 0.5);
          val = coarse * 0.75 + Math.min(1, crack * 4) * 0.25;
          break;
        }
        case 'wood': {
          const grain = Math.sin((u * 24 + fbm(u, v, 17, 2, 6) * 2.5) * Math.PI * 2) * 0.5 + 0.5;
          val = grain * 0.6 + fbm(u, v, 61, 2, 16) * 0.4;
          break;
        }
        case 'metal': {
          const brush = Math.sin(v * Math.PI * 2 * 90) * 0.5 + 0.5;
          val = brush * 0.35 + fbm(u, v, 97, 2, 16) * 0.65;
          break;
        }
        default:
          val = 0.5;
      }
      h[y * SIZE + x] = val;
    }
  }
  return h;
}

const FINISH_SPEC: Record<Finish, { strength: number; rLo: number; rHi: number; repeat: number }> = {
  matte:  { strength: 0.25, rLo: 0.78, rHi: 0.94, repeat: 2 },
  skin:   { strength: 0.65, rLo: 0.70, rHi: 0.90, repeat: 2 },
  fur:    { strength: 1.05, rLo: 0.82, rHi: 1.00, repeat: 3 },
  polish: { strength: 0.20, rLo: 0.20, rHi: 0.40, repeat: 2 },
  scale:  { strength: 0.95, rLo: 0.52, rHi: 0.82, repeat: 2 },
  stone:  { strength: 1.10, rLo: 0.78, rHi: 0.98, repeat: 2 },
  wood:   { strength: 0.80, rLo: 0.68, rHi: 0.90, repeat: 2 },
  metal:  { strength: 0.55, rLo: 0.24, rHi: 0.46, repeat: 2 },
};

export interface TexturePair {
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
}

const cache = new Map<Finish, TexturePair>();

/** Returns the cached normal + roughness map pair for a PBR finish (`matte` has none). */
export function finishTextures(finish: Finish): TexturePair | null {
  if (finish === 'matte') return null;
  const hit = cache.get(finish);
  if (hit) return hit;
  const spec = FINISH_SPEC[finish];
  const h = heightField(finish);
  const nData = new Uint8Array(SIZE * SIZE * 4);
  const rData = new Uint8Array(SIZE * SIZE * 4);
  const at = (x: number, y: number): number => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * spec.strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * spec.strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * SIZE + x) * 4;
      nData[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nData[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nData[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nData[i + 3] = 255;
      const r = Math.round((spec.rLo + (spec.rHi - spec.rLo) * at(x, y)) * 255);
      rData[i] = r;
      rData[i + 1] = r;
      rData[i + 2] = r;
      rData[i + 3] = 255;
    }
  }
  const make = (data: Uint8Array, key: string): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(spec.repeat, spec.repeat);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 2;
    tex.userData.texKey = key;
    tex.needsUpdate = true;
    return tex;
  };
  const pair: TexturePair = {
    normal: make(nData, `${finish}:normal`),
    roughness: make(rData, `${finish}:rough`),
  };
  cache.set(finish, pair);
  return pair;
}

/** Diagnostic helper: number of distinct procedural texture pairs generated so far. */
export function finishTextureCount(): number {
  return cache.size;
}
