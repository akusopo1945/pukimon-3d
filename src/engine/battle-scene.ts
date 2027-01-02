import * as THREE from 'three';
import { buildTrainer, mat } from './models';
import { buildProceduralCreature, blinkFromTimer, setCreatureBlink } from './procedural';
import { applyCloseupStyle, type RenderStyle } from './pbr';
import type { BattleWeather } from '../game/battle';
import { MOVE_FX, TYPE_FX_COLOR, type MoveFxDef } from './move-fx';
import type { PukiType } from '../data/species';

type Side = 'player' | 'enemy';
type AnimKind = 'lunge' | 'hurt' | 'faint' | 'sendout' | 'knockback' | 'recoil';

interface Anim {
  kind: AnimKind;
  side: Side;
  t: number;
  dur: number;
  resolve: () => void;
}

interface Projectile {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  arc: number;
  color: number;
  delay: number;
  spin: number;
  onArrive?: () => void;
}

const PLAYER_BASE = new THREE.Vector3(2.7, 0.32, 2.3);
const ENEMY_BASE = new THREE.Vector3(-2.7, 0.32, -2.1);

const ARENA_PALETTE: Record<string, { ground: number; padP: number; padE: number; leafA: number; leafB: number; fog: number; sky: number }> = {
  palmwind: { ground: 0x3f8f5a, padP: 0x74c987, padE: 0x6f95b8, leafA: 0x2f8f4e, leafB: 0x3aa35c, fog: 0x22384d, sky: 0x22384d },
  mosswood: { ground: 0x2f6f4a, padP: 0x5fae7a, padE: 0x4f8f9a, leafA: 0x1f6f3f, leafB: 0x2a804a, fog: 0x14261e, sky: 0x163026 },
  ember: { ground: 0x5a4339, padP: 0x8f6a52, padE: 0x7a5a6a, leafA: 0x4a3a2a, leafB: 0x5a4530, fog: 0x2a1814, sky: 0x2e1a16 },
  tidal: { ground: 0xd9c48f, padP: 0x8fd3c0, padE: 0x7fb0d8, leafA: 0x2f9f6a, leafB: 0x3ab57a, fog: 0x274a5c, sky: 0x2a5266 },
  cave: { ground: 0x4a4540, padP: 0x6a645c, padE: 0x5a5a68, leafA: 0x3a3836, leafB: 0x2f2d2b, fog: 0x0d1014, sky: 0x0d1014 },
};

