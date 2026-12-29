export type PukiType = 'normal' | 'fire' | 'water' | 'grass' | 'electric' | 'rock';

export interface MoveDef {
  id: string;
  name: string;
  type: PukiType;
  power: number;
  accuracy: number;
  desc: string;
}

export interface SpeciesDef {
  id: string;
  name: string;
  type: PukiType;
  base: { hp: number; atk: number; def: number; spd: number };
  catchRate: number;
  colors: { body: number; accent: number; belly: number };
  shape: 'quad' | 'biped' | 'blob';
  moves: string[];
  dex: string;
  evolvesTo?: string;
  evolveLevel?: number;
}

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
  bump: { id: 'bump', name: 'Bump', type: 'normal', power: 40, accuracy: 100, desc: 'A plain body check.' },
  swipe: { id: 'swipe', name: 'Claw Swipe', type: 'normal', power: 48, accuracy: 100, desc: 'A quick scratch.' },
  cinder: { id: 'cinder', name: 'Cinder Pop', type: 'fire', power: 46, accuracy: 100, desc: 'A small burst of flame.' },
  blazepounce: { id: 'blazepounce', name: 'Blaze Pounce', type: 'fire', power: 66, accuracy: 95, desc: 'A leaping fiery tackle.' },
  splashdash: { id: 'splashdash', name: 'Splash Dash', type: 'water', power: 46, accuracy: 100, desc: 'A charging splash of water.' },
  tidalcrash: { id: 'tidalcrash', name: 'Tidal Crash', type: 'water', power: 66, accuracy: 95, desc: 'A heavy crashing wave.' },
  vinelash: { id: 'vinelash', name: 'Vine Lash', type: 'grass', power: 46, accuracy: 100, desc: 'Whips with a sharp vine.' },
  bloom: { id: 'bloom', name: 'Bloom Burst', type: 'grass', power: 66, accuracy: 95, desc: 'Bursts of biting pollen.' },
  sparknip: { id: 'sparknip', name: 'Spark Nip', type: 'electric', power: 46, accuracy: 100, desc: 'A static jolt.' },
  thunderroll: { id: 'thunderroll', name: 'Thunder Roll', type: 'electric', power: 66, accuracy: 95, desc: 'Rolls in a crackling ball.' },
  pebble: { id: 'pebble', name: 'Pebble Toss', type: 'rock', power: 46, accuracy: 100, desc: 'Hurls a small stone.' },
  boulder: { id: 'boulder', name: 'Boulder Drop', type: 'rock', power: 70, accuracy: 90, desc: 'Drops a heavy boulder.' },
  mosspulse: { id: 'mosspulse', name: 'Moss Pulse', type: 'grass', power: 68, accuracy: 95, desc: 'A wave of clinging spores.' },
  flamehorn: { id: 'flamehorn', name: 'Flame Horn', type: 'fire', power: 74, accuracy: 92, desc: 'A blazing horn charge.' },
  coralcannon: { id: 'coralcannon', name: 'Coral Cannon', type: 'water', power: 74, accuracy: 92, desc: 'Fires a pressurized jet of seawater.' },
  emberbite: { id: 'emberbite', name: 'Ember Bite', type: 'fire', power: 52, accuracy: 100, desc: 'A warm nip that leaves a smoky sting.' },
  aquajet: { id: 'aquajet', name: 'Aqua Jet', type: 'water', power: 58, accuracy: 100, desc: 'A fast jet of pressurized water.' },
  thornwhip: { id: 'thornwhip', name: 'Thorn Whip', type: 'grass', power: 62, accuracy: 95, desc: 'A snapping thorned vine.' },
  zapzap: { id: 'zapzap', name: 'Zap Zap', type: 'electric', power: 58, accuracy: 100, desc: 'A quick double static shock.' },
  rockroll: { id: 'rockroll', name: 'Rock Roll', type: 'rock', power: 60, accuracy: 95, desc: 'Rolls a rough boulder into the foe.' },
  comettail: { id: 'comettail', name: 'Comet Tail', type: 'normal', power: 72, accuracy: 90, desc: 'A glowing tail slam from above.' },
};

