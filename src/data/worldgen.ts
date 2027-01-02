import type { MapDef, NpcDef, SignDef, WarpDef } from './maps';

const W = 64;
const H = 64;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Grid {
  rows: string[][];
  constructor(fill = '.') {
    this.rows = Array.from({ length: H }, () => Array<string>(W).fill(fill));
    for (let x = 0; x < W; x++) {
      this.rows[0][x] = 'T';
      this.rows[H - 1][x] = 'T';
    }
    for (let z = 0; z < H; z++) {
      this.rows[z][0] = 'T';
      this.rows[z][W - 1] = 'T';
    }
  }
  get(x: number, z: number): string {
    if (x < 0 || z < 0 || x >= W || z >= H) return 'T';
    return this.rows[z][x];
  }
  set(x: number, z: number, ch: string): void {
    if (x < 0 || z < 0 || x >= W || z >= H) return;
    this.rows[z][x] = ch;
  }
  carve(waypoints: [number, number][]): void {
    for (let i = 0; i < waypoints.length - 1; i++) {
      let [x, z] = waypoints[i];
      const [tx, tz] = waypoints[i + 1];
      while (x !== tx) {
        x += Math.sign(tx - x);
        this.set(x, z, '=');
      }
      while (z !== tz) {
        z += Math.sign(tz - z);
        this.set(x, z, '=');
      }
      this.set(tx, tz, '=');
    }
    const [sx, sz] = waypoints[0];
    this.set(sx, sz, '=');
  }
  circle(cx: number, cz: number, r: number, ch: string, onlyOn?: string): void {
    for (let z = cz - r; z <= cz + r; z++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (Math.hypot(x - cx, z - cz) > r) continue;
        if (x < 1 || z < 1 || x >= W - 1 || z >= H - 1) continue;
        if (onlyOn && this.get(x, z) !== onlyOn) continue;
        this.set(x, z, ch);
      }
    }
  }
  nearPath(x: number, z: number, dist = 1): boolean {
    for (let dz = -dist; dz <= dist; dz++) {
      for (let dx = -dist; dx <= dist; dx++) {
        if (this.get(x + dx, z + dz) === '=') return true;
      }
    }
    return false;
  }
  reserve(x: number, z: number, r = 2): void {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 1 || nz < 1 || nx >= W - 1 || nz >= H - 1) continue;
        const ch = this.get(nx, nz);
        if (ch !== '=' && ch !== '~' && ch !== 'L') this.set(nx, nz, '.');
      }
    }
  }
  toStrings(): string[] {
    return this.rows.map((r) => r.join(''));
  }
}

interface Reserved { x: number; z: number; r: number }

function scatter(
  g: Grid,
  rnd: () => number,
  reserved: Reserved[],
  ch: string,
  prob: number,
  opts: { avoidPath?: boolean; onlyOn?: string } = {},
): void {
  const onlyOn = opts.onlyOn ?? '.';
  for (let z = 2; z < H - 2; z++) {
    for (let x = 2; x < W - 2; x++) {
      if (g.get(x, z) !== onlyOn) continue;
      if (opts.avoidPath !== false && g.nearPath(x, z, 1)) continue;
      if (reserved.some((r) => Math.hypot(x - r.x, z - r.z) <= r.r)) continue;
      if (rnd() < prob) g.set(x, z, ch);
    }
  }
}

function grassPatches(g: Grid, rnd: () => number, reserved: Reserved[], count: number): void {
  for (let i = 0; i < count; i++) {
    const cx = 4 + Math.floor(rnd() * (W - 8));
    const cz = 4 + Math.floor(rnd() * (H - 8));
    const r = 1 + Math.floor(rnd() * 3);
    if (reserved.some((q) => Math.hypot(cx - q.x, cz - q.z) < q.r + r + 1)) continue;
    for (let z = cz - r; z <= cz + r; z++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (Math.hypot(x - cx, z - cz) > r) continue;
        if (g.get(x, z) !== '.') continue;
        if (g.nearPath(x, z, 1)) continue;
        g.set(x, z, ',');
      }
    }
  }
}

