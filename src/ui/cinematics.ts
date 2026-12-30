export class Cinematics {
  private root: HTMLElement;
  private titleEl: HTMLElement;
  private titleH: HTMLElement;
  private titleP: HTMLElement;
  private loadEl: HTMLElement;
  private loadTitle: HTMLElement;
  private loadBar: HTMLElement;
  private loadPct: HTMLElement;
  private loadTip: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'cine-black hidden';
    this.root.innerHTML = `
      <div class="cine-iris"></div>
      <div class="cine-title hidden">
        <div class="cine-kicker">NOW ENTERING</div>
        <h1 data-h></h1>
        <p data-p></p>
        <div class="cine-skip">Press any key to continue</div>
      </div>
      <div class="cine-loading hidden">
        <div class="cine-load-title" data-lt></div>
        <div class="cine-bar"><i data-bar></i></div>
        <div class="cine-pct" data-pct>0%</div>
        <div class="cine-tip" data-tip></div>
      </div>
    `;
    parent.append(this.root);
    this.titleEl = this.root.querySelector<HTMLElement>('.cine-title')!;
    this.titleH = this.root.querySelector<HTMLElement>('[data-h]')!;
    this.titleP = this.root.querySelector<HTMLElement>('[data-p]')!;
    this.loadEl = this.root.querySelector<HTMLElement>('.cine-loading')!;
    this.loadTitle = this.root.querySelector<HTMLElement>('[data-lt]')!;
    this.loadBar = this.root.querySelector<HTMLElement>('[data-bar]')!;
    this.loadPct = this.root.querySelector<HTMLElement>('[data-pct]')!;
    this.loadTip = this.root.querySelector<HTMLElement>('[data-tip]')!;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  async fadeToBlack(): Promise<void> {
    this.root.classList.remove('hidden');
    this.root.classList.remove('fade-out');
    this.titleEl.classList.add('hidden');
    this.loadEl.classList.add('hidden');
    // force reflow so the opacity transition plays
    void this.root.offsetWidth;
    this.root.classList.add('fade-in');
    this.root.classList.remove('iris-in');
    void this.root.offsetWidth;
    this.root.classList.add('iris-in');
    await this.wait(420);
  }

  showLoading(regionName: string, mapName: string): void {
    this.loadEl.classList.remove('hidden');
    this.loadTitle.textContent = `${regionName} — ${mapName}`;
    this.loadTip.textContent = 'Rendering terrain, trees and landmarks...';
    this.setProgress(0);
  }

  setProgress(p: number): void {
    const pct = Math.max(0, Math.min(100, Math.round(p * 100)));
    this.loadBar.style.width = `${pct}%`;
    this.loadPct.textContent = `${pct}%`;
  }

  hideLoading(): void {
    this.loadEl.classList.add('hidden');
  }

  async titleCard(name: string, tagline: string, minMs = 1500): Promise<void> {
    this.titleH.textContent = name;
    this.titleP.textContent = tagline;
    this.titleEl.classList.remove('hidden');
    this.titleEl.classList.remove('show');
    void this.titleEl.offsetWidth;
    this.titleEl.classList.add('show');
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', onPointer);
        resolve();
      };
      const onKey = () => finish();
      const onPointer = () => finish();
      const timer = window.setTimeout(() => {
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', onPointer);
      }, 450);
      window.setTimeout(() => {
        window.clearTimeout(timer);
        finish();
      }, minMs);
    });
    this.titleEl.classList.remove('show');
    this.titleEl.classList.add('hidden');
  }

  async fadeFromBlack(): Promise<void> {
    this.root.classList.remove('fade-in', 'iris-in');
    this.root.classList.add('fade-out');
    await this.wait(520);
    this.root.classList.add('hidden');
    this.root.classList.remove('fade-out');
  }

  hardHide(): void {
    this.root.classList.add('hidden');
    this.root.classList.remove('fade-in', 'fade-out', 'iris-in');
    this.titleEl.classList.add('hidden');
    this.loadEl.classList.add('hidden');
  }
}
