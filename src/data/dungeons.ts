import type { MapDef } from './maps';

export function generateMossyCave(): MapDef {
  return {
    id: 'mossycave',
    name: 'Mossy Cave',
    region: 'mosswood',
    music: 'mosswood',
    cave: true,
    rows: [
      '########################',
      '#......................#',
      '#..,,..,.....,,....,,..#',
      '#..,,..,.....,,....,,..#',
      '#....##..........##....#',
      '#....##..........##....#',
      '#..........=====.......#',
      '#..........==..=.......#',
      '#...###....=...=.###...#',
      '#...###....=...=.###...#',
      '#..........=...=.......#',
      '#..,,.======.,,=====,..#',
      '#..,,.=..,,..,,....=,..#',
      '#.....=............=...#',
      '#.....=.##.....##..=...#',
      '#.....=.##.....##..=...#',
      '#.....======...=====...#',
      '#..........=...=.....D.#',
      '#..............=.......#',
      '###########D############',
    ],
    warps: [
      { x: 11, z: 19, to: 'mosswood', toX: 37, toZ: 42, label: 'Mosswood' },
      { x: 21, z: 17, to: 'mossycave_b2', toX: 11, toZ: 18, label: 'Mossy Cave — Lower Floor' },
    ],
    npcs: [
      {
        id: 'cavekeeper_moss',
        name: 'Cave Keeper Burl',
        x: 19,
        z: 5,
        color: 0x4f9f5a,
        dialog: ['This cave hums with moss and moisture.', 'Cindercub nap near the warm stones. Show me your team!'],
        dialogAfter: ['The cave lights dim in respect.'],
        team: [
          { species: 'mossling', level: 12 },
          { species: 'cindercub', level: 13 },
          { species: 'thornleaf', level: 14 },
        ],
        reward: { orb: 4, potion: 2, coins: 600 },
      },
      {
        id: 'cave_scout',
        name: 'Scout Nela',
        x: 4,
        z: 17,
        color: 0x8f5bb8,
        dialog: ['Mossy Cave connects back to Mosswood at the south door.', 'Zapbun love the damp grass patches in here.', 'The glowing east door leads down to the lower floor.'],
      },
    ],
    signs: [{ x: 12, z: 1, text: 'MOSSY CAVE — A cool hollow beneath Mosswood.' }],
    encounters: [
      { species: 'mossling', weight: 30, min: 9, max: 12 },
      { species: 'dewfin', weight: 20, min: 9, max: 12 },
      { species: 'tidebub', weight: 20, min: 8, max: 11 },
      { species: 'zapbun', weight: 20, min: 8, max: 11 },
      { species: 'cindercub', weight: 10, min: 9, max: 12 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'band', amount: 1 },
      { x: 20, z: 17, item: 'evostone', amount: 1 },
      { x: 12, z: 3, item: 'orb', amount: 2 },
    ],
  };
}

export function generateEmberMine(): MapDef {
  return {
    id: 'embermine',
    name: 'Ember Mine',
    region: 'ember',
    music: 'ember',
    cave: true,
    rows: [
      '########################',
      '#......................#',
      '#..,,..............,,..#',
      '#..,,...LLL...LL...,,..#',
      '#....##.LLL...LL.##....#',
      '#....##..........##....#',
      '#..........=====.......#',
      '#..........=...=.......#',
      '#...##.....=...=.##....#',
      '#...##.....=...=.##....#',
      '#..........=...=.......#',
      '#..LLL..,,.=.,,=...LL..#',
      '#..LLL..,,.=.,,=...LL..#',
      '#.....======...=====L..#',
      '#.....=..##...##...=...#',
      '#.....=..##LL.##...=...#',
      '#.....======..,=====...#',
      '#..........=...=.....D.#',
      '#..............=.......#',
      '###########D############',
    ],
    warps: [
      { x: 11, z: 19, to: 'ember', toX: 25, toZ: 24, label: 'Ember Ridge' },
      { x: 21, z: 17, to: 'embermine_b2', toX: 11, toZ: 18, label: 'Ember Mine — Lower Floor' },
    ],
    npcs: [
      {
        id: 'cavekeeper_ember',
        name: 'Mine Boss Druk',
        x: 19,
        z: 5,
        color: 0xd94f1e,
        dialog: ['Mind the lava pools, rookie.', 'Only the toughest team leaves this mine with a win!'],
        dialogAfter: ['The mine echoes your victory.'],
        team: [
          { species: 'duneworm', level: 13 },
          { species: 'cindercub', level: 14 },
          { species: 'emberhorn', level: 15 },
        ],
        reward: { orb: 5, potion: 3, coins: 750 },
      },
      {
        id: 'mine_guide',
        name: 'Guide Toma',
        x: 4,
        z: 17,
        color: 0x7a6a5a,
        dialog: ['Duneworm tunnel through the warm rock here.', 'Watch the lava — it is not water!', 'The glowing east door leads down to the lower floor.'],
      },
    ],
    signs: [{ x: 12, z: 1, text: 'EMBER MINE — Hot air, hotter Pukimon.' }],
    encounters: [
      { species: 'cindercub', weight: 25, min: 10, max: 13 },
      { species: 'duneworm', weight: 25, min: 10, max: 13 },
      { species: 'emberhorn', weight: 20, min: 11, max: 14 },
      { species: 'pebblo', weight: 15, min: 10, max: 13 },
      { species: 'sparkit', weight: 15, min: 9, max: 12 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'shell', amount: 1 },
      { x: 20, z: 17, item: 'evostone', amount: 1 },
      { x: 12, z: 2, item: 'greatorb', amount: 1 },
    ],
  };
}

