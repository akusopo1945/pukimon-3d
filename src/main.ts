import * as THREE from 'three';
import './style.css';
import { FAST_TRAVEL_SPOTS, MAPS, getMap, type HiddenItemDef, type NpcDef, type PropDef, type SignDef, type WarpDef } from './data/maps';
import { REGIONS } from './data/regions';
import { ABILITY_NAMES, MOVES, SPECIES, TYPE_COLORS, TYPE_NAMES, effectiveness, maxPp, movesAtLevel, type StatKey, type StatusKind } from './data/species';
import { World, canStand } from './engine/world';
import { buildTrainer, buildBike, mat } from './engine/models';
import { buildProceduralCreature, blinkAmount, setCreatureBlink } from './engine/procedural';
import { applyCloseupStyle } from './engine/pbr';
import { BattleScene } from './engine/battle-scene';
import { moveFxFor } from './engine/move-fx';
import { Weather } from './engine/weather';
import { Sky } from './engine/sky';
import { TitleScene } from './engine/title-scene';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Overlays } from './ui/overlays';
import { BattleUI } from './ui/battle-ui';
import { Cinematics } from './ui/cinematics';
import { enterFullscreen } from './ui/fullscreen';
import { GamepadTracker, activateFocused, adjustFocused, clearGamepadFocus, clickBack, ensureGamepadFocus, moveFocus, padAdvance, type PadSnapshot } from './ui/gamepad';
import { GameAudio } from './audio';
import { applyDamage, applyStatus, battleWeatherForMap, calcDamage, changeStage, chooseEnemyMove, effectiveSpeed, makeWild, mapHasEncounters, statusTick, tryCapture, xpReward, type BattleWeather } from './game/battle';
import { isHatUnlocked, syncAchievements } from './game/achievements';
import { QUESTS, claimQuests, rewardText } from './game/quests';
import { DAILY_MINIGAME_COINS, PICKUP_BONUS, RELEARN_COST, REMATCH_COIN_CAP, TRAINER_XP_MULT, WILD_COIN_PER_LEVEL, shopPrice, type ShopItemId } from './game/economy';
import { isTowerBoss, loadTowerBoard, recordTowerStreak, towerReward, towerTeam } from './game/tower';
import { canFastTravel, RETURN_CHARM_USES } from './game/travel';
import { clockHour, dayTimeForHour, formatClock } from './game/time';
import {
  BERRY_TEA_FRIENDSHIP, BERRY_TEA_HEAL, ENERGY_TART_PP, INN_COST, INN_REST_HOUR, ROOM_STYLES, SLEEP_WAKE_HOUR,
  recipeById, type RecipeId, type WeatherOption,
} from './game/town';
import { applyA11y, applyTouchSettings, exportSettings, importSettings, keyLabel, loadA11y, loadBloom, loadFast, loadHintHidden, loadKeys, loadPadSettings, loadPetHidden, loadQuality, loadStyle, loadTouchSettings, saveA11y, saveBloom, saveFast, saveHintHidden, saveKeys, savePadSettings, savePetHidden, saveQuality, saveStyle, saveTouchSettings, type A11ySettings, type GraphicsQuality, type KeyMap, type PadSettings, type RenderStyle, type TouchSettings } from './ui/settings';
import {
  DAYCARE_STEPS,
  SAVE_SLOTS,
  advanceDaycare,
  clearSave,
  createPuki,
  ensurePuki,
  evolveCheck,
  evolveNow,
  exportPuki,
  exportSave,
  firstAliveIndex,
  gainXp,
  hatchDaycare,
  healParty,
  importPuki,
  importSave,
  pukiFileName,
  learnMove,
  loadGame,
  newGame,
  pukiName,
  relearnOptions,
  resetStages,
  restoreBackup,
  saveGame,
  teachLearnedMoves,
  slotInfo,
  type GameState,
  type PukiInst,
} from './game/state';
import { setLang, t as i18nT, type Lang } from './i18n';

type Mode = 'title' | 'starter' | 'world' | 'dialog' | 'menu' | 'battle' | 'transition' | 'fishing';
type Target =
  | { type: 'npc'; npc: NpcDef }
  | { type: 'sign'; sign: SignDef }
  | { type: 'hidden'; item: HiddenItemDef }
  | { type: 'garden'; plot: { x: number; z: number } }
  | { type: 'prop'; prop: PropDef }
  | { type: 'bike' };

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

function typeHex(type: string): number {
  return parseInt((TYPE_COLORS as Record<string, string>)[type]?.slice(1) ?? 'ffffff', 16);
}

const HOME_BIKE_PARK = { map: 'town', x: 19.5, z: 5.5, yaw: -1.25 };

