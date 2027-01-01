export type PukiType = 'normal' | 'fire' | 'water' | 'grass' | 'electric' | 'rock';
export type StatusKind = 'burn' | 'poison' | 'para' | 'sleep';
export type StatKey = 'atk' | 'def' | 'spd';
export type AbilityId = 'blaze' | 'torrent' | 'overgrow' | 'static' | 'sturdy' | 'thickfat' | 'keeneye' | 'intimidate' | 'regenerator' | 'pickup' | 'swiftswim';

export interface MoveDef {
  id: string;
  name: string;
  type: PukiType;
  power: number;
  accuracy: number;
  pp: number;
  desc: string;
  priority?: number;
  target?: 'self' | 'foe';
  status?: StatusKind;
  statusChance?: number;
  statChanges?: Partial<Record<StatKey, number>>;
  multi?: [number, number];
  drain?: number;
  recoil?: number;
  highCrit?: boolean;
}

export interface SpeciesDef {
  id: string;
  name: string;
  type: PukiType;
  ability: AbilityId;
  base: { hp: number; atk: number; def: number; spd: number };
  catchRate: number;
  colors: { body: number; accent: number; belly: number };
  shape: 'quad' | 'biped' | 'blob';
  moves: string[];
  learnset?: { level: number; move: string }[];
  dex: string;
  evolvesTo?: string;
  evolveLevel?: number;
}

export const ABILITY_NAMES: Record<AbilityId, string> = {
  blaze: 'Blaze',
  torrent: 'Torrent',
  overgrow: 'Overgrow',
  static: 'Static',
  sturdy: 'Sturdy',
  thickfat: 'Thick Fat',
  keeneye: 'Keen Eye',
  intimidate: 'Intimidate',
  regenerator: 'Regenerator',
  pickup: 'Pickup',
  swiftswim: 'Swift Swim',
};

export const ABILITY_DESC: Record<AbilityId, string> = {
  blaze: 'Fire moves are 1.5x stronger when HP is below 1/3.',
  torrent: 'Water moves are 1.5x stronger when HP is below 1/3.',
  overgrow: 'Grass moves are 1.5x stronger when HP is below 1/3.',
  static: '30% chance to paralyze a foe on contact.',
  sturdy: 'Survives a lethal hit with 1 HP when at full HP.',
  thickfat: 'Takes 25% less damage from Fire and Rock moves.',
  keeneye: 'Never misses due to accuracy checks (+10% accuracy).',
  intimidate: 'Lowers the foe Attack by 1 stage when entering battle.',
  regenerator: 'Heals 25% HP when switching out.',
  pickup: 'Earns bonus coins after winning battles.',
  swiftswim: 'Doubles Speed during rain.',
};

export const STATUS_NAMES: Record<StatusKind, string> = {
  burn: 'BRN',
  poison: 'PSN',
  para: 'PAR',
  sleep: 'SLP',
};

export const TYPE_NAMES: Record<PukiType, string> = {
  normal: 'Normal',
  fire: 'Fire',
  water: 'Water',
  grass: 'Grass',
  electric: 'Spark',
  rock: 'Rock',
};

export const TYPE_COLORS: Record<PukiType, string> = {
  normal: '#b9b2a4',
  fire: '#ff7a45',
  water: '#4aa3ff',
  grass: '#5cc46a',
  electric: '#ffd23f',
  rock: '#b08968',
};

