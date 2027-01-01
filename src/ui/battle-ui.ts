import { ABILITY_NAMES, MOVES, SPECIES, STATUS_NAMES, TYPE_COLORS, TYPE_NAMES, effectiveness } from '../data/species';
import { ensurePuki, pukiName, type Bag, type PukiInst } from '../game/state';
import { portraitUrl, type PortraitExpr } from './portraits';
import { icon } from './icons';
import { t, tr } from '../i18n';

type Side = 'player' | 'enemy';
type Action = 'fight' | 'bag' | 'puki' | 'run';

export class BattleUI {
  readonly root: HTMLElement;
  private infoEnemy: HTMLElement;
  private infoPlayer: HTMLElement;
  private msg: HTMLElement;
  private menu: HTMLElement;
  private flashEl: HTMLElement;
  private weatherEl: HTMLElement;
  private bannerEl: HTMLElement;
  private fast = false;
  private bannerTimer = 0;
  private prevPct: Record<Side, number> = { player: -1, enemy: -1 };

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'battle-ui hidden';
    this.root.innerHTML = `
      <div class="battle-flash" data-flash></div>
      <div class="battle-weather hidden" data-weather></div>
      <div class="battle-banner hidden" data-banner><div class="banner-main"></div><div class="banner-sub"></div></div>
      <div class="battle-info enemy" data-enemy></div>
      <div class="battle-info player" data-player></div>
      <div class="battle-bottom">
        <div class="battle-msg hidden" data-msg></div>
        <div class="battle-menu hidden" data-menu></div>
      </div>
    `;
    parent.append(this.root);
    this.infoEnemy = this.root.querySelector<HTMLElement>('[data-enemy]')!;
    this.infoPlayer = this.root.querySelector<HTMLElement>('[data-player]')!;
    this.msg = this.root.querySelector<HTMLElement>('[data-msg]')!;
    this.menu = this.root.querySelector<HTMLElement>('[data-menu]')!;
    this.flashEl = this.root.querySelector<HTMLElement>('[data-flash]')!;
    this.weatherEl = this.root.querySelector<HTMLElement>('[data-weather]')!;
    this.bannerEl = this.root.querySelector<HTMLElement>('[data-banner]')!;
  }

  setFast(v: boolean): void {
    this.fast = v;
  }

  banner(title: string, sub: string, variant: 'gold' | 'red' | 'blue' | 'white' = 'gold', dur = 1500): void {
    const main = this.bannerEl.querySelector<HTMLElement>('.banner-main')!;
    const small = this.bannerEl.querySelector<HTMLElement>('.banner-sub')!;
    main.textContent = title;
    small.textContent = sub;
    this.bannerEl.className = `battle-banner show var-${variant}`;
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add('show');
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.bannerEl.classList.add('hidden'), dur);
  }

  speedLines(dur = 450): void {
    if (this.fast || document.documentElement.classList.contains('a11y-reduce-motion')) return;
    const el = document.createElement('div');
    el.className = 'battle-speedlines';
    this.root.append(el);
    window.setTimeout(() => el.remove(), dur);
  }

  cutIn(species: string, side: Side, expr: PortraitExpr = 'normal'): void {
    if (this.fast || document.documentElement.classList.contains('a11y-reduce-motion')) return;
    const el = document.createElement('img');
    el.className = `battle-cutin ${side}`;
    el.src = portraitUrl(species, expr);
    el.alt = '';
    this.root.append(el);
    window.setTimeout(() => el.remove(), 560);
  }

  combo(n: number, side: Side): void {
    const el = document.createElement('div');
    el.className = `battle-combo ${side}`;
    el.textContent = `${n}×`;
    this.root.append(el);
    window.setTimeout(() => el.remove(), 800);
  }

  setVignette(on: boolean): void {
    this.root.classList.toggle('low-hp', on);
  }

  setWeather(text: string | null): void {
    if (!text) {
      this.weatherEl.classList.add('hidden');
      this.weatherEl.textContent = '';
      return;
    }
    this.weatherEl.textContent = text;
    this.weatherEl.classList.remove('hidden');
  }

  flash(color?: string, strength = 0.55): void {
    this.flashEl.style.background = color ?? '#fff';
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = String(strength);
    void this.flashEl.offsetWidth;
    this.flashEl.style.transition = 'opacity .28s ease-out';
    this.flashEl.style.opacity = '0';
  }

  damageNumber(side: Side, amount: number, eff: number, crit = false, opts: { color?: string; big?: boolean; combo?: number } = {}): void {
    const el = document.createElement('div');
    el.className = `dmg-num ${side === 'enemy' ? 'enemy' : 'player'}${eff > 1 ? ' super' : eff < 1 ? ' weak' : ''}${crit ? ' crit' : ''}${opts.big ? ' big' : ''}`;
    el.textContent = crit ? `CRIT ${amount}!` : eff > 1 ? `${amount}!` : `${amount}`;
    if (opts.color) el.style.color = opts.color;
    if (opts.combo && opts.combo > 1) el.dataset.combo = `${opts.combo}×`;
    el.style.left = side === 'enemy' ? `${30 + Math.random() * 14}%` : `${60 + Math.random() * 14}%`;
    el.style.top = side === 'enemy' ? `${24 + Math.random() * 10}%` : `${52 + Math.random() * 8}%`;
    this.root.append(el);
    window.setTimeout(() => el.remove(), 850);
  }

  show(): void {
    this.prevPct.player = -1;
    this.prevPct.enemy = -1;
    this.root.classList.remove('low-hp');
    this.root.querySelectorAll('.battle-speedlines, .battle-cutin, .battle-combo').forEach((e) => e.remove());
    this.root.classList.remove('hidden');
    this.root.classList.remove('enter');
    void this.root.offsetWidth;
    this.root.classList.add('enter');
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.clearMenu();
    this.msg.classList.add('hidden');
    this.setWeather(null);
  }

  setInfo(side: Side, p: PukiInst, expr: PortraitExpr = 'normal'): void {
    const sp = SPECIES[p.species];
    const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    const cls = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
    const oldPct = this.prevPct[side];
    this.prevPct[side] = pct;
    const showChip = oldPct >= 0 && oldPct > pct + 0.5;
    const el = side === 'enemy' ? this.infoEnemy : this.infoPlayer;
    if (side === 'player') this.root.classList.toggle('low-hp', p.hp > 0 && pct <= 25);
    const xpNeed = p.level * p.level * 6;
    const xpPct = side === 'player' ? Math.max(0, Math.min(100, (p.xp / xpNeed) * 100)) : 0;
    const status = p.status ? `<span class="status-pill status-${p.status}">${STATUS_NAMES[p.status]}</span>` : '';
    const stages = p.stages ?? {};
    const stageTxt = (['atk', 'def', 'spd'] as const)
      .filter((k) => (stages[k] ?? 0) !== 0)
      .map((k) => `${k.toUpperCase()}${(stages[k] ?? 0) > 0 ? '▲'.repeat(stages[k]!) : '▼'.repeat(-(stages[k]!))}`)
      .join(' ');
    el.classList.toggle('hurt-shake', expr === 'hurt');
    el.innerHTML = `
      <div class="name-row">
        <img class="portrait-sm expr-${expr}${p.shiny ? ' shiny' : ''}" src="${portraitUrl(p.species, expr)}" alt="">
        <span>${p.shiny ? '★ ' : ''}${pukiName(p)} <small style="color:#c8d6e6">Lv.${p.level}</small></span>
        <span class="badge" style="background:${TYPE_COLORS[sp.type]}">${TYPE_NAMES[sp.type]}</span>
      </div>
      <div class="info-sub">${ABILITY_NAMES[sp.ability]}${status}${stageTxt ? `<span class="stage-txt">${stageTxt}</span>` : ''}</div>
      <div class="hpbar ${cls}" style="height:10px;margin-top:6px">${showChip ? `<i class="hp-chip" style="width:${oldPct}%"></i>` : ''}<i style="width:${pct}%"></i></div>
      <div class="hp-num">${p.hp}/${p.maxHp} HP</div>
      ${side === 'player' ? `<div class="xpbar"><i style="width:${xpPct}%"></i></div><div class="hp-num">${p.xp}/${xpNeed} XP</div>` : ''}
    `;
    if (showChip) {
      const chip = el.querySelector<HTMLElement>('.hp-chip');
      if (chip) requestAnimationFrame(() => { chip.style.width = `${pct}%`; });
    }
  }

  private clearMenu(): void {
    this.menu.innerHTML = '';
    this.menu.classList.add('hidden');
    this.menu.classList.remove('single');
  }

  private renderMenu(html: string): void {
    this.msg.classList.add('hidden');
    this.menu.classList.remove('hidden');
    this.menu.innerHTML = html;
  }

  message(text: string): Promise<void> {
    text = tr(text);
    return new Promise((resolve) => {
      this.clearMenu();
      this.msg.classList.remove('hidden');
      const span = document.createElement('span');
      const more = document.createElement('span');
      more.className = 'more';
      more.textContent = '▼';
      this.msg.replaceChildren(span, more);
      let idx = 0;
      let timer = 0;
      let finished = false;
      const finishTyping = () => {
        if (finished) return;
        finished = true;
        if (timer) window.clearInterval(timer);
        span.textContent = text;
      };
      const cleanup = () => {
        if (timer) window.clearInterval(timer);
        this.msg.removeEventListener('click', done);
        window.removeEventListener('keydown', onKey);
      };
      const done = (e?: Event) => {
        e?.preventDefault();
        e?.stopPropagation();
        if (!finished) {
          finishTyping();
          return;
        }
        cleanup();
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E') done(e);
      };
      const reduce = document.documentElement.classList.contains('a11y-reduce-motion');
      if (reduce || text.length < 4) {
        span.textContent = text;
        finished = true;
      } else {
        span.textContent = '';
        timer = window.setInterval(() => {
          idx += 1;
          span.textContent = text.slice(0, idx);
          if (idx >= text.length) finishTyping();
        }, this.fast ? 4 : 22);
      }
      this.msg.addEventListener('click', done);
      window.addEventListener('keydown', onKey);
    });
  }

  chooseAction(canRun = true): Promise<Action> {
    return new Promise((resolve) => {
      this.renderMenu(`
        <button class="battle-btn" data-a="fight">${t('FIGHT')}<small>${t('Choose a move')}</small></button>
        <button class="battle-btn" data-a="bag">${t('BAG')}<small>${t('Items')}</small></button>
        <button class="battle-btn" data-a="puki">${t('PUKI')}<small>${t('Switch partner')}</small></button>
        ${canRun ? `<button class="battle-btn" data-a="run">${t('RUN')}<small>${t('Try to escape')}</small></button>` : ''}
      `);
      this.menu.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => {
        b.onclick = () => {
          const a = b.dataset.a as Action;
          this.clearMenu();
          resolve(a);
        };
      });
    });
  }

  chooseMove(p: PukiInst, defType?: string): Promise<number | null> {
    return new Promise((resolve) => {
      ensurePuki(p);
      const buttons = p.moves.map((id, i) => {
        const m = MOVES[id];
        const pp = p.pp?.[i] ?? 0;
        const eff = defType && m.power > 0 ? effectiveness(m.type, defType as never) : 1;
        const hint = !defType || m.power <= 0 ? '' : eff > 1 ? ' <b class="eff-up">▲ Super</b>' : eff < 1 ? ' <b class="eff-down">▼ Weak</b>' : ' <b class="eff-mid">• Neutral</b>';
        const detail = m.power <= 0
          ? `STATUS · ${TYPE_NAMES[m.type]} · ACC ${m.accuracy}${m.status ? ` · ${m.status.toUpperCase()}` : ''}`
          : `${TYPE_NAMES[m.type]} · PWR ${m.power}${m.priority ? ' · PRIORITY' : ''}${m.multi ? ` · ${m.multi[0]}-${m.multi[1]} HITS` : ''} · ACC ${m.accuracy}`;
        return `<button class="battle-btn move" data-i="${i}" ${pp <= 0 ? 'disabled' : ''}>${m.name}<small>${detail} · PP ${pp}/${m.pp}${hint}</small></button>`;
      }).join('');
      this.renderMenu(`${buttons}<button class="battle-btn back" data-i="-1" style="grid-column:1/-1">${t('Back')}</button>`);
      this.menu.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.i);
          if (i >= 0 && (p.pp?.[i] ?? 0) <= 0) return;
          this.clearMenu();
          resolve(i < 0 ? null : i);
        };
      });
    });
  }

  chooseBag(bag: Bag, allowOrb = true): Promise<'orb' | 'greatorb' | 'potion' | 'berry' | null> {
    return new Promise((resolve) => {
      this.renderMenu(`
        <button class="battle-btn move" data-c="orb" ${allowOrb && bag.orb > 0 ? '' : 'disabled'}>${icon('orb', 15)} ${t('Puki Orb')} ×${bag.orb}<small>${allowOrb ? t('Catch a weakened wild Pukimon') : t("Can't catch a trainer's Pukimon")}</small></button>
        <button class="battle-btn move" data-c="greatorb" ${allowOrb && bag.greatorb > 0 ? '' : 'disabled'}>${icon('greatorb', 15)} ${t('Great Orb')} ×${bag.greatorb}<small>${t('Stronger catch rate')}</small></button>
        <button class="battle-btn move" data-c="potion" ${bag.potion > 0 ? '' : 'disabled'}>${icon('potion', 15)} ${t('Potion')} ×${bag.potion}<small>${t('Heal 30 HP')}</small></button>
        <button class="battle-btn move" data-c="berry" ${bag.berry > 0 ? '' : 'disabled'}>${icon('berry', 15)} ${t('Berry')} ×${bag.berry}<small>${t('Heal 20 HP')}</small></button>
        <button class="battle-btn back" data-c="back" style="grid-column:1/-1">${t('Back')}</button>
      `);
      this.menu.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => {
        b.onclick = () => {
          const c = b.dataset.c!;
          this.clearMenu();
          resolve(c === 'back' ? null : (c as 'orb' | 'greatorb' | 'potion' | 'berry'));
        };
      });
    });
  }

  chooseParty(party: PukiInst[], activeIdx: number): Promise<number | null> {
    return new Promise((resolve) => {
      const rows = party.map((p, i) => {
        const disabled = i === activeIdx || p.hp <= 0;
        const lead = i === 0 ? ` · ★ ${t('Lead')}` : '';
        return `<button class="battle-btn move" data-p="${i}" ${disabled ? 'disabled' : ''}>${pukiName(p)} Lv.${p.level}<small>${p.hp}/${p.maxHp} HP${lead}${i === activeIdx ? ` · ${t('active')}` : p.hp <= 0 ? ` · ${t('fainted')}` : ''}</small></button>`;
      }).join('');
      this.renderMenu(`${rows}<button class="battle-btn back" data-p="-1" style="grid-column:1/-1">${t('Back')}</button>`);
      this.menu.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => {
        b.onclick = () => {
          const i = Number(b.dataset.p);
          this.clearMenu();
          resolve(i < 0 ? null : i);
        };
      });
    });
  }
}