const OUTFITS_FEMALE = [0xe04a4a, 0x2f6fdc, 0x2fa86b, 0xf0a03a, 0x8f5bb8];
const OUTFITS_MALE = [0x2f6fdc, 0xe04a4a, 0x2fa86b, 0xf0a03a, 0x8f5bb8];
const outfitsFor = (gender: 'male' | 'female' | undefined) => (gender === 'male' ? OUTFITS_MALE : OUTFITS_FEMALE);

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
    uTint: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform vec3 uTint;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb *= uTint;
      float d = distance(vUv, vec2(0.5));
      float v = smoothstep(0.78, 0.28, d);
      c.rgb *= mix(1.0 - uVignette, 1.0, v);
      c.rgb = pow(max(c.rgb, vec3(0.0)), vec3(1.045));
      gl_FragColor = c;
    }`,
};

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
  private warpLock = 0;
  private lastClockMin = -1;
  private lastClockHour = -1;
  private activeSlot = 1;
  private hat: THREE.Group;
  private hatBlade: THREE.Group;
  private emoteCooldown = 9;
  private emoteWorld: { x: number; z: number } | null = null;
  private sky: Sky;
  private titleScene = new TitleScene();
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private bloomPass: UnrealBloomPass;
  private gradePass: ShaderPass;
  private quality: GraphicsQuality = loadQuality();
  private bloom = loadBloom();
  private style: RenderStyle = loadStyle();
  private renderScale = 1;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsLowTime = 0;
  private fpsHighTime = 0;
  /** Frame counter used by the 30 Hz world shadow refresh (medium) and the 30 Hz world render behind menus. */
  private frameNo = 0;
  private npcTagTimer = 1;
  /** Prompt / interaction target refresh timer (10 Hz; the player has to move > 0.1 tile to refresh sooner). */
  private promptTimer = 0;
  private promptX = NaN;
  private promptZ = NaN;
  /** Recently visited maps (most recent last): going back is instant, the LRU tail is disposed. */
  private worldCache: { key: string; world: World }[] = [];
  /** True when the previous world frame was drawn in a non-walking mode (30 Hz throttling state). */
  private worldHiddenRendered = false;
  private dayApplied = -1;
  /** World-space probe vector reused by the emote + name-tag projections. */
  private static readonly PROJ_V = new THREE.Vector3();
  private fast = loadFast();
  private petHidden = loadPetHidden();
  private hintHidden = loadHintHidden();
  private follower: THREE.Group | null = null;
  private followerSpecies = '';
  private followerAnim: { mode: 'in' | 'out'; t: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private friendshipSteps = 0;
  private fovTarget = 52;
  private touchMove = { x: 0, y: 0 };
  private footFx: { mesh: THREE.Mesh; life: number; vel: THREE.Vector3 }[] = [];
  private footAccum = 0;
  private a11y: A11ySettings = loadA11y();
  private keyMap: KeyMap = loadKeys();
  private padSettings: PadSettings = loadPadSettings();
  private touchSettings: TouchSettings = loadTouchSettings();
  private touchRun = false;
  private contextLost = false;
  private sightCooldown = 0;
  private pad = new GamepadTracker();
  private padSnap: PadSnapshot | null = null;
  private padActive = false;
  private deferredInstall: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null = null;
  private bike: THREE.Group;
  private bikeWheels: THREE.Group[] = [];
  private bikeCrank: THREE.Group | null = null;
  private rideBike = false;
  private pedalT = 0;
  private mountHop = 0;

  constructor(canvas: HTMLCanvasElement, renderer: THREE.WebGLRenderer) {
    const uiRoot = document.getElementById('ui') as HTMLElement;

    this.renderer = renderer;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 200);
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.worldScene, this.camera);
    // Bloom runs at half resolution: it is a soft glow, so this is visually identical and ~4x cheaper.
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2))), 0.32, 0.55, 0.86);
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());
    this.applyQuality(this.quality);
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
    this.applySunShadow();
    const rim = new THREE.DirectionalLight(0x9fd8ff, 0.55);
    rim.position.set(-9, 7, -11);
    this.worldScene.add(rim);

    this.sky = new Sky();
    this.worldScene.add(this.sky.group);

    this.player = buildTrainer(OUTFITS_FEMALE[0], { style: 'mira', gender: 'female' });
    this.privatizePlayerShirt();
    this.player.visible = false;
    this.legs = this.player.userData.legs as THREE.Group[];
    this.arms = this.player.userData.arms as THREE.Group[];
    this.hat = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), mat(0x2f6fdc));
    brim.position.y = 1.88;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.38), mat(0xff4d8d));
    crown.position.y = 2.02;
    this.hatBlade = new THREE.Group();
    const blade = new THREE.BoxGeometry(0.78, 0.05, 0.14);
    const b1 = new THREE.Mesh(blade, mat(0xffcf4a));
    const b2 = new THREE.Mesh(blade, mat(0x5fe08a));
    b2.rotation.y = Math.PI / 2;
    this.hatBlade.add(b1, b2);
    this.hatBlade.position.y = 2.2;
    this.hat.add(brim, crown, this.hatBlade);
    this.hat.visible = false;
    this.player.add(this.hat);
    this.worldScene.add(this.player);

    this.bike = buildBike();
    this.bike.visible = false;
    this.bikeWheels = (this.bike.userData.wheels as THREE.Group[] | undefined) ?? [];
    this.bikeCrank = (this.bike.userData.crank as THREE.Group | null | undefined) ?? null;
    this.worldScene.add(this.bike);

    this.overlays = new Overlays(uiRoot);
    this.pad.setSettings(this.padSettings);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.overlays?.showToast(i18nT('Graphics context lost — restoring...'));
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.applyQuality(this.quality);
      this.overlays?.showToast(i18nT('Graphics restored.'));
    });
    this.overlays.setFast(this.fast);
    this.overlays.setHintHidden(this.hintHidden);
    this.battleUI = new BattleUI(uiRoot);
    this.battleUI.setFast(this.fast);
    this.cinematics = new Cinematics(uiRoot);
    this.audio = new GameAudio();
    this.overlays.setAudio(this.audio);
    this.weather = new Weather();
    this.worldScene.add(this.weather.group);
    this.weather.setDensity(this.weatherDensity());

    const dustGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ color: 0xd9c49a, transparent: true, opacity: 0 }));
      mesh.visible = false;
      this.worldScene.add(mesh);
      this.footFx.push({ mesh, life: 0, vel: new THREE.Vector3() });
    }

    this.titleScene.setStyle(this.style);
    this.battleScene.setStyle(this.style);
    applyA11y(this.a11y);
    applyTouchSettings(this.touchSettings);
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstall = e as unknown as typeof this.deferredInstall;
    });
    this.bindEvents();
    this.audio.startMusic('title');
    this.loadWorld('town');
    this.overlays.showPressStart(() => {
      this.audio.unlock();
      this.showTitle();
    });
    this.animate();
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      // Cache-buster forces Cloudflare edge to serve the current worker (v55) immediately.
      void navigator.serviceWorker.register('./sw.js?v=55').catch(() => {});
    }
  }

  private applyQuality(q: GraphicsQuality, explicit = false): void {
    this.quality = q;
    saveQuality(q, explicit);
    this.renderScale = 1;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fpsLowTime = 0;
    this.fpsHighTime = 0;
    if (this.contextLost) return;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    // Medium re-renders the shadow map every other frame (see animate); High/Low render it each frame.
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
    // Bloom/grading is an opt-in cinematic effect; High stays crisp and direct like Low.
    this.bloomPass.enabled = this.bloom;
    this.applySunShadow();
    this.world?.setLightBudget(this.lightBudget());
    this.weather?.setDensity(this.weatherDensity());
    this.applyPixelRatio();
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.resizeBloom();
    this.refreshShadowMaterials();
  }

  /** Switches close-up character rendering between realistic PBR and stylized cel shading. */
  private setStyle(style: RenderStyle): void {
    this.style = style;
    saveStyle(style);
    this.titleScene.setStyle(style);
    this.battleScene.setStyle(style);
    this.updateFollower(true);
  }

  /** Real-time point light budget per quality tier (0 = emissive lamp glow only). */
  private lightBudget(): number {
    return this.quality === 'low' ? 2 : this.quality === 'medium' ? 3 : 5;
  }

  /** Sun shadow map size / frustum per quality tier (High keeps the full 1024 map + soft shadows). */
  private applySunShadow(): void {
    // applyQuality() runs once in the constructor before the sun is created; the actual sun
    // setup calls this again right after assigning this.sun.
    if (!this.sun) return;
    const size = this.quality === 'high' ? 1024 : this.quality === 'medium' ? 512 : 256;
    const extent = this.quality === 'high' ? 16 : 12;
    const shadow = this.sun.shadow;
    const cur = shadow.mapSize.x;
    if (cur !== size) {
      // three.js re-allocates the shadow render target lazily when the canvas size changes.
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    if (shadow.camera.right !== extent) {
      const cam = shadow.camera;
      cam.left = -extent;
      cam.right = extent;
      cam.top = extent;
      cam.bottom = -extent;
      cam.updateProjectionMatrix();
    }
    shadow.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Half-resolution bloom target (resized together with the composer). */
  private resizeBloom(): void {
    this.bloomPass.setSize(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2)));
  }

  /** Shadow type/enable flags are baked into shader programs, so force a recompile after a quality switch. */
  private refreshShadowMaterials(): void {
    const bump = (root: THREE.Object3D | null | undefined) => {
      if (!root) return;
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!m) return;
        if (Array.isArray(m)) { for (const mm of m) mm.needsUpdate = true; }
        else m.needsUpdate = true;
      });
    };
    bump(this.worldScene);
    bump(this.titleScene.scene);
    bump(this.battleScene.scene);
  }

  private weatherDensity(): number {
    return this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1;
  }

  private applyPixelRatio(): void {
    const dpr = window.devicePixelRatio || 1;
    const base = this.quality === 'low' ? 1 : this.quality === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(Math.max(0.5, base * this.renderScale));
  }

  private updateAdaptiveResolution(dt: number): void {
    if (this.contextLost || dt <= 0) return;
    const lowQ = this.quality === 'low';
    // Title / starter / battle frames are cheap and often capped: they must not drag the world scale down.
    const measuring = this.mode === 'world' || this.mode === 'dialog' || this.mode === 'menu' || this.mode === 'fishing';
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum < 1.2) return;
    const fps = this.fpsFrames / this.fpsAccum;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    if (document.hidden || !measuring) return;
    // Low/Medium may drop to 60 % of the base resolution, High stops at 75 % (keeps the crisp desktop look).
    const floor = lowQ ? 0.6 : this.quality === 'medium' ? 0.65 : 0.75;
    const step = lowQ ? 0.15 : this.quality === 'medium' ? 0.1 : 0.125;
    if (fps < 45) {
      this.fpsLowTime += 1.2;
      this.fpsHighTime = 0;
      if (this.fpsLowTime >= 2.4 && this.renderScale > floor + 0.001) {
        this.renderScale = Math.max(floor, this.renderScale - step);
        this.fpsLowTime = 0;
        this.applyPixelRatio();
      }
    } else if (fps > 56) {
      this.fpsHighTime += 1.2;
      this.fpsLowTime = 0;
      if (this.fpsHighTime >= 6 && this.renderScale < 1) {
        this.renderScale = Math.min(1, this.renderScale + step);
        this.fpsHighTime = 0;
        this.applyPixelRatio();
      }
    } else {
      this.fpsLowTime = 0;
      this.fpsHighTime = 0;
    }
  }

  private renderFrame(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.contextLost) return;
    if (!this.bloom) {
      this.renderer.render(scene, camera);
      return;
    }
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.composer.render();
  }

  private isNight(): boolean {
    const b = 0.5 + 0.5 * Math.cos((this.dayTime - 0.25) * Math.PI * 2);
    return b < 0.35;
  }

  private updateFollower(force = false): void {
    const s = this.state;
    if (!s || !this.world) return;
    const lead = s.party[0];
    if (!lead) {
      if (this.follower) this.follower.visible = false;
      return;
    }
    const want = lead.species + (lead.shiny ? '*' : '');
    if (force || want !== this.followerSpecies || !this.follower) {
      this.followerAnim = null;
      if (this.follower) this.worldScene.remove(this.follower);
      const f = buildProceduralCreature(lead.species, !!lead.shiny, lead.uid);
      applyCloseupStyle(f, this.style);
      f.scale.setScalar(0.8);
      f.position.set(s.px, 0, s.pz);
      this.worldScene.add(f);
      this.follower = f;
      this.followerSpecies = want;
    }
    const inWorld = this.mode === 'world' || this.mode === 'dialog';
    if (this.followerAnim && !inWorld) {
      this.followerAnim = null;
      this.follower.scale.setScalar(0.8);
    }
    this.follower.visible = inWorld && (!!this.followerAnim || !this.petHidden);
  }

  private bagPos(): THREE.Vector3 {
    const s = this.state!;
    return new THREE.Vector3(s.px - Math.sin(this.player.rotation.y) * 0.34, 0.95, s.pz - Math.cos(this.player.rotation.y) * 0.34);
  }

  private setPetHidden(hidden: boolean): void {
    if (this.petHidden === hidden) return;
    this.petHidden = hidden;
    savePetHidden(hidden);
    this.audio.sfx.click();
    const f = this.follower;
    const inWorld = this.mode === 'world' || this.mode === 'dialog';
    if (f && inWorld && this.state) {
      if (hidden) {
        this.followerAnim = { mode: 'in', t: 0, from: f.position.clone(), to: this.bagPos() };
      } else {
        const s = this.state;
        const to = new THREE.Vector3(s.px - Math.sin(this.player.rotation.y) * 1.25, 0, s.pz - Math.cos(this.player.rotation.y) * 1.25);
        f.position.copy(this.bagPos());
        f.scale.setScalar(0.05);
        f.visible = true;
        this.followerAnim = { mode: 'out', t: 0, from: this.bagPos(), to };
      }
      this.audio.sfx.boing();
    }
    this.updateFollower();
    this.overlays.showToast(hidden ? 'Pukimon tucked into your bag.' : 'Pukimon hopped back out!');
  }

  private toggleHint(): void {
    this.hintHidden = !this.hintHidden;
    saveHintHidden(this.hintHidden);
    this.overlays.setHintHidden(this.hintHidden);
    this.audio.sfx.click();
    this.overlays.showToast(this.hintHidden ? i18nT('Hints hidden (press {key} to show).', { key: keyLabel(this.keyMap.hint) }) : 'Hints shown.');
  }

  private updateFollowerFrame(dt: number): void {
    const s = this.state;
    const f = this.follower;
    if (!s || !f) return;
    const anim = this.followerAnim;
    if (anim) {
      const dur = anim.mode === 'in' ? 0.42 : 0.45;
      anim.t = Math.min(1, anim.t + dt / dur);
      const k = anim.t;
      const e = anim.mode === 'in' ? k * k : 1 - Math.pow(1 - k, 3);
      f.visible = true;
      f.position.lerpVectors(anim.from, anim.to, e);
      f.position.y += Math.sin(k * Math.PI) * (anim.mode === 'in' ? 0.35 : 0.45);
      if (anim.mode === 'in') {
        f.scale.setScalar(0.8 * (1 - e) + 0.02);
        f.rotation.y += dt * 16;
      } else {
        f.scale.setScalar(0.8 * Math.min(1.2, 0.06 + 1.2 * e));
        f.rotation.y += dt * 14;
      }
      if (anim.t >= 1) {
        this.followerAnim = null;
        f.scale.setScalar(0.8);
        if (anim.mode === 'in') {
          f.visible = false;
        } else {
          f.position.y = 0;
          f.visible = !this.petHidden && (this.mode === 'world' || this.mode === 'dialog');
        }
      }
      return;
    }
    f.visible = !this.petHidden && (this.mode === 'world' || this.mode === 'dialog');
    if (!f.visible) return;
    const tx = s.px - Math.sin(this.player.rotation.y) * 1.25;
    const tz = s.pz - Math.cos(this.player.rotation.y) * 1.25;
    const dx = tx - f.position.x;
    const dz = tz - f.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 5) {
      f.position.set(tx, 0, tz);
    } else if (d > 0.12) {
      const step = Math.min(d, Math.min(7.5, d * 7) * dt);
      f.position.x += (dx / d) * step;
      f.position.z += (dz / d) * step;
      f.rotation.y = Math.atan2(dx, dz);
    }
    const t = this.clock.elapsedTime;
    const moving = d > 0.2;
    f.position.y = moving ? Math.abs(Math.sin(t * 10)) * 0.08 : Math.sin(t * 2.2) * 0.025;
    const tail = f.userData.tail as THREE.Group | null | undefined;
    if (tail) tail.rotation.y = Math.sin(t * (moving ? 7 : 3)) * 0.3;
    const ears = f.userData.ears as THREE.Group[] | undefined;
    if (ears) {
      const twitch = Math.max(0, Math.sin(t * 0.8) - 0.92) * 6;
      ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * twitch * 0.25; });
    }
    setCreatureBlink(f.userData.eyes as THREE.Group[] | undefined, blinkAmount(t, 3.1));
    const crest = f.userData.crest as THREE.Group | undefined;
    if (crest) {
      crest.rotation.z = Math.sin(t * (moving ? 5.5 : 2.8)) * 0.05;
      crest.rotation.x = Math.sin(t * 2.1) * 0.035;
    }
    const sparkles = f.userData.sparkles as THREE.Group | undefined;
    if (sparkles) sparkles.rotation.y = t * 0.9;
  }

  private updateHat(): void {
    const s = this.state;
    this.hat.visible = !!s && isHatUnlocked(s) && !!s.flags['hat_equipped'];
  }

  /**
   * The trainer builder shares one cached shirt material per colour (also used by the instanced
   * world). The on-screen player gets private copies so recolouring it never tints world props.
   */
  private privatizePlayerShirt(): void {
    const src = this.player.userData.shirtMats as THREE.MeshStandardMaterial[] | undefined;
    if (!src || !src.length) return;
    const shared = src[0];
    const own = shared.clone();
    own.userData.keepColor = true;
    const recolorable = (this.player.userData.recolorable as THREE.Mesh[] | undefined) ?? [];
    for (const mesh of recolorable) {
      if (mesh.material === shared) mesh.material = own;
    }
    this.player.userData.shirtMats = [own];
  }

  private applyOutfit(): void {
    const palette = outfitsFor(this.state?.gender);
    const idx = (this.state?.outfit ?? 0) % palette.length;
    const mats = this.player.userData.shirtMats as THREE.MeshStandardMaterial[] | undefined;
    if (mats) for (const m of mats) m.color.setHex(palette[idx]);
  }

  private rebuildPlayer(gender: 'male' | 'female'): void {
    if (this.player.userData.gender === gender && this.player.userData.style === 'mira') return;
    if (this.rideBike) {
      this.rideBike = false;
      this.player.remove(this.bike);
      this.worldScene.add(this.bike);
      this.bike.visible = false;
    }
    this.player.remove(this.hat);
    this.worldScene.remove(this.player);
    this.player = buildTrainer(outfitsFor(gender)[0], { style: 'mira', gender });
    this.privatizePlayerShirt();
    this.applyOutfit();
    this.player.visible = false;
    this.legs = this.player.userData.legs as THREE.Group[];
    this.arms = this.player.userData.arms as THREE.Group[];
    this.player.add(this.hat);
    this.worldScene.add(this.player);
  }

  private checkMedals(s: GameState): void {
    const newly = syncAchievements(s);
    for (const title of newly) {
      this.overlays.showToast(i18nT('Medal earned: {title}!', { title: i18nT(title) }));
      this.audio.sfx.confirm();
    }
    if (newly.length) this.overlays.confetti();
    this.updateHat();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      const km = this.keyMap;
      if (e.code === km.map && (this.mode === 'world' || this.mode === 'menu')) e.preventDefault();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.mode === 'world') {
        e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.repeat) return;
      if (this.mode === 'world') {
        if (e.code === km.interact) this.tryInteract();
        else if (e.code === km.fish) void this.startFishing();
        else if (e.code === km.journal) this.openJournal();
        else if (e.code === km.map) this.openMap();
        else if (e.code === km.sound) this.toggleSound();
        else if (e.code === km.bag) this.openBag();
        else if (e.code === km.pet) this.setPetHidden(!this.petHidden);
        else if (e.code === km.hint) this.toggleHint();
        else if (e.code === km.menu || e.code === 'Escape') this.openMenu();
        else if (/^Digit[1-6]$/.test(e.code)) {
          const idx = Number(e.code.slice(5)) - 1;
          if (idx < (this.state?.party.length ?? 0)) this.openPukiDetail(idx);
        }
      } else if (this.mode === 'menu' && (e.code === km.menu || e.code === km.bag || e.code === 'Escape')) {
        this.closeMenu();
      }
    });
    window.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    const canvas = this.renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'world') return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        this.dragging = true;
        this.lastPointer = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture(e.pointerId);
      } else if (pointers.size === 2) {
        this.dragging = false;
        const [a, b] = [...pointers.values()];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0 && d > 0) this.camDist = Math.min(14, Math.max(5, this.camDist * (pinchDist / d)));
        pinchDist = d;
        return;
      }
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.camYaw -= dx * 0.006;
      this.camPitch = Math.min(1.15, Math.max(0.22, this.camPitch + dy * 0.004));
    });
    const endDrag = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchDist = 0;
      if (pointers.size === 1) {
        const [p] = [...pointers.values()];
        this.lastPointer = { x: p.x, y: p.y };
        this.dragging = true;
      } else {
        this.dragging = false;
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'world') return;
      e.preventDefault();
      this.camDist = Math.min(14, Math.max(5, this.camDist + e.deltaY * 0.004));
    }, { passive: false });

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.resizeBloom();
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.battleScene.resize(window.innerWidth / window.innerHeight);
      this.titleScene.resize(window.innerWidth / window.innerHeight);
    });
    this.battleScene.resize(window.innerWidth / window.innerHeight);
    this.titleScene.resize(window.innerWidth / window.innerHeight);
  }

  /** Cache key of a built world: the map, plus the room style for Your Home (cosmetic redesign). */
  private worldKey(mapId: string): string {
    return mapId === 'home' ? `home:${this.state?.roomStyle ?? 0}` : mapId;
  }

  private attachWorld(w: World): void {
    if (w.group.parent !== this.worldScene) this.worldScene.add(w.group);
    w.onNpcEmote = (x, z, text) => this.showEmoteAt(x, z, text, 1600);
    w.setLightBudget(this.lightBudget());
    this.world = w;
  }

  /** Builds (or reuses) the world of a map; builds the map right away when `async` is not given. */
  private acquireWorld(mapId: string): { world: World; cached: boolean } {
    const key = this.worldKey(mapId);
    const hit = this.worldCache.find((c) => c.key === key);
    if (hit) {
      // Touch for LRU: move to the most-recent end.
      const i = this.worldCache.indexOf(hit);
      if (i !== this.worldCache.length - 1) {
        this.worldCache.splice(i, 1);
        this.worldCache.push(hit);
      }
      return { world: hit.world, cached: true };
    }
    const w = new World(
      mapId,
      (x, z) => !!this.state?.flags[`item_${mapId}_${x}_${z}`],
      (x, z) => this.gardenStage(x, z),
      this.state?.roomStyle ?? 0,
    );
    w.onNpcEmote = (x, z, text) => this.showEmoteAt(x, z, text, 1600);
    return { world: w, cached: false };
  }

  /** Stores a finished world in the LRU cache (cap 3) and disposes the least recently used ones. */
  private cacheWorld(w: World): void {
    const key = this.worldKey(w.map.id);
    const i = this.worldCache.findIndex((c) => c.key === key);
    if (i >= 0) this.worldCache.splice(i, 1);
    this.worldCache.push({ key, world: w });
    const evicted: World[] = [];
    while (this.worldCache.length > 3) evicted.push(this.worldCache.shift()!.world);
    for (const w of evicted) w.dispose();
  }

  /** Drops every cached world whose key matches (e.g. Home after a room redesign) so the next visit rebuilds it. */
  private dropCached(pred: (key: string) => boolean): void {
    const doomed: World[] = [];
    this.worldCache = this.worldCache.filter((c) => {
      if (!pred(c.key)) return true;
      doomed.push(c.world);
      return false;
    });
    for (const w of doomed) {
      if (this.world === w) {
        this.worldScene.remove(w.group);
        this.world = null;
      }
      w.dispose();
    }
  }

  /** Leaves the current world: it goes back into the LRU cache (kept alive for an instant return). */
  private releaseWorld(): void {
    if (!this.world) return;
    this.worldScene.remove(this.world.group);
    this.cacheWorld(this.world);
    this.world = null;
  }

  private loadWorld(mapId: string): void {
    this.releaseWorld();
    const { world: w, cached } = this.acquireWorld(mapId);
    if (!cached) w.buildSync();
    this.attachWorld(w);
    if (!cached) this.cacheWorld(w);
    this.applyEnvironment();
  }

  private worldMusicTheme(): 'title' | 'palmwind' | 'mosswood' | 'ember' | 'tidal' | 'frostpeak' | 'center' | 'battle' {
    const mapId = this.state?.map ?? 'town';
    if (mapId === 'center' || mapId === 'home' || mapId === 'hall') return 'center';
    return (getMap(mapId).region as 'palmwind' | 'mosswood' | 'ember' | 'tidal' | 'frostpeak') ?? 'palmwind';
  }

  /**
   * Sky / light / lamp look only changes with the time of day, so the world loop refreshes it once
   * per game minute (when the HUD clock ticks). `soft` skips the clock-hands + lamp re-pick work
   * that is already covered by the per-minute step; explicit calls (map change, sleep, time set)
   * pass `true` (default) to force the full refresh.
   */
  private applyEnvironment(force = true): void {
    this.dayApplied = Math.floor(clockHour(this.dayTime) * 60) % 1440;
    this.applyEnvironmentNow(force);
  }

  private applyEnvironmentNow(force = true): void {
    const w = this.world;
    if (!w) return;
    const indoor = w.map.id === 'center' || w.map.id === 'home' || w.map.id === 'hall' || !!w.map.cave;
    if (indoor) {
      this.sky.group.visible = false;
      const cave = !!w.map.cave;
      const bg = cave ? 0x0f1216 : 0x1b2430;
      this.worldScene.background = new THREE.Color(bg);
      this.worldScene.fog = new THREE.Fog(bg, cave ? 9 : 14, cave ? 26 : 34);
      this.sun.intensity = cave ? 0.75 : 1.5;
      this.sun.color.setHex(cave ? 0xa9c4e0 : 0xfff0cf);
      this.hemi.intensity = cave ? 0.72 : 1.0;
      this.hemi.color.setHex(cave ? 0x9fb4c8 : 0xdff1ff);
      this.hemi.groundColor.setHex(cave ? 0x2a2622 : 0x4a6b3f);
      w.setDay(cave ? 0 : 1);
      if (force) w.setClock(this.dayTime);
      return;
    }
    const p = w.palette;
    const b = 0.5 + 0.5 * Math.cos((this.dayTime - 0.25) * Math.PI * 2);
    const sky = new THREE.Color(0x121a2b).lerp(new THREE.Color(p.sky), b);
    this.sky.group.visible = true;
    this.sky.setDay(b, p.sky);
    this.worldScene.background = sky;
    this.worldScene.fog = new THREE.Fog(sky.getHex(), p.fogNear * (0.75 + 0.25 * b), p.fogFar * (0.65 + 0.35 * b));
    this.sun.intensity = 0.25 + 2.0 * b;
    this.sun.color.setHex(0x8fa6d8).lerp(new THREE.Color(0xfff0cf), b);
    this.hemi.intensity = 0.5 + 0.95 * b;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    w.setDay(b);
    if (force) w.setClock(this.dayTime);
  }

  private persist(s: GameState): void {
    if (this.rideBike) s.bikePark = { map: s.map, x: s.px, z: s.pz, yaw: this.player.rotation.y };
    saveGame(s, this.activeSlot);
    this.rememberSlot(this.activeSlot);
    this.overlays.flashSaved();
  }

  private rememberSlot(slot: number): void {
    this.activeSlot = slot;
    try { localStorage.setItem('pukimon3d_last_slot', String(slot)); } catch { /* ignore */ }
  }

  private lastSlot(): number | null {
    const slots = SAVE_SLOTS.map((slot) => slotInfo(slot)).filter((s) => s.exists);
    let stored = 0;
    try { stored = Number(localStorage.getItem('pukimon3d_last_slot') || 0); } catch { /* ignore */ }
    if (slots.some((s) => s.slot === stored)) return stored;
    return slots[0]?.slot ?? null;
  }

  private showTitle(): void {
    this.mode = 'title';
    this.overlays.hideHud();
    this.player.visible = false;
    this.hat.visible = false;
    if (this.rideBike) { this.rideBike = false; this.player.remove(this.bike); this.worldScene.add(this.bike); }
    this.bike.visible = false;
    this.overlays.showTitle(
      SAVE_SLOTS.map((slot) => slotInfo(slot)),
      {
        onNew: (slot) => { this.rememberSlot(slot); this.onNewGame(); },
        onContinue: (slot) => { this.rememberSlot(slot); this.onContinue(); },
        onDelete: (slot) => {
          clearSave(slot);
          this.overlays.showToast(i18nT('Slot {n} deleted.', { n: slot }));
          if (this.activeSlot === slot) {
            const next = this.lastSlot();
            if (next !== null) this.activeSlot = next;
          }
        },
        onLang: (l: Lang) => {
          setLang(l);
          this.overlays.setKeyHints(this.keyMap);
        },
        onAudio: (cfg) => { this.audio.applySettings(cfg); },
        onA11y: (cfg) => { this.a11y = cfg; saveA11y(cfg); applyA11y(cfg); },
        onKeys: (keys) => { this.keyMap = keys; saveKeys(keys); this.overlays.setKeyHints(keys); },
        onPad: (cfg) => { this.padSettings = cfg; savePadSettings(cfg); this.pad.setSettings(cfg); },
        onQuality: (q) => { this.applyQuality(q, true); },
        onBloom: (on) => { this.bloom = on; saveBloom(on); this.bloomPass.enabled = on; },
        onStyle: (s) => { this.setStyle(s); },
        onFast: (v) => { this.fast = v; saveFast(v); this.battleUI.setFast(v); this.battleScene.setFast(v); this.overlays.setFast(v); },
        onPetHidden: (hidden) => { this.setPetHidden(hidden); },
        onTouch: (cfg) => { this.touchSettings = cfg; saveTouchSettings(cfg); applyTouchSettings(cfg); this.overlays.setTouchSettings(cfg); },
        onExportSettings: () => { this.copySettings(); },
        onImportSettings: () => { this.pasteSettings(); },
        onInstall: () => {
          if (this.deferredInstall) {
            const p = this.deferredInstall;
            this.deferredInstall = null;
            void p.prompt().then(() => p.userChoice).catch(() => {});
          } else {
            this.overlays.showToast(i18nT('Install from your browser menu (Add to Home Screen).'));
          }
        },
        onImportPuki: () => { this.importPukiAtTitle(); },
        onExportSlot: (slot) => {
          const st = loadGame(slot);
          if (!st) { this.overlays.showToast('No save found.'); return; }
          this.downloadPuki(st, slot);
        },
        onRestoreSlot: (slot) => {
          const st = restoreBackup(slot);
          if (!st) { this.overlays.showToast('No backup found.'); return; }
          this.overlays.showToast(i18nT('Backup restored in Slot {n}!', { n: slot }));
          this.showTitle();
        },
      },
      this.audio.getSettings(),
      this.a11y,
      this.keyMap,
      this.padSettings,
      this.quality,
      this.fast,
      this.petHidden,
      this.lastSlot(),
      this.touchSettings,
      this.bloom,
      this.style,
    );
  }

  private copySettings(): void {
    void this.overlays.showCopyModal('Copy your settings JSON:', exportSettings());
  }

  private pasteSettings(): void {
    void this.overlays.promptTextarea('Paste settings JSON:', i18nT('Paste settings JSON:')).then((raw) => {
      if (!raw) return;
      const cfg = importSettings(raw);
      if (!cfg) { this.overlays.showToast('Invalid settings data.'); return; }
      this.a11y = cfg.a11y;
      applyA11y(cfg.a11y);
      this.touchSettings = cfg.touch;
      applyTouchSettings(cfg.touch);
      this.overlays.setTouchSettings(cfg.touch);
      this.keyMap = cfg.keys;
      this.overlays.setKeyHints(cfg.keys);
      this.padSettings = cfg.pad;
      this.pad.setSettings(cfg.pad);
      this.applyQuality(cfg.quality, true);
      this.bloom = cfg.bloom;
      saveBloom(cfg.bloom);
      this.bloomPass.enabled = cfg.bloom;
      this.setStyle(cfg.style);
      this.fast = cfg.fast;
      this.battleUI.setFast(cfg.fast);
      this.overlays.setFast(cfg.fast);
      this.petHidden = cfg.petHidden;
      this.hintHidden = cfg.hintHidden;
      this.overlays.setHintHidden(cfg.hintHidden);
      this.updateFollower();
      this.overlays.showToast('Settings imported!');
    });
  }

  private onNewGame(): void {
    enterFullscreen();
    this.mode = 'starter';
    this.overlays.showCharacterSelect(
      (gender) => {
        this.rebuildPlayer(gender);
        this.titleScene.setTrainerGender(gender);
        this.overlays.showStarter((id) => {
          enterFullscreen();
          this.state = newGame(id, gender);
          this.dayTime = this.state.timeOfDay;
          this.camYaw = 0;
          this.camPitch = 0.58;
          this.camDist = 9;
          this.enterWorld('town', this.state.px, this.state.pz);
          this.persist(this.state);
          this.overlays.showToast(i18nT('Palmwind Town · Slot {slot}', { slot: this.activeSlot }));
        });
      },
      (gender) => this.titleScene.setTrainerGender(gender),
    );
  }

  private onContinue(): void {
    enterFullscreen();
    const s = loadGame(this.activeSlot);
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
    this.rebuildPlayer(s.gender ?? 'female');
    this.titleScene.setTrainerGender(s.gender ?? 'female');
    if (s.flags['has_bike'] && !s.bikePark) s.bikePark = { ...HOME_BIKE_PARK };
    this.dayTime = s.timeOfDay ?? 0.3;
    this.camYaw = s.camYaw ?? 0;
    this.enterWorld(s.map, s.px, s.pz);
    this.updateHat();
    this.applyOutfit();
  }

  private enterWorld(mapId: string, px: number, pz: number, keepRide = false): void {
    if (!this.state) return;
    const keep = keepRide && this.rideBike && this.canRideInto(mapId);
    if (this.rideBike && !keep) {
      this.rideBike = false;
      this.player.remove(this.bike);
      this.worldScene.add(this.bike);
    }
    this.state.map = mapId;
    this.state.px = px;
    this.state.pz = pz;
    this.state.flags['visited_' + getMap(mapId).region] = true;
    this.state.flags['visited_map_' + mapId] = true;
    this.loadWorld(mapId);
    if (keep) {
      if (this.bike.parent !== this.player) {
        this.worldScene.remove(this.bike);
        this.player.add(this.bike);
      }
      this.bike.visible = true;
      this.bike.position.set(0, -0.16, 0.02);
      this.bike.rotation.set(0, 0, 0);
    }
    this.syncParkedBike();
    const region = getMap(mapId).region;
    const indoor = mapId === 'center' || mapId === 'home' || mapId === 'hall' || getMap(mapId).cave;
    this.weather.setTheme(indoor ? 'none' : region, this.state.weather ?? 'auto');
    this.audio.startMusic(this.worldMusicTheme());
    this.player.visible = true;
    this.player.position.set(px, keep ? 0.16 : 0, pz);
    this.mode = 'world';
    this.walkT = 0;
    this.stepAccum = 0;
    this.encounterCooldown = 1.5;
    this.warpLock = 0.8;
    this.lastClockMin = -1;
    this.lastClockHour = -1;
    this.dragging = false;
    this.touchRun = false;
    this.overlays.setPartyClickHandler((i) => this.openPukiDetail(i));
    this.createHud();
    this.overlays.updateHud(this.state);
    this.overlays.setPrompt(null);
    this.syncParkedBike();
    this.snapCamera();
    this.updateHat();
    this.applyOutfit();
    this.updateFollower(true);
    this.checkMedals(this.state);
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

  private downloadPuki(state: GameState, slot: number): void {
    const name = pukiFileName(slot);
    const blob = new Blob([exportPuki(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.overlays.showToast(i18nT('Exported {file}!', { file: name }));
  }

  private pickPukiFile(cb: (raw: string) => void): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.puki,application/json';
    input.style.display = 'none';
    document.body.append(input);
    input.onchange = () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      void f.text().then((raw) => cb(raw)).catch(() => this.overlays.showToast('Invalid save data.'));
    };
    input.click();
  }

  private loadImportedState(s: GameState, slot: number): void {
    this.rememberSlot(slot);
    this.state = s;
    this.dayTime = s.timeOfDay ?? 0.3;
    this.camYaw = s.camYaw ?? 0;
    this.persist(s);
    this.overlays.hideTitle();
    this.overlays.closeMenu();
    this.enterWorld(s.map, s.px, s.pz);
    this.updateHat();
    this.applyOutfit();
    this.overlays.showToast(i18nT('Save imported into Slot {slot}!', { slot }));
  }

  private importPukiAtTitle(): void {
    this.pickPukiFile((raw) => {
      const s = importPuki(raw);
      if (!s || !MAPS[s.map]) { this.overlays.showToast('Invalid save data.'); return; }
      const slots = SAVE_SLOTS.map((slot) => slotInfo(slot));
      const empty = slots.find((sl) => !sl.exists);
      if (empty) {
        saveGame(s, empty.slot);
        this.loadImportedState(s, empty.slot);
        return;
      }
      const target = this.activeSlot || 1;
      void this.overlays.askConfirm(i18nT('Overwrite Slot?'), i18nT('Slot {n} already has a save. Import and overwrite it?', { n: target }), i18nT('Import'), i18nT('Cancel')).then((ok) => {
        if (!ok) return;
        saveGame(s, target);
        this.loadImportedState(s, target);
      });
    });
  }

  private importPukiIntoActive(): void {
    const slot = this.activeSlot;
    this.pickPukiFile((raw) => {
      const s = importPuki(raw);
      if (!s || !MAPS[s.map]) { this.overlays.showToast('Invalid save data.'); return; }
      saveGame(s, slot);
      this.loadImportedState(s, slot);
    });
  }

  private openBag(): void {
    const s = this.state;
    if (!s || this.mode !== 'world') return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.audio.sfx.click();
    const onUsePotion = (idx: number) => {
      const p = s.party[idx];
      if (!p || s.bag.potion <= 0 || p.hp <= 0 || p.hp >= p.maxHp) return;
      s.bag.potion -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 30);
      this.audio.sfx.heal();
      this.overlays.showToast(i18nT('{mon} recovered HP!', { mon: SPECIES[p.species].name }));
      this.overlays.updateHud(s);
    };
    const onHold = (idx: number) => {
      const p = s.party[idx];
      if (!p) return;
      if (p.held === 'band') { delete p.held; s.bag.band += 1; }
      else if (p.held === 'shell') { delete p.held; s.bag.shell += 1; }
      else if (p.held === 'berry') { delete p.held; s.bag.berry += 1; }
      else if (s.bag.band > 0) { p.held = 'band'; s.bag.band -= 1; }
      else if (s.bag.shell > 0) { p.held = 'shell'; s.bag.shell -= 1; }
      else if (s.bag.berry > 0) { p.held = 'berry'; s.bag.berry -= 1; }
      else { this.overlays.showToast('No held items. Complete side quests!'); return; }
      this.audio.sfx.click();
      this.persist(s);
    };
    const onEvolve = (idx: number) => {
      const p = s.party[idx];
      if (!p) return;
      if (s.bag.evostone <= 0) return;
      const from = evolveNow(p);
      if (!from) { this.overlays.showToast('It cannot evolve.'); return; }
      s.bag.evostone -= 1;
      s.flags['evolved_once'] = true;
      this.audio.sfx.evolution();
      this.overlays.showToast(i18nT('{from} evolved into {to}!', { from: SPECIES[from].name, to: SPECIES[p.species].name }));
      this.checkMedals(s);
      this.overlays.updateHud(s);
      this.persist(s);
    };
    const onReorder = (from: number, to: number) => {
      if (from === to || from < 0 || to < 0 || from >= s.party.length || to >= s.party.length) return;
      const [p] = s.party.splice(from, 1);
      if (!p) return;
      s.party.splice(to, 0, p);
      this.audio.sfx.click();
      if (to === 0) {
        this.overlays.showToast(i18nT('Lead Pukimon: {mon}', { mon: pukiName(p) }));
        this.showEmote('★', 1200);
      }
      this.updateFollower(true);
      this.overlays.updateHud(s);
      this.persist(s);
    };
    this.overlays.showBag(s, {
      onUsePotion,
      onHold,
      onEvolve,
      onReorder,
      onClose: () => this.closeMenu(),
    }, this.keyMap);
  }

  private openMenu(): void {
    if (this.mode !== 'world' || !this.state) return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.overlays.openMenu(
      this.state,
      {
        onUsePotion: (idx) => {
          const s = this.state;
          if (!s) return;
          const p = s.party[idx];
          if (!p || s.bag.potion <= 0 || p.hp <= 0 || p.hp >= p.maxHp) return;
          s.bag.potion -= 1;
          p.hp = Math.min(p.maxHp, p.hp + 30);
          this.audio.sfx.heal();
          this.overlays.showToast(i18nT('{mon} recovered HP!', { mon: SPECIES[p.species].name }));
          this.overlays.updateHud(s);
        },
        onSaveSlot: (slot) => {
          if (!this.state) return;
          this.activeSlot = slot;
          if (saveGame(this.state, slot)) { this.overlays.showToast(i18nT('Saved to Slot {slot}.', { slot })); this.overlays.flashSaved(); }
        },
        onExport: () => {
          if (!this.state) return;
          void this.overlays.showCopyModal('Copy your save JSON:', exportSave(this.state));
        },
        onImport: () => {
          void this.overlays.promptTextarea('Paste save JSON:', i18nT('Paste save JSON:')).then((raw) => {
            if (!raw) return;
            const s = importSave(raw);
            if (!s || !MAPS[s.map]) {
              this.overlays.showToast('Invalid save data.');
              return;
            }
            this.state = s;
            this.persist(s);
            this.dayTime = s.timeOfDay ?? 0.3;
            this.camYaw = s.camYaw ?? 0;
            this.closeMenu();
            this.enterWorld(s.map, s.px, s.pz);
            this.overlays.showToast(i18nT('Save imported into Slot {slot}!', { slot: this.activeSlot }));
          });
        },
        onClose: () => this.closeMenu(),
        onJournal: () => this.openJournal(),
        onBox: () => {
          if (this.state) {
            this.overlays.showBox(
              this.state,
              () => {
                if (this.state) {
                  this.overlays.updateHud(this.state);
                  this.updateFollower(true);
                  this.persist(this.state);
                }
              },
              () => this.closeMenu(),
            );
          }
        },
        onMap: () => {
          if (this.state) this.overlays.showWorldMap(this.state, () => this.closeMenu(), (id) => this.fastTravel(id), () => this.useReturnCharm());
        },
        onAchievements: () => {
          const s = this.state;
          if (!s) return;
          this.overlays.showAchievements(
            s,
            () => {
              if (!isHatUnlocked(s)) return;
              s.flags['hat_equipped'] = !s.flags['hat_equipped'];
              this.audio.sfx.boing();
              this.updateHat();
              this.persist(s);
            },
            () => this.closeMenu(),
          );
        },
        onOutfit: () => {
          const s = this.state;
          if (!s) return;
          s.outfit = ((s.outfit ?? 0) + 1) % outfitsFor(s.gender).length;
          this.applyOutfit();
          this.audio.sfx.click();
          this.persist(s);
        },
        onHold: (idx) => {
          const s = this.state;
          const p = s?.party[idx];
          if (!s || !p) return;
          if (p.held === 'band') { delete p.held; s.bag.band += 1; }
          else if (p.held === 'shell') { delete p.held; s.bag.shell += 1; }
          else if (p.held === 'berry') { delete p.held; s.bag.berry += 1; }
          else if (s.bag.band > 0) { p.held = 'band'; s.bag.band -= 1; }
          else if (s.bag.shell > 0) { p.held = 'shell'; s.bag.shell -= 1; }
          else if (s.bag.berry > 0) { p.held = 'berry'; s.bag.berry -= 1; }
          else { this.overlays.showToast('No held items. Complete side quests!'); return; }
          this.audio.sfx.click();
          this.persist(s);
        },
        onRename: (idx) => {
          const s = this.state;
          const p = s?.party[idx];
          if (!s || !p) return;
          void this.overlays.promptText('Nickname', p.nick ?? SPECIES[p.species].name).then((v) => {
            if (v === null) return;
            const t = v.trim();
            if (t) p.nick = t; else delete p.nick;
            this.audio.sfx.click();
            this.persist(s);
            this.overlays.updateHud(s);
          });
        },
        onRelease: (idx) => {
          const s = this.state;
          const p = s?.party[idx];
          if (!s || !p) return;
          if (s.party.length <= 1) { this.overlays.showToast('Cannot release your last Pukimon!'); return; }
          void this.overlays.askConfirm(i18nT('Release Pukimon?'), i18nT('Let {name} go free? This cannot be undone.', { name: pukiName(p) }), i18nT('Release'), i18nT('Keep')).then((ok) => {
            if (!ok) return;
            s.party.splice(idx, 1);
            this.overlays.showToast(i18nT('{name} was released.', { name: pukiName(p) }));
            this.audio.sfx.click();
            this.persist(s);
            this.overlays.updateHud(s);
            this.updateFollower(true);
          });
        },
        onExportSettings: () => { this.copySettings(); },
        onImportSettings: () => { this.pasteSettings(); },
        onExportPuki: () => {
          if (this.state) this.downloadPuki(this.state, this.activeSlot);
        },
        onImportPuki: () => { this.importPukiIntoActive(); },
        onRestoreBackup: () => {
          const slot = this.activeSlot;
          const st = restoreBackup(slot);
          if (!st) { this.overlays.showToast('No backup found.'); return; }
          this.state = st;
          this.dayTime = st.timeOfDay ?? 0.3;
          this.camYaw = st.camYaw ?? 0;
          this.closeMenu();
          this.enterWorld(st.map, st.px, st.pz);
          this.updateHat();
          this.applyOutfit();
          this.overlays.showToast(i18nT('Backup restored in Slot {n}!', { n: slot }));
        },
        onLang: (l: Lang) => {
          setLang(l);
          this.overlays.setKeyHints(this.keyMap);
          if (this.state) this.overlays.updateHud(this.state);
        },
        onEvolve: (idx) => {
          const s = this.state;
          const p = s?.party[idx];
          if (!s || !p) return;
          if (s.bag.evostone <= 0) return;
          const from = evolveNow(p);
          if (!from) { this.overlays.showToast('It cannot evolve.'); return; }
          s.bag.evostone -= 1;
          s.flags['evolved_once'] = true;
          this.audio.sfx.evolution();
          this.overlays.showToast(i18nT('{from} evolved into {to}!', { from: SPECIES[from].name, to: SPECIES[p.species].name }));
          this.checkMedals(s);
          this.overlays.updateHud(s);
          this.persist(s);
        },
        onAudio: (cfg) => {
          this.audio.applySettings(cfg);
        },
        onA11y: (cfg) => {
          this.a11y = cfg;
          saveA11y(cfg);
          applyA11y(cfg);
        },
        onKeys: (keys) => {
          this.keyMap = keys;
          saveKeys(keys);
          this.overlays.setKeyHints(keys);
        },
        onPad: (cfg) => {
          this.padSettings = cfg;
          savePadSettings(cfg);
          this.pad.setSettings(cfg);
        },
        onQuality: (q) => {
          this.applyQuality(q, true);
        },
        onBloom: (on) => {
          this.bloom = on;
          saveBloom(on);
          this.bloomPass.enabled = on;
        },
        onStyle: (s) => { this.setStyle(s); },
        onFast: (v) => {
          this.fast = v;
          saveFast(v);
          this.battleUI.setFast(v);
          this.battleScene.setFast(v);
          this.overlays.setFast(v);
        },
        onPetHidden: (hidden) => {
          this.setPetHidden(hidden);
        },
        onTouch: (cfg) => {
          this.touchSettings = cfg;
          saveTouchSettings(cfg);
          applyTouchSettings(cfg);
          this.overlays.setTouchSettings(cfg);
        },
      },
      this.audio.getSettings(),
      this.activeSlot,
      this.a11y,
      this.keyMap,
      this.padSettings,
      this.quality,
      this.fast,
      this.petHidden,
      this.touchSettings,
      this.bloom,
      this.style,
    );
  }

  private gardenStage(x: number, z: number): number {
    const g = this.state?.garden?.[`${x},${z}`];
    if (!g) return 0;
    if (g.stage >= 2 && Date.now() >= g.readyAt) return 3;
    return g.stage;
  }

  private showEmote(text: string, ms = 1800): void {
    if (this.mode !== 'world') return;
    this.emoteWorld = null;
    this.overlays.showEmote(text, ms);
    this.updateEmotePosition();
  }

  private showEmoteAt(x: number, z: number, text: string, ms = 1600): void {
    if (this.mode !== 'world' && this.mode !== 'dialog') return;
    this.emoteWorld = { x, z };
    this.overlays.showEmote(text, ms);
    this.updateEmotePosition();
  }

  private updateEmotePosition(): void {
    const s = this.state;
    if (!s) return;
    const ex = this.emoteWorld?.x ?? s.px;
    const ez = this.emoteWorld?.z ?? s.pz;
    const ey = this.emoteWorld ? 2.05 : 2.35;
    const v = Game.PROJ_V.set(ex, ey, ez).project(this.camera);
    this.overlays.positionEmote((v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight, v.z < 1);
  }

  private openJournal(): void {
    if (!this.state) return;
    if (this.mode !== 'menu') {
      this.mode = 'menu';
      this.keys.clear();
      this.overlays.setPrompt(null);
    }
    this.overlays.showJournal(
      this.state,
      () => this.closeMenu(),
      (id) => this.fastTravel(id),
      () => { this.closeMenu(); this.openMap(); },
    );
  }

  private openMap(): void {
    if (this.mode !== 'world' || !this.state) return;
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.overlays.showWorldMap(this.state, () => this.closeMenu(), (id) => this.fastTravel(id), () => this.useReturnCharm());
  }

  private useReturnCharm(): void {
    const s = this.state;
    if (!s || (s.returnCharges ?? 0) <= 0 || s.map === 'town') return;
    s.returnCharges = (s.returnCharges ?? 0) - 1;
    this.fastTravel('town', true);
    this.persist(s);
  }

  private fastTravel(mapId: string, bypass = false): void {
    const s = this.state;
    if (!s || mapId === s.map) return;
    if (!bypass && !canFastTravel(mapId, s)) return;
    const keepRide = this.rideBike && this.canRideInto(mapId);
    if (this.rideBike && !keepRide) this.dismountBike(true, false);
    const dest = getMap(mapId);
    const spot = FAST_TRAVEL_SPOTS[mapId];
    if (!spot || !canStand(dest, spot.x + 0.5, spot.z + 0.5)) return;
    this.overlays.closeMenu();
    this.mode = 'world';
    const cur = getMap(s.map);
    if (dest.region !== cur.region) {
      void this.transitionToRegion({ x: 0, z: 0, to: mapId, toX: spot.x, toZ: spot.z, label: dest.name });
      return;
    }
    this.enterWorld(mapId, spot.x + 0.5, spot.z + 0.5, keepRide);
    this.overlays.updateHud(s);
    this.overlays.showToast(dest.name);
    this.persist(s);
  }

  // ---- Palmwind Town: furniture, sleep, clock, cooking, room style, weather ----

  private propPrompt(prop: PropDef): string {
    switch (prop.kind) {
      case 'bed': return i18nT('[E] Sleep until morning');
      case 'kitchen': return i18nT('[E] Cook with Berries');
      case 'wardrobe': return i18nT('[E] Change room style');
      case 'alarm': return i18nT('[E] Set alarm');
      case 'board': return i18nT('[E] Read quest board');
      case 'trophy': return i18nT('[E] View trophy wall');
      case 'vane': return i18nT('[E] Set weather');
      case 'inn': return i18nT('[E] Rest at the inn ({n} coins)', { n: INN_COST });
      case 'clock': return i18nT('[E] Set the clock');
    }
  }

  private openPanel(): void {
    this.mode = 'menu';
    this.keys.clear();
    this.overlays.setPrompt(null);
  }

  private async interactProp(prop: PropDef): Promise<void> {
    const s = this.state;
    if (!s) return;
    switch (prop.kind) {
      case 'bed': await this.sleepUntilMorning(); return;
      case 'inn': await this.restAtInn(); return;
      case 'kitchen':
        this.openPanel();
        this.overlays.showKitchenPanel(s, (id) => this.cook(id), () => this.closeMenu());
        return;
      case 'wardrobe':
        this.openPanel();
        this.overlays.showRoomPanel(s, (id) => this.setRoomStyle(id), () => this.closeMenu());
        return;
      case 'alarm':
        this.openPanel();
        this.overlays.showAlarmPanel(s.alarm ?? null, (hour) => this.setAlarm(hour), () => this.closeMenu());
        return;
      case 'board':
        this.openPanel();
        this.overlays.showQuestBoard(s, () => this.closeMenu());
        return;
      case 'trophy':
        this.openPanel();
        this.overlays.showTrophyWall(s, () => this.closeMenu());
        return;
      case 'vane':
        this.openPanel();
        this.overlays.showWeatherPanel(s, (w) => this.setWeather(w), () => this.closeMenu());
        return;
      case 'clock':
        this.openClock();
        return;
    }
  }

  private openClock(): void {
    const s = this.state;
    if (!s) return;
    this.openPanel();
    this.overlays.showClockPanel(clockHour(this.dayTime), (hour) => this.setClockHour(hour), () => this.closeMenu());
  }

  private setClockHour(hour: number): void {
    const s = this.state;
    if (!s) return;
    this.dayTime = dayTimeForHour(hour);
    s.timeOfDay = this.dayTime;
    this.lastClockMin = -1;
    this.lastClockHour = -1;
    this.applyEnvironment();
    this.audio.sfx.confirm();
    this.showEmote('♪');
    this.overlays.showToast(i18nT('Time set to {time}.', { time: formatClock(this.dayTime) }));
    this.persist(s);
    this.closeMenu();
  }

  private setAlarm(hour: number | null): void {
    const s = this.state;
    if (!s) return;
    s.alarm = hour;
    this.audio.sfx.click();
    this.overlays.showToast(hour === null ? i18nT('Alarm turned off.') : i18nT('Alarm set for {time}.', { time: `${String(hour).padStart(2, '0')}:00` }));
    this.persist(s);
    this.closeMenu();
  }

  private setWeather(w: WeatherOption): void {
    const s = this.state;
    if (!s) return;
    s.weather = w;
    const map = getMap(s.map);
    const indoor = map.id === 'center' || map.id === 'home' || map.id === 'hall' || !!map.cave;
    this.weather.setTheme(indoor ? 'none' : map.region, w);
    this.audio.sfx.cast();
    const labels: Record<WeatherOption, string> = { auto: 'Auto', clear: 'Clear', rain: 'Rain', snow: 'Snow' };
    this.overlays.showToast(i18nT('Weather set to {name}.', { name: i18nT(labels[w]) }));
    this.persist(s);
  }

  private setRoomStyle(id: number): void {
    const s = this.state;
    if (!s) return;
    const style = ROOM_STYLES.find((r) => r.id === id);
    if (!style) return;
    const owned = id === 0 || !!s.flags[`room_owned_${id}`];
    if (!owned) {
      if (s.coins < style.price) {
        this.audio.sfx.error();
        this.overlays.showToast(i18nT('Not enough coins.'));
        return;
      }
      s.coins -= style.price;
      s.flags[`room_owned_${id}`] = true;
      this.audio.sfx.buy();
    }
    s.roomStyle = id;
    if (this.world?.map.id === 'home') {
      // Home was built with the old style (and sits in the LRU): drop the stale copies, then rebuild.
      const cur = this.world;
      this.world = null;
      this.worldScene.remove(cur.group);
      cur.dispose();
      this.dropCached((k) => k.startsWith('home:'));
      this.loadWorld('home');
    } else {
      this.dropCached((k) => k.startsWith('home:'));
    }
    this.applyEnvironment();
    this.audio.sfx.confirm();
    this.overlays.showToast(i18nT('Room style: {name}', { name: i18nT(style.name) }));
    this.overlays.updateHud(s);
    this.persist(s);
  }

  private cook(id: RecipeId): void {
    const s = this.state;
    if (!s) return;
    const r = recipeById(id);
    if (s.bag.berry < r.berries) {
      this.audio.sfx.error();
      this.overlays.showToast(i18nT('Not enough Berries.'));
      return;
    }
    if (id === 'tea') {
      const hurt = s.party.some((p) => p.hp < p.maxHp);
      if (!hurt) {
        this.audio.sfx.error();
        this.overlays.showToast(i18nT('Everyone is already at full HP.'));
        return;
      }
      s.bag.berry -= r.berries;
      for (const p of s.party) {
        p.hp = Math.min(p.maxHp, p.hp + BERRY_TEA_HEAL);
        p.friendship = Math.min(255, (p.friendship ?? 70) + BERRY_TEA_FRIENDSHIP);
      }
      this.audio.sfx.heal();
      this.showEmote('♥');
      this.overlays.showToast(i18nT('Berry Tea! The party healed and grew closer.'));
    } else {
      const needPp = s.party.some((p) => {
        ensurePuki(p);
        return p.moves.some((m, i) => (p.pp?.[i] ?? 0) < maxPp(m));
      });
      if (!needPp) {
        this.audio.sfx.error();
        this.overlays.showToast(i18nT('Everyone is already at full PP.'));
        return;
      }
      s.bag.berry -= r.berries;
      for (const p of s.party) {
        ensurePuki(p);
        p.pp = p.moves.map((m, i) => Math.min(maxPp(m), (p.pp?.[i] ?? 0) + ENERGY_TART_PP));
      }
      this.audio.sfx.heal();
      this.showEmote('♪');
      this.overlays.showToast(i18nT('Energy Tart! The party recovered PP.'));
    }
    this.overlays.updateHud(s);
    this.persist(s);
  }

  private async sleepUntilMorning(): Promise<void> {
    const s = this.state;
    if (!s) return;
    this.mode = 'transition';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.audio.sfx.pop();
    this.showEmote('zZ', 1500);
    await sleep(650);
    s.dayCount = (s.dayCount ?? 1) + 1;
    s.flags['slept_once'] = true;
    this.dayTime = dayTimeForHour(SLEEP_WAKE_HOUR);
    s.timeOfDay = this.dayTime;
    this.lastClockMin = -1;
    this.lastClockHour = -1;
    healParty(s);
    await this.overlays.playSleep(s.dayCount);
    this.applyEnvironment();
    this.audio.sfx.heal();
    this.showEmote('♪');
    this.overlays.showToast(i18nT('Good morning! Day {n} begins.', { n: s.dayCount }));
    this.overlays.updateHud(s);
    this.persist(s);
    this.checkMedals(s);
    this.mode = 'world';
  }

  private async restAtInn(): Promise<void> {
    const s = this.state;
    if (!s) return;
    if (s.coins < INN_COST) {
      this.audio.sfx.error();
      this.overlays.showToast(i18nT('Need {n} coins to rest at the inn.', { n: INN_COST }));
      return;
    }
    s.coins -= INN_COST;
    healParty(s);
    this.dayTime = dayTimeForHour(INN_REST_HOUR);
    s.timeOfDay = this.dayTime;
    this.lastClockMin = -1;
    this.lastClockHour = -1;
    this.mode = 'transition';
    this.keys.clear();
    this.overlays.setPrompt(null);
    this.showEmote('♥', 1400);
    await sleep(450);
    this.applyEnvironment();
    this.audio.sfx.heal();
    this.overlays.showToast(i18nT('Rested at the inn! Your Pukimon are healed and the clock now reads {time}.', { time: formatClock(this.dayTime) }));
    this.overlays.updateHud(s);
    this.persist(s);
    this.mode = 'world';
  }

  private openPukiDetail(index: number): void {
    const s = this.state;
    if (!s || this.mode !== 'world') return;
    if (index < 0 || index >= s.party.length) return;
    this.openPanel();
    this.audio.sfx.click();
    this.overlays.showPukiDetail(s, index, (i) => this.setLead(i), () => this.closeMenu());
  }

  private createHud(): void {
    this.overlays.setTouchSettings(this.touchSettings);
    this.overlays.createHud(() => this.openMenu(), () => this.tryInteract(), () => void this.startFishing(), (x, y) => { this.touchMove.x = x; this.touchMove.y = y; }, this.keyMap, () => this.setPetHidden(!this.petHidden), () => this.openBag(), (active) => this.setTouchRun(active));
  }

  private setTouchRun(active: boolean): void {
    if (this.touchRun === active) { this.overlays.setTouchRun(active); return; }
    this.touchRun = active;
    this.overlays.setTouchRun(active);
    if (active) this.audio.sfx.click();
  }

  private setLead(index: number): void {
    const s = this.state;
    if (!s || index <= 0 || index >= s.party.length) return;
    const [p] = s.party.splice(index, 1);
    s.party.unshift(p);
    this.audio.sfx.confirm();
    this.showEmote('♪');
    this.overlays.showToast(i18nT('Lead swapped to {name}.', { name: pukiName(p) }));
    this.overlays.updateHud(s);
    this.persist(s);
  }

  private toggleSound(): void {
    const on = this.audio.toggleMute();
    this.overlays.showToast(i18nT(on ? 'Sound ON' : 'Sound OFF'));
  }

  private closeMenu(): void {
    if (this.mode !== 'menu') return;
    this.overlays.closeMenu();
    this.mode = 'world';
    this.syncParkedBike();
    if (this.state) this.overlays.updateHud(this.state);
  }

  private bikePark(): { map: string; x: number; z: number; yaw: number } {
    const p = this.state?.bikePark;
    if (p && MAPS[p.map] && this.canRideInto(p.map) && canStand(getMap(p.map), p.x, p.z)) return p;
    const home = { ...HOME_BIKE_PARK };
    if (this.state) this.state.bikePark = home;
    return home;
  }

  private canRideInto(mapId: string): boolean {
    const m = getMap(mapId);
    return mapId !== 'center' && mapId !== 'home' && mapId !== 'hall' && !m.cave;
  }

  private syncParkedBike(): void {
    const s = this.state;
    const w = this.world;
    if (!s || !w || this.rideBike) {
      if (!this.rideBike) this.bike.visible = false;
      return;
    }
    const park = this.bikePark();
    const show = !!s.flags['has_bike'] && park.map === w.map.id && (this.mode === 'world' || this.mode === 'dialog' || this.mode === 'menu');
    this.bike.visible = show;
    if (!show) return;
    if (this.bike.parent !== this.worldScene) {
      this.player.remove(this.bike);
      this.worldScene.add(this.bike);
    }
    this.bike.position.set(park.x, 0, park.z);
    this.bike.rotation.set(0, park.yaw, 0.14);
  }

  private mountBike(): void {
    const s = this.state;
    if (!s || !s.flags['has_bike'] || this.rideBike) return;
    this.rideBike = true;
    this.mountHop = 0.26;
    this.bike.visible = true;
    this.player.add(this.bike);
    this.bike.position.set(0, -0.16, 0.02);
    this.bike.rotation.set(0, 0, 0);
    this.audio.sfx.boing();
    this.showEmote('♪', 900);
    this.overlays.setPrompt(null);
  }

  private dismountBike(parkHere = true, save = true): void {
    if (!this.rideBike) return;
    const s = this.state;
    const yaw = this.player.rotation.y;
    this.rideBike = false;
    this.player.remove(this.bike);
    this.worldScene.add(this.bike);
    if (parkHere && s) {
      s.bikePark = { map: s.map, x: s.px, z: s.pz, yaw };
    }
    this.bike.position.set(s?.px ?? 0, 0, s?.pz ?? 0);
    this.bike.rotation.set(0, yaw, 0.14);
    this.audio.sfx.click();
    this.syncParkedBike();
    if (save && s) this.persist(s);
  }

  private updateBike(dt: number, moved: number, speed: number): void {
    const s = this.state;
    if (!s) return;
    const riding = this.rideBike && !!s.flags['has_bike'];
    this.mountHop = Math.max(0, this.mountHop - dt);
    if (riding) {
      this.pedalT += dt * (moved > 0 ? speed * 1.9 : 2.2);
      const wheelSpin = (moved > 0 ? speed : 0) * dt / 0.315;
      for (const w of this.bikeWheels) w.rotation.x += wheelSpin;
      if (this.bikeCrank) this.bikeCrank.rotation.x = this.pedalT;
      const bob = moved > 0 ? 0.16 + Math.sin(this.pedalT * 2) * 0.012 : 0.16;
      const hop = this.mountHop > 0 ? Math.sin((1 - this.mountHop / 0.26) * Math.PI) * 0.22 : 0;
      this.player.position.y = bob + hop;
      this.bike.position.y = -0.16;
    } else {
      for (const w of this.bikeWheels) w.rotation.x *= Math.exp(-dt * 6);
      this.bike.position.y = 0;
    }
  }

  /**
   * Nearest interactable around the player. Called at 10 Hz from the world loop (and directly
   * on interaction); the NPC check runs a cheap box reject before the square-distance test.
   */
  private findTarget(): Target | null {
    if (!this.state || !this.world) return null;
    const s = this.state;
    const map = this.world.map;
    const px = s.px;
    const pz = s.pz;
    let best: Target | null = null;
    let bestD2 = 1.75 * 1.75;
    for (const npc of map.npcs) {
      const dx = Math.abs(npc.x - px);
      const dz = Math.abs(npc.z - pz);
      if (dx > 4 || dz > 4) continue; // NPCs wander at most a few tiles from their spawn tile
      const pos = this.world.npcPos(npc.id);
      const ex = pos.x - px;
      const ez = pos.z - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD2) { bestD2 = d2; best = { type: 'npc', npc }; }
    }
    for (const sign of map.signs) {
      const ex = sign.x + 0.5 - px;
      const ez = sign.z + 0.5 - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD2) { bestD2 = d2; best = { type: 'sign', sign }; }
    }
    for (const h of map.hidden ?? []) {
      if (s.flags[`item_${map.id}_${h.x}_${h.z}`]) continue;
      const ex = h.x + 0.5 - px;
      const ez = h.z + 0.5 - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD2) { bestD2 = d2; best = { type: 'hidden', item: h }; }
    }
    for (const g of map.garden ?? []) {
      const ex = g.x + 0.5 - px;
      const ez = g.z + 0.5 - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD2) { bestD2 = d2; best = { type: 'garden', plot: g }; }
    }
    for (const prop of map.props ?? []) {
      const ex = prop.x + 0.5 - px;
      const ez = prop.z + 0.5 - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestD2) { bestD2 = d2; best = { type: 'prop', prop }; }
    }
    if (s.flags['has_bike'] && !this.rideBike) {
      const park = this.bikePark();
      if (park.map === map.id) {
        const ex = park.x - px;
        const ez = park.z - pz;
        const d2 = ex * ex + ez * ez;
        const lim = Math.min(bestD2, 1.9 * 1.9);
        if (d2 < lim) { bestD2 = d2; best = { type: 'bike' }; }
      }
    }
    return best;
  }

  private gardenPrompt(x: number, z: number): string {
    const g = this.state?.garden?.[`${x},${z}`];
    if (!g || g.stage === 0) return i18nT('[E] Plant berry');
    if (!g.watered) return i18nT('[E] Water plot');
    if (Date.now() >= g.readyAt) return i18nT('[E] Harvest berries');
    return i18nT('[E] Growing...');
  }

  private async interactGarden(plot: { x: number; z: number }): Promise<void> {
    const s = this.state;
    if (!s) return;
    const key = `${plot.x},${plot.z}`;
    s.garden = s.garden ?? {};
    const g = s.garden[key];
    if (!g || g.stage === 0) {
      if (s.bag.berry <= 0) {
        this.audio.sfx.error();
        this.overlays.showToast('Need a Berry to plant.');
        return;
      }
      s.bag.berry -= 1;
      s.garden[key] = { stage: 1, readyAt: 0, watered: false };
      this.world?.updateGarden(plot.x, plot.z, 1);
      this.audio.sfx.pop();
      this.showEmote('♪');
      this.overlays.showToast('Planted a berry seed!');
      this.persist(s);
      return;
    }
    if (!g.watered) {
      g.watered = true;
      g.stage = 2;
      g.readyAt = Date.now() + 15000;
      this.world?.updateGarden(plot.x, plot.z, 2);
      this.audio.sfx.cast();
      this.showEmote('♪');
      this.overlays.showToast('Watered! Ready in ~15s.');
      this.persist(s);
      return;
    }
    if (Date.now() < g.readyAt) {
      const secs = Math.ceil((g.readyAt - Date.now()) / 1000);
      this.audio.sfx.click();
      this.overlays.showToast(i18nT('Still growing... {secs}s', { secs }));
      return;
    }
    s.bag.berry += 2;
    if (s.stats) s.stats.harvests += 1;
    delete s.garden[key];
    this.world?.updateGarden(plot.x, plot.z, 0);
    this.audio.sfx.confirm();
    this.audio.sfx.giggle();
    this.showEmote('♥');
    this.overlays.showToast('Harvested 2 Berries!');
    this.checkMedals(s);
    this.overlays.updateHud(s);
    this.persist(s);
  }

  private async playDailyMinigame(): Promise<void> {
    const s = this.state;
    if (!s) return;
    const day = s.dayCount ?? 1;
    this.mode = 'dialog';
    this.keys.clear();
    this.overlays.setPrompt(null);
    if (s.lastMinigameDay === day) {
      this.audio.sfx.error();
      await this.overlays.showDialog('Game Host Pip', ['You already played today! Come back tomorrow.']);
      this.mode = 'world';
      return;
    }
    const dance = day % 2 === 0;
    await this.overlays.showDialog('Game Host Pip', dance
      ? ['Daily Dance Challenge!', 'Press SPACE or click when the marker crosses the green zone!']
      : ['Daily Berry Guess!', 'Three berries, one is hiding. Trust your gut!']);
    const win = dance ? await this.overlays.danceBeat() : await this.overlays.berryGuess();
    s.lastMinigameDay = day;
    if (win) {
      s.coins += DAILY_MINIGAME_COINS;
      s.bag.berry += 2;
      if (s.stats) s.stats.minigames += 1;
      this.audio.sfx.confirm();
      this.audio.sfx.giggle();
      this.overlays.showToast('Daily win! +200 coins, +2 Berries');
      this.overlays.confetti(30);
    } else {
      this.audio.sfx.sadTrombone();
      this.overlays.showToast('So close! Come back tomorrow.');
    }
    this.checkMedals(s);
    this.overlays.updateHud(s);
    this.mode = 'world';
    this.showEmote(win ? '♪' : '...');
    this.persist(s);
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
    if (s.stats) s.stats.fishing += 1;
    this.showEmote('♪');
    this.checkMedals(s);
    const pool = region === 'tidal' ? ['coralisk', 'dewfin', 'tidepup'] : region === 'mosswood' ? ['dewfin', 'tidepup'] : ['dewfin', 'tidepup', 'wispurr'];
    const species = pool[Math.floor(Math.random() * pool.length)];
    const enemy = createPuki(species, 6 + Math.floor(Math.random() * 4));
    this.mode = 'world';
    this.overlays.showToast(i18nT('Something bit! {mon} appeared!', { mon: SPECIES[species].name }));
    await this.startBattle(undefined, enemy);
  }

  private legendReq(s: GameState, npcId: string): { ok: boolean; hint: string } {
    if (npcId === 'shrine_moss') {
      const ok = !!s.flags['defeated_warden_mosswood'] && !!s.flags['defeated_cavekeeper_moss'];
      return { ok, hint: ok ? '' : 'Defeat Warden Fern and the Mossy Cave keeper first.' };
    }
    if (npcId === 'shrine_ember') {
      if (!s.flags['legend_verdantle']) return { ok: false, hint: 'Catch Verdantle at Moss Shrine first.' };
      const ok = !!s.flags['defeated_warden_ember'] && !!s.flags['defeated_cavekeeper_ember'];
      return { ok, hint: ok ? '' : 'Defeat Warden Ignis and the Ember Mine keeper first.' };
    }
    if (npcId === 'shrine_tidal') {
      if (!s.flags['legend_cindrake']) return { ok: false, hint: 'Catch Cindrake at Ember Shrine first.' };
      const ok = !!s.flags['defeated_warden_tidal'];
      return { ok, hint: ok ? '' : 'Defeat Warden Coral first.' };
    }
    return { ok: true, hint: '' };
  }

  private caveWarpAtPlayer(): WarpDef | null {
    if (!this.state || !this.world) return null;
    const map = this.world.map;
    let best: WarpDef | null = null;
    let bestD = 1.3;
    for (const w of map.warps) {
      if (!map.cave && !getMap(w.to).cave) continue;
      const d = Math.hypot(w.x + 0.5 - this.state.px, w.z + 0.5 - this.state.pz);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best;
  }

  private caveWarpPrompt(warp: WarpDef): string {
    const dest = getMap(warp.to);
    const label = i18nT(warp.label || dest.name);
    return this.world?.map.cave && !dest.cave
      ? i18nT('[E] Exit to {name}', { name: label })
      : i18nT('[E] Enter {name}', { name: label });
  }

  private tryInteract(): void {
    if (this.mode !== 'world' || !this.state) return;
    const caveWarp = this.caveWarpAtPlayer();
    if (caveWarp) {
      if (this.warpLock <= 0) this.doWarp(caveWarp);
      return;
    }
    const t = this.findTarget();
    if (!t) {
      if (this.rideBike) this.dismountBike();
      return;
    }
    void this.interact(t);
  }

  private async interact(t: Target): Promise<void> {
    const s = this.state;
    if (!s) return;
    if (t.type === 'npc') this.world?.faceNpc(t.npc.id, s.px, s.pz);
    if (t.type === 'hidden') {
      const h = t.item;
      const flag = `item_${s.map}_${h.x}_${h.z}`;
      if (s.flags[flag]) return;
      s.flags[flag] = true;
      this.audio.sfx.itemFound();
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
      } else if (h.item === 'evostone') {
        s.bag.evostone += h.amount;
        label = 'Evolution Stone';
      } else if (h.item === 'band') {
        s.bag.band += h.amount;
        label = 'Power Band';
      } else if (h.item === 'shell') {
        s.bag.shell += h.amount;
        label = 'Guard Shell';
      } else {
        s.bag.potion += h.amount;
        label = `${h.amount} Potion${h.amount > 1 ? 's' : ''}`;
      }
      this.world?.removeHidden(h.x, h.z);
      if (s.stats) s.stats.hidden += 1;
      this.showEmote('!');
      this.overlays.showToast(i18nT('Found {item}!', { item: i18nT(label) }));
      this.checkMedals(s);
      this.overlays.updateHud(s);
      return;
    }
    if (t.type === 'garden') {
      await this.interactGarden(t.plot);
      return;
    }
    if (t.type === 'bike') {
      this.mountBike();
      return;
    }
    if (t.type === 'prop') {
      await this.interactProp(t.prop);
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
    let lines = alreadyGifted ? [i18nT('You already picked up your Puki Orbs. Good luck out there!')] : npc.dialog;
    const wasDefeated = !!s.flags[defeatedFlag];
    if (npc.team && wasDefeated) lines = [...(npc.dialogAfter ?? [i18nT('That was a great battle!')]), i18nT('Rematch? My team trained hard for you!')];
    if (npc.kind === 'tower') lines = [i18nT('Welcome to Palmwind Battle Tower!'), i18nT('Endless mode — win as many battles in a row as you can. Boss every 5 rounds. Best streak: {best}.', { best: s.towerBest ?? 0 }), i18nT('Local board: {board}.', { board: loadTowerBoard().map((e) => `${e.streak} (${e.date})`).join(', ') || 'empty' })];
    if (npc.kind === 'breed') {
      if (s.daycare) {
        if (s.daycare.steps >= DAYCARE_STEPS) lines = [i18nT('Your egg is wiggling! Ready to hatch?')];
        else lines = [i18nT('Your two Pukimon are bonding nicely. Keep walking ({steps}/{max}).', { steps: s.daycare.steps, max: DAYCARE_STEPS })];
      } else lines = npc.dialog;
    }
    if (npc.kind === 'legend') {
      const spId = npc.legendSpecies ?? '';
      const spName = SPECIES[spId]?.name ?? 'Guardian';
      if (s.flags['legend_' + spId]) lines = [i18nT('The shrine rests quietly. {mon} has found its home with you.', { mon: spName })];
      else {
        const req = this.legendReq(s, npc.id);
        lines = req.ok ? [i18nT('The shrine hums with power...'), i18nT('Guardian {mon} appears! Weaken it and catch it to seal the bond.', { mon: spName })] : [req.hint];
      }
    }
    await this.overlays.showDialog(npc.name, lines);
    if (npc.kind === 'clock') {
      this.openClock();
      return;
    }
    if (npc.kind === 'tower') {
      this.mode = 'world';
      await this.runTower();
      return;
    }
    if (npc.kind === 'breed') {
      this.keys.clear();
      if (s.daycare) {
        if (s.daycare.steps >= DAYCARE_STEPS) {
          const child = hatchDaycare(s);
          if (child) {
            if (s.party.length < 6) s.party.push(child); else { s.box.push(child); this.overlays.showToast(i18nT('Sent to Box ({n}).', { n: s.box.length })); }
            s.flags['hatched_egg'] = true;
            s.dex = s.dex ?? {};
            if (s.dex[child.species] !== 'caught') s.dex[child.species] = 'caught';
            this.audio.sfx.evolution();
            this.overlays.confetti();
            this.overlays.showToast(i18nT('The egg hatched into {mon}!', { mon: `${child.shiny ? '★ ' : ''}${pukiName(child)}` }));
            this.checkMedals(s);
            this.overlays.updateHud(s);
            this.updateFollower(true);
            this.persist(s);
          }
        } else {
          this.overlays.showToast(i18nT('Egg progress: {steps}/{max} steps.', { steps: s.daycare.steps, max: DAYCARE_STEPS }));
        }
      } else {
        const i1 = await this.overlays.choosePartyMember(s.party);
        if (i1 !== null) {
          const i2 = await this.overlays.choosePartyMember(s.party, s.party[i1].uid);
          if (i2 !== null) {
            s.daycare = { a: s.party[i1].uid, b: s.party[i2].uid, steps: 0 };
            this.audio.sfx.confirm();
            this.overlays.showToast(i18nT('{a} and {b} are spending time together! Walk to hatch an egg.', { a: pukiName(s.party[i1]), b: pukiName(s.party[i2]) }));
            this.persist(s);
          }
        }
      }
      this.overlays.updateHud(s);
      this.mode = 'world';
      return;
    }
    if (npc.kind === 'relearner') {
      this.keys.clear();
      const idx = await this.overlays.choosePartyMember(s.party);
      if (idx === null) { this.mode = 'world'; return; }
      const p = s.party[idx];
      const opts = relearnOptions(p);
      if (!opts.length) { this.overlays.showToast(i18nT('{name} has no moves to relearn.', { name: pukiName(p) })); this.mode = 'world'; return; }
      if (s.coins < RELEARN_COST) { this.overlays.showToast(i18nT('Need {n} coins for a lesson.', { n: RELEARN_COST })); this.mode = 'world'; return; }
      const mv = await this.overlays.chooseRelearnMove(p, opts);
      if (!mv) { this.mode = 'world'; return; }
      let replaceIdx: number | undefined;
      if (p.moves.length >= 4) {
        const r = await this.overlays.chooseReplaceMove(p, mv);
        if (r === null) { this.mode = 'world'; return; }
        replaceIdx = r;
      }
      learnMove(p, mv, replaceIdx);
      s.coins -= RELEARN_COST;
      this.audio.sfx.confirm();
      this.overlays.showToast(i18nT('{name} relearned {move}!', { name: pukiName(p), move: MOVES[mv].name }));
      this.overlays.updateHud(s);
      this.persist(s);
      this.mode = 'world';
      return;
    }
    if (npc.kind === 'legend') {
      this.mode = 'world';
      const spId = npc.legendSpecies ?? '';
      if (!spId || !SPECIES[spId] || s.flags['legend_' + spId]) return;
      const req = this.legendReq(s, npc.id);
      if (!req.ok) { this.overlays.showToast(req.hint); return; }
      const enemy = createPuki(spId, 30, false);
      const res = await this.startBattle(undefined, enemy);
      if (!res.blackout && s.dex?.[spId] === 'caught') {
        s.flags['legend_' + spId] = true;
        this.audio.sfx.confirm();
        this.overlays.confetti();
        this.overlays.showToast(i18nT('{mon} joined your cause!', { mon: SPECIES[spId].name }));
        this.checkMedals(s);
        this.persist(s);
      } else if (!res.blackout) {
        this.overlays.showToast(i18nT('{mon} slipped back into the shrine. Weaken and catch it!', { mon: SPECIES[spId].name }));
      }
      return;
    }
    if (npc.kind === 'minigame') {
      await this.playDailyMinigame();
      return;
    }
    if (npc.kind === 'quest') {
      const claimed = claimQuests(s);
      if (claimed.length) {
        await this.overlays.showDialog('Quest Clerk Rani', claimed.map((c) => i18nT('{title} complete! Received {reward}.', { title: i18nT(c.title), reward: c.reward })));
        this.audio.sfx.confirm();
        this.overlays.showToast(i18nT('Claimed {n} quest reward(s)!', { n: claimed.length }));
        this.overlays.confetti();
        this.checkMedals(s);
      } else {
        const next = QUESTS.find((q) => !s.flags[`quest_${q.id}`]);
        await this.overlays.showDialog('Quest Clerk Rani', next
          ? [i18nT('Next up: {title} — {desc}', { title: i18nT(next.title), desc: i18nT(next.desc) }), i18nT('Reward: {reward}.', { reward: rewardText(next.reward) })]
          : [i18nT('All side quests complete! You are a true Palmwind legend.')]);
      }
      this.overlays.updateHud(s);
      this.persist(s);
      this.mode = 'world';
      return;
    }
    if (npc.team) {
      this.mode = 'world';
      if (!wasDefeated) await this.startBattle(npc);
      else await this.startBattle(npc, undefined, (s.rematches?.[npc.id] ?? 0) + 1);
      return;
    }
    if (npc.kind === 'shop') {
      this.mode = 'menu';
      this.overlays.showShop(
        s,
        (item: ShopItemId) => {
          const price = shopPrice(item);
          if (s.coins < price) return;
          if (item === 'bike' && s.flags['has_bike']) return;
          s.coins -= price;
          if (item === 'orb') s.bag.orb += 1;
          else if (item === 'greatorb') s.bag.greatorb += 1;
          else if (item === 'potion') s.bag.potion += 1;
          else if (item === 'berry') s.bag.berry += 1;
          else if (item === 'band') s.bag.band += 1;
          else if (item === 'shell') s.bag.shell += 1;
          else if (item === 'bike') {
            s.flags['has_bike'] = true;
            if (!s.bikePark) s.bikePark = { ...HOME_BIKE_PARK };
          }
          else if (item === 'worldmap') s.flags['has_worldmap'] = true;
          else if (item === 'returncharm') s.returnCharges = (s.returnCharges ?? 0) + RETURN_CHARM_USES;
          const labels: Record<ShopItemId, string> = { orb: 'Puki Orb', greatorb: 'Great Orb', potion: 'Potion', berry: 'Berry', band: 'Power Band', shell: 'Guard Shell', bike: 'Puki Bike', worldmap: 'World Map', returncharm: 'Return Charm' };
          const label = labels[item];
          this.audio.sfx.buy();
          this.overlays.showToast(i18nT('Bought 1 {item}!', { item: i18nT(label) }));
          if (item === 'bike') this.overlays.showToast(i18nT('Puki Bike parked beside your Home!'));
          if (item === 'worldmap') this.overlays.showToast(i18nT('Fast Travel unlocked! Open the map with TAB.'));
          if (item === 'returncharm') this.overlays.showToast(i18nT('Return Charm ready! Use it from the TAB map.'));
          this.overlays.updateHud(s);
          this.syncParkedBike();
          this.persist(s);
        },
        () => this.closeMenu(),
      );
      return;
    }
    if (npc.kind === 'heal') {
      healParty(s);
      this.audio.sfx.heal();
      this.overlays.showToast('Your Pukimon are fully healed!');
      this.persist(s);
    } else if (npc.kind === 'gift' && npc.giftFlag && !s.flags[npc.giftFlag]) {
      s.flags[npc.giftFlag] = true;
      s.bag.orb += 5;
      this.audio.sfx.confirm();
      this.overlays.showToast('Received 5 Puki Orbs!');
    }
    this.overlays.updateHud(s);
    this.mode = 'world';
  }

  private handleGamepad(pad: PadSnapshot, dt: number): void {
    if (this.mode === 'world') {
      if (pad.camX !== 0) this.camYaw -= pad.camX * 2.4 * dt;
      if (pad.camY !== 0) this.camPitch = Math.min(1.15, Math.max(0.22, this.camPitch + pad.camY * 1.6 * dt));
      if (pad.actions.has('confirm')) this.tryInteract();
      else if (pad.actions.has('back')) this.openBag();
      else if (pad.actions.has('special')) void this.startFishing();
      else if (pad.actions.has('hint')) this.toggleHint();
      else if (pad.actions.has('pet')) this.setPetHidden(!this.petHidden);
      else if (pad.actions.has('journal')) this.openJournal();
      else if (pad.actions.has('map')) this.openMap();
      else if (pad.actions.has('menu')) this.openMenu();
      return;
    }
    if (this.mode === 'dialog') {
      if (pad.actions.has('confirm') || pad.actions.has('special')) padAdvance();
      return;
    }
    if (this.mode === 'fishing') {
      if (pad.actions.has('confirm') || pad.actions.has('special')) padAdvance();
      return;
    }
    if (this.mode === 'transition') return;
    for (const dir of pad.uiEdges) {
      if ((dir === 'left' || dir === 'right') && adjustFocused(dir === 'left' ? -1 : 1)) continue;
      moveFocus(dir);
    }
    if (pad.actions.has('confirm')) {
      if (!activateFocused() && this.mode === 'battle') padAdvance();
    } else if (pad.actions.has('special')) {
      if (this.mode === 'battle') padAdvance();
    } else if (pad.actions.has('back')) {
      clickBack();
    } else if (pad.actions.has('menu')) {
      if (this.mode === 'menu') this.closeMenu();
    }
    ensureGamepadFocus();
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
    fwd += this.touchMove.y + (this.padSnap?.moveY ?? 0);
    strafe += this.touchMove.x + (this.padSnap?.moveX ?? 0);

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

    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchRun;
    const riding = this.rideBike && !!s.flags['has_bike'];
    const speed = riding ? (running ? 8.8 : 6.6) : running ? 6.2 : 4.2;
    let moved = 0;
    if (mx !== 0 || mz !== 0) {
      const dx = mx * speed * dt;
      const dz = mz * speed * dt;
      const nx = s.px + dx;
      if (canStand(map, nx, s.pz) && !this.blockedByNpc(map, nx, s.pz) && !this.blockedByProp(map, nx, s.pz)) { s.px = nx; moved += Math.abs(dx); }
      const nz = s.pz + dz;
      if (canStand(map, s.px, nz) && !this.blockedByNpc(map, s.px, nz) && !this.blockedByProp(map, s.px, nz)) { s.pz = nz; moved += Math.abs(dz); }
      this.player.rotation.y = Math.atan2(mx, mz);
      this.walkT += dt * speed * 1.6;
      if (riding) {
        this.pedalT += dt * speed * 1.9;
        const ped = Math.sin(this.pedalT);
        this.legs[0].rotation.x = -0.95 + ped * 0.55;
        this.legs[1].rotation.x = -0.95 - ped * 0.55;
        this.arms[0].rotation.x = -1.05;
        this.arms[1].rotation.x = -1.05;
        this.arms[0].rotation.z = 0.08;
        this.arms[1].rotation.z = -0.08;
        this.player.rotation.x = running ? 0.1 : 0.05;
      } else {
        const sw = Math.sin(this.walkT);
        const amp = running ? 1.15 : 0.75;
        this.legs[0].rotation.x = sw * 0.7 * amp;
        this.legs[1].rotation.x = -sw * 0.7 * amp;
        this.arms[0].rotation.x = -sw * 0.55 * amp;
        this.arms[1].rotation.x = sw * 0.55 * amp;
        this.arms[0].rotation.z = 0;
        this.arms[1].rotation.z = 0;
        this.player.rotation.x = running ? 0.07 : 0.02;
      }
    } else if (riding) {
      const ped = Math.sin(this.pedalT);
      this.legs[0].rotation.x = -0.95 + ped * 0.12;
      this.legs[1].rotation.x = -0.95 - ped * 0.12;
      this.arms[0].rotation.x = -1.05;
      this.arms[1].rotation.x = -1.05;
      this.player.rotation.x *= Math.exp(-dt * 12);
    } else {
      const damp = Math.exp(-dt * 12);
      for (const limb of [...this.legs, ...this.arms]) limb.rotation.x *= damp;
      this.player.rotation.x *= damp;
      const idle = Math.sin(this.clock.elapsedTime * 2) * 0.035;
      this.arms[0].rotation.z = 0.05 + idle;
      this.arms[1].rotation.z = -0.05 - idle;
    }
    this.fovTarget = riding && moved > 0 ? (running ? 62 : 58) : running && moved > 0 ? 56 : 52;

    const footBob = moved > 0 ? Math.abs(Math.sin(this.walkT)) * (running ? 0.07 : 0.04) : 0;
    this.player.position.set(s.px, riding ? this.player.position.y : footBob, s.pz);
    this.updateBike(dt, moved, speed);
    if (moved > 0) {
      this.footAccum += moved;
      const dustGap = riding ? 0.22 : 0.34;
      if (this.footAccum > dustGap) {
        this.footAccum = 0;
        this.spawnDust(s.px, s.pz, map.region === 'frostpeak' ? 0xeaf6ff : map.region === 'tidal' ? 0xf0dfb8 : map.region === 'ember' ? 0x7a6a5c : 0xc9b98a, riding ? 1.7 : 1);
      }
    }

    this.dayTime = (this.dayTime + dt / 240) % 1;
    s.timeOfDay = this.dayTime;
    this.tickClock(s);
    this.updateFollower();
    this.updateFollowerFrame(dt);
    if (moved > 0) {
      this.friendshipSteps += moved;
      const lead = s.party[0];
      if (lead && this.friendshipSteps >= 120) {
        this.friendshipSteps = 0;
        lead.friendship = Math.min(255, (lead.friendship ?? 70) + 1);
      }
      if (advanceDaycare(s, moved)) {
        this.overlays.showToast('An egg is ready! Visit Breeder Nia at Home.');
      }
    }

    for (const plot of map.garden ?? []) {
      const g = s.garden?.[`${plot.x},${plot.z}`];
      if (g && g.stage === 2 && Date.now() >= g.readyAt) {
        g.stage = 3;
        this.world.updateGarden(plot.x, plot.z, 3);
      }
    }

    const tx = Math.floor(s.px);
    const tz = Math.floor(s.pz);
    s.camYaw = this.camYaw;
    const warp = map.warps.find((w) => w.x === tx && w.z === tz);
    const gatedWarp = this.warpLock <= 0 ? this.caveWarpAtPlayer() : null;
    if (warp && !gatedWarp) {
      this.doWarp(warp);
      return;
    }

    this.encounterCooldown = Math.max(0, this.encounterCooldown - dt);
    this.warpLock = Math.max(0, this.warpLock - dt);
    this.sightCooldown = Math.max(0, this.sightCooldown - dt);
    if (this.sightCooldown <= 0) {
      for (const npc of map.npcs) {
        if (!npc.team || s.flags['defeated_' + npc.id]) continue;
        const pos = this.world?.npcPos(npc.id) ?? { x: npc.x + 0.5, z: npc.z + 0.5 };
        if (Math.hypot(pos.x - s.px, pos.z - s.pz) < 4.2) {
          this.sightCooldown = 4;
          this.showEmote('!', 900);
          this.audio.sfx.boing();
          this.overlays.showToast(i18nT('{name} spotted you!', { name: i18nT(npc.name) }));
          void this.startBattle(npc);
          return;
        }
      }
    }
    if (moved > 0 && this.encounterCooldown <= 0 && mapHasEncounters(map.id)) {
      const ch = map.rows[tz]?.[tx];
      if (ch === ',') {
        this.stepAccum += moved;
        if (this.stepAccum >= 0.55) {
          this.stepAccum = 0;
          if (Math.random() < (riding ? 0.09 : 0.14)) {
            void this.startBattle();
            return;
          }
        }
      }
    }

    // Interaction prompt: refreshed at 10 Hz (or immediately when the player moved more than 0.1 tile).
    this.promptTimer -= dt;
    const farFromProbe = Math.abs(s.px - this.promptX) + Math.abs(s.pz - this.promptZ) > 0.1;
    if (this.promptTimer > 0 && !farFromProbe) {
      // nothing to do: the prompt text cannot change while standing still (except a ripening plot).
    } else if (gatedWarp) {
      this.promptTimer = 0.1;
      this.promptX = s.px;
      this.promptZ = s.pz;
      this.overlays.setPrompt(this.caveWarpPrompt(gatedWarp));
    } else {
      this.promptTimer = 0.1;
      this.promptX = s.px;
      this.promptZ = s.pz;
      const t = this.findTarget();
      if (t) {
        const text = t.type === 'npc'
          ? i18nT('[E] Talk to {name}', { name: t.npc.name })
          : t.type === 'sign'
            ? i18nT('[E] Read sign')
            : t.type === 'hidden'
              ? i18nT('[E] Inspect sparkle')
              : t.type === 'prop'
                ? this.propPrompt(t.prop)
                : t.type === 'bike'
                  ? i18nT('[E] Ride Puki Bike')
                  : this.gardenPrompt(t.plot.x, t.plot.z);
        this.overlays.setPrompt(text);
      } else if (riding) {
        this.overlays.setPrompt(i18nT('[E] Park bike'));
      } else if (this.nearWater()) {
        this.overlays.setPrompt(i18nT('[F] Fish'));
      } else {
        this.overlays.setPrompt(null);
      }
    }

    this.emoteCooldown = Math.max(0, this.emoteCooldown - dt);
    if (moved === 0 && this.emoteCooldown <= 0) {
      const pool = ['!', '?', '♪', '♥', 'zZ', '...'];
      this.showEmote(pool[Math.floor(Math.random() * pool.length)], 1600);
      this.emoteCooldown = 10 + Math.random() * 10;
    }
    this.updateCamera(dt);
    this.updateEmotePosition();
  }

  private blockedByNpc(map: ReturnType<typeof getMap>, x: number, z: number): boolean {
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    if (map.warps.some((w) => w.x === tx && w.z === tz)) return false;
    for (const npc of map.npcs) {
      if (Math.abs(npc.x - x) > 4 || Math.abs(npc.z - z) > 4) continue; // wander box is < 3 tiles
      const pos = this.world?.npcPos(npc.id) ?? { x: npc.x + 0.5, z: npc.z + 0.5 };
      const dx = pos.x - x;
      const dz = pos.z - z;
      if (dx * dx + dz * dz < 0.55 * 0.55) return true;
    }
    return false;
  }

  private blockedByProp(map: ReturnType<typeof getMap>, x: number, z: number): boolean {
    for (const prop of map.props ?? []) {
      if (Math.hypot(prop.x + 0.5 - x, prop.z + 0.5 - z) < 0.62) return true;
    }
    return false;
  }

  /** Refreshes the HUD clock each game-minute and rings the alarm clock on the hour. */
  private tickClock(s: GameState): void {
    const mins = Math.floor(clockHour(this.dayTime) * 60) % 1440;
    if (mins === this.lastClockMin) return;
    const hour = Math.floor(mins / 60);
    const prevHour = this.lastClockHour;
    this.lastClockMin = mins;
    this.lastClockHour = hour;
    this.overlays.updateClock(s.dayCount ?? 1, this.dayTime);
    // Sky colours, sun/hemi intensity and lamp emissive only shift once per game minute (1.7 s).
    if (this.dayApplied !== mins) {
      this.applyEnvironment(false);
      if (this.world?.map.id === 'town') this.world.setClock(this.dayTime);
    }
    if (prevHour >= 0 && hour !== prevHour && s.alarm !== null && s.alarm !== undefined && s.alarm === hour) {
      this.overlays.showToast(i18nT('Alarm! It is {time}.', { time: formatClock(this.dayTime) }));
      this.audio.sfx.confirm();
      this.showEmote('!');
    }
  }

  private npcMarker(npc: NpcDef): string | undefined {
    const s = this.state;
    if (!s) return undefined;
    if (npc.kind === 'quest') return QUESTS.some((q) => q.done(s) && !s.flags[`quest_${q.id}`]) ? '!' : '?';
    if (npc.kind === 'gift' && npc.giftFlag && !s.flags[npc.giftFlag]) return '!';
    if (npc.kind === 'breed' && s.daycare && s.daycare.steps >= DAYCARE_STEPS) return '!';
    if (npc.team && !s.flags['defeated_' + npc.id]) return '!';
    return undefined;
  }

  private updateNpcTags(): void {
    const s = this.state;
    const w = this.world;
    if (!s || !w) { this.overlays.setNpcTags([]); return; }
    const tags: { name: string; x: number; y: number; marker?: string }[] = [];
    const v = Game.PROJ_V;
    for (const npc of w.map.npcs) {
      const pos = w.npcPos(npc.id);
      const nx = pos.x - s.px;
      const nz = pos.z - s.pz;
      if (nx * nx + nz * nz > 4.8 * 4.8) continue;
      v.set(pos.x, 2.15, pos.z).project(this.camera);
      if (v.z > 1 || v.z < -1) continue;
      const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
      if (sx < -100 || sx > window.innerWidth + 100 || sy < -60 || sy > window.innerHeight + 60) continue;
      tags.push({ name: i18nT(npc.name), x: sx, y: sy, marker: this.npcMarker(npc) });
    }
    this.overlays.setNpcTags(tags);
  }

  private doWarp(warp: WarpDef): void {
    const s = this.state;
    if (!s) return;
    const keepRide = this.rideBike && this.canRideInto(warp.to);
    if (this.rideBike && !keepRide) this.dismountBike(true, false);
    this.keys.clear();
    this.overlays.setPrompt(null);
    const fromRegion = getMap(s.map).region;
    const dest = getMap(warp.to);
    if (dest.region !== fromRegion) {
      void this.transitionToRegion(warp);
      return;
    }
    this.enterWorld(warp.to, warp.toX + 0.5, warp.toZ + 0.5, keepRide);
    this.warpLock = 0.8;
    if (warp.label) this.overlays.showToast(warp.label);
  }

  private async transitionToRegion(warp: WarpDef): Promise<void> {
    const s = this.state;
    if (!s) return;
    const keepRide = this.rideBike && this.canRideInto(warp.to);
    if (this.rideBike && !keepRide) this.dismountBike(true, false);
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

    this.releaseWorld();
    const start = performance.now();
    const { world: w, cached } = this.acquireWorld(warp.to);
    if (!cached) await w.buildAsync((p) => this.cinematics.setProgress(p * 0.9));
    else this.cinematics.setProgress(0.9);
    const elapsed = performance.now() - start;
    if (elapsed < 1200) await new Promise<void>((r) => window.setTimeout(r, 1200 - elapsed));
    this.cinematics.setProgress(1);
    await new Promise<void>((r) => window.setTimeout(r, 140));

    this.attachWorld(w);
    if (!cached) this.cacheWorld(w);
    s.map = warp.to;
    s.px = warp.toX + 0.5;
    s.pz = warp.toZ + 0.5;
    s.flags['visited_' + dest.region] = true;
    s.flags['visited_map_' + warp.to] = true;
    if (keepRide) {
      if (this.bike.parent !== this.player) {
        this.worldScene.remove(this.bike);
        this.player.add(this.bike);
      }
      this.bike.visible = true;
      this.bike.position.set(0, -0.16, 0.02);
      this.bike.rotation.set(0, 0, 0);
    }
    this.player.position.set(s.px, keepRide ? 0.16 : 0, s.pz);
    this.player.visible = true;
    this.syncParkedBike();
    this.applyEnvironment();
    this.snapCamera();
    this.weather.setTheme(dest.region, s.weather ?? 'auto');
    this.audio.startMusic(dest.region as 'palmwind' | 'mosswood' | 'ember' | 'tidal');
    this.cinematics.hideLoading();
    await this.cinematics.titleCard(region.name, region.tagline, 1500);
    await this.cinematics.fadeFromBlack();

    this.mode = 'world';
    this.walkT = 0;
    this.stepAccum = 0;
    this.encounterCooldown = 1.5;
    this.warpLock = 0.8;
    this.createHud();
    this.overlays.updateHud(s);
    this.overlays.showToast(dest.name);
    this.syncParkedBike();
    this.updateFollower(true);
    this.persist(s);
  }

  private updateCamera(dt: number): void {
    const { pos, target } = this.cameraGoal();
    const k = 1 - Math.exp(-dt * 10);
    this.camera.position.lerp(pos, k);
    this.camera.lookAt(target);
    const wantFov = this.a11y.reduceMotion ? 52 : this.fovTarget;
    if (Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  private shake(amount: number): void {
    if (!this.a11y.reduceMotion) this.battleScene.cameraShake(amount);
  }

  private async startBattle(npc?: NpcDef, forcedEnemy?: PukiInst, rematch = 0): Promise<{ blackout: boolean }> {
    const s = this.state;
    if (!s || !this.world) return { blackout: false };
    if (!npc && this.mode !== 'world') return { blackout: false };
    const mapId = this.world.map.id;
    if (!npc && !forcedEnemy && !mapHasEncounters(mapId)) return { blackout: false };
    const activeIdx = firstAliveIndex(s.party);
    if (activeIdx < 0) return { blackout: false };
    if (this.rideBike) this.dismountBike(true, false);
    this.mode = 'battle';
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.dragging = false;
    if (this.follower) this.follower.visible = false;
    this.overlays.setPrompt(null);
    this.overlays.hideHud();
    this.audio.sfx.encounter();
    this.pad.rumble(0.35, 0.25, 120);
    this.audio.startMusic('battle');

    let enemy: PukiInst;
    let team: PukiInst[] | null = null;
    if (npc?.team) {
      team = npc.team.map((m) => {
        const t = createPuki(m.species, Math.min(45, m.level + rematch * 2));
        if (rematch > 0 || npc.id.startsWith('tower_')) teachLearnedMoves(t);
        return t;
      });
      for (const t of team) { ensurePuki(t); resetStages(t); }
      if (team[0] && (rematch > 0 || npc.id.startsWith('tower_'))) team[0].held = npc.id.startsWith('tower_') && isTowerBoss(rematch) ? 'band' : rematch > 0 ? 'shell' : 'band';
      enemy = team[0];
    } else if (forcedEnemy) {
      enemy = forcedEnemy;
      ensurePuki(enemy);
      resetStages(enemy);
      s.dex = s.dex ?? {};
      if (s.dex[enemy.species] !== 'caught') s.dex[enemy.species] = 'seen';
    } else {
      enemy = makeWild(mapId, Math.random, this.isNight());
      ensurePuki(enemy);
      resetStages(enemy);
      s.dex = s.dex ?? {};
      if (s.dex[enemy.species] !== 'caught') s.dex[enemy.species] = 'seen';
    }
    for (const m of s.party) ensurePuki(m);
    const p = s.party[activeIdx];
    resetStages(p);
    const bw = battleWeatherForMap(mapId);
    const curMap = this.world.map;
    this.battleScene.setArena(curMap.region, !!curMap.cave);
    this.battleScene.setWeather(bw.weather);
    this.battleScene.setReduceMotion(this.a11y.reduceMotion);
    this.battleScene.setFast(this.fast);
    this.battleScene.setTrainerBattle(!!npc?.team);
    this.battleUI.show();
    this.battleUI.setWeather(bw.weather === 'clear' ? null : bw.weather.toUpperCase());
    this.battleUI.setInfo('enemy', enemy);
    this.battleUI.setInfo('player', p);
    this.battleScene.setCombatants(p.species, enemy.species, !!p.shiny, !!enemy.shiny, p.uid, enemy.uid);
    const wardenBattle = !!npc?.id.startsWith('warden_');
    const towerBattle = !!npc?.id.startsWith('tower_');
    this.battleUI.banner(
      rematch > 0 ? (wardenBattle ? 'WARDEN REMATCH' : 'REMATCH') : wardenBattle ? 'WARDEN BATTLE' : towerBattle ? 'BATTLE TOWER' : npc?.team ? 'TRAINER BATTLE' : 'WILD PUKIMON',
      npc?.name ?? `${enemy.shiny ? '★ ' : ''}${SPECIES[enemy.species].name}`,
    );
    if (wardenBattle) {
      this.battleScene.cinematic('warden', 0.9);
      await sleep(700);
    }

    const res = await this.runBattle(enemy, activeIdx, {
      trainerName: npc?.name,
      team,
      weather: bw.weather,
      weatherLabel: bw.label,
      rematch,
      boss: !!npc?.id.startsWith('tower_') && isTowerBoss(rematch),
    });
    this.battleUI.hide();
    this.checkMedals(s);

    if (res.blackout) {
      this.audio.sfx.sadTrombone();
      if (s.flags['has_bike']) s.bikePark = { ...HOME_BIKE_PARK };
      this.enterWorld('center', 5.5, 6.5);
      this.overlays.showToast('Your Pukimon were healed.');
    } else {
      if (npc) {
        const firstWin = !s.flags['defeated_' + npc.id];
        s.flags['defeated_' + npc.id] = true;
        if (rematch > 0) {
          s.rematches = s.rematches ?? {};
          s.rematches[npc.id] = rematch;
        }
        if (npc.reward) {
          const mult = rematch > 0 ? Math.min(REMATCH_COIN_CAP, rematch + 1) : 1;
          const orbs = firstWin ? (npc.reward.orb ?? 0) : Math.max(1, Math.floor((npc.reward.orb ?? 0) * 0.5));
          const potions = firstWin ? (npc.reward.potion ?? 0) : Math.max(0, Math.floor((npc.reward.potion ?? 0) * 0.5));
          const coins = (npc.reward.coins ?? 0) * mult;
          s.bag.orb += orbs;
          s.bag.potion += potions;
          s.coins += coins;
          const parts: string[] = [];
          if (orbs) parts.push(`${orbs} Puki Orb${orbs > 1 ? 's' : ''}`);
          if (potions) parts.push(`${potions} Potion${potions > 1 ? 's' : ''}`);
          if (coins) parts.push(`${coins} coins`);
          if (parts.length) this.overlays.showToast(i18nT('Received {items}!', { items: parts.join(', ') }));
        }
      }
      for (const m of s.party) {
        if (m.hp > 0) m.friendship = Math.min(255, (m.friendship ?? 70) + 2);
      }
      this.mode = 'world';
      this.encounterCooldown = 1.8;
      this.sightCooldown = 4;
      this.createHud();
      this.overlays.updateHud(s);
      this.overlays.setPrompt(null);
      this.audio.startMusic(this.worldMusicTheme());
      this.updateFollower(true);
      this.showEmote('♪');
    }
    this.persist(s);
    return { blackout: res.blackout };
  }

  private async runTower(): Promise<void> {
    const s = this.state;
    if (!s) return;
    let streak = 0;
    while (true) {
      const boss = isTowerBoss(streak);
      const npc: NpcDef = {
        id: `tower_${streak}`,
        name: boss ? `Tower Boss ${Math.floor(streak / 5) + 1}` : `Tower Challenger ${streak + 1}`,
        x: 0,
        z: 0,
        color: boss ? 0xff3d6a : 0xff6a3d,
        dialog: [],
        team: towerTeam(streak, s.towerBest ?? 0),
      };
      const res = await this.startBattle(npc);
      if (res.blackout) {
        recordTowerStreak(streak);
        this.overlays.showToast(i18nT('Tower run ended at {n} win(s).', { n: streak }));
        this.overlays.updateHud(s);
        return;
      }
      streak += 1;
      s.towerBest = Math.max(s.towerBest ?? 0, streak);
      recordTowerStreak(streak);
      const rw = towerReward(streak);
      s.coins += rw.coins;
      s.bag.orb += rw.orbs;
      s.bag.evostone += rw.evostone;
      this.overlays.showToast(i18nT('{kind} {n} cleared! +{coins} coins, {orbs} Puki Orbs{stone}!', { kind: i18nT(boss ? 'Boss' : 'Round'), n: streak, coins: rw.coins, orbs: rw.orbs, stone: rw.evostone ? i18nT(', Evolution Stone') : '' }));
      if (boss) { this.overlays.confetti(); this.audio.sfx.confirm(); }
      this.checkMedals(s);
      this.overlays.updateHud(s);
      this.persist(s);
      const nextLevel = towerTeam(streak, s.towerBest ?? 0)[0]?.level ?? 1;
      this.mode = 'dialog';
      const keep = await this.overlays.askConfirm(i18nT('Battle Tower'), i18nT('Streak: {streak}. Next: {next} (Lv.{lv}). Continue?', { streak, next: isTowerBoss(streak) ? i18nT('BOSS') : i18nT('Challenger'), lv: nextLevel }), i18nT('Continue'), i18nT('Cash out'));
      this.mode = 'world';
      if (!keep) {
        this.overlays.showToast(i18nT('Cashed out at {n} win(s)! Best: {best}.', { n: streak, best: s.towerBest }));
        return;
      }
    }
  }

  private async handleLevelMoves(p: PukiInst, level: number): Promise<void> {
    for (const id of movesAtLevel(p.species, level)) {
      if (p.moves.includes(id)) continue;
      const move = MOVES[id];
      if (!move) continue;
      ensurePuki(p);
      if (p.moves.length < 4) {
        learnMove(p, id);
        this.audio.sfx.confirm();
        await this.battleUI.message(`${SPECIES[p.species].name} learned ${move.name}!`);
      } else {
        const idx = await this.overlays.chooseReplaceMove(p, id);
        if (idx === null) {
          await this.battleUI.message(`${SPECIES[p.species].name} did not learn ${move.name}.`);
        } else {
          learnMove(p, id, idx);
          this.audio.sfx.confirm();
          await this.battleUI.message(`${SPECIES[p.species].name} learned ${move.name}!`);
        }
      }
    }
  }

  private async runBattle(
    enemy: PukiInst,
    startIdx: number,
    opts: { trainerName?: string; team?: PukiInst[] | null; weather?: BattleWeather; weatherLabel?: string; rematch?: number; boss?: boolean } = {},
  ): Promise<{ blackout: boolean }> {
    const weather: BattleWeather = opts.weather ?? 'clear';
    const s = this.state!;
    const bui = this.battleUI;
    const bs = this.battleScene;
    let curIdx = startIdx;
    let p = s.party[curIdx];
    ensurePuki(p);
    ensurePuki(enemy);
    for (const m of s.party) ensurePuki(m);
    resetStages(p);
    resetStages(enemy);
    let blackout = false;
    let enemySwitchCooldown = 0;
    let trainerPotions = 0;
    const trainerName = opts.trainerName;
    const isTrainer = !!trainerName;
    trainerPotions = isTrainer ? (opts.boss ? 2 : (opts.rematch ?? 0) > 0 || (trainerName ?? '').includes('Warden') ? 1 : 1) : 0;
    const team = opts.team ?? null;
    const enemyName = () => pukiName(enemy);
    const pName = () => pukiName(p);
    const enemyLabel = () => (isTrainer ? enemyName() : `Wild ${enemyName()}`);
    const statusVerb = (st: StatusKind) => st === 'burn' ? 'burned' : st === 'poison' ? 'poisoned' : st === 'para' ? 'paralyzed' : 'put to sleep';
    const statusHurt = (st: StatusKind) => st === 'burn' ? 'burn' : st === 'poison' ? 'poison' : 'status';
    const markDex = (species: string, state: 'seen' | 'caught') => {
      s.dex = s.dex ?? {};
      if (state === 'caught' || !s.dex[species]) s.dex[species] = state;
    };
    markDex(enemy.species, 'seen');
    const syncStatusFx = () => {
      bs.setStatusFx('enemy', enemy.hp > 0 ? enemy.status ?? null : null);
      bs.setStatusFx('player', p.hp > 0 ? p.status ?? null : null);
    };

    if (isTrainer) {
      await bui.message(`${trainerName} ${i18nT('wants to battle!')}`);
      await bui.message(`${trainerName} ${i18nT('sent out {mon}!', { mon: enemyName() })}`);
    } else {
      await bui.message(i18nT('A wild {mon} (Lv.{lv}) appeared!', { mon: enemyName(), lv: enemy.level }));
    }
    if (enemy.shiny) {
      bs.sparkle('enemy');
      this.audio.sfx.giggle();
      await bui.message(i18nT('★ A shiny {mon} appeared!', { mon: enemyName() }));
      s.flags['shiny_' + enemy.species] = true;
    }
    if (opts.weatherLabel) await bui.message(i18nT(opts.weatherLabel));
    if (SPECIES[enemy.species].ability === 'intimidate') {
      if (changeStage(p, 'atk', -1) !== 0) {
        this.audio.sfx.boing();
        if (!this.fast) bui.banner(`${ABILITY_NAMES.intimidate}!`, enemyLabel(), 'red', 900);
        await bui.message(`${enemyLabel()}'s Intimidate lowered ${pName()}'s Attack!`);
      }
    }
    if (SPECIES[p.species].ability === 'intimidate') {
      if (changeStage(enemy, 'atk', -1) !== 0) {
        this.audio.sfx.boing();
        if (!this.fast) bui.banner(`${ABILITY_NAMES.intimidate}!`, pName(), 'blue', 900);
        await bui.message(`${pName()}'s Intimidate lowered ${enemyLabel()}'s Attack!`);
      }
    }
    bui.setInfo('enemy', enemy);
    bui.setInfo('player', p);
    syncStatusFx();

    const handleEnemyFaint = async (): Promise<boolean> => {
      if (s.stats) s.stats.battles += 1;
      const fallen = enemyName();
      await bs.faint('enemy');
      await bui.message(isTrainer ? `${fallen} ${i18nT('fainted!')}` : `Wild ${fallen} ${i18nT('fainted!')}`);
      const xp = Math.floor(xpReward(enemy) * (isTrainer ? TRAINER_XP_MULT : 1));
      const ups = gainXp(p, xp);
      bui.setInfo('player', p);
      await bui.message(`${pName()} gained ${xp} XP!`);
      if (ups.length) this.audio.sfx.levelup();
      for (const lv of ups) {
        p.friendship = Math.min(255, (p.friendship ?? 70) + 2);
        await bui.message(`${pName()} grew to Lv.${lv}!`);
        await this.handleLevelMoves(p, lv);
        bui.setInfo('player', p);
      }
      let coins = enemy.level * WILD_COIN_PER_LEVEL;
      if (s.party.some((m) => m.hp > 0 && SPECIES[m.species].ability === 'pickup')) coins += PICKUP_BONUS;
      s.coins += coins;
      await bui.message(`Picked up ${coins} coins!`);
      const evoFrom = evolveCheck(p);
      if (evoFrom) {
        const oldName = SPECIES[evoFrom].name;
        s.flags['evolved_once'] = true;
        bs.cinematic('evolution', 1.0);
        bs.sparkle('player');
        bui.flash();
        this.audio.sfx.evolution();
        await bui.message(`${oldName} is evolving!`);
        await sleep(450);
        bs.sparkle('player');
        bui.flash();
        await sleep(300);
        markDex(p.species, 'caught');
        bs.setPlayerSpecies(p.species, !!p.shiny, p.uid);
        bui.setInfo('player', p);
        await bs.sendOut('player');
        await bui.message(`It evolved into ${pName()}!`);
      }
      if (isTrainer && team && team.length > 1) {
        team.shift();
        enemy = team[0];
        ensurePuki(enemy);
        resetStages(enemy);
        markDex(enemy.species, 'seen');
        bs.setEnemySpecies(enemy.species, !!enemy.shiny, enemy.uid);
        bui.setInfo('enemy', enemy);
        syncStatusFx();
        await bs.sendOut('enemy');
        await bui.message(`${trainerName} ${i18nT('sent out {mon}!', { mon: enemyName() })}`);
        if (enemy.shiny) {
          bs.sparkle('enemy');
          await bui.message(i18nT('★ A shiny {mon} appeared!', { mon: enemyName() }));
          s.flags['shiny_' + enemy.species] = true;
        }
        if (SPECIES[enemy.species].ability === 'intimidate' && changeStage(p, 'atk', -1) !== 0) {
          this.audio.sfx.boing();
          await bui.message(`${enemyName()}'s Intimidate lowered ${pName()}'s Attack!`);
          bui.setInfo('player', p);
          bui.setInfo('enemy', enemy);
        }
        return false;
      }
      if (isTrainer) {
        this.audio.sfx.giggle();
        await bui.message(`You defeated ${trainerName}!`);
      }
      return true;
    };

    const handlePlayerFaint = async (): Promise<boolean> => {
      await bs.faint('player');
      await bui.message(`${pName()} fainted!`);
      const next = firstAliveIndex(s.party);
      if (next < 0) {
        await bui.message(i18nT('You have no Pukimon left...'));
        await bui.message('You rushed back to the Puki Center...');
        healParty(s);
        blackout = true;
        return true;
      }
      curIdx = next;
      p = s.party[curIdx];
      ensurePuki(p);
      resetStages(p);
      bs.setPlayerSpecies(p.species, !!p.shiny, p.uid);
      bui.setInfo('player', p);
      syncStatusFx();
      await bs.sendOut('player');
      await bui.message(i18nT('Go, {mon}!', { mon: pName() }));
      if (SPECIES[p.species].ability === 'intimidate' && changeStage(enemy, 'atk', -1) !== 0) {
        this.audio.sfx.boing();
        await bui.message(`${pName()}'s Intimidate lowered ${enemyLabel()}'s Attack!`);
        bui.setInfo('enemy', enemy);
        bui.setInfo('player', p);
      }
      return false;
    };

    const canAct = async (who: PukiInst, label: string): Promise<boolean> => {
      if (who.status === 'sleep') {
        const left = who.statusTurns ?? 1;
        if (left <= 1) {
          delete who.status;
          delete who.statusTurns;
          syncStatusFx();
          await bui.message(`${label} woke up!`);
          return false;
        }
        who.statusTurns = left - 1;
        await bui.message(`${label} is fast asleep.`);
        return false;
      }
      if (who.status === 'para' && Math.random() < 0.25) {
        await bui.message(`${label} is paralyzed! It can't move!`);
        return false;
      }
      return true;
    };

    const sillyMiss = () => {
      const pool = ['boing', 'slideWhistle', 'error'] as const;
      this.audio.sfx[pool[Math.floor(Math.random() * pool.length)]]();
    };

    const statusBanner = (st: StatusKind) => st === 'burn' ? i18nT('BURN!') : st === 'poison' ? i18nT('POISON!') : st === 'para' ? i18nT('PARALYZED!') : i18nT('ASLEEP!');
    const statusFlash = (st: StatusKind) => st === 'burn' ? '#ff7a2a' : st === 'poison' ? '#b46bff' : st === 'para' ? '#ffe14a' : '#7fb8ff';
    const cutscene = async (opts: {
      banner?: string; sub?: string; variant?: 'gold' | 'red' | 'blue' | 'white';
      slow?: number; slowDur?: number; zoom?: 'player' | 'enemy'; freeze?: number;
      shake?: number; flash?: string; flashStrength?: number; speedLines?: boolean;
      cutIn?: { species: string; side: 'player' | 'enemy' };
    }): Promise<void> => {
      const fast = this.fast;
      const reduce = this.a11y.reduceMotion;
      if (opts.banner && !fast) bui.banner(opts.banner, opts.sub ?? '', opts.variant ?? 'gold', 1100);
      if (fast) return;
      const jobs: Promise<void>[] = [];
      if (opts.freeze && !reduce) jobs.push(bs.hitStop(opts.freeze));
      if (opts.slow && !reduce) jobs.push(bs.slowMo(opts.slow, opts.slowDur ?? 380));
      if (opts.zoom && !reduce) jobs.push(bs.zoomTo(opts.zoom, 1, 420));
      if (opts.speedLines && !reduce) bui.speedLines(opts.slowDur ?? 450);
      if (opts.cutIn && !reduce) bui.cutIn(opts.cutIn.species, opts.cutIn.side);
      if (opts.flash) bui.flash(opts.flash, opts.flashStrength ?? 0.55);
      if (opts.shake && !reduce) this.shake(opts.shake);
      if (jobs.length) await Promise.all(jobs);
    };

    const performMove = async (
      attacker: PukiInst,
      defender: PukiInst,
      moveId: string,
      side: 'player' | 'enemy',
      isPlayer: boolean,
      moveIdx: number,
    ): Promise<boolean> => {
      const move = MOVES[moveId];
      if (!move) return false;
      const aLabel = isPlayer ? pName() : enemyLabel();
      const dLabel = isPlayer ? enemyLabel() : pName();
      const targetSide: 'player' | 'enemy' = isPlayer ? 'enemy' : 'player';
      if (attacker.pp && moveIdx >= 0 && moveIdx < attacker.pp.length) {
        attacker.pp[moveIdx] = Math.max(0, attacker.pp[moveIdx] - 1);
      }
      await bui.message(`${aLabel} ${i18nT('used {move}!', { move: move.name })}`);
      if (move.power <= 0) {
        if (Math.random() * 100 >= move.accuracy) {
          sillyMiss();
          await bui.message(i18nT('...but it missed!'));
          return false;
        }
        const fxSide = move.target === 'self' ? side : targetSide;
        await bs.playMoveFx(fxSide, moveId, move.type, move.target === 'self');
        if (!this.fast) bui.banner(move.name, TYPE_NAMES[move.type], move.target === 'self' ? 'blue' : 'gold', 900);
        if (move.status) {
          if (defender.status) {
            await bui.message(`${dLabel} is already affected!`);
          } else if (applyStatus(defender, move.status, Math.random)) {
            this.audio.sfx.hit(1);
            syncStatusFx();
            bui.setInfo(targetSide, defender, 'hurt');
            await cutscene({ banner: statusBanner(move.status), sub: dLabel, variant: 'red', flash: statusFlash(move.status), flashStrength: 0.45, shake: 0.2, cutIn: { species: attacker.species, side } });
            await bui.message(`${dLabel} was ${statusVerb(move.status)}!`);
          }
        }
        if (move.statChanges) {
          for (const [stat, delta] of Object.entries(move.statChanges) as [StatKey, number][]) {
            const who = move.target === 'self' ? attacker : defender;
            const whoLabel = move.target === 'self' ? aLabel : dLabel;
            const actual = changeStage(who, stat, delta);
            if (actual === 0) {
              await bui.message(`${whoLabel}'s ${stat.toUpperCase()} won't go ${delta > 0 ? 'higher' : 'lower'}!`);
            } else {
              this.audio.sfx.boing();
              await bui.message(`${whoLabel}'s ${stat.toUpperCase()} ${delta > 0 ? 'rose' : 'fell'}${Math.abs(actual) >= 2 ? ' sharply' : ''}!`);
            }
          }
        }
        bui.setInfo('enemy', enemy);
        bui.setInfo('player', p);
        return false;
      }

      const fxDef = moveFxFor(moveId);
      const typeColor = typeHex(move.type);
      if (fxDef?.sfx) {
        const snd = (this.audio.sfx as unknown as Record<string, (() => void) | undefined>)[fxDef.sfx];
        snd?.();
      }
      if (!this.fast) bui.banner(move.name, TYPE_NAMES[move.type], 'white', 900);
      if (move.priority) {
        await cutscene({ banner: i18nT('FIRST!'), sub: aLabel, variant: 'blue', speedLines: true, slowDur: 260 });
      }
      await bs.playMoveFx(targetSide, moveId, move.type);

      const hits = move.multi ? move.multi[0] + Math.floor(Math.random() * (move.multi[1] - move.multi[0] + 1)) : 1;
      let total = 0;
      let hitCount = 0;
      let lastEff = 1;
      let lastCrit = false;
      let sturdy = false;
      const perHit: { dmg: number; eff: number; crit: boolean }[] = [];
      for (let h = 0; h < hits; h++) {
        const res = calcDamage(attacker, defender, moveId, Math.random, weather);
        if (res.missed) break;
        const applied = applyDamage(defender, res.dmg);
        total += applied.dmg;
        hitCount += 1;
        lastEff = res.eff;
        lastCrit = lastCrit || res.crit;
        sturdy = sturdy || applied.sturdy;
        perHit.push({ dmg: applied.dmg, eff: res.eff, crit: res.crit });
        if (defender.hp <= 0) break;
      }
      if (hitCount === 0) {
        sillyMiss();
        await bui.message(i18nT('...but it missed!'));
        return false;
      }
      const critNow = lastCrit;
      const weatherBoosted = (weather === 'rain' && move.type === 'water') || (weather === 'snow' && (move.type === 'water' || moveId.includes('frost'))) || (weather === 'storm' && move.type === 'electric') || (weather === 'sun' && move.type === 'fire');
      if (critNow) {
        await cutscene({
          banner: i18nT('CRITICAL!'),
          sub: move.name,
          variant: 'gold',
          slow: 0.25,
          slowDur: 380,
          zoom: side,
          freeze: 110,
          shake: 0.5,
          flash: '#ffcf4a',
          flashStrength: 0.75,
          speedLines: true,
          cutIn: { species: attacker.species, side },
        });
        this.audio.sfx.crit();
      } else if (lastEff > 1) {
        await cutscene({
          banner: i18nT('SUPER EFFECTIVE!'),
          sub: move.name,
          variant: 'red',
          flash: '#ff6f91',
          flashStrength: 0.5,
          shake: 0.3,
          cutIn: move.power >= 80 ? { species: attacker.species, side } : undefined,
        });
      } else if (lastEff < 1) {
        await cutscene({ banner: i18nT('NOT VERY EFFECTIVE...'), sub: '', variant: 'white', flash: '#8fa3b8', flashStrength: 0.35 });
      } else if (weatherBoosted) {
        await cutscene({ banner: i18nT('WEATHER BOOST!'), sub: move.name, variant: 'blue', flash: '#bff0ff', flashStrength: 0.4, shake: 0.25 });
      } else {
        const atkAbility = SPECIES[attacker.species].ability;
        const lowHpBoost = attacker.hp <= attacker.maxHp / 3 && ((atkAbility === 'blaze' && move.type === 'fire') || (atkAbility === 'torrent' && move.type === 'water') || (atkAbility === 'overgrow' && move.type === 'grass'));
        if (lowHpBoost) {
          await cutscene({ banner: `${ABILITY_NAMES[atkAbility]}!`, sub: aLabel, variant: 'red', flash: statusFlash(move.type === 'fire' ? 'burn' : move.type === 'water' ? 'sleep' : 'poison'), flashStrength: 0.4, shake: 0.25, cutIn: { species: attacker.species, side } });
        }
      }

      await bs.lungePremium(side, move.power);

      if (hitCount > 1) {
        for (let h = 0; h < perHit.length; h++) {
          const hit = perHit[h];
          bs.multiHitFx(targetSide, typeColor, h);
          bui.damageNumber(targetSide, hit.dmg, hit.eff, hit.crit, { combo: h + 1 });
          await bs.hitStop(h === perHit.length - 1 ? 80 : 30);
          if (h < perHit.length - 1) await sleep(this.fast ? 20 : 120);
        }
        bui.combo(hitCount, targetSide);
      } else {
        bui.damageNumber(targetSide, total, lastEff, lastCrit, { big: lastCrit, color: critNow ? '#ffcf4a' : undefined });
        bs.burst(targetSide, typeColor);
        await bs.hitStop(lastCrit ? 120 : 45);
      }
      bui.flash(lastCrit ? '#ffcf4a' : lastEff > 1 ? '#ff6f91' : lastEff < 1 ? '#8fa3b8' : '#ffffff', lastCrit ? 0.7 : lastEff > 1 ? 0.55 : 0.4);
      bs.fovPunch();
      this.shake(lastCrit || lastEff > 1 ? 0.45 : 0.22);
      this.audio.sfx.hit(lastEff);
      if (lastEff > 1) this.audio.sfx.bonk();
      this.pad.rumble(lastCrit ? 0.9 : lastEff > 1 ? 0.7 : 0.45, lastCrit ? 0.6 : lastEff > 1 ? 0.45 : 0.25, lastCrit ? 240 : 130);
      if (targetSide === 'player') this.pad.rumble(0.8, 0.5, 180);
      await bs.knockback(targetSide);
      await bs.hurt(targetSide);
      const targetObj = targetSide === 'enemy' ? enemy : p;
      bui.setInfo(targetSide, targetObj, defender.hp <= 0 ? 'faint' : 'hurt');

      if (sturdy) {
        await cutscene({ banner: i18nT('STURDY!'), sub: dLabel, variant: 'gold', flash: '#ffcf4a', flashStrength: 0.5, shake: 0.3 });
        await bui.message(`${dLabel} ${i18nT('hung on with Sturdy!')}`);
      }
      if (move.multi && hitCount > 1) {
        if (defender.hp <= 0) {
          await cutscene({ banner: i18nT('{n} HIT KO!', { n: hitCount }), sub: move.name, variant: 'gold', slow: 0.3, slowDur: 320, shake: 0.4 });
        }
        await bui.message(i18nT('Hit {n} times!', { n: hitCount }));
      }
      if (lastCrit) {
        await sleep(70);
        await bui.message(i18nT('A critical hit!'));
      }
      if (lastEff > 1) await bui.message(i18nT("It's super effective!"));
      else if (lastEff < 1) await bui.message(i18nT("It's not very effective..."));
      if (move.status && move.statusChance && defender.hp > 0 && !defender.status && Math.random() * 100 < move.statusChance) {
        if (applyStatus(defender, move.status, Math.random)) {
          bui.setInfo(targetSide, targetObj, 'hurt');
          syncStatusFx();
          await cutscene({ banner: statusBanner(move.status), sub: dLabel, variant: 'red', flash: statusFlash(move.status), flashStrength: 0.45, shake: 0.2 });
          await bui.message(`${dLabel} was ${statusVerb(move.status)}!`);
        }
      }
      if (move.drain && attacker.hp > 0 && total > 0) {
        const heal = Math.min(attacker.maxHp - attacker.hp, Math.max(1, Math.floor(total * move.drain)));
        if (heal > 0) {
          attacker.hp += heal;
          bui.setInfo(isPlayer ? 'player' : 'enemy', attacker, 'happy');
          await bs.drainOrb(targetSide, side, typeColor);
          bs.sparkle(side);
          this.audio.sfx.heal();
          await cutscene({ banner: i18nT('DRAINED HP!'), sub: `+${heal} HP`, variant: 'blue', flash: '#7ff0a0', flashStrength: 0.4 });
          await bui.message(`${aLabel} drained ${heal} HP!`);
        }
      }
      if (move.recoil && attacker.hp > 1 && total > 0) {
        const rec = Math.max(1, Math.floor(total * move.recoil));
        attacker.hp = Math.max(1, attacker.hp - rec);
        bui.setInfo(isPlayer ? 'player' : 'enemy', attacker, 'hurt');
        bs.recoilFx(side, typeColor);
        await bs.recoilAnim(side);
        this.audio.sfx.bonk();
        await cutscene({ banner: i18nT('RECOIL!'), sub: `-${rec} HP`, variant: 'red', shake: 0.3, flash: '#ff8a7a', flashStrength: 0.35 });
        await bui.message(`${aLabel} is hurt by recoil!`);
      }
      if (move.statChanges && defender.hp > 0) {
        for (const [stat, delta] of Object.entries(move.statChanges) as [StatKey, number][]) {
          const actual = changeStage(defender, stat, delta);
          if (actual !== 0) {
            this.audio.sfx.boing();
            await bui.message(`${dLabel}'s ${stat.toUpperCase()} ${delta > 0 ? 'rose' : 'fell'}!`);
          }
        }
        bui.setInfo(targetSide, targetObj);
      }
      if (targetObj.held === 'berry' && targetObj.hp > 0 && targetObj.hp <= targetObj.maxHp / 3) {
        delete targetObj.held;
        const heal = Math.min(20, targetObj.maxHp - targetObj.hp);
        targetObj.hp += heal;
        bui.setInfo(targetSide, targetObj, 'happy');
        this.audio.sfx.heal();
        await bui.message(`${dLabel} ${i18nT('ate its Oran Berry and recovered {hp} HP!', { hp: heal })}`);
      }
      const defAbility = SPECIES[defender.species].ability;
      if (defAbility === 'static' && defender.hp > 0 && attacker.hp > 0 && !attacker.status && (move.type === 'normal' || move.type === 'rock') && Math.random() < 0.3) {
        if (applyStatus(attacker, 'para', Math.random)) {
          syncStatusFx();
          const attackerSide = isPlayer ? 'player' : 'enemy';
          bui.setInfo(attackerSide, isPlayer ? p : enemy, 'hurt');
          await cutscene({ banner: `${ABILITY_NAMES.static}!`, sub: aLabel, variant: 'blue', flash: statusFlash('para'), flashStrength: 0.4, shake: 0.2 });
          await bui.message(`${aLabel} was paralyzed by Static!`);
        }
      }
      if (!critNow && defender.hp > 0 && attacker.hp > 0 && attacker.hp <= attacker.maxHp * 0.25) {
        await cutscene({ banner: i18nT('CLUTCH!'), sub: aLabel, variant: 'red', shake: 0.2 });
        this.audio.sfx.heartbeat();
      }
      return defender.hp <= 0;
    };

    const tickEndTurn = async (): Promise<boolean> => {
      for (const side of ['enemy', 'player'] as const) {
        const who = side === 'enemy' ? enemy : p;
        if (who.hp <= 0) continue;
        if (who.status !== 'burn' && who.status !== 'poison') continue;
        const dmg = statusTick(who);
        who.hp = Math.max(0, who.hp - dmg);
        const label = side === 'enemy' ? enemyLabel() : pName();
        await bui.message(`${label} is hurt by its ${statusHurt(who.status)}!`);
        bui.damageNumber(side, dmg, 1, false);
        bui.setInfo(side, who, who.hp <= 0 ? 'faint' : 'hurt');
        syncStatusFx();
        this.audio.sfx.hit(1);
        await sleep(80);
        if (who.held === 'berry' && who.hp > 0 && who.hp <= who.maxHp / 3) {
          delete who.held;
          const heal = Math.min(20, who.maxHp - who.hp);
          who.hp += heal;
          bui.setInfo(side, who, 'happy');
          this.audio.sfx.heal();
          await bui.message(`${label} ${i18nT('ate its Oran Berry and recovered {hp} HP!', { hp: heal })}`);
        }
        if (who.hp <= 0) {
          if (side === 'enemy') {
            const ended = await handleEnemyFaint();
            if (ended) return true;
          } else {
            const ended = await handlePlayerFaint();
            if (ended) return true;
          }
        }
      }
      return false;
    };

    let done = false;
    while (!done) {
      enemySwitchCooldown = Math.max(0, enemySwitchCooldown - 1);
      p = s.party[curIdx];
      ensurePuki(p);
      syncStatusFx();
      const action = await bui.chooseAction(!isTrainer);
      let moveId: string | null = null;
      let moveIdx = -1;
      let switched = false;

      if (action === 'run') {
        if (Math.random() < 0.85) {
          this.audio.sfx.slideWhistle();
          await bui.message(i18nT('You got away safely!'));
          done = true;
          break;
        }
        this.audio.sfx.bonk();
        await bui.message(i18nT("Couldn't get away!"));
      } else if (action === 'fight') {
        const mi = await bui.chooseMove(p, SPECIES[enemy.species].type);
        if (mi === null) continue;
        moveId = p.moves[mi];
        moveIdx = mi;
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
          bs.throwOrb('player');
          await bui.message(i18nT('You tossed a {item} at {mon}...', { item: itemName, mon: enemyName() }));
          await sleep(240);
          if (tryCapture(enemy, choice === 'greatorb' ? 1.6 : 1)) {
            this.audio.sfx.catchOk();
            this.pad.rumble(0.3, 0.6, 260);
            this.audio.sfx.giggle();
            this.overlays.confetti();
            if (s.stats) s.stats.catches += 1;
            markDex(enemy.species, 'caught');
            if (enemy.shiny) s.flags['shiny_' + enemy.species] = true;
            if (s.party.length < 6) {
              await bui.message(`Gotcha! ${enemyName()} ${i18nT('was caught!')}`);
              s.party.push(enemy);
              this.overlays.showToast(i18nT('{mon} joined your party!', { mon: enemyName() }));
            } else {
              await bui.message(`Gotcha! ${enemyName()} ${i18nT('was sent to the Box!')}`);
              s.box.push(enemy);
              this.overlays.showToast(i18nT('Party full! {mon} sent to Box ({n}).', { mon: enemyName(), n: s.box.length }));
            }
            done = true;
            break;
          }
          this.audio.sfx.catchFail();
          this.pad.rumble(0.5, 0.2, 110);
          await bui.message(`${enemyName()} ${i18nT('broke free!')}`);
        } else if (choice === 'potion') {
          if (s.bag.potion <= 0) continue;
          if (p.hp >= p.maxHp) {
            await bui.message('It had no effect...');
            continue;
          }
          s.bag.potion -= 1;
          const heal = Math.min(30, p.maxHp - p.hp);
          p.hp += heal;
          bui.setInfo('player', p, 'happy');
          this.audio.sfx.heal();
          await bui.message(`${pName()} ${i18nT('recovered {hp} HP!', { hp: heal })}`);
        } else if (choice === 'berry') {
          if (s.bag.berry <= 0) continue;
          if (p.hp >= p.maxHp) {
            await bui.message('It had no effect...');
            continue;
          }
          s.bag.berry -= 1;
          const heal = Math.min(20, p.maxHp - p.hp);
          p.hp += heal;
          bui.setInfo('player', p, 'happy');
          this.audio.sfx.heal();
          await bui.message(`${pName()} ate a Berry and recovered ${heal} HP!`);
        }
      } else if (action === 'puki') {
        const pi = await bui.chooseParty(s.party, curIdx);
        if (pi === null) continue;
        if (s.party[pi].hp <= 0 || pi === curIdx) continue;
        if (p.hp > 0 && SPECIES[p.species].ability === 'regenerator') {
          const heal = Math.min(Math.floor(p.maxHp / 4), p.maxHp - p.hp);
          if (heal > 0) {
            p.hp += heal;
            this.audio.sfx.heal();
            await bui.message(`${pName()} regenerated ${heal} HP!`);
          }
        }
        curIdx = pi;
        p = s.party[curIdx];
        ensurePuki(p);
        resetStages(p);
        bs.setPlayerSpecies(p.species, !!p.shiny, p.uid);
        bui.setInfo('player', p);
        syncStatusFx();
        this.audio.sfx.boing();
        await bs.sendOut('player');
        await bui.message(i18nT('Go, {mon}!', { mon: pName() }));
        if (SPECIES[p.species].ability === 'intimidate' && changeStage(enemy, 'atk', -1) !== 0) {
          this.audio.sfx.boing();
          await bui.message(`${pName()}'s Intimidate lowered ${enemyLabel()}'s Attack!`);
          bui.setInfo('enemy', enemy);
          bui.setInfo('player', p);
        }
        switched = true;
      }

      const enemyMoveId = chooseEnemyMove(enemy, Math.random, p);
      const pPrio = moveId ? MOVES[moveId]?.priority ?? 0 : 0;
      const ePrio = MOVES[enemyMoveId]?.priority ?? 0;
      const playerFirst = switched ? false : pPrio !== ePrio ? pPrio > ePrio : effectiveSpeed(p, weather) >= effectiveSpeed(enemy, weather);

      const playerAct = async (): Promise<{ enemyFainted: boolean; ended: boolean }> => {
        if (!moveId) return { enemyFainted: false, ended: false };
        if (!(await canAct(p, pName()))) return { enemyFainted: false, ended: false };
        const fainted = await performMove(p, enemy, moveId, 'player', true, moveIdx);
        if (!fainted) return { enemyFainted: false, ended: false };
        const ended = await handleEnemyFaint();
        return { enemyFainted: true, ended };
      };

      const enemyAct = async (): Promise<'none' | 'fainted' | 'ended'> => {
        if (enemy.hp <= 0) return 'none';
        if (isTrainer) {
          if (enemy.hp < enemy.maxHp * 0.32 && trainerPotions > 0 && Math.random() < 0.7) {
            trainerPotions -= 1;
            const heal = Math.min(30, enemy.maxHp - enemy.hp);
            enemy.hp += heal;
            bui.setInfo('enemy', enemy, 'happy');
            this.audio.sfx.heal();
            await bui.message(`${trainerName} used a Potion! ${enemyName()} recovered ${heal} HP!`);
            return 'none';
          }
          if (team && team.length > 1 && enemySwitchCooldown <= 0) {
            const threat = effectiveness(SPECIES[p.species].type, SPECIES[enemy.species].type);
            if (threat > 1 && Math.random() < 0.55) {
              const alt = team.find((t) => t !== enemy && t.hp > 0 && effectiveness(SPECIES[p.species].type, SPECIES[t.species].type) <= 1);
              if (alt) {
                await bui.message(`${trainerName} withdrew ${enemyName()}!`);
                enemy = alt;
                ensurePuki(enemy);
                resetStages(enemy);
                bs.setEnemySpecies(enemy.species, !!enemy.shiny, enemy.uid);
                bui.setInfo('enemy', enemy);
                syncStatusFx();
                this.audio.sfx.boing();
                await bs.sendOut('enemy');
                await bui.message(`${trainerName} ${i18nT('sent out {mon}!', { mon: enemyName() })}`);
                if (SPECIES[enemy.species].ability === 'intimidate' && changeStage(p, 'atk', -1) !== 0) {
                  this.audio.sfx.boing();
                  await bui.message(`${enemyName()}'s Intimidate lowered ${pName()}'s Attack!`);
                  bui.setInfo('player', p);
                  bui.setInfo('enemy', enemy);
                }
                enemySwitchCooldown = 3;
                return 'none';
              }
            }
          }
        }
        if (!(await canAct(enemy, enemyLabel()))) return 'none';
        if (Math.random() < 0.06) {
          this.audio.sfx.giggle();
          await bui.message(`${enemyLabel()} ${i18nT('got distracted doing a silly dance!')}`);
          return 'none';
        }
        const em = chooseEnemyMove(enemy, Math.random, p);
        const eIdx = enemy.moves.findIndex((m, i) => m === em && (enemy.pp?.[i] ?? 1) > 0);
        const fainted = await performMove(enemy, p, em, 'enemy', false, eIdx);
        if (!fainted) return 'none';
        const ended = await handlePlayerFaint();
        return ended ? 'ended' : 'fainted';
      };

      if (playerFirst) {
        const r = await playerAct();
        if (r.ended) {
          done = true;
          break;
        }
        let skipPlayer = false;
        if (!r.enemyFainted) {
          const er = await enemyAct();
          if (er === 'ended') {
            done = true;
            break;
          }
          if (er === 'fainted') skipPlayer = true;
        }
        if (!skipPlayer && await tickEndTurn()) {
          done = true;
          break;
        }
      } else {
        const er = await enemyAct();
        if (er === 'ended') {
          done = true;
          break;
        }
        if (er !== 'fainted') {
          const r = await playerAct();
          if (r.ended) {
            done = true;
            break;
          }
        }
        if (await tickEndTurn()) {
          done = true;
          break;
        }
      }
    }

    return { blackout };
  }

  private spawnDust(x: number, z: number, color: number, scale = 1): void {
    const slot = this.footFx.find((f) => f.life <= 0);
    if (!slot) return;
    slot.life = 0.45;
    slot.mesh.visible = true;
    slot.mesh.position.set(x + (Math.random() - 0.5) * 0.25, 0.08, z + (Math.random() - 0.5) * 0.25);
    slot.mesh.scale.setScalar((0.7 + Math.random() * 0.6) * scale);
    (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    (slot.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6;
    slot.vel.set((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5);
  }

  private updateFootFx(dt: number): void {
    for (const f of this.footFx) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.mesh.visible = false; continue; }
      f.mesh.position.addScaledVector(f.vel, dt);
      f.vel.y -= 1.5 * dt;
      const k = Math.max(0.05, f.life / 0.45);
      f.mesh.scale.setScalar(k);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * k;
    }
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    // Joystick input is only valid while the player is actually walking around the world.
    // Battle, dialog, menu, fishing and transitions hide the touch controls, so any held value is stale.
    if (this.mode !== 'world') { this.touchMove.x = 0; this.touchMove.y = 0; }
    this.updateAdaptiveResolution(dt);
    this.sky.update(dt);
    const pad = this.pad.poll(dt);
    this.padSnap = pad;
    if (pad.connected !== this.padActive) {
      this.padActive = pad.connected;
      document.documentElement.classList.toggle('gamepad-active', pad.connected);
      if (!pad.connected) clearGamepadFocus();
      else this.overlays.showToast(i18nT('Gamepad connected — touch controls hidden.'));
    }
    if (pad.connected) this.handleGamepad(pad, dt);
    this.updateFootFx(dt);
    if (this.hat.visible) this.hatBlade.rotation.y += dt * 9;
    if (this.mode === 'title' || this.mode === 'starter') {
      this.titleScene.update(dt, this.a11y.reduceMotion);
      this.renderFrame(this.titleScene.scene, this.titleScene.camera);
    } else if (this.mode === 'battle') {
      this.battleScene.update(dt);
      this.renderFrame(this.battleScene.scene, this.battleScene.camera);
    } else {
      if (this.mode !== 'world' && this.touchRun) this.setTouchRun(false);
      if (this.mode === 'world') this.updateWorld(dt);
      if (this.mode === 'world' || this.mode === 'dialog' || this.mode === 'menu') this.syncParkedBike();
      this.world?.update(dt, this.mode === 'world', this.state?.px, this.state?.pz, this.mode === 'world' && this.state ? { shiny: !!this.state.party[0]?.shiny, follower: !this.petHidden && !!this.state.party[0], outfit: this.state.outfit ?? 0 } : undefined);
      if (this.mode === 'world') {
        this.npcTagTimer += dt;
        if (this.npcTagTimer >= 0.1) { this.npcTagTimer = 0; this.updateNpcTags(); }
      } else {
        this.npcTagTimer = 1;
        this.overlays.setNpcTags([]);
      }
      // Medium quality: shadows are re-rendered every other frame (30 Hz) instead of every frame.
      if (this.quality === 'medium') {
        const drawShadow = (this.frameNo & 1) === 0;
        this.renderer.shadowMap.autoUpdate = drawShadow;
        if (drawShadow) this.renderer.shadowMap.needsUpdate = true;
      }
      // Behind menus, dialogs and the fishing overlay the world is mostly covered: render it at 30 Hz.
      // The first frame after returning to walking is always drawn so there is no visible hitch.
      const liveWorld = this.mode === 'world';
      const worldDue = liveWorld || !this.worldHiddenRendered || (this.frameNo & 1) === 0;
      if (worldDue) {
        this.renderFrame(this.worldScene, this.camera);
        this.worldHiddenRendered = !liveWorld;
      }
    }
    this.frameNo++;
  };
}

