import { RETURN_CHARM_PRICE, WORLDMAP_PRICE } from './travel';

export const RELEARN_COST = 250;
export const WILD_COIN_PER_LEVEL = 12;
export const PICKUP_BONUS = 25;
export const DAILY_MINIGAME_COINS = 200;
export const TRAINER_XP_MULT = 1.5;
export const REMATCH_COIN_CAP = 3;

export const SHOP_ITEMS = [
  { id: 'orb', price: 100 },
  { id: 'greatorb', price: 300 },
  { id: 'potion', price: 150 },
  { id: 'berry', price: 80 },
  { id: 'band', price: 600 },
  { id: 'shell', price: 600 },
  { id: 'bike', price: 1500 },
  { id: 'worldmap', price: WORLDMAP_PRICE },
  { id: 'returncharm', price: RETURN_CHARM_PRICE },
] as const;

export type ShopItemId = (typeof SHOP_ITEMS)[number]['id'];

export function shopPrice(id: ShopItemId): number {
  return SHOP_ITEMS.find((i) => i.id === id)?.price ?? 0;
}