export const MOVES: Record<string, MoveDef> = {
  bump: { id: 'bump', name: 'Bump', type: 'normal', power: 40, accuracy: 100, pp: 35, desc: 'A plain body check.' },
  swipe: { id: 'swipe', name: 'Claw Swipe', type: 'normal', power: 48, accuracy: 100, pp: 30, desc: 'A quick scratch.' },
  cinder: { id: 'cinder', name: 'Cinder Pop', type: 'fire', power: 46, accuracy: 100, pp: 25, statusChance: 10, status: 'burn', desc: 'A small burst of flame. May burn.' },
  blazepounce: { id: 'blazepounce', name: 'Blaze Pounce', type: 'fire', power: 66, accuracy: 95, pp: 15, desc: 'A leaping fiery tackle.' },
  splashdash: { id: 'splashdash', name: 'Splash Dash', type: 'water', power: 46, accuracy: 100, pp: 25, desc: 'A charging splash of water.' },
  tidalcrash: { id: 'tidalcrash', name: 'Tidal Crash', type: 'water', power: 66, accuracy: 95, pp: 15, desc: 'A heavy crashing wave.' },
  vinelash: { id: 'vinelash', name: 'Vine Lash', type: 'grass', power: 46, accuracy: 100, pp: 25, desc: 'Whips with a sharp vine.' },
  bloom: { id: 'bloom', name: 'Bloom Burst', type: 'grass', power: 66, accuracy: 95, pp: 15, statusChance: 15, status: 'poison', desc: 'Bursts of biting pollen. May poison.' },
  sparknip: { id: 'sparknip', name: 'Spark Nip', type: 'electric', power: 46, accuracy: 100, pp: 25, statusChance: 15, status: 'para', desc: 'A static jolt. May paralyze.' },
  thunderroll: { id: 'thunderroll', name: 'Thunder Roll', type: 'electric', power: 66, accuracy: 95, pp: 15, statusChance: 20, status: 'para', desc: 'Rolls in a crackling ball. May paralyze.' },
  pebble: { id: 'pebble', name: 'Pebble Toss', type: 'rock', power: 46, accuracy: 100, pp: 25, desc: 'Hurls a small stone.' },
  boulder: { id: 'boulder', name: 'Boulder Drop', type: 'rock', power: 70, accuracy: 90, pp: 10, desc: 'Drops a heavy boulder.' },
  mosspulse: { id: 'mosspulse', name: 'Moss Pulse', type: 'grass', power: 68, accuracy: 95, pp: 15, statusChance: 10, status: 'poison', desc: 'A wave of clinging spores. May poison.' },
  flamehorn: { id: 'flamehorn', name: 'Flame Horn', type: 'fire', power: 74, accuracy: 92, pp: 10, statusChance: 15, status: 'burn', desc: 'A blazing horn charge. May burn.' },
  coralcannon: { id: 'coralcannon', name: 'Coral Cannon', type: 'water', power: 74, accuracy: 92, pp: 10, desc: 'Fires a pressurized jet of seawater.' },
  emberbite: { id: 'emberbite', name: 'Ember Bite', type: 'fire', power: 52, accuracy: 100, pp: 20, statusChance: 20, status: 'burn', desc: 'A warm nip that leaves a smoky sting. May burn.' },
  aquajet: { id: 'aquajet', name: 'Aqua Jet', type: 'water', power: 58, accuracy: 100, pp: 20, priority: 1, desc: 'A fast jet of pressurized water. Always goes first.' },
  thornwhip: { id: 'thornwhip', name: 'Thorn Whip', type: 'grass', power: 62, accuracy: 95, pp: 20, desc: 'A snapping thorned vine.' },
  zapzap: { id: 'zapzap', name: 'Zap Zap', type: 'electric', power: 58, accuracy: 100, pp: 20, statusChance: 10, status: 'para', desc: 'A quick double static shock. May paralyze.' },
  rockroll: { id: 'rockroll', name: 'Rock Roll', type: 'rock', power: 60, accuracy: 95, pp: 20, desc: 'Rolls a rough boulder into the foe.' },
  comettail: { id: 'comettail', name: 'Comet Tail', type: 'normal', power: 72, accuracy: 90, pp: 10, desc: 'A glowing tail slam from above.' },
  growl: { id: 'growl', name: 'Growl', type: 'normal', power: 0, accuracy: 100, pp: 20, target: 'foe', statChanges: { atk: -1 }, desc: 'A cute growl that lowers the foe Attack.' },
  harden: { id: 'harden', name: 'Harden', type: 'normal', power: 0, accuracy: 100, pp: 20, target: 'self', statChanges: { def: 1 }, desc: 'Tenses up to raise Defense.' },
  agility: { id: 'agility', name: 'Agility', type: 'normal', power: 0, accuracy: 100, pp: 15, target: 'self', statChanges: { spd: 2 }, desc: 'Relaxes the body to sharply raise Speed.' },
  willowisp: { id: 'willowisp', name: 'Willowisp', type: 'fire', power: 0, accuracy: 85, pp: 10, target: 'foe', status: 'burn', desc: 'Eerie flames that burn the foe.' },
  thunderwave: { id: 'thunderwave', name: 'Thunder Wave', type: 'electric', power: 0, accuracy: 90, pp: 15, target: 'foe', status: 'para', desc: 'A weak jolt that paralyzes the foe.' },
  toxicspores: { id: 'toxicspores', name: 'Toxic Spores', type: 'grass', power: 0, accuracy: 85, pp: 15, target: 'foe', status: 'poison', desc: 'Spores that badly poison the foe.' },
  quickpounce: { id: 'quickpounce', name: 'Quick Pounce', type: 'normal', power: 40, accuracy: 100, pp: 20, priority: 1, desc: 'A lightning-fast pounce that always goes first.' },
  doubletap: { id: 'doubletap', name: 'Double Tap', type: 'normal', power: 24, accuracy: 95, pp: 15, multi: [2, 3], desc: 'Taps the foe 2-3 times in a row.' },
  flarefang: { id: 'flarefang', name: 'Flare Fang', type: 'fire', power: 82, accuracy: 95, pp: 10, highCrit: true, statusChance: 20, status: 'burn', desc: 'A blazing bite with a high critical-hit chance. May burn.' },
  riptide: { id: 'riptide', name: 'Riptide', type: 'water', power: 82, accuracy: 95, pp: 10, highCrit: true, desc: 'A slicing current with a high critical-hit chance.' },
  drainbloom: { id: 'drainbloom', name: 'Drain Bloom', type: 'grass', power: 76, accuracy: 100, pp: 10, drain: 0.5, statusChance: 20, status: 'poison', desc: 'Drains HP from the foe. May poison.' },
  staticburst: { id: 'staticburst', name: 'Static Burst', type: 'electric', power: 76, accuracy: 100, pp: 10, statusChance: 30, status: 'para', desc: 'A crackling burst. Often paralyzes.' },
  ironhide: { id: 'ironhide', name: 'Iron Hide', type: 'rock', power: 0, accuracy: 100, pp: 10, target: 'self', statChanges: { def: 2 }, desc: 'Hardens the body sharply, raising Defense by 2.' },
  shadowpounce: { id: 'shadowpounce', name: 'Shadow Pounce', type: 'normal', power: 72, accuracy: 100, pp: 10, highCrit: true, desc: 'A sneaky pounce with a high critical-hit chance.' },
  bubbleburst: { id: 'bubbleburst', name: 'Bubble Burst', type: 'water', power: 74, accuracy: 100, pp: 10, statChanges: { spd: -1 }, desc: 'Bursting bubbles that lower the foe Speed.' },
  rootdrain: { id: 'rootdrain', name: 'Root Drain', type: 'grass', power: 72, accuracy: 100, pp: 10, drain: 0.5, desc: 'Roots siphon HP from the foe.' },
  magmacharge: { id: 'magmacharge', name: 'Magma Charge', type: 'fire', power: 84, accuracy: 95, pp: 10, recoil: 0.25, desc: 'A reckless molten tackle that hurts the user a little.' },
  tidalwave: { id: 'tidalwave', name: 'Tidal Wave', type: 'water', power: 84, accuracy: 95, pp: 10, desc: 'A towering wave crashes into the foe.' },
  voltcrash: { id: 'voltcrash', name: 'Volt Crash', type: 'electric', power: 85, accuracy: 90, pp: 10, recoil: 0.25, statusChance: 20, status: 'para', desc: 'A reckless electric crash. May paralyze and causes recoil.' },
  sandtomb: { id: 'sandtomb', name: 'Sand Tomb', type: 'rock', power: 78, accuracy: 90, pp: 10, statChanges: { spd: -1 }, desc: 'Traps the foe in sand, lowering its Speed.' },
  manecyclone: { id: 'manecyclone', name: 'Mane Cyclone', type: 'fire', power: 86, accuracy: 90, pp: 10, recoil: 0.25, desc: 'A spinning blaze of mane. Causes recoil.' },
  snowpuff: { id: 'snowpuff', name: 'Snow Puff', type: 'water', power: 46, accuracy: 100, pp: 25, desc: 'A fluffy burst of freezing snow.' },
  icicles: { id: 'icicles', name: 'Icicle Volley', type: 'rock', power: 52, accuracy: 95, pp: 20, desc: 'Sharp icicles rain down on the foe.' },
  frostfang: { id: 'frostfang', name: 'Frost Fang', type: 'water', power: 78, accuracy: 95, pp: 10, highCrit: true, desc: 'A chilling bite with a high critical-hit chance.' },
  aurorabeam: { id: 'aurorabeam', name: 'Aurora Beam', type: 'electric', power: 78, accuracy: 95, pp: 10, statusChance: 20, status: 'para', desc: 'A shimmering beam. May paralyze.' },
  pinecrush: { id: 'pinecrush', name: 'Pine Crush', type: 'grass', power: 80, accuracy: 95, pp: 10, drain: 0.25, desc: 'A heavy timber slam that restores some HP.' },
};

