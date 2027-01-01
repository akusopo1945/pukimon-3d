import * as THREE from 'three';
import { buildCreature, buildTrainer, mat } from './models';
import type { BattleWeather } from '../game/battle';

type Side = 'player' | 'enemy';
type AnimKind = 'lunge' | 'hurt' | 'faint' | 'sendout';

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
  private arena: THREE.Group | null = null;
  private anim: Anim | null = null;
  private t = 0;
  private shakeT = 0;
  private shakeAmt = 0;
  private critT = 0;
  private cine: { kind: 'evolution' | 'warden'; t: number; dur: number } | null = null;
  private bursts: { group: THREE.Group; parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[]; t: number; dur: number; gravity: number; spin: number }[] = [];
  private rings: { mesh: THREE.Mesh; t: number; dur: number; max: number }[] = [];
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
  private statusAuras: Partial<Record<Side, { group: THREE.Group; kind: string; t: number }>> = {};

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
    this.playerTrainer.position.set(5.6, 0, 4.2);
    this.playerTrainer.rotation.y = -0.55;
    this.playerTrainer.visible = false;
    this.scene.add(this.playerTrainer);
    this.enemyTrainer = buildTrainer(0xe0566f, { hat: true, hatColor: 0xffcf4a, cap: false });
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

  setTrainerBattle(on: boolean): void {
    this.enemyTrainer.visible = on;
    this.playerTrainer.visible = true;
  }

  setCombatants(playerSpecies: string, enemySpecies: string, playerShiny = false, enemyShiny = false): void {
    this.setStatusFx('player', null);
    this.setStatusFx('enemy', null);
    for (const g of [this.playerGroup, this.enemyGroup]) {
      if (g) this.scene.remove(g);
    }
    const p = buildCreature(playerSpecies, playerShiny);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    const e = buildCreature(enemySpecies, enemyShiny);
    e.scale.setScalar(1.55);
    e.position.copy(ENEMY_BASE);
    this.playerGroup = p;
    this.enemyGroup = e;
    this.scene.add(p, e);
  }

  setPlayerSpecies(species: string, shiny = false): void {
    this.setStatusFx('player', null);
    if (this.playerGroup) this.scene.remove(this.playerGroup);
    const p = buildCreature(species, shiny);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    this.playerGroup = p;
    this.scene.add(p);
  }

  setEnemySpecies(species: string, shiny = false): void {
    if (this.enemyGroup) this.scene.remove(this.enemyGroup);
    const e = buildCreature(species, shiny);
    e.scale.setScalar(1.55);
    e.position.copy(ENEMY_BASE);
    this.enemyGroup = e;
    this.scene.add(e);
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

  lunge(side: Side): Promise<void> {
    return this.run('lunge', side, 0.46);
  }

  hurt(side: Side): Promise<void> {
    return this.run('hurt', side, 0.36);
  }

  faint(side: Side): Promise<void> {
    return this.run('faint', side, 0.7);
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
    this.projectiles.push({ mesh: orb, from: start, to: target, t: 0, dur: 0.42, arc: 2.2, color: 0xffcf4a });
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

  private ring(pos: THREE.Vector3, color: number, max = 2.4): void {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    m.position.copy(pos);
    this.scene.add(m);
    this.rings.push({ mesh: m, t: 0, dur: 0.5, max });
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
      this.projectiles.push({ mesh, from: source, to: target, t: 0, dur: type === 'electric' ? 0.2 : 0.32, arc: type === 'rock' ? 2.4 : type === 'water' ? 1.4 : 0.6, color });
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

  update(dt: number): void {
    this.t += dt;
    for (const side of ['player', 'enemy'] as const) {
      const fx = this.statusAuras[side];
      if (!fx) continue;
      fx.t += dt;
      const base = this.base(side);
      fx.group.position.copy(base).setY(base.y + 0.55);
      fx.group.children.forEach((child, i) => {
        const a = fx.t * (fx.kind === 'para' ? 5 : 2.4) + (i / 8) * Math.PI * 2;
        const r = 0.95 + Math.sin(fx.t * 3 + i) * 0.12;
        child.position.set(Math.cos(a) * r, Math.sin(fx.t * 2.2 + i * 0.7) * 0.55 + 0.2, Math.sin(a) * r);
        child.rotation.x += dt * 3;
        child.rotation.y += dt * 2;
      });
    }
    const t = this.t;
    this.blinkTimer -= dt;
    const blink = this.blinkTimer > 0 ? 0.15 : 1;
    if (this.blinkTimer <= -0.14) this.blinkTimer = 2.2 + Math.random() * 3.2;

    if (this.cine) {
      const c = this.cine;
      c.t += dt;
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

    for (const tr of [this.playerTrainer, this.enemyTrainer]) {
      const arms = tr.userData.arms as THREE.Group[] | undefined;
      if (!arms) continue;
      if (arms[1].rotation.x > -0.05) arms[1].rotation.x *= Math.exp(-dt * 8);
      arms[0].rotation.x = Math.sin(t * 1.6 + (tr === this.enemyTrainer ? 1 : 0)) * 0.08;
      tr.position.y = Math.abs(Math.sin(t * 2)) * 0.02;
    }

    if (this.weatherFx && this.weatherPos) {
      const pos = this.weatherPos;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const v = this.weatherVel[i];
        const ix = i * 3;
        pos[ix] += v.x * dt;
        pos[ix + 1] += v.y * dt;
        pos[ix + 2] += v.z * dt;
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
      pr.t += dt;
      const k = Math.min(1, pr.t / pr.dur);
      pr.mesh.position.lerpVectors(pr.from, pr.to, k);
      pr.mesh.position.y += Math.sin(k * Math.PI) * pr.arc;
      pr.mesh.rotation.x += dt * 9;
      pr.mesh.rotation.y += dt * 7;
      if (k >= 1) {
        this.ring(pr.to.clone().setY(0.6), pr.color, 2.2);
        this.scene.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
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

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      for (const p of b.parts) {
        p.vel.y += b.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(Math.max(0.01, 1 - k));
        p.mesh.rotation.x += dt * b.spin;
        p.mesh.rotation.y += dt * b.spin * 0.8;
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

      const eyes = g.userData.eyes as THREE.Group[] | undefined;
      if (eyes) for (const e of eyes) e.scale.y = blink;
      const tail = g.userData.tail as THREE.Group | null | undefined;
      if (tail) tail.rotation.y = Math.sin(t * 3.4 + phase) * 0.32;
      const ears = g.userData.ears as THREE.Group[] | undefined;
      if (ears) {
        const twitch = Math.max(0, Math.sin(t * 0.9 + phase * 2) - 0.92) * 6;
        ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * twitch * 0.25; });
      }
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
        }
      }
    }

    if (this.anim) {
      this.anim.t += dt;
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