export function generateMosswood(): MapDef {
  const g = new Grid('.');
  const rnd = rng(1337);
  const warps: WarpDef[] = [
    { x: 32, z: 63, to: 'town', toX: 11, toZ: 1, label: 'Palmwind Town' },
    { x: 63, z: 30, to: 'ember', toX: 2, toZ: 32, label: 'Ember Ridge' },
    { x: 38, z: 42, to: 'mossycave', toX: 11, toZ: 18, label: 'Mossy Cave' },
  ];
  const npcs: NpcDef[] = [
    {
      id: 'warden_mosswood',
      name: 'Warden Fern',
      x: 44,
      z: 18,
      color: 0x3fa858,
      dialog: ['The forest answers to those who listen.', 'Show me your bond with your Pukimon!'],
      dialogAfter: ['The roots sing your name now, trainer.'],
      team: [
        { species: 'mossling', level: 10 },
        { species: 'leafling', level: 11 },
        { species: 'thornleaf', level: 12 },
      ],
      reward: { orb: 3, potion: 2, coins: 550 },
    },
    {
      id: 'botanist',
      name: 'Botanist Wira',
      x: 21,
      z: 26,
      color: 0x8f5bb8,
      dialog: ['Mossling hide in the deepest grass here.', 'They are calm, but stubborn in battle.'],
    },
    {
      id: 'shrine_moss',
      name: 'Moss Shrine',
      x: 29,
      z: 35,
      color: 0x3fa858,
      kind: 'legend',
      legendSpecies: 'verdantle',
      dialog: ['An ancient moss-covered shrine hums softly.', 'Defeat Warden Fern and the cave keeper, then return to seek Verdantle.'],
    },
  ];
  const signs: SignDef[] = [
    { x: 33, z: 61, text: 'MOSS-WOOD — East: Ember Ridge. South: Palmwind Town.' },
    { x: 61, z: 29, text: 'Thick canopy ahead. Keep to the path.' },
    { x: 36, z: 43, text: 'MOSSY CAVE — South branch from the central trail.' },
  ];
  const hidden = [
    { x: 34, z: 50, item: 'orb' as const, amount: 2 },
    { x: 21, z: 26, item: 'potion' as const, amount: 1 },
    { x: 43, z: 15, item: 'coins' as const, amount: 150 },
  ];
  const reserved: Reserved[] = [
    ...npcs.map((n) => ({ x: n.x, z: n.z, r: 3 })),
    ...signs.map((s) => ({ x: s.x, z: s.z, r: 1 })),
    ...hidden.map((h) => ({ x: h.x, z: h.z, r: 1 })),
    { x: 32, z: 63, r: 3 },
    { x: 63, z: 30, r: 3 },
    { x: 38, z: 42, r: 3 },
  ];
  g.circle(14, 44, 4, '~');
  g.circle(30, 50, 2, '~');
  g.carve([[32, 63], [32, 36], [20, 36], [20, 16], [44, 16], [62, 16], [62, 30], [63, 30]]);
  g.carve([[32, 36], [32, 42], [38, 42]]);
  for (const n of npcs) g.reserve(n.x, n.z, 2);
  for (const s of signs) { g.reserve(s.x, s.z, 1); g.set(s.x, s.z, 'S'); }
  for (const h of hidden) g.reserve(h.x, h.z, 1);
  scatter(g, rnd, reserved, 'T', 0.24);
  grassPatches(g, rnd, reserved, 30);
  scatter(g, rnd, reserved, 'F', 0.02);
  scatter(g, rnd, reserved, '#', 0.015);
  return {
    id: 'mosswood',
    name: 'Mosswood',
    region: 'mosswood',
    music: 'mosswood',
    rows: g.toStrings(),
    warps,
    npcs,
    signs,
    encounters: [
      { species: 'mossling', weight: 35, min: 6, max: 10 },
      { species: 'leafling', weight: 25, min: 6, max: 9 },
      { species: 'dewfin', weight: 15, min: 6, max: 9 },
      { species: 'wispurr', weight: 15, min: 5, max: 8 },
      { species: 'pebblo', weight: 10, min: 6, max: 9 },
    ],
    hidden,
  };
}

