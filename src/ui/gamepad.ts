export type NavDir = 'up' | 'down' | 'left' | 'right';

export interface PadSnapshot {
  connected: boolean;
  moveX: number;
  moveY: number;
  camX: number;
  camY: number;
  edges: Set<number>;
  uiEdges: Set<NavDir>;
}

const DEAD = 0.22;
const UI_DEAD = 0.55;
const FOCUSABLE = 'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), select:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export class GamepadTracker {
  private prev: boolean[] = [];
  private navDir: NavDir | null = null;
  private navHold = 0;
  private navNext = 0;

  poll(dt: number): PadSnapshot {
    const empty: PadSnapshot = { connected: false, moveX: 0, moveY: 0, camX: 0, camY: 0, edges: new Set(), uiEdges: new Set() };
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      this.prev = [];
      this.navDir = null;
      return empty;
    }
    let pad: Gamepad | null = null;
    for (const p of navigator.getGamepads()) {
      if (p && p.connected) { pad = p; break; }
    }
    if (!pad) {
      this.prev = [];
      this.navDir = null;
      return empty;
    }
    const press = (i: number) => !!pad!.buttons[i]?.pressed;
    const down = pad.buttons.map((b) => !!b.pressed);
    const edges = new Set<number>();
    for (let i = 0; i < down.length; i++) {
      if (down[i] && !this.prev[i]) edges.add(i);
    }
    this.prev = down;

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    let moveX = Math.abs(ax) > DEAD ? ax : 0;
    let moveY = Math.abs(ay) > DEAD ? -ay : 0;
    if (press(14)) moveX -= 1;
    if (press(15)) moveX += 1;
    if (press(12)) moveY += 1;
    if (press(13)) moveY -= 1;
    moveX = Math.max(-1, Math.min(1, moveX));
    moveY = Math.max(-1, Math.min(1, moveY));
    const rx = pad.axes[2] ?? 0;
    const ry = pad.axes[3] ?? 0;
    const camX = Math.abs(rx) > DEAD ? rx : 0;
    const camY = Math.abs(ry) > DEAD ? ry : 0;

    let want: NavDir | null = null;
    if (press(12) || (ay < -UI_DEAD && Math.abs(ay) > Math.abs(ax))) want = 'up';
    else if (press(13) || (ay > UI_DEAD && Math.abs(ay) > Math.abs(ax))) want = 'down';
    else if (press(14) || (ax < -UI_DEAD && Math.abs(ax) >= Math.abs(ay))) want = 'left';
    else if (press(15) || (ax > UI_DEAD && Math.abs(ax) >= Math.abs(ay))) want = 'right';
    const uiEdges = new Set<NavDir>();
    if (want !== this.navDir) {
      this.navDir = want;
      this.navHold = 0;
      if (want) {
        uiEdges.add(want);
        this.navNext = 0.38;
      }
    } else if (want) {
      this.navHold += dt;
      if (this.navHold >= this.navNext) {
        uiEdges.add(want);
        this.navNext = this.navHold + 0.13;
      }
    }
    return { connected: true, moveX, moveY, camX, camY, edges, uiEdges };
  }
}

function visible(el: HTMLElement): boolean {
  if (el.closest('.hidden')) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
}

export function currentUiContainer(): HTMLElement | null {
  const fish = [...document.querySelectorAll<HTMLElement>('.fish-overlay')].filter(visible);
  if (fish.length) return fish[fish.length - 1];
  const overlays = [...document.querySelectorAll<HTMLElement>('.overlay')].filter(visible);
  if (overlays.length) return overlays[overlays.length - 1];
  const battle = document.querySelector<HTMLElement>('.battle-ui:not(.hidden)');
  if (battle && visible(battle)) return battle;
  return null;
}

export function uiFocusables(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
}

export function focusItem(el: HTMLElement): void {
  document.querySelectorAll('.gp-focus').forEach((x) => x.classList.remove('gp-focus'));
  el.classList.add('gp-focus');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function ensureGamepadFocus(): void {
  if (document.querySelector('.dialog-box')) return;
  const container = currentUiContainer();
  if (!container) return;
  const items = uiFocusables(container);
  if (!items.length) return;
  const active = document.activeElement as HTMLElement | null;
  if (!active || !items.includes(active)) focusItem(items[0]);
}

export function moveFocus(dir: NavDir): void {
  const container = currentUiContainer();
  if (!container) return;
  const items = uiFocusables(container);
  if (!items.length) return;
  const active = document.activeElement as HTMLElement | null;
  const cur = active && items.includes(active) ? active : null;
  if (!cur) {
    focusItem(items[0]);
    return;
  }
  const cr = cur.getBoundingClientRect();
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;
    const primary = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (primary <= 4) continue;
    const secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (best) {
    focusItem(best);
    return;
  }
  const idx = items.indexOf(cur);
  const step = dir === 'down' || dir === 'right' ? 1 : -1;
  focusItem(items[(idx + step + items.length) % items.length]);
}

export function adjustFocused(dir: -1 | 1): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (el instanceof HTMLSelectElement) {
    const next = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + dir));
    if (next !== el.selectedIndex) {
      el.selectedIndex = next;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  if (el instanceof HTMLInputElement && el.type === 'range') {
    const min = Number(el.min || 0);
    const max = Number(el.max || 100);
    const step = Number(el.step) || 5;
    const next = Math.max(min, Math.min(max, Number(el.value) + dir * step));
    el.value = String(next);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  return false;
}

export function activateFocused(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el || !visible(el)) return false;
  if (el instanceof HTMLButtonElement) {
    el.click();
    return true;
  }
  if (el instanceof HTMLInputElement) {
    if (el.type === 'checkbox' || el.type === 'radio') {
      el.click();
      return true;
    }
    if (el.type === 'text') {
      const ok = el.closest('.overlay')?.querySelector<HTMLButtonElement>('[data-ok]');
      if (ok) {
        ok.click();
        return true;
      }
    }
    return false;
  }
  if (el.getAttribute('role') === 'button' || el.classList.contains('starter-card')) {
    el.click();
    return true;
  }
  return false;
}

export function clickBack(): boolean {
  const container = currentUiContainer();
  if (!container) return false;
  const el = [...container.querySelectorAll<HTMLElement>('[data-close], [data-cancel], [data-back], [data-no], [data-skip], .battle-btn.back')].find(visible);
  if (!el) return false;
  el.click();
  return true;
}

export function padAdvance(): void {
  const opts = { key: ' ', code: 'Space', bubbles: true, cancelable: true };
  window.dispatchEvent(new KeyboardEvent('keydown', opts));
  window.dispatchEvent(new KeyboardEvent('keyup', opts));
}

export function clearGamepadFocus(): void {
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
}
