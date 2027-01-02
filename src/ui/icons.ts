const ICONS: Record<string, string> = {
  orb: '<circle cx="12" cy="12" r="9" fill="#ffcf4a" stroke="#16202b" stroke-width="2"/><path d="M3 12h18" stroke="#16202b" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#16202b"/>',
  greatorb: '<circle cx="12" cy="12" r="9" fill="#6f9bff" stroke="#16202b" stroke-width="2"/><path d="M3 12h18" stroke="#16202b" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="#ffcf4a"/><path d="M12 4l1.4 2.6L16 7l-2 1.8.5 2.8L12 10.3 9.5 11.6 10 8.8 8 7l2.6-.4z" fill="#fff"/>',
  potion: '<rect x="8" y="3" width="8" height="4" rx="1" fill="#9fb2c8"/><path d="M8 7h8l2 6v5a3 3 0 01-3 3H9a3 3 0 01-3-3v-5z" fill="#ff8a7a" stroke="#16202b" stroke-width="1.8"/><path d="M6 14h12" stroke="#fff" stroke-width="1.6" opacity=".6"/>',
  berry: '<circle cx="12" cy="14" r="7" fill="#ff5e6c" stroke="#16202b" stroke-width="2"/><path d="M12 7c0-3 3-4 5-4-1 2-2 4-5 4z" fill="#5fe08a"/><circle cx="9.5" cy="12" r="1.6" fill="#fff" opacity=".7"/>',
  band: '<path d="M7 9a5 5 0 100 6M17 9a5 5 0 110 6" fill="none" stroke="#16202b" stroke-width="4" stroke-linecap="round"/><path d="M7 9a5 5 0 100 6M17 9a5 5 0 110 6" fill="none" stroke="#ff6a3d" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="#ffcf4a" stroke="#16202b" stroke-width="1.4"/>',
  shell: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="#4a9fd8" stroke="#16202b" stroke-width="2"/><path d="M12 7v10M8 9l8 6M16 9l-8 6" stroke="#dff1ff" stroke-width="1.4" opacity=".7"/>',
  coin: '<circle cx="12" cy="12" r="9" fill="#ffcf4a" stroke="#16202b" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#b8891e" stroke-width="2"/><path d="M12 8v8" stroke="#b8891e" stroke-width="2"/>',
  medal: '<path d="M8 3h8l-2 7H10z" fill="#ff6f91"/><circle cx="12" cy="15" r="6" fill="#ffcf4a" stroke="#16202b" stroke-width="2"/><path d="M12 11.5l1.1 2.2 2.4.3-1.8 1.7.4 2.4-2.1-1.1-2.1 1.1.4-2.4-1.8-1.7 2.4-.3z" fill="#fff"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#5fe08a" stroke="#16202b" stroke-width="1.8"/><path d="M9 4v14M15 6v14" stroke="#16202b" stroke-width="1.4"/>',
  journal: '<rect x="4" y="3" width="16" height="18" rx="2" fill="#4ad8ff" stroke="#16202b" stroke-width="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="#16202b" stroke-width="1.8"/>',
  box: '<rect x="3" y="7" width="18" height="13" rx="2" fill="#e0a53a" stroke="#16202b" stroke-width="2"/><path d="M3 11h18M12 7v13" stroke="#16202b" stroke-width="1.8"/>',
  hat: '<path d="M4 16c0-2 3-3 8-3s8 1 8 3-3 3-8 3-8-1-8-3z" fill="#ffcf4a" stroke="#16202b" stroke-width="2"/><path d="M8 14V8c0-2 2-4 4-4s4 2 4 4v6" fill="#ff4d8d" stroke="#16202b" stroke-width="2"/><path d="M12 4v-2M9 5l-2-2M15 5l2-2" stroke="#16202b" stroke-width="1.6"/>',
  fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="#f4f1e8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  fullscreenExit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" fill="none" stroke="#f4f1e8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  clock: '<circle cx="12" cy="12" r="9" fill="#fff6dc" stroke="#16202b" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="#16202b" stroke-width="2.2" stroke-linecap="round"/>',
  bed: '<path d="M3 18v-8a2 2 0 012-2h3v5h10a3 3 0 013 3v2z" fill="#4ad8ff" stroke="#16202b" stroke-width="2"/><circle cx="7.5" cy="10" r="2" fill="#fff" stroke="#16202b" stroke-width="1.6"/><path d="M3 18v2M21 18v2" stroke="#16202b" stroke-width="2" stroke-linecap="round"/>',
  sun: '<circle cx="12" cy="12" r="4.6" fill="#ffcf4a" stroke="#16202b" stroke-width="1.8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="#ffcf4a" stroke-width="2" stroke-linecap="round"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" fill="#cfe0ff" stroke="#16202b" stroke-width="2"/>',
  cloud: '<path d="M7 18h10a4 4 0 00.6-7.95A6 6 0 006 9.5 4.5 4.5 0 007 18z" fill="#bde3ff" stroke="#16202b" stroke-width="2"/><path d="M8 21l-1 1M12 21l-1 1M16 21l-1 1" stroke="#7fb8e8" stroke-width="1.8" stroke-linecap="round"/>',
  pet: '<circle cx="6" cy="17" r="3.4" fill="none" stroke="#16202b" stroke-width="2.6"/><circle cx="18" cy="17" r="3.4" fill="none" stroke="#16202b" stroke-width="2.6"/><path d="M6 17l4-8h5l3 8M9 9h7" fill="none" stroke="#ff6a3d" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function icon(name: string, size = 16): string {
  const body = ICONS[name] ?? ICONS.orb;
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
