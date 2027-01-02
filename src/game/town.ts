/** Palmwind Town home & hall systems: sleep, clock, cooking, room styles, weather vane. */

export const SLEEP_WAKE_HOUR = 6;
export const INN_COST = 40;
export const INN_REST_HOUR = 21;

export const CLOCK_PRESETS: { hour: number; label: string }[] = [
  { hour: 6, label: 'Morning' },
  { hour: 12, label: 'Noon' },
  { hour: 18, label: 'Dusk' },
  { hour: 0, label: 'Midnight' },
];

export const ALARM_PRESETS = [6, 7, 12, 18, 22];

export type WeatherOption = 'auto' | 'clear' | 'rain' | 'snow';

export const WEATHER_OPTIONS: { id: WeatherOption; label: string }[] = [
  { id: 'auto', label: 'Auto (by region)' },
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'snow', label: 'Snow' },
];

export interface RoomStyle {
  id: number;
  name: string;
  desc: string;
  price: number;
  wall: number;
  trim: number;
  floor: number;
  bed: number;
  accent: number;
  curtain: number;
}

export const ROOM_STYLES: RoomStyle[] = [
  { id: 0, name: 'Meadow', desc: 'Fresh green quilt with sunny cream walls.', price: 0, wall: 0xf2e6c9, trim: 0x8a6a4a, floor: 0xcdb78f, bed: 0x5fbf8a, accent: 0xff8fa8, curtain: 0x8fd3a0 },
  { id: 1, name: 'Sunset', desc: 'Warm orange quilt with peach walls and gold trim.', price: 400, wall: 0xf6e0cc, trim: 0x9c5a3c, floor: 0xd8bb92, bed: 0xf08a5d, accent: 0xffcf4a, curtain: 0xffb07a },
  { id: 2, name: 'Ocean', desc: 'Cool blue quilt with sea-breeze walls.', price: 700, wall: 0xdcebf4, trim: 0x3f6f8f, floor: 0xc2cfd8, bed: 0x4a9fe0, accent: 0x7fe0ff, curtain: 0x9fd8f0 },
  { id: 3, name: 'Starry', desc: 'Dreamy violet quilt with night-sky walls.', price: 1000, wall: 0xe2def5, trim: 0x4a3f7a, floor: 0xbfb8d8, bed: 0x6b5bd8, accent: 0xffe07a, curtain: 0xb8a8ff },
];

export function roomStyle(id: number | undefined): RoomStyle {
  return ROOM_STYLES.find((s) => s.id === (id ?? 0)) ?? ROOM_STYLES[0];
}

export interface Recipe {
  id: 'tea' | 'tart';
  name: string;
  berries: number;
  desc: string;
}

export const RECIPES: Recipe[] = [
  { id: 'tea', name: 'Berry Tea', berries: 2, desc: 'Heals 40 HP and adds +5 friendship to the whole party.' },
  { id: 'tart', name: 'Energy Tart', berries: 3, desc: 'Restores 10 PP to every move of the whole party.' },
];

export type RecipeId = Recipe['id'];

export function recipeById(id: RecipeId): Recipe {
  return RECIPES.find((r) => r.id === id) ?? RECIPES[0];
}

export const BERRY_TEA_HEAL = 40;
export const BERRY_TEA_FRIENDSHIP = 5;
export const ENERGY_TART_PP = 10;
