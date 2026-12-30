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
  hint: string;
}

export const DEFAULT_KEYS: KeyMap = {
  interact: 'KeyE',
  fish: 'KeyF',
  journal: 'KeyJ',
  map: 'Tab',
  sound: 'KeyN',
  menu: 'KeyM',
  pet: 'KeyB',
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
        pet: valid(d.pet, DEFAULT_KEYS.pet),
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