export const SPECIES: Record<string, SpeciesDef> = {
  emberkit: {
    id: 'emberkit',
    name: 'Emberkit',
    type: 'fire',
    ability: 'blaze',
    base: { hp: 45, atk: 54, def: 42, spd: 64 },
    catchRate: 45,
    colors: { body: 0xff7a3d, accent: 0xffd166, belly: 0xffe9c2 },
    shape: 'quad',
    moves: ['bump', 'swipe', 'cinder', 'blazepounce'],
    dex: 'A playful pup whose tail tip smoulders. Sneezes tiny sparks when excited.',
    evolvesTo: 'blazefang',
    evolveLevel: 7,
  },
  tidepup: {
    id: 'tidepup',
    name: 'Tidepup',
    type: 'water',
    ability: 'torrent',
    base: { hp: 52, atk: 48, def: 52, spd: 48 },
    catchRate: 45,
    colors: { body: 0x4aa3ff, accent: 0xbde8ff, belly: 0xe8f6ff },
    shape: 'quad',
    moves: ['bump', 'splashdash', 'tidalcrash', 'bubbleburst'],
    dex: 'Its floppy ears store water. It paddles through ponds without making a ripple.',
    evolvesTo: 'tidalon',
    evolveLevel: 7,
  },
  leafling: {
    id: 'leafling',
    name: 'Leafling',
    type: 'grass',
    ability: 'overgrow',
    base: { hp: 50, atk: 49, def: 54, spd: 44 },
    catchRate: 45,
    colors: { body: 0x5cc46a, accent: 0x2e8b4f, belly: 0xe4f7c9 },
    shape: 'biped',
    moves: ['bump', 'swipe', 'vinelash', 'bloom'],
    dex: 'The sprout on its head tells the weather. It naps in tall grass all afternoon.',
    evolvesTo: 'thornleaf',
    evolveLevel: 7,
  },
  sparkit: {
    id: 'sparkit',
    name: 'Sparkit',
    type: 'electric',
    ability: 'static',
    base: { hp: 40, atk: 55, def: 40, spd: 76 },
    catchRate: 90,
    colors: { body: 0xffd23f, accent: 0xfff3b0, belly: 0xfffbe6 },
    shape: 'blob',
    moves: ['bump', 'sparknip', 'thunderroll', 'staticburst'],
    dex: 'Static clings to its fluffy cheeks. It races along fence lines for fun.',
  },
  pebblo: {
    id: 'pebblo',
    name: 'Pebblo',
    type: 'rock',
    ability: 'sturdy',
    base: { hp: 62, atk: 56, def: 72, spd: 24 },
    catchRate: 100,
    colors: { body: 0xb08968, accent: 0x7f5d43, belly: 0xd9c2a8 },
    shape: 'blob',
    moves: ['bump', 'pebble', 'boulder', 'ironhide'],
    dex: 'Sleeps half-buried in paths. Its back is covered in smooth skipping stones.',
  },
  wispurr: {
    id: 'wispurr',
    name: 'Wispurr',
    type: 'normal',
    ability: 'keeneye',
    base: { hp: 54, atk: 50, def: 48, spd: 58 },
    catchRate: 110,
    colors: { body: 0xf1e9dc, accent: 0xd9a066, belly: 0xffffff },
    shape: 'quad',
    moves: ['bump', 'swipe', 'shadowpounce', 'comettail'],
    dex: 'A stray cloud-cat that follows travelers. Purrs like a tiny engine.',
  },
  dewfin: {
    id: 'dewfin',
    name: 'Dewfin',
    type: 'water',
    ability: 'swiftswim',
    base: { hp: 48, atk: 52, def: 44, spd: 66 },
    catchRate: 100,
    colors: { body: 0x5fd0d8, accent: 0x2f8fa8, belly: 0xe6fbff },
    shape: 'quad',
    moves: ['bump', 'splashdash', 'tidalcrash', 'bubbleburst'],
    dex: 'A sleek pond dweller. It leaps out of the water to play in morning mist.',
  },
  blazefang: {
    id: 'blazefang',
    name: 'Blazefang',
    type: 'fire',
    ability: 'intimidate',
    base: { hp: 58, atk: 72, def: 55, spd: 82 },
    catchRate: 45,
    colors: { body: 0xd94f1e, accent: 0xffc23f, belly: 0xffe0a8 },
    shape: 'biped',
    moves: ['swipe', 'cinder', 'blazepounce', 'flarefang'],
    dex: "Emberkit's evolved form. Its mane burns brighter when it protects its trainer.",
  },
  tidalon: {
    id: 'tidalon',
    name: 'Tidalon',
    type: 'water',
    ability: 'thickfat',
    base: { hp: 68, atk: 64, def: 68, spd: 60 },
    catchRate: 45,
    colors: { body: 0x2f7fe0, accent: 0x9fe0ff, belly: 0xdff4ff },
    shape: 'biped',
    moves: ['swipe', 'splashdash', 'tidalcrash', 'riptide'],
    dex: "Tidepup's evolved form. It stores a whole pond in its fluffy collar.",
  },
  thornleaf: {
    id: 'thornleaf',
    name: 'Thornleaf',
    type: 'grass',
    ability: 'regenerator',
    base: { hp: 64, atk: 64, def: 70, spd: 56 },
    catchRate: 45,
    colors: { body: 0x3fa858, accent: 0x1f7a3f, belly: 0xd9f2b8 },
    shape: 'biped',
    moves: ['swipe', 'vinelash', 'thornwhip', 'drainbloom'],
    dex: "Leafling's evolved form. Vines trail behind it like a living cloak.",
  },
  mossling: {
    id: 'mossling',
    name: 'Mossling',
    type: 'grass',
    ability: 'regenerator',
    base: { hp: 56, atk: 56, def: 60, spd: 40 },
    catchRate: 90,
    colors: { body: 0x6fae4f, accent: 0x3f7a3a, belly: 0xd7e8b0 },
    shape: 'blob',
    moves: ['bump', 'vinelash', 'mosspulse', 'rootdrain'],
    dex: 'A round moss creature that naps in damp hollows. Its back sprouts tiny ferns.',
  },
  emberhorn: {
    id: 'emberhorn',
    name: 'Emberhorn',
    type: 'fire',
    ability: 'thickfat',
    base: { hp: 60, atk: 66, def: 52, spd: 58 },
    catchRate: 80,
    colors: { body: 0xc75a2a, accent: 0xffb347, belly: 0xffd9a0 },
    shape: 'quad',
    moves: ['swipe', 'cinder', 'flamehorn', 'magmacharge'],
    dex: 'It headbutts warm boulders to sharpen its glowing horn. Sparks trail its hooves.',
  },
  coralisk: {
    id: 'coralisk',
    name: 'Coralisk',
    type: 'water',
    ability: 'thickfat',
    base: { hp: 58, atk: 62, def: 56, spd: 62 },
    catchRate: 80,
    colors: { body: 0x3fa8c8, accent: 0xff8fa8, belly: 0xd9f6ff },
    shape: 'quad',
    moves: ['swipe', 'splashdash', 'coralcannon', 'tidalwave'],
    dex: 'Coral growths crown its head. It skims tide pools searching for bright shells.',
  },
  cindercub: {
    id: 'cindercub',
    name: 'Cindercub',
    type: 'fire',
    ability: 'blaze',
    base: { hp: 46, atk: 56, def: 44, spd: 60 },
    catchRate: 85,
    colors: { body: 0xff9a4d, accent: 0xffd166, belly: 0xffe9c2 },
    shape: 'quad',
    moves: ['bump', 'emberbite', 'cinder', 'swipe'],
    dex: 'A soot-pawed cub that sneezes embers when nervous. It loves warm cave stones.',
    evolvesTo: 'flamemane',
    evolveLevel: 7,
  },
  flamemane: {
    id: 'flamemane',
    name: 'Flamemane',
    type: 'fire',
    ability: 'intimidate',
    base: { hp: 66, atk: 76, def: 58, spd: 74 },
    catchRate: 45,
    colors: { body: 0xe05a2a, accent: 0xffc23f, belly: 0xffd9a0 },
    shape: 'biped',
    moves: ['emberbite', 'blazepounce', 'flamehorn', 'manecyclone'],
    dex: 'Its blazing mane never stops crackling. It guards cave mouths from cold winds.',
  },
  zapbun: {
    id: 'zapbun',
    name: 'Zapbun',
    type: 'electric',
    ability: 'swiftswim',
    base: { hp: 46, atk: 52, def: 44, spd: 78 },
    catchRate: 100,
    colors: { body: 0xffe066, accent: 0xfff3b0, belly: 0xfffbe6 },
    shape: 'blob',
    moves: ['sparknip', 'zapzap', 'voltcrash', 'quickpounce'],
    dex: 'A round static bunny. Its ears pop with tiny sparks whenever it hops.',
  },
  duneworm: {
    id: 'duneworm',
    name: 'Duneworm',
    type: 'rock',
    ability: 'sturdy',
    base: { hp: 58, atk: 58, def: 66, spd: 34 },
    catchRate: 95,
    colors: { body: 0xd9b382, accent: 0xa67c52, belly: 0xf2e0c2 },
    shape: 'quad',
    moves: ['pebble', 'rockroll', 'sandtomb', 'harden'],
    dex: 'It tunnels under warm sand and leaves little rock piles as trail markers.',
  },
  tidebub: {
    id: 'tidebub',
    name: 'Tidebub',
    type: 'water',
    ability: 'pickup',
    base: { hp: 54, atk: 46, def: 56, spd: 42 },
    catchRate: 100,
    colors: { body: 0x5fc8e8, accent: 0xbde8ff, belly: 0xe8f6ff },
    shape: 'blob',
    moves: ['splashdash', 'aquajet', 'bubbleburst', 'harden'],
    dex: 'A bubbly tide pool dweller. It blows rings of foam to greet passing trainers.',
  },
  frostkit: {
    id: 'frostkit',
    name: 'Frostkit',
    type: 'water',
    ability: 'swiftswim',
    base: { hp: 52, atk: 58, def: 50, spd: 68 },
    catchRate: 110,
    colors: { body: 0x8fd8f0, accent: 0xd8f4ff, belly: 0xf2fbff },
    shape: 'quad',
    moves: ['bump', 'snowpuff', 'aquajet', 'frostfang'],
    dex: 'A playful snow fox kit. It pounces on snowdrifts and shakes frost from its tail.',
  },
  snowhare: {
    id: 'snowhare',
    name: 'Snowhare',
    type: 'normal',
    ability: 'pickup',
    base: { hp: 50, atk: 52, def: 46, spd: 74 },
    catchRate: 120,
    colors: { body: 0xf4f7fb, accent: 0xcfe4f5, belly: 0xffffff },
    shape: 'blob',
    moves: ['bump', 'swipe', 'quickpounce', 'doubletap'],
    dex: 'It bounds across frost fields leaving tiny snowballs behind. Curious and quick.',
  },
  icibird: {
    id: 'icibird',
    name: 'Icibird',
    type: 'electric',
    ability: 'static',
    base: { hp: 44, atk: 54, def: 42, spd: 82 },
    catchRate: 105,
    colors: { body: 0x9fe6ff, accent: 0xffe36a, belly: 0xf4fdff },
    shape: 'blob',
    moves: ['sparknip', 'snowpuff', 'aurorabeam', 'agility'],
    dex: 'Its feathers crackle with static from dry winter air. It glides on shimmering currents.',
  },
  glacierox: {
    id: 'glacierox',
    name: 'Glacierox',
    type: 'rock',
    ability: 'sturdy',
    base: { hp: 68, atk: 70, def: 78, spd: 34 },
    catchRate: 90,
    colors: { body: 0xa9c8dd, accent: 0x7ea6c4, belly: 0xe2f2ff },
    shape: 'quad',
    moves: ['pebble', 'boulder', 'icicles', 'ironhide'],
    dex: 'A slow, icy boulder beast. Its frozen horns never melt, even in summer.',
  },
  pinewisp: {
    id: 'pinewisp',
    name: 'Pinewisp',
    type: 'grass',
    ability: 'regenerator',
    base: { hp: 58, atk: 52, def: 62, spd: 48 },
    catchRate: 105,
    colors: { body: 0x3f8f6a, accent: 0xbfe8d2, belly: 0xe8fff2 },
    shape: 'blob',
    moves: ['vinelash', 'bloom', 'pinecrush', 'drainbloom'],
    dex: 'A snow-dusted forest spirit. It hums softly while tending frost-covered pines.',
  },
  cindrake: {
    id: 'cindrake',
    name: 'Cindrake',
    type: 'fire',
    ability: 'blaze',
    base: { hp: 82, atk: 96, def: 70, spd: 88 },
    catchRate: 18,
    colors: { body: 0xd94f2a, accent: 0xffcf4a, belly: 0xffe9b8 },
    shape: 'biped',
    moves: ['flarefang', 'manecyclone', 'willowisp', 'agility'],
    dex: 'Guardian of Ember Ridge. Ancient embers drift from its horns like falling stars.',
  },
  verdantle: {
    id: 'verdantle',
    name: 'Verdantle',
    type: 'grass',
    ability: 'overgrow',
    base: { hp: 92, atk: 82, def: 88, spd: 64 },
    catchRate: 18,
    colors: { body: 0x2f8f5a, accent: 0x9fe07a, belly: 0xdfffe8 },
    shape: 'quad',
    moves: ['drainbloom', 'rootdrain', 'pinecrush', 'toxicspores'],
    dex: 'Guardian of Mosswood. Mossy antlers bloom with tiny flowers where it walks.',
  },
  abyssaur: {
    id: 'abyssaur',
    name: 'Abyssaur',
    type: 'water',
    ability: 'torrent',
    base: { hp: 88, atk: 86, def: 82, spd: 74 },
    catchRate: 18,
    colors: { body: 0x2f6fd0, accent: 0x7fe0ff, belly: 0xd8f4ff },
    shape: 'biped',
    moves: ['riptide', 'tidalwave', 'bubbleburst', 'frostfang'],
    dex: 'Guardian of Tidal Shore. It surfaces only when the tide and the trainer are both ready.',
  },
};

