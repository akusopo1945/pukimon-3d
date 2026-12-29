import * as THREE from 'three';
import './style.css';
import { MAPS, getMap, type HiddenItemDef, type NpcDef, type SignDef, type WarpDef } from './data/maps';
import { REGIONS } from './data/regions';
import { MOVES, SPECIES, TYPE_COLORS } from './data/species';
import { World, canStand } from './engine/world';
import { buildTrainer } from './engine/models';
import { BattleScene } from './engine/battle-scene';
import { Weather } from './engine/weather';
import { Overlays } from './ui/overlays';
import { BattleUI } from './ui/battle-ui';
import { Cinematics } from './ui/cinematics';
import { GameAudio } from './audio';
import { calcDamage, chooseEnemyMove, makeWild, mapHasEncounters, tryCapture, xpReward } from './game/battle';
import {
  createPuki,
  evolveCheck,
  firstAliveIndex,
  gainXp,
  hasSave,
  healParty,
  loadGame,
  newGame,
  saveGame,
  type GameState,
  type PukiInst,
} from './game/state';

type Mode = 'title' | 'starter' | 'world' | 'dialog' | 'menu' | 'battle' | 'transition' | 'fishing';
type Target =
  | { type: 'npc'; npc: NpcDef }
  | { type: 'sign'; sign: SignDef }
  | { type: 'hidden'; item: HiddenItemDef };

function typeHex(type: string): number {
  return parseInt((TYPE_COLORS as Record<string, string>)[type]?.slice(1) ?? 'ffffff', 16);
}

class Game {
  private renderer: THREE.WebGLRenderer;
  private worldScene = new THREE.Scene();
  private battleScene = new BattleScene();
  private camera: THREE.PerspectiveCamera;
  private world: World | null = null;
  private player: THREE.Group;
  private legs: THREE.Group[];
  private arms: THREE.Group[];
  private overlays: Overlays;
  private battleUI: BattleUI;
  private cinematics: Cinematics;
  private audio: GameAudio;
  private weather: Weather;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private dayTime = 0.3;
  private clock = new THREE.Clock();
  private state: GameState | null = null;
  private mode: Mode = 'title';
  private keys = new Set<string>();
  private camYaw = 0;
  private camPitch = 0.58;
  private camDist = 9;
  private dragging = false;
  private lastPointer = { x: 0, y: 0 };
  private walkT = 0;
  private stepAccum = 0;
  private encounterCooldown = 0;
  private titleAngle = 0;

