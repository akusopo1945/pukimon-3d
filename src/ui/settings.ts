import { getLang, setLang, type Lang } from '../i18n';

export interface A11ySettings {
  reduceMotion: boolean;
  largeText: boolean;
  contrast: boolean;
}

export type GraphicsQuality = 'low' | 'medium' | 'high';

export function loadQuality(): GraphicsQuality {
  try {
    const q = localStorage.getItem('pukimon3d_gfx');
    if (q === 'low' || q === 'medium' || q === 'high') return q;
  } catch { /* ignore */ }
  return 'high';
}

export function saveQuality(q: GraphicsQuality): void {
  try { localStorage.setItem('pukimon3d_gfx', q); } catch { /* ignore */ }
}

export interface KeyMap {
  interact: string;
  fish: string;
  journal: string;
  map: string;
  sound: string;
  menu: string;
  pet: string;
  bag: string;
  hint: string;
}

export const DEFAULT_KEYS: KeyMap = {
  interact: 'KeyE',
  fish: 'KeyF',
  journal: 'KeyJ',
  map: 'Tab',
  sound: 'KeyN',
  menu: 'KeyM',
  pet: 'KeyP',
  bag: 'KeyB',
  hint: 'KeyH',
};

export const KEY_OPTIONS: { code: string; label: string }[] = [
  { code: 'KeyB', label: 'B' },
  { code: 'KeyE', label: 'E' },
  { code: 'KeyF', label: 'F' },
  { code: 'KeyJ', label: 'J' },
  { code: 'KeyK', label: 'K' },
  { code: 'KeyL', label: 'L' },
  { code: 'KeyN', label: 'N' },
  { code: 'KeyM', label: 'M' },
  { code: 'KeyQ', label: 'Q' },
  { code: 'KeyR', label: 'R' },
  { code: 'KeyT', label: 'T' },
  { code: 'KeyG', label: 'G' },
  { code: 'KeyH', label: 'H' },
  { code: 'Tab', label: 'Tab' },
  { code: 'Space', label: 'Space' },
];

export function keyLabel(code: string): string {
  return KEY_OPTIONS.find((k) => k.code === code)?.label ?? code.replace(/^Key/, '');
}

export function loadA11y(): A11ySettings {
  try {
    const raw = localStorage.getItem('pukimon3d_a11y');
    if (raw) {
      const d = JSON.parse(raw) as Partial<A11ySettings>;
      return { reduceMotion: !!d.reduceMotion, largeText: !!d.largeText, contrast: !!d.contrast };
    }
  } catch { /* ignore */ }
  return { reduceMotion: false, largeText: false, contrast: false };
}

export function saveA11y(a: A11ySettings): void {
  try { localStorage.setItem('pukimon3d_a11y', JSON.stringify(a)); } catch { /* ignore */ }
}

export function applyA11y(a: A11ySettings): void {
  const cl = document.documentElement.classList;
  cl.toggle('a11y-reduce-motion', a.reduceMotion);
  cl.toggle('a11y-large-text', a.largeText);
  cl.toggle('a11y-contrast', a.contrast);
}

