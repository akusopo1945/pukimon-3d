import * as THREE from 'three';
import { BLOCKED, getMap, tileAt, type MapDef } from '../data/maps';
import { REGIONS, type RegionPalette } from '../data/regions';
import { buildCreature, buildTrainer, mat } from './models';
import { SPECIES } from '../data/species';
const SPECIES_EXISTS = (id: string) => !!SPECIES[id];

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

interface NpcRuntime {
  id: string;
  def: MapDef['npcs'][number];
  group: THREE.Group;
  legs: THREE.Group[];
  arms: THREE.Group[];
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  yaw: number;
  baseYaw: number;
  phase: number;
  state: 'idle' | 'walk';
  timer: number;
  targetX: number;
  targetZ: number;
  walkT: number;
  speed: number;
  radius: number;
  canWander: boolean;
  activity: string;
  actT: number;
  actDur: number;
  nextAct: number;
  path: { x: number; z: number }[];
  pathIdx: number;
  dest: 'wander' | 'patrol' | 'night' | 'base';
  patrol: { x: number; z: number }[];
  patrolIdx: number;
  nightSpot: { x: number; z: number } | null;
  atNightSpot: boolean;
  nightSeen: boolean;
  chatWith: NpcRuntime | null;
  chatT: number;
  chatCd: number;
  reactCd: number;
  seenOutfit: number;
  isWanderer: boolean;
  stationary: boolean;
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
  private npcRuntimes: NpcRuntime[] = [];
  private hiddenMeshes = new Map<string, { mesh: THREE.Mesh; phase: number }>();
  private hiddenCollected: (x: number, z: number) => boolean;
  private gardenStage: (x: number, z: number) => number;
  private gardenMeshes = new Map<string, THREE.Group>();
  private dummy = new THREE.Object3D();
  private elapsed = 0;
  private swayUniforms: { value: number }[] = [];
  private flags: { mesh: THREE.Mesh; phase: number }[] = [];
  private smokes: { puffs: THREE.Mesh[]; base: THREE.Vector3; phase: number; mat: THREE.MeshBasicMaterial }[] = [];
  private butterflies: { group: THREE.Group; cx: number; cz: number; r: number; phase: number; speed: number; wings: THREE.Mesh[] }[] = [];
  private birds: { group: THREE.Group; r: number; phase: number; speed: number; y: number }[] = [];
  private wilds: { group: THREE.Group; x: number; z: number; tx: number; tz: number; wait: number; phase: number }[] = [];
  private grassSpots: { x: number; z: number }[] = [];
  private fireflies: THREE.Points | null = null;
  private fireflyMat: THREE.PointsMaterial | null = null;
  private fireflyPos: Float32Array | null = null;
  private fireflyBase: Float32Array | null = null;
  private beam: THREE.Group | null = null;
  private lavaMats: THREE.MeshStandardMaterial[] = [];
  private torchFlames: { mesh: THREE.Mesh; light: THREE.PointLight | null; phase: number }[] = [];
  private dayFactor = 1;
  private night = false;
  onNpcEmote: ((x: number, z: number, text: string) => void) | null = null;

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
        // Glowing lanterns + floating beacon make cave entrances easy to spot from the path.
        const beacon = this.map.region === 'ember' ? 0xff8a3d : this.map.region === 'frostpeak' ? 0x7fd4e8 : 0x5fe08a;
        const glow = { emissive: beacon, rough: 0.2 };
        for (const dx of [-0.42, 0.42]) {
          this.addBox(0x8fd3ff, glow, false, cx + dx, 1.9, cz, 0.18, 0.26, 0.18);
        }
        this.addBox(beacon, glow, false, cx, 2.18, cz, 0.28, 0.28, 0.28, Math.PI / 4, 0, Math.PI / 4);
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

