import * as THREE from 'three';
import { BLOCKED, getMap, tileAt, type MapDef } from '../data/maps';
import { REGIONS, type RegionPalette } from '../data/regions';
import { buildTrainer, mat } from './models';
import { buildProceduralCreature } from './procedural';
import { Instancer, PartSet, adoptModel, type MatOpts, type PartRef } from './world-batch';
import { SPECIES } from '../data/species';
import { roomStyle as getRoomStyle, type RoomStyle } from '../game/town';
import { clockHour } from '../game/time';
const SPECIES_EXISTS = (id: string) => !!SPECIES[id];

const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CONE = new THREE.ConeGeometry(0.5, 1, 6);
const SPHERE = new THREE.SphereGeometry(0.5, 8, 6);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
const WING = new THREE.PlaneGeometry(0.26, 0.2);

/** Shared pool of real-time point lights (only the nearest lamp/torch sites are lit). */
const LIGHT_POOL = 5;
const IDENTITY = new THREE.Matrix4();

interface NpcRuntime {
  id: string;
  def: MapDef['npcs'][number];
  pivot: THREE.Object3D;
  ps: PartSet;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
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

interface LightSite {
  x: number;
  y: number;
  z: number;
  color: number;
  dist: number;
  power: number;
  /** Set for flickering torch / lantern sites: the pool hands the light back here. */
  torch: TorchFlame | null;
}

interface TorchFlame {
  ref: PartRef;
  x: number;
  y: number;
  z: number;
  color: number;
  /** Flicker shape: lanterns flicker gently, cave torches stronger. */
  power: number;
  phase: number;
  light: THREE.PointLight | null;
}

interface WildRuntime {
  pivot: THREE.Object3D;
  ps: PartSet;
  tail: THREE.Object3D | null;
  x: number;
  z: number;
  tx: number;
  tz: number;
  wait: number;
  phase: number;
  yaw: number;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export class World {
  readonly group = new THREE.Group();
  readonly map: MapDef;
  readonly palette: RegionPalette;
  /** Every static / small-animated mesh lives in shared instanced buckets. */
  readonly inst: Instancer;
  private partSets: PartSet[] = [];
  private npcRuntimes: NpcRuntime[] = [];
  private hiddenMeshes = new Map<string, { b: number; i: number; x: number; z: number; phase: number; rotY: number }>();
  private hiddenCollected: (x: number, z: number) => boolean;
  private gardenStage: (x: number, z: number) => number;
  private gardenMeshes = new Map<string, { stage: number; slots: PartRef[] }>();
  private elapsed = 0;
  private swayUniforms: { value: number }[] = [];
  private floatUniform = { value: 0 };
  private flags: { ref: PartRef; x: number; y: number; z: number; color: number; phase: number }[] = [];
  private smokes: { puffs: PartRef[]; base: THREE.Vector3; phase: number; mat: THREE.Material }[] = [];
  private butterflies: { body: PartRef; wl: PartRef; wr: PartRef; cx: number; cz: number; r: number; phase: number; speed: number }[] = [];
  private birds: { body: PartRef; wl: PartRef; wr: PartRef; r: number; phase: number; speed: number; y: number }[] = [];
  private wilds: WildRuntime[] = [];
  private grassSpots: { x: number; z: number }[] = [];
  private fireflies: THREE.Points | null = null;
  private fireflyMat: THREE.PointsMaterial | null = null;
  private fireflyPos: Float32Array | null = null;
  private fireflyBase: Float32Array | null = null;
  private beam: THREE.Group | null = null;
  private lavaMats: THREE.Material[] = [];
  private torchFlames: TorchFlame[] = [];
  private dayFactor = 1;
  private clockTime = 8;
  private night = false;
  private roomStyle: RoomStyle;
  private lamps: { mat: THREE.Material }[] = [];
  private lampMatCache = new Map<string, THREE.MeshStandardMaterial>();
  // ---- pooled point lights ----
  private lightSites: LightSite[] = [];
  private lightPool: THREE.PointLight[] = [];
  private lightBudget = LIGHT_POOL;
  private lampK = 0;
  private lastPickX = NaN;
  private lastPickZ = NaN;
  private focusX = 0;
  private focusZ = 0;
  // ---- small animated props stored as instances ----
  private clockHands: { hour: PartRef; minute: PartRef; x: number; y: number; z: number; hz: number; mz: number } | null = null;
  private vaneArrow: { shaft: PartRef; head: PartRef; tail: PartRef; x: number; y: number; z: number } | null = null;
  private pendulum: { rod: PartRef; bob: PartRef; x: number; y: number; z: number } | null = null;
  private mCompose = new THREE.Matrix4();
  private mParent = new THREE.Matrix4();
  private mChild = new THREE.Matrix4();
  private sTmp = new THREE.Vector3();
  onNpcEmote: ((x: number, z: number, text: string) => void) | null = null;

  constructor(mapId: string, hiddenCollected?: (x: number, z: number) => boolean, gardenStage?: (x: number, z: number) => number, roomStyle = 0) {
    this.map = getMap(mapId);
    this.palette = (REGIONS[this.map.region] ?? REGIONS.palmwind).palette;
    this.inst = new Instancer(this.group);
    this.hiddenCollected = hiddenCollected ?? (() => false);
    this.gardenStage = gardenStage ?? (() => 0);
    this.roomStyle = getRoomStyle(roomStyle);
  }

  private isIndoor(): boolean {
    const id = this.map.id;
    return id === 'center' || id === 'home' || id === 'hall' || !!this.map.cave;
  }

  /**
   * Adds one static part to the shared instanced buckets. Vertex-animated classes (swaying grass,
   * rippling water, glowing lava) attach their shader hook to the bucket material the first time.
   */
  private add(
    kind: 'box' | 'plane' | 'cone',
    geo: THREE.BufferGeometry,
    color: number,
    opts: MatOpts | undefined,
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
  ): PartRef {
    const ref = this.inst.add(geo, color, opts, cast, receive, x, y, z, sx, sy, sz, rx, ry, rz);
    const m = this.inst.buckets[ref.b].material;
    if (kind === 'cone') this.applySway(m);
    else if (kind === 'box') {
      if (color === this.palette.water && opts?.transparent && opts.opacity === 0.8) this.applyFloat(m);
      if (color === this.palette.lava && opts?.emissive === 0xff3a00) this.applyLava(m);
    }
    return ref;
  }

  /** Tall grass / flowers: vertices above the base sway with a shared time uniform. */
  private applySway(m: THREE.Material): void {
    if (m.userData.sway) return;
    m.userData.sway = true;
    const u = { value: 0 };
    this.swayUniforms.push(u);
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

  /** Water tiles: gentle ripple in the vertex shader (per-tile phase from the instance position). */
  private applyFloat(m: THREE.Material): void {
    if (m.userData.float) return;
    m.userData.float = true;
    const u = this.floatUniform;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = u;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(uTime * 1.9 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27) * 0.045;
         transformed.y += sin(uTime * 1.1 + instanceMatrix[3].z * 0.5) * 0.03;`,
      );
    };
    m.needsUpdate = true;
  }

  private applyLava(m: THREE.Material): void {
    if (!this.lavaMats.includes(m)) this.lavaMats.push(m);
  }
  private addBox(color: number, opts: Parameters<typeof mat>[1], cast: boolean, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0): PartRef {
    return this.add('box', BOX, color, opts, cast, true, x, y, z, w, h, d, rx, ry, rz);
  }

  private addPlane(color: number, x: number, y: number, z: number, receive = true): PartRef {
    return this.add('plane', PLANE, color, { rough: 1 }, false, receive, x, y, z, 1, 1, 1);
  }

  private addTile(x: number, z: number, ch: string): void {
    const p = this.palette;
    const cave = !!this.map.cave;
    const indoor = this.isIndoor();
    const cx = x + 0.5;
    const cz = z + 0.5;
    const alt = (x + z) % 2 === 0;

    if (indoor) {
      if (cave) {
        this.addPlane(ch === '=' || ch === 'D' ? (alt ? 0x5a554e : 0x524d46) : (alt ? 0x4b4742 : 0x433f3a), cx, 0.01, cz);
      } else {
        const id = this.map.id;
        const home = id === 'home';
        const hall = id === 'hall';
        const pathCol = home ? (alt ? 0xc9a878 : 0xbe9d6c) : hall ? (alt ? 0xa9855c : 0xa07c55) : (alt ? 0xb89468 : 0xae8a5f);
        const floorCol = home ? this.roomStyle.floor : hall ? 0xc6b18b : 0xcdb78f;
        this.addPlane(ch === '=' || ch === 'D' ? pathCol : floorCol, cx, 0.01, cz);
      }
    } else if (ch === '=' || ch === 'D') {
      if (this.map.id === 'town') {
        const tones = [0xdcc48f, 0xd2b983, 0xe4cf9f, 0xd7bf8a];
        this.addPlane(tones[(x * 3 + z * 5) % 4], cx, 0.01, cz);
      } else {
        this.addPlane(alt ? p.pathA : p.pathB, cx, 0.01, cz);
      }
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
            const home = this.map.id === 'home';
            const wallA = home ? this.roomStyle.wall : this.map.id === 'hall' ? 0xf1e7d2 : 0xf2e6c9;
            const wallB = home ? this.roomStyle.wall : this.map.id === 'hall' ? 0xe6dac2 : 0xe7d8b6;
            const trim = home ? this.roomStyle.trim : this.map.id === 'hall' ? 0x7a5a3a : 0x8a6a4a;
            this.addBox(alt ? wallA : wallB, undefined, true, cx, 1.0, cz, 0.98, 2.0, 0.98);
            this.addBox(trim, undefined, true, cx, 2.05, cz, 1.02, 0.18, 1.02);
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
        const town = this.map.id === 'town';
        const isHall = town && x >= 3 && x <= 7 && z >= 2 && z <= 4;
        const isHome = town && x >= 15 && x <= 19 && z >= 2 && z <= 4;
        const wallCol = isCenter ? 0xf7efe0 : isHall ? (alt ? 0xece5d6 : 0xe0d8c6) : isHome ? (alt ? 0xf6e5c8 : 0xecd9b9) : alt ? 0xf2e6c9 : 0xe7d8b6;
        const roofCol = isCenter ? 0xe0566f : isHall ? (alt ? 0x3f8798 : 0x357586) : alt ? 0xc8553d : 0xb3452f;
        this.addBox(wallCol, undefined, true, cx, 1.0, cz, 0.98, 2.0, 0.98);
        this.addBox(roofCol, undefined, true, cx, 2.21, cz, 1.02, 0.42, 1.02);
        if (!isCenter && (x + z) % 3 === 0 && !'Ho'.includes(this.map.rows[z + 1]?.[x] ?? 'T')) {
          const warm = isHome || isHall;
          this.addBox(warm ? 0xffe2a0 : 0x8fd3ff, { emissive: warm ? 0xff9d3a : 0x3f8fd6 }, false, cx, 1.35, cz + 0.5, 0.36, 0.36, 0.04);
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
  }  private buildWarpLandmarks(): void {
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
      this.addPlane(0x1b1715, cx, 0.025, cz, false);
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
        const ref = this.inst.add(SPHERE, glow, { emissive: glow, rough: 0.2 }, false, false, fx, 1.78, fz, 0.32, 0.32, 0.32);
        const torch: TorchFlame = { ref, x: fx, y: 1.78, z: fz, color: glow, power: 1.8, phase: wp.x + wp.z + side, light: null };
        this.torchFlames.push(torch);
        this.addLightSite(fx, 1.85, fz, glow, 6, 1.8, torch);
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
  }  private buildBorder(): void {
    const rows = this.map.rows;
    const H = rows.length;
    const W = rows[0]?.length ?? 0;
    const cave = !!this.map.cave;
    const indoor = this.isIndoor();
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
    // Buckets upload themselves; this is kept as the single "static world is complete" hook.
    this.inst.flush();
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
    const stationaryKinds = new Set(['heal', 'gift', 'shop', 'minigame', 'quest', 'tower', 'breed', 'relearner', 'legend', 'clock']);
    const indoor = this.isIndoor();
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
      // Instanced copy of the trainer: pivot tree mirrors the group hierarchy, parts share buckets.
      const { pivot, ps, mirror } = adoptModel(this.inst, this.group, g);
      this.partSets.push(ps);
      const legs = ((g.userData.legs as THREE.Group[] | undefined) ?? []).map((o) => mirror(o)).filter((o): o is THREE.Object3D => !!o);
      const arms = ((g.userData.arms as THREE.Group[] | undefined) ?? []).map((o) => mirror(o)).filter((o): o is THREE.Object3D => !!o);
      const stationary = indoor || (npc.kind !== undefined && stationaryKinds.has(npc.kind));
      const radius = stationary ? 0 : warden ? 1.2 : npc.team ? 1.7 : this.map.cave ? 1.4 : 2.4;
      const rt: NpcRuntime = {
        id: npc.id, def: npc, pivot, ps, legs, arms,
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
    this.buildTownExtras();
    this.buildProps();
    for (const h of this.map.hidden ?? []) {
      if (this.hiddenCollected(h.x, h.z)) continue;
      const ref = this.inst.add(BOX, 0xffcf4a, { emissive: 0xffa000, rough: 0.3 }, true, false, h.x + 0.5, 0.45, h.z + 0.5, 0.28, 0.28, 0.28, 0.5, 0.7, 0.2);
      this.hiddenMeshes.set(`${h.x},${h.z}`, { b: ref.b, i: ref.i, x: h.x + 0.5, z: h.z + 0.5, phase: (h.x + h.z) * 0.6, rotY: 0.7 });
    }
    for (const plot of this.map.garden ?? []) {
      const stage = this.gardenStage(plot.x, plot.z);
      this.gardenMeshes.set(`${plot.x},${plot.z}`, { stage, slots: this.allocGarden(plot.x + 0.5, plot.z + 0.5, stage) });
    }
  }

  private buildDecor(): void {
    const map = this.map;
    const rows = map.rows;
    const cave = !!map.cave;
    const indoor = this.isIndoor();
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
        if (map.id === 'town' && r.x >= 4 && r.x <= 6 && r.z >= 2 && r.z <= 3) continue; // hall clock tower footprint
        const px = r.x + 0.5;
        const pz = r.z + 0.5;
        this.inst.add(BOX, 0x6b4a2f, undefined, true, true, px, 2.95, pz, 0.06, 1.1, 0.06);
        const color = r.ch === 'o' ? 0xffcf4a : 0xff6f91;
        const ref = this.inst.add(BOX, color, { emissive: 0x552200 }, true, true, px + 0.3, 3.3, pz, 0.55, 0.34, 0.04);
        this.flags.push({ ref, x: px + 0.3, y: 3.3, z: pz, color, phase: (r.x + r.z) * 0.7 });
      }
      // chimney smoke (instanced puffs, one transparent basic material per chimney)
      for (let i = 0; i < roofs.length && this.smokes.length < 4; i++) {
        const r = roofs[i];
        if (r.ch !== 'H') continue;
        const town = map.id === 'town';
        if (town && !(r.x >= 15 && r.x <= 19 && r.z >= 2 && r.z <= 4)) continue; // only Your Home has a chimney
        const sm = new THREE.MeshBasicMaterial({ color: 0xd8dde4, transparent: true, opacity: 0.35, depthWrite: false });
        const puffs: PartRef[] = [];
        for (let j = 0; j < 4; j++) {
          // parked at NaN scale until the first update places them (hidden)
          const ref = this.inst.addMat(SPHERE, sm, 0xffffff, false, false, 0, -9999, 0, 0, 0, 0);
          puffs.push(ref);
        }
        this.smokes.push({
          puffs,
          base: town ? new THREE.Vector3(18.3, 3.6, 2.8) : new THREE.Vector3(r.x + 0.75, 2.55, r.z + 0.35),
          phase: (this.smokes.length * 0.37) % 1,
          mat: sm,
        });
      }
      // butterflies (3 instanced parts each: body + 2 wings, colour per instance)
      const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      for (let i = 0; i < Math.min(4, open.length); i++) {
        const spot = open[(i * 5 + 3) % open.length];
        const col = [0xffd6e6, 0xfff2a8, 0xbfe9ff, 0xd9b8ff][i % 4];
        const body = this.inst.add(BOX, 0x3b3f4a, undefined, false, false, 0, -9999, 0, 0.05, 0.05, 0.2);
        const wl = this.inst.addMat(WING, wingMat, col, false, false, 0, -9999, 0, 1, 1, 1);
        const wr = this.inst.addMat(WING, wingMat, col, false, false, 0, -9999, 0, 1, 1, 1);
        this.butterflies.push({ body, wl, wr, cx: spot.x + 0.5, cz: spot.z + 0.5, r: 1.2 + (i % 3) * 0.6, phase: i * 1.3, speed: 0.7 + (i % 4) * 0.15 });
      }
      // birds (body + 2 wings, instanced)
      for (let i = 0; i < 2; i++) {
        const body = this.inst.add(BOX, 0x2b3440, undefined, true, false, 0, -9999, 0, 0.12, 0.08, 0.38);
        const wl = this.inst.add(BOX, 0x2b3440, undefined, true, false, 0, -9999, 0, 0.7, 0.05, 0.22);
        const wr = this.inst.add(BOX, 0x2b3440, undefined, true, false, 0, -9999, 0, 0.7, 0.05, 0.22);
        this.birds.push({ body, wl, wr, r: 11 + i * 4, phase: i * 2.1, speed: 0.16 + i * 0.03, y: 8.5 + i * 1.2 });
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
        const x = sp.x + 0.5;
        const z = sp.z + 0.5;
        this.inst.add(BOX, 0x4a3526, undefined, true, true, x, 0.75, z, 0.14, 1.5, 0.14);
        const ref = this.inst.add(SPHERE, 0xffb347, { emissive: 0xff6a2a }, false, false, x, 1.65, z, 0.42, 0.42, 0.42);
        const torch: TorchFlame = { ref, x, y: 1.65, z, color: 0xffb347, power: 2.2, phase: sp.x + sp.z, light: null };
        this.torchFlames.push(torch);
        this.addLightSite(x, 1.8, z, 0xff9a4a, 7, 2.2, torch);
      }
    }

    // wild Pukimon wandering in tall grass (instanced creatures on pivot trees)
    if (grass.length > 0) {
      const species = cave ? ['duneworm', 'mossling', 'zapbun'] : map.region === 'mosswood' ? ['mossling', 'leafling', 'cindercub'] : map.region === 'ember' ? ['emberhorn', 'cindercub', 'duneworm'] : map.region === 'tidal' ? ['dewfin', 'tidebub', 'tidepup'] : map.region === 'frostpeak' ? ['frostkit', 'snowhare', 'pinewisp'] : ['wispurr', 'sparkit', 'pebblo'];
      this.grassSpots = grass;
      for (let i = 0; i < 5; i++) {
        const spot = grass[(i * 37 + 11) % grass.length];
        const spId = species[i % species.length];
        if (!SPECIES_EXISTS(spId)) continue;
        // Stable individual seed from tile + slot: two wild Pukimon of the same species
        // get distinct procedural markings while remaining deterministic per map.
        const g = buildProceduralCreature(spId, false, (spot.x * 73856093) ^ (spot.z * 19349663) ^ (i * 83492791));
        g.scale.setScalar(0.52);
        g.position.set(spot.x + 0.5, 0.05, spot.z + 0.5);
        const { pivot, ps, mirror } = adoptModel(this.inst, this.group, g);
        this.partSets.push(ps);
        let tail = mirror(g.userData.tail as THREE.Object3D | null | undefined);
        if (tail && tail.parent) {
          // Small isolated pivot at the tail's rest position: only the tail parts (already world-posed here) follow it.
          const rel = new THREE.Object3D();
          rel.position.set(0, 0, 0);
          tail.updateMatrix();
          tail.parent.add(rel);
          rel.position.setFromMatrixPosition(tail.matrix);
          tail.rotation.set(0, 0, 0);
          tail.parent = rel;
          tail = rel;
        }
        this.wilds.push({ pivot, ps, tail, x: spot.x + 0.5, z: spot.z + 0.5, tx: spot.x + 0.5, tz: spot.z + 0.5, wait: 1 + i * 0.8, phase: i * 1.4, yaw: 0 });
      }
    }
  }

  /**
   * Registers a warm light site. Its emissive material is shared per (colour, matColor, power), so
   * every lamp body / glow box of that look lands in the same instanced bucket. The real
   * PointLight is not created here: the pooled lights are assigned to the nearest sites each
   * time the player moves (see `assignLights`).
   */
  private addLamp(x: number, y: number, z: number, color: number, dist: number, power: number, matColor: number): { body: THREE.MeshStandardMaterial; glow: THREE.MeshStandardMaterial } {
    const key = `${color}:${matColor}:${power}`;
    let lm = this.lampMatCache.get(key);
    if (!lm) {
      lm = new THREE.MeshStandardMaterial({ color: matColor, emissive: color, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.05 });
      lm.userData.keepColor = true;
      // Runtime handle for the pooled lights: the emissive lamp material is shared per look, so
      // one emissiveIntensity write brightens every lamp body / glow box of that look at once.
      lm.userData.lamp = { base: 0.3, gain: 1.2 };
      this.lampMatCache.set(key, lm);
      this.lamps.push({ mat: lm });
    }
    // Soft bright halo box (no shadows, never an occluder), brighter than the fixture itself.
    let gm = this.lampMatCache.get(key + ':glow');
    if (!gm) {
      gm = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: color, emissiveIntensity: 0.2, roughness: 0.4, metalness: 0.05 });
      gm.userData.keepColor = true;
      gm.userData.lamp = { base: 0.2, gain: 1.6 };
      this.lampMatCache.set(key + ':glow', gm);
      this.lamps.push({ mat: gm });
    }
    this.addLightSite(x, y, z, color, dist, power, null);
    return { body: lm, glow: gm };
  }

  /** Emissive halo box of a lamp site (shares the glow material so setDay brightens it). */
  private addGlow(gm: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): PartRef {
    return this.inst.addMat(BOX, gm, 0xffffff, false, false, x, y, z, w, h, d);
  }

  /** Current walking position of an NPC (runtime position while it wanders, spawn tile otherwise). */
  npcPos(id: string): { x: number; z: number } {
    const r = this.npcRuntimes.find((n) => n.id === id);
    if (r) return { x: r.x, z: r.z };
    const def = this.map.npcs.find((n) => n.id === id);
    return def ? { x: def.x + 0.5, z: def.z + 0.5 } : { x: 0, z: 0 };
  }

  /** Town-only landmark dressing: Puki Center orb emblem & canopy, Home chimney/mailbox, Hall clock tower, street lamps. */
  private buildTownExtras(): void {
    if (this.map.id !== 'town') return;
    const box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, cast = true) =>
      this.inst.add(BOX, color, undefined, cast, true, x, y, z, w, h, d);

    // ---- Puki Center (roof x10..14, z12..14, door at 12,14) ----
    // Giant Puki-ball emblem on the roof.
    this.inst.add(SPHERE, 0xff6f7f, { emissive: 0xff3d5a, rough: 0.35 }, true, true, 12.5, 3.5, 13.5, 1.12, 1.12, 1.12);
    box(0xffffff, 12.5, 3.5, 13.5, 1.16, 0.28, 1.16, false);
    box(0x16202b, 12.5, 3.5, 13.5, 1.2, 0.1, 1.2, false);
    this.inst.add(SPHERE, 0xffffff, { emissive: 0xffffff, rough: 0.3 }, false, true, 12.5, 3.5, 14.08, 0.34, 0.34, 0.2);
    // Orb sign above the door + striped canopy.
    box(0x16202b, 12.5, 2.72, 15.08, 1.05, 0.56, 0.12, false);
    this.inst.add(SPHERE, 0xff6f7f, { emissive: 0xff3d5a, rough: 0.3 }, false, true, 12.5, 2.72, 15.18, 0.4, 0.4, 0.24);
    box(0xffffff, 12.5, 2.72, 15.2, 0.42, 0.1, 0.22, false);
    box(0xe0566f, 12.5, 2.5, 15.38, 3.1, 0.12, 0.95, false);
    for (let i = 0; i < 5; i++) {
      box(i % 2 === 0 ? 0xfff6ee : 0xe0566f, 11.3 + i * 0.6, 2.42, 15.78, 0.6, 0.08, 0.52, false);
    }
    box(0xf7efe0, 11.12, 1.25, 15.66, 0.14, 2.5, 0.14);
    box(0xf7efe0, 13.88, 1.25, 15.66, 0.14, 2.5, 0.14);
    const centerLamp = this.addLamp(12.5, 2.05, 15.8, 0xffd9a0, 7, 2.0, 0xffe2a8);
    this.addGlow(centerLamp.glow, 12.5, 2.24, 15.2, 0.3, 0.3, 0.16);

    // ---- Your Home (roof x15..19, z2..4, door at 17,4) ----
    box(0x9a5a44, 18.3, 3.0, 2.8, 0.52, 1.3, 0.52);
    box(0x6f4434, 18.3, 3.7, 2.8, 0.66, 0.14, 0.66);
    box(0x8a5a3a, 17.5, 0.03, 5.28, 0.95, 0.05, 0.55, false); // doormat
    // Mailbox beside the door path.
    box(0x6b4a2f, 18.15, 0.5, 5.3, 0.1, 1.0, 0.1);
    box(0xd9534f, 18.15, 1.08, 5.3, 0.36, 0.28, 0.48);
    box(0xffcf4a, 18.4, 1.18, 5.18, 0.05, 0.2, 0.12, false);
    // Window flower boxes.
    for (const fx of [16.1, 18.9]) {
      box(0x8a5a3a, fx, 1.06, 5.12, 0.66, 0.16, 0.2, false);
      for (let i = 0; i < 3; i++) {
        this.inst.add(SPHERE, [0xff6f91, 0xffd23f, 0xbfe9ff][i], undefined, false, true, fx - 0.2 + i * 0.2, 1.2, 5.14, 0.16, 0.16, 0.16);
      }
    }
    const homeLamp = this.addLamp(17.5, 2.05, 5.55, 0xffc978, 7, 2.0, 0xffe2a8);
    this.addGlow(homeLamp.glow, 17.5, 2.32, 5.1, 0.22, 0.3, 0.16);

    // ---- Palmwind Hall (roof x3..7, z2..4, door at 5,4) ----
    // Clock tower rising from the roof.
    box(0xece4d2, 5.5, 3.72, 3.4, 1.72, 2.6, 1.72);
    box(0x357586, 5.5, 5.06, 3.4, 1.86, 0.16, 1.86, false);
    this.inst.add(CONE, 0x3f8798, undefined, true, true, 5.5, 5.62, 3.4, 2.5, 1.1, 2.5);
    box(0xffcf4a, 5.5, 6.32, 3.4, 0.08, 0.42, 0.08, false);
    this.inst.add(SPHERE, 0xffcf4a, { emissive: 0xffb000 }, false, true, 5.5, 6.58, 3.4, 0.24, 0.24, 0.24);
    // Clock face (octagonal cylinder turned toward +z) + animated hands (instanced, driven by setClock).
    this.inst.add(CYL, 0x2f3a45, undefined, true, true, 5.5, 4.0, 4.27, 1.36, 0.1, 1.36, Math.PI / 2);
    this.inst.add(CYL, 0xfff6dc, { emissive: 0x6a5a3a, rough: 0.5 }, false, true, 5.5, 4.0, 4.33, 1.16, 0.08, 1.16, Math.PI / 2);
    const hh = this.inst.add(BOX, 0x1b2430, undefined, true, true, 5.5, 4.12, 4.39, 0.075, 0.3, 0.04);
    const mh = this.inst.add(BOX, 0x1b2430, undefined, true, true, 5.5, 4.19, 4.4, 0.05, 0.44, 0.04);
    this.clockHands = { hour: hh, minute: mh, x: 5.5, y: 4.0, z: 4.39, hz: 0.12, mz: 0.02 };
    this.setClock(this.clockTime);
    this.inst.add(SPHERE, 0xffcf4a, undefined, false, true, 5.5, 4.0, 4.44, 0.12, 0.12, 0.08);
    // Tower windows, banner, steps, door lanterns.
    for (const fx of [5.05, 5.95]) {
      this.inst.add(BOX, 0xffe2a0, { emissive: 0xff9d3a }, false, true, fx, 3.1, 4.27, 0.16, 0.34, 0.05);
    }
    box(0x2f8f6b, 6.62, 1.85, 5.06, 0.52, 1.15, 0.06, false);
    box(0xffcf4a, 6.62, 2.05, 5.09, 0.52, 0.14, 0.05, false);
    box(0xd8cfc0, 5.5, 0.07, 5.34, 1.6, 0.14, 0.7, false);
    for (const fx of [4.3, 6.7]) {
      const lm = this.addLamp(fx, 2.0, 5.5, 0xffd9a0, 6.5, 1.9, 0xffe2a8);
      this.addGlow(lm.glow, fx, 2.05, 5.1, 0.2, 0.28, 0.16);
      box(0x2f3a45, fx, 2.24, 5.08, 0.28, 0.06, 0.2, false);
    }

    // ---- Street lamps along the paths (they light up after dark) ----
    const lampTiles: [number, number][] = [[4, 6], [19, 6], [10, 9], [12, 11], [14, 15], [18, 8], [12, 18], [14, 18]];
    for (const [lx, lz] of lampTiles) {
      const x = lx + 0.5;
      const z = lz + 0.5;
      box(0x2b3642, x, 0.1, z, 0.3, 0.2, 0.3);
      box(0x2b3642, x, 1.25, z, 0.1, 2.3, 0.1);
      box(0x2b3642, x, 2.42, z, 0.36, 0.07, 0.36, false);
      // The lantern box itself is the lit part: it shares the lamp material so setDay turns it on.
      const lm = this.addLamp(x, 2.55, z, 0xffd27a, 8, 2.3, 0xffe6b0);
      this.inst.addMat(BOX, lm.body, 0xffffff, false, false, x, 2.6, z, 0.28, 0.34, 0.28);
      box(0x2b3642, x, 2.84, z, 0.38, 0.08, 0.38, false);
    }
  }

  /** Interactive furniture for indoor maps (bed, kitchen, wardrobe, alarm, quest board, trophy wall, weather vane, inn, clock). */
  private buildProps(): void {
    const props = this.map.props ?? [];
    if (!props.length) return;
    const rs = this.roomStyle;
    const box = (color: number, x: number, y: number, z: number, w: number, h: number, d: number, opts?: MatOpts, cast = true) =>
      this.inst.add(BOX, color, opts, cast, true, x, y, z, w, h, d);

    for (const p of props) {
      const cx = p.x + 0.5;
      const cz = p.z + 0.5;
      switch (p.kind) {
        case 'bed': {
          box(0x7a5230, cx, 0.14, cz, 0.98, 0.28, 1.72);
          box(0x7a5230, cx, 0.62, cz - 0.84, 1.02, 0.62, 0.1);
          box(0xfdf8ee, cx, 0.36, cz, 0.9, 0.18, 1.6);
          box(rs.bed, cx, 0.47, cz + 0.26, 0.92, 0.1, 1.06);
          box(rs.accent, cx, 0.5, cz + 0.74, 0.92, 0.08, 0.16);
          box(0xffffff, cx, 0.5, cz - 0.58, 0.58, 0.14, 0.32);
          break;
        }
        case 'kitchen': {
          box(0xb98a5a, cx, 0.44, cz, 0.98, 0.88, 0.72);
          box(0xe8dcc8, cx, 0.9, cz, 1.02, 0.08, 0.76);
          box(0x2f3640, cx - 0.22, 0.95, cz, 0.52, 0.05, 0.52);
          this.inst.add(CYL, 0x3f4a56, undefined, true, true, cx - 0.22, 1.06, cz, 0.34, 0.18, 0.34);
          this.inst.add(SPHERE, 0xffcf4a, undefined, true, true, cx - 0.22, 1.18, cz, 0.1, 0.08, 0.1);
          box(0xd9b27a, cx + 0.26, 0.95, cz + 0.06, 0.3, 0.04, 0.42);
          this.inst.add(SPHERE, 0xff8fa8, undefined, true, true, cx + 0.26, 1.02, cz - 0.14, 0.22, 0.2, 0.22);
          this.inst.add(SPHERE, 0xffd23f, undefined, true, true, cx + 0.36, 1.02, cz - 0.1, 0.14, 0.14, 0.14);
          break;
        }
        case 'wardrobe': {
          box(rs.trim, cx, 0.95, cz, 0.98, 1.9, 0.56);
          box(rs.bed, cx - 0.235, 1.0, cz + 0.29, 0.44, 1.62, 0.05, undefined, false);
          box(rs.bed, cx + 0.235, 1.0, cz + 0.29, 0.44, 1.62, 0.05, undefined, false);
          box(0xffcf4a, cx - 0.06, 1.0, cz + 0.33, 0.05, 0.18, 0.04, undefined, false);
          box(0xffcf4a, cx + 0.06, 1.0, cz + 0.33, 0.05, 0.18, 0.04, undefined, false);
          box(rs.accent, cx, 1.96, cz, 1.04, 0.12, 0.62);
          break;
        }
        case 'alarm': {
          box(0x8a5a3a, cx, 0.25, cz, 0.56, 0.5, 0.44);
          box(0xb07d48, cx, 0.53, cz, 0.64, 0.06, 0.52);
          this.inst.add(CYL, 0xff6f7f, undefined, true, true, cx, 0.76, cz, 0.36, 0.16, 0.36, Math.PI / 2);
          this.inst.add(CYL, 0xfff8e8, undefined, false, true, cx, 0.76, cz + 0.09, 0.27, 0.05, 0.27, Math.PI / 2);
          this.inst.add(SPHERE, 0xffcf4a, undefined, true, true, cx - 0.14, 0.94, cz, 0.11, 0.11, 0.11);
          this.inst.add(SPHERE, 0xffcf4a, undefined, true, true, cx + 0.14, 0.94, cz, 0.11, 0.11, 0.11);
          box(0x1b2430, cx - 0.1, 0.76, cz + 0.12, 0.04, 0.12, 0.02, undefined, false);
          box(0x1b2430, cx + 0.08, 0.8, cz + 0.12, 0.04, 0.08, 0.02, undefined, false);
          break;
        }
        case 'board': {
          box(0x6b4a2f, cx - 0.62, 0.85, cz, 0.12, 1.7, 0.12);
          box(0x6b4a2f, cx + 0.62, 0.85, cz, 0.12, 1.7, 0.12);
          box(0x9a6a3f, cx, 1.32, cz, 1.52, 0.98, 0.1);
          box(0x2f8f6b, cx, 1.9, cz + 0.02, 1.52, 0.16, 0.12, undefined, false);
          const notes: [number, number, number, number][] = [
            [cx - 0.45, 1.5, 0.3, 0.36], [cx - 0.05, 1.42, 0.3, 0.3], [cx + 0.38, 1.54, 0.32, 0.34], [cx + 0.3, 1.18, 0.28, 0.26],
          ];
          const noteCols = [0xfff3c4, 0xffd6e6, 0xcfe8ff, 0xfff3c4];
          notes.forEach(([nx, ny, nw, nh], i) => {
            box(noteCols[i], nx, ny, cz + 0.07, nw, nh, 0.03, undefined, false);
            box(0xe0566f, nx, ny + nh / 2 - 0.03, cz + 0.09, 0.06, 0.06, 0.02, undefined, false);
          });
          break;
        }
        case 'trophy': {
          box(0x7a5230, cx, 0.56, cz, 1.5, 1.12, 0.46);
          box(0xb07d48, cx, 1.15, cz, 1.58, 0.08, 0.52);
          const cups: [number, number][] = [[-0.45, 0xffcf4a], [0, 0xffcf4a], [0.45, 0xc9d4e0]];
          for (const [ox, col] of cups) {
            const gl = { emissive: col === 0xffcf4a ? 0x8a5a00 : 0x4a5a6a };
            this.inst.add(CYL, 0x6b4a2f, undefined, true, true, cx + ox, 1.24, cz, 0.18, 0.08, 0.18);
            this.inst.add(CYL, col, gl, true, true, cx + ox, 1.4, cz, 0.22, 0.24, 0.22);
            this.inst.add(SPHERE, col, gl, true, true, cx + ox, 1.56, cz, 0.14, 0.14, 0.14);
          }
          this.inst.add(SPHERE, 0xffe07a, { emissive: 0xffb000 }, true, true, cx, 1.66, cz, 0.16, 0.16, 0.16);
          break;
        }
        case 'vane': {
          box(0x8a8f96, cx, 0.45, cz, 0.56, 0.9, 0.56);
          box(0xb8c0c8, cx, 0.93, cz, 0.66, 0.08, 0.66);
          box(0x2f3a45, cx, 1.5, cz, 0.07, 1.1, 0.07);
          box(0x2f3a45, cx, 1.98, cz, 1.0, 0.04, 0.05, undefined, false);
          box(0x2f3a45, cx, 1.98, cz, 0.05, 0.04, 1.0, undefined, false);
          const shaft = this.inst.add(BOX, 0xffcf4a, undefined, true, true, cx + 0.05, 2.12, cz, 0.7, 0.06, 0.06);
          const head = this.inst.add(CONE, 0xff6f7f, undefined, true, true, cx + 0.46, 2.12, cz, 0.2, 0.28, 0.2, 0, 0, -Math.PI / 2);
          const tail = this.inst.add(BOX, 0x4ad8ff, undefined, true, true, cx - 0.3, 2.12, cz, 0.2, 0.2, 0.04);
          this.vaneArrow = { shaft, head, tail, x: cx, y: 2.12, z: cz };
          box(0x2f3a45, cx, 2.32, cz, 0.09, 0.09, 0.09, undefined, false);
          break;
        }
        case 'inn': {
          box(0x5a3f2f, cx, 0.22, cz, 1.0, 0.44, 1.76);
          box(0x3f8f8f, cx, 0.5, cz, 0.94, 0.14, 1.66);
          box(0xfdf8ee, cx, 0.61, cz - 0.56, 0.62, 0.14, 0.34);
          box(0xffcf4a, cx, 0.6, cz + 0.56, 0.94, 0.1, 0.36);
          box(0x6b4a2f, cx - 0.82, 0.3, cz - 0.45, 0.36, 0.6, 0.36);
          const lm = this.addLamp(cx - 0.82, 0.85, cz - 0.45, 0xffd27a, 5, 1.5, 0xffe6b0);
          this.inst.addMat(BOX, lm.body, 0xffffff, false, false, cx - 0.82, 0.74, cz - 0.45, 0.2, 0.26, 0.2);
          break;
        }
        case 'clock': {
          box(0x6b4a2f, cx, 1.02, cz, 0.64, 2.04, 0.44);
          box(0x4a3322, cx, 0.09, cz, 0.76, 0.18, 0.52);
          box(0x4a3322, cx, 2.1, cz, 0.74, 0.14, 0.52);
          this.inst.add(CYL, 0xffcf4a, undefined, false, true, cx, 1.64, cz + 0.21, 0.56, 0.06, 0.56, Math.PI / 2);
          this.inst.add(CYL, 0xfff6dc, { emissive: 0x6a5a3a, rough: 0.5 }, false, true, cx, 1.64, cz + 0.25, 0.46, 0.05, 0.46, Math.PI / 2);
          this.inst.add(BOX, 0x1b2430, undefined, false, true, cx + 0.05, 1.72, cz + 0.29, 0.05, 0.22, 0.03, 0, 0, -0.9);
          this.inst.add(BOX, 0x1b2430, undefined, false, true, cx - 0.09, 1.66, cz + 0.29, 0.04, 0.3, 0.03, 0, 0, 0.5);
          box(0x2f3a45, cx, 1.02, cz + 0.2, 0.42, 0.62, 0.04, undefined, false);
          const rod = this.inst.add(BOX, 0xffcf4a, undefined, false, true, cx, 1.1, cz + 0.24, 0.04, 0.4, 0.03);
          const bob = this.inst.add(SPHERE, 0xffcf4a, { emissive: 0x8a5a00 }, false, true, cx, 0.88, cz + 0.24, 0.18, 0.18, 0.18);
          this.pendulum = { rod, bob, x: cx, y: 1.3, z: cz + 0.24 };
          break;
        }
      }
    }

    // Entry rugs + potted plants give the interiors a lived-in feel.
    const rug = (x: number, z: number, w: number, d: number, col: number, inner: number) => {
      box(col, x, 0.025, z, w, 0.03, d, undefined, false);
      box(inner, x, 0.032, z, w * 0.62, 0.03, d * 0.62, undefined, false);
    };
    if (this.map.id === 'home') rug(5.5, 7.4, 1.6, 1.2, rs.accent, rs.bed);
    if (this.map.id === 'hall') rug(8.5, 8.6, 1.8, 1.8, 0x2f8f6b, 0xffcf4a);
    if (this.map.id === 'center') {
      rug(5.5, 6.4, 1.4, 1.2, 0xe0566f, 0xfff6ee);
      for (const px of [1, 9]) {
        const x = px + 0.5;
        const z = 1.5;
        box(0xb07d48, x, 0.22, z, 0.5, 0.44, 0.5);
        this.inst.add(SPHERE, 0x2f8f4e, undefined, true, true, x, 0.72, z, 0.72, 0.7, 0.72);
        this.inst.add(SPHERE, 0x3e9b4a, undefined, true, true, x + 0.12, 0.98, z - 0.08, 0.42, 0.42, 0.42);
      }
    }
  }

  /** Allocates the instanced boxes of one garden plot at world position (wx, wz). */
  private allocGarden(wx: number, wz: number, stage: number): PartRef[] {
    const stored: [number, number, number, number, number, number, number][] = [[0x6b4a2f, 0, 0.06, 0, 0.74, 0.12, 0.74]];
    if (stage >= 1) stored.push([0x9b6a3f, 0, 0.18, 0, 0.16, 0.12, 0.16]);
    if (stage >= 2) {
      stored.push([0x2f8f4e, 0, 0.32, 0, 0.08, 0.3, 0.08]);
      stored.push([0x3e9b4a, 0.12, 0.42, 0.04, 0.22, 0.08, 0.16]);
      stored.push([0x3e9b4a, -0.1, 0.4, -0.05, 0.18, 0.08, 0.14]);
    }
    if (stage >= 3) {
      stored.push([0xff5e6c, 0.16, 0.5, 0.12, 0.15, 0.15, 0.15]);
      stored.push([0xffcf4a, -0.16, 0.5, 0.08, 0.15, 0.15, 0.15]);
      stored.push([0x6f9bff, 0.02, 0.52, -0.16, 0.15, 0.15, 0.15]);
    }
    return stored.map(([color, x, y, z, w, h, d]) => this.inst.add(BOX, color, undefined, true, true, wx + x, y, wz + z, w, h, d));
  }

  updateGarden(x: number, z: number, stage: number): void {
    const key = `${x},${z}`;
    const old = this.gardenMeshes.get(key);
    if (old && old.stage === stage) return;
    if (old) {
      for (const s of old.slots) this.inst.release(s.b, s.i);
      // Same footprint: reuse the plot's own slots (no bucket growth, nothing to flush twice).
      const slots = this.allocGarden(x + 0.5, z + 0.5, stage);
      for (let i = 0; i < slots.length; i++) {
        if (i < old.slots.length) {
          const o = old.slots[i];
          this.inst.copySlot(slots[i], o);
          old.slots[i] = o;
        } else {
          old.slots.push(slots[i]);
        }
      }
      for (let i = slots.length; i < old.slots.length; i++) this.inst.release(old.slots[i].b, old.slots[i].i);
      old.slots.length = slots.length;
      old.stage = stage;
      this.inst.flush();
      return;
    }
    this.gardenMeshes.set(key, { stage, slots: this.allocGarden(x + 0.5, z + 0.5, stage) });
    this.inst.flush();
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
    const ox = spot.x + 0.5;
    const oz = spot.z + 0.5;
    const add = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, opts?: MatOpts, rz = 0) => {
      return this.inst.add(geo, color, opts, true, true, ox + x, y, oz + z, sx, sy, sz, 0, 0, rz);
    };
    if (region === 'mosswood') {
      add(CYL, 0x5b3e28, 0, 2.2, 0, 1.1, 4.4, 1.1);
      add(CYL, 0x6b4a2f, 0.5, 1.5, 0.2, 0.5, 3.0, 0.5, undefined, -0.35);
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
      beam.position.set(ox, 5.9, oz);
      this.group.add(beam);
      this.beam = beam;
    }
  }

  removeHidden(x: number, z: number): void {
    const key = `${x},${z}`;
    const h = this.hiddenMeshes.get(key);
    if (!h) return;
    this.inst.release(h.b, h.i);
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
    this.inst.flush();
  }

  async buildAsync(onProgress: (progress: number) => void): Promise<void> {
    const rows = this.map.rows;
    const step = 4;
    for (let z0 = 0; z0 < rows.length; z0 += step) {
      const z1 = Math.min(rows.length, z0 + step);
      for (let z = z0; z < z1; z++) {
        for (let x = 0; x < rows[z].length; x++) this.addTile(x, z, rows[z][x]);
      }
      onProgress(0.85 * (z1 / rows.length));
      await nextFrame();
    }
    this.buildWarpLandmarks();
    this.buildBorder();
    this.finalize();
    onProgress(0.95);
    await nextFrame();
    this.buildNpcs();
    this.inst.flush();
    onProgress(1);
  }

  // ------------------------------------------------------------------ pooled point lights

  private addLightSite(x: number, y: number, z: number, color: number, dist: number, power: number, torch: TorchFlame | null): void {
    this.lightSites.push({ x, y, z, color, dist, power, torch });
  }

  /** Max number of real-time point lights this world may use (0 = emissive glow only). */
  setLightBudget(n: number): void {
    const b = Math.max(0, Math.min(LIGHT_POOL, Math.floor(n)));
    if (b === this.lightBudget) return;
    this.lightBudget = b;
    this.assignLights(true);
  }

  /** Hint from the player position: re-picks which lamp / torch sites own the pooled lights. */
  setFocus(px: number, pz: number): void {
    this.focusX = px;
    this.focusZ = pz;
  }

  /**
   * Assigns the pooled PointLights to the active sites (lit lamps + flickering torches) nearest
   * to the focus point. Called on day/night change, budget change and when the player crossed
   * half a tile (cheap re-pick; sight changes are otherwise invisible from one tile to the next).
   */
  private assignLights(force = false): void {
    const sites = this.lightSites;
    const fx = this.focusX;
    const fz = this.focusZ;
    const want = Math.min(this.lightBudget, sites.length);
    if (!force && Math.floor(fx * 2) === Math.floor(this.lastPickX * 2) && Math.floor(fz * 2) === Math.floor(this.lastPickZ * 2)) return;
    this.lastPickX = fx;
    this.lastPickZ = fz;
    while (this.lightPool.length < want) {
      const l = new THREE.PointLight(0xffffff, 0, 8, 2);
      this.lightPool.push(l);
      this.group.add(l);
    }
    for (let i = want; i < this.lightPool.length; i++) {
      const l = this.lightPool[i];
      l.visible = false;
      l.intensity = 0;
    }
    for (const f of this.torchFlames) f.light = null;
    if (want === 0) return;
    const order: number[] = [];
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      if (!s.torch && this.lampK <= 0.001) continue; // lamps are emissive-only in full daylight
      order.push(i);
    }
    const d2 = (i: number) => {
      const s = sites[i];
      return (s.x - fx) * (s.x - fx) + (s.z - fz) * (s.z - fz);
    };
    order.sort((a, b) => d2(a) - d2(b));
    const n = Math.min(want, order.length);
    for (let li = 0; li < n; li++) {
      const s = sites[order[li]];
      const l = this.lightPool[li];
      l.visible = true;
      l.color.setHex(s.color);
      l.distance = s.dist;
      l.position.set(s.x, s.y, s.z);
      l.intensity = s.power * (s.torch ? 1 : this.lampK);
      if (s.torch) s.torch.light = l;
    }
  }

  setDay(b: number): void {
    this.dayFactor = b;
    this.night = b < 0.35;
    if (this.fireflyMat) this.fireflyMat.opacity = Math.max(0, 1 - b * 1.5) * 0.65;
    if (this.beam) this.beam.visible = b < 0.45;
    // Indoor lamps (hall inn, furniture) stay warm at any hour; outdoor lamps only light after dark.
    const nightK = this.isIndoor() ? 0.72 : Math.max(0, Math.min(1, 1 - b * 1.7));
    this.lampK = nightK;
    for (const l of this.lamps) {
      const info = l.mat.userData.lamp as { base: number; gain: number } | undefined;
      if (info) (l.mat as THREE.MeshStandardMaterial).emissiveIntensity = info.base + nightK * info.gain;
    }
    this.assignLights(true);
  }

  /** Drives the Hall tower clock hands from the game clock. */
  setClock(dayTime: number): void {
    const c = this.clockHands;
    if (!c) return;
    const h = clockHour(dayTime);
    const hz = -((h % 12) / 12) * Math.PI * 2;
    const mz = -(h % 1) * Math.PI * 2;
    // Hand = pivot (x, y, z) rotated by the hour/minute angle, with the bar lifted by its local offset.
    this.inst.setMatrix(c.hour.b, c.hour.i, c.x - Math.sin(hz) * c.hz, c.y + Math.cos(hz) * c.hz, c.z, 0.075, 0.3, 0.04, 0, 0, hz);
    this.inst.setMatrix(c.minute.b, c.minute.i, c.x - Math.sin(mz) * c.mz, c.y + Math.cos(mz) * c.mz, c.z + 0.01, 0.05, 0.44, 0.04, 0, 0, mz);
  }
  faceNpc(id: string, px: number, pz: number): void {
    const r = this.npcRuntimes.find((n) => n.id === id);
    if (!r) return;
    r.state = 'idle';
    r.path = [];
    r.pathIdx = 0;
    r.yaw = Math.atan2(px - r.x, pz - r.z);
    r.pivot.rotation.y = r.yaw;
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
    const preset = this.map.nightSpots?.[n.id];
    if (preset && this.walkableTile(preset.x, preset.z) && canStand(this.map, preset.x + 0.5, preset.z + 0.5, 0.3)) {
      n.nightSpot = { x: preset.x + 0.5, z: preset.z + 0.5 };
      return n.nightSpot;
    }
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


  /** Writes a part of an instanced assembly: parentMatrix · T(pivot) · Rz(rotZ) · T(local) · (Rz(localRz) or R_flat) · S(scale). */
  private writeArm(parent: THREE.Matrix4, px: number, py: number, pz: number, rotZ: number, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, ref: PartRef, localRz = 0): void {
    this.mCompose.makeTranslation(px, py, pz).multiply(this.mParent.makeRotationZ(rotZ)).multiply(this.mChild.makeTranslation(lx, ly, lz));
    if (localRz) this.mCompose.multiply(this.mParent.makeRotationZ(localRz));
    this.mCompose.scale(this.sTmp.set(sx, sy, sz));
    if (parent !== IDENTITY) this.mCompose.premultiply(parent);
    this.inst.setRaw(ref.b, ref.i, this.mCompose);
  }

  update(dt: number, active = true, playerX?: number, playerZ?: number, look?: { shiny?: boolean; follower?: boolean; outfit?: number }): void {
    this.elapsed += dt;
    const t = this.elapsed;
    for (const u of this.swayUniforms) u.value = t;
    this.floatUniform.value = t;
    const px = playerX ?? 9999;
    const pz = playerZ ?? 9999;
    const playerFocus = playerX !== undefined && playerZ !== undefined;
    // ---- NPCs ----
    for (const n of this.npcRuntimes) {
      const pv = n.pivot;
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
      let yawVis = n.yaw;
      pv.position.x = n.x;
      pv.position.z = n.z;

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
        yawVis = n.yaw + Math.sin(t * 2.5 + n.phase) * 0.08;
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
            yawVis = n.yaw + Math.sin(t * 6) * 0.25;
          } else if (n.activity === 'think') {
            poseArmR = -1.25; armRZ = 0.55;
            yawVis = n.yaw + Math.sin(t * 1.5) * 0.12;
          } else if (n.activity === 'read') {
            poseArmL = -1.05; poseArmR = -1.05;
            yawVis = n.yaw + Math.sin(t * 2) * 0.08;
          } else if (n.activity === 'water') {
            poseArmR = -1.1 + Math.sin(t * 4) * 0.25; poseArmL = -0.7;
          } else if (n.activity === 'sweep') {
            poseArmL = -0.9; poseArmR = -0.9;
            armLZ = -0.3 + Math.sin(t * 5) * 0.35; armRZ = 0.3 - Math.sin(t * 5) * 0.35;
          } else if (n.activity === 'look') {
            yawVis = n.yaw + Math.sin(t * 1.6) * 0.45;
          } else if (n.activity === 'talk') {
            poseArmR = -0.8 + Math.sin(t * 5) * 0.35; armRZ = 0.35;
          }
        }
      }
      pv.rotation.y = yawVis;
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
      pv.position.y = walking ? Math.abs(Math.sin(n.walkT)) * 0.04 : Math.sin(t * 1.8 + n.phase) * 0.025;
    }
    // ---- static-building animations (instanced transforms) ----
    for (const h of this.hiddenMeshes.values()) {
      this.inst.setMatrix(h.b, h.i, h.x, 0.45 + Math.sin(t * 3 + h.phase) * 0.1, h.z, 0.28, 0.28, 0.28, 0.5, t * 1.4 + h.phase, 0.2, 0xffcf4a);
    }
    for (const f of this.flags) {
      this.inst.setMatrix(f.ref.b, f.ref.i, f.x, f.y, f.z, 0.55, 0.34, 0.04, 0, Math.sin(t * 3.1 + f.phase) * 0.35, Math.sin(t * 4.2 + f.phase) * 0.08, f.color);
    }
    for (const s of this.smokes) {
      const n = s.puffs.length;
      for (let i = 0; i < n; i++) {
        const k = (t * 0.32 + s.phase + i / n) % 1;
        const sc = 0.22 + k * 0.65;
        const p = s.puffs[i];
        this.inst.setMatrix(p.b, p.i, s.base.x + Math.sin(k * 5 + i) * 0.18, s.base.y + k * 1.8, s.base.z + Math.cos(k * 4 + i) * 0.15, sc, sc, sc);
      }
      const mat = s.mat as THREE.MeshBasicMaterial;
      mat.opacity = 0.32 * Math.max(0, 1 - (t * 0.32 + s.phase) % 1);
    }
    const flying = this.dayFactor > 0.25;
    for (const b of this.butterflies) {
      if (!flying) {
        this.inst.release(b.body.b, b.body.i);
        this.inst.release(b.wl.b, b.wl.i);
        this.inst.release(b.wr.b, b.wr.i);
        continue;
      }
      const a = t * b.speed + b.phase;
      this.mParent.makeRotationY(-a).setPosition(b.cx + Math.cos(a) * b.r, 0.95 + Math.sin(t * 2.2 + b.phase) * 0.35, b.cz + Math.sin(a * 1.3) * b.r);
      this.mChild.makeScale(0.05, 0.05, 0.2);
      this.inst.setRaw(b.body.b, b.body.i, this.mCompose.multiplyMatrices(this.mParent, this.mChild));
      const flap = Math.sin(t * 16 + b.phase) * 0.7;
      this.writeArm(this.mParent, -0.14, 0, 0, flap, 0, 0, 0, 1, 1, 1, b.wl);
      this.writeArm(this.mParent, 0.14, 0, 0, -flap, 0, 0, 0, 1, 1, 1, b.wr);
    }
    const birdsOut = this.dayFactor > 0.2;
    for (const b of this.birds) {
      if (!birdsOut) {
        this.inst.release(b.body.b, b.body.i);
        this.inst.release(b.wl.b, b.wl.i);
        this.inst.release(b.wr.b, b.wr.i);
        continue;
      }
      const a = t * b.speed + b.phase;
      this.mParent.makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * b.r, b.y + Math.sin(t * 0.7 + b.phase) * 0.6, Math.sin(a) * b.r);
      this.mChild.makeScale(0.12, 0.08, 0.38);
      this.inst.setRaw(b.body.b, b.body.i, this.mCompose.multiplyMatrices(this.mParent, this.mChild));
      const flap = Math.sin(t * 6 + b.phase) * 0.25;
      this.writeArm(this.mParent, -0.36, 0.05, 0, 0.28 + flap, 0, 0, 0, 0.7, 0.05, 0.22, b.wl);
      this.writeArm(this.mParent, 0.36, 0.05, 0, -0.28 - flap, 0, 0, 0, 0.7, 0.05, 0.22, b.wr);
    }
    if (this.beam) this.beam.rotation.y = t * 0.7;
    if (this.pendulum) {
      const p = this.pendulum;
      const az = Math.sin(t * 2.6) * 0.3;
      this.inst.setMatrix(p.rod.b, p.rod.i, p.x + Math.sin(az) * 0.2, p.y - Math.cos(az) * 0.2, p.z, 0.04, 0.4, 0.03, 0, 0, az);
      this.inst.setMatrix(p.bob.b, p.bob.i, p.x + Math.sin(az) * 0.42, p.y - Math.cos(az) * 0.42, p.z, 0.18, 0.18, 0.18, 0, 0, az);
    }
    if (this.vaneArrow) {
      const v = this.vaneArrow;
      const ry = Math.sin(t * 0.7) * 0.85 + Math.sin(t * 2.1) * 0.2;
      const cos = Math.cos(ry);
      const sin = Math.sin(ry);
      this.inst.setMatrix(v.shaft.b, v.shaft.i, v.x + 0.05 * cos, v.y, v.z - 0.05 * sin, 0.7, 0.06, 0.06, 0, ry, 0);
      this.inst.setMatrix(v.head.b, v.head.i, v.x + 0.46 * cos, v.y, v.z - 0.46 * sin, 0.2, 0.28, 0.2, 0, ry, -Math.PI / 2);
      this.inst.setMatrix(v.tail.b, v.tail.i, v.x - 0.3 * cos, v.y, v.z + 0.3 * sin, 0.2, 0.2, 0.04, 0, ry, 0);
    }
    for (const m of this.lavaMats) (m as THREE.MeshStandardMaterial).emissiveIntensity = 0.45 + Math.sin(t * 2.1) * 0.18;
    for (const f of this.torchFlames) {
      const fl = 0.75 + Math.sin(t * 11 + f.phase) * 0.18 + Math.sin(t * 23 + f.phase * 2) * 0.08;
      const sc = 0.42 * fl;
      this.inst.setMatrix(f.ref.b, f.ref.i, f.x, f.y, f.z, sc, sc, sc, 0, 0, 0, f.color);
      if (f.light) f.light.intensity = f.power * fl;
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
    // ---- wild Pukimon ----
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
        w.yaw = Math.atan2(dx, dz);
        w.pivot.position.y = 0.05 + Math.abs(Math.sin(t * 9 + w.phase)) * 0.12;
      }
      w.pivot.position.x = w.x;
      w.pivot.position.z = w.z;
      w.pivot.rotation.y = w.yaw;
      if (w.tail) w.tail.rotation.y = Math.sin(t * 4 + w.phase) * 0.3;
    }
    // ---- push every animated part into the shared instance buffers ----
    for (const ps of this.partSets) ps.flush(this.inst);
    this.inst.flush();
    if (playerFocus) {
      this.setFocus(playerX, playerZ);
      this.assignLights();
    }
  }

  /** Number of real-time PointLights currently enabled (0..LIGHT_POOL). */
  activeLights(): number {
    let n = 0;
    for (const l of this.lightPool) if (l.visible) n++;
    return n;
  }

  dispose(): void {
    this.inst.dispose();
    for (const pt of [this.fireflies]) {
      if (!pt) continue;
      pt.geometry.dispose();
      (pt.material as THREE.Material).dispose();
    }
    this.partSets.length = 0;
    this.npcRuntimes.length = 0;
    this.wilds.length = 0;
    this.torchFlames.length = 0;
    this.lightPool.length = 0;
    this.lightSites.length = 0;
    for (const s of this.smokes) s.mat.dispose();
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