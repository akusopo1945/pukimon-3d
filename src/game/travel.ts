import { MAPS } from '../data/maps';
import type { GameState } from './state';

export const WORLDMAP_PRICE = 38888;
export const RETURN_CHARM_PRICE = 5000;
export const RETURN_CHARM_USES = 3;

/** Fast Travel destinations: Palmwind Town hub + the four complex region gates.
 *  Basic Palmwind sub-maps and every cave/underground floor are walk-only. */
export function isFastTravelDestination(mapId: string): boolean {
  const m = MAPS[mapId];
  if (!m || m.cave) return false;
  return mapId === 'town' || m.region !== 'palmwind';
}

export function canFastTravel(mapId: string, s: GameState): boolean {
  return !!s.flags['has_worldmap'] && !!s.flags['visited_map_' + mapId] && isFastTravelDestination(mapId);
}
