import { SPECIES } from '../data/species';
import type { GameState } from './state';

export interface QuestReward {
  orb?: number;
  greatorb?: number;
  potion?: number;
  coins?: number;
  evostone?: number;
  band?: number;
  shell?: number;
}

export interface QuestDef {
  id: string;
  title: string;
  desc: string;
  reward: QuestReward;
  done: (s: GameState) => boolean;
}

const caughtTypes = (s: GameState, type: string) =>
  Object.entries(s.dex ?? {}).some(([id, st]) => st === 'caught' && SPECIES[id]?.type === type);

export const QUESTS: QuestDef[] = [
  {
    id: 'catch2',
    title: 'Rookie Collector',
    desc: 'Catch 2 Pukimon.',
    reward: { orb: 3, coins: 200 },
    done: (s) => (s.stats?.catches ?? 0) >= 2,
  },
  {
    id: 'fish1',
    title: 'Line and Sinker',
    desc: 'Land a catch while fishing.',
    reward: { potion: 3, coins: 150 },
    done: (s) => (s.stats?.fishing ?? 0) >= 1,
  },
  {
    id: 'explore4',
    title: 'Five Corners',
    desc: 'Visit all five regions.',
    reward: { coins: 400, band: 1 },
    done: (s) => !!s.flags['visited_palmwind'] && !!s.flags['visited_mosswood'] && !!s.flags['visited_ember'] && !!s.flags['visited_tidal'] && !!s.flags['visited_frostpeak'],
  },
  {
    id: 'spark1',
    title: 'Static Cling',
    desc: 'Catch a Spark-type Pukimon.',
    reward: { greatorb: 1, coins: 200 },
    done: (s) => caughtTypes(s, 'electric'),
  },
  {
    id: 'caves2',
    title: 'Deep Delver',
    desc: 'Defeat the keepers of Mossy Cave and Ember Mine.',
    reward: { evostone: 1, shell: 1, coins: 600 },
    done: (s) => !!s.flags['defeated_cavekeeper_moss'] && !!s.flags['defeated_cavekeeper_ember'],
  },
  {
    id: 'guardian_moss',
    title: 'Guardian of Mosswood',
    desc: 'Defeat Warden Fern and the Mossy Cave keeper.',
    reward: { evostone: 1, greatorb: 2, coins: 450 },
    done: (s) => !!s.flags['defeated_warden_mosswood'] && !!s.flags['defeated_cavekeeper_moss'],
  },
  {
    id: 'guardian_ember',
    title: 'Guardian of Ember Ridge',
    desc: 'Defeat Warden Ignis and the Ember Mine keeper.',
    reward: { band: 1, shell: 1, coins: 450 },
    done: (s) => !!s.flags['defeated_warden_ember'] && !!s.flags['defeated_cavekeeper_ember'],
  },
  {
    id: 'guardian_tidal',
    title: 'Guardian of Tidal Shore',
    desc: 'Defeat Warden Coral and catch a Water-type Pukimon.',
    reward: { greatorb: 2, potion: 3, coins: 450 },
    done: (s) => !!s.flags['defeated_warden_tidal'] && caughtTypes(s, 'water'),
  },
  {
    id: 'guardian_frost',
    title: 'Guardian of Frostpeak',
    desc: 'Defeat Warden Bora and Hollow Guard Soren.',
    reward: { evostone: 1, greatorb: 2, coins: 550 },
    done: (s) => !!s.flags['defeated_warden_frost'] && !!s.flags['defeated_hollow_guard'],
  },
  {
    id: 'tower_conqueror',
    title: 'Tower Conqueror',
    desc: 'Win 3 straight battles at the Battle Tower.',
    reward: { evostone: 1, greatorb: 3, coins: 700 },
    done: (s) => (s.towerBest ?? 0) >= 3,
  },
  {
    id: 'deep3',
    title: 'Heart of the Hollow',
    desc: 'Defeat all three Deep Wardens.',
    reward: { greatorb: 3, potion: 4, coins: 800 },
    done: (s) => !!s.flags['defeated_warden_deep_moss'] && !!s.flags['defeated_warden_deep_ember'] && !!s.flags['defeated_warden_deep_frost'],
  },
];

export function rewardText(r: QuestReward): string {
  const parts: string[] = [];
  if (r.orb) parts.push(`${r.orb} Puki Orb${r.orb > 1 ? 's' : ''}`);
  if (r.greatorb) parts.push(`${r.greatorb} Great Orb${r.greatorb > 1 ? 's' : ''}`);
  if (r.potion) parts.push(`${r.potion} Potion${r.potion > 1 ? 's' : ''}`);
  if (r.evostone) parts.push(`${r.evostone} Evolution Stone${r.evostone > 1 ? 's' : ''}`);
  if (r.band) parts.push(`${r.band} Power Band`);
  if (r.shell) parts.push(`${r.shell} Guard Shell`);
  if (r.coins) parts.push(`${r.coins} coins`);
  return parts.join(', ');
}

export function claimQuests(s: GameState): { title: string; reward: string }[] {
  const claimed: { title: string; reward: string }[] = [];
  for (const q of QUESTS) {
    const flag = `quest_${q.id}`;
    if (s.flags[flag] || !q.done(s)) continue;
    s.flags[flag] = true;
    s.bag.orb += q.reward.orb ?? 0;
    s.bag.greatorb += q.reward.greatorb ?? 0;
    s.bag.potion += q.reward.potion ?? 0;
    s.bag.evostone += q.reward.evostone ?? 0;
    s.bag.band += q.reward.band ?? 0;
    s.bag.shell += q.reward.shell ?? 0;
    s.coins += q.reward.coins ?? 0;
    claimed.push({ title: q.title, reward: rewardText(q.reward) });
  }
  return claimed;
}