export function generateEmber(): MapDef {
  const g = new Grid('.');
  const rnd = rng(4242);
  const warps: WarpDef[] = [
    { x: 1, z: 32, to: 'mosswood', toX: 62, toZ: 30, label: 'Mosswood' },
    { x: 32, z: 63, to: 'tidal', toX: 2, toZ: 32, label: 'Tidal Shore' },
    { x: 25, z: 25, to: 'embermine', toX: 11, toZ: 18, label: 'Ember Mine' },
  ];
  const npcs: NpcDef[] = [
    {
      id: 'warden_ember',
      name: 'Warden Ignis',
      x: 46,
      z: 18,
      color: 0xd94f1e,
      dialog: ['Only the steady walk through Ember Ridge.', 'Prove your flame can withstand mine!'],
      dialogAfter: ['The ridge respects you now.'],
      team: [
        { species: 'pebblo', level: 11 },
        { species: 'emberhorn', level: 12 },
        { species: 'blazefang', level: 13 },
      ],
      reward: { orb: 4, potion: 2, coins: 650 },
    },
    {
      id: 'miner',
      name: 'Miner Darto',
      x: 33,
      z: 45,
      color: 0x7a6a5a,
      dialog: ['Lava pools are too hot to cross.', 'Emberhorn love the warm stones near them.', 'Ember Mine is up the west branch from the main ridge path.'],
    },
    {
      id: 'shrine_ember',
      name: 'Ember Shrine',
      x: 36,
      z: 30,
      color: 0xd94f1e,
      kind: 'legend',
      legendSpecies: 'cindrake',
      dialog: ['A warm stone altar smolders with old embers.', 'Bring the blessing of Verdantle to wake Cindrake.'],
    },
  ];
  const signs: SignDef[] = [
    { x: 3, z: 31, text: 'EMBER RIDGE — West: Mosswood. South: Tidal Shore.' },
    { x: 33, z: 61, text: 'Watch for lava. The path is safe.' },
    { x: 24, z: 31, text: 'EMBER MINE — West branch off the main ridge path.' },
  ];
  const hidden = [
    { x: 31, z: 45, item: 'orb' as const, amount: 2 },
    { x: 45, z: 25, item: 'greatorb' as const, amount: 1 },
    { x: 15, z: 31, item: 'coins' as const, amount: 200 },
  ];
  const reserved: Reserved[] = [
    ...npcs.map((n) => ({ x: n.x, z: n.z, r: 3 })),
    ...signs.map((s) => ({ x: s.x, z: s.z, r: 1 })),
    ...hidden.map((h) => ({ x: h.x, z: h.z, r: 1 })),
    { x: 1, z: 32, r: 3 },
    { x: 32, z: 63, r: 3 },
    { x: 25, z: 25, r: 3 },
  ];
  for (let i = 0; i < 9; i++) {
    const cx = 6 + Math.floor(rnd() * (W - 12));
    const cz = 6 + Math.floor(rnd() * (H - 12));
    if (reserved.some((r) => Math.hypot(cx - r.x, cz - r.z) < r.r + 4)) continue;
    g.circle(cx, cz, 2 + Math.floor(rnd() * 2), 'L');
  }
  g.carve([[1, 32], [32, 32], [32, 63]]);
  g.carve([[32, 32], [46, 32], [46, 20]]);
  g.carve([[32, 32], [25, 32], [25, 25]]);
  for (const n of npcs) g.reserve(n.x, n.z, 2);
  for (const s of signs) { g.reserve(s.x, s.z, 1); g.set(s.x, s.z, 'S'); }
  for (const h of hidden) g.reserve(h.x, h.z, 1);
  scatter(g, rnd, reserved, '#', 0.2);
  grassPatches(g, rnd, reserved, 22);
  return {
    id: 'ember',
    name: 'Ember Ridge',
    region: 'ember',
    music: 'ember',
    rows: g.toStrings(),
    warps,
    npcs,
    signs,
    encounters: [
      { species: 'emberhorn', weight: 35, min: 8, max: 12 },
      { species: 'pebblo', weight: 25, min: 7, max: 10 },
      { species: 'sparkit', weight: 20, min: 7, max: 10 },
      { species: 'leafling', weight: 10, min: 6, max: 9 },
      { species: 'wispurr', weight: 10, min: 6, max: 9 },
    ],
    hidden,
  };
}

