import { CRYSTALS, CRYSTAL_LABEL, type Crystal, type CrystalPool, type GolemArtKey, type MerchantCard } from '../game/types';

export const CRYSTAL_COLORS: Record<Crystal, { main: string; light: string; dark: string; glow: string }> = {
  yellow: { main: '#f59e0b', light: '#fef08a', dark: '#b45309', glow: 'rgba(245, 158, 11, 0.55)' },
  green: { main: '#10b981', light: '#6ee7b7', dark: '#047857', glow: 'rgba(16, 185, 129, 0.55)' },
  blue: { main: '#0ea5e9', light: '#7dd3fc', dark: '#0369a1', glow: 'rgba(14, 165, 233, 0.55)' },
  pink: { main: '#ec4899', light: '#f9a8d4', dark: '#9d174d', glow: 'rgba(236, 72, 153, 0.55)' },
};

export function crystalSvg(crystal: Crystal, size = 22): string {
  const c = CRYSTAL_COLORS[crystal];
  return `<svg class="crystal-svg crystal-${crystal}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="${CRYSTAL_LABEL[crystal]}">
    <defs>
      <linearGradient id="cg-${crystal}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c.light}"/>
        <stop offset="48%" stop-color="${c.main}"/>
        <stop offset="100%" stop-color="${c.dark}"/>
      </linearGradient>
    </defs>
    <polygon points="16,2 28,11 24,28 8,28 4,11" fill="url(#cg-${crystal})" stroke="rgba(255,255,255,0.65)" stroke-width="1.4" stroke-linejoin="round"/>
    <polygon points="16,2 28,11 16,15 4,11" fill="rgba(255,255,255,0.34)"/>
    <polygon points="16,15 28,11 24,28" fill="rgba(0,0,0,0.16)"/>
    <polygon points="16,15 24,28 8,28" fill="rgba(0,0,0,0.26)"/>
    <polygon points="16,5 21,11 16,13.2 11,11" fill="rgba(255,255,255,0.52)"/>
  </svg>`;
}

export function coinSvg(kind: 'copper' | 'silver', size = 26): string {
  const isCopper = kind === 'copper';
  const fill = isCopper ? '#d98a4a' : '#cbd5e1';
  const light = isCopper ? '#ffd1a3' : '#f8fafc';
  const dark = isCopper ? '#7c3c11' : '#475569';
  const label = isCopper ? '3' : '1';
  return `<svg class="coin-svg coin-${kind}" width="${size}" height="${size}" viewBox="0 0 36 36" aria-label="Koin ${isCopper ? 'Tembaga 3 Poin' : 'Perak 1 Poin'}">
    <circle cx="18" cy="18" r="16" fill="${dark}"/>
    <circle cx="18" cy="18" r="14" fill="${fill}" stroke="${light}" stroke-width="1.6"/>
    <circle cx="18" cy="18" r="10.2" fill="none" stroke="${dark}" stroke-width="1.2" stroke-dasharray="2.5 2"/>
    <text x="18" y="23" text-anchor="middle" font-family="Cinzel, serif" font-weight="800" font-size="15" fill="#1e1320">${label}</text>
  </svg>`;
}

export function renderCrystalCluster(pool: Partial<CrystalPool>, size = 18): string {
  const items: string[] = [];
  for (const c of CRYSTALS) {
    const n = pool[c] ?? 0;
    for (let i = 0; i < n; i++) {
      items.push(`<span class="cry-chip" title="${CRYSTAL_LABEL[c]}">${crystalSvg(c, size)}</span>`);
    }
  }
  return items.join('');
}

export function renderCrystalCompact(pool: Partial<CrystalPool>, size = 16): string {
  const items: string[] = [];
  for (const c of CRYSTALS) {
    const n = pool[c] ?? 0;
    if (n > 0) {
      items.push(`<span class="cry-count cry-count-${c}" title="${n} ${CRYSTAL_LABEL[c]}">${crystalSvg(c, size)}<b>${n}</b></span>`);
    }
  }
  return items.length > 0 ? items.join('') : '<span class="cry-empty">—</span>';
}

export function renderUpgradeIcon(steps: number): string {
  const cubes = Array.from({ length: steps })
    .map(
      () => `<span class="upg-cube">
        <svg width="20" height="20" viewBox="0 0 24 24">
          <polygon points="12,3 21,9 18,21 6,21 3,9" fill="rgba(255,255,255,0.65)" stroke="#059669" stroke-width="1.9"/>
          <path d="M12 16V8M12 8l-3.5 3.5M12 8l3.5 3.5" stroke="#047857" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        </svg>
      </span>`,
    )
    .join('');
  return `<div class="upg-group">${cubes}</div><span class="upg-caption">Upgrade ${steps}×</span>`;
}

export function renderMerchantEffect(card: MerchantCard): string {
  if (card.kind === 'produce' && card.gain) {
    return `<div class="m-effect m-effect-produce">
      <div class="m-cry-row">${renderCrystalCluster(card.gain, 24)}</div>
      <span class="m-sub">Hasilkan</span>
    </div>`;
  }
  if (card.kind === 'upgrade' && card.upgradeSteps) {
    return `<div class="m-effect m-effect-upgrade">
      ${renderUpgradeIcon(card.upgradeSteps)}
    </div>`;
  }
  if (card.kind === 'trade' && card.from && card.to) {
    return `<div class="m-effect m-effect-trade">
      <div class="m-trade-row">${renderCrystalCluster(card.from, 19)}</div>
      <div class="m-trade-arrow" aria-hidden="true">▼</div>
      <div class="m-trade-row">${renderCrystalCluster(card.to, 19)}</div>
    </div>`;
  }
  return '';
}

export function golemArtUrl(art: GolemArtKey): string {
  return `./art/golem_${art}.jpg`;
}

export const AVATAR_COLORS = [
  '#fde047',
  '#6ee7b7',
  '#7dd3fc',
  '#f9a8d4',
  '#c4b5fd',
  '#fdba74',
];