function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  // Phones / tablets: let the browser pick the power-saver GPU adapter. Desktop: ask for the
  // dedicated GPU when a laptop has both, and fall back to the defaults if that fails.
  let mobile = false;
  try {
    mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  } catch { /* ignore */ }
  const attempts: THREE.WebGLRendererParameters[] = [
    { canvas, antialias: true, powerPreference: mobile ? 'default' : 'high-performance' },
    { canvas, antialias: true },
    { canvas, antialias: false },
    { canvas, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false },
  ];
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch { /* try fallback options */ }
  }
  return null;
}

function showWebGLFallback(uiRoot: HTMLElement): void {
  const el = document.createElement('div');
  el.className = 'overlay webgl-fallback';
  el.innerHTML = `<div class="panel" style="max-width:480px;text-align:center">
    <div class="menu-head"><h2>${i18nT('3D graphics unavailable')}</h2></div>
    <p class="sub" style="margin:8px 0 14px;color:#c8d6e6">${i18nT('WebGL could not start. Close other 3D tabs or extensions that block WebGL, then reload.')}</p>
    <div class="menu-actions" style="justify-content:center"><button class="btn" data-reload>${i18nT('Reload')}</button></div>
  </div>`;
  el.querySelector<HTMLButtonElement>('[data-reload]')!.onclick = () => location.reload();
  uiRoot.append(el);
}

const bootCanvas = document.getElementById('game') as HTMLCanvasElement;
const bootUi = document.getElementById('ui') as HTMLElement;
const bootRenderer = createRenderer(bootCanvas);
if (bootRenderer) new Game(bootCanvas, bootRenderer);
else showWebGLFallback(bootUi);