export function generateTidal(): MapDef {
  const g = new Grid('.');
  const rnd = rng(777);
  const warps: WarpDef[] = [
    { x: 32, z: 0, to: 'pond', toX: 8, toZ: 19, label: 'Stillwater Pond' },
    { x: 1, z: 32, to: 'ember', toX: 32, toZ: 62, label: 'Ember Ridge' },
    { x: 62, z: 30, to: 'frostpeak', toX: 2, toZ: 32, label: 'Frostpeak' },
  ];
  const npcs: NpcDef[] = [
    {
      id: 'warden_tidal',
      name: 'Warden Coral',
      x: 40,
      z: 29,
      color: 0x2f7fe0,
      dialog: ['The tide tests everyone who walks this shore.', 'Let us see how your team rides the wave!'],
      dialogAfter: ['The shore remembers your footsteps.'],
      team: [
        { species: 'dewfin', level: 12 },
        { species: 'coralisk', level: 13 },
        { species: 'tidalon', level: 13 },
      ],
      reward: { orb: 4, potion: 3, coins: 750 },
    },
    {
      id: 'fisher',
      name: 'Fisher Ono',
      x: 33,
      z: 10,
      color: 0x4a7bd1,
      dialog: ['Coralisk comb the shallows for shiny pebbles.', 'The pier is a good place to watch them.'],
    },
    {
      id: 'shrine_tidal',
      name: 'Tidal Shrine',
      x: 46,
      z: 32,
      color: 0x2f7fe0,
      kind: 'legend',
      legendSpecies: 'abyssaur',
      dialog: ['A tide-worn shrine glistens with salt crystals.', 'Only after Cindrake answers may Abyssaur surface.'],
    },
  ];
  const signs: SignDef[] = [
    { x: 33, z: 2, text: 'TIDAL SHORE — North: Stillwater Pond. West: Ember Ridge. East: Frostpeak.' },
    { x: 3, z: 31, text: 'TIDAL SHORE — Mind the tide line.' },
  ];
  const hidden = [
    { x: 33, z: 20, item: 'orb' as const, amount: 2 },
    { x: 54, z: 36, item: 'potion' as const, amount: 2 },
    { x: 20, z: 31, item: 'coins' as const, amount: 150 },
  ];
  const reserved: Reserved[] = [
    ...npcs.map((n) => ({ x: n.x, z: n.z, r: 3 })),
    ...signs.map((s) => ({ x: s.x, z: s.z, r: 1 })),
    ...hidden.map((h) => ({ x: h.x, z: h.z, r: 1 })),
    { x: 32, z: 0, r: 3 },
    { x: 1, z: 32, r: 3 },
    { x: 62, z: 30, r: 3 },
  ];
  for (let z = 1; z < H - 1; z++) {
    for (let x = 1; x < W - 1; x++) {
      const shore = 46 + Math.floor(3 * Math.sin(z * 0.22));
      if (x >= shore) g.set(x, z, '~');
    }
  }
  g.carve([[32, 0], [32, 32], [1, 32]]);
  g.carve([[32, 30], [62, 30]]);
  g.carve([[54, 30], [54, 40]]);
  for (const n of npcs) g.reserve(n.x, n.z, 2);
  for (const s of signs) { g.reserve(s.x, s.z, 1); g.set(s.x, s.z, 'S'); }
  for (const h of hidden) g.reserve(h.x, h.z, 1);
  scatter(g, rnd, reserved, 'T', 0.09);
  scatter(g, rnd, reserved, '#', 0.03);
  grassPatches(g, rnd, reserved, 22);
  return {
    id: 'tidal',
    name: 'Tidal Shore',
    region: 'tidal',
    music: 'tidal',
    rows: g.toStrings(),
    warps,
    npcs,
    signs,
    encounters: [
      { species: 'coralisk', weight: 35, min: 8, max: 12 },
      { species: 'dewfin', weight: 25, min: 7, max: 10 },
      { species: 'tidepup', weight: 20, min: 7, max: 10 },
      { species: 'sparkit', weight: 10, min: 7, max: 10 },
      { species: 'wispurr', weight: 10, min: 6, max: 9 },
    ],
    hidden,
  };
}


