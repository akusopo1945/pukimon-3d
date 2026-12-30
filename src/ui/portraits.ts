import { SPECIES, TYPE_COLORS } from '../data/species';

function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

export type PortraitExpr = 'normal' | 'hurt' | 'happy' | 'faint' | 'blink';

export function portraitSvg(speciesId: string, expr: PortraitExpr = 'normal'): string {
  const sp = SPECIES[speciesId];
  if (!sp) return '';
  const body = hex(sp.colors.body);
  const accent = hex(sp.colors.accent);
  const belly = hex(sp.colors.belly);
  const typeBg = TYPE_COLORS[sp.type];
  let ears = '';
  if (sp.type === 'water') {
    ears = `<ellipse cx="24" cy="30" rx="7" ry="12" fill="${accent}" transform="rotate(-25 24 30)"/><ellipse cx="72" cy="30" rx="7" ry="12" fill="${accent}" transform="rotate(25 72 30)"/>`;
  } else if (sp.type === 'grass') {
    ears = `<ellipse cx="30" cy="26" rx="5" ry="13" fill="${accent}" transform="rotate(-30 30 26)"/><ellipse cx="70" cy="26" rx="5" ry="13" fill="${accent}" transform="rotate(30 70 26)"/><ellipse cx="48" cy="14" rx="4" ry="12" fill="#7ed957"/>`;
  } else if (sp.type === 'rock') {
    ears = `<path d="M22 34 L28 18 L36 32 Z" fill="${accent}"/><path d="M78 34 L72 18 L64 32 Z" fill="${accent}"/>`;
  } else {
    ears = `<path d="M22 36 L26 16 L38 30 Z" fill="${sp.type === 'normal' ? body : accent}"/><path d="M78 36 L74 16 L62 30 Z" fill="${sp.type === 'normal' ? body : accent}"/>`;
  }
  const shape = sp.shape === 'quad'
    ? `<ellipse cx="48" cy="68" rx="30" ry="20" fill="${body}"/><ellipse cx="48" cy="72" rx="17" ry="11" fill="${belly}"/>`
    : sp.shape === 'biped'
      ? `<ellipse cx="48" cy="68" rx="24" ry="24" fill="${body}"/><ellipse cx="48" cy="70" rx="13" ry="14" fill="${belly}"/>`
      : `<circle cx="48" cy="60" r="31" fill="${body}"/><ellipse cx="48" cy="68" rx="16" ry="13" fill="${belly}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <rect width="96" height="96" rx="22" fill="${typeBg}"/>
    <circle cx="48" cy="48" r="42" fill="rgba(255,255,255,0.18)"/>
    ${shape}
    ${ears}
    ${expr === 'faint'
      ? `<path d="M29 43 L41 53 M41 43 L29 53" stroke="#16202b" stroke-width="3.2" stroke-linecap="round"/><path d="M55 43 L67 53 M67 43 L55 53" stroke="#16202b" stroke-width="3.2" stroke-linecap="round"/>`
      : expr === 'happy'
        ? `<path d="M28 50 Q35 41 42 50" stroke="#16202b" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M54 50 Q61 41 68 50" stroke="#16202b" stroke-width="3.4" fill="none" stroke-linecap="round"/>`
        : expr === 'blink'
          ? `<path d="M28 49 Q35 53 42 49" stroke="#16202b" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M54 49 Q61 53 68 49" stroke="#16202b" stroke-width="3" fill="none" stroke-linecap="round"/>`
          : expr === 'hurt'
            ? `<path d="M30 44 L40 49 L30 54" stroke="#16202b" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M66 44 L56 49 L66 54" stroke="#16202b" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
            : `<ellipse cx="35" cy="48" rx="8" ry="9" fill="#fff"/>
    <ellipse cx="61" cy="48" rx="8" ry="9" fill="#fff"/>
    <circle cx="36" cy="49" r="4.5" fill="#16202b"/>
    <circle cx="60" cy="49" r="4.5" fill="#16202b"/>
    <circle cx="34" cy="46" r="1.6" fill="#fff"/>
    <circle cx="58" cy="46" r="1.6" fill="#fff"/>`}
    ${expr === 'faint'
      ? `<path d="M42 63 Q48 58 54 63" stroke="#16202b" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : expr === 'hurt'
        ? `<ellipse cx="48" cy="64" rx="5" ry="4" fill="#16202b"/>`
        : expr === 'happy'
          ? `<path d="M40 60 Q48 70 56 60 Z" fill="#16202b"/>`
          : `<path d="M42 62 Q48 67 54 62" stroke="#16202b" stroke-width="2.6" fill="none" stroke-linecap="round"/>`}
  </svg>`;
}

export function portraitUrl(speciesId: string, expr: PortraitExpr = 'normal'): string {
  return `data:image/svg+xml,${encodeURIComponent(portraitSvg(speciesId, expr))}`;
}