export function loadKeys(): KeyMap {
  try {
    const raw = localStorage.getItem('pukimon3d_keys');
    if (raw) {
      const d = JSON.parse(raw) as Partial<KeyMap>;
      const valid = (v: unknown, def: string) => (typeof v === 'string' && KEY_OPTIONS.some((k) => k.code === v) ? v : def);
      return {
        interact: valid(d.interact, DEFAULT_KEYS.interact),
        fish: valid(d.fish, DEFAULT_KEYS.fish),
        journal: valid(d.journal, DEFAULT_KEYS.journal),
        map: valid(d.map, DEFAULT_KEYS.map),
        sound: valid(d.sound, DEFAULT_KEYS.sound),
        menu: valid(d.menu, DEFAULT_KEYS.menu),
        pet: d.bag === undefined && d.pet === 'KeyB' ? DEFAULT_KEYS.pet : valid(d.pet, DEFAULT_KEYS.pet),
        bag: valid(d.bag, DEFAULT_KEYS.bag),
        hint: valid(d.hint, DEFAULT_KEYS.hint),
      };
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_KEYS };
}

export function saveKeys(k: KeyMap): void {
  try { localStorage.setItem('pukimon3d_keys', JSON.stringify(k)); } catch { /* ignore */ }
}

export function loadFast(): boolean {
  try { return localStorage.getItem('pukimon3d_fast') === '1'; } catch { return false; }
}

export function saveFast(v: boolean): void {
  try { localStorage.setItem('pukimon3d_fast', v ? '1' : '0'); } catch { /* ignore */ }
}

export function loadPetHidden(): boolean {
  try { return localStorage.getItem('pukimon3d_pet_hidden') === '1'; } catch { return false; }
}

export function savePetHidden(v: boolean): void {
  try { localStorage.setItem('pukimon3d_pet_hidden', v ? '1' : '0'); } catch { /* ignore */ }
}

export function loadHintHidden(): boolean {
  try { return localStorage.getItem('pukimon3d_hint_hidden') === '1'; } catch { return false; }
}

export function saveHintHidden(v: boolean): void {
  try { localStorage.setItem('pukimon3d_hint_hidden', v ? '1' : '0'); } catch { /* ignore */ }
}

export type PadAction = 'confirm' | 'back' | 'special' | 'hint' | 'pet' | 'journal' | 'map' | 'menu';

export const PAD_ACTIONS: { key: PadAction; label: string }[] = [
  { key: 'confirm', label: 'Confirm / Interact' },
  { key: 'back', label: 'Back / Bag' },
  { key: 'special', label: 'Special / Fish' },
  { key: 'hint', label: 'Hide hints' },
  { key: 'pet', label: 'Pet' },
  { key: 'journal', label: 'Journal' },
  { key: 'map', label: 'Map' },
  { key: 'menu', label: 'Menu' },
];

export const PAD_BUTTON_OPTIONS: { index: number; label: string }[] = [
  { index: 0, label: 'A' },
  { index: 1, label: 'B' },
  { index: 2, label: 'X' },
  { index: 3, label: 'Y' },
  { index: 4, label: 'LB' },
  { index: 5, label: 'RB' },
  { index: 6, label: 'LT' },
  { index: 7, label: 'RT' },
  { index: 8, label: 'Back' },
  { index: 9, label: 'Start' },
  { index: 10, label: 'LS' },
  { index: 11, label: 'RS' },
  { index: 12, label: 'D-Pad Up' },
  { index: 13, label: 'D-Pad Down' },
  { index: 14, label: 'D-Pad Left' },
  { index: 15, label: 'D-Pad Right' },
];

export const DEFAULT_PAD_BUTTONS: Record<PadAction, number> = {
  confirm: 0,
  back: 1,
  special: 2,
  hint: 3,
  pet: 4,
  journal: 5,
  map: 8,
  menu: 9,
};

export interface PadSettings {
  deadzone: number;
  controller: number;
  rumble: boolean;
  buttons: Record<PadAction, number>;
}

export function normalizePadSettings(d?: Partial<PadSettings> | null): PadSettings {
  const rawDz = Number(d?.deadzone);
  const deadzone = Number.isFinite(rawDz) ? Math.max(0.08, Math.min(0.6, rawDz)) : 0.22;
  const rawCtrl = Number(d?.controller);
  const controller = Number.isInteger(rawCtrl) && rawCtrl >= 0 ? rawCtrl : -1;
  const buttons = { ...DEFAULT_PAD_BUTTONS };
  if (d?.buttons && typeof d.buttons === 'object') {
    for (const a of PAD_ACTIONS) {
      const v = Number(d.buttons[a.key]);
      if (Number.isInteger(v) && v >= 0 && v <= 15) buttons[a.key] = v;
    }
  }
  return { deadzone, controller, rumble: d?.rumble !== false, buttons };
}

export function loadPadSettings(): PadSettings {
  try {
    const raw = localStorage.getItem('pukimon3d_pad');
    if (raw) return normalizePadSettings(JSON.parse(raw) as Partial<PadSettings>);
  } catch { /* ignore */ }
  return normalizePadSettings(null);
}

export function savePadSettings(p: PadSettings): void {
  try { localStorage.setItem('pukimon3d_pad', JSON.stringify(normalizePadSettings(p))); } catch { /* ignore */ }
}

export interface TouchSettings {
  /** Opacity of the on-screen touch controls (joystick, action buttons, run button). */
  opacity: number;
  size: 'small' | 'normal' | 'large';
  hudText: 'compact' | 'normal' | 'large';
  vibrate: boolean;
}

export const DEFAULT_TOUCH: TouchSettings = { opacity: 0.7, size: 'normal', hudText: 'normal', vibrate: true };

export const TOUCH_SCALE: Record<TouchSettings['size'], number> = { small: 0.86, normal: 1, large: 1.16 };
export const HUD_TEXT_SCALE: Record<TouchSettings['hudText'], number> = { compact: 0.9, normal: 1, large: 1.15 };

export function normalizeTouchSettings(d?: Partial<TouchSettings> | null): TouchSettings {
  const rawOp = Number(d?.opacity);
  const opacity = Number.isFinite(rawOp) ? Math.max(0.25, Math.min(1, rawOp)) : DEFAULT_TOUCH.opacity;
  const size: TouchSettings['size'] = d?.size === 'small' || d?.size === 'large' ? d.size : 'normal';
  const hudText: TouchSettings['hudText'] = d?.hudText === 'compact' || d?.hudText === 'large' ? d.hudText : 'normal';
  return { opacity, size, hudText, vibrate: d?.vibrate !== false };
}

export function loadTouchSettings(): TouchSettings {
  try {
    const raw = localStorage.getItem('pukimon3d_touch');
    if (raw) return normalizeTouchSettings(JSON.parse(raw) as Partial<TouchSettings>);
  } catch { /* ignore */ }
  return normalizeTouchSettings(null);
}

export function saveTouchSettings(t: TouchSettings): void {
  try { localStorage.setItem('pukimon3d_touch', JSON.stringify(normalizeTouchSettings(t))); } catch { /* ignore */ }
}

export function applyTouchSettings(t: TouchSettings): void {
  const n = normalizeTouchSettings(t);
  const st = document.documentElement.style;
  st.setProperty('--touch-opacity', String(n.opacity));
  st.setProperty('--touch-scale', String(TOUCH_SCALE[n.size]));
  st.setProperty('--hud-font-scale', String(HUD_TEXT_SCALE[n.hudText]));
  document.documentElement.classList.toggle('touch-vibrate', n.vibrate);
}

export interface ExportedSettings {
  v: 2;
  a11y: A11ySettings;
  keys: KeyMap;
  pad: PadSettings;
  touch: TouchSettings;
  quality: GraphicsQuality;
  fast: boolean;
  petHidden: boolean;
  hintHidden: boolean;
  lang: Lang;
}

export function exportSettings(): string {
  const data: ExportedSettings = {
    v: 2,
    a11y: loadA11y(),
    keys: loadKeys(),
    pad: loadPadSettings(),
    touch: loadTouchSettings(),
    quality: loadQuality(),
    fast: loadFast(),
    petHidden: loadPetHidden(),
    hintHidden: loadHintHidden(),
    lang: getLang(),
  };
  return JSON.stringify(data);
}

export function importSettings(raw: string): ExportedSettings | null {
  try {
    const d = JSON.parse(raw) as Partial<ExportedSettings>;
    if (!d || typeof d !== 'object') return null;
    const a = d.a11y ?? ({} as Partial<A11ySettings>);
    const a11y: A11ySettings = { reduceMotion: !!a.reduceMotion, largeText: !!a.largeText, contrast: !!a.contrast };
    const keys = d.keys && typeof d.keys === 'object' ? { ...DEFAULT_KEYS, ...d.keys } : { ...DEFAULT_KEYS };
    const quality: GraphicsQuality = d.quality === 'low' || d.quality === 'medium' || d.quality === 'high' ? d.quality : 'high';
    const lang: Lang = d.lang === 'id' || d.lang === 'jv' || d.lang === 'en' ? d.lang : 'en';
    const touch = normalizeTouchSettings(d.touch);
    const out: ExportedSettings = {
      v: 2,
      a11y,
      keys: loadKeysFrom(keys),
      pad: normalizePadSettings(d.pad),
      touch,
      quality,
      fast: !!d.fast,
      petHidden: !!d.petHidden,
      hintHidden: !!d.hintHidden,
      lang,
    };
    saveA11y(out.a11y);
    saveKeys(out.keys);
    savePadSettings(out.pad);
    saveTouchSettings(out.touch);
    saveQuality(out.quality);
    saveFast(out.fast);
    savePetHidden(out.petHidden);
    saveHintHidden(out.hintHidden);
    setLang(out.lang);
    return out;
  } catch {
    return null;
  }
}

function loadKeysFrom(k: Partial<KeyMap>): KeyMap {
  const valid = (v: unknown, def: string) => (typeof v === 'string' && KEY_OPTIONS.some((o) => o.code === v) ? v : def);
  return {
    interact: valid(k.interact, DEFAULT_KEYS.interact),
    fish: valid(k.fish, DEFAULT_KEYS.fish),
    journal: valid(k.journal, DEFAULT_KEYS.journal),
    map: valid(k.map, DEFAULT_KEYS.map),
    sound: valid(k.sound, DEFAULT_KEYS.sound),
    menu: valid(k.menu, DEFAULT_KEYS.menu),
    pet: k.bag === undefined && k.pet === 'KeyB' ? DEFAULT_KEYS.pet : valid(k.pet, DEFAULT_KEYS.pet),
    bag: valid(k.bag, DEFAULT_KEYS.bag),
    hint: valid(k.hint, DEFAULT_KEYS.hint),
  };
}
