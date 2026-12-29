import * as THREE from 'three';
import { buildCreature } from './models';
import { mat } from './models';

type Side = 'player' | 'enemy';
type AnimKind = 'lunge' | 'hurt' | 'faint' | 'sendout';

interface Anim {
  kind: AnimKind;
  side: Side;
  t: number;
  dur: number;
  resolve: () => void;
}

const PLAYER_BASE = new THREE.Vector3(2.7, 0.32, 2.3);
const ENEMY_BASE = new THREE.Vector3(-2.7, 0.32, -2.1);

export class BattleScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 120);
  private playerGroup: THREE.Group | null = null;
  private enemyGroup: THREE.Group | null = null;
  private anim: Anim | null = null;
  private t = 0;
  private shakeT = 0;
  private shakeAmt = 0;
  private cine: { kind: 'evolution' | 'warden'; t: number; dur: number } | null = null;
  private bursts: { group: THREE.Group; parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[]; t: number; dur: number; gravity: number; spin: number }[] = [];
  private burstGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private burstSphere = new THREE.SphereGeometry(0.12, 6, 4);
  private blinkTimer = 2.5;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(0x22384d);
    s.fog = new THREE.Fog(0x22384d, 16, 38);
    this.camera.position.set(0, 5.1, 8.8);
    this.camera.lookAt(0, 1.05, 0);

    const hemi = new THREE.HemisphereLight(0xcfe9ff, 0x2d4a33, 1.5);
    s.add(hemi);
    const dir = new THREE.DirectionalLight(0xfff1c9, 2.2);
    dir.position.set(5, 9, 6);
    s.add(dir);
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.85);
    rim.position.set(-7, 5, -8);
    s.add(rim);

    const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 32).rotateX(-Math.PI / 2), mat(0x3f8f5a, { rough: 1 }));
    ground.position.y = -0.05;
    s.add(ground);

    const padP = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 0.34, 10), mat(0x74c987));
    padP.position.copy(PLAYER_BASE).setY(0.15);
    s.add(padP);
    const padE = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 0.34, 10), mat(0x6f95b8));
    padE.position.copy(ENEMY_BASE).setY(0.15);
    s.add(padE);

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 13 + (i % 3) * 2;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.5), mat(0x7a5230));
      trunk.position.y = 0.8;
      const leaves = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.8), mat(i % 2 ? 0x2f8f4e : 0x3aa35c));
      leaves.position.y = 2.3;
      tree.add(trunk, leaves);
      tree.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      s.add(tree);
    }
  }

  setCombatants(playerSpecies: string, enemySpecies: string): void {
    for (const g of [this.playerGroup, this.enemyGroup]) {
      if (g) this.scene.remove(g);
    }
    const p = buildCreature(playerSpecies);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    const e = buildCreature(enemySpecies);
    e.scale.setScalar(1.55);
    e.position.copy(ENEMY_BASE);
    this.playerGroup = p;
    this.enemyGroup = e;
    this.scene.add(p, e);
  }

  setPlayerSpecies(species: string): void {
    if (this.playerGroup) this.scene.remove(this.playerGroup);
    const p = buildCreature(species);
    p.scale.setScalar(1.55);
    p.position.copy(PLAYER_BASE);
    p.rotation.y = Math.PI;
    this.playerGroup = p;
    this.scene.add(p);
  }

  setEnemySpecies(species: string): void {
    if (this.enemyGroup) this.scene.remove(this.enemyGroup);
    const e = buildCreature(species);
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
    return this.run('lunge', side, 0.42);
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
    return this.run('sendout', side, 0.45);
  }

  cinematic(kind: 'evolution' | 'warden', dur = 1): void {
    this.cine = { kind, t: 0, dur };
  }

  cameraShake(amount = 0.25): void {
    this.shakeT = 0.28;
    this.shakeAmt = amount;
  }

  burst(side: Side, color: number): void {
    const base = this.base(side);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, flatShading: true });
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < 10; i++) {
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
    const source = this.base(side === 'player' ? 'enemy' : 'player').clone().setY(this.base(side === 'player' ? 'enemy' : 'player').y + 0.9);
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, flatShading: true });
    const geo = type === 'fire' || type === 'water' ? this.burstSphere : this.burstGeo;
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    const n = type === 'rock' ? 9 : 12;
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
        mesh.position.copy(source).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5));
        vel.copy(target).sub(source).multiplyScalar(2.8).add(new THREE.Vector3(0, 1.4 + Math.random(), 0));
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
  }

  sparkle(side: Side): void {
    const base = this.base(side).clone().setY(this.base(side).y + 0.9);
    const g = new THREE.Group();
    const colors = [0xffffff, 0xffcf4a, 0x7fd3ff, 0xff7fd0];
    const mats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, flatShading: true }));
    const parts: { mesh: THREE.Mesh; vel: THREE.Vector3 }[] = [];
    for (let i = 0; i < 20; i++) {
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
    } else if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const s = this.shakeAmt * (this.shakeT / 0.28);
      this.camera.position.set((Math.random() - 0.5) * s, 5.1 + (Math.random() - 0.5) * s, 8.8);
      this.camera.lookAt(0, 1.05, 0);
    } else {
      this.camera.position.set(0, 5.1, 8.8);
      this.camera.lookAt(0, 1.05, 0);
    }
    this.blinkTimer -= dt;
    const blink = this.blinkTimer > 0 ? 0.15 : 1;
    if (this.blinkTimer <= -0.14) this.blinkTimer = 2.2 + Math.random() * 3.2;
    for (const g of [this.playerGroup, this.enemyGroup]) {
      if (!g) continue;
      const eyes = g.userData.eyes as THREE.Group[] | undefined;
      if (eyes) for (const e of eyes) e.scale.y = blink;
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      for (const p of b.parts) {
        p.vel.y += b.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.setScalar(Math.max(0.01, (b.dur > 0.8 ? 1 : 1) * (1 - k)));
        p.mesh.rotation.x += dt * b.spin;
        p.mesh.rotation.y += dt * b.spin * 0.8;
      }
      if (b.t >= b.dur) {
        this.scene.remove(b.group);
        const mat = (b.parts[0]?.mesh.material ?? null) as THREE.Material | null;
        if (mat) mat.dispose();
        this.bursts.splice(i, 1);
      }
    }
    for (const side of ['player', 'enemy'] as const) {
      const g = this.group(side);
      if (!g) continue;
      const base = this.base(side);
      const phase = side === 'player' ? 0 : 1.7;
      g.position.copy(base);
      g.position.y = base.y + Math.sin(this.t * 2.4 + phase) * 0.07;
      if (side === 'player') g.rotation.y = Math.PI + Math.sin(this.t * 1.3) * 0.06;
      else g.rotation.y = Math.sin(this.t * 1.5 + 1) * 0.06;

      const anim = this.anim;
      if (anim && anim.side === side) {
        const p = Math.min(1, anim.t / anim.dur);
        if (anim.kind === 'lunge') {
          const dir = side === 'player' ? new THREE.Vector3(-1, 0, -1).normalize() : new THREE.Vector3(1, 0, 1).normalize();
          g.position.addScaledVector(dir, Math.sin(p * Math.PI) * 1.5);
          g.position.y += Math.sin(p * Math.PI) * 0.35;
        } else if (anim.kind === 'hurt') {
          g.position.x += Math.sin(p * Math.PI * 6) * 0.25 * (1 - p);
        } else if (anim.kind === 'faint') {
          g.rotation.z = p * 1.45 * (side === 'player' ? -1 : 1);
          g.position.y = base.y - p * 0.55;
          g.scale.setScalar(1.55 * (1 - p * 0.25));
        } else if (anim.kind === 'sendout') {
          const s = p < 0.7 ? (p / 0.7) * 1.7 : 1.7 - ((p - 0.7) / 0.3) * 0.15;
          g.scale.setScalar(Math.max(0.01, s));
        }
      } else if (anim && anim.side !== side) {
        // keep default scale for non-animating side
        if (g.scale.x < 1) g.scale.setScalar(1.55);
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