export class BattleScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 120);
  private playerGroup: THREE.Group | null = null;
  private enemyGroup: THREE.Group | null = null;
  private playerTrainer: THREE.Group;
  private enemyTrainer: THREE.Group;
  private style: RenderStyle = 'pbr';
  private lastP: { sp: string; shiny: boolean; seed?: number | string } | null = null;
  private lastE: { sp: string; shiny: boolean; seed?: number | string } | null = null;
  private arena: THREE.Group | null = null;
  private anim: Anim | null = null;
  private t = 0;
  private shakeT = 0;
  private shakeAmt = 0;
  private critT = 0;
  private cine: { kind: 'evolution' | 'warden'; t: number; dur: number } | null = null;
  private bursts: { group: THREE.Group; parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[]; t: number; dur: number; gravity: number; spin: number }[] = [];
  private rings: { mesh: THREE.Mesh; t: number; dur: number; max: number; delay: number }[] = [];
  private projectiles: Projectile[] = [];
  private burstGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private burstSphere = new THREE.SphereGeometry(0.12, 6, 4);
  private ringGeo = new THREE.RingGeometry(0.35, 0.5, 24).rotateX(-Math.PI / 2);
  private blinkTimer = 2.5;
  private weatherFx: THREE.Points | null = null;
  private weatherKind: BattleWeather = 'clear';
  private weatherPos: Float32Array | null = null;
  private weatherVel: THREE.Vector3[] = [];
  private region = 'palmwind';
  private cave = false;
  private reduceMotion = false;
  private fast = false;
  private timeScale = 1;
  private freezeT = 0;
  private fovPunchT = 0;
  private zoomFx: { side: Side; t: number; dur: number; amount: number } | null = null;
  private beams: { mesh: THREE.Mesh; t: number; dur: number; color: number }[] = [];
  private cracks: { group: THREE.Group; t: number; dur: number }[] = [];
  private slashes: { mesh: THREE.Mesh; t: number; dur: number; spin: number }[] = [];
  private statusAuras: Partial<Record<Side, { group: THREE.Group; kind: string; t: number }>> = {};
  private slashGeo = new THREE.TorusGeometry(0.55, 0.055, 4, 18, Math.PI * 1.35);

  constructor() {
    this.scene.background = new THREE.Color(0x22384d);
    this.scene.fog = new THREE.Fog(0x22384d, 16, 38);
    this.camera.position.set(0, 5.1, 8.8);
    this.camera.lookAt(0, 1.05, 0);

    this.scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x2d4a33, 1.5));
    const dir = new THREE.DirectionalLight(0xfff1c9, 2.2);
    dir.position.set(5, 9, 6);
    this.scene.add(dir);
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.85);
    rim.position.set(-7, 5, -8);
    this.scene.add(rim);

    this.playerTrainer = buildTrainer(0x2f6fdc, { hat: false, cap: true });
    applyCloseupStyle(this.playerTrainer, this.style);
    this.playerTrainer.position.set(5.6, 0, 4.2);
    this.playerTrainer.rotation.y = -0.55;
    this.playerTrainer.visible = false;
    this.scene.add(this.playerTrainer);
    this.enemyTrainer = buildTrainer(0xe0566f, { hat: true, hatColor: 0xffcf4a, cap: false });
    applyCloseupStyle(this.enemyTrainer, this.style);
    this.enemyTrainer.position.set(-5.6, 0, -4.1);
    this.enemyTrainer.rotation.y = Math.PI - 0.55;
    this.enemyTrainer.visible = false;
    this.scene.add(this.enemyTrainer);

    this.buildArena('palmwind', false);
  }

  private buildArena(region: string, cave: boolean): void {
    if (this.arena) {
      this.scene.remove(this.arena);
      this.arena.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    }
    this.region = region;
    this.cave = cave;
    const pal = ARENA_PALETTE[cave ? 'cave' : region] ?? ARENA_PALETTE.palmwind;
    const g = new THREE.Group();
    this.scene.background = new THREE.Color(pal.sky);
    this.scene.fog = new THREE.Fog(pal.fog, cave ? 10 : 16, cave ? 28 : 40);

    const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 32).rotateX(-Math.PI / 2), mat(pal.ground, { rough: 1 }));
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    g.add(ground);
    const padP = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 0.34, 10), mat(pal.padP));
    padP.position.copy(PLAYER_BASE).setY(0.15);
    g.add(padP);
    const padE = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 0.34, 10), mat(pal.padE));
    padE.position.copy(ENEMY_BASE).setY(0.15);
    g.add(padE);

    if (cave) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 12 + (i % 3) * 2;
        const rock = new THREE.Mesh(new THREE.ConeGeometry(1.6 + (i % 3) * 0.6, 4 + (i % 2) * 2.5, 6), mat(i % 2 ? 0x3a3836 : 0x2f2d2b));
        rock.position.set(Math.sin(a) * r, 1.2, Math.cos(a) * r);
        g.add(rock);
      }
      for (const [x, z] of [[-6.5, 2.5], [6.5, -2.5]] as const) {
        const torch = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.8, 6), mat(0x4a3526));
        post.position.y = 0.9;
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), mat(0xffb347, { emissive: 0xff6a2a }));
        flame.position.y = 1.95;
        const light = new THREE.PointLight(0xff9a4a, 2.4, 9, 2);
        light.position.y = 2;
        torch.add(post, flame, light);
        torch.position.set(x, 0, z);
        g.add(torch);
      }
    } else if (region === 'ember') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const r = 13 + (i % 3) * 2;
        const rock = new THREE.Mesh(new THREE.ConeGeometry(1.2 + (i % 3) * 0.7, 2.4 + (i % 2) * 2, 5), mat(i % 2 ? 0x4a3b36 : 0x3a2d29));
        rock.position.set(Math.sin(a) * r, 0.9, Math.cos(a) * r);
        g.add(rock);
      }
      const lava = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.45, 6, 28).rotateX(-Math.PI / 2), mat(0xff5a1f, { emissive: 0xff3a00 }));
      lava.position.y = 0.02;
      g.add(lava);
    } else {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = 13 + (i % 3) * 2;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5), mat(region === 'tidal' ? 0x8a6a3f : 0x7a5230));
        trunk.position.y = 0.8;
        const leaves = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.8), mat(i % 2 ? pal.leafA : pal.leafB));
        leaves.position.y = 2.3;
        tree.add(trunk, leaves);
        tree.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
        g.add(tree);
      }
      if (region === 'tidal') {
        const sea = new THREE.Mesh(new THREE.RingGeometry(16, 22, 32).rotateX(-Math.PI / 2), mat(0x2fa8d8, { rough: 0.15, transparent: true, opacity: 0.85 }));
        sea.position.y = 0.03;
        g.add(sea);
      }
    }
    this.arena = g;
    this.scene.add(g);
    this.buildWeatherFx();
  }

  private buildWeatherFx(): void {
    if (this.weatherFx) {
      this.scene.remove(this.weatherFx);
      this.weatherFx.geometry.dispose();
      (this.weatherFx.material as THREE.Material).dispose();
      this.weatherFx = null;
    }
    const count = this.cave ? 0 : this.weatherKind === 'rain' ? 180 : this.weatherKind === 'storm' ? 160 : this.weatherKind === 'sun' ? 90 : this.weatherKind === 'snow' ? 130 : 70;
    if (!count) { this.weatherPos = null; return; }
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();
    this.weatherVel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = Math.random() * 12;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
      if (this.weatherKind === 'rain' || this.weatherKind === 'storm') {
        c.setHex(i % 3 ? 0x9fdcff : 0xffffff);
        this.weatherVel.push(new THREE.Vector3(-0.4, -7 - Math.random() * 3, 0.2));
      } else if (this.weatherKind === 'sun') {
        c.setHex(i % 2 ? 0xffd166 : 0xff8a3a);
        this.weatherVel.push(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4));
      } else if (this.weatherKind === 'snow') {
        c.setHex(i % 4 === 0 ? 0xdff4ff : 0xffffff);
        this.weatherVel.push(new THREE.Vector3((Math.random() - 0.5) * 1.1, -1.1 - Math.random() * 1.2, (Math.random() - 0.5) * 0.8));
      } else {
        c.setHex(i % 3 === 0 ? 0xffd6e6 : i % 3 === 1 ? 0x9fd06a : 0xffffff);
        this.weatherVel.push(new THREE.Vector3((Math.random() - 0.5) * 0.5, -0.5 - Math.random() * 0.5, (Math.random() - 0.5) * 0.4));
      }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pm = new THREE.PointsMaterial({
      size: this.weatherKind === 'rain' || this.weatherKind === 'storm' ? 0.14 : this.weatherKind === 'snow' ? 0.19 : 0.24,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.weatherFx = new THREE.Points(geo, pm);
    this.weatherFx.frustumCulled = false;
    this.scene.add(this.weatherFx);
    this.weatherPos = pos;
  }

  setArena(region: string, cave: boolean): void {
    if (region !== this.region || cave !== this.cave) this.buildArena(region, cave);
  }

  setWeather(weather: BattleWeather): void {
    if (weather === this.weatherKind) return;
    this.weatherKind = weather;
    this.buildWeatherFx();
  }

  setReduceMotion(v: boolean): void {
    this.reduceMotion = v;
  }

  setFast(v: boolean): void {
    this.fast = v;
  }

  private wait(ms: number): Promise<void> {
    const t = this.fast ? Math.min(ms, 20) : this.reduceMotion ? Math.min(ms, 50) : ms;
    return new Promise((resolve) => window.setTimeout(resolve, t));
  }

  hitStop(ms: number): Promise<void> {
    if (this.fast) return this.wait(20);
    const t = this.reduceMotion ? Math.min(ms, 40) : ms;
    this.freezeT = Math.max(this.freezeT, t / 1000);
    return new Promise((resolve) => window.setTimeout(resolve, t));
  }

  slowMo(scale: number, dur: number): Promise<void> {
    if (this.fast || this.reduceMotion) return Promise.resolve();
    this.timeScale = scale;
    return new Promise((resolve) => window.setTimeout(() => {
      if (this.timeScale === scale) this.timeScale = 1;
      resolve();
    }, dur));
  }

  zoomTo(side: Side, amount = 1, dur = 420): Promise<void> {
    if (this.fast || this.reduceMotion) return Promise.resolve();
    this.zoomFx = { side, t: 0, dur: dur / 1000, amount };
    return new Promise((resolve) => window.setTimeout(resolve, dur));
  }

  fovPunch(): void {
    if (this.reduceMotion) return;
    this.fovPunchT = 0.18;
  }

  setTrainerBattle(on: boolean): void {
    this.enemyTrainer.visible = on;
    this.playerTrainer.visible = true;
  }

  setCombatants(playerSpecies: string, enemySpecies: string, playerShiny = false, enemyShiny = false, playerSeed?: number | string, enemySeed?: number | string): void {
    this.setStatusFx('player', null);
    this.setStatusFx('enemy', null);
    for (const g of [this.playerGroup, this.enemyGroup]) {
      if (g) this.scene.remove(g);
    }
    this.lastP = { sp: playerSpecies, shiny: playerShiny, seed: playerSeed };
    this.lastE = { sp: enemySpecies, shiny: enemyShiny, seed: enemySeed };
    const p = buildProceduralCreature(playerSpecies, playerShiny, playerSeed);
    applyCloseupStyle(p, this.style);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    const e = buildProceduralCreature(enemySpecies, enemyShiny, enemySeed);
    applyCloseupStyle(e, this.style);
    e.scale.setScalar(1.55);
    e.position.copy(ENEMY_BASE);
    this.playerGroup = p;
    this.enemyGroup = e;
    this.scene.add(p, e);
  }

  setPlayerSpecies(species: string, shiny = false, seed?: number | string): void {
    this.setStatusFx('player', null);
    if (this.playerGroup) this.scene.remove(this.playerGroup);
    this.lastP = { sp: species, shiny, seed };
    const p = buildProceduralCreature(species, shiny, seed);
    applyCloseupStyle(p, this.style);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    this.playerGroup = p;
    this.scene.add(p);
  }

  setEnemySpecies(species: string, shiny = false, seed?: number | string): void {
    if (this.enemyGroup) this.scene.remove(this.enemyGroup);
    this.lastE = { sp: species, shiny, seed };
    const e = buildProceduralCreature(species, shiny, seed);
    applyCloseupStyle(e, this.style);
    e.scale.setScalar(1.55);
    e.position.copy(ENEMY_BASE);
    this.enemyGroup = e;
    this.scene.add(e);
  }

  setStyle(style: RenderStyle): void {
    if (this.style === style) return;
    this.style = style;
    this.scene.remove(this.playerTrainer);
    this.scene.remove(this.enemyTrainer);
    this.playerTrainer = buildTrainer(0x2f6fdc, { hat: false, cap: true });
    applyCloseupStyle(this.playerTrainer, style);
    this.playerTrainer.position.set(5.6, 0, 4.2);
    this.playerTrainer.rotation.y = -0.55;
    this.playerTrainer.visible = false;
    this.scene.add(this.playerTrainer);
    this.enemyTrainer = buildTrainer(0xe0566f, { hat: true, hatColor: 0xffcf4a, cap: false });
    applyCloseupStyle(this.enemyTrainer, style);
    this.enemyTrainer.position.set(-5.6, 0, -4.1);
    this.enemyTrainer.rotation.y = Math.PI - 0.55;
    this.enemyTrainer.visible = false;
    this.scene.add(this.enemyTrainer);
    if (this.lastP) this.setPlayerSpecies(this.lastP.sp, this.lastP.shiny, this.lastP.seed);
    if (this.lastE) this.setEnemySpecies(this.lastE.sp, this.lastE.shiny, this.lastE.seed);
  }

  removeCombatant(side: Side): void {
    const g = side === 'player' ? this.playerGroup : this.enemyGroup;
    if (g) this.scene.remove(g);
    if (side === 'player') this.playerGroup = null;
    else this.enemyGroup = null;
  }

  private group(side: Side): THREE.Group | null {
    return side === 'player' ? this.playerGroup : this.enemyGroup;
  }

  private base(side: Side): THREE.Vector3 {
    return side === 'player' ? PLAYER_BASE : ENEMY_BASE;
  }

  private run(kind: AnimKind, side: Side, dur: number): Promise<void> {
    return new Promise((resolve) => {
      this.anim = { kind, side, t: 0, dur, resolve };
    });
  }

  lunge(side: Side, dur = 0.46): Promise<void> {
    return this.run('lunge', side, dur);
  }

  lungePremium(side: Side, power: number): Promise<void> {
    const dur = this.fast ? 0.2 : power >= 80 ? 0.62 : power >= 60 ? 0.52 : 0.44;
    return this.run('lunge', side, dur);
  }

  hurt(side: Side): Promise<void> {
    return this.run('hurt', side, 0.36);
  }

  faint(side: Side): Promise<void> {
    return this.run('faint', side, 0.7);
  }

  knockback(side: Side): Promise<void> {
    if (this.fast) return Promise.resolve();
    return this.run('knockback', side, 0.28);
  }

  recoilAnim(side: Side): Promise<void> {
    if (this.fast) return Promise.resolve();
    return this.run('recoil', side, 0.3);
  }

  sendOut(side: Side): Promise<void> {
    const g = this.group(side);
    if (g) g.scale.setScalar(0.01);
    this.ring(this.base(side).clone().setY(0.3), side === 'player' ? 0xffcf4a : 0x7fd3ff, 1.6);
    const trainer = side === 'player' ? this.playerTrainer : this.enemyTrainer;
    this.throwTrainerArm(trainer);
    return this.run('sendout', side, 0.5);
  }

  private throwTrainerArm(trainer: THREE.Group): void {
    const arm = (trainer.userData.arms as THREE.Group[] | undefined)?.[1];
    if (!arm) return;
    arm.rotation.x = -1.6;
    window.setTimeout(() => { arm.rotation.x = 0; }, 260);
  }

  throwOrb(side: Side): void {
    const trainer = side === 'player' ? this.playerTrainer : this.enemyTrainer;
    this.throwTrainerArm(trainer);
    const start = trainer.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    const target = this.base(side === 'player' ? 'enemy' : 'player').clone().setY(1.0);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffcf4a, emissive: 0xffa000, emissiveIntensity: 0.6, flatShading: true }));
    orb.position.copy(start);
    this.scene.add(orb);
    this.projectiles.push({ mesh: orb, from: start, to: target, t: 0, dur: 0.42, arc: 2.2, color: 0xffcf4a, delay: 0, spin: 7 });
  }

  cinematic(kind: 'evolution' | 'warden', dur = 1): void {
    this.cine = { kind, t: 0, dur };
  }

  critZoom(): void {
    if (!this.reduceMotion) this.critT = 0.55;
  }

  cameraShake(amount = 0.25): void {
    if (this.reduceMotion) return;
    this.shakeT = 0.28;
    this.shakeAmt = amount;
  }

  setStatusFx(side: Side, status: string | null): void {
    const prev = this.statusAuras[side];
    if (prev) {
      this.scene.remove(prev.group);
      delete this.statusAuras[side];
    }
    if (!status || this.reduceMotion) return;
    const colors: Record<string, number> = { burn: 0xff7a2a, poison: 0xb46bff, para: 0xffe14a, sleep: 0x7fb8ff };
    const color = colors[status] ?? 0xffffff;
    const group = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, flatShading: true, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, m);
      mesh.scale.setScalar(0.65);
      group.add(mesh);
    }
    this.scene.add(group);
    this.statusAuras[side] = { group, kind: status, t: 0 };
  }

  private ring(pos: THREE.Vector3, color: number, max = 2.4, delay = 0, dur = 0.5): void {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.position.copy(pos);
    m.visible = delay <= 0;
    this.scene.add(m);
    this.rings.push({ mesh: m, t: 0, dur, max, delay });
  }

  burst(side: Side, color: number): void {
    const base = this.base(side);
    this.ring(base.clone().setY(0.25), color, 2.2);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, flatShading: true });
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, m);
      mesh.position.copy(base).setY(base.y + 0.9);
      const a = Math.random() * Math.PI * 2;
      const up = 1.2 + Math.random() * 2.2;
      const sp = 1.5 + Math.random() * 2.2;
      const vel = new THREE.Vector3(Math.cos(a) * sp, up, Math.sin(a) * sp);
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 0.45, gravity: -6, spin: 8 });
  }

  moveFx(side: Side, type: string, color: number): void {
    if (type === 'normal') {
      this.burst(side, color);
      return;
    }
    const target = this.base(side).clone().setY(this.base(side).y + 0.9);
    const sourceSide: Side = side === 'player' ? 'enemy' : 'player';
    const source = this.base(sourceSide).clone().setY(this.base(sourceSide).y + 1.1);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.85, flatShading: true });
    const geo = type === 'fire' || type === 'water' ? this.burstSphere : this.burstGeo;
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    const n = type === 'rock' ? 10 : 14;
    let gravity = -6;
    let spin = 6;
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(geo, m);
      const vel = new THREE.Vector3();
      if (type === 'fire') {
        mesh.position.copy(target).add(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.8, (Math.random() - 0.5) * 1.2));
        vel.set((Math.random() - 0.5) * 1.2, 1.6 + Math.random() * 2.2, (Math.random() - 0.5) * 1.2);
        gravity = -1.2;
        spin = 5;
      } else if (type === 'water') {
        mesh.position.copy(target).add(new THREE.Vector3((Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.0, (Math.random() - 0.5) * 1.3));
        vel.set((Math.random() - 0.5) * 3, 1 + Math.random() * 2.4, (Math.random() - 0.5) * 3);
        gravity = -5;
        spin = 4;
      } else if (type === 'grass') {
        mesh.position.copy(target).add(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.4, (Math.random() - 0.5) * 1.2));
        vel.set((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3);
        gravity = -3;
        spin = 10;
      } else if (type === 'electric') {
        mesh.position.copy(source).lerp(target, Math.random());
        mesh.position.y += (Math.random() - 0.5) * 1.4;
        vel.set((Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2.5);
        gravity = 0;
        spin = 14;
      } else {
        mesh.position.copy(target).add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 4.5 + Math.random() * 2, (Math.random() - 0.5) * 1.4));
        vel.set(0, -4 - Math.random() * 2, 0);
        gravity = -10;
        spin = 7;
      }
      mesh.scale.setScalar(0.9 + Math.random() * 0.8);
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 0.55, gravity, spin });

    if (type === 'fire' || type === 'water' || type === 'electric' || type === 'rock') {
      const pgeo = type === 'rock' ? new THREE.DodecahedronGeometry(0.26, 0) : new THREE.SphereGeometry(type === 'fire' ? 0.26 : 0.22, 8, 6);
      const mesh = new THREE.Mesh(pgeo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.0, flatShading: true }));
      mesh.position.copy(source);
      this.scene.add(mesh);
      this.projectiles.push({ mesh, from: source, to: target, t: 0, dur: type === 'electric' ? 0.2 : 0.32, arc: type === 'rock' ? 2.4 : type === 'water' ? 1.4 : 0.6, color, delay: 0, spin: 7 });
    }
    if (type === 'electric') {
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, source.distanceTo(target)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
      bolt.position.copy(source).lerp(target, 0.5);
      bolt.lookAt(target);
      this.scene.add(bolt);
      const bg = new THREE.Group();
      bg.add(bolt);
      this.bursts.push({ group: bg, parts: [{ mesh: bolt, vel: new THREE.Vector3(0, 0, 0) }], t: 0, dur: 0.22, gravity: 0, spin: 0 });
    }
  }

  sparkle(side: Side): void {
    const base = this.base(side).clone().setY(this.base(side).y + 0.9);
    this.ring(base.clone().setY(0.25), 0xffcf4a, 3);
    const g = new THREE.Group();
    const colors = [0xffffff, 0xffcf4a, 0x7fd3ff, 0xff7fd0];
    const mats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, flatShading: true }));
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, mats[i % mats.length]);
      mesh.position.copy(base);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 2;
      const vel = new THREE.Vector3(Math.cos(a) * sp, 0.8 + Math.random() * 2.4, Math.sin(a) * sp);
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 1.1, gravity: -1.5, spin: 12 });
  }

  private spawnProjectile(
    from: THREE.Vector3,
    to: THREE.Vector3,
    color: number,
    opts: { geo?: MoveFxDef['geo']; scale?: number; dur?: number; arc?: number; delay?: number; spin?: number; onArrive?: () => void } = {},
  ): void {
    const geo = opts.geo === 'box'
      ? this.burstGeo
      : opts.geo === 'cone'
        ? new THREE.ConeGeometry(0.26, 0.52, 6)
        : opts.geo === 'dodeca'
          ? new THREE.DodecahedronGeometry(0.28, 0)
          : this.burstSphere;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.0, flatShading: true }));
    mesh.scale.setScalar(opts.scale ?? 1);
    mesh.position.copy(from);
    mesh.visible = !(opts.delay && opts.delay > 0);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      from: from.clone(),
      to: to.clone(),
      t: 0,
      dur: opts.dur ?? 0.32,
      arc: opts.arc ?? 0.6,
      color,
      delay: opts.delay ?? 0,
      spin: opts.spin ?? 7,
      onArrive: opts.onArrive,
    });
  }

  private beamFx(from: THREE.Vector3, to: THREE.Vector3, color: number, dur = 0.28): void {
    const dist = from.distanceTo(to);
    const geo = new THREE.CylinderGeometry(0.13, 0.13, dist, 6, 1, true);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    mesh.rotateX(Math.PI / 2);
    this.scene.add(mesh);
    this.beams.push({ mesh, t: 0, dur, color });
  }

  private slashFx(side: Side, color: number, count = 14): void {
    const base = this.base(side);
    const center = base.clone().setY(base.y + 0.95);
    const dir = side === 'player' ? 1 : -1;
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, flatShading: true, transparent: true, opacity: 0.95 });
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 1.4 - Math.PI * 0.2;
      const mesh = new THREE.Mesh(this.burstGeo, m);
      mesh.position.copy(center).add(new THREE.Vector3(dir * Math.cos(a) * 0.7, Math.sin(a) * 0.9, dir * Math.sin(a) * 0.7));
      mesh.scale.set(1.4, 0.35, 0.5);
      mesh.rotation.z = a * dir;
      const vel = new THREE.Vector3(dir * Math.cos(a) * 2.6, Math.sin(a) * 2.4, dir * Math.sin(a) * 2.6);
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 0.34, gravity: -2, spin: 14 });
    const slash = new THREE.Mesh(this.slashGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
    slash.position.copy(center);
    slash.rotation.set(0.35, side === 'player' ? 0.25 : -0.25, side === 'player' ? 0.85 : -0.85);
    slash.scale.setScalar(1.5);
    this.scene.add(slash);
    this.slashes.push({ mesh: slash, t: 0, dur: 0.3, spin: side === 'player' ? 9 : -9 });
  }

  private shockwaveFx(side: Side, color: number, count = 2, scale = 2): void {
    const base = this.base(side);
    for (let i = 0; i < count; i++) {
      this.ring(base.clone().setY(0.22), color, scale * (0.9 + i * 0.25), i * 0.09, 0.55 + i * 0.12);
    }
  }

  private groundCrackFx(side: Side, color: number): void {
    const base = this.base(side);
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 7; i++) {
      const len = 1.0 + Math.random() * 1.2;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len), m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = (i / 7) * Math.PI * 2 + Math.random() * 0.35;
      mesh.position.set(Math.cos(mesh.rotation.z) * len * 0.4, 0.05, -Math.sin(mesh.rotation.z) * len * 0.4);
      g.add(mesh);
    }
    g.position.copy(base).setY(0.02);
    this.scene.add(g);
    this.cracks.push({ group: g, t: 0, dur: 0.75 });
  }

  private trailFx(side: Side, color: number, count = 14): void {
    const dir = side === 'player' ? new THREE.Vector3(-1, 0, -1).normalize() : new THREE.Vector3(1, 0, 1).normalize();
    const base = this.base(side).clone().setY(this.base(side).y + 0.95);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.0, flatShading: true, transparent: true, opacity: 0.9 });
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, m);
      const along = dir.clone().multiplyScalar(-(0.3 + Math.random() * 2.2));
      mesh.position.copy(base).add(along).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6));
      mesh.scale.set(0.5, 0.5, 1.6 + Math.random());
      mesh.lookAt(base.clone().add(dir));
      const vel = dir.clone().multiplyScalar(1.5 + Math.random() * 2.5).add(new THREE.Vector3(0, (Math.random() - 0.5) * 1.2, 0));
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 0.38, gravity: -1.5, spin: 8 });
  }

  private auraFx(side: Side, color: number, count = 14): void {
    const base = this.base(side);
    const center = base.clone().setY(base.y + 0.5);
    this.ring(center.clone().setY(0.22), color, 2.2);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.95, flatShading: true, transparent: true, opacity: 0.9 });
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.burstGeo, m);
      const a = Math.random() * Math.PI * 2;
      const r = 0.7 + Math.random() * 0.6;
      mesh.position.copy(center).add(new THREE.Vector3(Math.cos(a) * r, Math.random() * 1.2, Math.sin(a) * r));
      const vel = new THREE.Vector3(-Math.cos(a) * 0.4, 1.6 + Math.random() * 2.0, -Math.sin(a) * 0.4);
      mesh.scale.setScalar(0.5 + Math.random() * 0.5);
      g.add(mesh);
      parts.push({ mesh, vel });
    }
    this.scene.add(g);
    this.bursts.push({ group: g, parts, t: 0, dur: 0.6, gravity: -1.2, spin: 9 });
  }

  async drainOrb(from: Side, to: Side, color: number, count = 3): Promise<void> {
    if (this.reduceMotion) {
      this.ring(this.base(to).clone().setY(0.5), color, 1.8);
      return;
    }
    const startBase = this.base(from).clone().setY(this.base(from).y + 0.9);
    const endBase = this.base(to).clone().setY(this.base(to).y + 0.9);
    const dur = this.fast ? 0.1 : 0.34;
    const stagger = this.fast ? 0.01 : 0.07;
    for (let i = 0; i < count; i++) {
      const fromPos = startBase.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 0.6, (Math.random() - 0.5) * 1.1));
      this.spawnProjectile(fromPos, endBase, color, { dur, arc: 0.8, delay: i * stagger, scale: 0.9, spin: 6 });
    }
    await this.wait((count * stagger + dur) * 1000);
  }

  recoilFx(side: Side, color: number): void {
    this.burst(side, color);
  }

  multiHitFx(side: Side, color: number, hitIndex: number): void {
    const base = this.base(side);
    this.ring(base.clone().setY(0.5), color, 1.4, 0, 0.28);
    this.burst(side, color);
    void hitIndex;
  }

  async playMoveFx(targetSide: Side, moveId: string, type: PukiType, self = false): Promise<void> {
    const def = MOVE_FX[moveId];
    const color = def?.color ?? TYPE_FX_COLOR[type] ?? 0xffffff;
    const sourceSide: Side = self ? targetSide : targetSide === 'player' ? 'enemy' : 'player';
    const target = this.base(targetSide).clone().setY(this.base(targetSide).y + 0.9);
    const source = this.base(sourceSide).clone().setY(this.base(sourceSide).y + 1.1);
    const kind = def?.kind ?? 'burst';
    const count = def?.count ?? 14;
    const scale = def?.scale ?? 1;
    if (kind === 'projectile') {
      this.spawnProjectile(source, target, color, {
        geo: def?.geo,
        scale,
        dur: def?.travel ?? 0.32,
        arc: def?.arc ?? 0.6,
        spin: def?.spin,
      });
      if (def?.sfx) this.trailFx(sourceSide, color, 8);
    } else if (kind === 'salvo') {
      const n = count;
      for (let i = 0; i < n; i++) {
        const from = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 4.5 + Math.random() * 2, (Math.random() - 0.5) * 2.4));
        this.spawnProjectile(from, target, color, { dur: def?.travel ?? 0.34, arc: 0, delay: i * 0.06, scale, spin: 10 });
      }
    } else if (kind === 'beam') {
      const n = Math.max(1, count);
      for (let i = 0; i < n; i++) {
        const off = n > 1 ? (i - (n - 1) / 2) * 0.25 : 0;
        const f = source.clone().add(new THREE.Vector3(0, off, 0));
        const t = target.clone().add(new THREE.Vector3(0, off, 0));
        this.beamFx(f, t, color, def?.travel ?? 0.28);
      }
      this.ring(target.clone().setY(0.5), color, 1.8);
    } else if (kind === 'slash') {
      this.slashFx(targetSide, color, count);
    } else if (kind === 'shockwave') {
      this.shockwaveFx(targetSide, color, count, scale);
    } else if (kind === 'trail') {
      this.trailFx(sourceSide, color, count);
      this.burst(targetSide, color);
    } else if (kind === 'ground') {
      this.groundCrackFx(targetSide, color);
      this.shockwaveFx(targetSide, color, 2, 1.6);
    } else if (kind === 'aura') {
      this.auraFx(self ? targetSide : targetSide, color, count);
    } else if (kind === 'drain') {
      this.slashFx(targetSide, color, Math.min(10, count));
    } else if (kind === 'multi') {
      this.burst(targetSide, color);
    } else if (kind === 'burst') {
      this.burst(targetSide, color);
      if (count > 14) this.burst(targetSide, color);
    } else {
      this.moveFx(targetSide, type, color);
    }
    await this.wait(def?.windup ?? 100);
  }

  update(dt: number): void {
    if (this.freezeT > 0) {
      this.freezeT = Math.max(0, this.freezeT - dt);
      return;
    }
    const adt = dt * this.timeScale;
    this.t += adt;
    for (const side of ['player', 'enemy'] as const) {
      const fx = this.statusAuras[side];
      if (!fx) continue;
      fx.t += adt;
      const base = this.base(side);
      fx.group.position.copy(base).setY(base.y + 0.55);
      fx.group.children.forEach((child, i) => {
        const a = fx.t * (fx.kind === 'para' ? 5 : 2.4) + (i / 8) * Math.PI * 2;
        const r = 0.95 + Math.sin(fx.t * 3 + i) * 0.12;
        child.position.set(Math.cos(a) * r, Math.sin(fx.t * 2.2 + i * 0.7) * 0.55 + 0.2, Math.sin(a) * r);
        child.rotation.x += adt * 3;
        child.rotation.y += adt * 2;
      });
    }
    const t = this.t;
    this.blinkTimer -= adt;
    const blink = blinkFromTimer(this.blinkTimer);
    if (this.blinkTimer <= -0.14) this.blinkTimer = 2.2 + Math.random() * 3.2;

    if (this.cine) {
      const c = this.cine;
      c.t += adt;
      const raw = Math.min(1, c.t / c.dur);
      const p = 1 - Math.pow(1 - raw, 2);
      if (c.kind === 'evolution') {
        const angle = p * Math.PI * 2 - Math.PI / 2;
        const radius = 4.4 - p * 1.4;
        this.camera.position.set(PLAYER_BASE.x + Math.cos(angle) * radius, 1.3 + p * 1.5, PLAYER_BASE.z + Math.sin(angle) * radius);
        this.camera.lookAt(PLAYER_BASE.x, PLAYER_BASE.y + 0.8, PLAYER_BASE.z);
      } else {
        this.camera.position.set(0, 1.2 + p * 3.9, 11.5 - p * 2.7);
        this.camera.lookAt(0, 0.5 + p * 0.55, 0);
      }
      if (raw >= 1) this.cine = null;
    } else if (this.zoomFx) {
      const z = this.zoomFx;
      z.t += dt;
      const raw = Math.min(1, z.t / z.dur);
      const k = Math.min(1, Math.sin(raw * Math.PI) * z.amount);
      const base = this.base(z.side);
      const focus = base.clone().setY(base.y + 0.95);
      const camTarget = focus.clone().multiplyScalar(0.5).setY(2.9).add(new THREE.Vector3(0, 0, 4.2));
      this.camera.position.set(0, 5.1, 8.8).lerp(camTarget, k);
      this.camera.lookAt(new THREE.Vector3(0, 1.05, 0).lerp(focus, k));
      if (raw >= 1) this.zoomFx = null;
    } else if (this.critT > 0) {
      this.critT = Math.max(0, this.critT - dt);
      const k = Math.sin((this.critT / 0.55) * Math.PI);
      this.camera.position.set(0, 4.4 - k * 0.8, 8.8 - k * 2.2);
      this.camera.lookAt(0, 1.05, 0);
    } else if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const s = this.shakeAmt * (this.shakeT / 0.28);
      this.camera.position.set((Math.random() - 0.5) * s, 5.1 + (Math.random() - 0.5) * s, 8.8);
      this.camera.lookAt(0, 1.05, 0);
    } else {
      const sway = this.reduceMotion ? 0 : Math.sin(t * 0.35) * 0.35;
      this.camera.position.set(sway, 5.1 + (this.reduceMotion ? 0 : Math.sin(t * 0.5) * 0.12), 8.8);
      this.camera.lookAt(0, 1.05, 0);
    }

    this.fovPunchT = Math.max(0, this.fovPunchT - dt);
    const punch = this.fovPunchT > 0 ? Math.sin((this.fovPunchT / 0.18) * Math.PI) * 2.5 : 0;
    const wantFov = 46 - punch;
    if (Math.abs(this.camera.fov - wantFov) > 0.01) {
      this.camera.fov = wantFov;
      this.camera.updateProjectionMatrix();
    }

    for (const tr of [this.playerTrainer, this.enemyTrainer]) {
      const arms = tr.userData.arms as THREE.Group[] | undefined;
      if (!arms) continue;
      if (arms[1].rotation.x > -0.05) arms[1].rotation.x *= Math.exp(-adt * 8);
      arms[0].rotation.x = Math.sin(t * 1.6 + (tr === this.enemyTrainer ? 1 : 0)) * 0.08;
      tr.position.y = Math.abs(Math.sin(t * 2)) * 0.02;
    }

    if (this.weatherFx && this.weatherPos) {
      const pos = this.weatherPos;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const v = this.weatherVel[i];
        const ix = i * 3;
        pos[ix] += v.x * adt;
        pos[ix + 1] += v.y * adt;
        pos[ix + 2] += v.z * adt;
        if (pos[ix + 1] < 0) pos[ix + 1] = 11 + Math.random() * 2;
        if (pos[ix + 1] > 13) pos[ix + 1] = 0.5;
        if (pos[ix] > 12) pos[ix] = -12;
        if (pos[ix] < -12) pos[ix] = 12;
        if (pos[ix + 2] > 12) pos[ix + 2] = -12;
        if (pos[ix + 2] < -12) pos[ix + 2] = 12;
      }
      (this.weatherFx.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.delay > 0) {
        pr.delay -= adt;
        if (pr.delay > 0) continue;
        pr.mesh.visible = true;
      }
      pr.t += adt;
      const k = Math.min(1, pr.t / pr.dur);
      pr.mesh.position.lerpVectors(pr.from, pr.to, k);
      pr.mesh.position.y += Math.sin(k * Math.PI) * pr.arc;
      pr.mesh.rotation.x += adt * 9;
      pr.mesh.rotation.y += adt * pr.spin;
      if (k >= 1) {
        this.ring(pr.to.clone().setY(0.6), pr.color, 2.2);
        if (pr.onArrive) pr.onArrive();
        this.scene.remove(pr.mesh);
        if (pr.mesh.geometry !== this.burstGeo && pr.mesh.geometry !== this.burstSphere) pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      if (r.delay > 0) {
        r.delay -= adt;
        if (r.delay > 0) continue;
        r.mesh.visible = true;
      }
      r.t += adt;
      const k = Math.min(1, r.t / r.dur);
      const s = 0.4 + k * r.max;
      r.mesh.scale.set(s, 1, s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
      if (k >= 1) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t += adt;
      const k = Math.min(1, b.t / b.dur);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      b.mesh.scale.x = 1 + k * 0.7;
      b.mesh.scale.z = 1 + k * 0.7;
      if (k >= 1) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.t += adt;
      const k = Math.min(1, sl.t / sl.dur);
      sl.mesh.scale.setScalar(1.5 + k * 1.2);
      sl.mesh.rotation.z += adt * sl.spin;
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92 * (1 - k);
      if (k >= 1) {
        this.scene.remove(sl.mesh);
        (sl.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const c = this.cracks[i];
      c.t += adt;
      const k = Math.min(1, c.t / c.dur);
      c.group.children.forEach((child) => {
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = 0.88 * (1 - k * k);
      });
      if (k >= 1) {
        this.scene.remove(c.group);
        c.group.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) mm.geometry.dispose(); });
        const firstMat = (c.group.children[0] as THREE.Mesh | undefined)?.material as THREE.Material | undefined;
        if (firstMat) firstMat.dispose();
        this.cracks.splice(i, 1);
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += adt;
      const k = Math.min(1, b.t / b.dur);
      for (const p of b.parts) {
        p.vel.y += b.gravity * adt;
        p.mesh.position.addScaledVector(p.vel, adt);
        p.mesh.scale.setScalar(Math.max(0.01, 1 - k));
        p.mesh.rotation.x += adt * b.spin;
        p.mesh.rotation.y += adt * b.spin * 0.8;
      }
      if (b.t >= b.dur) {
        this.scene.remove(b.group);
        const m = (b.parts[0]?.mesh.material ?? null) as THREE.Material | null;
        if (m) m.dispose();
        this.bursts.splice(i, 1);
      }
    }

    for (const side of ['player', 'enemy'] as const) {
      const g = this.group(side);
      if (!g) continue;
      const base = this.base(side);
      const phase = side === 'player' ? 0 : 1.7;
      g.position.copy(base);
      g.position.y = base.y + Math.sin(t * 2.4 + phase) * 0.07;
      if (side === 'player') g.rotation.y = Math.PI + Math.sin(t * 1.3) * 0.06;
      else g.rotation.y = Math.sin(t * 1.5 + 1) * 0.06;

      setCreatureBlink(g.userData.eyes as THREE.Group[] | undefined, blink);
      const tail = g.userData.tail as THREE.Group | null | undefined;
      if (tail) tail.rotation.y = Math.sin(t * 3.4 + phase) * 0.32;
      const ears = g.userData.ears as THREE.Group[] | undefined;
      if (ears) {
        const twitch = Math.max(0, Math.sin(t * 0.9 + phase * 2) - 0.92) * 6;
        ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * twitch * 0.25; });
      }
      const crest = g.userData.crest as THREE.Group | undefined;
      if (crest) {
        crest.rotation.z = Math.sin(t * 3.1 + phase) * 0.05;
        crest.rotation.x = Math.sin(t * 2.3 + phase) * 0.04;
      }
      const sparkles = g.userData.sparkles as THREE.Group | undefined;
      if (sparkles) sparkles.rotation.y = t * 0.9 + phase;
      const breathe = 1 + Math.sin(t * 2.4 + phase) * 0.025;
      if (!this.anim || this.anim.side !== side) g.scale.set(1.55, 1.55 * breathe, 1.55);

      const anim = this.anim;
      if (anim && anim.side === side) {
        const p = Math.min(1, anim.t / anim.dur);
        if (anim.kind === 'lunge') {
          const dir = side === 'player' ? new THREE.Vector3(-1, 0, -1).normalize() : new THREE.Vector3(1, 0, 1).normalize();
          const windup = p < 0.18 ? -(p / 0.18) * 0.35 : Math.sin(((p - 0.18) / 0.82) * Math.PI) * 1.7;
          g.position.addScaledVector(dir, windup);
          g.position.y += Math.abs(windup) * 0.28;
          g.rotation.x = Math.sin(p * Math.PI) * 0.22 * (side === 'player' ? 1 : -1);
        } else if (anim.kind === 'hurt') {
          g.position.x += Math.sin(p * Math.PI * 6) * 0.28 * (1 - p);
          g.rotation.z = Math.sin(p * Math.PI * 3) * 0.1;
        } else if (anim.kind === 'faint') {
          g.rotation.z = p * 1.45 * (side === 'player' ? -1 : 1);
          g.position.y = base.y - p * 0.55;
          g.scale.setScalar(1.55 * (1 - p * 0.25));
        } else if (anim.kind === 'sendout') {
          const s = p < 0.7 ? (p / 0.7) * 1.7 : 1.7 - ((p - 0.7) / 0.3) * 0.15;
          g.scale.setScalar(Math.max(0.01, s));
        } else if (anim.kind === 'knockback') {
          const dir = side === 'player' ? new THREE.Vector3(1, 0, 1).normalize() : new THREE.Vector3(-1, 0, -1).normalize();
          const push = Math.sin(p * Math.PI) * 1.1;
          g.position.addScaledVector(dir, push);
          g.rotation.z = Math.sin(p * Math.PI) * 0.18 * (side === 'player' ? -1 : 1);
        } else if (anim.kind === 'recoil') {
          const dir = side === 'player' ? new THREE.Vector3(1, 0, 1).normalize() : new THREE.Vector3(-1, 0, -1).normalize();
          const push = Math.sin(p * Math.PI) * 0.8;
          g.position.addScaledVector(dir, push);
          g.position.y += Math.sin(p * Math.PI) * 0.25;
          g.rotation.x = -Math.sin(p * Math.PI) * 0.25 * (side === 'player' ? 1 : -1);
        }
      }
    }

    if (this.anim) {
      this.anim.t += adt;
      if (this.anim.t >= this.anim.dur) {
        const a = this.anim;
        this.anim = null;
        const g = this.group(a.side);
        if (g) {
          if (a.kind === 'faint') {
            this.scene.remove(g);
            if (a.side === 'player') this.playerGroup = null;
            else this.enemyGroup = null;
          } else {
            g.position.copy(this.base(a.side));
            g.rotation.set(0, a.side === 'player' ? Math.PI : 0, 0);
            g.scale.setScalar(1.55);
          }
        }
        a.resolve();
      }
    }
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
