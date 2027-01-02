import { ABILITY_DESC, ABILITY_NAMES, MOVES, SPECIES, STARTERS, STATUS_NAMES, TYPE_COLORS, TYPE_NAMES, maxPp } from '../data/species';
import { FAST_TRAVEL_SPOTS, MAPS, getMap } from '../data/maps';
import { ACHIEVEMENTS, achievementCount, isHatUnlocked } from '../game/achievements';
import { pukiName, type GameState, type PukiInst } from '../game/state';
import type { AudioSettings, GameAudio } from '../audio';
import { portraitUrl } from './portraits';
import { icon } from './icons';
import {
  getTrackedObjective, setTrackedObjective, guideSteps, guideTravelMap,
  journalEntries, objectiveMarker, mapLabel, isCaveMap,
} from '../game/guide';
import { RELEARN_COST, SHOP_ITEMS, type ShopItemId } from '../game/economy';
import { QUESTS } from '../game/quests';
import { canFastTravel, isFastTravelDestination, WORLDMAP_PRICE } from '../game/travel';
import { formatClock, isNightTime } from '../game/time';
import {
  ALARM_PRESETS, CLOCK_PRESETS, RECIPES, ROOM_STYLES, WEATHER_OPTIONS,
  type RecipeId, type WeatherOption,
} from '../game/town';
import { isFullscreen, toggleFullscreen } from './fullscreen';
import { DEFAULT_TOUCH, KEY_OPTIONS, PAD_ACTIONS, PAD_BUTTON_OPTIONS, keyLabel, type A11ySettings, type GraphicsQuality, type KeyMap, type PadAction, type RenderStyle, type PadSettings, type TouchSettings } from './settings';
import { LANG_LABELS, getLang, t, tr, type Lang } from '../i18n';

export interface TitleCallbacks {
  onNew: (slot: number) => void;
  onContinue: (slot: number) => void;
  onDelete: (slot: number) => void;
  onLang: (l: Lang) => void;
  onAudio: (settings: AudioSettings) => void;
  onA11y: (settings: A11ySettings) => void;
  onKeys: (keys: KeyMap) => void;
  onPad: (pad: PadSettings) => void;
  onQuality: (q: GraphicsQuality) => void;
  onBloom: (on: boolean) => void;
  onStyle: (s: RenderStyle) => void;
  onFast: (fast: boolean) => void;
  onPetHidden: (hidden: boolean) => void;
  onTouch: (t: TouchSettings) => void;
  onExportSettings: () => void;
  onImportSettings: () => void;
  onInstall: () => void;
  onImportPuki: () => void;
  onExportSlot: (slot: number) => void;
  onRestoreSlot: (slot: number) => void;
}

export interface BagCallbacks {
  onUsePotion: (idx: number) => void;
  onEvolve: (idx: number) => void;
  onHold: (idx: number) => void;
  onReorder: (from: number, to: number) => void;
  onClose: () => void;
}

export interface MenuCallbacks {
  onUsePotion: (idx: number) => void;
  onSaveSlot: (slot: number) => void;
  onExport: () => void;
  onImport: () => void;
  onClose: () => void;
  onJournal: () => void;
  onBox: () => void;
  onMap: () => void;
  onAchievements: () => void;
  onOutfit: () => void;
  onHold: (idx: number) => void;
  onEvolve: (idx: number) => void;
  onAudio: (settings: AudioSettings) => void;
  onA11y: (settings: A11ySettings) => void;
  onKeys: (keys: KeyMap) => void;
  onPad: (pad: PadSettings) => void;
  onQuality: (q: GraphicsQuality) => void;
  onBloom: (on: boolean) => void;
  onStyle: (s: RenderStyle) => void;
  onFast: (fast: boolean) => void;
  onPetHidden: (hidden: boolean) => void;
  onTouch: (t: TouchSettings) => void;
  onRename: (idx: number) => void;
  onRelease: (idx: number) => void;
  onExportSettings: () => void;
  onImportSettings: () => void;
  onLang: (l: Lang) => void;
  onExportPuki: () => void;
  onImportPuki: () => void;
  onRestoreBackup: () => void;
}