export const STARTERS = ['emberkit', 'tidepup', 'leafling'];

const LEARNSETS: Record<string, { level: number; move: string }[]> = {
  emberkit: [{ level: 8, move: 'quickpounce' }, { level: 10, move: 'willowisp' }, { level: 13, move: 'emberbite' }, { level: 16, move: 'flarefang' }],
  tidepup: [{ level: 8, move: 'aquajet' }, { level: 10, move: 'harden' }, { level: 13, move: 'bubbleburst' }, { level: 16, move: 'riptide' }],
  leafling: [{ level: 8, move: 'quickpounce' }, { level: 10, move: 'toxicspores' }, { level: 13, move: 'thornwhip' }, { level: 16, move: 'drainbloom' }],
  sparkit: [{ level: 9, move: 'thunderwave' }, { level: 12, move: 'agility' }, { level: 15, move: 'doubletap' }, { level: 18, move: 'voltcrash' }],
  pebblo: [{ level: 9, move: 'harden' }, { level: 12, move: 'growl' }, { level: 15, move: 'rockroll' }, { level: 18, move: 'sandtomb' }],
  wispurr: [{ level: 9, move: 'growl' }, { level: 12, move: 'quickpounce' }, { level: 15, move: 'doubletap' }, { level: 18, move: 'agility' }],
  dewfin: [{ level: 9, move: 'aquajet' }, { level: 12, move: 'harden' }, { level: 15, move: 'agility' }, { level: 18, move: 'tidalwave' }],
  blazefang: [{ level: 10, move: 'willowisp' }, { level: 13, move: 'flarefang' }, { level: 16, move: 'growl' }, { level: 18, move: 'doubletap' }],
  tidalon: [{ level: 10, move: 'harden' }, { level: 13, move: 'riptide' }, { level: 16, move: 'agility' }, { level: 18, move: 'aquajet' }],
  thornleaf: [{ level: 10, move: 'toxicspores' }, { level: 13, move: 'drainbloom' }, { level: 16, move: 'growl' }, { level: 18, move: 'agility' }],
  mossling: [{ level: 9, move: 'toxicspores' }, { level: 12, move: 'harden' }, { level: 15, move: 'rootdrain' }, { level: 18, move: 'growl' }],
  emberhorn: [{ level: 9, move: 'willowisp' }, { level: 12, move: 'growl' }, { level: 15, move: 'magmacharge' }, { level: 18, move: 'doubletap' }],
  coralisk: [{ level: 9, move: 'harden' }, { level: 12, move: 'aquajet' }, { level: 15, move: 'tidalwave' }, { level: 18, move: 'growl' }],
  cindercub: [{ level: 9, move: 'willowisp' }, { level: 12, move: 'growl' }, { level: 15, move: 'doubletap' }, { level: 18, move: 'magmacharge' }],
  flamemane: [{ level: 10, move: 'growl' }, { level: 14, move: 'doubletap' }, { level: 18, move: 'manecyclone' }, { level: 20, move: 'willowisp' }],
  zapbun: [{ level: 9, move: 'thunderwave' }, { level: 12, move: 'agility' }, { level: 15, move: 'voltcrash' }, { level: 18, move: 'quickpounce' }],
  duneworm: [{ level: 9, move: 'harden' }, { level: 12, move: 'growl' }, { level: 15, move: 'sandtomb' }, { level: 18, move: 'rockroll' }],
  tidebub: [{ level: 9, move: 'aquajet' }, { level: 12, move: 'harden' }, { level: 15, move: 'bubbleburst' }, { level: 18, move: 'agility' }],
  frostkit: [{ level: 8, move: 'quickpounce' }, { level: 11, move: 'harden' }, { level: 14, move: 'frostfang' }, { level: 18, move: 'riptide' }],
  snowhare: [{ level: 8, move: 'growl' }, { level: 11, move: 'agility' }, { level: 14, move: 'comettail' }, { level: 18, move: 'doubletap' }],
  icibird: [{ level: 9, move: 'thunderwave' }, { level: 12, move: 'quickpounce' }, { level: 15, move: 'aurorabeam' }, { level: 18, move: 'zapzap' }],
  glacierox: [{ level: 9, move: 'harden' }, { level: 12, move: 'rockroll' }, { level: 15, move: 'icicles' }, { level: 18, move: 'sandtomb' }],
  pinewisp: [{ level: 9, move: 'toxicspores' }, { level: 12, move: 'rootdrain' }, { level: 15, move: 'pinecrush' }, { level: 18, move: 'growl' }],
  cindrake: [{ level: 10, move: 'growl' }, { level: 14, move: 'doubletap' }, { level: 18, move: 'manecyclone' }, { level: 22, move: 'flarefang' }],
  verdantle: [{ level: 10, move: 'harden' }, { level: 14, move: 'growl' }, { level: 18, move: 'pinecrush' }, { level: 22, move: 'drainbloom' }],
  abyssaur: [{ level: 10, move: 'harden' }, { level: 14, move: 'agility' }, { level: 18, move: 'frostfang' }, { level: 22, move: 'tidalwave' }],
};
for (const [id, ls] of Object.entries(LEARNSETS)) {
  if (SPECIES[id]) SPECIES[id].learnset = ls;
}

export function movesAtLevel(speciesId: string, level: number): string[] {
  return (SPECIES[speciesId]?.learnset ?? []).filter((e) => e.level === level).map((e) => e.move).filter((m) => !!MOVES[m]);
}

export function maxPp(moveId: string): number {
  return MOVES[moveId]?.pp ?? 15;
}


const CHART: Partial<Record<PukiType, Partial<Record<PukiType, number>>>> = {
  fire: { grass: 2, water: 0.5, rock: 0.5, fire: 0.5 },
  water: { fire: 2, rock: 2, grass: 0.5, water: 0.5 },
  grass: { water: 2, rock: 2, fire: 0.5, grass: 0.5 },
  electric: { water: 2, grass: 0.5, electric: 0.5 },
  rock: { fire: 2, rock: 0.5, water: 0.5, grass: 0.5 },
  normal: { rock: 0.5 },
};

export function effectiveness(moveType: PukiType, defType: PukiType): number {
  return CHART[moveType]?.[defType] ?? 1;
}
