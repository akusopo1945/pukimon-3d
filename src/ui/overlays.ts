import { SPECIES, STARTERS, TYPE_COLORS, TYPE_NAMES } from '../data/species';
import { getMap } from '../data/maps';
import type { GameState } from '../game/state';

function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

export interface MenuCallbacks {
  onUsePotion: (idx: number) => void;
  onSave: () => void;
  onClose: () => void;
}

export class Overlays {
  private toastWrap: HTMLElement;
  private hud: HTMLElement | null = null;
  private promptEl: HTMLElement | null = null;
  private modal: HTMLElement | null = null;

  constructor(private root: HTMLElement) {
    root.innerHTML = '';
    this.toastWrap = document.createElement('div');
    this.toastWrap.className = 'toast-wrap';
    root.append(this.toastWrap);
  }

  showTitle(hasSave: boolean, onNew: () => void, onContinue: () => void): void {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.innerHTML = `
      <div class="title-logo">
        <h1>PUKIMON <span>3D</span></h1>
        <p>OLD-SCHOOL MONSTER COLLECTING IN A BLOCKY 3D WORLD</p>
      </div>
      <div class="title-actions">
        ${hasSave ? '<button class="btn alt" data-continue>CONTINUE</button>' : ''}
        <button class="btn" data-new>NEW GAME</button>
      </div>
      <div class="title-foot">Original fan-made web game. Pukimon, Palmwind Town and all assets are original creations.</div>
    `;
    el.querySelector<HTMLButtonElement>('[data-new]')!.onclick = () => {
      el.remove();
      onNew();
    };
    const cont = el.querySelector<HTMLButtonElement>('[data-continue]');
    if (cont) cont.onclick = () => { el.remove(); onContinue(); };
    this.root.append(el);
  }