  private buildWarpLandmarks(): void {
    if (this.map.cave) return;
    for (const wp of this.map.warps) {
      const dest = getMap(wp.to);
      if (!dest.cave) continue;
      // Face the cave mouth toward the path tile that leads to the entrance.
      let ry = 0;
      if (tileAt(this.map, wp.x, wp.z + 1) === '=') ry = 0;
      else if (tileAt(this.map, wp.x, wp.z - 1) === '=') ry = Math.PI;
      else if (tileAt(this.map, wp.x + 1, wp.z) === '=') ry = Math.PI / 2;
      else if (tileAt(this.map, wp.x - 1, wp.z) === '=') ry = -Math.PI / 2;
      const cx = wp.x + 0.5;
      const cz = wp.z + 0.5;
      const cos = Math.cos(ry);
      const sin = Math.sin(ry);
      const pos = (lx: number, lz: number): [number, number] => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos];
      const rock = this.map.region === 'ember' ? 0x5a3c30 : this.map.region === 'frostpeak' ? 0x6e8295 : 0x4b5c4e;
      const rockHi = this.map.region === 'ember' ? 0x7a4c38 : this.map.region === 'frostpeak' ? 0x9ab2c4 : 0x627860;
      const glow = this.map.region === 'ember' ? 0xff8a3d : this.map.region === 'frostpeak' ? 0x7fd4e8 : 0x5fe08a;
      const timber = 0x6b472b;
      const lanternOpts = { emissive: glow, rough: 0.2 };

      // Dark tunnel floor + recessed back wall so the opening reads as a real cave mouth.
      this.addPlane(0x1b1715, cx, 0.025, cz);
      const [bx, bz] = pos(0, -0.36);
      this.addBox(0x0e0d0c, undefined, false, bx, 1.0, bz, 0.78, 2.0, 0.16, ry);

      // Rocky arch: side pillars, lintel, stepped hillside mound, flanking boulders.
      for (const side of [-1, 1]) {
        const [px, pz] = pos(side * 0.46, 0);
        this.addBox(rock, undefined, true, px, 1.1, pz, 0.32, 2.2, 0.9, ry);
        const [hx, hz] = pos(side * 0.52, 0.12);
        this.addBox(rockHi, undefined, true, hx, 2.55, hz, 0.4, 0.3, 0.4, ry);
        const [ox, oz] = pos(side * 0.85, -0.15);
        this.addBox(rock, undefined, true, ox, 0.75, oz, 0.55, 1.5, 0.8, ry, 0, side * 0.12);
      }
      const [lx, lz] = pos(0, 0);
      this.addBox(rockHi, undefined, true, lx, 2.32, lz, 1.34, 0.42, 0.95, ry);
      const [mx, mz] = pos(0, -0.12);
      this.addBox(rock, undefined, true, mx, 2.72, mz, 1.5, 0.42, 0.85, ry);

      // Timber mine supports in front of the arch.
      for (const side of [-1, 1]) {
        const [tx, tz] = pos(side * 0.37, 0.34);
        this.addBox(timber, undefined, true, tx, 0.95, tz, 0.12, 1.9, 0.12, ry);
      }
      const [cbx, cbz] = pos(0, 0.34);
      this.addBox(timber, undefined, true, cbx, 1.95, cbz, 0.94, 0.14, 0.14, ry);

      // Glowing lanterns + flickering light flanking the entrance, beacon overhead.
      for (const side of [-1, 1]) {
        const [fx, fz] = pos(side * 0.52, 0.46);
        this.addBox(0x8fd3ff, lanternOpts, false, fx, 1.55, fz, 0.16, 0.22, 0.16, ry);
        const flame = new THREE.Mesh(SPHERE, mat(glow, { emissive: glow, rough: 0.2 }));
        flame.scale.setScalar(0.32);
        flame.position.set(fx, 1.78, fz);
        const light = new THREE.PointLight(glow, 1.8, 6, 2);
        light.position.set(fx, 1.85, fz);
        this.group.add(flame, light);
        this.torchFlames.push({ mesh: flame, light, phase: wp.x + wp.z + side });
      }
      const [abx, abz] = pos(0, 0.1);
      this.addBox(glow, lanternOpts, false, abx, 3.15, abz, 0.28, 0.28, 0.28, Math.PI / 4, 0, Math.PI / 4);

      // Minecart rails outside Ember Mine make it unmistakably a mine entrance.
      if (wp.to === 'embermine') {
        for (const side of [-1, 1]) {
          const [rx, rz] = pos(side * 0.18, 1.5);
          this.addBox(0x4a4642, undefined, false, rx, 0.07, rz, 0.06, 0.06, 2.6, ry);
        }
        for (let t = 0; t < 4; t++) {
          const [sx, sz] = pos(0, 0.65 + t * 0.6);
          this.addBox(timber, undefined, false, sx, 0.04, sz, 0.54, 0.05, 0.12, ry);
        }
      }
    }
  }

  private buildBorder(): void {
    const rows = this.map.rows;
    const H = rows.length;
    const W = rows[0]?.length ?? 0;
    const cave = !!this.map.cave;
    const indoor = this.map.id === 'center' || this.map.id === 'home' || cave;
    const region = this.map.region;
    const margin = 7;
    const filler = (x: number, z: number): string => {
      if (cave || indoor) return '#';
      const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      const r = h - Math.floor(h);
      if (region === 'tidal') {
        if (x >= W) return '~';
        if (r < 0.1) return 'T';
        if (r < 0.16) return '#';
        return '.';
      }
      if (region === 'mosswood') {
        if (r < 0.62) return 'T';
        if (r < 0.68) return '#';
        if (r < 0.72) return 'F';
        return '.';
      }
      if (region === 'ember') {
        if (r < 0.34) return '#';
        if (r < 0.38) return 'L';
        return '.';
      }
      if (region === 'frostpeak') {
        if (r < 0.32) return 'T';
        if (r < 0.42) return '#';
        return '.';
      }
      if (r < 0.34) return 'T';
      if (r < 0.39) return 'F';
      if (r < 0.42) return '#';
      return '.';
    };
    for (let z = -margin; z < H + margin; z++) {
      for (let x = -margin; x < W + margin; x++) {
        if (x >= 0 && x < W && z >= 0 && z < H) continue;
        this.addTile(x, z, filler(x, z));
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
      if (key.includes('|box:') && b.material === mat(this.palette.lava, { emissive: 0xff3a00, rough: 0.4 })) {
        const m = b.material as THREE.MeshStandardMaterial;
        if (!this.lavaMats.includes(m)) this.lavaMats.push(m);
      }
    }
    this.buckets.clear();
  }

  private initialNpcYaw(npc: MapDef['npcs'][number]): number {
    const nx = npc.x + 0.5;
    const nz = npc.z + 0.5;
    const cx = this.map.rows[0].length / 2;
    const cz = this.map.rows.length / 2;
    let dx = cx - nx;
    let dz = cz - nz;
    if (Math.hypot(dx, dz) < 0.5) { dx = 0; dz = 1; }
    const len = Math.hypot(dx, dz);
    dx /= len;
    dz /= len;
    const dirs: [number, number][] = [[dx, dz], [0, 1], [0, -1], [1, 0], [-1, 0]];
    for (const [ox, oz] of dirs) {
      const tx = Math.floor(nx + ox * 0.9);
      const tz = Math.floor(nz + oz * 0.9);
      if (!BLOCKED.has(tileAt(this.map, tx, tz))) return Math.atan2(ox, oz);
    }
    return 0;
  }

  private buildNpcs(): void {
    const skins = [0xf2c9a0, 0xd9a06f, 0x8d5a3b, 0xffdfc4];
    const hairs = [0x3b2a20, 0x1f1a17, 0x8a4b2a, 0xd9c07a, 0x9aa0a8, 0x5b3a8a];
    const pantsCols = [0x2d3f58, 0x3b2f4a, 0x2f4a3f, 0x4a3b2d];
    const stationaryKinds = new Set(['heal', 'gift', 'shop', 'minigame', 'quest', 'tower', 'breed', 'relearner', 'legend']);
    const indoor = this.map.id === 'center' || this.map.id === 'home';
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
      const x = npc.x + 0.5;
      const z = npc.z + 0.5;
      const yaw = npc.facing ?? this.initialNpcYaw(npc);
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      this.group.add(g);
      const stationary = indoor || (npc.kind !== undefined && stationaryKinds.has(npc.kind));
      const radius = stationary ? 0 : warden ? 1.2 : npc.team ? 1.7 : this.map.cave ? 1.4 : 2.4;
      const legs = (g.userData.legs as THREE.Group[] | undefined) ?? [];
      const arms = (g.userData.arms as THREE.Group[] | undefined) ?? [];
      const rt: NpcRuntime = {
        id: npc.id, def: npc, group: g, legs, arms,
        baseX: x, baseZ: z, x, z, yaw, baseYaw: yaw,
        phase: (npc.x * 0.7 + npc.z * 1.3) % 6,
        state: 'idle', timer: 1 + (h % 5), targetX: x, targetZ: z, walkT: 0,
        speed: 1.0 + ((h >> 2) % 5) * 0.08,
        radius, canWander: radius > 0,
        activity: '', actT: 0, actDur: 0, nextAct: 1.5 + ((h >> 4) % 6) * 0.9,
        path: [], pathIdx: 0, dest: 'wander', patrol: [], patrolIdx: 0,
        nightSpot: null, atNightSpot: false, nightSeen: this.night,
        chatWith: null, chatT: 0, chatCd: 2 + ((h >> 6) % 5), reactCd: 0, seenOutfit: 0,
        isWanderer: !stationary, stationary,
      };
      this.npcRuntimes.push(rt);
      const patroller = !!npc.team || warden || ['scout', 'botanist', 'miner', 'fisher', 'guide', 'explorer'].includes(npc.id);
      if (!stationary && patroller) {
        for (let i = 0; i < 3; i++) {
          if (this.tryPickNpcTarget(rt)) rt.patrol.push({ x: rt.targetX, z: rt.targetZ });
        }
      }
    }
    this.buildLandmark();
    this.buildDecor();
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

  private buildDecor(): void {
    const map = this.map;
    const rows = map.rows;
    const cave = !!map.cave;
    const indoor = map.id === 'center' || map.id === 'home' || cave;
    const open: { x: number; z: number }[] = [];
    const grass: { x: number; z: number }[] = [];
    const roofs: { x: number; z: number; ch: string }[] = [];
    for (let z = 1; z < rows.length - 1; z++) {
      for (let x = 1; x < rows[z].length - 1; x++) {
        const ch = rows[z][x];
        if (ch === '.') open.push({ x, z });
        else if (ch === ',') grass.push({ x, z });
        else if (ch === 'H' || ch === 'o') roofs.push({ x, z, ch });
      }
    }
    const cx0 = rows[0].length / 2;
    const cz0 = rows.length / 2;
    const dist = (p: { x: number; z: number }) => Math.hypot(p.x - cx0, p.z - cz0);
    open.sort((a, b) => dist(a) - dist(b));

    if (!indoor && !cave) {
      // flags on roofs
      for (let i = 0; i < roofs.length && this.flags.length < 6; i++) {
        const r = roofs[i];
        if ((r.x + r.z) % 2 !== 0) continue;
        const pole = new THREE.Mesh(BOX, mat(0x6b4a2f));
        pole.scale.set(0.06, 1.1, 0.06);
        pole.position.set(0, 0, 0);
        const flag = new THREE.Mesh(BOX, mat(r.ch === 'o' ? 0xffcf4a : 0xff6f91, { emissive: 0x552200 }));
        flag.scale.set(0.55, 0.34, 0.04);
        flag.position.set(0.3, 0, 0);
        const fg = new THREE.Group();
        fg.position.set(r.x + 0.5, 2.95, r.z + 0.5);
        fg.add(pole, flag);
        flag.position.set(0.3, 0.35, 0);
        this.group.add(fg);
        this.flags.push({ mesh: flag, phase: (r.x + r.z) * 0.7 });
      }
      // chimney smoke
      for (let i = 0; i < roofs.length && this.smokes.length < 4; i++) {
        const r = roofs[i];
        if (r.ch !== 'H') continue;
        const sm = new THREE.MeshBasicMaterial({ color: 0xd8dde4, transparent: true, opacity: 0.35, depthWrite: false });
        const puffs: THREE.Mesh[] = [];
        for (let j = 0; j < 4; j++) {
          const puff = new THREE.Mesh(SPHERE, sm);
          puff.scale.setScalar(0.28 + j * 0.1);
          puff.visible = false;
          this.group.add(puff);
          puffs.push(puff);
        }
        this.smokes.push({ puffs, base: new THREE.Vector3(r.x + 0.75, 2.55, r.z + 0.35), phase: this.smokes.length * 1.7, mat: sm });
      }
      // butterflies
      for (let i = 0; i < Math.min(4, open.length); i++) {
        const spot = open[(i * 5 + 3) % open.length];
        const g = new THREE.Group();
        const col = [0xffd6e6, 0xfff2a8, 0xbfe9ff, 0xd9b8ff][i % 4];
        const wmat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
        const wingGeo = new THREE.PlaneGeometry(0.26, 0.2);
        const wl = new THREE.Mesh(wingGeo, wmat);
        const wr = new THREE.Mesh(wingGeo, wmat);
        wl.position.x = -0.14;
        wr.position.x = 0.14;
        g.add(wl, wr);
        g.position.set(spot.x + 0.5, 1.1 + (i % 3) * 0.25, spot.z + 0.5);
        this.group.add(g);
        this.butterflies.push({ group: g, cx: spot.x + 0.5, cz: spot.z + 0.5, r: 1.2 + (i % 3) * 0.6, phase: i * 1.3, speed: 0.7 + (i % 4) * 0.15, wings: [wl, wr] });
      }
      // birds
      for (let i = 0; i < 2; i++) {
        const g = new THREE.Group();
        const wm = mat(0x2b3440);
        const body = new THREE.Mesh(BOX, wm);
        body.scale.set(0.12, 0.08, 0.38);
        const wl = new THREE.Mesh(BOX, wm);
        wl.scale.set(0.7, 0.05, 0.22);
        wl.position.set(-0.36, 0.05, 0);
        wl.rotation.z = 0.28;
        const wr = new THREE.Mesh(BOX, wm);
        wr.scale.set(0.7, 0.05, 0.22);
        wr.position.set(0.36, 0.05, 0);
        wr.rotation.z = -0.28;
        g.add(body, wl, wr);
        this.group.add(g);
        this.birds.push({ group: g, r: 11 + i * 4, phase: i * 2.1, speed: 0.16 + i * 0.03, y: 8.5 + i * 1.2 });
      }
      // fireflies
      const n = 26;
      const pos = new Float32Array(n * 3);
      const base = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        base[i * 3] = (Math.random() - 0.5) * Math.min(52, rows[0].length - 4);
        base[i * 3 + 1] = 0.7 + Math.random() * 2.8;
        base[i * 3 + 2] = (Math.random() - 0.5) * Math.min(52, rows.length - 4);
      }
      pos.set(base);
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.fireflyMat = new THREE.PointsMaterial({ color: 0xfff2a8, size: 0.24, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      this.fireflies = new THREE.Points(fg, this.fireflyMat);
      this.fireflies.position.set(cx0, 0, cz0);
      this.fireflies.frustumCulled = false;
      this.group.add(this.fireflies);
      this.fireflyPos = pos;
      this.fireflyBase = base;
    }

    if (cave) {
      const spots = open.slice(0, 2);
      for (const sp of spots) {
        const post = new THREE.Mesh(BOX, mat(0x4a3526));
        post.scale.set(0.14, 1.5, 0.14);
        post.position.set(sp.x + 0.5, 0.75, sp.z + 0.5);
        const flame = new THREE.Mesh(SPHERE, mat(0xffb347, { emissive: 0xff6a2a }));
        flame.scale.setScalar(0.42);
        flame.position.set(sp.x + 0.5, 1.65, sp.z + 0.5);
        const light = new THREE.PointLight(0xff9a4a, 2.2, 7, 2);
        light.position.set(sp.x + 0.5, 1.8, sp.z + 0.5);
        this.group.add(post, flame, light);
        this.torchFlames.push({ mesh: flame, light, phase: sp.x + sp.z });
      }
    }

    // wild Pukimon wandering in tall grass
    if (grass.length > 0) {
      const species = cave ? ['duneworm', 'mossling', 'zapbun'] : map.region === 'mosswood' ? ['mossling', 'leafling', 'cindercub'] : map.region === 'ember' ? ['emberhorn', 'cindercub', 'duneworm'] : map.region === 'tidal' ? ['dewfin', 'tidebub', 'tidepup'] : map.region === 'frostpeak' ? ['frostkit', 'snowhare', 'pinewisp'] : ['wispurr', 'sparkit', 'pebblo'];
      this.grassSpots = grass;
      for (let i = 0; i < 5; i++) {
        const spot = grass[(i * 37 + 11) % grass.length];
        const spId = species[i % species.length];
        if (!SPECIES_EXISTS(spId)) continue;
        const g = buildCreature(spId);
        g.scale.setScalar(0.52);
        g.position.set(spot.x + 0.5, 0.05, spot.z + 0.5);
        this.group.add(g);
        this.wilds.push({ group: g, x: spot.x + 0.5, z: spot.z + 0.5, tx: spot.x + 0.5, tz: spot.z + 0.5, wait: 1 + i * 0.8, phase: i * 1.4 });
      }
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
      const beam = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 9, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 4.4;
      beam.add(cone);
      beam.position.set(0, 5.9, 0);
      g.add(beam);
      this.beam = beam;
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
    this.buildWarpLandmarks();
    this.buildBorder();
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
    this.buildWarpLandmarks();
    this.buildBorder();
    this.finalize();
    onProgress(0.95);
    await nextFrame();
    this.buildNpcs();
    onProgress(1);
  }

  setDay(b: number): void {
    this.dayFactor = b;
    this.night = b < 0.35;
    if (this.fireflyMat) this.fireflyMat.opacity = Math.max(0, 1 - b * 1.5) * 0.65;
    if (this.beam) this.beam.visible = b < 0.45;
  }

  npcPos(id: string): { x: number; z: number } {
    const r = this.npcRuntimes.find((n) => n.id === id);
    if (r) return { x: r.x, z: r.z };
    const def = this.map.npcs.find((n) => n.id === id);
    return def ? { x: def.x + 0.5, z: def.z + 0.5 } : { x: 0, z: 0 };
  }

  faceNpc(id: string, px: number, pz: number): void {
    const r = this.npcRuntimes.find((n) => n.id === id);
    if (!r) return;
    r.state = 'idle';
    r.path = [];
    r.pathIdx = 0;
    r.yaw = Math.atan2(px - r.x, pz - r.z);
    r.group.rotation.y = r.yaw;
  }

  private walkableTile(x: number, z: number): boolean {
    const ch = tileAt(this.map, x, z);
    return !BLOCKED.has(ch) && ch !== '=' && ch !== 'D';
  }

  private findPath(sx: number, sz: number, tx: number, tz: number): { x: number; z: number }[] {
    const W = this.map.rows[0].length;
    const H = this.map.rows.length;
    const sX = Math.floor(sx);
    const sZ = Math.floor(sz);
    const eX = Math.floor(tx);
    const eZ = Math.floor(tz);
    if (!this.walkableTile(eX, eZ) || sX < 0 || sZ < 0 || sX >= W || sZ >= H) return [];
    const key = (x: number, z: number) => z * W + x;
    const prev = new Map<number, number>();
    const queue: { x: number; z: number }[] = [{ x: sX, z: sZ }];
    prev.set(key(sX, sZ), -1);
    let found = false;
    while (queue.length && !found) {
      const cur = queue.shift()!;
      if (cur.x === eX && cur.z === eZ) { found = true; break; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cur.x + dx;
        const nz = cur.z + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        if (!this.walkableTile(nx, nz)) continue;
        const k = key(nx, nz);
        if (prev.has(k)) continue;
        prev.set(k, key(cur.x, cur.z));
        queue.push({ x: nx, z: nz });
      }
    }
    if (!found) return [];
    const out: { x: number; z: number }[] = [];
    let cur = key(eX, eZ);
    const startKey = key(sX, sZ);
    while (cur !== startKey) {
      const x = cur % W;
      const z = Math.floor(cur / W);
      out.push({ x: x + 0.5, z: z + 0.5 });
      const p = prev.get(cur);
      if (p === undefined || p < 0) break;
      cur = p;
    }
    out.reverse();
    return out;
  }

  private startNpcPath(n: NpcRuntime, tx: number, tz: number, dest: NpcRuntime['dest']): boolean {
    const path = this.findPath(n.x, n.z, tx, tz);
    if (!path.length) {
      const sameTile = Math.floor(n.x) === Math.floor(tx) && Math.floor(n.z) === Math.floor(tz);
      if (!sameTile) return false;
      n.path = [];
      n.pathIdx = 0;
      n.state = 'idle';
      n.timer = 1 + Math.random() * 2;
      if (dest === 'night') n.atNightSpot = true;
      if (dest === 'base') n.atNightSpot = false;
      return true;
    }
    n.path = path;
    n.pathIdx = 0;
    n.dest = dest;
    n.state = 'walk';
    n.activity = '';
    n.actT = 0;
    return true;
  }

  private computeNightSpot(n: NpcRuntime): { x: number; z: number } {
    if (n.nightSpot) return n.nightSpot;
    const bx = Math.floor(n.baseX);
    const bz = Math.floor(n.baseZ);
    const nearWarp = (tx: number, tz: number) => this.map.warps.some((w) => Math.abs(w.x - tx) <= 1 && Math.abs(w.z - tz) <= 1);
    let best: { x: number; z: number } | null = null;
    let bestD = Infinity;
    for (let r = 1; r <= 5; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const tx = bx + dx;
          const tz = bz + dz;
          if (!this.walkableTile(tx, tz) || !canStand(this.map, tx + 0.5, tz + 0.5, 0.3) || nearWarp(tx, tz)) continue;
          if (this.npcRuntimes.some((o) => o !== n && Math.hypot(o.x - (tx + 0.5), o.z - (tz + 0.5)) < 0.9)) continue;
          const d = Math.hypot(tx + 0.5 - n.baseX, tz + 0.5 - n.baseZ);
          if (d < bestD) { bestD = d; best = { x: tx + 0.5, z: tz + 0.5 }; }
        }
      }
    }
    if (!best) best = { x: n.baseX, z: n.baseZ };
    n.nightSpot = best;
    return best;
  }

  private pickActivity(n: NpcRuntime): string {
    const kind = n.def.kind;
    const pools: Record<string, string[]> = {
      heal: ['wave', 'look', 'stretch'],
      gift: ['wave', 'look', 'stretch'],
      shop: ['wave', 'look', 'read', 'sweep'],
      quest: ['read', 'look', 'wave'],
      tower: ['stretch', 'look', 'wave', 'think'],
      minigame: ['dance', 'wave', 'look'],
      breed: ['look', 'wave', 'water'],
      relearner: ['read', 'think', 'look'],
    };
    const pool = (kind && pools[kind]) || (n.id.startsWith('warden_') ? ['look', 'stretch', 'wave'] : n.def.team ? ['look', 'stretch', 'think', 'wave'] : ['look', 'wave', 'stretch', 'think', 'read', 'sweep', 'dance', 'water']);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private activityEmote(activity: string): string {
    const map: Record<string, string> = { wave: '!', stretch: '!', look: '...', think: '?', read: '...', sweep: '...', dance: '♪', water: '♥', talk: '...' };
    return map[activity] ?? '...';
  }

  private tryPickNpcTarget(n: NpcRuntime): boolean {
    for (let tries = 0; tries < 14; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.8 + Math.random() * Math.max(0.2, n.radius - 0.8);
      const tx = n.baseX + Math.cos(a) * r;
      const tz = n.baseZ + Math.sin(a) * r;
      if (!canStand(this.map, tx, tz, 0.28)) continue;
      const midX = (n.x + tx) / 2;
      const midZ = (n.z + tz) / 2;
      if (!canStand(this.map, midX, midZ, 0.26)) continue;
      const txTile = Math.floor(tx);
      const tzTile = Math.floor(tz);
      if (this.map.warps.some((w) => w.x === txTile && w.z === tzTile)) continue;
      if (this.npcRuntimes.some((o) => o !== n && Math.hypot(o.x - tx, o.z - tz) < 0.9)) continue;
      n.targetX = tx;
      n.targetZ = tz;
      return true;
    }
    return false;
  }

  update(dt: number, active = true, playerX?: number, playerZ?: number, look?: { shiny?: boolean; follower?: boolean; outfit?: number }): void {
    this.elapsed += dt;
    const t = this.elapsed;
    for (const u of this.swayUniforms) u.value = t;
    for (const w of this.water) {
      w.mesh.position.y = Math.sin(t * 1.9 + w.phase) * 0.045;
    }
    const px = playerX ?? 9999;
    const pz = playerZ ?? 9999;
    for (const n of this.npcRuntimes) {
      const g = n.group;
      const dPlayer = Math.hypot(px - n.x, pz - n.z);
      const playerNear = dPlayer < 2.3;
      const dxp = px - n.x;
      const dzp = pz - n.z;
      n.reactCd = Math.max(0, n.reactCd - dt);
      n.chatCd = Math.max(0, n.chatCd - dt);

      // night schedule for outdoor wanderers (caves have no day/night schedule)
      if (n.isWanderer && !this.map.cave && n.nightSeen !== this.night) {
        n.nightSeen = this.night;
        if (n.chatWith) { n.chatWith.chatWith = null; n.chatWith = null; n.chatT = 0; }
        if (this.night) {
          const spot = this.computeNightSpot(n);
          if (!this.startNpcPath(n, spot.x, spot.z, 'night')) { n.atNightSpot = true; n.state = 'idle'; }
        } else {
          n.atNightSpot = false;
          if (!this.startNpcPath(n, n.baseX, n.baseZ, 'base')) { n.state = 'idle'; }
        }
      }

      // NPC-to-NPC chats
      if (n.chatWith) {
        n.chatT -= dt;
        if (n.chatT <= 0 || !active) {
          const other = n.chatWith;
          n.chatWith = null;
          n.chatT = 0;
          n.chatCd = 6 + Math.random() * 7;
          if (other && other.chatWith === n) { other.chatWith = null; other.chatT = 0; other.chatCd = 6 + Math.random() * 7; }
        }
      } else if (active && !playerNear && n.chatCd <= 0 && n.state !== 'walk' && n.actT <= 0 && n.def.kind !== 'legend') {
        for (const m of this.npcRuntimes) {
          if (m === n || m.chatWith || m.chatCd > 0 || m.state === 'walk' || m.actT > 0 || m.def.kind === 'legend') continue;
          if (Math.hypot(m.x - n.x, m.z - n.z) > 2.0) continue;
          if (Math.random() < dt * 0.25) {
            n.chatWith = m; m.chatWith = n;
            n.chatT = m.chatT = 2.6 + Math.random() * 2;
            n.chatCd = m.chatCd = n.chatT + 6 + Math.random() * 6;
            n.activity = m.activity = 'talk';
            n.actT = m.actT = 0;
            this.onNpcEmote?.(n.x, n.z, '...');
            this.onNpcEmote?.(m.x, m.z, Math.random() < 0.5 ? '♪' : '!');
          }
          break;
        }
      }

      // reactions to shiny/follower/outfit
      if (playerNear && active && look && n.reactCd <= 0 && n.def.kind !== 'legend' && !n.chatWith) {
        if (look.shiny) {
          n.reactCd = 18; n.activity = 'wave'; n.actDur = 1.5; n.actT = 1.5;
          this.onNpcEmote?.(n.x, n.z, '★');
        } else if (look.outfit !== undefined && look.outfit !== n.seenOutfit) {
          n.reactCd = 14; n.activity = 'dance'; n.actDur = 1.6; n.actT = 1.6;
          this.onNpcEmote?.(n.x, n.z, '!');
        } else if (look.follower && Math.random() < dt * 0.12) {
          n.reactCd = 16; n.activity = 'wave'; n.actDur = 1.5; n.actT = 1.5;
          this.onNpcEmote?.(n.x, n.z, '♥');
        }
      }
      if (playerNear && look?.outfit !== undefined) n.seenOutfit = look.outfit;

      // movement / scheduling
      if (n.canWander && !n.chatWith) {
        if (n.state === 'walk') {
          const blockedByPause = !active || playerNear;
          if (!blockedByPause) {
            const wp = n.path[n.pathIdx];
            if (!wp) {
              n.state = 'idle';
              n.timer = 1.5 + Math.random() * 3.5;
              n.path = [];
              if (n.dest === 'night') n.atNightSpot = true;
              if (n.dest === 'base') n.atNightSpot = false;
            } else {
              const dx = wp.x - n.x;
              const dz = wp.z - n.z;
              const dist = Math.hypot(dx, dz);
              if (dist < 0.05) {
                n.pathIdx += 1;
              } else {
                const step = Math.min(dist, n.speed * dt);
                const nx = n.x + (dx / dist) * step;
                const nz = n.z + (dz / dist) * step;
                if (canStand(this.map, nx, nz, 0.26) && Math.hypot(nx - px, nz - pz) > 0.7) {
                  n.x = nx; n.z = nz;
                  n.walkT += dt * n.speed * 9;
                  n.yaw = Math.atan2(dx, dz);
                } else {
                  n.state = 'idle';
                  n.path = [];
                  n.timer = 1 + Math.random() * 2;
                }
              }
            }
          }
        } else {
          n.timer -= dt;
          const wantsNight = this.night && !n.stationary && !this.map.cave;
          if (active && n.timer <= 0 && !playerNear && n.actT <= 0) {
            if (wantsNight) {
              if (!n.atNightSpot) {
                const spot = this.computeNightSpot(n);
                if (!this.startNpcPath(n, spot.x, spot.z, 'night')) n.atNightSpot = true;
              } else {
                n.timer = 2 + Math.random() * 3;
              }
            } else if (n.atNightSpot) {
              if (!this.startNpcPath(n, n.baseX, n.baseZ, 'base')) { n.atNightSpot = false; n.timer = 1 + Math.random() * 2; }
            } else if (n.patrol.length) {
              const wp = n.patrol[n.patrolIdx % n.patrol.length];
              n.patrolIdx += 1;
              if (!this.startNpcPath(n, wp.x, wp.z, 'patrol')) n.timer = 1.5 + Math.random() * 2;
            } else if (this.tryPickNpcTarget(n)) {
              if (!this.startNpcPath(n, n.targetX, n.targetZ, 'wander')) n.timer = 1.5 + Math.random() * 2;
            } else {
              n.timer = 2 + Math.random() * 3;
            }
          }
        }
      } else if (n.state === 'walk' && (!active || playerNear)) {
        // stationary NPCs never walk; safety
      }

      // facing
      let wantYaw = n.baseYaw;
      if (n.state === 'walk') wantYaw = n.yaw;
      if (n.chatWith) wantYaw = Math.atan2(n.chatWith.x - n.x, n.chatWith.z - n.z);
      if (playerNear) wantYaw = Math.atan2(dxp, dzp);
      let dy = wantYaw - n.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      n.yaw += dy * Math.min(1, dt * (playerNear || n.chatWith ? 10 : 6));
      g.rotation.y = n.yaw;
      g.position.x = n.x;
      g.position.z = n.z;

      const walking = n.state === 'walk' && !playerNear && !n.chatWith && active;
      let poseLegL = 0, poseLegR = 0, poseArmL = 0, poseArmR = 0;
      let armLZ = 0, armRZ = 0;
      if (walking) {
        const sw = Math.sin(n.walkT);
        poseLegL = sw * 0.65;
        poseLegR = -sw * 0.65;
        poseArmL = -sw * 0.45;
        poseArmR = sw * 0.45;
      } else if (n.chatWith) {
        poseArmL = -0.65 + Math.sin(t * 5 + n.phase) * 0.35;
        poseArmR = -0.65 + Math.sin(t * 5 + n.phase + 1.4) * 0.35;
        armRZ = 0.35;
        armLZ = -0.25;
        g.rotation.y = n.yaw + Math.sin(t * 2.5 + n.phase) * 0.08;
      } else {
        if (n.actT > 0) n.actT -= dt;
        else {
          n.nextAct -= dt;
          if (active && !playerNear && n.nextAct <= 0 && n.def.kind !== 'legend') {
            n.activity = this.pickActivity(n);
            n.actDur = 1.4 + Math.random() * 1.8;
            n.actT = n.actDur;
            n.nextAct = 4 + Math.random() * 7;
            if (Math.random() < 0.7) this.onNpcEmote?.(n.x, n.z, this.activityEmote(n.activity));
          }
        }
        if (n.actT > 0) {
          const k = Math.sin((n.actDur - n.actT) * 8);
          if (n.activity === 'wave') {
            armRZ = 2.15 + Math.sin(t * 9) * 0.3;
          } else if (n.activity === 'stretch') {
            armLZ = -2.5; armRZ = 2.5;
          } else if (n.activity === 'dance') {
            armLZ = -1.3 + k * 0.9; armRZ = 1.3 + k * 0.9;
            poseArmL = k * 0.5; poseArmR = -k * 0.5;
            g.rotation.y = n.yaw + Math.sin(t * 6) * 0.25;
          } else if (n.activity === 'think') {
            poseArmR = -1.25; armRZ = 0.55;
            g.rotation.y = n.yaw + Math.sin(t * 1.5) * 0.12;
          } else if (n.activity === 'read') {
            poseArmL = -1.05; poseArmR = -1.05;
            g.rotation.y = n.yaw + Math.sin(t * 2) * 0.08;
          } else if (n.activity === 'water') {
            poseArmR = -1.1 + Math.sin(t * 4) * 0.25; poseArmL = -0.7;
          } else if (n.activity === 'sweep') {
            poseArmL = -0.9; poseArmR = -0.9;
            armLZ = -0.3 + Math.sin(t * 5) * 0.35; armRZ = 0.3 - Math.sin(t * 5) * 0.35;
          } else if (n.activity === 'look') {
            g.rotation.y = n.yaw + Math.sin(t * 1.6) * 0.45;
          } else if (n.activity === 'talk') {
            poseArmR = -0.8 + Math.sin(t * 5) * 0.35; armRZ = 0.35;
          }
        }
      }
      const lerp = Math.min(1, dt * 8);
      if (n.legs[0]) n.legs[0].rotation.x += (poseLegL - n.legs[0].rotation.x) * lerp;
      if (n.legs[1]) n.legs[1].rotation.x += (poseLegR - n.legs[1].rotation.x) * lerp;
      if (n.arms[0]) {
        n.arms[0].rotation.x += (poseArmL - n.arms[0].rotation.x) * lerp;
        n.arms[0].rotation.z += (armLZ - n.arms[0].rotation.z) * lerp;
      }
      if (n.arms[1]) {
        n.arms[1].rotation.x += (poseArmR - n.arms[1].rotation.x) * lerp;
        n.arms[1].rotation.z += (armRZ - n.arms[1].rotation.z) * lerp;
      }
      g.position.y = walking ? Math.abs(Math.sin(n.walkT)) * 0.04 : Math.sin(t * 1.8 + n.phase) * 0.025;
    }
    for (const h of this.hiddenMeshes.values()) {
      h.mesh.rotation.y = t * 1.4 + h.phase;
      h.mesh.position.y = 0.45 + Math.sin(t * 3 + h.phase) * 0.1;
    }
    for (const f of this.flags) {
      f.mesh.rotation.y = Math.sin(t * 3.1 + f.phase) * 0.35;
      f.mesh.rotation.z = Math.sin(t * 4.2 + f.phase) * 0.08;
    }
    for (const s of this.smokes) {
      for (let i = 0; i < s.puffs.length; i++) {
        const k = (t * 0.32 + s.phase + i / s.puffs.length) % 1;
        const p = s.puffs[i];
        p.visible = true;
        p.position.set(s.base.x + Math.sin(k * 5 + i) * 0.18, s.base.y + k * 1.8, s.base.z + Math.cos(k * 4 + i) * 0.15);
        p.scale.setScalar(0.22 + k * 0.65);
      }
      s.mat.opacity = 0.32 * Math.max(0, 1 - (t * 0.32 + s.phase) % 1);
    }
    for (const b of this.butterflies) {
      b.group.visible = this.dayFactor > 0.25;
      if (!b.group.visible) continue;
      const a = t * b.speed + b.phase;
      b.group.position.set(b.cx + Math.cos(a) * b.r, 0.95 + Math.sin(t * 2.2 + b.phase) * 0.35, b.cz + Math.sin(a * 1.3) * b.r);
      b.group.rotation.y = -a;
      const flap = Math.sin(t * 16 + b.phase) * 0.7;
      b.wings[0].rotation.y = flap;
      b.wings[1].rotation.y = -flap;
    }
    for (const b of this.birds) {
      b.group.visible = this.dayFactor > 0.2;
      if (!b.group.visible) continue;
      const a = t * b.speed + b.phase;
      b.group.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.7 + b.phase) * 0.6, Math.sin(a) * b.r);
      b.group.rotation.y = -a + Math.PI / 2;
      const flap = Math.sin(t * 6 + b.phase) * 0.25;
      b.group.children[1].rotation.z = 0.28 + flap;
      b.group.children[2].rotation.z = -0.28 - flap;
    }
    if (this.beam) this.beam.rotation.y = t * 0.7;
    for (const m of this.lavaMats) m.emissiveIntensity = 0.45 + Math.sin(t * 2.1) * 0.18;
    for (const f of this.torchFlames) {
      const fl = 0.75 + Math.sin(t * 11 + f.phase) * 0.18 + Math.sin(t * 23 + f.phase * 2) * 0.08;
      f.mesh.scale.setScalar(0.42 * fl);
      if (f.light) f.light.intensity = 2.2 * fl;
    }
    if (this.fireflies && this.fireflyPos && this.fireflyBase && this.fireflyMat && this.fireflyMat.opacity > 0.02) {
      const pos = this.fireflyPos;
      const base = this.fireflyBase;
      for (let i = 0; i < pos.length / 3; i++) {
        const ix = i * 3;
        pos[ix] = base[ix] + Math.sin(t * 0.8 + i) * 1.1;
        pos[ix + 1] = base[ix + 1] + Math.sin(t * 1.3 + i * 2.1) * 0.45;
        pos[ix + 2] = base[ix + 2] + Math.cos(t * 0.7 + i * 0.7) * 1.1;
      }
      (this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    for (const w of this.wilds) {
      w.wait -= dt;
      const dx = w.tx - w.x;
      const dz = w.tz - w.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.08) {
        if (w.wait <= 0 && this.grassSpots.length) {
          const sp = this.grassSpots[Math.floor(Math.random() * this.grassSpots.length)];
          w.tx = sp.x + 0.5;
          w.tz = sp.z + 0.5;
          w.wait = 2 + Math.random() * 3;
        }
      } else {
        const sp = 0.7;
        w.x += (dx / d) * sp * dt;
        w.z += (dz / d) * sp * dt;
        w.group.rotation.y = Math.atan2(dx, dz);
        w.group.position.y = 0.05 + Math.abs(Math.sin(t * 9 + w.phase)) * 0.12;
      }
      w.group.position.x = w.x;
      w.group.position.z = w.z;
      const tail = w.group.userData.tail as THREE.Group | null | undefined;
      if (tail) tail.rotation.y = Math.sin(t * 4 + w.phase) * 0.3;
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
