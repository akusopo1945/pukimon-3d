import * as THREE from 'three';
import { BLOCKED, getMap, tileAt, type MapDef } from '../data/maps';
import { box, mat } from './models';

const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const CONE = new THREE.ConeGeometry(0.5, 1, 5);

const COLORS = {
  grassA: 0x6cbf5a,
  grassB: 0x63b552,
  pathA: 0xdcc48f,
  pathB: 0xd2b981,
  water: 0x3f8fd6,
  waterBed: 0x2f6f8f,
  trunk: 0x7a5230,
  leafA: 0x2f8f4e,
  leafB: 0x3aa35c,
  rock: 0x8b8f96,
  wall: 0xf2e6c9,
  wallB: 0xe7d8b6,
  roof: 0xc8553d,
  roofB: 0xb3452f,
  centerWall: 0xf7efe0,
  centerRoof: 0xe0566f,
  door: 0x5b3a21,
  sign: 0xb07d48,
  fence: 0xa9793f,
  flower: 0xff6f91,
  flowerB: 0xffd23f,
  tallGrass: 0x3e9b4a,
  tallGrassB: 0x348a41,
};

function addPlane(parent: THREE.Object3D, color: number, x: number, y: number, z: number, w = 1, d = 1, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(PLANE, mat(color, { rough: 1 }));
  m.scale.set(w, 1, d);
  m.position.set(x, y, z);
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

export class World {
  readonly group = new THREE.Group();
  readonly map: MapDef;
  private water: { mesh: THREE.Mesh; phase: number }[] = [];
  private elapsed = 0;

  constructor(mapId: string) {
    this.map = getMap(mapId);
    this.build();
  }

  private build(): void {
    const map = this.map;
    const h = map.rows.length;
    const w = map.rows[0].length;
    const g = this.group;

    addPlane(g, 0x3f7d4a, w / 2, -0.06, h / 2, w + 10, h + 10);

    for (let z = 0; z < h; z++) {
      for (let x = 0; x < w; x++) {
        const ch = map.rows[z][x];
        const cx = x + 0.5;
        const cz = z + 0.5;
        const alt = (x + z) % 2 === 0;

        if (ch === '=' || ch === 'D') {
          addPlane(g, alt ? COLORS.pathA : COLORS.pathB, cx, 0.01, cz);
        } else if (ch === '~') {
          addPlane(g, COLORS.waterBed, cx, 0.01, cz);
        } else {
          addPlane(g, alt ? COLORS.grassA : COLORS.grassB, cx, 0.01, cz);
        }

        switch (ch) {
          case ',': {
            for (let i = 0; i < 4; i++) {
              const blade = new THREE.Mesh(CONE, mat(alt ? COLORS.tallGrass : COLORS.tallGrassB));
              const ox = ((i % 2) - 0.5) * 0.5;
              const oz = (Math.floor(i / 2) - 0.5) * 0.5;
              blade.scale.set(0.34, 0.46 + (i % 2) * 0.12, 0.34);
              blade.position.set(cx + ox, 0.22, cz + oz);
              blade.castShadow = true;
              g.add(blade);
            }
            break;
          }
          case 'F': {
            const stem = box(0.06, 0.28, 0.06, 0x2f8f4e, cx, 0.14, cz);
            g.add(stem);
            g.add(box(0.2, 0.12, 0.2, alt ? COLORS.flower : COLORS.flowerB, cx, 0.32, cz));
            break;
          }
          case 'T': {
            g.add(box(0.26, 0.9, 0.26, COLORS.trunk, cx, 0.45, cz));
            g.add(box(0.86, 0.8, 0.86, alt ? COLORS.leafA : COLORS.leafB, cx, 1.28, cz));
            g.add(box(0.56, 0.5, 0.56, alt ? COLORS.leafB : COLORS.leafA, cx, 1.85, cz));
            break;
          }
          case '#': {
            const r = box(0.92, 0.82, 0.92, COLORS.rock, cx, 0.41, cz);
            r.rotation.y = ((x * 7 + z * 13) % 5) * 0.08;
            g.add(r);
            g.add(box(0.5, 0.3, 0.5, 0xa3a8b0, cx, 0.92, cz));
            break;
          }
          case 'H':
          case 'o': {
            const isCenter = ch === 'o';
            const wallCol = isCenter ? COLORS.centerWall : alt ? COLORS.wall : COLORS.wallB;
            g.add(box(0.98, 2.0, 0.98, wallCol, cx, 1.0, cz));
            g.add(box(1.02, 0.42, 1.02, isCenter ? COLORS.centerRoof : alt ? COLORS.roof : COLORS.roofB, cx, 2.21, cz));
            if (!isCenter && (x + z) % 3 === 0 && !'Ho'.includes(map.rows[z + 1]?.[x] ?? 'T')) {
              g.add(box(0.36, 0.36, 0.04, 0x8fd3ff, cx, 1.35, cz + 0.5, { emissive: 0x3f8fd6 }));
            }
            break;
          }
          case 'D': {
            addPlane(g, 0x7a5230, cx, 0.02, cz);
            g.add(box(0.14, 1.7, 0.2, COLORS.door, cx - 0.42, 0.85, cz));
            g.add(box(0.14, 1.7, 0.2, COLORS.door, cx + 0.42, 0.85, cz));
            g.add(box(0.98, 0.18, 0.24, COLORS.door, cx, 1.72, cz));
            break;
          }
          case 'S': {
            g.add(box(0.12, 0.7, 0.12, COLORS.trunk, cx, 0.35, cz));
            g.add(box(0.72, 0.46, 0.1, COLORS.sign, cx, 0.82, cz));
            g.add(box(0.56, 0.08, 0.04, 0x6b4a2f, cx, 0.86, cz + 0.06));
            break;
          }
          case 'f': {
            g.add(box(0.9, 0.16, 0.14, COLORS.fence, cx, 0.55, cz));
            g.add(box(0.14, 0.62, 0.14, COLORS.fence, cx - 0.36, 0.31, cz));
            g.add(box(0.14, 0.62, 0.14, COLORS.fence, cx + 0.36, 0.31, cz));
            break;
          }
          case '~': {
            const m = box(1.0, 0.1, 1.0, COLORS.water, cx, 0.04, cz, { transparent: true, opacity: 0.82, rough: 0.2 });
            m.castShadow = false;
            m.receiveShadow = true;
            g.add(m);
            this.water.push({ mesh: m, phase: (x + z) * 0.7 });
            break;
          }
        }
      }
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const w of this.water) {
      w.mesh.position.y = 0.04 + Math.sin(this.elapsed * 2 + w.phase) * 0.02;
    }
  }
}

export function tileAtWorld(map: MapDef, x: number, z: number): string {
  return tileAt(map, Math.floor(x), Math.floor(z));
}

export function canStand(map: MapDef, x: number, z: number, radius = 0.3): boolean {
  const pts: [number, number][] = [
    [x - radius, z - radius],
    [x + radius, z - radius],
    [x - radius, z + radius],
    [x + radius, z + radius],
  ];
  for (const [px, pz] of pts) {
    if (BLOCKED.has(tileAt(map, Math.floor(px), Math.floor(pz)))) return false;
  }
  return true;
}