const DEEP_ROWS = [
  '########################',
  '#......................#',
  '#..,,..............,,..#',
  '#..,,..............,,..#',
  '#....##..........##....#',
  '#....##..........##....#',
  '#..........=====.......#',
  '#..........==..=.......#',
  '#...##.....=...=.##....#',
  '#...##.....=...=.##....#',
  '#..........=...=.......#',
  '#..,,.======.,,=====,..#',
  '#..,,.=..,,..,,....=,..#',
  '#.....=............=...#',
  '#.....=.##.....##..=...#',
  '#.....=.##.....##..=...#',
  '#.....======...=====...#',
  '#..........=...=.....D.#',
  '#..............=.......#',
  '###########D############',
];

const LOWER_ROWS = DEEP_ROWS.map((r, z) => (z === 17 ? r.slice(0, 21) + '.' + r.slice(22) : r));

export function generateMossyCaveB2(): MapDef {
  return {
    id: 'mossycave_b2',
    name: 'Mossy Cave — Lower Floor',
    region: 'mosswood',
    music: 'mosswood',
    cave: true,
    rows: LOWER_ROWS,
    warps: [
      { x: 11, z: 19, to: 'mossycave', toX: 21, toZ: 18, label: 'Mossy Cave' },
    ],
    npcs: [
      {
        id: 'warden_deep_moss',
        name: 'Deep Warden Mire',
        x: 19,
        z: 5,
        color: 0x4f9f5a,
        dialog: ['Only the deepest roots remember the old pact.', 'Defeat me and the hollow will acknowledge you.'],
        dialogAfter: ['The roots fall silent. The hollow is yours.'],
        team: [
          { species: 'mossling', level: 15 },
          { species: 'thornleaf', level: 16 },
          { species: 'pinewisp', level: 17 },
        ],
        reward: { orb: 5, potion: 3, coins: 900 },
      },
      {
        id: 'deep_scout_moss',
        name: 'Scout Fen',
        x: 4,
        z: 17,
        color: 0x8f5bb8,
        dialog: ['The south door leads back up to the main cave.', 'Deep Warden Mire waits by the old roots.'],
      },
    ],
    signs: [{ x: 12, z: 1, text: 'MOSSY CAVE B2 — Deep roots, deeper shadows.' }],
    encounters: [
      { species: 'mossling', weight: 25, min: 13, max: 16 },
      { species: 'dewfin', weight: 20, min: 13, max: 15 },
      { species: 'thornleaf', weight: 20, min: 14, max: 16 },
      { species: 'zapbun', weight: 15, min: 12, max: 15 },
      { species: 'cindercub', weight: 10, min: 13, max: 15 },
      { species: 'pinewisp', weight: 10, min: 13, max: 16 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'band', amount: 1 },
      { x: 20, z: 17, item: 'evostone', amount: 1 },
      { x: 12, z: 3, item: 'coins', amount: 250 },
    ],
  };
}

export function generateEmberMineB2(): MapDef {
  return {
    id: 'embermine_b2',
    name: 'Ember Mine — Lower Floor',
    region: 'ember',
    music: 'ember',
    cave: true,
    rows: LOWER_ROWS,
    warps: [
      { x: 11, z: 19, to: 'embermine', toX: 21, toZ: 18, label: 'Ember Mine' },
    ],
    npcs: [
      {
        id: 'warden_deep_ember',
        name: 'Deep Warden Cinder',
        x: 19,
        z: 5,
        color: 0xd94f1e,
        dialog: ['Heat rises, but the real fire sleeps down here.', 'Show me a team that can take the pressure!'],
        dialogAfter: ['The deep forge cools in your honor.'],
        team: [
          { species: 'cindercub', level: 17 },
          { species: 'emberhorn', level: 18 },
          { species: 'flamemane', level: 19 },
        ],
        reward: { orb: 5, potion: 3, coins: 1100 },
      },
      {
        id: 'deep_miner_ember',
        name: 'Miner Grit',
        x: 4,
        z: 17,
        color: 0x7a6a5a,
        dialog: ['Careful — the lower shafts get hotter than the surface.', 'Deep Warden Cinder guards the last tunnel.'],
      },
    ],
    signs: [{ x: 12, z: 1, text: 'EMBER MINE B2 — The heat only grows stronger.' }],
    encounters: [
      { species: 'cindercub', weight: 20, min: 15, max: 17 },
      { species: 'duneworm', weight: 20, min: 15, max: 17 },
      { species: 'emberhorn', weight: 20, min: 16, max: 18 },
      { species: 'pebblo', weight: 15, min: 14, max: 17 },
      { species: 'sparkit', weight: 10, min: 14, max: 17 },
      { species: 'flamemane', weight: 15, min: 16, max: 18 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'shell', amount: 1 },
      { x: 20, z: 17, item: 'evostone', amount: 1 },
      { x: 12, z: 3, item: 'greatorb', amount: 1 },
    ],
  };
}