const hintText = (k: KeyMap) =>
  t('WASD move · Shift run · Drag orbit · {interact} interact · {fish} fish · {bag} bag · {pet} pet · {journal} journal · {map} map · {sound} sound · {hint} hide hint · {menu} menu', {
    interact: keyLabel(k.interact), fish: keyLabel(k.fish), bag: keyLabel(k.bag), pet: keyLabel(k.pet), journal: keyLabel(k.journal),
    map: keyLabel(k.map), sound: keyLabel(k.sound), hint: keyLabel(k.hint), menu: keyLabel(k.menu),
  });

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function padSettingsHtml(pad: PadSettings): string {
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  const opts: string[] = [`<option value="-1" ${pad.controller < 0 ? 'selected' : ''}>${t('Auto (first connected)')}</option>`];
  const seen = new Set<number>();
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p || !p.connected) continue;
    seen.add(i);
    const label = p.id.length > 28 ? p.id.slice(0, 28) + '…' : p.id;
    opts.push(`<option value="${i}" ${pad.controller === i ? 'selected' : ''}>${t('Controller {n}', { n: i + 1 })} · ${escAttr(label)}</option>`);
  }
  if (pad.controller >= 0 && !seen.has(pad.controller)) {
    opts.push(`<option value="${pad.controller}" selected>${t('Controller {n}', { n: pad.controller + 1 })}</option>`);
  }
  return `
    <h3>${t('Gamepad')}</h3>
    <div class="settings-grid">
      <label class="setting-row">${t('Controller')}</label>
      <select class="quality-select" data-pad-controller>${opts.join('')}</select>
      <label class="setting-row"><input type="checkbox" data-pad-rumble ${pad.rumble ? 'checked' : ''}> ${t('Rumble')}</label>
      <label class="setting-row">${t('Deadzone')} <span class="sub" data-pad-dz-label>${Math.round(pad.deadzone * 100)}%</span></label>
      <input type="range" min="8" max="60" step="1" value="${Math.round(pad.deadzone * 100)}" data-pad-deadzone>
    </div>
    <div class="key-grid">
      ${PAD_ACTIONS.map((a) => `
        <label class="key-row">${t(a.label)}
          <select data-pad-btn="${a.key}">${PAD_BUTTON_OPTIONS.map((o) => `<option value="${o.index}" ${pad.buttons[a.key] === o.index ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
        </label>`).join('')}
    </div>`;
}

function touchSettingsHtml(touch: TouchSettings): string {
  const pct = Math.round(touch.opacity * 100);
  const sens = Math.round(touch.joySensitivity * 100);
  const dz = Math.round(touch.joyDeadzone * 100);
  return `
    <h3>${t('Touch Controls')}</h3>
    <div class="settings-grid">
      <label class="setting-row">${t('Button opacity')} <span class="sub" data-touch-op-label>${pct}%</span></label>
      <input type="range" min="25" max="100" step="5" value="${pct}" data-touch-opacity>
      <label class="setting-row">${t('Button size')}</label>
      <select class="quality-select" data-touch-size>
        <option value="small" ${touch.size === 'small' ? 'selected' : ''}>${t('Small')}</option>
        <option value="normal" ${touch.size === 'normal' ? 'selected' : ''}>${t('Normal')}</option>
        <option value="large" ${touch.size === 'large' ? 'selected' : ''}>${t('Large')}</option>
      </select>
      <label class="setting-row">${t('HUD text size')}</label>
      <select class="quality-select" data-touch-hud>
        <option value="compact" ${touch.hudText === 'compact' ? 'selected' : ''}>${t('Compact')}</option>
        <option value="normal" ${touch.hudText === 'normal' ? 'selected' : ''}>${t('Normal')}</option>
        <option value="large" ${touch.hudText === 'large' ? 'selected' : ''}>${t('Large')}</option>
      </select>
      <label class="setting-row">${t('Joystick mode')}</label>
      <select class="quality-select" data-touch-joymode>
        <option value="floating" ${touch.joyMode === 'floating' ? 'selected' : ''}>${t('Floating')}</option>
        <option value="fixed" ${touch.joyMode === 'fixed' ? 'selected' : ''}>${t('Fixed')}</option>
      </select>
      <label class="setting-row">${t('Sensitivity')} <span class="sub" data-touch-sens-label>${sens}%</span></label>
      <input type="range" min="60" max="140" step="5" value="${sens}" data-touch-sens>
      <label class="setting-row">${t('Deadzone')} <span class="sub" data-touch-dz-label>${dz}%</span></label>
      <input type="range" min="5" max="30" step="1" value="${dz}" data-touch-dz>
      <label class="setting-row"><input type="checkbox" data-touch-vibrate ${touch.vibrate ? 'checked' : ''}> ${t('Vibration')}</label>
      <span class="sub">${t('Short buzz when pressing touch buttons')}</span>
      <label class="setting-row"><input type="checkbox" data-touch-lefty ${touch.lefty ? 'checked' : ''}> ${t('Left-handed')}</label>
      <span class="sub">${t('Swap joystick and buttons sides')}</span>
    </div>
    <div class="touch-layout">
      <div class="touch-layout-screen${touch.lefty ? ' lefty' : ''}" data-touch-layout>
        <div class="tl-joy" data-tl-joy style="left:${(touch.lefty ? 1 - touch.joyX : touch.joyX) * 100}%;bottom:${touch.joyY * 100}%"></div>
        <div class="tl-btns"><i></i><i></i><i></i></div>
      </div>
      <div class="tl-foot"><span class="sub">${t('Drag the joystick to move it')}</span><button type="button" class="btn alt tl-reset" data-touch-reset>${t('Reset')}</button></div>
    </div>`;
}

/** Wires every control in the Touch settings tab (shared by Title Settings and the Pause Menu). */
function bindTouchSettings(root: HTMLElement, get: () => TouchSettings, apply: (next: TouchSettings) => void): void {
  const tOp = root.querySelector<HTMLInputElement>('[data-touch-opacity]');
  if (tOp) {
    const fn = () => {
      const out = root.querySelector<HTMLElement>('[data-touch-op-label]');
      if (out) out.textContent = `${tOp.value}%`;
      apply({ ...get(), opacity: Number(tOp.value) / 100 });
    };
    tOp.oninput = fn;
    tOp.onchange = fn;
  }
  const tSize = root.querySelector<HTMLSelectElement>('[data-touch-size]');
  if (tSize) tSize.onchange = () => apply({ ...get(), size: tSize.value as TouchSettings['size'] });
  const tHud = root.querySelector<HTMLSelectElement>('[data-touch-hud]');
  if (tHud) tHud.onchange = () => apply({ ...get(), hudText: tHud.value as TouchSettings['hudText'] });
  const tMode = root.querySelector<HTMLSelectElement>('[data-touch-joymode]');
  if (tMode) tMode.onchange = () => apply({ ...get(), joyMode: tMode.value as TouchSettings['joyMode'] });
  const tSens = root.querySelector<HTMLInputElement>('[data-touch-sens]');
  if (tSens) {
    const fn = () => {
      const out = root.querySelector<HTMLElement>('[data-touch-sens-label]');
      if (out) out.textContent = `${tSens.value}%`;
      apply({ ...get(), joySensitivity: Number(tSens.value) / 100 });
    };
    tSens.oninput = fn;
    tSens.onchange = fn;
  }
  const tDz = root.querySelector<HTMLInputElement>('[data-touch-dz]');
  if (tDz) {
    const fn = () => {
      const out = root.querySelector<HTMLElement>('[data-touch-dz-label]');
      if (out) out.textContent = `${tDz.value}%`;
      apply({ ...get(), joyDeadzone: Number(tDz.value) / 100 });
    };
    tDz.oninput = fn;
    tDz.onchange = fn;
  }
  const tVib = root.querySelector<HTMLInputElement>('[data-touch-vibrate]');
  if (tVib) tVib.onchange = () => apply({ ...get(), vibrate: tVib.checked });
  const screen = root.querySelector<HTMLElement>('[data-touch-layout]');
  const handle = root.querySelector<HTMLElement>('[data-tl-joy]');
  const syncPreview = (cfg: TouchSettings) => {
    if (!screen || !handle) return;
    screen.classList.toggle('lefty', cfg.lefty);
    handle.style.left = `${(cfg.lefty ? 1 - cfg.joyX : cfg.joyX) * 100}%`;
    handle.style.bottom = `${cfg.joyY * 100}%`;
  };
  const tLefty = root.querySelector<HTMLInputElement>('[data-touch-lefty]');
  if (tLefty) tLefty.onchange = () => {
    const next = { ...get(), lefty: tLefty.checked };
    apply(next);
    syncPreview(next);
  };
  if (screen && handle) {
    let dragId: number | null = null;
    const moveTo = (e: PointerEvent) => {
      const r = screen.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const fx = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
      const fy = Math.max(0.08, Math.min(0.92, (r.bottom - e.clientY) / r.height));
      const cfg = get();
      handle.style.left = `${fx * 100}%`;
      handle.style.bottom = `${fy * 100}%`;
      apply({ ...cfg, joyX: Math.round((cfg.lefty ? 1 - fx : fx) * 100) / 100, joyY: Math.round(fy * 100) / 100 });
    };
    screen.addEventListener('pointerdown', (e) => {
      dragId = e.pointerId;
      try { screen.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
      moveTo(e);
    });
    screen.addEventListener('pointermove', (e) => { if (e.pointerId === dragId) moveTo(e); });
    const endDrag = (e: PointerEvent) => { if (e.pointerId === dragId) dragId = null; };
    screen.addEventListener('pointerup', endDrag);
    screen.addEventListener('pointercancel', endDrag);
    syncPreview(get());
  }
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-touch-reset]');
  if (resetBtn) resetBtn.onclick = () => {
    const next = { ...get(), joyX: DEFAULT_TOUCH.joyX, joyY: DEFAULT_TOUCH.joyY };
    apply(next);
    syncPreview(next);
  };
}

export class Overlays {
  private toastWrap: HTMLElement;
  private npcTags: HTMLElement;
  private npcTagsKey = '';
  private hud: HTMLElement | null = null;
  private promptEl: HTMLElement | null = null;
  /** Last prompt written to the DOM (undefined = nothing yet); the world loop asks every frame. */
  private promptShown: string | null | undefined = undefined;
  private modal: HTMLElement | null = null;
  private emoteEl: HTMLElement | null = null;
  private emoteTimer = 0;
  private emoteX = NaN;
  private emoteY = NaN;
  private emoteVis = true;
  private fast = false;
  private hintHidden = false;
  private titleOverlay: HTMLElement | null = null;
  private audio: GameAudio | null = null;
  private onPartyClick: ((index: number) => void) | null = null;
  private touchRunActive = false;
  private touchCfg: TouchSettings = { ...DEFAULT_TOUCH };
  private releaseJoystick: (() => void) | null = null;
  private hudCleanup: (() => void)[] = [];

  setAudio(audio: GameAudio): void {
    this.audio = audio;
  }

  /** Registers the handler fired when a HUD party chip is clicked (or activated by keyboard). */
  setPartyClickHandler(fn: (index: number) => void): void {
    this.onPartyClick = fn;
  }

  /** Stores the touch layout/mode settings and refreshes the HUD classes. */
  setTouchSettings(cfg: TouchSettings): void {
    this.touchCfg = { ...cfg };
    this.applyTouchClasses();
  }

  private applyTouchClasses(): void {
    const hud = this.hud;
    if (!hud) return;
    hud.classList.toggle('joy-floating', this.touchCfg.joyMode === 'floating');
    hud.classList.toggle('touch-lefty', this.touchCfg.lefty);
  }

  /** Reflects the mobile Run toggle state on the HUD button. */
  setTouchRun(active: boolean): void {
    this.touchRunActive = active;
    const btn = this.hud?.querySelector<HTMLButtonElement>('[data-touch-run]');
    if (!btn) return;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  private buzz(): void {
    if (!document.documentElement.classList.contains('touch-vibrate')) return;
    try { navigator.vibrate?.(10); } catch { /* ignore */ }
  }

  constructor(private root: HTMLElement) {
    root.innerHTML = '';
    this.toastWrap = document.createElement('div');
    this.toastWrap.className = 'toast-wrap';
    root.append(this.toastWrap);
    this.npcTags = document.createElement('div');
    this.npcTags.className = 'npc-tags';
    root.append(this.npcTags);
    const syncFs = () => {
      const btn = this.root.querySelector<HTMLElement>('[data-fullscreen]');
      if (!btn) return;
      const full = isFullscreen();
      btn.innerHTML = icon(full ? 'fullscreenExit' : 'fullscreen', 15);
      const label = t(full ? 'Exit Fullscreen' : 'Fullscreen');
      btn.setAttribute('aria-label', label);
      btn.title = label;
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
  }

  setNpcTags(tags: { name: string; x: number; y: number; marker?: string }[]): void {
    const key = tags.map((t) => `${t.name}|${Math.round(t.x)}|${Math.round(t.y)}|${t.marker ?? ''}`).join(';');
    if (key === this.npcTagsKey) return;
    this.npcTagsKey = key;
    this.npcTags.innerHTML = tags.map((t) => `<div class="npc-tag" style="left:${t.x.toFixed(1)}px;top:${t.y.toFixed(1)}px">${t.marker ? `<span class="npc-marker">${t.marker}</span>` : ''}<span class="npc-name">${t.name}</span></div>`).join('');
  }

  showPressStart(onStart: () => void): void {
    const el = document.createElement('div');
    el.className = 'overlay press-start-overlay';
    el.innerHTML = `
      <div class="press-start">
        <div class="title-logo"><h1>PUKIMON <span>3D</span></h1><p>${t('OLD-SCHOOL MONSTER COLLECTING IN A BLOCKY 3D WORLD')}</p></div>
        <button class="btn press-start-btn" data-start>${t('Press SPACE or click anywhere to continue')}</button>
        <div class="sub press-start-hint">${t('Original fan-made web game. Pukimon, Palmwind Town and all assets are original creations.')}</div>
      </div>`;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey, true);
      el.remove();
      onStart();
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    window.addEventListener('keydown', onKey, true);
    el.addEventListener('pointerdown', finish);
    this.root.append(el);
  }

  private tabsHtml(active: string, tabs: [string, string][]): string {
    return `<div class="tab-bar" style="--tabs:${tabs.length}" role="tablist">${tabs.map(([id, label]) =>
      `<button class="btn alt tab-btn ${id === active ? 'active' : ''}" data-tab="${id}" role="tab" aria-selected="${id === active}">${t(label)}</button>`).join('')}</div>`;
  }

  private bindTabs(root: HTMLElement, onTab: (id: string) => void): void {
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      b.onclick = () => onTab(b.dataset.tab!);
    });
  }

  showTitle(
    slots: { slot: number; exists: boolean; label: string; backup?: boolean }[],
    cb: TitleCallbacks,
    audio: AudioSettings,
    a11y: A11ySettings,
    keys: KeyMap,
    pad: PadSettings,
    quality: GraphicsQuality,
    fast: boolean,
    petHidden: boolean,
    continueSlot: number | null,
    touch: TouchSettings = DEFAULT_TOUCH,
    bloom = false,
    style: RenderStyle = 'pbr',
  ): void {
    this.titleOverlay?.remove();
    const el = document.createElement('div');
    el.className = 'overlay title-overlay main-title';
    this.titleOverlay = el;
    let view: 'main' | 'new' | 'load' | 'settings' | 'credits' = 'main';
    let settingsTab: 'general' | 'graphics' | 'keyboard' | 'gamepad' | 'touch' = 'general';
    let curSlots = slots.map((s) => ({ ...s }));
    let curAudio = { ...audio };
    let curA11y = { ...a11y };
    let curKeys = { ...keys };
    let curPad: PadSettings = { ...pad, buttons: { ...pad.buttons } };
    let curTouch: TouchSettings = { ...touch };
    let curQuality = quality;
    let curBloom = bloom;
    let curStyle = style;
    let curFast = fast;
    let curPetHidden = petHidden;
    let curContinue = continueSlot;

    const closeTitle = () => {
      el.remove();
      if (this.titleOverlay === el) this.titleOverlay = null;
    };

    const render = () => {
      const logo = `
        <div class="title-logo">
          <h1>PUKIMON <span>3D</span></h1>
          <p>${t('OLD-SCHOOL MONSTER COLLECTING IN A BLOCKY 3D WORLD')}</p>
        </div>`;
      let body = '';
      if (view === 'main') {
        const contSlot = curSlots.find((s) => s.slot === curContinue && s.exists);
        body = `
          <div class="panel title-menu">
            <div class="menu-head"><h2>${t('Main Menu')}</h2><span class="sub" style="color:#9fb2c8;font-size:11px">${t('3 slots · settings available from the title screen')}</span></div>
            <div class="title-menu-list">
              <button class="btn main-btn ${contSlot ? 'primary' : ''}" data-go="continue" ${contSlot ? '' : 'disabled'}>${t('Continue')}${contSlot ? ` <span class="sub">Slot ${contSlot.slot} · ${tr(contSlot.label)}</span>` : ''}</button>
              <button class="btn main-btn ${contSlot ? '' : 'primary'}" data-go="new">${t('New Game')}</button>
              <button class="btn alt main-btn" data-go="load">${t('Load Game')}</button>
              <button class="btn alt main-btn" data-go="settings">${t('Settings')}</button>
              <button class="btn alt main-btn" data-go="credits">${t('Credits')}</button>
              <button class="btn alt main-btn" data-go="install">${t('Install App')}</button>
              <button class="btn alt main-btn" data-lang-quick>${t('Language')}: ${LANG_LABELS[getLang()]}</button>
            </div>
          </div>`;
      } else if (view === 'new' || view === 'load') {
        const cards = curSlots.map((sl) => {
          const btns = view === 'load'
            ? `${sl.exists ? `<button class="btn" data-continue="${sl.slot}">${t('Continue')}</button>
               <button class="btn alt" data-export-slot="${sl.slot}">${t('Export .puki')}</button>` : ''}
               ${sl.backup ? `<button class="btn alt" data-restore-slot="${sl.slot}">${t('Restore Backup')}</button>` : ''}
               <button class="btn alt" data-new="${sl.slot}">${sl.exists ? t('New Game') : t('Start')}</button>
               ${sl.exists ? `<button class="btn danger" data-delete="${sl.slot}">${t('Delete')}</button>` : ''}`
            : `<button class="btn" data-new="${sl.slot}">${sl.exists ? t('New Game') : t('Start')}</button>`;
          return `<div class="slot-card">
            <div class="slot-title">${t('Slot {n}', { n: sl.slot })}</div>
            <div class="slot-desc">${sl.exists ? tr(sl.label) : t('Empty slot')}</div>
            <div class="row-actions">${btns}</div>
          </div>`;
        }).join('');
        body = `
          <div class="panel title-menu">
            <div class="menu-head"><h2>${view === 'new' ? t('New Game') : t('Load Game')}</h2><div class="row-actions"><button class="btn alt" data-import-puki>${t('Import .puki')}</button><button class="btn alt" data-back>${t('Back')}</button></div></div>
            <div class="slot-cards">${cards}</div>
          </div>`;
      } else if (view === 'settings') {
        const lang = getLang();
        let tabBody = '';
        if (settingsTab === 'general') {
          tabBody = `
            <div class="settings-section"><h3>${t('Audio')}</h3><div class="settings-grid">
              <label class="setting-row"><input type="checkbox" data-music-on ${curAudio.musicOn ? 'checked' : ''}> ${t('Music')}</label>
              <input type="range" min="0" max="100" value="${Math.round(curAudio.musicVol * 100)}" data-music-vol>
              <label class="setting-row"><input type="checkbox" data-sfx-on ${curAudio.sfxOn ? 'checked' : ''}> ${t('SFX')}</label>
              <input type="range" min="0" max="100" value="${Math.round(curAudio.sfxVol * 100)}" data-sfx-vol>
            </div></div>
            <div class="settings-section"><h3>${t('Language')} &amp; ${t('Fast text')}</h3><div class="settings-grid">
              <label class="setting-row">${t('Language')}</label>
              <select class="quality-select" data-lang>
                ${(['en', 'id', 'jv'] as Lang[]).map((l) => `<option value="${l}" ${lang === l ? 'selected' : ''}>${LANG_LABELS[l]}</option>`).join('')}
              </select>
              <label class="setting-row"><input type="checkbox" data-fast ${curFast ? 'checked' : ''}> ${t('Fast text')}</label>
              <span class="sub">${t('Battle & dialog text appears quickly')}</span>
            </div></div>`;
        } else if (settingsTab === 'graphics') {
          tabBody = `
            <div class="settings-section"><h3>${t('Graphics')}</h3><div class="settings-grid">
              <label class="setting-row">${t('Graphics quality')}</label>
              <select class="quality-select" data-quality>
                <option value="low" ${curQuality === 'low' ? 'selected' : ''}>${t('Low (fastest)')}</option>
                <option value="medium" ${curQuality === 'medium' ? 'selected' : ''}>${t('Medium (balanced)')}</option>
                <option value="high" ${curQuality === 'high' ? 'selected' : ''}>${t('High (sharp + shadows)')}</option>
              </select>
              <label class="setting-row"><input type="checkbox" data-bloom ${curBloom ? 'checked' : ''}> ${t('Cinematic bloom & grading')}</label>
              <span class="sub">${t('Adds soft glow and color grading; slightly heavier')}</span>
              <label class="setting-row"><input type="checkbox" data-style ${curStyle === 'toon' ? 'checked' : ''}> ${t('Stylized cel shading')}</label>
              <span class="sub">${t('Toon bands + outlines instead of realistic PBR')}</span>
              <label class="setting-row"><input type="checkbox" data-pet-hidden ${curPetHidden ? 'checked' : ''}> ${t('Pukimon in bag')}</label>
              <span class="sub">${t('Hide your follower as if tucked into your bag')}</span>
            </div></div>
            <div class="settings-section"><h3>${t('Accessibility')}</h3><div class="settings-grid">
              <label class="setting-row"><input type="checkbox" data-a11y-motion ${curA11y.reduceMotion ? 'checked' : ''}> ${t('Reduce motion')}</label>
              <span class="sub">${t('Disables UI animations and camera shake')}</span>
              <label class="setting-row"><input type="checkbox" data-a11y-text ${curA11y.largeText ? 'checked' : ''}> ${t('Large text')}</label>
              <span class="sub">${t('Scales UI larger')}</span>
              <label class="setting-row"><input type="checkbox" data-a11y-contrast ${curA11y.contrast ? 'checked' : ''}> ${t('High contrast')}</label>
              <span class="sub">${t('Stronger borders and brighter text')}</span>
            </div></div>`;
        } else if (settingsTab === 'keyboard') {
          tabBody = `<div class="key-grid">
            ${([['interact', 'Interact'], ['fish', 'Fish'], ['bag', 'Bag'], ['pet', 'Pet'], ['hint', 'Hide hints'], ['journal', 'Journal'], ['map', 'Map'], ['sound', 'Sound'], ['menu', 'Menu']] as const).map(([k, label]) => `
              <label class="key-row">${t(label)}
                <select data-key="${k}">${KEY_OPTIONS.map((o) => `<option value="${o.code}" ${curKeys[k] === o.code ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
              </label>`).join('')}
          </div>`;
        } else if (settingsTab === 'gamepad') {
          tabBody = padSettingsHtml(curPad);
        } else {
          tabBody = touchSettingsHtml(curTouch);
        }
        body = `
          <div class="panel title-menu title-settings">
            <div class="menu-head"><h2>${t('Settings')}</h2><div class="row-actions">
              <button class="btn alt" data-export-settings>${t('Export Settings')}</button>
              <button class="btn alt" data-import-settings>${t('Import Settings')}</button>
              <button class="btn alt" data-back>${t('Back')}</button>
            </div></div>
            ${this.tabsHtml(settingsTab, [['general', 'General'], ['graphics', 'Graphics'], ['keyboard', 'Keyboard'], ['gamepad', 'Gamepad'], ['touch', 'Touch']])}
            <div class="tab-body${tabBody.includes('touch-layout') ? ' tab-scroll' : ''}">${tabBody}</div>
          </div>`;
      } else {
        body = `
          <div class="panel title-menu">
            <div class="menu-head"><h2>${t('Credits')}</h2><button class="btn alt" data-back>${t('Back')}</button></div>
            <div class="credits-body">
              <p><b>PUKIMON 3D</b> — ${t('Original fan-made web game. Pukimon, Palmwind Town and all assets are original creations.')}</p>
              <p>${t('Built with Three.js, TypeScript and Vite. All models and textures are generated procedurally in code, with region-themed BGM tracks and recorded SFX.')}</p>
              <p>${t('Inspired by classic blocky 3D monster-collecting games. Not affiliated with any commercial franchise.')}</p>
              <p>${t('Version {v}', { v: '2.16.0' })}</p>
            </div>
          </div>`;
      }
      el.innerHTML = `${logo}${body}`;

      el.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => {
        b.onclick = () => {
          const go = b.dataset.go!;
          if (go === 'continue') {
            if (curContinue === null) return;
            closeTitle();
            cb.onContinue(curContinue);
            return;
          }
          if (go === 'install') { cb.onInstall(); return; }
          view = go as typeof view;
          render();
        };
      });
      el.querySelectorAll<HTMLButtonElement>('[data-back]').forEach((b) => {
        b.onclick = () => { view = 'main'; render(); };
      });
      el.querySelector<HTMLButtonElement>('[data-lang-quick]')?.addEventListener('click', () => {
        const langs: Lang[] = ['en', 'id', 'jv'];
        cb.onLang(langs[(langs.indexOf(getLang()) + 1) % langs.length]);
        render();
      });
      this.bindTabs(el, (tab) => { settingsTab = tab as typeof settingsTab; render(); });
      el.querySelectorAll<HTMLButtonElement>('[data-new]').forEach((b) => {
        b.onclick = () => {
          const slot = Number(b.dataset.new);
          const sl = curSlots.find((x) => x.slot === slot);
          const start = () => { closeTitle(); cb.onNew(slot); };
          if (sl?.exists) {
            void this.askConfirm(t('Overwrite Slot?'), t('Slot {n} already has a save. Start a new game and overwrite it?', { n: slot }), t('Start'), t('Cancel')).then((ok) => { if (ok) start(); });
          } else start();
        };
      });
      el.querySelectorAll<HTMLButtonElement>('[data-continue]').forEach((b) => {
        b.onclick = () => {
          const slot = Number(b.dataset.continue);
          closeTitle();
          cb.onContinue(slot);
        };
      });
      el.querySelectorAll<HTMLButtonElement>('[data-export-slot]').forEach((b) => {
        b.onclick = () => cb.onExportSlot(Number(b.dataset.exportSlot));
      });
      el.querySelectorAll<HTMLButtonElement>('[data-restore-slot]').forEach((b) => {
        b.onclick = () => {
          const slot = Number(b.dataset.restoreSlot);
          void this.askConfirm(t('Restore Backup?'), t('Replace Slot {n} with its last backup?', { n: slot }), t('Restore'), t('Cancel')).then((ok) => {
            if (ok) cb.onRestoreSlot(slot);
          });
        };
      });
      el.querySelector<HTMLButtonElement>('[data-import-puki]')?.addEventListener('click', () => cb.onImportPuki());
      el.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach((b) => {
        b.onclick = () => {
          const slot = Number(b.dataset.delete);
          void this.askConfirm(t('Delete Slot?'), t('Delete this save? This cannot be undone.'), t('Delete'), t('Cancel')).then((ok) => {
            if (!ok) return;
            cb.onDelete(slot);
            curSlots = curSlots.map((s) => (s.slot === slot ? { ...s, exists: false, label: t('Empty slot') } : s));
            if (curContinue === slot) curContinue = curSlots.find((s) => s.exists)?.slot ?? null;
            render();
          });
        };
      });
      el.querySelector<HTMLSelectElement>('[data-lang]')?.addEventListener('change', (e) => {
        cb.onLang((e.target as HTMLSelectElement).value as Lang);
        render();
      });
      const audioNow = (): AudioSettings => ({
        musicOn: el.querySelector<HTMLInputElement>('[data-music-on]')!.checked,
        sfxOn: el.querySelector<HTMLInputElement>('[data-sfx-on]')!.checked,
        musicVol: Number(el.querySelector<HTMLInputElement>('[data-music-vol]')!.value) / 100,
        sfxVol: Number(el.querySelector<HTMLInputElement>('[data-sfx-vol]')!.value) / 100,
      });
      el.querySelectorAll<HTMLInputElement>('[data-music-on],[data-sfx-on],[data-music-vol],[data-sfx-vol]').forEach((inp) => {
        const apply = () => { curAudio = audioNow(); cb.onAudio(curAudio); };
        inp.oninput = apply;
        inp.onchange = apply;
      });
      const a11yNow = (): A11ySettings => ({
        reduceMotion: el.querySelector<HTMLInputElement>('[data-a11y-motion]')!.checked,
        largeText: el.querySelector<HTMLInputElement>('[data-a11y-text]')!.checked,
        contrast: el.querySelector<HTMLInputElement>('[data-a11y-contrast]')!.checked,
      });
      el.querySelectorAll<HTMLInputElement>('[data-a11y-motion],[data-a11y-text],[data-a11y-contrast]').forEach((inp) => {
        inp.onchange = () => { curA11y = a11yNow(); cb.onA11y(curA11y); };
      });
      const qSel = el.querySelector<HTMLSelectElement>('[data-quality]');
      if (qSel) qSel.onchange = () => { curQuality = qSel.value as GraphicsQuality; cb.onQuality(curQuality); };
      const bloomEl = el.querySelector<HTMLInputElement>('[data-bloom]');
      if (bloomEl) bloomEl.onchange = () => { curBloom = bloomEl.checked; cb.onBloom(curBloom); };
      const styleEl = el.querySelector<HTMLInputElement>('[data-style]');
      if (styleEl) styleEl.onchange = () => { curStyle = styleEl.checked ? 'toon' : 'pbr'; cb.onStyle(curStyle); };
      const fastEl = el.querySelector<HTMLInputElement>('[data-fast]');
      if (fastEl) fastEl.onchange = () => { curFast = fastEl.checked; cb.onFast(curFast); };
      const petEl = el.querySelector<HTMLInputElement>('[data-pet-hidden]');
      if (petEl) petEl.onchange = () => { curPetHidden = petEl.checked; cb.onPetHidden(curPetHidden); };
      el.querySelectorAll<HTMLSelectElement>('[data-key]').forEach((sel) => {
        sel.onchange = () => {
          curKeys = { ...curKeys, [sel.dataset.key as keyof KeyMap]: sel.value };
          cb.onKeys(curKeys);
        };
      });
      const applyPad = (next: PadSettings) => { curPad = next; cb.onPad(next); };
      const padCtrl = el.querySelector<HTMLSelectElement>('[data-pad-controller]');
      if (padCtrl) padCtrl.onchange = () => applyPad({ ...curPad, controller: Number(padCtrl.value) });
      const padRumble = el.querySelector<HTMLInputElement>('[data-pad-rumble]');
      if (padRumble) padRumble.onchange = () => applyPad({ ...curPad, rumble: padRumble.checked });
      const padDz = el.querySelector<HTMLInputElement>('[data-pad-deadzone]');
      if (padDz) {
        const applyDz = () => {
          const out = el.querySelector<HTMLElement>('[data-pad-dz-label]');
          if (out) out.textContent = `${padDz.value}%`;
          applyPad({ ...curPad, deadzone: Number(padDz.value) / 100 });
        };
        padDz.oninput = applyDz;
        padDz.onchange = applyDz;
      }
      el.querySelectorAll<HTMLSelectElement>('[data-pad-btn]').forEach((sel) => {
        sel.onchange = () => applyPad({ ...curPad, buttons: { ...curPad.buttons, [sel.dataset.padBtn as PadAction]: Number(sel.value) } });
      });
      bindTouchSettings(el, () => curTouch, (next) => { curTouch = next; cb.onTouch(next); });
      el.querySelector<HTMLButtonElement>('[data-export-settings]')?.addEventListener('click', () => cb.onExportSettings());
      el.querySelector<HTMLButtonElement>('[data-import-settings]')?.addEventListener('click', () => cb.onImportSettings());
    };
    render();
    this.root.append(el);
  }

  showCharacterSelect(onPick: (gender: 'male' | 'female') => void, onPreview?: (gender: 'male' | 'female') => void): void {
    const el = document.createElement('div');
    el.className = 'overlay title-overlay starter-overlay';
    const card = (gender: 'male' | 'female') => {
      const female = gender === 'female';
      const title = female ? 'Loki' : 'Ush';
      const badge = female ? t('Female') : t('Male');
      const desc = female ? t('Silver hair · amber eyes · red Meadow cap') : t('Short dark hair · blue trainer cap · navy pants');
      const note = female ? t('Canonical Loki look') : t('Matching trainer');
      const color = female ? '#e04a4a' : '#2f6fdc';
      const hair = female ? '#e9ecf2' : '#2d2622';
      const eye = female ? '#8a4b22' : '#4a3124';
      const ponytail = female
        ? `<ellipse cx="126" cy="72" rx="15" ry="38" fill="${hair}" transform="rotate(14 126 72)"/><ellipse cx="132" cy="108" rx="10" ry="24" fill="#d9d7e8" transform="rotate(10 132 108)"/>`
        : '';
      return `
        <div class="starter-card char-card" data-gender="${gender}" role="button" tabindex="0">
          <svg class="char-avatar" viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r="76" fill="#16202b" stroke="${color}" stroke-width="6"/>
            ${ponytail}
            <ellipse cx="80" cy="90" rx="46" ry="44" fill="${female ? '#f6d7c0' : '#f0c8a2'}"/>
            <ellipse cx="80" cy="62" rx="49" ry="34" fill="${hair}"/>
            <path d="M40 66 Q48 96 56 84 L58 62 Z" fill="${hair}"/>
            <path d="M120 66 Q112 96 104 84 L102 62 Z" fill="${hair}"/>
            ${[-0.09, -0.03, 0.03, 0.09].map((d) => `<ellipse cx="${80 + d * 180}" cy="74" rx="7" ry="15" fill="${hair}"/>`).join('')}
            <ellipse cx="80" cy="44" rx="50" ry="20" fill="${color}"/>
            <ellipse cx="80" cy="55" rx="52" ry="9" fill="${color}"/>
            <circle cx="80" cy="43" r="8" fill="#ffffff"/><circle cx="80" cy="43" r="4" fill="${color}"/>
            <ellipse cx="62" cy="94" rx="11" ry="13" fill="#ffffff"/><ellipse cx="98" cy="94" rx="11" ry="13" fill="#ffffff"/>
            <ellipse cx="62" cy="94" rx="8" ry="10" fill="${eye}"/><ellipse cx="98" cy="94" rx="8" ry="10" fill="${eye}"/>
            <circle cx="59" cy="90" r="2.5" fill="#ffffff"/><circle cx="95" cy="90" r="2.5" fill="#ffffff"/>
            <ellipse cx="80" cy="114" rx="4" ry="2.5" fill="#d98a72"/>
          </svg>
          <h3>${title}</h3>
          <span class="badge" style="background:${color};color:#ffffff">${badge}</span>
          <div class="dex">${desc}</div>
          <div class="sub" style="color:#9fb2c8;font-size:12px">${note}</div>
        </div>`;
    };
    el.innerHTML = `
      <div class="panel" style="max-width:720px">
        <div class="menu-head"><h2>${t('Choose your trainer')}</h2></div>
        <p style="color:#b8c7d8;margin:6px 0 16px">${t('Play as Loki or Ush. You can change outfit colors later in the menu.')}</p>
        <div class="starter-grid char-grid">${card('female')}${card('male')}</div>
      </div>`;
    el.querySelectorAll<HTMLElement>('.char-card').forEach((c) => {
      const gender = c.dataset.gender as 'male' | 'female';
      c.onclick = () => { el.remove(); onPick(gender); };
      c.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.remove(); onPick(gender); }
      };
      c.onmouseenter = () => onPreview?.(gender);
    });
    onPreview?.('female');
    this.root.append(el);
  }

  showStarter(onPick: (id: string) => void): void {
    const el = document.createElement('div');
    el.className = 'overlay title-overlay starter-overlay';
    const cards = STARTERS.map((id) => {
      const sp = SPECIES[id];
      const typeColor = TYPE_COLORS[sp.type];
      return `
        <div class="starter-card" data-id="${id}" role="button" tabindex="0">
          <img class="starter-portrait" src="${portraitUrl(id)}" alt="${sp.name}">
          <h3>${sp.name}</h3>
          <span class="badge" style="background:${typeColor}">${TYPE_NAMES[sp.type]}</span>
          <div class="dex">${sp.dex}</div>
          <div class="sub" style="color:#9fb2c8;font-size:12px">HP ${sp.base.hp} · ATK ${sp.base.atk} · DEF ${sp.base.def} · SPD ${sp.base.spd}</div>
        </div>`;
    }).join('');
    el.innerHTML = `
      <div class="panel" style="max-width:860px">
        <div class="menu-head"><h2>${t('Choose your first Pukimon')}</h2></div>
        <p style="color:#b8c7d8;margin:6px 0 16px">${t('Professor Willowdale left three partners at the Puki Center. Pick the one that fits your style.')}</p>
        <div class="starter-grid">${cards}</div>
      </div>`;
    el.querySelectorAll<HTMLElement>('.starter-card').forEach((card) => {
      card.onclick = () => {
        el.remove();
        onPick(card.dataset.id!);
      };
    });
    this.root.append(el);
  }

  hideTitle(): void {
    this.titleOverlay?.remove();
    this.titleOverlay = null;
  }

  setFast(v: boolean): void {
    this.fast = v;
  }

  setHintHidden(v: boolean): void {
    this.hintHidden = v;
    const h = this.hud?.querySelector<HTMLElement>('[data-hint]');
    if (h) h.style.display = v ? 'none' : '';
  }

  setKeyHints(keys: KeyMap): void {
    const h = this.root.querySelector('[data-hint]');
    if (h) h.textContent = hintText(keys);
    const m = this.root.querySelector('[data-menu]');
    if (m) m.innerHTML = `${icon('journal', 14)} <span class="btn-label">${t('Menu')}</span> <span class="key-hint">(${keyLabel(keys.menu)})</span>`;
  }

  createHud(
    onMenu: () => void,
    onInteract?: () => void,
    onFish?: () => void,
    onMove?: (x: number, y: number) => void,
    keys?: KeyMap,
    onPet?: () => void,
    onBag?: () => void,
    onRun?: (active: boolean) => void,
  ): void {
    this.hideHud();
    this.touchRunActive = false;
    const k = keys ?? { interact: 'KeyE', fish: 'KeyF', pet: 'KeyP', bag: 'KeyB', journal: 'KeyJ', map: 'Tab', sound: 'KeyN', menu: 'KeyM', hint: 'KeyH' };
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <div class="hud-topleft">
        <div class="map-chip">${icon('map', 15)} <span data-map></span></div>
        <div class="day-chip" data-day></div>
        <div class="box-chip">${icon('box', 13)} ${t('Party')} <b data-party-count></b> · ${t('Box')} <b data-box-count></b></div>
        <div class="party-mini" data-party></div>
      </div>
      <div class="hud-topright">
        <div class="save-chip" data-saved>✓ Saved</div>
        <button class="icon-btn icon-only" data-fullscreen aria-label="${t('Fullscreen')}" title="${t('Fullscreen')}">${icon(isFullscreen() ? 'fullscreenExit' : 'fullscreen', 15)}</button>
        <button class="icon-btn" data-menu>${icon('journal', 14)} <span class="btn-label">${t('Menu')}</span> <span class="key-hint">(${keyLabel(k.menu)})</span></button>
      </div>
      <div class="interact-prompt hidden" data-prompt></div>
      <div class="hint-bar" data-hint>${hintText(k)}</div>
      <div class="touch-controls">
        <div class="joy-zone" data-joy-zone aria-hidden="true"></div>
        <div class="joy" data-joy aria-label="${t('Move')}"><i data-knob></i></div>
        <div class="touch-btns">
          <button class="touch-btn small run" data-touch-run aria-pressed="false" aria-label="${t('Run')}" title="${t('Run')}"><span class="tb-key">»</span><span class="tb-lbl">${t('Run')}</span></button>
          <button class="touch-btn small fish" data-touch-f aria-label="${t('Fish')}"><span class="tb-key">F</span><span class="tb-lbl">${t('Fish')}</span></button>
          <button class="touch-btn small bag" data-touch-b aria-label="${t('Bag')}"><span class="tb-key">B</span><span class="tb-lbl">${t('Bag')}</span></button>
          <button class="touch-btn small pet" data-touch-p aria-label="${t('Pet')}"><span class="tb-key">P</span><span class="tb-lbl">${t('Pet')}</span></button>
          <button class="touch-btn primary" data-touch-e aria-label="${t('Interact')}"><span class="tb-key">E</span><span class="tb-lbl">${t('Interact')}</span></button>
        </div>
      </div>
    `;
    hud.querySelector<HTMLButtonElement>('[data-menu]')!.onclick = onMenu;
    hud.querySelector<HTMLButtonElement>('[data-fullscreen]')!.onclick = () => toggleFullscreen();
    hud.addEventListener('contextmenu', (e) => e.preventDefault());
    const bindTap = (el: HTMLButtonElement | null, fn?: () => void) => {
      if (!el || !fn) return;
      let lastPointer = 0;
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        lastPointer = performance.now();
        this.buzz();
        fn();
      });
      el.addEventListener('click', (e) => {
        // Keyboard activation (Enter/Space) reports detail 0; pointer clicks already fired on pointerdown.
        if (e.detail === 0 || performance.now() - lastPointer > 700) { this.buzz(); fn(); }
      });
    };
    bindTap(hud.querySelector<HTMLButtonElement>('[data-touch-e]'), onInteract);
    bindTap(hud.querySelector<HTMLButtonElement>('[data-touch-f]'), onFish);
    bindTap(hud.querySelector<HTMLButtonElement>('[data-touch-b]'), onBag);
    bindTap(hud.querySelector<HTMLButtonElement>('[data-touch-p]'), onPet);
    bindTap(hud.querySelector<HTMLButtonElement>('[data-touch-run]'), () => onRun?.(!this.touchRunActive));
    hud.querySelector<HTMLElement>('[data-party]')!.addEventListener('click', (e) => {
      const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-party-index]');
      if (!chip || !this.onPartyClick) return;
      const idx = Number(chip.dataset.partyIndex);
      if (Number.isFinite(idx)) this.onPartyClick(idx);
    });
    // ---- Analog stick: fixed or floating (spawns under the thumb), with deadzone + sensitivity ----
    const joy = hud.querySelector<HTMLElement>('[data-joy]')!;
    const knob = hud.querySelector<HTMLElement>('[data-knob]')!;
    const joyZone = hud.querySelector<HTMLElement>('[data-joy-zone]')!;
    let joyId: number | null = null;
    let baseX = 0;
    let baseY = 0;
    const floating = () => this.touchCfg.joyMode === 'floating';
    const setJoy = (e: PointerEvent) => {
      const r = joy.getBoundingClientRect();
      const radius = Math.max(1, r.width / 2);
      const cx = floating() ? baseX : r.left + r.width / 2;
      const cy = floating() ? baseY : r.top + r.height / 2;
      const rawX = (e.clientX - cx) / radius;
      const rawY = (e.clientY - cy) / radius;
      const rawLen = Math.hypot(rawX, rawY);
      const clamped = Math.min(1, rawLen);
      const ux = rawLen > 0 ? rawX / rawLen : 0;
      const uy = rawLen > 0 ? rawY / rawLen : 0;
      const knobMax = Math.max(12, r.width * 0.3);
      knob.style.transform = `translate(${ux * clamped * knobMax}px, ${uy * clamped * knobMax}px)`;
      const cfg = this.touchCfg;
      if (clamped <= cfg.joyDeadzone) { onMove?.(0, 0); return; }
      const mag = Math.min(1, ((clamped - cfg.joyDeadzone) / (1 - cfg.joyDeadzone)) * cfg.joySensitivity);
      onMove?.(ux * mag, -uy * mag);
    };
    const startJoy = (e: PointerEvent, fromZone: boolean) => {
      if (joyId !== null) return;
      joyId = e.pointerId;
      if (fromZone) {
        baseX = e.clientX;
        baseY = e.clientY;
        joy.classList.add('floating-active');
        joy.style.left = `${e.clientX}px`;
        joy.style.top = `${e.clientY}px`;
        joy.style.bottom = 'auto';
        joy.style.right = 'auto';
        joy.style.transform = 'translate(-50%, -50%)';
        knob.style.transform = '';
      }
      try { (fromZone ? joyZone : joy).setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setJoy(e);
    };
    const endJoy = (e: { pointerId: number }) => {
      if (e.pointerId !== joyId) return;
      joyId = null;
      knob.style.transform = '';
      joy.classList.remove('floating-active');
      joy.style.left = '';
      joy.style.top = '';
      joy.style.bottom = '';
      joy.style.right = '';
      joy.style.transform = '';
      onMove?.(0, 0);
    };
    joy.addEventListener('pointerdown', (e) => {
      if (floating()) return;
      e.preventDefault();
      startJoy(e, false);
    });
    joyZone.addEventListener('pointerdown', (e) => {
      if (!floating()) return;
      e.preventDefault();
      startJoy(e, true);
    });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) setJoy(e); });
    joyZone.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) setJoy(e); });
    for (const el of [joy, joyZone]) {
      el.addEventListener('pointerup', endJoy);
      el.addEventListener('pointercancel', endJoy);
      el.addEventListener('lostpointercapture', endJoy);
    }
    // Safety nets: release the stick when a pointer is lifted anywhere, the app loses focus or the
    // HUD is hidden / a dialog opens, so movement can never stay stuck on a finger that is already gone.
    const releaseJoy = () => {
      if (joyId === null) return;
      endJoy({ pointerId: joyId });
    };
    this.releaseJoystick = releaseJoy;
    const onWinUp = (e: PointerEvent) => { if (e.pointerId === joyId) endJoy(e); };
    const onWinCancel = (e: PointerEvent) => { if (e.pointerId === joyId) endJoy(e); };
    const onBlur = () => releaseJoy();
    const onVisibility = () => { if (document.hidden) releaseJoy(); };
    window.addEventListener('pointerup', onWinUp, true);
    window.addEventListener('pointercancel', onWinCancel, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    this.hudCleanup.push(() => {
      window.removeEventListener('pointerup', onWinUp, true);
      window.removeEventListener('pointercancel', onWinCancel, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    });
    this.root.append(hud);
    this.hud = hud;
    this.applyTouchClasses();
    this.promptEl = hud.querySelector<HTMLElement>('[data-prompt]');
    this.promptShown = undefined;
    if (this.hintHidden) this.setHintHidden(true);
  }

  hideHud(): void {
    // Stop any active joystick drag before the HUD goes away (battle, transition, menu):
    // a finger lifted after the controls are hidden must never leave movement stuck on.
    this.releaseJoystick?.();
    this.releaseJoystick = null;
    for (const off of this.hudCleanup) off();
    this.hudCleanup = [];
    this.hud?.remove();
    this.hud = null;
    this.promptEl = null;
    this.promptShown = undefined;
    this.clearEmote();
  }

  showEmote(text: string, ms = 1800): void {
    this.clearEmote();
    const el = document.createElement('div');
    el.className = 'emote-bubble';
    el.textContent = text;
    this.root.append(el);
    this.emoteEl = el;
    this.emoteX = NaN;
    this.emoteY = NaN;
    this.emoteVis = true;
    this.emoteTimer = window.setTimeout(() => {
      el.remove();
      if (this.emoteEl === el) this.emoteEl = null;
    }, ms);
  }

  positionEmote(x: number, y: number, visible: boolean): void {
    if (!this.emoteEl) return;
    // 60 Hz callers: only touch the style when the bubble actually moved by a visible amount.
    if (Math.abs(x - this.emoteX) < 0.5 && Math.abs(y - this.emoteY) < 0.5 && visible === this.emoteVis) return;
    this.emoteX = x;
    this.emoteY = y;
    this.emoteVis = visible;
    this.emoteEl.style.left = `${x}px`;
    this.emoteEl.style.top = `${y}px`;
    this.emoteEl.style.opacity = visible ? '1' : '0';
  }

  clearEmote(): void {
    if (this.emoteTimer) window.clearTimeout(this.emoteTimer);
    this.emoteTimer = 0;
    this.emoteEl?.remove();
    this.emoteEl = null;
  }

  private renderDayChip(day: number, timeOfDay: number): void {
    const el = this.hud?.querySelector<HTMLElement>('[data-day]');
    if (!el) return;
    const night = isNightTime(timeOfDay);
    el.innerHTML = `${icon(night ? 'moon' : 'sun', 14)} <span>${t('Day {n}', { n: day })}</span> · <b>${formatClock(timeOfDay)}</b>`;
    el.classList.toggle('night', night);
  }

  /** Lightweight per-minute HUD clock refresh (called from the world loop). */
  updateClock(day: number, timeOfDay: number): void {
    this.renderDayChip(day, timeOfDay);
  }

  updateHud(state: GameState): void {
    if (!this.hud) return;
    const mapEl = this.hud.querySelector<HTMLElement>('[data-map]');
    if (mapEl) mapEl.textContent = t(getMap(state.map).name);
    this.renderDayChip(state.dayCount ?? 1, state.timeOfDay ?? 0.3);
    const partyCount = this.hud.querySelector<HTMLElement>('[data-party-count]');
    if (partyCount) partyCount.textContent = `${state.party.length}/6`;
    const boxCount = this.hud.querySelector<HTMLElement>('[data-box-count]');
    if (boxCount) boxCount.textContent = String(state.box.length);
    const partyEl = this.hud.querySelector<HTMLElement>('[data-party]');
    if (!partyEl) return;
    partyEl.innerHTML = state.party.map((p, i) => {
      const sp = SPECIES[p.species];
      const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      const status = p.status ? `<span class="status-pill status-${p.status}">${STATUS_NAMES[p.status]}</span>` : '';
      return `<button type="button" class="party-chip${i === 0 ? ' lead' : ''}" data-party-index="${i}" title="${escAttr(t('Inspect {name}', { name: pukiName(p) }))}" aria-label="${escAttr(t('Inspect {name}', { name: pukiName(p) }))}">
        <img class="portrait-xs${p.shiny ? ' shiny' : ''}" src="${portraitUrl(p.species)}" alt="">
        <div class="party-body">
          <div class="row"><span>${p.shiny ? '★ ' : ''}${pukiName(p)} ${status}${i === 0 ? ` <span class="lead-pill">${t('Lead')}</span>` : ''}</span><span>Lv.${p.level}</span></div>
          <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
          <div class="row" style="color:#9fb2c8"><span>${p.hp}/${p.maxHp} HP · ♥${p.friendship ?? 70}</span><span>${TYPE_NAMES[sp.type]}</span></div>
        </div>
      </button>`;
    }).join('');
  }

  setPrompt(text: string | null): void {
    if (!this.promptEl) {
      this.promptShown = undefined;
      return;
    }
    if (text === this.promptShown) return;
    this.promptShown = text;
    if (!text) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptEl.textContent = text;
    this.promptEl.classList.remove('hidden');
  }

  flashSaved(): void {
    const el = this.hud?.querySelector<HTMLElement>('[data-saved]');
    if (!el) return;
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    el.textContent = `✓ ${t('Saved')} ${hh}:${mm}`;
    el.classList.add('show');
    window.setTimeout(() => el.classList.remove('show'), 1600);
  }

  showToast(text: string): void {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = tr(text);
    this.toastWrap.append(t);
    window.setTimeout(() => t.remove(), 2800);
  }

  confetti(count = 46): void {
    if (document.documentElement.classList.contains('a11y-reduce-motion')) return;
    const colors = ['#ffcf4a', '#ff6f91', '#4ad8ff', '#5fe08a', '#c79bff', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.className = 'confetti';
      p.style.left = `${Math.random() * 100}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.25}s`;
      p.style.animationDuration = `${1.1 + Math.random() * 0.9}s`;
      p.style.setProperty('--drift', `${(Math.random() - 0.5) * 180}px`);
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      this.root.append(p);
      window.setTimeout(() => p.remove(), 2300);
    }
  }

  showDialog(name: string, lines: string[]): Promise<void> {
    if (lines.length === 0) return Promise.resolve();
    lines = lines.map((l) => tr(l));
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'dialog-box';
      el.innerHTML = `<div class="dialog-name"></div><div class="dialog-text"></div><div class="dialog-next">${t('E / Click to continue ▼')}</div>`;
      el.querySelector<HTMLElement>('.dialog-name')!.textContent = tr(name);
      const textEl = el.querySelector<HTMLElement>('.dialog-text')!;
      let idx = 0;
      let timer = 0;
      let typing = false;
      const reduce = document.documentElement.classList.contains('a11y-reduce-motion');
      const render = () => {
        const full = lines[idx];
        if (timer) window.clearInterval(timer);
        if (reduce || full.length < 4) { textEl.textContent = full; typing = false; return; }
        typing = true;
        let n = 0;
        textEl.textContent = '';
        timer = window.setInterval(() => {
          n += 1;
          textEl.textContent = full.slice(0, n);
          if (n >= full.length) { window.clearInterval(timer); timer = 0; typing = false; }
        }, this.fast ? 4 : 20);
      };
      const cleanup = () => {
        if (timer) window.clearInterval(timer);
        window.removeEventListener('keydown', onKey, true);
        this.audio?.dialogueStop();
        this.hud?.classList.remove('dialog-open');
        el.remove();
        resolve();
      };
      const advance = () => {
        if (typing) {
          if (timer) window.clearInterval(timer);
          timer = 0;
          typing = false;
          textEl.textContent = lines[idx];
          return;
        }
        idx += 1;
        if (idx >= lines.length) cleanup();
        else render();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          advance();
        }
      };
      el.addEventListener('click', advance);
      window.addEventListener('keydown', onKey, true);
      render();
      this.audio?.dialogueStart();
      this.releaseJoystick?.();
      this.hud?.classList.add('dialog-open');
      this.root.append(el);
    });
  }

  showBag(state: GameState, cb: BagCallbacks, keys: KeyMap): void {
    const render = () => {
      const items: { id: string; name: string; desc: string; count: number }[] = [
        { id: 'orb', name: t('Puki Orb'), desc: t('Standard catch orb.'), count: state.bag.orb },
        { id: 'greatorb', name: t('Great Orb'), desc: t('Higher catch chance.'), count: state.bag.greatorb },
        { id: 'potion', name: t('Potion'), desc: t('Restores 30 HP.'), count: state.bag.potion },
        { id: 'berry', name: t('Berry'), desc: t('Heals 20 HP'), count: state.bag.berry },
        { id: 'evostone', name: t('Evolution Stone'), desc: t('Evolves a Pukimon.'), count: state.bag.evostone },
        { id: 'band', name: t('Power Band'), desc: t('Boosts Attack while held.'), count: state.bag.band },
        { id: 'shell', name: t('Guard Shell'), desc: t('Boosts Defense while held.'), count: state.bag.shell },
      ];
      const itemRows = items.map((it) => `<div class="menu-row">
        <div class="info">${icon(it.id, 18)} <b>${it.name}</b> <span class="sub">×${it.count}</span><div class="sub">${it.desc}</div></div>
      </div>`).join('');
      const partyRows = state.party.map((p, i) => {
        const sp = SPECIES[p.species];
        const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
        const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
        const canPotion = state.bag.potion > 0 && p.hp > 0 && p.hp < p.maxHp;
        const canStone = state.bag.evostone > 0 && !!sp.evolvesTo;
        const heldTxt = p.held ? t(p.held === 'band' ? 'Held: Band' : p.held === 'shell' ? 'Held: Shell' : 'Held: Berry') : t('Hold');
        return `<div class="menu-row party-row${i === 0 ? ' lead' : ''}" draggable="true" data-party-row="${i}">
          <span class="drag-grip" aria-hidden="true">⋮⋮</span>
          <img class="portrait-sm${p.shiny ? ' shiny' : ''}" src="${portraitUrl(p.species)}" alt="">
          <div class="info">
            <b>${p.shiny ? '★ ' : ''}${pukiName(p)}</b> ${i === 0 ? `<span class="lead-pill">${t('Lead')}</span>` : ''} <span class="sub">Lv.${p.level} · ${TYPE_NAMES[sp.type]} · ${p.hp}/${p.maxHp} HP · ♥${p.friendship ?? 70}</span>
            <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
          </div>
          <div class="row-actions">
            ${i === 0 ? '' : `<button class="btn alt" data-lead="${i}">★ ${t('Set Lead')}</button>`}
            <button class="btn alt" data-potion="${i}" ${canPotion ? '' : 'disabled'}>${icon('potion', 14)} ${t('Potion')}</button>
            <button class="btn alt" data-hold="${i}" ${p.held || state.bag.band > 0 || state.bag.shell > 0 || state.bag.berry > 0 ? '' : 'disabled'}>${heldTxt}</button>
            <button class="btn alt" data-evolve="${i}" ${canStone ? '' : 'disabled'}>${icon('medal', 13)} ${t('Stone')}</button>
          </div>
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('box', 22)} ${t('Bag')}</h2><span class="sub" style="color:#9fb2c8">${icon('coin', 13)} <b>${state.coins}</b> · ${t('Close')}: ${keyLabel(keys.bag)} / Esc</span></div>
        <h3 style="margin:10px 0 6px;font-size:15px;color:#ffcf4a">${t('Items')}</h3>
        <div class="menu-list bag-items">${itemRows}</div>
        <h3 style="margin:10px 0 6px;font-size:15px;color:#ffcf4a">${t('Party')}</h3>
        <div class="lead-drop" data-lead-drop>${t('Drag here to set as Lead')}</div>
        <div class="menu-list">${partyRows}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-potion]').forEach((b) => {
        b.onclick = () => { cb.onUsePotion(Number(b.dataset.potion)); render(); };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach((b) => {
        b.onclick = () => { cb.onHold(Number(b.dataset.hold)); render(); };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-evolve]').forEach((b) => {
        b.onclick = () => { cb.onEvolve(Number(b.dataset.evolve)); render(); };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-lead]').forEach((b) => {
        b.onclick = () => { cb.onReorder(Number(b.dataset.lead), 0); render(); };
      });
      const rows = panel.querySelectorAll<HTMLElement>('[data-party-row]');
      rows.forEach((row) => {
        const idx = Number(row.dataset.partyRow);
        row.addEventListener('dragstart', (e) => {
          dragFrom = idx;
          row.classList.add('dragging');
          e.dataTransfer?.setData('text/plain', String(idx));
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          dragFrom = -1;
          row.classList.remove('dragging');
        });
        row.addEventListener('dragover', (e) => {
          if (dragFrom < 0) return;
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          if (dragFrom < 0 || dragFrom === idx) return;
          const from = dragFrom;
          dragFrom = -1;
          cb.onReorder(from, idx);
          render();
        });
      });
      const leadDrop = panel.querySelector<HTMLElement>('[data-lead-drop]');
      if (leadDrop) {
        leadDrop.addEventListener('dragover', (e) => {
          if (dragFrom < 0) return;
          e.preventDefault();
          leadDrop.classList.add('drag-over');
        });
        leadDrop.addEventListener('dragleave', () => leadDrop.classList.remove('drag-over'));
        leadDrop.addEventListener('drop', (e) => {
          e.preventDefault();
          if (dragFrom < 0) return;
          const from = dragFrom;
          dragFrom = -1;
          if (from !== 0) cb.onReorder(from, 0);
          render();
        });
      }
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => cb.onClose();
    };
    let dragFrom = -1;
    render();
  }

  openMenu(state: GameState, cb: MenuCallbacks, audio: AudioSettings, activeSlot: number, a11y: A11ySettings, keys: KeyMap, pad: PadSettings, quality: GraphicsQuality = 'high', fast = false, petHidden = false, touch: TouchSettings = DEFAULT_TOUCH, bloom = false, style: RenderStyle = 'pbr'): void {
    this.closeMenu();
    const el = document.createElement('div');
    el.className = 'overlay';
    const panel = document.createElement('div');
    panel.className = 'panel menu-tabbed';
    el.append(panel);
    let menuTab: 'party' | 'quick' | 'display' | 'keys' | 'gamepad' | 'touch' | 'data' = 'party';
    const render = () => {
      const rows = state.party.map((p, i) => {
        const sp = SPECIES[p.species];
        const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
        const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
        const canPotion = state.bag.potion > 0 && p.hp > 0 && p.hp < p.maxHp;
        return `<div class="menu-row">
          <img class="portrait-sm" src="${portraitUrl(p.species)}" alt="">
          <div class="info">
            <b>${p.shiny ? '★ ' : ''}${pukiName(p)}</b> ${p.status ? `<span class="status-pill status-${p.status}">${STATUS_NAMES[p.status]}</span>` : ''} <span class="sub">Lv.${p.level} · ${TYPE_NAMES[sp.type]} · ${p.hp}/${p.maxHp} HP · ${p.xp}/${p.level * p.level * 6} XP · ♥${p.friendship ?? 70} · ${ABILITY_NAMES[sp.ability]}</span>
            <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
          </div>
          <div class="row-actions">
            <button class="btn alt" data-potion="${i}" ${canPotion ? '' : 'disabled'}>${icon('potion', 14)} ${t('Potion')}</button>
            <button class="btn alt" data-hold="${i}" ${p.held || state.bag.band > 0 || state.bag.shell > 0 || state.bag.berry > 0 ? '' : 'disabled'}>${p.held ? t(p.held === 'band' ? 'Held: Band' : p.held === 'shell' ? 'Held: Shell' : 'Held: Berry') : t('Hold')}</button>
            <button class="btn alt" data-evolve="${i}" ${state.bag.evostone > 0 && SPECIES[p.species].evolvesTo ? '' : 'disabled'}>${icon('medal', 13)} ${t('Stone')}</button>
            <button class="btn alt" data-rename="${i}">✎ ${t('Name')}</button>
            <button class="btn alt" data-release="${i}" ${state.party.length <= 1 ? 'disabled' : ''}>${t('Release')}</button>
          </div>
        </div>`;
      }).join('');
      const dex = state.dex ?? {};
      const totalSpecies = Object.keys(SPECIES).length;
      const seenCount = Object.values(dex).filter((v) => v === 'seen' || v === 'caught').length;
      const caughtCount = Object.values(dex).filter((v) => v === 'caught').length;
      let tabBody = '';
      if (menuTab === 'party') {
        tabBody = `<div class="menu-list">${rows}</div>`;
      } else if (menuTab === 'quick') {
        tabBody = `
          <div class="settings-grid">
            <label class="setting-row">${t('Language')}</label>
            <select class="quality-select" data-lang>
              ${(['en', 'id', 'jv'] as Lang[]).map((l) => `<option value="${l}" ${getLang() === l ? 'selected' : ''}>${LANG_LABELS[l]}</option>`).join('')}
            </select>
            <label class="setting-row"><input type="checkbox" data-music-on ${audio.musicOn ? 'checked' : ''}> ${t('Music')}</label>
            <input type="range" min="0" max="100" value="${Math.round(audio.musicVol * 100)}" data-music-vol>
            <label class="setting-row"><input type="checkbox" data-sfx-on ${audio.sfxOn ? 'checked' : ''}> ${t('SFX')}</label>
            <input type="range" min="0" max="100" value="${Math.round(audio.sfxVol * 100)}" data-sfx-vol>
            <label class="setting-row"><input type="checkbox" data-fast ${fast ? 'checked' : ''}> ${t('Fast text')}</label>
            <span class="sub">${t('Battle & dialog text appears quickly')}</span>
            <label class="setting-row"><input type="checkbox" data-pet-hidden ${petHidden ? 'checked' : ''}> ${t('Pukimon in bag')}</label>
            <span class="sub">${t('Hide your follower as if tucked into your bag')}</span>
          </div>
          <div class="menu-actions"><button class="btn alt" data-outfit>${t('Outfit')} ${(state.outfit ?? 0) + 1}/5</button></div>`;
      } else if (menuTab === 'display') {
        tabBody = `
          <div class="settings-grid">
            <label class="setting-row">${t('Graphics quality')}</label>
            <select class="quality-select" data-quality>
              <option value="low" ${quality === 'low' ? 'selected' : ''}>${t('Low (fastest)')}</option>
              <option value="medium" ${quality === 'medium' ? 'selected' : ''}>${t('Medium (balanced)')}</option>
              <option value="high" ${quality === 'high' ? 'selected' : ''}>${t('High (sharp + shadows)')}</option>
            </select>
            <label class="setting-row"><input type="checkbox" data-bloom ${bloom ? 'checked' : ''}> ${t('Cinematic bloom & grading')}</label>
            <span class="sub">${t('Adds soft glow and color grading; slightly heavier')}</span>
            <label class="setting-row"><input type="checkbox" data-style ${style === 'toon' ? 'checked' : ''}> ${t('Stylized cel shading')}</label>
            <span class="sub">${t('Toon bands + outlines instead of realistic PBR')}</span>
            <label class="setting-row"><input type="checkbox" data-a11y-motion ${a11y.reduceMotion ? 'checked' : ''}> ${t('Reduce motion')}</label>
            <span class="sub">${t('Disables UI animations and camera shake')}</span>
            <label class="setting-row"><input type="checkbox" data-a11y-text ${a11y.largeText ? 'checked' : ''}> ${t('Large text')}</label>
            <span class="sub">${t('Scales UI larger')}</span>
            <label class="setting-row"><input type="checkbox" data-a11y-contrast ${a11y.contrast ? 'checked' : ''}> ${t('High contrast')}</label>
            <span class="sub">${t('Stronger borders and brighter text')}</span>
          </div>
          <div class="menu-actions">
            <button class="btn alt" data-map>${icon('map', 14)} ${t('Map')}</button>
            <button class="btn alt" data-journal>${icon('journal', 14)} ${t('Journal')}</button>
            <button class="btn alt" data-ach>${icon('medal', 14)} ${t('Medals')} (${achievementCount(state)}/${ACHIEVEMENTS.length})</button>
            <button class="btn alt" data-box>${icon('box', 14)} ${t('Box')} (${state.box.length})</button>
          </div>`;
      } else if (menuTab === 'keys') {
        tabBody = `<div class="key-grid">
          ${([['interact', 'Interact'], ['fish', 'Fish'], ['bag', 'Bag'], ['pet', 'Pet'], ['hint', 'Hide hints'], ['journal', 'Journal'], ['map', 'Map'], ['sound', 'Sound'], ['menu', 'Menu']] as const).map(([k, label]) => `
            <label class="key-row">${t(label)}
              <select data-key="${k}">${KEY_OPTIONS.map((o) => `<option value="${o.code}" ${keys[k] === o.code ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
            </label>`).join('')}
        </div>`;
      } else if (menuTab === 'gamepad') {
        tabBody = padSettingsHtml(pad);
      } else if (menuTab === 'touch') {
        tabBody = touchSettingsHtml(touch);
      } else {
        tabBody = `<div class="menu-actions">
          ${[1, 2, 3].map((sl) => `<button class="btn ${sl === activeSlot ? '' : 'alt'}" data-save="${sl}">${t('Save Slot {n}', { n: sl })}</button>`).join('')}
          <button class="btn alt" data-export>${t('Export')}</button>
          <button class="btn alt" data-import>${t('Import')}</button>
          <button class="btn alt" data-export-puki>${t('Export .puki')}</button>
          <button class="btn alt" data-import-puki>${t('Import .puki')}</button>
          <button class="btn alt" data-restore-backup>${t('Restore Backup')}</button>
          <button class="btn alt" data-export-settings>${t('Export Settings')}</button>
          <button class="btn alt" data-import-settings>${t('Import Settings')}</button>
        </div>`;
      }
      panel.innerHTML = `
        <div class="menu-head"><h2>${t('Pause Menu')}</h2><span class="stats-line">${t('Dex')}: <b>${seenCount}/${totalSpecies}</b> ${t('seen')} · <b>${caughtCount}</b> ${t('caught')} · ${icon('coin', 13)} <b>${state.coins}</b> · ${icon('orb', 13)} <b>${state.bag.orb}</b></span></div>
        ${this.tabsHtml(menuTab, [['party', 'Party'], ['quick', 'Quick'], ['display', 'Display'], ['keys', 'Keys'], ['gamepad', 'Gamepad'], ['touch', 'Touch'], ['data', 'Data']])}
        <div class="tab-body${tabBody.includes('touch-layout') ? ' tab-scroll' : ''}">${tabBody}</div>
        <div class="menu-foot"><button class="btn" data-close>${t('Resume')}</button></div>`;
      panel.querySelectorAll<HTMLButtonElement>('[data-potion]').forEach((b) => {
        b.onclick = () => {
          cb.onUsePotion(Number(b.dataset.potion));
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach((b) => {
        b.onclick = () => {
          cb.onHold(Number(b.dataset.hold));
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-evolve]').forEach((b) => {
        b.onclick = () => {
          cb.onEvolve(Number(b.dataset.evolve));
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-rename]').forEach((b) => {
        b.onclick = () => {
          cb.onRename(Number(b.dataset.rename));
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-release]').forEach((b) => {
        b.onclick = () => {
          cb.onRelease(Number(b.dataset.release));
          render();
        };
      });
      const langSel = panel.querySelector<HTMLSelectElement>('[data-lang]');
      if (langSel) langSel.onchange = () => { cb.onLang(langSel.value as Lang); render(); };
      panel.querySelector<HTMLButtonElement>('[data-export-puki]')?.addEventListener('click', () => cb.onExportPuki());
      panel.querySelector<HTMLButtonElement>('[data-import-puki]')?.addEventListener('click', () => cb.onImportPuki());
      panel.querySelector<HTMLButtonElement>('[data-restore-backup]')?.addEventListener('click', () => cb.onRestoreBackup());
      panel.querySelector<HTMLButtonElement>('[data-export-settings]')?.addEventListener('click', () => cb.onExportSettings());
      panel.querySelector<HTMLButtonElement>('[data-import-settings]')?.addEventListener('click', () => cb.onImportSettings());
      const audioNow = (): AudioSettings => ({
        musicOn: panel.querySelector<HTMLInputElement>('[data-music-on]')!.checked,
        sfxOn: panel.querySelector<HTMLInputElement>('[data-sfx-on]')!.checked,
        musicVol: Number(panel.querySelector<HTMLInputElement>('[data-music-vol]')!.value) / 100,
        sfxVol: Number(panel.querySelector<HTMLInputElement>('[data-sfx-vol]')!.value) / 100,
      });
      panel.querySelectorAll<HTMLInputElement>('[data-music-on],[data-sfx-on],[data-music-vol],[data-sfx-vol]').forEach((inp) => {
        inp.oninput = () => cb.onAudio(audioNow());
        inp.onchange = () => cb.onAudio(audioNow());
      });
      const a11yNow = (): A11ySettings => ({
        reduceMotion: panel.querySelector<HTMLInputElement>('[data-a11y-motion]')!.checked,
        largeText: panel.querySelector<HTMLInputElement>('[data-a11y-text]')!.checked,
        contrast: panel.querySelector<HTMLInputElement>('[data-a11y-contrast]')!.checked,
      });
      panel.querySelectorAll<HTMLInputElement>('[data-a11y-motion],[data-a11y-text],[data-a11y-contrast]').forEach((inp) => {
        inp.onchange = () => cb.onA11y(a11yNow());
      });
      panel.querySelector<HTMLSelectElement>('[data-quality]')?.addEventListener('change', (e) => {
        cb.onQuality((e.target as HTMLSelectElement).value as GraphicsQuality);
      });
      panel.querySelector<HTMLInputElement>('[data-bloom]')?.addEventListener('change', (e) => {
        bloom = (e.target as HTMLInputElement).checked;
        cb.onBloom(bloom);
      });
      panel.querySelector<HTMLInputElement>('[data-style]')?.addEventListener('change', (e) => {
        style = (e.target as HTMLInputElement).checked ? 'toon' : 'pbr';
        cb.onStyle(style);
      });
      panel.querySelector<HTMLInputElement>('[data-fast]')?.addEventListener('change', (e) => {
        fast = (e.target as HTMLInputElement).checked;
        cb.onFast(fast);
      });
      panel.querySelector<HTMLInputElement>('[data-pet-hidden]')?.addEventListener('change', (e) => {
        petHidden = (e.target as HTMLInputElement).checked;
        cb.onPetHidden(petHidden);
      });
      panel.querySelectorAll<HTMLSelectElement>('[data-key]').forEach((sel) => {
        sel.onchange = () => {
          const next: KeyMap = { ...keys };
          const field = sel.dataset.key as keyof KeyMap;
          next[field] = sel.value;
          keys = next;
          cb.onKeys(next);
        };
      });
      const padCtrl = panel.querySelector<HTMLSelectElement>('[data-pad-controller]');
      if (padCtrl) padCtrl.onchange = () => { pad = { ...pad, controller: Number(padCtrl.value) }; cb.onPad(pad); };
      const padRumble = panel.querySelector<HTMLInputElement>('[data-pad-rumble]');
      if (padRumble) padRumble.onchange = () => { pad = { ...pad, rumble: padRumble.checked }; cb.onPad(pad); };
      const padDz = panel.querySelector<HTMLInputElement>('[data-pad-deadzone]');
      if (padDz) {
        const applyDz = () => {
          const out = panel.querySelector<HTMLElement>('[data-pad-dz-label]');
          if (out) out.textContent = `${padDz.value}%`;
          pad = { ...pad, deadzone: Number(padDz.value) / 100 };
          cb.onPad(pad);
        };
        padDz.oninput = applyDz;
        padDz.onchange = applyDz;
      }
      panel.querySelectorAll<HTMLSelectElement>('[data-pad-btn]').forEach((sel) => {
        sel.onchange = () => {
          pad = { ...pad, buttons: { ...pad.buttons, [sel.dataset.padBtn as PadAction]: Number(sel.value) } };
          cb.onPad(pad);
        };
      });
      bindTouchSettings(panel, () => touch, (next) => { touch = next; cb.onTouch(next); });
      panel.querySelector<HTMLButtonElement>('[data-map]')?.addEventListener('click', () => cb.onMap());
      panel.querySelector<HTMLButtonElement>('[data-journal]')?.addEventListener('click', () => cb.onJournal());
      panel.querySelector<HTMLButtonElement>('[data-ach]')?.addEventListener('click', () => cb.onAchievements());
      panel.querySelector<HTMLButtonElement>('[data-box]')?.addEventListener('click', () => cb.onBox());
      panel.querySelector<HTMLButtonElement>('[data-outfit]')?.addEventListener('click', () => {
        cb.onOutfit();
        render();
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-save]').forEach((b) => {
        b.onclick = () => {
          const sl = Number(b.dataset.save);
          cb.onSaveSlot(sl);
          activeSlot = sl;
          render();
        };
      });
      panel.querySelector<HTMLButtonElement>('[data-export]')?.addEventListener('click', () => cb.onExport());
      panel.querySelector<HTMLButtonElement>('[data-import]')?.addEventListener('click', () => cb.onImport());
      panel.querySelector<HTMLButtonElement>('[data-close]')?.addEventListener('click', () => cb.onClose());
      this.bindTabs(panel, (tab) => { menuTab = tab as typeof menuTab; render(); });
    };
    render();
    this.modal = el;
    this.root.append(el);
  }

  closeMenu(): void {
    this.modal?.remove();
    this.modal = null;
  }

  private openModalPanel(html: string): HTMLElement {
    this.closeMenu();
    const el = document.createElement('div');
    el.className = 'overlay';
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = html;
    el.append(panel);
    this.modal = el;
    this.root.append(el);
    return panel;
  }

  chooseReplaceMove(p: PukiInst, moveId: string): Promise<number | null> {
    return new Promise((resolve) => {
      const nm = MOVES[moveId];
      const rows = p.moves.map((id, i) => {
        const m = MOVES[id];
        const pp = p.pp?.[i] ?? maxPp(id);
        return `<button class="btn alt" data-rep="${i}" style="width:100%;justify-content:space-between">${m.name} <span class="sub">${TYPE_NAMES[m.type]} · PWR ${m.power || '—'} · PP ${pp}/${m.pp}</span></button>`;
      }).join('');
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:520px">
        <div class="menu-head"><h2>${t('Learn {move}?', { move: nm.name })}</h2></div>
        <p class="sub" style="margin:6px 0 12px">${nm.desc} (${TYPE_NAMES[nm.type]} · ${nm.power > 0 ? `PWR ${nm.power}` : 'STATUS'} · PP ${nm.pp})</p>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions"><button class="btn" data-skip>${t("Don't learn")}</button></div>
      </div>`;
      const finish = (idx: number | null) => { el.remove(); resolve(idx); };
      el.querySelectorAll<HTMLButtonElement>('[data-rep]').forEach((b) => {
        b.onclick = () => finish(Number(b.dataset.rep));
      });
      el.querySelector<HTMLButtonElement>('[data-skip]')!.onclick = () => finish(null);
      this.root.append(el);
    });
  }

  promptText(title: string, initial = '', placeholder = 'Enter name'): Promise<string | null> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:420px">
        <div class="menu-head"><h2>${tr(title)}</h2></div>
        <input class="text-input" data-text value="${initial.replace(/"/g, '&quot;')}" placeholder="${placeholder}" maxlength="16" style="width:100%;margin:10px 0">
        <div class="menu-actions"><button class="btn alt" data-cancel>${t('Cancel')}</button><button class="btn" data-ok>${t('OK')}</button></div>
      </div>`;
      const inp = el.querySelector<HTMLInputElement>('[data-text]')!;
      const finish = (v: string | null) => { el.remove(); resolve(v); };
      el.querySelector<HTMLButtonElement>('[data-ok]')!.onclick = () => finish(inp.value);
      el.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => finish(null);
      inp.onkeydown = (e) => {
        if (e.key === 'Enter') finish(inp.value);
        if (e.key === 'Escape') finish(null);
      };
      this.root.append(el);
      inp.focus();
      inp.select();
    });
  }

  showCopyModal(title: string, text: string): Promise<void> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:560px">
        <div class="menu-head"><h2>${tr(title)}</h2></div>
        <textarea class="text-input text-area" data-text readonly rows="7" style="width:100%;margin:10px 0;resize:vertical"></textarea>
        <div class="menu-actions"><button class="btn" data-copy>${t('Copy')}</button><button class="btn alt" data-close>${t('Done')}</button></div>
      </div>`;
      const ta = el.querySelector<HTMLTextAreaElement>('[data-text]')!;
      ta.value = text;
      const finish = () => { el.remove(); resolve(); };
      el.querySelector<HTMLButtonElement>('[data-close]')!.onclick = finish;
      el.querySelector<HTMLButtonElement>('[data-copy]')!.onclick = () => {
        const ok = () => this.showToast(t('Copied!'));
        const legacy = () => {
          ta.focus();
          ta.select();
          try {
            if (document.execCommand('copy')) ok();
            else this.showToast(t('Copy failed — select the text and copy manually.'));
          } catch {
            this.showToast(t('Copy failed — select the text and copy manually.'));
          }
        };
        if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(text).then(ok, legacy);
        else legacy();
      };
      this.root.append(el);
    });
  }

  promptTextarea(title: string, placeholder = ''): Promise<string | null> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:560px">
        <div class="menu-head"><h2>${tr(title)}</h2></div>
        <textarea class="text-input text-area" data-text rows="7" placeholder="${escAttr(placeholder)}" style="width:100%;margin:10px 0;resize:vertical"></textarea>
        <div class="menu-actions"><button class="btn alt" data-cancel>${t('Cancel')}</button><button class="btn alt" data-paste>${t('Paste')}</button><button class="btn" data-ok>${t('OK')}</button></div>
      </div>`;
      const ta = el.querySelector<HTMLTextAreaElement>('[data-text]')!;
      const finish = (v: string | null) => { el.remove(); resolve(v); };
      el.querySelector<HTMLButtonElement>('[data-ok]')!.onclick = () => finish(ta.value.trim() || null);
      el.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => finish(null);
      el.querySelector<HTMLButtonElement>('[data-paste]')!.onclick = () => {
        if (!navigator.clipboard?.readText) {
          this.showToast(t('Clipboard unavailable — paste manually.'));
          ta.focus();
          return;
        }
        void navigator.clipboard.readText().then(
          (v) => { ta.value = v; ta.focus(); },
          () => { this.showToast(t('Clipboard unavailable — paste manually.')); ta.focus(); },
        );
      };
      ta.onkeydown = (e) => {
        if (e.key === 'Escape') finish(null);
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) finish(ta.value.trim() || null);
      };
      this.root.append(el);
      ta.focus();
    });
  }

  chooseRelearnMove(p: PukiInst, options: string[]): Promise<string | null> {
    return new Promise((resolve) => {
      const rows = options.map((id) => {
        const m = MOVES[id];
        return `<button class="btn alt" data-mv="${id}" style="width:100%;justify-content:space-between">${m.name} <span class="sub">${TYPE_NAMES[m.type]} · PWR ${m.power || '—'} · PP ${m.pp}</span></button>`;
      }).join('');
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:520px">
        <div class="menu-head"><h2>${t('Relearn a move — {name}', { name: pukiName(p) })}</h2><span class="sub" style="color:#9fb2c8">${t('{n} coins', { n: RELEARN_COST })}</span></div>
        <div class="menu-list">${rows || `<div class="menu-row"><div class="info"><span class="sub">${t('No moves to relearn.')}</span></div></div>`}</div>
        <div class="menu-actions"><button class="btn" data-cancel>${t('Cancel')}</button></div>
      </div>`;
      const finish = (v: string | null) => { el.remove(); resolve(v); };
      el.querySelectorAll<HTMLButtonElement>('[data-mv]').forEach((b) => {
        b.onclick = () => finish(b.dataset.mv!);
      });
      el.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => finish(null);
      this.root.append(el);
    });
  }

  askConfirm(title: string, text: string, yesLabel = 'Yes', noLabel = 'No'): Promise<boolean> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:440px">
        <div class="menu-head"><h2>${title}</h2></div>
        <p class="sub" style="margin:8px 0 14px;color:#c8d6e6">${text}</p>
        <div class="menu-actions"><button class="btn alt" data-no>${noLabel}</button><button class="btn" data-yes>${yesLabel}</button></div>
      </div>`;
      const finish = (v: boolean) => { el.remove(); resolve(v); };
      el.querySelector<HTMLButtonElement>('[data-yes]')!.onclick = () => finish(true);
      el.querySelector<HTMLButtonElement>('[data-no]')!.onclick = () => finish(false);
      this.root.append(el);
    });
  }

  choosePartyMember(party: PukiInst[], excludeUid?: string): Promise<number | null> {
    return new Promise((resolve) => {
      const rows = party.map((p, i) => {
        const sp = SPECIES[p.species];
        const disabled = p.uid === excludeUid;
        return `<button class="btn alt" data-pm="${i}" style="width:100%;justify-content:space-between" ${disabled ? 'disabled' : ''}>${pukiName(p)} <span class="sub">Lv.${p.level} · ${TYPE_NAMES[sp.type]}${disabled ? ` · ${t('selected')}` : ''}</span></button>`;
      }).join('');
      const el = document.createElement('div');
      el.className = 'overlay';
      el.innerHTML = `<div class="panel" style="max-width:520px">
        <div class="menu-head"><h2>${t('Choose a partner')}</h2></div>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions"><button class="btn" data-cancel>${t('Cancel')}</button></div>
      </div>`;
      const finish = (v: number | null) => { el.remove(); resolve(v); };
      el.querySelectorAll<HTMLButtonElement>('[data-pm]').forEach((b) => {
        b.onclick = () => finish(Number(b.dataset.pm));
      });
      el.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => finish(null);
      this.root.append(el);
    });
  }

  showShop(state: GameState, onBuy: (item: ShopItemId) => void, onClose: () => void): void {
    const meta: Record<ShopItemId, { name: string; desc: string }> = {
      orb: { name: t('Puki Orb'), desc: t('Standard catch orb.') },
      greatorb: { name: t('Great Orb'), desc: t('Higher catch chance.') },
      potion: { name: t('Potion'), desc: t('Restores 30 HP.') },
      berry: { name: t('Berry'), desc: t('Heals 20 HP') },
      band: { name: t('Power Band'), desc: t('Boosts Attack while held.') },
      shell: { name: t('Guard Shell'), desc: t('Boosts Defense while held.') },
      bike: { name: t('Puki Bike'), desc: t('Faster travel while holding Shift. Fewer wild encounters.') },
      worldmap: { name: t('World Map'), desc: t('Unlocks Fast Travel to visited regions. Caves stay walk-only.') },
      returncharm: { name: t('Return Charm'), desc: t('3 uses: return to Palmwind Town from anywhere.') },
    };
    const items = SHOP_ITEMS.map((it) => ({ ...it, ...meta[it.id] }));
    const render = () => {
      const rows = items.map((it) => {
        const count = it.id === 'orb' ? state.bag.orb : it.id === 'greatorb' ? state.bag.greatorb : it.id === 'potion' ? state.bag.potion : it.id === 'berry' ? state.bag.berry : it.id === 'band' ? state.bag.band : it.id === 'shell' ? state.bag.shell : it.id === 'returncharm' ? (state.returnCharges ?? 0) : 0;
        const owned = it.id === 'bike' || it.id === 'worldmap' ? (state.flags[it.id === 'bike' ? 'has_bike' : 'has_worldmap'] ? t('Owned') : '—') : `×${count}`;
        const disabled = state.coins < it.price || (it.id === 'bike' && !!state.flags['has_bike']) || (it.id === 'worldmap' && !!state.flags['has_worldmap']);
        const iconName = it.id === 'bike' ? 'pet' : it.id === 'worldmap' ? 'map' : it.id === 'returncharm' ? 'coin' : it.id;
        return `<div class="menu-row">
          <div class="info">${icon(iconName, 18)} <b>${it.name}</b> <span class="sub">${owned} · ${it.desc}</span></div>
          <button class="btn alt" data-buy="${it.id}" ${disabled ? 'disabled' : ''}>${it.price} ${t('coins')}</button>
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${t('Palmwind Supplies')}</h2><span class="sub" style="color:#9fb2c8">${icon('coin', 13)} ${t('coins')}: <b>${state.coins}</b></span></div>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Leave')}</button></div>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
        b.onclick = () => {
          onBuy(b.dataset.buy as ShopItemId);
          render();
        };
      });
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showJournal(
    state: GameState,
    onClose: () => void,
    onTravel?: (mapId: string) => void,
    onOpenMap?: () => void,
  ): void {
    const entries = journalEntries(state);
    let trackedId = getTrackedObjective();
    if (!entries.some((e) => e.id === trackedId)) trackedId = null;
    let tab = 'main';

    const render = () => {
      const tracked = entries.find((e) => e.id === trackedId) ?? null;
      const travelId = tracked ? guideTravelMap(tracked, state) : null;
      const list = entries.filter((e) => (tab === 'main') !== e.id.startsWith('quest_'));
      const rows = list.map((e) => {
        const active = e.id === trackedId;
        return `<div class="menu-row journal-row${active ? ' active' : ''}${e.done ? ' done' : ''}">
          <div class="info"><b>${e.done ? '✓' : '○'} ${e.title}</b><div class="sub">${e.hint}</div></div>
          <button class="btn alt journal-track-btn" data-track="${e.id}" ${active ? 'disabled' : ''}>${active ? t('Tracking') : t('Track')}</button>
        </div>`;
      }).join('');
      const guideHtml = tracked
        ? `<h3>${t('Active Guide')}</h3>
           <div class="journal-guide-title">${tracked.done ? '✓' : '★'} ${tracked.title}</div>
           <div class="sub journal-guide-place">${t('Objective')}: ${mapLabel(tracked.guide.mapId)} (${tracked.guide.x}, ${tracked.guide.z})${isCaveMap(tracked.guide.mapId) ? ` · ${t('Cave')}` : ''}</div>
           <ol class="journal-steps">${guideSteps(tracked).map((s) => `<li>${s}</li>`).join('')}</ol>
           <div class="journal-guide-actions">
             ${travelId ? `<button class="btn" data-jtravel="${travelId}">${t('Fast Travel')}: ${mapLabel(travelId)}</button>` : ''}
             <button class="btn alt" data-jmap>${t('Show on Map')}</button>
             <button class="btn alt" data-juntrack>${t('Stop Tracking')}</button>
           </div>`
        : `<h3>${t('Active Guide')}</h3>
           <div class="sub">${t('Track any objective to see step-by-step directions and a map marker.')}</div>`;
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('journal', 22)} ${t('Journal')}</h2><span class="sub" style="color:#9fb2c8">${entries.filter((e) => e.done).length}/${entries.length} ${t('complete')}</span></div>
        ${this.tabsHtml(tab, [['main', 'Main'], ['side', 'Side Quests']])}
        <div class="journal-grid">
          <div class="journal-guide">${guideHtml}</div>
          <div class="journal-list">${rows}</div>
        </div>
        <div class="menu-foot"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.classList.add('journal-panel');
      this.bindTabs(panel, (id) => { tab = id; render(); });
      panel.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((b) => {
        b.onclick = () => {
          trackedId = trackedId === b.dataset.track ? null : b.dataset.track!;
          setTrackedObjective(trackedId);
          render();
        };
      });
      const jt = panel.querySelector<HTMLButtonElement>('[data-jtravel]');
      if (jt) jt.onclick = () => { if (travelId && onTravel) onTravel(travelId); };
      const jm = panel.querySelector<HTMLButtonElement>('[data-jmap]');
      if (jm) jm.onclick = () => { onOpenMap?.(); };
      const ju = panel.querySelector<HTMLButtonElement>('[data-juntrack]');
      if (ju) ju.onclick = () => { trackedId = null; setTrackedObjective(null); render(); };
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showAchievements(state: GameState, onToggleHat: () => void, onClose: () => void): void {
    const unlocked = isHatUnlocked(state);
    const equipped = !!state.flags['hat_equipped'];
    const render = () => {
      const rows = ACHIEVEMENTS.map((a) => {
        const done = a.done(state);
        return `<div class="menu-row">
          <div class="info"><b>${done ? '★' : '☆'} ${tr(a.title)}</b><div class="sub">${tr(a.desc)}</div></div>
          <span class="sub" style="color:${done ? '#5fe08a' : '#6f8094'}">${done ? t('Unlocked') : t('Locked')}</span>
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('medal', 22)} ${t('Medals')}</h2><span class="sub" style="color:#9fb2c8">${achievementCount(state)}/${ACHIEVEMENTS.length} ${t('earned')}</span></div>
        <div class="menu-list">${rows}</div>
        <div class="menu-row">
          <div class="info">${icon('hat', 18)} <b>${t('Cosmetic Propeller Hat')}</b><div class="sub">${unlocked ? (equipped ? t('Equipped on your trainer.') : t('Unlocked! Put it on for maximum silliness.')) : t('Unlock 3 medals to earn the hat.')}</div></div>
          <button class="btn ${equipped ? 'danger' : ''}" data-hat ${unlocked ? '' : 'disabled'}>${equipped ? t('Take Off') : t('Wear Hat')}</button>
        </div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.querySelector<HTMLButtonElement>('[data-hat]')!.onclick = () => {
        if (!unlocked) return;
        onToggleHat();
        render();
      };
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showBox(state: GameState, onChange: () => void, onClose: () => void): void {
    let sortMode: 'level' | 'name' | 'type' = 'level';
    let query = '';
    let boxDrag: { kind: 'box' | 'party'; index: number } | null = null;
    const presets = state.presets ?? (state.presets = [[], [], []]);
    while (presets.length < 3) presets.push([]);
    const render = () => {
      const sorted = [...state.box].sort((a, b) => {
        const sa = SPECIES[a.species], sb = SPECIES[b.species];
        if (sortMode === 'level') return b.level - a.level || sa.name.localeCompare(sb.name);
        if (sortMode === 'name') return sa.name.localeCompare(sb.name);
        return sa.type.localeCompare(sb.type) || sa.name.localeCompare(sb.name);
      });
      const boxRows = sorted.length
        ? sorted.map((p) => {
            const sp = SPECIES[p.species];
            const i = state.box.indexOf(p);
            const full = state.party.length >= 6;
            const search = `${pukiName(p)} ${p.species} ${sp.name} ${sp.type} Lv.${p.level}`.toLowerCase();
            return `<div class="menu-row party-row" draggable="true" data-boxrow data-boxdrag="${i}" data-search="${search}">
              <span class="drag-grip" aria-hidden="true">⋮⋮</span>
              <img class="portrait-sm${p.shiny ? ' shiny' : ''}" src="${portraitUrl(p.species)}" alt="">
              <div class="info"><b>${p.shiny ? '★ ' : ''}${pukiName(p)}</b> ${p.status ? `<span class="status-pill status-${p.status}">${STATUS_NAMES[p.status]}</span>` : ''} <span class="sub">Lv.${p.level} · ${sp.type} · ${p.hp}/${p.maxHp} HP · ♥${p.friendship ?? 70}${p.held ? ` · ${p.held === 'band' ? 'Band' : p.held === 'shell' ? 'Shell' : 'Berry'}` : ''}</span></div>
              <button class="btn alt" data-toparty="${i}" ${full ? 'disabled' : ''}>To Party</button>
              <button class="btn alt" data-boxname="${i}">✎</button>
              <button class="btn alt" data-boxrelease="${i}">${t('Release')}</button>
            </div>`;
          }).join('')
        : '<div class="menu-row"><div class="info"><span class="sub">Box is empty. Caught Pukimon go here when your party is full.</span></div></div>';
      const partyRows = state.party.map((p, i) => {
        const last = state.party.length <= 1;
        return `<div class="menu-row party-row${i === 0 ? ' lead' : ''}" draggable="true" data-party-row="${i}">
          <span class="drag-grip" aria-hidden="true">⋮⋮</span>
          <img class="portrait-sm${p.shiny ? ' shiny' : ''}" src="${portraitUrl(p.species)}" alt="">
          <div class="info"><b>${p.shiny ? '★ ' : ''}${pukiName(p)}</b> ${i === 0 ? `<span class="lead-pill">${t('Lead')}</span>` : ''} <span class="sub">Lv.${p.level} · ${p.hp}/${p.maxHp} HP · ♥${p.friendship ?? 70}</span></div>
          <div class="row-actions">
            ${i === 0 ? '' : `<button class="btn alt" data-boxlead="${i}">★</button>`}
            <button class="btn alt" data-tobox="${i}" ${last ? 'disabled' : ''}>To Box</button>
          </div>
        </div>`;
      }).join('');
      const allOwned = [...state.party, ...state.box];
      const presetRows = [0, 1, 2].map((pi) => {
        const ids = presets[pi] ?? [];
        const members = ids.map((uid) => allOwned.find((p) => p.uid === uid)).filter((p): p is PukiInst => !!p);
        const names = members.map((p) => pukiName(p)).join(', ');
        const leadName = members[0] ? pukiName(members[0]) : '';
        return `<div class="menu-row">
          <div class="info"><b>${t('Preset {n}', { n: pi + 1 })}</b> ${leadName ? `<span class="lead-pill">${t('Lead')}: ${leadName}</span>` : ''} <span class="sub">${names || t('Empty preset')}</span></div>
          <button class="btn alt" data-preset-save="${pi}">${t('Save')}</button>
          <button class="btn alt" data-preset-load="${pi}" ${ids.length ? '' : 'disabled'}>${t('Load')}</button>
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${t('Puki Box')}</h2><span class="sub" style="color:#9fb2c8">${t('Party')} ${state.party.length}/6 · ${t('Box')} ${state.box.length}</span></div>
        <div class="row-actions" style="justify-content:flex-start;margin:8px 0 0">
          <button class="btn ${sortMode === 'level' ? '' : 'alt'}" data-sort="level">Sort Lv</button>
          <button class="btn ${sortMode === 'name' ? '' : 'alt'}" data-sort="name">Sort Name</button>
          <button class="btn ${sortMode === 'type' ? '' : 'alt'}" data-sort="type">Sort Type</button>
        </div>
        <div class="menu-row" style="margin-top:6px">
          <div class="info">${t('Search')}</div>
          <input class="quality-select" data-boxsearch placeholder="${t('Name, type, Lv…')}" value="${query.replace(/"/g, '&quot;')}">
        </div>
        <h3 style="margin:12px 0 6px;font-size:15px;color:#ffcf4a">${t('Box')}</h3>
        <div class="menu-list drop-zone" style="max-height:22vh" data-box-zone>${boxRows}</div>
        <h3 style="margin:8px 0 6px;font-size:15px;color:#ffcf4a">${t('Party')}</h3>
        <div class="sub" style="color:#9fb2c8;font-size:11px;margin-bottom:4px">${t('Drag to reorder · drop on Box/Party to swap')}</div>
        <div class="menu-list drop-zone" style="max-height:18vh" data-party-zone>${partyRows}</div>
        <h3 style="margin:8px 0 6px;font-size:15px;color:#ffcf4a">${t('Party Presets')}</h3>
        <div class="menu-list" style="max-height:18vh">${presetRows}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      const applyFilter = () => {
        const q = query.trim().toLowerCase();
        panel.querySelectorAll<HTMLElement>('[data-boxrow]').forEach((row) => {
          row.style.display = !q || (row.dataset.search ?? '').includes(q) ? '' : 'none';
        });
      };
      applyFilter();
      panel.querySelector<HTMLInputElement>('[data-boxsearch]')!.oninput = (e) => {
        query = (e.target as HTMLInputElement).value;
        applyFilter();
      };
      panel.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) => {
        b.onclick = () => {
          sortMode = b.dataset.sort as 'level' | 'name' | 'type';
          state.box = sorted;
          onChange();
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-preset-save]').forEach((b) => {
        b.onclick = () => {
          const pi = Number(b.dataset.presetSave);
          presets[pi] = state.party.map((p) => p.uid);
          onChange();
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-preset-load]').forEach((b) => {
        b.onclick = () => {
          const pi = Number(b.dataset.presetLoad);
          const ids = new Set(presets[pi] ?? []);
          const owned = [...state.party, ...state.box];
          const byUid = new Map(owned.map((p) => [p.uid, p]));
          const chosen = [...ids].map((uid) => byUid.get(uid)).filter((p): p is PukiInst => !!p).slice(0, 6);
          if (!chosen.length) return;
          const chosenSet = new Set(chosen.map((p) => p.uid));
          state.party = chosen;
          state.box = owned.filter((p) => !chosenSet.has(p.uid));
          onChange();
          this.showToast(t('Preset {n} loaded — lead: {mon}', { n: pi + 1, mon: pukiName(chosen[0]) }));
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-toparty]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.toparty);
          if (state.party.length >= 6) return;
          const p = state.box.splice(i, 1)[0];
          if (p) state.party.push(p);
          onChange();
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-tobox]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.tobox);
          if (state.party.length <= 1) return;
          const p = state.party.splice(i, 1)[0];
          if (p) state.box.push(p);
          onChange();
          render();
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-boxlead]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.boxlead);
          if (i <= 0 || i >= state.party.length) return;
          const [p] = state.party.splice(i, 1);
          if (p) state.party.unshift(p);
          onChange();
          render();
        };
      });
      const partyZone = panel.querySelector<HTMLElement>('[data-party-zone]');
      const boxZone = panel.querySelector<HTMLElement>('[data-box-zone]');
      panel.querySelectorAll<HTMLElement>('[data-boxdrag]').forEach((row) => {
        const idx = Number(row.dataset.boxdrag);
        row.addEventListener('dragstart', (e) => {
          boxDrag = { kind: 'box', index: idx };
          row.classList.add('dragging');
          e.dataTransfer?.setData('text/plain', `box:${idx}`);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          boxDrag = null;
          row.classList.remove('dragging');
        });
      });
      panel.querySelectorAll<HTMLElement>('[data-party-row]').forEach((row) => {
        const idx = Number(row.dataset.partyRow);
        row.addEventListener('dragstart', (e) => {
          boxDrag = { kind: 'party', index: idx };
          row.classList.add('dragging');
          e.dataTransfer?.setData('text/plain', `party:${idx}`);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        });
        row.addEventListener('dragend', () => {
          boxDrag = null;
          row.classList.remove('dragging');
        });
        row.addEventListener('dragover', (e) => {
          if (!boxDrag) return;
          e.preventDefault();
          row.classList.add('drag-over');
        });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const drag = boxDrag;
          boxDrag = null;
          if (!drag) return;
          if (drag.kind === 'party') {
            if (drag.index === idx || drag.index < 0 || drag.index >= state.party.length) return;
            const [p] = state.party.splice(drag.index, 1);
            if (!p) return;
            state.party.splice(idx, 0, p);
          } else {
            if (state.party.length >= 6 || drag.index < 0 || drag.index >= state.box.length) return;
            const [p] = state.box.splice(drag.index, 1);
            if (p) state.party.splice(idx, 0, p);
          }
          onChange();
          render();
        });
      });
      if (partyZone) {
        partyZone.addEventListener('dragover', (e) => {
          if (!boxDrag || boxDrag.kind !== 'box' || state.party.length >= 6) return;
          e.preventDefault();
          partyZone.classList.add('drag-over');
        });
        partyZone.addEventListener('dragleave', () => partyZone.classList.remove('drag-over'));
        partyZone.addEventListener('drop', (e) => {
          e.preventDefault();
          const drag = boxDrag;
          boxDrag = null;
          if (!drag || drag.kind !== 'box' || state.party.length >= 6) return;
          if (drag.index < 0 || drag.index >= state.box.length) return;
          const [p] = state.box.splice(drag.index, 1);
          if (p) state.party.push(p);
          onChange();
          render();
        });
      }
      if (boxZone) {
        boxZone.addEventListener('dragover', (e) => {
          if (!boxDrag || boxDrag.kind !== 'party' || state.party.length <= 1) return;
          e.preventDefault();
          boxZone.classList.add('drag-over');
        });
        boxZone.addEventListener('dragleave', () => boxZone.classList.remove('drag-over'));
        boxZone.addEventListener('drop', (e) => {
          e.preventDefault();
          const drag = boxDrag;
          boxDrag = null;
          if (!drag || drag.kind !== 'party' || state.party.length <= 1) return;
          if (drag.index < 0 || drag.index >= state.party.length) return;
          const [p] = state.party.splice(drag.index, 1);
          if (p) state.box.push(p);
          onChange();
          render();
        });
      }
      panel.querySelectorAll<HTMLButtonElement>('[data-boxname]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.boxname);
          const p = state.box[i];
          if (!p) return;
          void this.promptText('Nickname', p.nick ?? SPECIES[p.species].name).then((v) => {
            if (v === null) return;
            const t = v.trim();
            if (t) p.nick = t; else delete p.nick;
            onChange();
            render();
          });
        };
      });
      panel.querySelectorAll<HTMLButtonElement>('[data-boxrelease]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.boxrelease);
          const p = state.box[i];
          if (!p) return;
          void this.askConfirm(t('Release Pukimon?'), t('Let {name} go free? This cannot be undone.', { name: pukiName(p) }), t('Release'), t('Keep')).then((ok) => {
            if (!ok) return;
            state.box.splice(i, 1);
            onChange();
            render();
          });
        };
      });
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  private timingBar(title: string, zoneW: number, speed: number, hint: string): Promise<boolean> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'fish-overlay';
      el.innerHTML = `
        <div class="fish-panel">
          <div class="fish-title">${title}</div>
          <div class="fish-bar">
            <div class="fish-zone" data-zone></div>
            <div class="fish-marker" data-marker></div>
          </div>
          <div class="fish-hint">${hint}</div>
        </div>`;
      this.root.append(el);
      const zone = el.querySelector<HTMLElement>('[data-zone]')!;
      const marker = el.querySelector<HTMLElement>('[data-marker]')!;
      const zoneStart = 0.18 + Math.random() * (0.82 - zoneW - 0.18);
      zone.style.left = `${zoneStart * 100}%`;
      zone.style.width = `${zoneW * 100}%`;
      let pos = 0;
      let dir = 1;
      let raf = 0;
      let last = performance.now();
      let done = false;
      const finish = (success: boolean) => {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey, true);
        el.remove();
        resolve(success);
      };
      const stop = (e?: Event) => {
        e?.preventDefault();
        e?.stopPropagation();
        finish(pos >= zoneStart && pos <= zoneStart + zoneW);
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'e' || e.key === 'E') stop(e);
      };
      window.addEventListener('keydown', onKey, true);
      el.addEventListener('pointerdown', stop);
      const loop = (now: number) => {
        if (done) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        pos += dir * speed * dt;
        if (pos >= 1) { pos = 1; dir = -1; }
        if (pos <= 0) { pos = 0; dir = 1; }
        marker.style.left = `${pos * 100}%`;
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
  }

  fishing(): Promise<boolean> {
    return this.timingBar(t('FISHING'), 0.17, 1.15, t('Press SPACE / Click when the marker is in the green zone'));
  }

  danceBeat(): Promise<boolean> {
    return this.timingBar(t('PUKIMON DANCE'), 0.13, 1.35, t('Press SPACE / Click on the beat!'));
  }

  berryGuess(): Promise<boolean> {
    return new Promise((resolve) => {
      const berries = [
        { id: 'red', name: 'Red Berry', color: '#ff5e6c' },
        { id: 'gold', name: 'Gold Berry', color: '#ffcf4a' },
        { id: 'blue', name: 'Blue Berry', color: '#6f9bff' },
      ];
      const pick = berries[Math.floor(Math.random() * berries.length)].id;
      const el = document.createElement('div');
      el.className = 'fish-overlay';
      el.innerHTML = `
        <div class="fish-panel">
          <div class="fish-title">${t('BERRY GUESS')}</div>
          <div class="fish-hint" style="margin:0 0 12px">${t('Which berry is hiding under the cup?')}</div>
          <div class="berry-row">
            ${berries.map((b) => `<button class="btn alt berry-btn" data-b="${b.id}" style="background:${b.color}">${b.name}</button>`).join('')}
          </div>
          <div class="fish-hint" data-result>${t('Pick one!')}</div>
        </div>`;
      this.root.append(el);
      const result = el.querySelector<HTMLElement>('[data-result]')!;
      el.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) => {
        b.onclick = () => {
          const win = b.dataset.b === pick;
          result.textContent = win ? t('Correct! Sweet victory!') : t('Nope — it was {name}.', { name: berries.find((x) => x.id === pick)!.name });
          el.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => { x.disabled = true; });
          window.setTimeout(() => { el.remove(); resolve(win); }, 650);
        };
      });
    });
  }

  /** Night-to-morning sleep cutscene overlay. Resolves when the animation finishes. */
  playSleep(day: number): Promise<void> {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'sleep-overlay';
      el.innerHTML = `
        <div class="sleep-night"><div class="sleep-moon"></div><div class="sleep-stars"></div></div>
        <div class="sleep-dawn"></div>
        <div class="sleep-zzz"><b>z</b><b>z</b><b>Z</b></div>
        <div class="sleep-msg">
          <div class="sleep-kicker">${t('A new morning in Palmwind')}</div>
          <div class="sleep-day">${t('Day {n}', { n: day })}</div>
          <div class="sleep-sub">${t('Your Pukimon are fully rested!')}</div>
        </div>
        <div class="sleep-sun"></div>`;
      this.root.append(el);
      const reduce = document.documentElement.classList.contains('a11y-reduce-motion');
      window.setTimeout(() => { el.remove(); resolve(); }, reduce ? 500 : 2900);
    });
  }

  /** Detail card for one party member: stats, ability, held item and moves. */
  showPukiDetail(state: GameState, startIdx: number, onSetLead: (idx: number) => void, onClose: () => void): void {
    const count = state.party.length;
    if (!count) return;
    let idx = Math.max(0, Math.min(count - 1, startIdx));
    const render = () => {
      const p = state.party[idx];
      if (!p) { onClose(); return; }
      const sp = SPECIES[p.species];
      const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      const xpMax = Math.max(1, p.level * p.level * 6);
      const xpPct = Math.max(0, Math.min(100, ((p.xp ?? 0) / xpMax) * 100));
      const friend = Math.max(0, Math.min(255, p.friendship ?? 70));
      const fPct = (friend / 255) * 100;
      const bonded = friend >= 200;
      const status = p.status ? `<span class="status-pill status-${p.status}">${STATUS_NAMES[p.status]}</span>` : '';
      const heldNames: Record<string, [string, string]> = {
        band: [t('Power Band'), t('Boosts Attack while held.')],
        shell: [t('Guard Shell'), t('Boosts Defense while held.')],
        berry: [t('Berry'), t('Heals 20 HP')],
      };
      const held = p.held ? heldNames[p.held] : null;
      const moves = p.moves.map((id, mi) => {
        const m = MOVES[id];
        if (!m) return '';
        const cur = p.pp?.[mi] ?? maxPp(id);
        return `<div class="puki-move">
          <div class="row"><b>${m.name}</b><span class="type-badge" style="background:${TYPE_COLORS[m.type]}">${TYPE_NAMES[m.type]}</span></div>
          <div class="sub">${m.desc}</div>
          <div class="puki-move-meta"><span>${m.power > 0 ? `PWR ${m.power}` : 'STATUS'}</span><span class="${cur <= 0 ? 'pp-low' : ''}">PP ${cur}/${m.pp}</span></div>
        </div>`;
      }).join('');
      const statCell = (label: string, val: number) => `<div class="puki-stat"><span class="sub">${label}</span><b>${val}</b></div>`;
      const panel = this.openModalPanel(`
        <div class="menu-head">
          <h2>${icon('pet', 22)} ${t('Pukimon Details')}</h2>
          <span class="sub" style="color:#9fb2c8">${idx + 1} / ${count}</span>
        </div>
        <div class="puki-card">
          <div class="puki-card-left">
            <div class="puki-portrait${p.shiny ? ' shiny' : ''}">
              <img src="${portraitUrl(p.species)}" alt="${escAttr(sp.name)}">
              <span class="puki-lv">Lv.${p.level}</span>
            </div>
            <div class="puki-name">${p.shiny ? '★ ' : ''}${escAttr(pukiName(p))} ${status}${idx === 0 ? ` <span class="lead-pill">${t('Lead')}</span>` : ''}</div>
            <div class="puki-tags"><span class="type-badge" style="background:${TYPE_COLORS[sp.type]}">${TYPE_NAMES[sp.type]}</span><span class="sub">${sp.name}</span></div>
            <div class="puki-bar-row"><span class="sub">HP</span><b>${p.hp}/${p.maxHp}</b></div>
            <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
            <div class="puki-bar-row"><span class="sub">${t('XP to next level: {n}', { n: Math.max(0, xpMax - (p.xp ?? 0)) })}</span><b>${p.xp ?? 0}/${xpMax}</b></div>
            <div class="xpbar"><i style="width:${xpPct}%"></i></div>
            <div class="puki-bar-row"><span class="sub">${t('Friendship')} ♥</span><b>${friend}/255</b></div>
            <div class="friendbar${bonded ? ' bonded' : ''}"><i style="width:${fPct}%"></i></div>
            ${bonded ? `<div class="puki-bond">${t('Bond bonus active: +10% damage dealt, −10% damage taken.')}</div>` : ''}
          </div>
          <div class="puki-card-right">
            <div class="puki-section">${t('Stats')}</div>
            <div class="puki-stats">
              ${statCell(t('Attack'), p.atk)}
              ${statCell(t('Defense'), p.def)}
              ${statCell(t('Speed'), p.spd)}
            </div>
            <div class="puki-section">${t('Ability')}</div>
            <div class="puki-info"><b>${ABILITY_NAMES[sp.ability]}</b><div class="sub">${ABILITY_DESC[sp.ability]}</div></div>
            <div class="puki-section">${t('Held Item')}</div>
            <div class="puki-info">${held ? `<b>${held[0]}</b><div class="sub">${held[1]}</div>` : `<span class="sub">${t('No held item.')}</span>`}</div>
          </div>
        </div>
        <div class="puki-section">${t('Moves')}</div>
        <div class="puki-moves">${moves}</div>
        <div class="menu-actions">
          <button class="btn alt" data-prev ${count <= 1 ? 'disabled' : ''} aria-label="${t('Previous Pukimon')}">◀</button>
          <button class="btn alt" data-next ${count <= 1 ? 'disabled' : ''} aria-label="${t('Next Pukimon')}">▶</button>
          <button class="btn alt" data-lead ${idx === 0 ? 'disabled' : ''}>${t('Set as Lead')}</button>
          <button class="btn" data-close>${t('Close')}</button>
        </div>
      `);
      panel.querySelector<HTMLButtonElement>('[data-prev]')!.onclick = () => { idx = (idx - 1 + count) % count; render(); };
      panel.querySelector<HTMLButtonElement>('[data-next]')!.onclick = () => { idx = (idx + 1) % count; render(); };
      panel.querySelector<HTMLButtonElement>('[data-lead]')!.onclick = () => { onSetLead(idx); idx = 0; render(); };
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showClockPanel(currentHour: number, onSet: (hour: number) => void, onClose: () => void): void {
    let hour = ((Math.round(currentHour) % 24) + 24) % 24;
    const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
    const panel = this.openModalPanel(`
      <div class="menu-head"><h2>${icon('clock', 22)} ${t('Town Clock')}</h2><span class="sub" style="color:#9fb2c8">${t('Clockkeeper Oren')}</span></div>
      <p class="sub" style="margin:8px 0 12px;color:#c8d6e6">${t('Wind the great clock to any hour. The sky, street lamps and townsfolk follow the time of day.')}</p>
      <div class="clock-panel">
        <div class="clock-now" data-clock-preview>${pad(hour)}</div>
        <input type="range" min="0" max="23" step="1" value="${hour}" data-clock-range aria-label="${t('Hour')}">
        <div class="clock-presets">${CLOCK_PRESETS.map((p) => `<button class="btn alt${hour === p.hour ? ' active' : ''}" data-preset="${p.hour}"><b>${t(p.label)}</b><span class="sub">${pad(p.hour)}</span></button>`).join('')}</div>
      </div>
      <div class="menu-actions"><button class="btn alt" data-close>${t('Leave')}</button><button class="btn" data-apply>${t('Set time')}</button></div>
    `);
    const range = panel.querySelector<HTMLInputElement>('[data-clock-range]')!;
    const prev = panel.querySelector<HTMLElement>('[data-clock-preview]')!;
    const sync = () => {
      range.value = String(hour);
      prev.textContent = pad(hour);
      panel.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => b.classList.toggle('active', Number(b.dataset.preset) === hour));
    };
    range.oninput = () => { hour = Number(range.value) % 24; sync(); };
    panel.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) => {
      b.onclick = () => { hour = Number(b.dataset.preset); sync(); };
    });
    panel.querySelector<HTMLButtonElement>('[data-apply]')!.onclick = () => onSet(hour);
    panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
  }

  showAlarmPanel(current: number | null | undefined, onSet: (hour: number | null) => void, onClose: () => void): void {
    const cur = current ?? null;
    const label = cur === null ? t('Off') : `${String(cur).padStart(2, '0')}:00`;
    const panel = this.openModalPanel(`
      <div class="menu-head"><h2>${icon('clock', 22)} ${t('Alarm Clock')}</h2><span class="sub" style="color:#9fb2c8">${label}</span></div>
      <p class="sub" style="margin:8px 0 12px;color:#c8d6e6">${t('The alarm rings with a toast when the town clock reaches the chosen hour.')}</p>
      <div class="clock-presets">${ALARM_PRESETS.map((h) => `<button class="btn alt${cur === h ? ' active' : ''}" data-alarm="${h}">${String(h).padStart(2, '0')}:00</button>`).join('')}</div>
      <div class="menu-actions"><button class="btn alt" data-alarm-off>${t('Turn Off')}</button><button class="btn" data-close>${t('Close')}</button></div>
    `);
    panel.querySelectorAll<HTMLButtonElement>('[data-alarm]').forEach((b) => { b.onclick = () => onSet(Number(b.dataset.alarm)); });
    panel.querySelector<HTMLButtonElement>('[data-alarm-off]')!.onclick = () => onSet(null);
    panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
  }

  showKitchenPanel(state: GameState, onCook: (id: RecipeId) => void, onClose: () => void): void {
    const render = () => {
      const rows = RECIPES.map((r) => {
        const can = state.bag.berry >= r.berries;
        return `<div class="menu-row">
          <div class="info">${icon(r.id === 'tea' ? 'potion' : 'berry', 18)} <b>${t(r.name)}</b> <span class="sub">${t('{n} Berries', { n: r.berries })}</span><div class="sub">${t(r.desc)}</div></div>
          <button class="btn alt" data-cook="${r.id}" ${can ? '' : 'disabled'}>${t('Cook')}</button>
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('berry', 22)} ${t('Home Kitchen')}</h2><span class="sub" style="color:#9fb2c8">${icon('berry', 13)} ${t('Berries')}: <b>${state.bag.berry}</b></span></div>
        <p class="sub" style="margin:8px 0 4px;color:#c8d6e6">${t('Cook snacks from your Berries. Effects apply to the whole party right away.')}</p>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-cook]').forEach((b) => { b.onclick = () => { onCook(b.dataset.cook as RecipeId); render(); }; });
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showRoomPanel(state: GameState, onPick: (styleId: number) => void, onClose: () => void): void {
    const render = () => {
      const cur = state.roomStyle ?? 0;
      const rows = ROOM_STYLES.map((s) => {
        const owned = s.id === 0 || !!state.flags[`room_owned_${s.id}`];
        const hex = `#${s.bed.toString(16).padStart(6, '0')}`;
        const action = s.id === cur
          ? `<span class="sub" style="color:#5fe08a">${t('Current')}</span>`
          : `<button class="btn alt" data-room="${s.id}" ${owned || state.coins >= s.price ? '' : 'disabled'}>${owned ? t('Use') : `${s.price} ${t('coins')}`}</button>`;
        return `<div class="menu-row">
          <div class="info"><span class="swatch" style="background:${hex}"></span><b>${t(s.name)}</b> <span class="sub">${t(s.desc)}</span></div>
          ${action}
        </div>`;
      }).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('hat', 22)} ${t('Room Style')}</h2><span class="sub" style="color:#9fb2c8">${icon('coin', 13)} <b>${state.coins}</b></span></div>
        <p class="sub" style="margin:8px 0 4px;color:#c8d6e6">${t('Change the colors of your walls, floor, bed and curtains. Bought styles stay unlocked.')}</p>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-room]').forEach((b) => { b.onclick = () => { onPick(Number(b.dataset.room)); render(); }; });
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showQuestBoard(state: GameState, onClose: () => void): void {
    const ready = QUESTS.filter((q) => q.done(state) && !state.flags[`quest_${q.id}`]).length;
    const rows = QUESTS.map((q) => {
      const done = q.done(state);
      const claimed = !!state.flags[`quest_${q.id}`];
      const status = claimed ? `✓ ${t('Claimed')}` : done ? `! ${t('Ready to claim')}` : t('In progress');
      return `<div class="menu-row${claimed ? ' done' : ''}">
        <div class="info"><b>${claimed ? '✓' : done ? '!' : '○'} ${tr(q.title)}</b><div class="sub">${tr(q.desc)}</div></div>
        <span class="sub" style="color:${claimed ? '#5fe08a' : done ? '#ffcf4a' : '#9fb2c8'}">${status}</span>
      </div>`;
    }).join('');
    const panel = this.openModalPanel(`
      <div class="menu-head"><h2>${icon('journal', 22)} ${t('Quest Board')}</h2><span class="sub" style="color:#9fb2c8">${ready} ${t('ready to claim')}</span></div>
      <p class="sub" style="margin:8px 0 4px;color:#c8d6e6">${t('Side quests posted for Palmwind adventurers. Claim rewards from Quest Clerk Rani in the town square.')}</p>
      <div class="menu-list">${rows}</div>
      <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
    `);
    panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
  }

  showTrophyWall(state: GameState, onClose: () => void): void {
    const st = state.stats;
    const caught = Object.values(state.dex ?? {}).filter((v) => v === 'caught').length;
    const cells: [string, string][] = [
      [t('Day'), String(state.dayCount ?? 1)],
      [t('Medals'), `${achievementCount(state)}/${ACHIEVEMENTS.length}`],
      [t('Battles fought'), String(st?.battles ?? 0)],
      [t('Pukimon caught'), String(st?.catches ?? 0)],
      [t('Species caught'), String(caught)],
      [t('Tower best streak'), String(state.towerBest ?? 0)],
      [t('Coins'), String(state.coins)],
      [t('Side quests claimed'), `${QUESTS.filter((q) => state.flags[`quest_${q.id}`]).length}/${QUESTS.length}`],
    ];
    const panel = this.openModalPanel(`
      <div class="menu-head"><h2>${icon('medal', 22)} ${t('Trophy Wall')}</h2><span class="sub" style="color:#9fb2c8">${t('Palmwind Hall')}</span></div>
      <div class="trophy-grid">${cells.map(([k, v]) => `<div class="trophy-cell"><span class="sub">${k}</span><b>${v}</b></div>`).join('')}</div>
      <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
    `);
    panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
  }

  showWeatherPanel(state: GameState, onPick: (w: WeatherOption) => void, onClose: () => void): void {
    const render = () => {
      const cur = state.weather ?? 'auto';
      const opts = WEATHER_OPTIONS.map((o) => `<button class="btn alt${cur === o.id ? ' active' : ''}" data-weather="${o.id}">${t(o.label)}</button>`).join('');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${icon('cloud', 22)} ${t('Weather Vane')}</h2><span class="sub" style="color:#9fb2c8">${t('Palmwind Hall')}</span></div>
        <p class="sub" style="margin:8px 0 12px;color:#c8d6e6">${t('Turn the vane to change the weather in the wild. Auto follows each region.')}</p>
        <div class="clock-presets weather-presets">${opts}</div>
        <div class="menu-actions"><button class="btn" data-close>${t('Close')}</button></div>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-weather]').forEach((b) => { b.onclick = () => { onPick(b.dataset.weather as WeatherOption); render(); }; });
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

  showWorldMap(state: GameState, onClose: () => void, onTravel?: (mapId: string) => void, onReturnCharm?: () => void): void {
    const hasMap = !!state.flags['has_worldmap'];
    const destinations = Object.keys(FAST_TRAVEL_SPOTS).filter(isFastTravelDestination);
    let previewId: string | null = null;

    const render = () => {
      const viewId = previewId && !!state.flags[`visited_map_${previewId}`] ? previewId : state.map;
      const viewMap = getMap(viewId);
      const previewing = viewId !== state.map;
      const canEnter = previewing && canFastTravel(viewId, state) && !!onTravel;
      const travelRows = destinations.map((id) => {
        const m = MAPS[id];
        const here = id === state.map;
        const visited = !!state.flags[`visited_map_${id}`];
        const selected = previewId === id;
        const status = here ? t('Here')
          : !visited ? t('Not visited')
          : !hasMap ? `${t('Locked')} · ${WORLDMAP_PRICE} ${t('coins')}`
          : t('Fast Travel');
        return `<button class="btn ${selected ? 'map-selected' : here ? 'map-here' : 'alt'} map-travel-btn" data-select="${id}" ${visited || here ? '' : 'disabled'}>
          <b>${t(m.name)}</b><span class="sub">${t(m.region.toUpperCase())} · ${status}</span>
        </button>`;
      }).join('');
      const charmRow = (state.returnCharges ?? 0) > 0 && state.map !== 'town'
        ? `<button class="btn alt map-charm-btn" data-returncharm>${icon('coin', 14)} ${t('Return Charm')} ×${state.returnCharges} → ${t('Palmwind Town')}</button>`
        : '';
      const hint = previewing && !hasMap
        ? t('Buy World Map at Shopkeeper Mira ({price} coins) to unlock Fast Travel.', { price: WORLDMAP_PRICE })
        : previewing
          ? t('Select a destination to preview, then press Enter to travel.')
          : t('Select a visited destination to preview its map.');
      const panel = this.openModalPanel(`
        <div class="menu-head"><h2>${t('World Map — {name}', { name: t(viewMap.name) })}${previewing ? ` <span class="map-preview-badge">${t('Preview')}</span>` : ''}</h2><span class="sub" style="color:#9fb2c8;font-size:11px">${t('Region')}: ${t(viewMap.region.toUpperCase())}</span></div>
        <div class="map-grid">
          <div class="map-wrap"><canvas width="480" height="480" data-mapcanvas></canvas></div>
          <div class="map-side">
            <div class="map-legend"><span><i style="background:#ff4d4d"></i>${t('You')}</span><span><i style="background:#4ad8ff"></i>${t('Gate')}</span><span><i style="background:#ff9a4a"></i>${t('Cave')}</span><span><i style="background:#ffcf4a"></i>${t('NPC')}</span><span><i style="background:#ffffff"></i>${t('Sparkle')}</span><span><i style="background:#5fe08a"></i>${t('Grass')}</span><span><i style="background:#3f8fd6"></i>${t('Water')}</span><span><i style="background:#ff4d4d"></i>${t('Objective')}</span></div>
            <h3>${t('Fast Travel')}</h3>
            <div class="sub map-lock-note">${hint}</div>
            <div class="map-travel-list">${travelRows}</div>
            <div class="sub map-lock-note">${t('Caves and underground floors are walk-only.')}</div>
            ${charmRow}
          </div>
        </div>
        <div class="menu-foot">
          ${previewing ? `<button class="btn alt" data-clearpreview>${t('Show Current')}</button>` : ''}
          <button class="btn" data-enter ${canEnter ? '' : 'disabled'}>${previewing ? t('Enter: {name}', { name: t(viewMap.name) }) : t('Enter')}</button>
          <button class="btn alt" data-close>${t('Close')}</button>
        </div>
      `);
      panel.classList.add('map-panel');
      const canvas = panel.querySelector<HTMLCanvasElement>('[data-mapcanvas]')!;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const rows = viewMap.rows;
        const H = rows.length;
        const W = rows[0].length;
        const scale = Math.min(480 / W, 480 / H);
        const ox = (480 - W * scale) / 2;
        const oy = (480 - H * scale) / 2;
        ctx.fillStyle = '#0d1520';
        ctx.fillRect(0, 0, 480, 480);
        const region = viewMap.region;
        const colors: Record<string, string> = region === 'frostpeak'
          ? { '.': '#e6f0f7', ',': '#9fd8c0', '=': '#b9c9d8', '~': '#7fd4e8', 'T': '#3f7f6a', '#': '#9fb4c4', 'L': '#ff7a2a', 'S': '#b07d48', 'F': '#ff9fb8' }
          : region === 'tidal'
          ? { '.': '#e8d5a3', ',': '#6fae4f', '=': '#d6b87a', '~': '#2fa8d8', 'T': '#2f9f6a', '#': '#a8a29a', 'L': '#ff7a2a', 'S': '#b07d48', 'F': '#ff6f91' }
          : region === 'ember'
            ? { '.': '#7d6353', ',': '#5aa04f', '=': '#5c4b44', '~': '#8a5a3f', 'T': '#6b5a3a', '#': '#6f6a68', 'L': '#ff6a1f', 'S': '#b07d48', 'F': '#ff6f91' }
            : region === 'mosswood'
              ? { '.': '#4f9f5a', ',': '#2f8f4a', '=': '#b99b6b', '~': '#3a86c8', 'T': '#1f5f35', '#': '#7b8a80', 'L': '#ff6a1f', 'S': '#b07d48', 'F': '#ff6f91' }
              : { '.': '#6cbf5a', ',': '#3e9b4a', '=': '#dcc48f', '~': '#3f8fd6', 'T': '#2f8f4e', '#': '#8b8f96', 'L': '#ff6a1f', 'S': '#b07d48', 'F': '#ff6f91' };
        for (let z = 0; z < H; z++) {
          for (let x = 0; x < W; x++) {
            const ch = rows[z][x];
            let col = colors[ch];
            if (!col) col = ch === 'H' || ch === 'o' ? '#e7d8b6' : ch === 'D' ? '#ff9a4a' : '#dcc48f';
            ctx.fillStyle = col;
            ctx.fillRect(ox + x * scale, oy + z * scale, Math.ceil(scale), Math.ceil(scale));
          }
        }
        for (const wp of viewMap.warps) {
          const wx = ox + (wp.x + 0.5) * scale;
          const wy = oy + (wp.z + 0.5) * scale;
          const cave = isCaveMap(wp.to);
          ctx.fillStyle = cave ? '#ff9a4a' : '#4ad8ff';
          ctx.beginPath();
          ctx.arc(wx, wy, Math.max(2.5, scale * 0.55), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0d1520';
          ctx.lineWidth = 1;
          ctx.stroke();
          const label = wp.label ? t(wp.label) : mapLabel(wp.to);
          ctx.font = 'bold 9px system-ui, sans-serif';
          const tw = ctx.measureText(label).width;
          const lx = Math.min(480 - tw - 7, Math.max(4, wx + 5));
          const ly = Math.min(476, Math.max(10, wy + 3));
          ctx.fillStyle = 'rgba(8,13,20,.82)';
          ctx.fillRect(lx - 3, ly - 9, tw + 6, 12);
          ctx.fillStyle = cave ? '#ffc48a' : '#bff0ff';
          ctx.fillText(label, lx, ly);
        }
        const trackedId = getTrackedObjective();
        const tracked = trackedId ? journalEntries(state).find((e) => e.id === trackedId) : null;
        const marker = tracked ? objectiveMarker(tracked) : null;
        if (marker && marker.mapId === viewMap.id) {
          const mx = ox + (marker.x + 0.5) * scale;
          const my = oy + (marker.z + 0.5) * scale;
          ctx.strokeStyle = '#ff4d4d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mx, my, Math.max(6, scale * 1.1), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ff4d4d';
          ctx.beginPath();
          ctx.moveTo(mx, my - 5); ctx.lineTo(mx + 5, my); ctx.lineTo(mx, my + 5); ctx.lineTo(mx - 5, my);
          ctx.closePath();
          ctx.fill();
          ctx.font = 'bold 9px system-ui, sans-serif';
          const label = t('Objective');
          const tw = ctx.measureText(label).width;
          const lx = Math.min(480 - tw - 7, Math.max(4, mx + 7));
          const ly = Math.min(476, Math.max(10, my - 8));
          ctx.fillStyle = 'rgba(8,13,20,.86)';
          ctx.fillRect(lx - 3, ly - 9, tw + 6, 12);
          ctx.fillStyle = '#ff9b9b';
          ctx.fillText(label, lx, ly);
        }
        for (const h of viewMap.hidden ?? []) {
          if (state.flags[`item_${viewMap.id}_${h.x}_${h.z}`]) continue;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#ffcf4a';
          ctx.lineWidth = 1;
          const cx = ox + (h.x + 0.5) * scale;
          const cy = oy + (h.z + 0.5) * scale;
          const r = Math.max(2.4, scale * 0.5);
          ctx.beginPath();
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx + r, cy);
          ctx.lineTo(cx, cy + r);
          ctx.lineTo(cx - r, cy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        for (const npc of viewMap.npcs) {
          ctx.fillStyle = '#ffcf4a';
          ctx.beginPath();
          ctx.arc(ox + (npc.x + 0.5) * scale, oy + (npc.z + 0.5) * scale, Math.max(2, scale * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        const px = previewing ? FAST_TRAVEL_SPOTS[viewId].x + 0.5 : state.px;
        const pz = previewing ? FAST_TRAVEL_SPOTS[viewId].z + 0.5 : state.pz;
        ctx.fillStyle = previewing ? '#5fe08a' : '#ff4d4d';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ox + px * scale, oy + pz * scale, Math.max(3.5, scale * 0.8), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (previewing) {
          ctx.font = 'bold 9px system-ui, sans-serif';
          const label = t('Arrival');
          const tw = ctx.measureText(label).width;
          const ax = ox + px * scale;
          const ay = oy + pz * scale;
          const lx = Math.min(480 - tw - 7, Math.max(4, ax + 7));
          const ly = Math.min(476, Math.max(10, ay - 7));
          ctx.fillStyle = 'rgba(8,13,20,.86)';
          ctx.fillRect(lx - 3, ly - 9, tw + 6, 12);
          ctx.fillStyle = '#a8ffc6';
          ctx.fillText(label, lx, ly);
        }
      }
      panel.querySelectorAll<HTMLButtonElement>('[data-select]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.select!;
          if (!state.flags[`visited_map_${id}`] && id !== state.map) return;
          previewId = previewId === id ? null : id;
          render();
        };
      });
      panel.querySelector<HTMLButtonElement>('[data-enter]')!.onclick = () => {
        if (!canEnter || !previewId) return;
        onTravel?.(previewId);
      };
      panel.querySelector<HTMLButtonElement>('[data-clearpreview]')?.addEventListener('click', () => { previewId = null; render(); });
      panel.querySelector<HTMLButtonElement>('[data-returncharm]')?.addEventListener('click', () => onReturnCharm?.());
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = onClose;
    };
    render();
  }

}
