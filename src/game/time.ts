/** Game clock helpers. dayTime runs 0..1 across a full 24h day, where
 *  dayTime 0 = 06:00, 0.25 = 12:00 (brightest), 0.5 = 18:00, 0.75 = 00:00. */
export function clockHour(dayTime: number): number {
  const h = ((dayTime * 24 + 6) % 24 + 24) % 24;
  return h;
}

export function formatClock(dayTime: number): string {
  const total = Math.floor(clockHour(dayTime) * 60) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function dayTimeForHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return (((h - 6 + 24) % 24) / 24) % 1;
}

/** Same curve the renderer uses for sky brightness: b = 0.5 + 0.5*cos((t-0.25)*2PI). */
export function daylightFactor(dayTime: number): number {
  return 0.5 + 0.5 * Math.cos((dayTime - 0.25) * Math.PI * 2);
}

export function isNightTime(dayTime: number): boolean {
  return daylightFactor(dayTime) < 0.35;
}

export function partOfDay(dayTime: number): 'morning' | 'day' | 'evening' | 'night' {
  const h = clockHour(dayTime);
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}