export const SPECIES: Record<string, SpeciesDef> = {
  emberkit: {
    id: 'emberkit',
    name: 'Emberkit',
    type: 'fire',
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
    base: { hp: 52, atk: 48, def: 52, spd: 48 },
    catchRate: 45,
    colors: { body: 0x4aa3ff, accent: 0xbde8ff, belly: 0xe8f6ff },
    shape: 'quad',
    moves: ['bump', 'swipe', 'splashdash', 'tidalcrash'],
    dex: 'Its floppy ears store water. It paddles through ponds without making a ripple.',
    evolvesTo: 'tidalon',
    evolveLevel: 7,
  },
  leafling: {
    id: 'leafling',
    name: 'Leafling',
    type: 'grass',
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
    base: { hp: 40, atk: 55, def: 40, spd: 76 },
    catchRate: 90,
    colors: { body: 0xffd23f, accent: 0xfff3b0, belly: 0xfffbe6 },
    shape: 'blob',
    moves: ['bump', 'swipe', 'sparknip', 'thunderroll'],
    dex: 'Static clings to its fluffy cheeks. It races along fence lines for fun.',
  },
  pebblo: {
    id: 'pebblo',
    name: 'Pebblo',
    type: 'rock',
    base: { hp: 62, atk: 56, def: 72, spd: 24 },
    catchRate: 100,
    colors: { body: 0xb08968, accent: 0x7f5d43, belly: 0xd9c2a8 },
    shape: 'blob',
    moves: ['bump', 'pebble', 'boulder'],
    dex: 'Sleeps half-buried in paths. Its back is covered in smooth skipping stones.',
  },
  wispurr: {
    id: 'wispurr',
    name: 'Wispurr',
    type: 'normal',
    base: { hp: 54, atk: 50, def: 48, spd: 58 },
    catchRate: 110,
    colors: { body: 0xf1e9dc, accent: 0xd9a066, belly: 0xffffff },
    shape: 'quad',
    moves: ['bump', 'swipe', 'comettail', 'pebble'],
    dex: 'A stray cloud-cat that follows travelers. Purrs like a tiny engine.',
  },
  dewfin: {
    id: 'dewfin',
    name: 'Dewfin',
    type: 'water',
    base: { hp: 48, atk: 52, def: 44, spd: 66 },
    catchRate: 100,
    colors: { body: 0x5fd0d8, accent: 0x2f8fa8, belly: 0xe6fbff },
    shape: 'quad',
    moves: ['bump', 'swipe', 'splashdash', 'tidalcrash'],
    dex: 'A sleek pond dweller. It leaps out of the water to play in morning mist.',
  },
  blazefang: {
    id: 'blazefang',
    name: 'Blazefang',
    type: 'fire',
    base: { hp: 58, atk: 72, def: 55, spd: 82 },
    catchRate: 45,
    colors: { body: 0xd94f1e, accent: 0xffc23f, belly: 0xffe0a8 },
    shape: 'biped',
    moves: ['swipe', 'cinder', 'blazepounce', 'bump'],
    dex: "Emberkit's evolved form. Its mane burns brighter when it protects its trainer.",
  },
  tidalon: {
    id: 'tidalon',
    name: 'Tidalon',
    type: 'water',
    base: { hp: 68, atk: 64, def: 68, spd: 60 },
    catchRate: 45,
    colors: { body: 0x2f7fe0, accent: 0x9fe0ff, belly: 0xdff4ff },
    shape: 'biped',
    moves: ['swipe', 'splashdash', 'tidalcrash', 'bump'],
    dex: "Tidepup's evolved form. It stores a whole pond in its fluffy collar.",
  },
  thornleaf: {
    id: 'thornleaf',
    name: 'Thornleaf',
    type: 'grass',
    base: { hp: 64, atk: 64, def: 70, spd: 56 },
    catchRate: 45,
    colors: { body: 0x3fa858, accent: 0x1f7a3f, belly: 0xd9f2b8 },
    shape: 'biped',
    moves: ['swipe', 'vinelash', 'thornwhip', 'bloom'],
    dex: "Leafling's evolved form. Vines trail behind it like a living cloak.",
  },
  mossling: {
    id: 'mossling',
    name: 'Mossling',
    type: 'grass',
    base: { hp: 56, atk: 56, def: 60, spd: 40 },
    catchRate: 90,
    colors: { body: 0x6fae4f, accent: 0x3f7a3a, belly: 0xd7e8b0 },
    shape: 'blob',
    moves: ['bump', 'vinelash', 'mosspulse', 'thornwhip'],
    dex: 'A round moss creature that naps in damp hollows. Its back sprouts tiny ferns.',
  },
  emberhorn: {
    id: 'emberhorn',
    name: 'Emberhorn',
    type: 'fire',
    base: { hp: 60, atk: 66, def: 52, spd: 58 },
    catchRate: 80,
    colors: { body: 0xc75a2a, accent: 0xffb347, belly: 0xffd9a0 },
    shape: 'quad',
    moves: ['swipe', 'cinder', 'flamehorn', 'bump'],
    dex: 'It headbutts warm boulders to sharpen its glowing horn. Sparks trail its hooves.',
  },
  coralisk: {
    id: 'coralisk',
    name: 'Coralisk',
    type: 'water',
    base: { hp: 58, atk: 62, def: 56, spd: 62 },
    catchRate: 80,
    colors: { body: 0x3fa8c8, accent: 0xff8fa8, belly: 0xd9f6ff },
    shape: 'quad',
    moves: ['swipe', 'splashdash', 'coralcannon', 'bump'],
    dex: 'Coral growths crown its head. It skims tide pools searching for bright shells.',
  },
  cindercub: {
    id: 'cindercub',
    name: 'Cindercub',
    type: 'fire',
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
    base: { hp: 66, atk: 76, def: 58, spd: 74 },
    catchRate: 45,
    colors: { body: 0xe05a2a, accent: 0xffc23f, belly: 0xffd9a0 },
    shape: 'biped',
    moves: ['emberbite', 'blazepounce', 'flamehorn', 'swipe'],
    dex: 'Its blazing mane never stops crackling. It guards cave mouths from cold winds.',
  },
  zapbun: {
    id: 'zapbun',
    name: 'Zapbun',
    type: 'electric',
    base: { hp: 46, atk: 52, def: 44, spd: 78 },
    catchRate: 100,
    colors: { body: 0xffe066, accent: 0xfff3b0, belly: 0xfffbe6 },
    shape: 'blob',
    moves: ['sparknip', 'zapzap', 'bump', 'swipe'],
    dex: 'A round static bunny. Its ears pop with tiny sparks whenever it hops.',
  },
  duneworm: {
    id: 'duneworm',
    name: 'Duneworm',
    type: 'rock',
    base: { hp: 58, atk: 58, def: 66, spd: 34 },
    catchRate: 95,
    colors: { body: 0xd9b382, accent: 0xa67c52, belly: 0xf2e0c2 },
    shape: 'quad',
    moves: ['pebble', 'rockroll', 'bump', 'swipe'],
    dex: 'It tunnels under warm sand and leaves little rock piles as trail markers.',
  },
  tidebub: {
    id: 'tidebub',
    name: 'Tidebub',
    type: 'water',
    base: { hp: 54, atk: 46, def: 56, spd: 42 },
    catchRate: 100,
    colors: { body: 0x5fc8e8, accent: 0xbde8ff, belly: 0xe8f6ff },
    shape: 'blob',
    moves: ['splashdash', 'aquajet', 'bump', 'swipe'],
    dex: 'A bubbly tide pool dweller. It blows rings of foam to greet passing trainers.',
  },
};

export const STARTERS = ['emberkit', 'tidepup', 'leafling'];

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