  constructor() {
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const uiRoot = document.getElementById('ui') as HTMLElement;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 200);
    this.camera.position.set(12, 9, 25);
    this.camera.lookAt(12, 1.6, 10);

    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x4a6b3f, 1.35);
    this.worldScene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xfff0cf, 2.1);
    this.sun = sun;
    sun.position.set(10, 18, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    this.worldScene.add(sun);

    this.player = buildTrainer(0x2f6fdc);
    this.player.visible = false;
    this.legs = this.player.userData.legs as THREE.Group[];
    this.arms = this.player.userData.arms as THREE.Group[];
    this.worldScene.add(this.player);

    this.overlays = new Overlays(uiRoot);
    this.battleUI = new BattleUI(uiRoot);
    this.cinematics = new Cinematics(uiRoot);
    this.audio = new GameAudio();
    this.weather = new Weather();
    this.worldScene.add(this.weather.group);

    this.bindEvents();
    this.audio.startMusic('title');
    this.loadWorld('town');
    this.showTitle();
    this.animate();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (e.code === 'Tab' && (this.mode === 'world' || this.mode === 'menu')) e.preventDefault();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.mode === 'world') {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.repeat) return;
      if (this.mode === 'world') {
        if (e.code === 'KeyE') this.tryInteract();
        else if (e.code === 'KeyF') void this.startFishing();
        else if (e.code === 'KeyJ') this.openJournal();
        else if (e.code === 'Tab') this.openMap();
        else if (e.code === 'KeyN') this.toggleSound();
        else if (e.code === 'KeyM' || e.code === 'Escape') this.openMenu();
      } else if (this.mode === 'menu' && (e.code === 'KeyM' || e.code === 'Escape')) {
        this.closeMenu();
      }
    });
    window.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'world') return;
      this.dragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.006;
      this.camPitch = Math.min(1.15, Math.max(0.22, this.camPitch + dy * 0.004));
    });
    const endDrag = () => { this.dragging = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'world') return;
      e.preventDefault();
      this.camDist = Math.min(14, Math.max(5, this.camDist + e.deltaY * 0.004));
    }, { passive: false });

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.battleScene.resize(window.innerWidth / window.innerHeight);
    });
    this.battleScene.resize(window.innerWidth / window.innerHeight);
  }

  private loadWorld(mapId: string): void {
    if (this.world) {
      this.worldScene.remove(this.world.group);
      this.world.dispose();
    }
    const w = new World(mapId, (x, z) => !!this.state?.flags[`item_${mapId}_${x}_${z}`]);
    w.buildSync();
    this.world = w;
    this.worldScene.add(w.group);
    this.applyEnvironment();
  }

  private worldMusicTheme(): 'title' | 'palmwind' | 'mosswood' | 'ember' | 'tidal' | 'center' | 'battle' {
    const mapId = this.state?.map ?? 'town';
    if (mapId === 'center' || mapId === 'home') return 'center';
    return (getMap(mapId).region as 'palmwind' | 'mosswood' | 'ember' | 'tidal') ?? 'palmwind';
  }

  private applyEnvironment(): void {
    const w = this.world;
    if (!w) return;
    const indoor = w.map.id === 'center' || w.map.id === 'home';
    if (indoor) {
      this.worldScene.background = new THREE.Color(0x1b2430);
      this.worldScene.fog = new THREE.Fog(0x1b2430, 14, 34);
      this.sun.intensity = 1.5;
      this.sun.color.setHex(0xfff0cf);
      this.hemi.intensity = 1.0;
      this.hemi.color.setHex(0xdff1ff);
      this.hemi.groundColor.setHex(0x4a6b3f);
      return;
    }
    const p = w.palette;
    const b = 0.5 + 0.5 * Math.cos((this.dayTime - 0.25) * Math.PI * 2);
    const sky = new THREE.Color(0x121a2b).lerp(new THREE.Color(p.sky), b);
    this.worldScene.background = sky;
    this.worldScene.fog = new THREE.Fog(sky.getHex(), p.fogNear * (0.75 + 0.25 * b), p.fogFar * (0.65 + 0.35 * b));
    this.sun.intensity = 0.25 + 2.0 * b;
    this.sun.color.setHex(0x8fa6d8).lerp(new THREE.Color(0xfff0cf), b);
    this.hemi.intensity = 0.5 + 0.95 * b;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
  }

  private showTitle(): void {
    this.mode = 'title';
    this.overlays.hideHud();
    this.player.visible = false;
    this.overlays.showTitle(
      hasSave(),
      () => this.onNewGame(),
      () => this.onContinue(),
    );
  }

  private onNewGame(): void {
    this.mode = 'starter';
    this.overlays.showStarter((id) => {
      this.state = newGame(id);
      this.dayTime = this.state.timeOfDay;
      this.camYaw = 0;
      this.camPitch = 0.58;
      this.camDist = 9;
      this.enterWorld('town', this.state.px, this.state.pz);
      saveGame(this.state);
      this.overlays.showToast('Palmwind Town');
    });
  }

  private onContinue(): void {
    const s = loadGame();
    if (!s || !MAPS[s.map]) {
      this.overlays.showToast('No save found.');
      return;
    }
    if (!canStand(getMap(s.map), s.px, s.pz)) {
      s.map = 'town';
      s.px = 13.5;
      s.pz = 16.5;
    }
    this.state = s;
    this.dayTime = s.timeOfDay ?? 0.3;
    this.camYaw = s.camYaw ?? 0;
    this.enterWorld(s.map, s.px, s.pz);
  }

  private enterWorld(mapId: string, px: number, pz: number): void {
    if (!this.state) return;
    this.state.map = mapId;
    this.state.px = px;
    this.state.pz = pz;
    this.state.flags['visited_' + getMap(mapId).region] = true;
    this.loadWorld(mapId);
    const region = getMap(mapId).region;
    this.weather.setTheme(mapId === 'center' || mapId === 'home' ? 'none' : region);
    this.audio.startMusic(this.worldMusicTheme());
    this.player.visible = true;
    this.player.position.set(px, 0, pz);
    this.mode = 'world';
    this.walkT = 0;
    this.stepAccum = 0;
    this.encounterCooldown = 1.5;
    this.dragging = false;
    this.overlays.createHud(() => this.openMenu());
    this.overlays.updateHud(this.state);
    this.overlays.setPrompt(null);
    this.snapCamera();
  }

  private cameraGoal(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const s = this.state!;
    const target = new THREE.Vector3(s.px, 1.25, s.pz);
    const cp = Math.cos(this.camPitch);
    const offset = new THREE.Vector3(
      Math.sin(this.camYaw) * cp * this.camDist,
      Math.sin(this.camPitch) * this.camDist + 0.5,
      Math.cos(this.camYaw) * cp * this.camDist,
    );
    return { pos: target.clone().add(offset), target };
  }

  private snapCamera(): void {
    const { pos, target } = this.cameraGoal();
    this.camera.position.copy(pos);
    this.camera.lookAt(target);
  }

  private openMenu(): void {
    if (this.mode !== 'world' || !this.state) return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.overlays.openMenu(this.state, {
      onUsePotion: (idx) => {
        const s = this.state;
        if (!s) return;
        const p = s.party[idx];
        if (!p || s.bag.potion <= 0 || p.hp <= 0 || p.hp >= p.maxHp) return;
        s.bag.potion -= 1;
        p.hp = Math.min(p.maxHp, p.hp + 30);
        this.overlays.showToast(`${SPECIES[p.species].name} recovered HP!`);
        this.overlays.updateHud(s);
      },
      onSave: () => {
        if (this.state && saveGame(this.state)) this.overlays.showToast('Game saved.');
      },
      onClose: () => this.closeMenu(),
      onJournal: () => {
        if (this.state) this.overlays.showJournal(this.state, () => this.closeMenu());
      },
      onBox: () => {
        if (this.state) {
          this.overlays.showBox(
            this.state,
            () => {
              if (this.state) this.overlays.updateHud(this.state);
            },
            () => this.closeMenu(),
          );
        }
      },
      onMap: () => {
        if (this.state) this.overlays.showWorldMap(this.state, () => this.closeMenu());
      },
    });
  }

  private openJournal(): void {
    if (this.mode !== 'world' || !this.state) return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.overlays.showJournal(this.state, () => this.closeMenu());
  }

  private openMap(): void {
    if (this.mode !== 'world' || !this.state) return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.overlays.showWorldMap(this.state, () => this.closeMenu());
  }

  private toggleSound(): void {
    const on = this.audio.toggleMute();
    this.overlays.showToast(`Sound ${on ? 'ON' : 'OFF'}`);
  }

  private closeMenu(): void {
    if (this.mode !== 'menu') return;
    this.overlays.closeMenu();
    this.mode = 'world';
    if (this.state) this.overlays.updateHud(this.state);
  }

  private findTarget(): Target | null {
    if (!this.state || !this.world) return null;
    const s = this.state;
    const map = this.world.map;
    let best: Target | null = null;
    let bestD = 1.75;
    for (const npc of map.npcs) {
      const d = Math.hypot(npc.x + 0.5 - s.px, npc.z + 0.5 - s.pz);
      if (d < bestD) { bestD = d; best = { type: 'npc', npc }; }
    }
    for (const sign of map.signs) {
      const d = Math.hypot(sign.x + 0.5 - s.px, sign.z + 0.5 - s.pz);
      if (d < bestD) { bestD = d; best = { type: 'sign', sign }; }
    }
    for (const h of map.hidden ?? []) {
      if (s.flags[`item_${map.id}_${h.x}_${h.z}`]) continue;
      const d = Math.hypot(h.x + 0.5 - s.px, h.z + 0.5 - s.pz);
      if (d < bestD) { bestD = d; best = { type: 'hidden', item: h }; }
    }
    return best;
  }

  private nearWater(): boolean {
    const s = this.state;
    const w = this.world;
    if (!s || !w) return false;
    const rows = w.map.rows;
    const cx = Math.floor(s.px);
    const cz = Math.floor(s.pz);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (rows[cz + dz]?.[cx + dx] === '~') return true;
      }
    }
    return false;
  }

  private async startFishing(): Promise<void> {
    const s = this.state;
    if (!s || !this.world || this.mode !== 'world') return;
    if (!this.nearWater()) {
      this.overlays.showToast('No water nearby.');
      return;
    }
    const region = getMap(s.map).region;
    if (region === 'ember') {
      this.audio.sfx.error();
      this.overlays.showToast('The lava is too hot to fish.');
      return;
    }
    this.mode = 'fishing';
    this.keys.clear();
    this.dragging = false;
    this.overlays.setPrompt(null);
    this.audio.sfx.cast();
    const ok = await this.overlays.fishing();
    if (!ok) {
      this.mode = 'world';
      this.audio.sfx.fishFail();
      this.overlays.showToast('It got away...');
      return;
    }
    this.audio.sfx.fishOk();
    const pool = region === 'tidal' ? ['coralisk', 'dewfin', 'tidepup'] : region === 'mosswood' ? ['dewfin', 'tidepup'] : ['dewfin', 'tidepup', 'wispurr'];
    const species = pool[Math.floor(Math.random() * pool.length)];
    const enemy = createPuki(species, 6 + Math.floor(Math.random() * 4));
    this.mode = 'world';
    this.overlays.showToast(`Something bit! ${SPECIES[species].name} appeared!`);
    await this.startBattle(undefined, enemy);
  }

  private tryInteract(): void {
    if (this.mode !== 'world' || !this.state) return;
    const t = this.findTarget();
    if (!t) return;
    void this.interact(t);
  }

  private async interact(t: Target): Promise<void> {
    const s = this.state;
    if (!s) return;
    if (t.type === 'hidden') {
      const h = t.item;
      const flag = `item_${s.map}_${h.x}_${h.z}`;
      if (s.flags[flag]) return;
      s.flags[flag] = true;
      this.audio.sfx.pop();
      let label: string;
      if (h.item === 'coins') {
        s.coins += h.amount;
        label = `${h.amount} coins`;
      } else if (h.item === 'orb') {
        s.bag.orb += h.amount;
        label = `${h.amount} Puki Orb${h.amount > 1 ? 's' : ''}`;
      } else if (h.item === 'greatorb') {
        s.bag.greatorb += h.amount;
        label = `${h.amount} Great Orb${h.amount > 1 ? 's' : ''}`;
      } else {
        s.bag.potion += h.amount;
        label = `${h.amount} Potion${h.amount > 1 ? 's' : ''}`;
      }
      this.world?.removeHidden(h.x, h.z);
      this.audio.sfx.confirm();
      this.overlays.showToast(`Found ${label}!`);
      this.overlays.updateHud(s);
      return;
    }
    this.mode = 'dialog';
    this.keys.clear();
    this.overlays.setPrompt(null);
    if (t.type === 'sign') {
      await this.overlays.showDialog('Sign', [t.sign.text]);
      this.mode = 'world';
      return;
    }
    const npc = t.npc;
    const defeatedFlag = 'defeated_' + npc.id;
    const alreadyGifted = !!(npc.kind === 'gift' && npc.giftFlag && s.flags[npc.giftFlag]);
    let lines = alreadyGifted ? ['You already picked up your Puki Orbs. Good luck out there!'] : npc.dialog;
    if (npc.team && s.flags[defeatedFlag]) lines = npc.dialogAfter ?? ['That was a great battle!'];
    await this.overlays.showDialog(npc.name, lines);
    if (npc.team && !s.flags[defeatedFlag]) {
      this.mode = 'world';
      await this.startBattle(npc);
      return;
    }
    if (npc.kind === 'shop') {
      this.mode = 'menu';
      this.overlays.showShop(
        s,
        (item) => {
          const prices = { orb: 100, greatorb: 300, potion: 150 } as const;
          const price = prices[item];
          if (s.coins < price) return;
          s.coins -= price;
          if (item === 'orb') s.bag.orb += 1;
          else if (item === 'greatorb') s.bag.greatorb += 1;
          else s.bag.potion += 1;
          const label = item === 'orb' ? 'Puki Orb' : item === 'greatorb' ? 'Great Orb' : 'Potion';
          this.audio.sfx.buy();
          this.overlays.showToast(`Bought 1 ${label}!`);
          this.overlays.updateHud(s);
        },
        () => this.closeMenu(),
      );
      return;
    }
    if (npc.kind === 'heal') {
      healParty(s);
      this.audio.sfx.heal();
      this.overlays.showToast('Your Pukimon are fully healed!');
      saveGame(s);
    } else if (npc.kind === 'gift' && npc.giftFlag && !s.flags[npc.giftFlag]) {
      s.flags[npc.giftFlag] = true;
      s.bag.orb += 5;
      this.audio.sfx.confirm();
      this.overlays.showToast('Received 5 Puki Orbs!');
    }
    this.overlays.updateHud(s);
    this.mode = 'world';
  }

  private updateWorld(dt: number): void {
    const s = this.state;
    if (!s || !this.world) return;
    const map = this.world.map;

    let fwd = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    let mx = 0;
    let mz = 0;
    if (fwd !== 0 || strafe !== 0) {
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      mx = fx * fwd + rx * strafe;
      mz = fz * fwd + rz * strafe;
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
    }

    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = running ? 6.2 : 4.2;
    let moved = 0;
    if (mx !== 0 || mz !== 0) {
      const dx = mx * speed * dt;
      const dz = mz * speed * dt;
      const nx = s.px + dx;
      if (canStand(map, nx, s.pz) && !this.blockedByNpc(map, nx, s.pz)) { s.px = nx; moved += Math.abs(dx); }
      const nz = s.pz + dz;
      if (canStand(map, s.px, nz) && !this.blockedByNpc(map, s.px, nz)) { s.pz = nz; moved += Math.abs(dz); }
      this.player.rotation.y = Math.atan2(mx, mz);
      this.walkT += dt * speed * 1.6;
      const sw = Math.sin(this.walkT);
      this.legs[0].rotation.x = sw * 0.7;
      this.legs[1].rotation.x = -sw * 0.7;
      this.arms[0].rotation.x = -sw * 0.55;
      this.arms[1].rotation.x = sw * 0.55;
    } else {
      const damp = Math.exp(-dt * 12);
      for (const limb of [...this.legs, ...this.arms]) limb.rotation.x *= damp;
    }

    this.player.position.set(s.px, moved > 0 ? Math.abs(Math.sin(this.walkT)) * 0.04 : 0, s.pz);

    this.dayTime = (this.dayTime + dt / 240) % 1;
    s.timeOfDay = this.dayTime;
    this.applyEnvironment();

    const tx = Math.floor(s.px);
    const tz = Math.floor(s.pz);
    s.camYaw = this.camYaw;
    const warp = map.warps.find((w) => w.x === tx && w.z === tz);
    if (warp) {
      this.doWarp(warp);
      return;
    }

    this.encounterCooldown = Math.max(0, this.encounterCooldown - dt);
    if (moved > 0 && this.encounterCooldown <= 0 && mapHasEncounters(map.id)) {
      const ch = map.rows[tz]?.[tx];
      if (ch === ',') {
        this.stepAccum += moved;
        if (this.stepAccum >= 0.55) {
          this.stepAccum = 0;
          if (Math.random() < 0.14) {
            void this.startBattle();
            return;
          }
        }
      }
    }

    const t = this.findTarget();
    if (t) {
      const text = t.type === 'npc' ? `[E] Talk to ${t.npc.name}` : t.type === 'sign' ? '[E] Read sign' : '[E] Inspect sparkle';
      this.overlays.setPrompt(text);
    } else if (this.nearWater()) {
      this.overlays.setPrompt('[F] Fish');
    } else {
      this.overlays.setPrompt(null);
    }

    this.updateCamera(dt);
  }

  private blockedByNpc(map: ReturnType<typeof getMap>, x: number, z: number): boolean {
    for (const npc of map.npcs) {
      if (Math.hypot(npc.x + 0.5 - x, npc.z + 0.5 - z) < 0.55) return true;
    }
    return false;
  }

  private doWarp(warp: WarpDef): void {
    const s = this.state;
    if (!s) return;
    this.keys.clear();
    this.overlays.setPrompt(null);
    const fromRegion = getMap(s.map).region;
    const dest = getMap(warp.to);
    if (dest.region !== fromRegion) {
      void this.transitionToRegion(warp);
      return;
    }
    this.enterWorld(warp.to, warp.toX + 0.5, warp.toZ + 0.5);
    if (warp.label) this.overlays.showToast(warp.label);
  }

  private async transitionToRegion(warp: WarpDef): Promise<void> {
    const s = this.state;
    if (!s) return;
    this.mode = 'transition';
    this.keys.clear();
    this.dragging = false;
    this.overlays.setPrompt(null);
    this.overlays.hideHud();

    const dest = getMap(warp.to);
    const region = REGIONS[dest.region] ?? REGIONS.palmwind;
    this.audio.sfx.transition();
    await this.cinematics.fadeToBlack();
    this.cinematics.showLoading(region.name, dest.name);

    if (this.world) {
      this.worldScene.remove(this.world.group);
      this.world.dispose();
      this.world = null;
    }
    const start = performance.now();
    const w = new World(warp.to, (x, z) => !!this.state?.flags[`item_${warp.to}_${x}_${z}`]);
    await w.buildAsync((p) => this.cinematics.setProgress(p * 0.9));
    const elapsed = performance.now() - start;
    if (elapsed < 1200) await new Promise<void>((r) => window.setTimeout(r, 1200 - elapsed));
    this.cinematics.setProgress(1);
    await new Promise<void>((r) => window.setTimeout(r, 140));

    this.world = w;
    this.worldScene.add(w.group);
    s.map = warp.to;
    s.px = warp.toX + 0.5;
    s.pz = warp.toZ + 0.5;
    s.flags['visited_' + dest.region] = true;
    this.player.position.set(s.px, 0, s.pz);
    this.player.visible = true;
    this.applyEnvironment();
    this.snapCamera();
    this.weather.setTheme(dest.region);
    this.audio.startMusic(dest.region as 'palmwind' | 'mosswood' | 'ember' | 'tidal');
    this.cinematics.hideLoading();
    await this.cinematics.titleCard(region.name, region.tagline, 1500);
    await this.cinematics.fadeFromBlack();

    this.mode = 'world';
    this.walkT = 0;
    this.stepAccum = 0;
    this.encounterCooldown = 1.5;
    this.overlays.createHud(() => this.openMenu());
    this.overlays.updateHud(s);
    this.overlays.showToast(dest.name);
    saveGame(s);
  }

  private updateCamera(dt: number): void {
    const { pos, target } = this.cameraGoal();
    const k = 1 - Math.exp(-dt * 10);
    this.camera.position.lerp(pos, k);
    this.camera.lookAt(target);
  }

  private async startBattle(npc?: NpcDef, forcedEnemy?: PukiInst): Promise<void> {
    const s = this.state;
    if (!s || !this.world) return;
    if (!npc && this.mode !== 'world') return;
    const mapId = this.world.map.id;
    if (!npc && !forcedEnemy && !mapHasEncounters(mapId)) return;
    const activeIdx = firstAliveIndex(s.party);
    if (activeIdx < 0) return;
    this.mode = 'battle';
    this.keys.clear();
    this.dragging = false;
    this.overlays.setPrompt(null);
    this.overlays.hideHud();
    this.audio.sfx.encounter();
    this.audio.startMusic('battle');

    let enemy: PukiInst;
    let team: PukiInst[] | null = null;
    if (npc?.team) {
      team = npc.team.map((m) => createPuki(m.species, m.level));
      enemy = team[0];
    } else if (forcedEnemy) {
      enemy = forcedEnemy;
      s.dex = s.dex ?? {};
      if (s.dex[enemy.species] !== 'caught') s.dex[enemy.species] = 'seen';
    } else {
      enemy = makeWild(mapId);
      s.dex = s.dex ?? {};
      if (s.dex[enemy.species] !== 'caught') s.dex[enemy.species] = 'seen';
    }
    const p = s.party[activeIdx];
    this.battleUI.show();
    this.battleUI.setInfo('enemy', enemy);
    this.battleUI.setInfo('player', p);
    this.battleScene.setCombatants(p.species, enemy.species);

    const res = await this.runBattle(enemy, activeIdx, { trainerName: npc?.name, team });
    this.battleUI.hide();

    if (res.blackout) {
      this.audio.sfx.sadTrombone();
      this.enterWorld('center', 5.5, 6.5);
      this.overlays.showToast('Your Pukimon were healed.');
    } else {
      if (npc) {
        s.flags['defeated_' + npc.id] = true;
        if (npc.reward) {
          const orbs = npc.reward.orb ?? 0;
          const potions = npc.reward.potion ?? 0;
          const coins = npc.reward.coins ?? 0;
          s.bag.orb += orbs;
          s.bag.potion += potions;
          s.coins += coins;
          const parts: string[] = [];
          if (orbs) parts.push(`${orbs} Puki Orb${orbs > 1 ? 's' : ''}`);
          if (potions) parts.push(`${potions} Potion${potions > 1 ? 's' : ''}`);
          if (coins) parts.push(`${coins} coins`);
          if (parts.length) this.overlays.showToast(`Received ${parts.join(', ')}!`);
        }
      }
      this.mode = 'world';
      this.encounterCooldown = 1.8;
      this.overlays.createHud(() => this.openMenu());
      this.overlays.updateHud(s);
      this.overlays.setPrompt(null);
      this.audio.startMusic(this.worldMusicTheme());
    }
    saveGame(s);
  }

  private async runBattle(
    enemy: PukiInst,
    startIdx: number,
    opts: { trainerName?: string; team?: PukiInst[] | null } = {},
  ): Promise<{ blackout: boolean }> {
    const s = this.state!;
    const bui = this.battleUI;
    const bs = this.battleScene;
    let curIdx = startIdx;
    let p = s.party[curIdx];
    let blackout = false;
    const trainerName = opts.trainerName;
    const isTrainer = !!trainerName;
    const team = opts.team ?? null;
    const enemyName = () => SPECIES[enemy.species].name;
    const pName = () => SPECIES[p.species].name;
    const markDex = (species: string, state: 'seen' | 'caught') => {
      s.dex = s.dex ?? {};
      if (state === 'caught' || !s.dex[species]) s.dex[species] = state;
    };
    markDex(enemy.species, 'seen');

    if (isTrainer) {
      await bui.message(`${trainerName} wants to battle!`);
      await bui.message(`${trainerName} sent out ${enemyName()}!`);
    } else {
      await bui.message(`A wild ${enemyName()} (Lv.${enemy.level}) appeared!`);
    }

    let done = false;
    while (!done) {
      p = s.party[curIdx];
      const action = await bui.chooseAction(!isTrainer);
      let moveId: string | null = null;
      let switched = false;

      if (action === 'run') {
        if (Math.random() < 0.85) {
          this.audio.sfx.slideWhistle();
          await bui.message('You got away safely!');
          done = true;
          break;
        }
        this.audio.sfx.bonk();
        await bui.message("Couldn't get away!");
      } else if (action === 'fight') {
        const mi = await bui.chooseMove(p);
        if (mi === null) continue;
        moveId = p.moves[mi];
      } else if (action === 'bag') {
        const choice = await bui.chooseBag(s.bag, !isTrainer);
        if (choice === null) continue;
        if (choice === 'orb' || choice === 'greatorb') {
          if (isTrainer) continue;
          if (choice === 'orb') {
            if (s.bag.orb <= 0) continue;
            s.bag.orb -= 1;
          } else {
            if (s.bag.greatorb <= 0) continue;
            s.bag.greatorb -= 1;
          }
          const itemName = choice === 'orb' ? 'Puki Orb' : 'Great Orb';
          this.audio.sfx.orbThrow();
          await bui.message(`You tossed a ${itemName} at ${enemyName()}...`);
          if (tryCapture(enemy, choice === 'greatorb' ? 1.6 : 1)) {
            this.audio.sfx.catchOk();
            this.audio.sfx.giggle();
            markDex(enemy.species, 'caught');
            if (s.party.length < 6) {
              await bui.message(`Gotcha! ${enemyName()} was caught!`);
              s.party.push(enemy);
              this.overlays.showToast(`${enemyName()} joined your party!`);
            } else {
              await bui.message(`Gotcha! ${enemyName()} was sent to the Box!`);
              s.box.push(enemy);
              this.overlays.showToast(`${enemyName()} sent to Box!`);
            }
            done = true;
            break;
          }
          this.audio.sfx.catchFail();
          await bui.message(`${enemyName()} broke free!`);
        } else if (choice === 'potion') {
          if (s.bag.potion <= 0) continue;
          if (p.hp >= p.maxHp) {
            await bui.message('It had no effect...');
            continue;
          }
          s.bag.potion -= 1;
          const heal = Math.min(30, p.maxHp - p.hp);
          p.hp += heal;
          bui.setInfo('player', p);
          this.audio.sfx.heal();
          await bui.message(`${pName()} recovered ${heal} HP!`);
        }
      } else if (action === 'puki') {
        const pi = await bui.chooseParty(s.party, curIdx);
        if (pi === null) continue;
        if (s.party[pi].hp <= 0 || pi === curIdx) continue;
        curIdx = pi;
        p = s.party[curIdx];
        bs.setPlayerSpecies(p.species);
        bui.setInfo('player', p);
        this.audio.sfx.boing();
        await bs.sendOut('player');
        await bui.message(`Go, ${pName()}!`);
        switched = true;
      }

      const enemyMoveId = chooseEnemyMove(enemy);
      const playerFirst = switched ? false : p.spd >= enemy.spd;
      const enemyLabel = () => (isTrainer ? enemyName() : `Wild ${enemyName()}`);

      const playerAct = async (): Promise<{ enemyFainted: boolean; ended: boolean }> => {
        if (!moveId) return { enemyFainted: false, ended: false };
        const move = MOVES[moveId];
        await bui.message(`${pName()} used ${move.name}!`);
        const res = calcDamage(p, enemy, moveId);
        if (res.missed) {
          await bui.message('...but it missed!');
          return { enemyFainted: false, ended: false };
        }
        await bs.lunge('player');
        enemy.hp = Math.max(0, enemy.hp - res.dmg);
        bui.damageNumber('enemy', res.dmg, res.eff);
        bui.flash();
        bs.burst('enemy', typeHex(move.type));
        bs.cameraShake(res.eff > 1 ? 0.4 : 0.22);
        this.audio.sfx.hit(res.eff);
        if (res.eff > 1) this.audio.sfx.bonk();
        await bs.hurt('enemy');
        bui.setInfo('enemy', enemy);
        if (res.eff > 1) await bui.message("It's super effective!");
        else if (res.eff < 1) await bui.message("It's not very effective...");
        if (enemy.hp > 0) return { enemyFainted: false, ended: false };

        const fallen = enemyName();
        await bs.faint('enemy');
        await bui.message(isTrainer ? `${fallen} fainted!` : `Wild ${fallen} fainted!`);
        const xp = xpReward(enemy);
        const ups = gainXp(p, xp);
        bui.setInfo('player', p);
        await bui.message(`${pName()} gained ${xp} XP!`);
        if (ups.length) this.audio.sfx.levelup();
        for (const lv of ups) await bui.message(`${pName()} grew to Lv.${lv}!`);
        const coins = enemy.level * 10;
        s.coins += coins;
        await bui.message(`Picked up ${coins} coins!`);
        const evoFrom = evolveCheck(p);
        if (evoFrom) {
          const oldName = SPECIES[evoFrom].name;
          markDex(p.species, 'caught');
          bs.setPlayerSpecies(p.species);
          bui.setInfo('player', p);
          this.audio.sfx.evolution();
          await bui.message(`${oldName} is evolving!`);
          await bs.sendOut('player');
          await bui.message(`It evolved into ${pName()}!`);
        }
        if (isTrainer && team && team.length > 1) {
          team.shift();
          enemy = team[0];
          markDex(enemy.species, 'seen');
          bs.setEnemySpecies(enemy.species);
          bui.setInfo('enemy', enemy);
          await bs.sendOut('enemy');
          await bui.message(`${trainerName} sent out ${enemyName()}!`);
          return { enemyFainted: true, ended: false };
        }
        if (isTrainer) {
          this.audio.sfx.giggle();
          await bui.message(`You defeated ${trainerName}!`);
        }
        return { enemyFainted: true, ended: true };
      };

      const enemyAct = async (): Promise<boolean> => {
        if (enemy.hp <= 0) return false;
        const move = MOVES[enemyMoveId];
        await bui.message(`${enemyLabel()} used ${move.name}!`);
        const res = calcDamage(enemy, p, enemyMoveId);
        if (res.missed) {
          await bui.message('...but it missed!');
          return false;
        }
        await bs.lunge('enemy');
        p.hp = Math.max(0, p.hp - res.dmg);
        bui.damageNumber('player', res.dmg, res.eff);
        bui.flash();
        bs.burst('player', typeHex(move.type));
        bs.cameraShake(res.eff > 1 ? 0.4 : 0.22);
        this.audio.sfx.hit(res.eff);
        if (res.eff > 1) this.audio.sfx.bonk();
        await bs.hurt('player');
        bui.setInfo('player', p);
        if (res.eff > 1) await bui.message("It's super effective!");
        else if (res.eff < 1) await bui.message("It's not very effective...");
        if (p.hp <= 0) {
          await bs.faint('player');
          await bui.message(`${pName()} fainted!`);
          return true;
        }
        return false;
      };

      const afterPlayerFaint = async (): Promise<boolean> => {
        const next = firstAliveIndex(s.party);
        if (next < 0) {
          await bui.message('You have no Pukimon left...');
          await bui.message('You rushed back to the Puki Center...');
          healParty(s);
          blackout = true;
          return true;
        }
        curIdx = next;
        p = s.party[curIdx];
        bs.setPlayerSpecies(p.species);
        bui.setInfo('player', p);
        await bs.sendOut('player');
        await bui.message(`Go, ${pName()}!`);
        return false;
      };

      if (playerFirst) {
        const r = await playerAct();
        if (r.ended) {
          done = true;
          break;
        }
        if (!r.enemyFainted) {
          if (await enemyAct()) {
            if (await afterPlayerFaint()) {
              done = true;
              break;
            }
          }
        }
      } else {
        if (await enemyAct()) {
          if (await afterPlayerFaint()) {
            done = true;
            break;
          }
        } else {
          const r = await playerAct();
          if (r.ended) {
            done = true;
            break;
          }
        }
      }
    }

    return { blackout };
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.mode === 'title' || this.mode === 'starter') {
      this.titleAngle += dt * 0.06;
      this.camera.position.set(12 + Math.sin(this.titleAngle) * 15, 9, 10 + Math.cos(this.titleAngle) * 15);
      this.camera.lookAt(12, 1.6, 10);
      this.world?.update(dt);
      this.renderer.render(this.worldScene, this.camera);
    } else if (this.mode === 'battle') {
      this.battleScene.update(dt);
      this.renderer.render(this.battleScene.scene, this.battleScene.camera);
    } else {
      if (this.mode === 'world') this.updateWorld(dt);
      this.world?.update(dt);
      this.renderer.render(this.worldScene, this.camera);
    }
  };
}

new Game();