  showStarter(onPick: (id: string) => void): void {
    const el = document.createElement('div');
    el.className = 'overlay';
    const cards = STARTERS.map((id) => {
      const sp = SPECIES[id];
      const typeColor = TYPE_COLORS[sp.type];
      return `
        <div class="starter-card" data-id="${id}">
          <div class="starter-orb" style="background:${hex(sp.colors.body)}"></div>
          <h3>${sp.name}</h3>
          <span class="badge" style="background:${typeColor}">${TYPE_NAMES[sp.type]}</span>
          <div class="dex">${sp.dex}</div>
          <div class="sub" style="color:#9fb2c8;font-size:12px">HP ${sp.base.hp} · ATK ${sp.base.atk} · DEF ${sp.base.def} · SPD ${sp.base.spd}</div>
        </div>`;
    }).join('');
    el.innerHTML = `
      <div class="panel" style="max-width:860px">
        <div class="menu-head"><h2>Choose your first Pukimon</h2></div>
        <p style="color:#b8c7d8;margin:6px 0 16px">Professor Willowdale left three partners at the Puki Center. Pick the one that fits your style.</p>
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

  createHud(onMenu: () => void): void {
    this.hideHud();
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = `
      <div class="hud-topleft">
        <div class="map-chip" data-map></div>
        <div class="party-mini" data-party></div>
      </div>
      <div class="hud-topright">
        <button class="icon-btn" data-menu>Menu (M)</button>
      </div>
      <div class="interact-prompt hidden" data-prompt></div>
      <div class="hint-bar">WASD / Arrows move · Shift run · Drag orbit · Scroll zoom · E interact · M menu</div>
    `;
    hud.querySelector<HTMLButtonElement>('[data-menu]')!.onclick = onMenu;
    this.root.append(hud);
    this.hud = hud;
    this.promptEl = hud.querySelector<HTMLElement>('[data-prompt]');
  }

  hideHud(): void {
    this.hud?.remove();
    this.hud = null;
    this.promptEl = null;
  }

  updateHud(state: GameState): void {
    if (!this.hud) return;
    const mapEl = this.hud.querySelector<HTMLElement>('[data-map]');
    if (mapEl) mapEl.textContent = getMap(state.map).name;
    const partyEl = this.hud.querySelector<HTMLElement>('[data-party]');
    if (!partyEl) return;
    partyEl.innerHTML = state.party.map((p) => {
      const sp = SPECIES[p.species];
      const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      return `<div class="party-chip">
        <div class="row"><span>${sp.name}</span><span>Lv.${p.level}</span></div>
        <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
        <div class="row" style="color:#9fb2c8"><span>${p.hp}/${p.maxHp} HP</span><span>${TYPE_NAMES[sp.type]}</span></div>
      </div>`;
    }).join('');
  }

  setPrompt(text: string | null): void {
    if (!this.promptEl) return;
    if (!text) {
      this.promptEl.classList.add('hidden');
      return;
    }
    this.promptEl.textContent = text;
    this.promptEl.classList.remove('hidden');
  }

  showToast(text: string): void {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    this.toastWrap.append(t);
    window.setTimeout(() => t.remove(), 2800);
  }

  showDialog(name: string, lines: string[]): Promise<void> {
    if (lines.length === 0) return Promise.resolve();
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'dialog-box';
      el.innerHTML = `<div class="dialog-name"></div><div class="dialog-text"></div><div class="dialog-next">E / Click to continue ▼</div>`;
      el.querySelector<HTMLElement>('.dialog-name')!.textContent = name;
      const textEl = el.querySelector<HTMLElement>('.dialog-text')!;
      let idx = 0;
      const render = () => { textEl.textContent = lines[idx]; };
      const cleanup = () => {
        window.removeEventListener('keydown', onKey, true);
        el.remove();
        resolve();
      };
      const advance = () => {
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
      this.root.append(el);
    });
  }

  openMenu(state: GameState, cb: MenuCallbacks): void {
    this.closeMenu();
    const el = document.createElement('div');
    el.className = 'overlay';
    const panel = document.createElement('div');
    panel.className = 'panel';
    el.append(panel);
    const render = () => {
      const rows = state.party.map((p, i) => {
        const sp = SPECIES[p.species];
        const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
        const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
        const canPotion = state.bag.potion > 0 && p.hp > 0 && p.hp < p.maxHp;
        return `<div class="menu-row">
          <div class="info">
            <b>${sp.name}</b> <span class="sub">Lv.${p.level} · ${TYPE_NAMES[sp.type]} · ${p.hp}/${p.maxHp} HP · ${p.xp}/${p.level * p.level * 6} XP</span>
            <div class="hpbar ${cls}"><i style="width:${pct}%"></i></div>
          </div>
          <button class="btn alt" data-potion="${i}" ${canPotion ? '' : 'disabled'}>Potion</button>
        </div>`;
      }).join('');
      const dex = state.dex ?? {};
      const totalSpecies = Object.keys(SPECIES).length;
      const seenCount = Object.values(dex).filter((v) => v === 'seen' || v === 'caught').length;
      const caughtCount = Object.values(dex).filter((v) => v === 'caught').length;
      panel.innerHTML = `
        <div class="menu-head"><h2>Pause Menu</h2><span class="sub" style="color:#9fb2c8">Dex: <b>${seenCount}/${totalSpecies}</b> seen · <b>${caughtCount}</b> caught<br>Puki Orbs: <b>${state.bag.orb}</b> · Potions: <b>${state.bag.potion}</b></span></div>
        <div class="menu-list">${rows}</div>
        <div class="menu-actions">
          <button class="btn alt" data-save>Save Game</button>
          <button class="btn" data-close>Resume</button>
        </div>`;
      panel.querySelectorAll<HTMLButtonElement>('[data-potion]').forEach((b) => {
        b.onclick = () => {
          cb.onUsePotion(Number(b.dataset.potion));
          render();
        };
      });
      panel.querySelector<HTMLButtonElement>('[data-save]')!.onclick = () => cb.onSave();
      panel.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => cb.onClose();
    };
    render();
    this.modal = el;
    this.root.append(el);
  }

  closeMenu(): void {
    this.modal?.remove();
    this.modal = null;
  }
}
