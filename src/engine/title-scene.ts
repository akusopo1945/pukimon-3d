import * as THREE from 'three';
import { buildTrainer, mat } from './models';
import { buildProceduralCreature, blinkAmount, setCreatureBlink } from './procedural';
import { applyCloseupStyle, type RenderStyle } from './pbr';

export class TitleScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 120);
  private hero: THREE.Group;
  private trainer: THREE.Group;
  private clouds: THREE.Group[] = [];
  private t = 0;
  private baseHeroY = 1.72;
  private baseArm = 0;
  private style: RenderStyle = 'pbr';

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color(0x14263d);
    s.fog = new THREE.Fog(0x14263d, 22, 62);

    s.add(new THREE.HemisphereLight(0xbfe4ff, 0x2a3f5c, 1.5));
    const sun = new THREE.DirectionalLight(0xfff0cf, 2.4);
    sun.position.set(7, 12, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    s.add(sun);
    const rim = new THREE.DirectionalLight(0x7fd3ff, 1.1);
    rim.position.set(-8, 5, -9);
    s.add(rim);

    // floating island
    const island = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.8, 0.9, 16), mat(0x4fae62));
    top.position.y = 0;
    top.receiveShadow = true;
    island.add(top);
    const rock = new THREE.Mesh(new THREE.ConeGeometry(5.2, 5.4, 12), mat(0x5a4636));
    rock.position.y = -3.1;
    rock.rotation.y = 0.35;
    island.add(rock);
    const rock2 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.2, 9), mat(0x46372c));
    rock2.position.set(1.6, -4.4, -1.2);
    island.add(rock2);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const r = 3.6 + (i % 2) * 0.7;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 7, 5), mat(i % 2 ? 0x2f8f4e : 0x3aa35c));
      bush.position.set(Math.cos(a) * r, 0.55, Math.sin(a) * r);
      bush.castShadow = true;
      island.add(bush);
    }
    // tree
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.2, 7), mat(0x7a5230));
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    tree.add(trunk);
    const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(1.35, 8, 6), mat(0x2f8f4e));
    leaf1.position.y = 2.7;
    leaf1.scale.set(1.15, 0.9, 1.15);
    leaf1.castShadow = true;
    const leaf2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), mat(0x3aa35c));
    leaf2.position.set(0.7, 2.2, 0.3);
    leaf2.castShadow = true;
    tree.add(leaf1, leaf2);
    tree.position.set(-3.1, 0.45, -1.4);
    island.add(tree);
    // rock pedestal
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.35, 10), mat(0x8b8f96));
    pedestal.position.set(0.6, 0.55, 0.4);
    pedestal.castShadow = true;
    island.add(pedestal);
    // pond
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1.3, 18).rotateX(-Math.PI / 2), mat(0x3f9fe0, { emissive: 0x1f6fb0, rough: 0.15, transparent: true, opacity: 0.88 }));
    pond.position.set(-1.6, 0.48, 2.2);
    island.add(pond);
    s.add(island);

    this.hero = buildProceduralCreature('emberkit', false, 'title-hero');
    applyCloseupStyle(this.hero, this.style);
    this.hero.scale.setScalar(1.45);
    this.hero.position.set(0.6, this.baseHeroY, 0.4);
    this.hero.rotation.y = 0.5;
    s.add(this.hero);

    this.trainer = this.makeTrainer('female');
    s.add(this.trainer);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, roughness: 1, flatShading: true, depthWrite: false });
    const cloudGeo = new THREE.SphereGeometry(0.5, 7, 5);
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.position.set((j - 1) * 1.6, (j % 2) * 0.35, 0);
        puff.scale.set(3.4 - j * 0.5, 1.2 + (j % 2) * 0.3, 2.2);
        c.add(puff);
      }
      c.position.set(-24 + i * 6, 4 + (i % 4) * 1.8, -14 - (i % 3) * 4);
      this.clouds.push(c);
      s.add(c);
    }

    // drifting sparkles
    const starGeo = new THREE.BufferGeometry();
    const pos: number[] = [];
    for (let i = 0; i < 90; i++) {
      pos.push((Math.random() - 0.5) * 44, 1 + Math.random() * 16, (Math.random() - 0.5) * 36);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe7a8, size: 0.18, transparent: true, opacity: 0.75, depthWrite: false }));
    s.add(stars);

    this.camera.position.set(0.5, 3.6, 10.5);
    this.camera.lookAt(0.4, 1.9, 0);
  }

  private makeTrainer(gender: 'male' | 'female'): THREE.Group {
    const g = buildTrainer(gender === 'female' ? 0xe04a4a : 0x2f6fdc, {
      style: 'mira', gender, hat: false, cap: true,
    });
    applyCloseupStyle(g, this.style);
    g.scale.setScalar(1.35);
    g.position.set(2.3, 0.45, 1.5);
    g.rotation.y = -0.55;
    const armR = (g.userData.arms as THREE.Group[])[1];
    this.baseArm = armR.rotation.z;
    return g;
  }

  setTrainerGender(gender: 'male' | 'female'): void {
    if (this.trainer.userData.gender === gender) return;
    this.scene.remove(this.trainer);
    this.trainer = this.makeTrainer(gender);
    this.scene.add(this.trainer);
  }

  setStyle(style: RenderStyle): void {
    if (this.style === style) return;
    this.style = style;
    this.scene.remove(this.hero);
    this.hero = buildProceduralCreature('emberkit', false, 'title-hero');
    applyCloseupStyle(this.hero, style);
    this.hero.scale.setScalar(1.45);
    this.hero.position.set(0.6, this.baseHeroY, 0.4);
    this.hero.rotation.y = 0.5;
    this.scene.add(this.hero);
    const gender = this.trainer.userData.gender === 'male' ? 'male' : 'female';
    this.scene.remove(this.trainer);
    this.trainer = this.makeTrainer(gender);
    this.scene.add(this.trainer);
  }

  update(dt: number, reduceMotion: boolean): void {
    this.t += dt * (reduceMotion ? 0.15 : 1);
    const ang = Math.sin(this.t * 0.16) * 0.55;
    this.camera.position.set(Math.sin(ang) * 10.8, 3.5 + Math.sin(this.t * 0.35) * 0.25, Math.cos(ang) * 10.8);
    this.camera.lookAt(0.5, 1.85, 0);
    this.hero.position.y = this.baseHeroY + Math.sin(this.t * 2.1) * 0.08;
    this.hero.rotation.z = Math.sin(this.t * 1.3) * 0.04;
    const tail = this.hero.userData.tail as THREE.Group | null;
    if (tail) tail.rotation.y = Math.sin(this.t * 3.2) * 0.35;
    const ears = this.hero.userData.ears as THREE.Group[] | undefined;
    if (ears) ears.forEach((e, i) => { e.rotation.z = Math.sin(this.t * 2.4 + i) * 0.08; });
    setCreatureBlink(this.hero.userData.eyes as THREE.Group[] | undefined, blinkAmount(this.t, 3.4));
    const crest = this.hero.userData.crest as THREE.Group | undefined;
    if (crest) {
      crest.rotation.z = Math.sin(this.t * 2.9) * 0.05;
      crest.rotation.x = Math.sin(this.t * 2.0) * 0.035;
    }
    const sparkles = this.hero.userData.sparkles as THREE.Group | undefined;
    if (sparkles) sparkles.rotation.y = this.t * 0.9;
    const armR = (this.trainer.userData.arms as THREE.Group[])[1];
    const armL = (this.trainer.userData.arms as THREE.Group[])[0];
    armR.rotation.z = this.baseArm - 0.25 - Math.sin(this.t * 3.2) * 0.35;
    armR.rotation.x = -0.4;
    armL.rotation.x = Math.sin(this.t * 1.8) * 0.12;
    this.trainer.position.y = 0.45 + Math.abs(Math.sin(this.t * 2.1)) * 0.03;
    for (const c of this.clouds) {
      c.position.x += dt * 0.55;
      if (c.position.x > 28) c.position.x = -28;
    }
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