export function generateFrostHollow(): MapDef {
  return {
    id: 'frosthollow',
    name: 'Frost Hollow',
    region: 'frostpeak',
    music: 'frostpeak',
    cave: true,
    rows: DEEP_ROWS,
    warps: [
      { x: 11, z: 19, to: 'frostpeak', toX: 34, toZ: 53, label: 'Frostpeak' },
      { x: 21, z: 17, to: 'frosthollow_b2', toX: 11, toZ: 18, label: 'Frost Hollow — Lower Floor' },
    ],
    npcs: [
      {
        id: 'hollow_guard',
        name: 'Hollow Guard Soren',
        x: 19,
        z: 5,
        color: 0x4a9fd8,
        dialog: ['The hollow does not welcome tourists.', 'Prove your team is ready for the deep frost!'],
        dialogAfter: ['The cold respects you now.'],
        team: [
          { species: 'snowhare', level: 15 },
          { species: 'icibird', level: 16 },
        ],
        reward: { orb: 3, potion: 2, coins: 450 },
      },
      {
        id: 'hollow_scout',
        name: 'Scout Eira',
        x: 4,
        z: 17,
        color: 0x8f5bb8,
        dialog: ['Frost Hollow burrows deep beneath Frostpeak.', 'The glowing east door leads down to the lower floor.'],
      },
    ],
    signs: [{ x: 12, z: 1, text: 'FROST HOLLOW — A frozen cave beneath Frostpeak.' }],
    encounters: [
      { species: 'frostkit', weight: 25, min: 13, max: 16 },
      { species: 'snowhare', weight: 20, min: 13, max: 16 },
      { species: 'icibird', weight: 20, min: 14, max: 17 },
      { species: 'pinewisp', weight: 15, min: 13, max: 16 },
      { species: 'glacierox', weight: 10, min: 15, max: 17 },
      { species: 'tidebub', weight: 10, min: 13, max: 16 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'potion', amount: 2 },
      { x: 20, z: 17, item: 'greatorb', amount: 1 },
      { x: 12, z: 3, item: 'coins', amount: 300 },
    ],
  };
}

export function generateFrostHollowB2(): MapDef {
  return {
    id: 'frosthollow_b2',
    name: 'Frost Hollow — Lower Floor',
    region: 'frostpeak',
    music: 'frostpeak',
    cave: true,
    rows: LOWER_ROWS,
    warps: [
      { x: 11, z: 19, to: 'frosthollow', toX: 21, toZ: 18, label: 'Frost Hollow' },
    ],
    npcs: [
      {
        id: 'warden_deep_frost',
        name: 'Deep Warden Rime',
        x: 19,
        z: 5,
        color: 0x4a9fd8,
        dialog: ['No trainer has walked out of the deepest frost unchanged.', 'Show me the fire that survives the cold!'],
        dialogAfter: ['The ice sings your name across the hollow.'],
        team: [
          { species: 'frostkit', level: 19 },
          { species: 'icibird', level: 20 },
          { species: 'glacierox', level: 21 },
        ],
        reward: { orb: 6, potion: 4, coins: 1300 },
      },
    ],
    signs: [{ x: 12, z: 1, text: 'FROST HOLLOW B2 — The heart of the winter cave.' }],
    encounters: [
      { species: 'frostkit', weight: 20, min: 17, max: 19 },
      { species: 'snowhare', weight: 15, min: 16, max: 19 },
      { species: 'icibird', weight: 20, min: 17, max: 20 },
      { species: 'glacierox', weight: 20, min: 18, max: 20 },
      { species: 'pinewisp', weight: 15, min: 16, max: 19 },
      { species: 'dewfin', weight: 10, min: 16, max: 19 },
    ],
    hidden: [
      { x: 3, z: 1, item: 'evostone', amount: 1 },
      { x: 20, z: 17, item: 'shell', amount: 1 },
      { x: 12, z: 3, item: 'coins', amount: 400 },
    ],
  };
}