export function generateFrostpeak(): MapDef {
  const g = new Grid('.');
  const rnd = rng(9090);
  const warps: WarpDef[] = [
    { x: 1, z: 32, to: 'tidal', toX: 61, toZ: 30, label: 'Tidal Shore' },
    { x: 34, z: 54, to: 'frosthollow', toX: 11, toZ: 18, label: 'Frost Hollow' },
  ];
  const npcs: NpcDef[] = [
    {
      id: 'warden_frost',
      name: 'Warden Bora',
      x: 44,
      z: 18,
      color: 0x4a9fd8,
      dialog: ['The peak only respects a warm heart in cold wind.', 'Show me your team can weather the frost!'],
      dialogAfter: ['The snows part for you, trainer.'],
      team: [
        { species: 'snowhare', level: 14 },
        { species: 'icibird', level: 15 },
        { species: 'glacierox', level: 16 },
      ],
      reward: { orb: 4, potion: 3, coins: 900 },
    },
    {
      id: 'explorer',
      name: 'Explorer Tala',
      x: 24,
      z: 34,
      color: 0x8f5bb8,
      dialog: ['Frostkit love to play near the frozen ponds.', 'Pinewisp hums when the snow is about to fall.'],
    },
  ];
  const signs: SignDef[] = [
    { x: 3, z: 31, text: 'FROSTPEAK — West: Tidal Shore. Cold winds ahead.' },
    { x: 33, z: 61, text: 'FROSTPEAK — Watch for icy rocks and deep snow.' },
    { x: 35, z: 54, text: 'FROST HOLLOW — Deep caves beneath Frostpeak. Watch your step.' },
  ];
  const hidden = [
    { x: 34, z: 30, item: 'orb' as const, amount: 2 },
    { x: 43, z: 15, item: 'coins' as const, amount: 250 },
    { x: 20, z: 40, item: 'potion' as const, amount: 2 },
  ];
  const reserved: Reserved[] = [
    ...npcs.map((n) => ({ x: n.x, z: n.z, r: 3 })),
    ...signs.map((s) => ({ x: s.x, z: s.z, r: 1 })),
    ...hidden.map((h) => ({ x: h.x, z: h.z, r: 1 })),
    { x: 1, z: 32, r: 3 },
    { x: 34, z: 54, r: 2 },
    { x: 35, z: 54, r: 1 },
  ];
  g.circle(14, 44, 4, '~');
  g.circle(48, 48, 3, '~');
  g.carve([[1, 32], [32, 32], [32, 20], [44, 20]]);
  g.carve([[32, 32], [44, 32], [44, 20]]);
  g.carve([[32, 32], [32, 52], [34, 52], [34, 54]]);
  for (const n of npcs) g.reserve(n.x, n.z, 2);
  for (const s of signs) { g.reserve(s.x, s.z, 1); g.set(s.x, s.z, 'S'); }
  for (const h of hidden) g.reserve(h.x, h.z, 1);
  scatter(g, rnd, reserved, 'T', 0.22);
  scatter(g, rnd, reserved, '#', 0.06);
  scatter(g, rnd, reserved, 'F', 0.015);
  grassPatches(g, rnd, reserved, 26);
  return {
    id: 'frostpeak',
    name: 'Frostpeak',
    region: 'frostpeak',
    music: 'frostpeak',
    rows: g.toStrings(),
    warps,
    npcs,
    signs,
    encounters: [
      { species: 'frostkit', weight: 30, min: 12, max: 16 },
      { species: 'snowhare', weight: 25, min: 11, max: 15 },
      { species: 'icibird', weight: 20, min: 12, max: 16 },
      { species: 'glacierox', weight: 15, min: 13, max: 17 },
      { species: 'pinewisp', weight: 10, min: 11, max: 15 },
    ],
    hidden,
  };
}
