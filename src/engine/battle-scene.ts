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

  update(dt: number): void {
    this.t += dt;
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
