import * as THREE from 'three';
import { BLOCKED, getMap, tileAt, type MapDef } from '../data/maps';
import { REGIONS, type RegionPalette } from '../data/regions';
import { buildTrainer, mat } from './models';

const CHUNK = 32;
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CONE = new THREE.ConeGeometry(0.5, 1, 6);
const SPHERE = new THREE.SphereGeometry(0.5, 8, 6);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

interface Bucket {
  geo: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  cast: boolean;
  receive: boolean;
}

interface WaterMesh {
  mesh: THREE.InstancedMesh;
  phase: number;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export class World {
  readonly group = new THREE.Group();
  readonly map: MapDef;
  readonly palette: RegionPalette;
  private buckets = new Map<string, Bucket>();
  private water: WaterMesh[] = [];
  private npcGroups: { group: THREE.Group; phase: number }[] = [];
  private hiddenMeshes = new Map<string, { mesh: THREE.Mesh; phase: number }>();
  private hiddenCollected: (x: number, z: number) => boolean;
  private gardenStage: (x: number, z: number) => number;
  private gardenMeshes = new Map<string, THREE.Group>();
  private dummy = new THREE.Object3D();
  private elapsed = 0;
  private swayUniforms: { value: number }[] = [];

  constructor(mapId: string, hiddenCollected?: (x: number, z: number) => boolean, gardenStage?: (x: number, z: number) => number) {
    this.map = getMap(mapId);
    this.palette = (REGIONS[this.map.region] ?? REGIONS.palmwind).palette;
    this.hiddenCollected = hiddenCollected ?? (() => false);
    this.gardenStage = gardenStage ?? (() => 0);
  }

  private add(
    kind: string,
    geo: THREE.BufferGeometry,
    color: number,
    opts: Parameters<typeof mat>[1],
    cast: boolean,
    receive: boolean,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}|${kind}:${color}:${opts ? JSON.stringify(opts) : ''}:${cast ? 1 : 0}:${receive ? 1 : 0}`;
    let b = this.buckets.get(key);
    if (!b) {
      let material: THREE.Material = mat(color, opts);
      if (kind === 'cone') {
        const u = { value: 0 };
        this.swayUniforms.push(u);
        const m = material as THREE.MeshStandardMaterial;
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = u;
          shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             vec4 swayWp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
             float swayK = smoothstep(-0.5, 0.5, position.y);
             transformed.x += sin(uTime * 2.0 + swayWp.x * 0.9 + swayWp.z * 0.7) * 0.1 * swayK;
             transformed.z += cos(uTime * 1.6 + swayWp.x * 0.6) * 0.05 * swayK;`,
          );
        };
        m.needsUpdate = true;
      }
      b = { geo, material, matrices: [], cast, receive };
      this.buckets.set(key, b);
    }
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    b.matrices.push(this.dummy.matrix.clone());
  }

  private addBox(color: number, opts: Parameters<typeof mat>[1], cast: boolean, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0): void {
    this.add('box', BOX, color, opts, cast, true, x, y, z, w, h, d, rx, ry, rz);
  }

  private addPlane(color: number, x: number, y: number, z: number): void {
    this.add('plane', PLANE, color, { rough: 1 }, false, true, x, y, z, 1, 1, 1);
  }

  private addTile(x: number, z: number, ch: string): void {
    const p = this.palette;
    const cave = !!this.map.cave;
    const indoor = this.map.id === 'center' || this.map.id === 'home' || cave;
    const cx = x + 0.5;
    const cz = z + 0.5;
    const alt = (x + z) % 2 === 0;

    if (indoor) {
      if (cave) {
        this.addPlane(ch === '=' || ch === 'D' ? (alt ? 0x5a554e : 0x524d46) : (alt ? 0x4b4742 : 0x433f3a), cx, 0.01, cz);
      } else {
        this.addPlane(ch === '=' || ch === 'D' ? (alt ? 0xb89468 : 0xae8a5f) : 0xcdb78f, cx, 0.01, cz);
      }
    } else if (ch === '=' || ch === 'D') {
      this.addPlane(alt ? p.pathA : p.pathB, cx, 0.01, cz);
    } else if (ch === '~') {
      this.addPlane(p.waterBed, cx, 0.01, cz);
    } else if (ch === 'L') {
      this.addPlane(0x3a2a26, cx, 0.01, cz);
    } else {
      this.addPlane(alt ? p.grassA : p.grassB, cx, 0.01, cz);
    }

    switch (ch) {
      case ',': {
        for (let i = 0; i < 4; i++) {
          const ox = ((i % 2) - 0.5) * 0.5;
          const oz = (Math.floor(i / 2) - 0.5) * 0.5;
          const h = 0.46 + (i % 2) * 0.12;
          this.add('cone', CONE, alt ? 0x3e9b4a : 0x348a41, undefined, true, true, cx + ox, 0.22, cz + oz, 0.34, h, 0.34);
        }
        break;
      }
      case 'F': {
        this.addBox(0x2f8f4e, undefined, true, cx, 0.14, cz, 0.06, 0.28, 0.06);
        this.addBox(alt ? 0xff6f91 : 0xffd23f, undefined, true, cx, 0.32, cz, 0.2, 0.12, 0.2);
        break;
      }
      case 'T': {
        this.addBox(p.trunk, undefined, true, cx, 0.45, cz, 0.26, 0.9, 0.26);
        this.addBox(alt ? p.leafA : p.leafB, undefined, true, cx, 1.28, cz, 0.86, 0.8, 0.86);
        this.addBox(alt ? p.leafB : p.leafA, undefined, true, cx, 1.85, cz, 0.56, 0.5, 0.56);
        break;
      }
      case '#': {
        if (indoor) {
          if (cave) {
            this.addBox(alt ? 0x3a3836 : 0x343230, undefined, true, cx, 1.0, cz, 0.98, 2.0, 0.98);
            this.addBox(0x262422, undefined, true, cx, 2.05, cz, 1.02, 0.18, 1.02);
          } else {
            this.addBox(alt ? 0xf2e6c9 : 0xe7d8b6, undefined, true, cx, 1.0, cz, 0.98, 2.0, 0.98);
            this.addBox(0x8a6a4a, undefined, true, cx, 2.05, cz, 1.02, 0.18, 1.02);
          }
        } else {
          this.addBox(p.rock, undefined, true, cx, 0.41, cz, 0.92, 0.82, 0.92, ((x * 7 + z * 13) % 5) * 0.08);
          this.addBox(0xa3a8b0, undefined, true, cx, 0.92, cz, 0.5, 0.3, 0.5);
        }
        break;
      }
      case 'H':
      case 'o': {
        const isCenter = ch === 'o';
        const wallCol = isCenter ? 0xf7efe0 : alt ? 0xf2e6c9 : 0xe7d8b6;
        this.addBox(wallCol, undefined, true, cx, 1.0, cz, 0.98, 2.0, 0.98);
        this.addBox(isCenter ? 0xe0566f : alt ? 0xc8553d : 0xb3452f, undefined, true, cx, 2.21, cz, 1.02, 0.42, 1.02);
        if (!isCenter && (x + z) % 3 === 0 && !'Ho'.includes(this.map.rows[z + 1]?.[x] ?? 'T')) {
          this.addBox(0x8fd3ff, { emissive: 0x3f8fd6 }, false, cx, 1.35, cz + 0.5, 0.36, 0.36, 0.04);
        }
        break;
      }
      case 'D': {
        this.addPlane(0x7a5230, cx, 0.02, cz);
        this.addBox(0x5b3a21, undefined, true, cx - 0.42, 0.85, cz, 0.14, 1.7, 0.2);
        this.addBox(0x5b3a21, undefined, true, cx + 0.42, 0.85, cz, 0.14, 1.7, 0.2);
        this.addBox(0x5b3a21, undefined, true, cx, 1.72, cz, 0.98, 0.18, 0.24);
        break;
      }
      case 'S': {
        this.addBox(p.trunk, undefined, true, cx, 0.35, cz, 0.12, 0.7, 0.12);
        this.addBox(0xb07d48, undefined, true, cx, 0.82, cz, 0.72, 0.46, 0.1);
        this.addBox(0x6b4a2f, undefined, true, cx, 0.86, cz + 0.06, 0.56, 0.08, 0.04);
        break;
      }
      case 'f': {
        this.addBox(0xa9793f, undefined, true, cx, 0.55, cz, 0.9, 0.16, 0.14);
        this.addBox(0xa9793f, undefined, true, cx - 0.36, 0.31, cz, 0.14, 0.62, 0.14);
        this.addBox(0xa9793f, undefined, true, cx + 0.36, 0.31, cz, 0.14, 0.62, 0.14);
        break;
      }
      case '~': {
        this.add('box', BOX, p.water, { transparent: true, opacity: 0.8, rough: 0.15 }, false, true, cx, 0.04, cz, 1, 0.1, 1);
        const foamOpts = { emissive: 0xdff6ff, transparent: true, opacity: 0.78, rough: 0.3 };
        const at = (dx: number, dz: number) => this.map.rows[z + dz]?.[x + dx];
        if (at(0, -1) !== undefined && at(0, -1) !== '~') this.addBox(0xffffff, foamOpts, false, cx, 0.1, cz - 0.45, 0.92, 0.04, 0.1);
        if (at(0, 1) !== undefined && at(0, 1) !== '~') this.addBox(0xffffff, foamOpts, false, cx, 0.1, cz + 0.45, 0.92, 0.04, 0.1);
        if (at(-1, 0) !== undefined && at(-1, 0) !== '~') this.addBox(0xffffff, foamOpts, false, cx - 0.45, 0.1, cz, 0.1, 0.04, 0.92);
        if (at(1, 0) !== undefined && at(1, 0) !== '~') this.addBox(0xffffff, foamOpts, false, cx + 0.45, 0.1, cz, 0.1, 0.04, 0.92);
        break;
      }
      case 'L': {
        this.add('box', BOX, p.lava, { emissive: 0xff3a00, rough: 0.4 }, false, false, cx, 0.03, cz, 1, 0.08, 1);
        break;
      }
    }
  }

  private finalize(): void {
    for (const [key, b] of this.buckets) {
      const mesh = new THREE.InstancedMesh(b.geo, b.material, b.matrices.length);
      for (let i = 0; i < b.matrices.length; i++) mesh.setMatrixAt(i, b.matrices[i]);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = b.cast;
      mesh.receiveShadow = b.receive;
      mesh.frustumCulled = true;
      this.group.add(mesh);
      if (key.includes('|box:') && b.material === mat(this.palette.water, { transparent: true, opacity: 0.82, rough: 0.2 })) {
        this.water.push({ mesh, phase: this.water.length * 1.3 });
      }
    }
    this.buckets.clear();
  }

  private buildNpcs(): void {
    const skins = [0xf2c9a0, 0xd9a06f, 0x8d5a3b, 0xffdfc4];
    const hairs = [0x3b2a20, 0x1f1a17, 0x8a4b2a, 0xd9c07a, 0x9aa0a8, 0x5b3a8a];
    const pantsCols = [0x2d3f58, 0x3b2f4a, 0x2f4a3f, 0x4a3b2d];
    for (const npc of this.map.npcs) {
      let h = 0;
      for (let i = 0; i < npc.id.length; i++) h = (h * 31 + npc.id.charCodeAt(i)) >>> 0;
      const warden = npc.id.startsWith('warden_');
      const g = buildTrainer(npc.color, {
        skin: skins[h % skins.length],
        hair: hairs[(h >> 3) % hairs.length],
        pants: pantsCols[(h >> 5) % pantsCols.length],
        hat: warden || h % 7 === 0,
        hatColor: warden ? 0xffcf4a : (h % 2 ? 0xff6f91 : 0x4ad8ff),
        backpack: h % 3 === 0,
        cap: !warden,
      });
      if (npc.id === 'kid') g.scale.setScalar(0.82);
      else if (npc.id === 'elder') g.scale.setScalar(0.94);
      g.position.set(npc.x + 0.5, 0, npc.z + 0.5);
      g.rotation.y = npc.facing ?? Math.PI;
      this.group.add(g);
      this.npcGroups.push({ group: g, phase: (npc.x * 0.7 + npc.z * 1.3) % 6 });
    }
    this.buildLandmark();
    for (const h of this.map.hidden ?? []) {
      if (this.hiddenCollected(h.x, h.z)) continue;
      const mesh = new THREE.Mesh(BOX, mat(0xffcf4a, { emissive: 0xffa000, rough: 0.3 }));
      mesh.scale.set(0.28, 0.28, 0.28);
      mesh.position.set(h.x + 0.5, 0.45, h.z + 0.5);
      mesh.rotation.set(0.5, 0.7, 0.2);
      mesh.castShadow = true;
      this.group.add(mesh);
      this.hiddenMeshes.set(`${h.x},${h.z}`, { mesh, phase: (h.x + h.z) * 0.6 });
    }
    for (const plot of this.map.garden ?? []) {
      const g = this.makeGardenMesh(this.gardenStage(plot.x, plot.z));
      g.position.set(plot.x + 0.5, 0, plot.z + 0.5);
      this.group.add(g);
      this.gardenMeshes.set(`${plot.x},${plot.z}`, g);
    }
  }

  private makeGardenMesh(stage: number): THREE.Group {
    const g = new THREE.Group();
    const add = (color: number, x: number, y: number, z: number, w: number, h: number, d: number) => {
      const m = new THREE.Mesh(BOX, mat(color));
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.castShadow = true;
      g.add(m);
    };
    add(0x6b4a2f, 0, 0.06, 0, 0.74, 0.12, 0.74);
    if (stage >= 1) add(0x9b6a3f, 0, 0.18, 0, 0.16, 0.12, 0.16);
    if (stage >= 2) {
      add(0x2f8f4e, 0, 0.32, 0, 0.08, 0.3, 0.08);
      add(0x3e9b4a, 0.12, 0.42, 0.04, 0.22, 0.08, 0.16);
      add(0x3e9b4a, -0.1, 0.4, -0.05, 0.18, 0.08, 0.14);
    }
    if (stage >= 3) {
      add(0xff5e6c, 0.16, 0.5, 0.12, 0.15, 0.15, 0.15);
      add(0xffcf4a, -0.16, 0.5, 0.08, 0.15, 0.15, 0.15);
      add(0x6f9bff, 0.02, 0.52, -0.16, 0.15, 0.15, 0.15);
    }
    return g;
  }

  updateGarden(x: number, z: number, stage: number): void {
    const key = `${x},${z}`;
    const old = this.gardenMeshes.get(key);
    if (old) this.group.remove(old);
    const g = this.makeGardenMesh(stage);
    g.position.set(x + 0.5, 0, z + 0.5);
    this.group.add(g);
    this.gardenMeshes.set(key, g);
  }

  private buildLandmark(): void {
    const region = this.map.region;
    if (this.map.id !== region) return;
    let spot: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (let z = 3; z < this.map.rows.length - 3; z++) {
      for (let x = 3; x < this.map.rows[z].length - 3; x++) {
        let ok = true;
        for (let dz = -1; dz <= 1 && ok; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (this.map.rows[z + dz][x + dx] !== '.') { ok = false; break; }
          }
        }
        if (!ok) continue;
        const near = [...this.map.npcs.map((n) => ({ x: n.x, z: n.z })), ...this.map.warps, ...(this.map.hidden ?? []), ...(this.map.garden ?? [])]
          .some((p) => Math.hypot(p.x - x, p.z - z) < 4);
        if (near) continue;
        const d = Math.hypot(x - 32, z - 32);
        if (d < bestD) { bestD = d; spot = { x, z }; }
      }
    }
    if (!spot) return;
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, opts?: Parameters<typeof mat>[1]) => {
      const m = new THREE.Mesh(geo, mat(color, opts));
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    if (region === 'mosswood') {
      add(CYL, 0x5b3e28, 0, 2.2, 0, 1.1, 4.4, 1.1);
      add(CYL, 0x6b4a2f, 0.5, 1.5, 0.2, 0.5, 3.0, 0.5).rotation.z = -0.35;
      add(SPHERE, 0x1f6f3f, 0, 5.0, 0, 5.0, 3.6, 5.0);
      add(SPHERE, 0x2a804a, -1.4, 4.2, 0.6, 3.2, 2.4, 3.2);
      add(SPHERE, 0x2a804a, 1.5, 4.4, -0.5, 3.4, 2.6, 3.4);
      add(SPHERE, 0x7fe0ff, 1.0, 0.4, 0.9, 0.6, 0.5, 0.6, { emissive: 0x3fb8e0 });
      add(SPHERE, 0x7fe0ff, -0.9, 0.35, 0.7, 0.45, 0.4, 0.45, { emissive: 0x3fb8e0 });
    } else if (region === 'ember') {
      add(CYL, 0x4a3b36, 0, 1.6, 0, 5.2, 3.2, 5.2);
      add(CYL, 0x3a2d29, 0, 3.4, 0, 3.4, 2.2, 3.4);
      add(CYL, 0xff5a1f, 0, 4.5, 0, 2.2, 0.35, 2.2, { emissive: 0xff3a00 });
      add(SPHERE, 0xff9a3f, 0, 4.8, 0, 1.2, 0.7, 1.2, { emissive: 0xff5a1f });
      add(BOX, 0x2f2622, 0.6, 2.6, 0.8, 1.6, 2.2, 1.4);
    } else {
      add(CYL, 0xf4f1e8, 0, 2.6, 0, 1.5, 5.2, 1.5);
      add(CYL, 0xe0566f, 0, 1.3, 0, 1.62, 0.9, 1.62);
      add(CYL, 0xe0566f, 0, 3.4, 0, 1.45, 0.8, 1.45);
      add(CYL, 0x16202b, 0, 5.35, 0, 1.9, 0.4, 1.9);
      add(CYL, 0xffcf4a, 0, 5.85, 0, 1.2, 0.7, 1.2, { emissive: 0xffb000 });
      add(CONE, 0xe0566f, 0, 6.7, 0, 1.8, 1.2, 1.8);
    }
    g.position.set(spot.x + 0.5, 0, spot.z + 0.5);
    this.group.add(g);
  }

  removeHidden(x: number, z: number): void {
    const key = `${x},${z}`;
    const h = this.hiddenMeshes.get(key);
    if (!h) return;
    this.group.remove(h.mesh);
    this.hiddenMeshes.delete(key);
  }

  buildSync(): void {
    const rows = this.map.rows;
    for (let z = 0; z < rows.length; z++) {
      for (let x = 0; x < rows[z].length; x++) this.addTile(x, z, rows[z][x]);
    }
    this.finalize();
    this.buildNpcs();
  }

  async buildAsync(onProgress: (progress: number) => void): Promise<void> {
    const rows = this.map.rows;
    const step = 4;
    for (let z0 = 0; z0 < rows.length; z0 += step) {
      const z1 = Math.min(rows.length, z0 + step);
      for (let z = z0; z < z1; z++) {
        for (let x = 0; x < rows[z].length; x++) this.addTile(x, z, rows[z][x]);
      }
      onProgress((z1 / rows.length) * 0.85);
      await nextFrame();
    }
    this.finalize();
    onProgress(0.95);
    await nextFrame();
    this.buildNpcs();
    onProgress(1);
  }

  update(dt: number): void {
    this.elapsed += dt;
    for (const u of this.swayUniforms) u.value = this.elapsed;
    for (const w of this.water) {
      w.mesh.position.y = Math.sin(this.elapsed * 1.9 + w.phase) * 0.03;
    }
    for (const n of this.npcGroups) {
      n.group.position.y = Math.sin(this.elapsed * 1.8 + n.phase) * 0.025;
    }
    for (const h of this.hiddenMeshes.values()) {
      h.mesh.rotation.y = this.elapsed * 1.4 + h.phase;
      h.mesh.position.y = 0.45 + Math.sin(this.elapsed * 3 + h.phase) * 0.1;
    }
  }

  dispose(): void {
    this.group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.group.clear();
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
