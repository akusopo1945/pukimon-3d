import type { GameState } from './state';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  done: (s: GameState) => boolean;
}

const caughtCount = (s: GameState) => Object.values(s.dex ?? {}).filter((v) => v === 'caught').length;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_steps', title: 'First Steps', desc: 'Visit Mosswood.', done: (s) => !!s.flags['visited_mosswood'] },
  { id: 'warden_trio', title: 'Warden Quartet', desc: 'Defeat all four region Wardens.', done: (s) => !!s.flags['defeated_warden_mosswood'] && !!s.flags['defeated_warden_ember'] && !!s.flags['defeated_warden_tidal'] && !!s.flags['defeated_warden_frost'] },
  { id: 'catcher', title: 'Catcher', desc: 'Catch 3 Pukimon.', done: (s) => caughtCount(s) >= 3 },
  { id: 'angler', title: 'Master Angler', desc: 'Catch something while fishing.', done: (s) => (s.stats?.fishing ?? 0) >= 1 },
  { id: 'treasure', title: 'Treasure Hunter', desc: 'Collect 3 hidden sparkles.', done: (s) => (s.stats?.hidden ?? 0) >= 3 },
  { id: 'green_thumb', title: 'Green Thumb', desc: 'Harvest berries from your home garden.', done: (s) => (s.stats?.harvests ?? 0) >= 1 },
  { id: 'daily_star', title: 'Daily Star', desc: 'Win the daily minigame.', done: (s) => (s.stats?.minigames ?? 0) >= 1 },
  { id: 'evolver', title: 'Evolver', desc: 'Evolve a Pukimon.', done: (s) => !!s.flags['evolved_once'] },
  { id: 'tower', title: 'Tower Conqueror', desc: 'Win 3 straight Battle Tower battles.', done: (s) => (s.towerBest ?? 0) >= 3 },
  { id: 'deep_wardens', title: 'Hollow Heart', desc: 'Defeat all three Deep Wardens.', done: (s) => !!s.flags['defeated_warden_deep_moss'] && !!s.flags['defeated_warden_deep_ember'] && !!s.flags['defeated_warden_deep_frost'] },
];

export function achievementCount(s: GameState): number {
  return ACHIEVEMENTS.filter((a) => a.done(s)).length;
}

export function isHatUnlocked(s: GameState): boolean {
  return achievementCount(s) >= 3;
}

export function syncAchievements(s: GameState): string[] {
  const unlocked: string[] = [];
  for (const a of ACHIEVEMENTS) {
    const flag = `ach_${a.id}`;
    if (a.done(s) && !s.flags[flag]) {
      s.flags[flag] = true;
      unlocked.push(a.title);
    }
  }
  return unlocked;
}
