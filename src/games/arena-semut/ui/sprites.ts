import {
  ARMOR_CATALOG,
  BUBBLE_CATALOG,
  GLASSES_CATALOG,
  MATERIAL_CATALOG,
  PANTS_CATALOG,
  PET_CATALOG,
  WEAPON_CATALOG,
  WING_CATALOG,
  getAuraInfo,
  getWeaponEvolution,
} from '../game/catalog';
import type {
  ArmorId,
  BubbleId,
  EarStyleId,
  EyeStyleId,
  GlassesId,
  HatId,
  MaterialId,
  MouthId,
  PantsId,
  PetId,
  PlayerProfile,
  WeaponItemId,
  WingId,
} from '../game/types';

// ==================== CURRENCY ICONS ====================
export function currencyIcon(kind: 'gold' | 'gem', size = 20): string {
  if (kind === 'gold') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12" fill="#f59e0b" stroke="#451a03" stroke-width="2.2"/>
      <circle cx="14" cy="14" r="8.6" fill="#fde047" stroke="#b45309" stroke-width="1.3"/>
      <path d="M14 7.5v13M10.5 11.2c0-1.6 1.6-2.5 3.5-2.5s3.5.9 3.5 2.4c0 1.6-1.7 2.2-3.5 2.6-1.9.4-3.5 1-3.5 2.7 0 1.6 1.6 2.6 3.5 2.6s3.5-.9 3.5-2.5" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="10" cy="9.5" rx="2.6" ry="1.4" transform="rotate(-32 10 9.5)" fill="#fffbeb" opacity="0.8"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" aria-hidden="true">
    <polygon points="14,2 25,9 21,25 7,25 3,9" fill="#06b6d4" stroke="#1e1b4b" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="14,5 21.5,10 14,22 6.5,10" fill="#67e8f9"/>
    <polygon points="14,5 14,22 6.5,10" fill="#22d3ee" opacity="0.65"/>
    <text x="14" y="18.2" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="11.5" fill="#1e1b4b">B</text>
    <circle cx="9.5" cy="9.5" r="1.7" fill="#ffffff" opacity="0.85"/>
  </svg>`;
}

// ==================== WEAPON ILLUSTRATIONS (+6 / +9 / +12 EVOLUTION!) ====================
export function weaponSvg(id: WeaponItemId, size = 60, level = 0): string {
  const evo = getWeaponEvolution(id, level);
  const aura =
    evo.tier === 3
      ? `<circle cx="32" cy="32" r="28" fill="#fde047" opacity="0.28"/><circle cx="32" cy="32" r="26" fill="none" stroke="#ec4899" stroke-width="2.5" stroke-dasharray="6 4"/>`
      : evo.tier === 2
        ? `<circle cx="32" cy="32" r="27" fill="#c084fc" opacity="0.24"/><circle cx="32" cy="32" r="25" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="8 4"/>`
        : evo.tier === 1
          ? `<circle cx="32" cy="32" r="25" fill="#38bdf8" opacity="0.2"/>`
          : '';
  const body = (() => {
    switch (id) {
      case 'ketapel_kayu':
        return `<rect x="10" y="25" width="38" height="14" rx="6" transform="rotate(-18 30 32)" fill="${evo.tier > 0 ? evo.color : '#92400e'}" stroke="#3b1e0a" stroke-width="3"/>
          <rect x="40" y="18" width="10" height="20" rx="3" transform="rotate(-18 45 28)" fill="${evo.tier > 0 ? evo.accent : '#fbbf24'}" stroke="#3b1e0a" stroke-width="2.6"/>
          <path d="M16 44l10-12 6 8-6 12z" fill="#78350f" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
          <circle cx="28" cy="30" r="3" fill="#fde68a"/>`;
      case 'biji_ek':
        return `<ellipse cx="32" cy="36" rx="18" ry="16" fill="${evo.tier > 0 ? evo.color : '#92400e'}" stroke="#3b1e0a" stroke-width="3"/>
          <path d="M12 28c4-12 36-12 40 0-8 5-32 5-40 0z" fill="${evo.tier > 0 ? evo.accent : '#d97706'}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
          <path d="M32 18V9" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
          <circle cx="26" cy="38" r="3.5" fill="#fde68a" opacity="0.6"/>`;
      case 'bom_semangka':
        return `<ellipse cx="32" cy="34" rx="20" ry="18" fill="${evo.tier > 0 ? evo.color : '#16a34a'}" stroke="#3b1e0a" stroke-width="3"/>
          <path d="M24 17c-5 10-5 24 0 34M32 16c-2 11-2 25 0 36M40 17c5 10 5 24 0 34" fill="none" stroke="${evo.tier > 0 ? evo.accent : '#14532d'}" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M34 16c4-6 10-6 12-2" fill="none" stroke="#4d7c0f" stroke-width="3.5" stroke-linecap="round"/>
          <ellipse cx="25" cy="27" rx="5" ry="3" transform="rotate(-24 25 27)" fill="#bbf7d0" opacity="0.7"/>`;
      case 'granat_nanas':
        return `<path d="M32 22L22 9l10 5 4-8 2 10 10-5-10 12z" fill="${evo.tier >= 2 ? '#fde047' : '#16a34a'}" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
          <ellipse cx="32" cy="39" rx="16" ry="17" fill="${evo.tier > 0 ? evo.color : '#f59e0b'}" stroke="#3b1e0a" stroke-width="3"/>
          <path d="M20 31l24 16M20 47l24-16M32 23v32" stroke="#b45309" stroke-width="2" opacity="0.7"/>
          <ellipse cx="26" cy="34" rx="4" ry="2.6" transform="rotate(-25 26 34)" fill="#fef08a" opacity="0.75"/>`;
      case 'meriam_cabai':
        return `<path d="M12 42c6-20 28-28 40-18 4 8-12 24-30 26-6 0-11-3-10-8z" fill="${evo.tier > 0 ? evo.color : '#dc2626'}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
          <path d="M49 24c4-6 8-7 10-4" fill="none" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
          <path d="M14 42l-6-4 5 8-3 5 8-3z" fill="${evo.tier > 0 ? evo.accent : '#fde047'}" stroke="#f97316" stroke-width="1.5"/>
          <ellipse cx="31" cy="29" rx="7" ry="2.5" transform="rotate(-25 31 29)" fill="#fecaca" opacity="0.75"/>`;
      case 'lontar_durian':
        return `<path d="M32 9l5 9 10-4-2 10 10 4-8 8 6 9-11 2-2 10-8-7-8 7-2-10-11-2 6-9-8-8 10-4-2-10 10 4z" fill="${evo.tier > 0 ? evo.color : '#84cc16'}" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
          <circle cx="32" cy="34" r="14" fill="${evo.tier > 0 ? evo.accent : '#a3e635'}" stroke="#3f6212" stroke-width="2"/>
          <circle cx="27" cy="29" r="3" fill="#fef08a" opacity="0.8"/>`;
      case 'kendi_madu':
        return `<ellipse cx="32" cy="37" rx="18" ry="17" fill="${evo.tier > 0 ? evo.color : '#d97706'}" stroke="#3b1e0a" stroke-width="3"/>
          <path d="M16 30c6 8 10-2 16 5s10-6 16-2c-1-10-8-16-16-16s-15 6-16 13z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2"/>
          <rect x="21" y="13" width="22" height="8" rx="4" fill="#fef08a" stroke="#3b1e0a" stroke-width="2.6"/>
          <circle cx="25" cy="41" r="3.5" fill="#fde68a" opacity="0.6"/>`;
      case 'petir_surya':
        return `<circle cx="32" cy="32" r="20" fill="${evo.tier > 0 ? evo.accent : '#fde047'}" opacity="0.3"/>
          <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="${evo.tier > 0 ? evo.color : '#06b6d4'}" stroke-width="6.5" stroke-linecap="round"/>
          <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="22" y1="10" x2="22" y2="54" stroke="#fef08a" stroke-width="2.4"/>
          <polygon points="14,32 48,27 56,32 48,37" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>`;
      case 'roket_bambu':
        return `<rect x="14" y="24" width="34" height="16" rx="4" transform="rotate(-16 31 32)" fill="${evo.tier > 0 ? evo.color : '#65a30d'}" stroke="#3b1e0a" stroke-width="2.8"/>
          <line x1="24" y1="22" x2="28" y2="42" stroke="#fde68a" stroke-width="2.6"/><line x1="36" y1="19" x2="40" y2="39" stroke="#fde68a" stroke-width="2.6"/>
          <path d="M12 40l-7 4 4-9z" fill="${evo.tier > 0 ? evo.accent : '#f97316'}" stroke="#dc2626" stroke-width="1.5"/>`;
      case 'apel_es':
        return `<circle cx="27" cy="36" r="15" fill="${evo.tier > 0 ? evo.color : '#0284c7'}" stroke="#082f49" stroke-width="2.6"/>
          <circle cx="38" cy="36" r="14" fill="${evo.tier > 0 ? evo.color : '#0ea5e9'}" stroke="#082f49" stroke-width="2.6"/>
          <path d="M32 23q2-9 9-12" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M34 18c6-5 12-4 13 2-5 3-11 2-13-2z" fill="#7dd3fc" stroke="#0c4a6e" stroke-width="1.8"/>
          <ellipse cx="23" cy="29" rx="4" ry="2.5" transform="rotate(-30 23 29)" fill="#e0f2fe" opacity="0.85"/>`;
      case 'semangka_emas':
        return `<ellipse cx="32" cy="34" rx="20" ry="18" fill="${evo.tier >= 2 ? evo.color : '#eab308'}" stroke="#78350f" stroke-width="3"/>
          <path d="M24 17c-5 10-5 24 0 34M32 16c-2 11-2 25 0 36M40 17c5 10 5 24 0 34" fill="none" stroke="${evo.tier >= 2 ? evo.accent : '#fef08a'}" stroke-width="3" stroke-linecap="round"/>
          <path d="M32 14l-5-7 5 3 5-3z" fill="#f43f5e" stroke="#78350f" stroke-width="1.8"/>`;
      case 'naga_kristal':
        return `<path d="M12 36L24 20l26-4 8 16-12 12-26 2z" fill="${evo.tier > 0 ? evo.color : '#7c3aed'}" stroke="#2e1065" stroke-width="2.8" stroke-linejoin="round"/>
          <path d="M34 18l8-9 4 11M46 19l10-6-3 12" fill="#fde047" stroke="#78350f" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="46" cy="29" r="4" fill="#fde047"/><circle cx="47" cy="29" r="1.8" fill="#450a0a"/>
          <polygon points="10,36 22,28 22,42" fill="#ec4899" stroke="#3b1e0a" stroke-width="2"/>`;
    }
  })();
  const crown = evo.tier >= 3 ? `<polygon points="32,2 35,9 42,10 37,15 38,22 32,18 26,22 27,15 22,10 29,9" fill="#fde047" stroke="#78350f" stroke-width="1.6"/>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">${aura}${body}${crown}</svg>`;
}

// ==================== ARMOR / ZIRAH ILLUSTRATIONS ====================
export function armorSvg(id: ArmorId, size = 58): string {
  const def = ARMOR_CATALOG[id];
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <!-- Layered shoulder pauldrons -->
    <ellipse cx="14" cy="24" rx="10" ry="8" transform="rotate(-22 14 24)" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.8"/>
    <ellipse cx="50" cy="24" rx="10" ry="8" transform="rotate(22 50 24)" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.8"/>
    <path d="M10 24h8M46 24h8" stroke="${def.trim}" stroke-width="2.4" stroke-linecap="round"/>
    <!-- Armored breastplate torso -->
    <path d="M19 16l7-6h12l7 6 1 36H18z" fill="${def.color}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
    <path d="M23 18h18l-2 15-7 5-7-5z" fill="${def.trim}" opacity="0.38" stroke="#3b1e0a" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="32,20 37,26 32,33 27,26" fill="${def.trim}" stroke="#3b1e0a" stroke-width="1.8"/>
    <rect x="18" y="39" width="28" height="7" rx="2.5" fill="${def.trim}" stroke="#3b1e0a" stroke-width="2.2"/>
    <circle cx="32" cy="42.5" r="3.5" fill="#fde047" stroke="#3b1e0a" stroke-width="1.6"/>
  </svg>`;
}

// ==================== PANTS / CELANA ====================
export function pantsSvg(id: PantsId, size = 54): string {
  const def = PANTS_CATALOG[id];
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M15 14h34v10l3 28H35l-3-22-3 22H12l3-28z" fill="${def.color}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
    <rect x="15" y="14" width="34" height="7" fill="${def.trim}" stroke="#3b1e0a" stroke-width="2.2"/>
    <rect x="15" y="30" width="12" height="5" rx="2" fill="${def.trim}" opacity="0.8"/>
    <rect x="37" y="30" width="12" height="5" rx="2" fill="${def.trim}" opacity="0.8"/>
    <rect x="11" y="47" width="19" height="8" rx="3" fill="#3b1e0a"/>
    <rect x="34" y="47" width="19" height="8" rx="3" fill="#3b1e0a"/>
  </svg>`;
}

// ==================== GLASSES / KACAMATA ====================
export function glassesSvg(id: GlassesId, size = 54): string {
  if (id === 'none') return `<div style="font-size:24px;opacity:0.45">👀</div>`;
  const def = GLASSES_CATALOG[id];
  if (id === 'bulat') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <circle cx="20" cy="34" r="12" fill="rgba(186,230,253,0.55)" stroke="${def.color}" stroke-width="3.6"/>
      <circle cx="44" cy="34" r="12" fill="rgba(186,230,253,0.55)" stroke="${def.color}" stroke-width="3.6"/>
      <path d="M32 34h0M6 31l3 2M58 31l-3 2" stroke="${def.color}" stroke-width="3.6" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'hitam') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <rect x="7" y="23" width="21" height="17" rx="6" fill="#0f172a" stroke="#334155" stroke-width="2.6"/>
      <rect x="36" y="23" width="21" height="17" rx="6" fill="#0f172a" stroke="#334155" stroke-width="2.6"/>
      <path d="M28 29h8" stroke="#0f172a" stroke-width="3.6"/>
      <path d="M12 27l5 5M41 27l5 5" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
    </svg>`;
  }
  if (id === 'goggle') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <rect x="4" y="27" width="56" height="10" rx="5" fill="#78350f" stroke="#3b1e0a" stroke-width="2"/>
      <circle cx="21" cy="32" r="11" fill="#38bdf8" stroke="#fbbf24" stroke-width="4"/>
      <circle cx="43" cy="32" r="11" fill="#38bdf8" stroke="#fbbf24" stroke-width="4"/>
      <circle cx="17" cy="28" r="3" fill="#fff" opacity="0.8"/><circle cx="39" cy="28" r="3" fill="#fff" opacity="0.8"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <polygon points="20,17 24,26 34,27 26,33 29,43 20,38 11,43 14,33 6,27 16,26" fill="#ec4899" stroke="#3b1e0a" stroke-width="2.4"/>
    <polygon points="44,17 48,26 58,27 50,33 53,43 44,38 35,43 38,33 30,27 40,26" fill="#ec4899" stroke="#3b1e0a" stroke-width="2.4"/>
    <line x1="30" y1="30" x2="34" y2="30" stroke="#fde047" stroke-width="3.5"/>
  </svg>`;
}

// ==================== MOUTH / MULUT ====================
export function mouthSvg(id: MouthId, size = 54): string {
  if (id === 'senyum') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M14 28q18 22 36 0" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
      <path d="M12 24l6 6M52 24l-6 6" stroke="#3b1e0a" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'seringai') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M14 36q18 8 36-10" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
      <path d="M40 28l6 6" stroke="#3b1e0a" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'kaget') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <ellipse cx="32" cy="34" rx="9" ry="11" fill="#fb7185" stroke="#3b1e0a" stroke-width="3.2"/>
      <ellipse cx="30" cy="30" rx="3" ry="2.5" fill="#fff" opacity="0.65"/>
    </svg>`;
  }
  if (id === 'lidah') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M14 28q18 14 36 0" fill="none" stroke="#3b1e0a" stroke-width="3.8" stroke-linecap="round"/>
      <path d="M26 35v10a6 6 0 0 0 12 0V35z" fill="#fb7185" stroke="#3b1e0a" stroke-width="2.6"/>
    </svg>`;
  }
  if (id === 'kucing_w') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M14 30q9 14 18 0q9 14 18 0" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  if (id === 'kumis') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M32 34c-6-10-22-8-24 6 6 2 14 2 24-6 10 8 18 8 24 6-2-14-18-16-24-6z" fill="#451a03" stroke="#1e1b4b" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;
  }
  if (id === 'masker') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M12 22h40v18q-20 14-40 0z" fill="#334155" stroke="#0f172a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M18 30h28M22 38h20" stroke="#94a3b8" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <line x1="20" y1="38" x2="42" y2="26" stroke="#fde68a" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="44" cy="24" r="11" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2.8"/>
    <path d="M39 20a6 6 0 0 1 10 5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`;
}

// ==================== EYES & EARS PREVIEW SVGS ====================
export function eyePreviewSvg(id: EyeStyleId, size = 56): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 68 48">
    ${renderEyesLayer(id, 24, 24, 44, 24)}
  </svg>`;
}

export function earPreviewSvg(id: EarStyleId, color: string, size = 56): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 90 52">
    ${renderEarsLayer(id, color, 45, 44)}
  </svg>`;
}

function renderEyesLayer(style: EyeStyleId, lx: number, ly: number, rx: number, ry: number): string {
  if (style === 'imut') {
    return `<path d="M${lx - 9} ${ly + 3}q9-13 18 0" fill="none" stroke="#3b1e0a" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M${rx - 9} ${ry + 3}q9-13 18 0" fill="none" stroke="#3b1e0a" stroke-width="4.2" stroke-linecap="round"/>`;
  }
  if (style === 'ceria') {
    return `<ellipse cx="${lx}" cy="${ly}" rx="10.5" ry="12.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <ellipse cx="${rx}" cy="${ry}" rx="10.5" ry="12.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <circle cx="${lx + 1}" cy="${ly + 1}" r="5.6" fill="#0f172a"/><circle cx="${rx + 1}" cy="${ry + 1}" r="5.6" fill="#0f172a"/>
      <circle cx="${lx - 1.5}" cy="${ly - 2.5}" r="2.6" fill="#fff"/><circle cx="${rx - 1.5}" cy="${ry - 2.5}" r="2.6" fill="#fff"/>
      <circle cx="${lx + 3}" cy="${ly + 3}" r="1.4" fill="#fde047"/><circle cx="${rx + 3}" cy="${ry + 3}" r="1.4" fill="#fde047"/>`;
  }
  if (style === 'keren') {
    return `<ellipse cx="${lx}" cy="${ly}" rx="10" ry="11.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <ellipse cx="${rx}" cy="${ry}" rx="10" ry="11.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <circle cx="${lx + 2}" cy="${ly + 1}" r="4.6" fill="#0f172a"/><circle cx="${rx + 2}" cy="${ry + 1}" r="4.6" fill="#0f172a"/>
      <path d="M${lx - 9} ${ly - 11}l16 5M${rx + 9} ${ry - 11}l-16 5" stroke="#3b1e0a" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  if (style === 'ngantuk') {
    return `<ellipse cx="${lx}" cy="${ly + 1}" rx="10" ry="10.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <ellipse cx="${rx}" cy="${ry + 1}" rx="10" ry="10.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <circle cx="${lx + 1}" cy="${ly + 3}" r="4.4" fill="#0f172a"/><circle cx="${rx + 1}" cy="${ry + 3}" r="4.4" fill="#0f172a"/>
      <path d="M${lx - 10} ${ly - 1}h20M${rx - 10} ${ry - 1}h20" stroke="#3b1e0a" stroke-width="3.4" stroke-linecap="round"/>`;
  }
  if (style === 'hati') {
    const heart = (cx: number, cy: number) =>
      `<path d="M${cx} ${cy + 5.5}c-6-4-7-9.5-3.5-10.5 2-.5 3.5 1 3.5 2.5 0-1.5 1.5-3 3.5-2.5 3.5 1 2.5 6.5-3.5 10.5z" fill="#ec4899" stroke="#9d174d" stroke-width="1"/>`;
    return `<ellipse cx="${lx}" cy="${ly}" rx="10.5" ry="12.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      <ellipse cx="${rx}" cy="${ry}" rx="10.5" ry="12.5" fill="#fff" stroke="#3b1e0a" stroke-width="2.2"/>
      ${heart(lx + 1, ly + 1)}${heart(rx + 1, ry + 1)}`;
  }
  // Classic huge close-set oval 'besar' eyes with cute raised brows!
  return `<path d="M${lx - 4} ${ly - 15}l5-2M${rx + 4} ${ry - 15}l-5-2" stroke="#3b1e0a" stroke-width="2.8" stroke-linecap="round"/>
    <ellipse cx="${lx}" cy="${ly}" rx="11.2" ry="13.8" fill="#fff" stroke="#3b1e0a" stroke-width="2.4"/>
    <ellipse cx="${rx}" cy="${ry}" rx="11.2" ry="13.8" fill="#fff" stroke="#3b1e0a" stroke-width="2.4"/>
    <ellipse cx="${lx + 2.4}" cy="${ly + 1.4}" rx="4.8" ry="6.2" fill="#1c1109"/>
    <ellipse cx="${rx - 0.8}" cy="${ry + 1.4}" rx="4.8" ry="6.2" fill="#1c1109"/>
    <circle cx="${lx + 0.8}" cy="${ly - 1.8}" r="2.2" fill="#fff"/><circle cx="${rx - 2.2}" cy="${ry - 1.8}" r="2.2" fill="#fff"/>`;
}

function renderEarsLayer(style: EarStyleId, color: string, cx: number, topY: number): string {
  if (style === 'lengkung') {
    return `<path d="M${cx - 12} ${topY}Q${cx - 24} ${topY - 26} ${cx - 38} ${topY - 18}" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
      <path d="M${cx + 12} ${topY}Q${cx + 26} ${topY - 26} ${cx + 40} ${topY - 18}" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
      <circle cx="${cx - 38}" cy="${topY - 18}" r="4.5" fill="${color}" stroke="#3b1e0a" stroke-width="2"/>
      <circle cx="${cx + 40}" cy="${topY - 18}" r="4.5" fill="${color}" stroke="#3b1e0a" stroke-width="2"/>`;
  }
  if (style === 'kelinci') {
    return `<ellipse cx="${cx - 16}" cy="${topY - 22}" rx="8.5" ry="20" transform="rotate(-12 ${cx - 16} ${topY - 22})" fill="${color}" stroke="#3b1e0a" stroke-width="2.6"/>
      <ellipse cx="${cx - 16}" cy="${topY - 22}" rx="4" ry="13" transform="rotate(-12 ${cx - 16} ${topY - 22})" fill="#fbcfe8"/>
      <ellipse cx="${cx + 16}" cy="${topY - 22}" rx="8.5" ry="20" transform="rotate(12 ${cx + 16} ${topY - 22})" fill="${color}" stroke="#3b1e0a" stroke-width="2.6"/>
      <ellipse cx="${cx + 16}" cy="${topY - 22}" rx="4" ry="13" transform="rotate(12 ${cx + 16} ${topY - 22})" fill="#fbcfe8"/>`;
  }
  if (style === 'kucing') {
    return `<polygon points="${cx - 28},${topY + 2} ${cx - 24},${topY - 26} ${cx - 5},${topY - 4}" fill="${color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="${cx - 23},${topY - 3} ${cx - 21},${topY - 18} ${cx - 11},${topY - 5}" fill="#fbcfe8"/>
      <polygon points="${cx + 28},${topY + 2} ${cx + 24},${topY - 26} ${cx + 5},${topY - 4}" fill="${color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="${cx + 23},${topY - 3} ${cx + 21},${topY - 18} ${cx + 11},${topY - 5}" fill="#fbcfe8"/>`;
  }
  if (style === 'tanduk') {
    return `<path d="M${cx - 16} ${topY}Q${cx - 32} ${topY - 14} ${cx - 24} ${topY - 30}Q${cx - 14} ${topY - 16} ${cx - 8} ${topY - 4}z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M${cx + 16} ${topY}Q${cx + 32} ${topY - 14} ${cx + 24} ${topY - 30}Q${cx + 14} ${topY - 16} ${cx + 8} ${topY - 4}z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>`;
  }
  if (style === 'daun') {
    return `<path d="M${cx} ${topY}V${topY - 16}" stroke="#15803d" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="${cx - 12}" cy="${topY - 18}" rx="12" ry="6.5" transform="rotate(-24 ${cx - 12} ${topY - 18})" fill="#4ade80" stroke="#14532d" stroke-width="2.2"/>
      <ellipse cx="${cx + 12}" cy="${topY - 18}" rx="12" ry="6.5" transform="rotate(24 ${cx + 12} ${topY - 18})" fill="#22c55e" stroke="#14532d" stroke-width="2.2"/>`;
  }
  // Classic bent club-shaped chubby ant antennae ('pentol')!
  return `<path d="M${cx - 14} ${topY}L${cx - 22} ${topY - 16}L${cx - 6} ${topY - 26}" fill="none" stroke="#3b1e0a" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${cx - 14} ${topY}L${cx - 22} ${topY - 16}L${cx - 6} ${topY - 26}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="${cx - 5}" cy="${topY - 26}" rx="8.5" ry="5.5" transform="rotate(-22 ${cx - 5} ${topY - 26})" fill="${color}" stroke="#3b1e0a" stroke-width="2.4"/>
    <path d="M${cx + 10} ${topY}L${cx + 2} ${topY - 16}L${cx + 18} ${topY - 26}" fill="none" stroke="#3b1e0a" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${cx + 10} ${topY}L${cx + 2} ${topY - 16}L${cx + 18} ${topY - 26}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="${cx + 19}" cy="${topY - 26}" rx="8.5" ry="5.5" transform="rotate(-22 ${cx + 19} ${topY - 26})" fill="${color}" stroke="#3b1e0a" stroke-width="2.4"/>`;
}

// ==================== CHAT BUBBLE / GELEMBUNG CHAT ====================
export function bubbleSvg(id: BubbleId, size = 54): string {
  const b = BUBBLE_CATALOG[id];
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M12 16h40a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H26l-10 10V46h-4a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6z" fill="${b.bg}" stroke="${b.border}" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="22" cy="31" r="3" fill="${b.border}"/>
    <circle cx="32" cy="31" r="3" fill="${b.border}"/>
    <circle cx="42" cy="31" r="3" fill="${b.border}"/>
  </svg>`;
}

// ==================== ACCESSORY ICONS ====================
export function hatSvg(id: HatId, size = 54): string {
  switch (id) {
    case 'explorer':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M12 42a20 20 0 0 1 40 0z" fill="#fde047" stroke="#3b1e0a" stroke-width="3"/>
        <ellipse cx="32" cy="42" rx="24" ry="5" fill="#f59e0b" stroke="#3b1e0a" stroke-width="2.6"/>
        <circle cx="32" cy="30" r="5" fill="#ffffff" stroke="#3b1e0a" stroke-width="2"/>
      </svg>`;
    case 'bandana':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <rect x="10" y="24" width="44" height="14" rx="6" fill="#e11d48" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M46 31l12 8-4 8-12-10z" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="32" cy="31" r="4" fill="#fde047" stroke="#3b1e0a" stroke-width="1.8"/>
      </svg>`;
    case 'wizard':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <ellipse cx="32" cy="46" rx="25" ry="7" fill="#5b21b6" stroke="#3b1e0a" stroke-width="2.8"/>
        <path d="M16 44L33 8l15 36z" fill="#7c3aed" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="32" cy="28" r="3" fill="#fde047"/><circle cx="39" cy="37" r="2.2" fill="#fef08a"/>
      </svg>`;
    case 'crown':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M10 46L12 18l13 13 7-17 7 17 13-13 2 28z" fill="#fbbf24" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="32" cy="38" r="4.5" fill="#ef4444" stroke="#3b1e0a" stroke-width="2"/>
        <circle cx="20" cy="40" r="3" fill="#0ea5e9"/><circle cx="44" cy="40" r="3" fill="#22c55e"/>
      </svg>`;
    case 'samurai':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M14 44a18 18 0 0 1 36 0z" fill="#1e293b" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M32 24L12 10l8 20M32 24l20-14-8 20" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="32" cy="29" r="4.5" fill="#ef4444" stroke="#3b1e0a" stroke-width="1.8"/>
      </svg>`;
  }
}

export function wingSvg(id: WingId, size = 54): string {
  const def = WING_CATALOG[id];
  if (id === 'none') return `<div style="font-size:24px;opacity:0.45">🚫</div>`;
  if (id === 'angel') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M31 35C18 14 4 12 6 24c1 6 6 8 4 14 3 4 10 4 13 1 3 3 6 1 8-4z" fill="#f8fafc" stroke="#334155" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M33 35c13-21 27-23 25-11-1 6-6 8-4 14-3 4-10 4-13 1-3 3-6 1-8-4z" fill="#f8fafc" stroke="#334155" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M12 24l12 8M15 33l11 3M52 24l-12 8M49 33l-11 3" stroke="#bae6fd" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'fire') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M31 37C19 10 6 14 5 26l6 4-3 9 10 1 2 7c6-1 9-4 11-10z" fill="#f97316" stroke="#7c2d12" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M33 37c12-27 25-23 26-11l-6 4 3 9-10 1-2 7c-6-1-9-4-11-10z" fill="#f97316" stroke="#7c2d12" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M27 32L14 21M37 32l13-11" stroke="#fde047" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'crystal') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <polygon points="31,34 10,12 6,28 16,35 12,46 28,42" fill="#22d3ee" stroke="#083344" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="33,34 54,12 58,28 48,35 52,46 36,42" fill="#67e8f9" stroke="#083344" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="27,34 14,19 17,31" fill="#e0f2fe" opacity="0.8"/>
      <polygon points="37,34 50,19 47,31" fill="#e0f2fe" opacity="0.8"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M31 35C18 8 4 14 9 32c2 6 8 8 11 4-2 8 6 12 11 4z" fill="${def.color}" stroke="#0c4a6e" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M33 35c13-27 27-21 22-3-2 6-8 8-11 4 2 8-6 12-11 4z" fill="${def.color}" stroke="#0c4a6e" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M27 32L14 21M37 32l13-11" stroke="#fff" stroke-width="1.8" opacity="0.85"/>
    <circle cx="17" cy="24" r="2.6" fill="#fef08a"/><circle cx="47" cy="24" r="2.6" fill="#fef08a"/>
  </svg>`;
}

export function petSvg(id: PetId, size = 54): string {
  const def = PET_CATALOG[id];
  if (id === 'none') return `<div style="font-size:24px;opacity:0.45">🚫</div>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <ellipse cx="22" cy="22" rx="10" ry="6" transform="rotate(-35 22 22)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="2"/>
    <ellipse cx="42" cy="22" rx="10" ry="6" transform="rotate(35 42 22)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="32" cy="36" r="15" fill="${def.color}" stroke="#3b1e0a" stroke-width="3"/>
    <circle cx="27" cy="33" r="4" fill="#ffffff"/><circle cx="28" cy="33" r="2" fill="#0f172a"/>
    <circle cx="37" cy="33" r="4" fill="#ffffff"/><circle cx="38" cy="33" r="2" fill="#0f172a"/>
    <path d="M27 42q5 4 10 0" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

// ==================== UPGRADE MATERIALS ====================
export function materialSvg(id: MaterialId, size = 46): string {
  const m = MATERIAL_CATALOG[id];
  if (m.kind === 'stone') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 56 56">
      <polygon points="28,4 49,17 44,45 12,45 7,17" fill="${m.color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="28,8 43,18 28,40 13,18" fill="${m.glow}" opacity="0.65"/>
      <polygon points="28,8 28,40 13,18" fill="#ffffff" opacity="0.3"/>
      <text x="28" y="34" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="17" fill="#3b1e0a">${m.tier}</text>
    </svg>`;
  }
  if (m.kind === 'gem') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 56 56">
      <polygon points="28,5 48,22 28,51 8,22" fill="${m.color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="28,9 41,22 28,45 15,22" fill="${m.glow}" opacity="0.6"/>
      <circle cx="22" cy="20" r="3.2" fill="#ffffff" opacity="0.88"/>
    </svg>`;
  }
  if (m.kind === 'luck') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 56 56">
      <polygon points="28,4 48,14 48,36 28,52 8,36 8,14" fill="${m.color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
      <text x="28" y="29" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="10.5" fill="#fff">HOKI</text>
      <text x="28" y="42" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="12" fill="#fde047">+${Math.round((m.luckBonus ?? 0) * 100)}%</text>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 56 56">
    <path d="M28 5l20 8v15c0 12-9 20-20 24C17 48 8 40 8 28V13z" fill="${m.color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M28 11l13 5v11c0 8-6 14-13 18-7-4-13-10-13-18V16z" fill="${m.glow}" opacity="0.72"/>
    <path d="M28 19v16M21 27h14" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}

// ==================== GLOSSY 3D-SHADED 3/4 BEAN-HEADED CHIBI ANT ====================
export function renderAntHeroSvg(
  p: Pick<
    PlayerProfile,
    'bodyColor' | 'equippedWeapon' | 'equippedArmor' | 'equippedPants' | 'hat' | 'glasses' | 'eyeStyle' | 'earStyle' | 'mouth' | 'wing' | 'pet' | 'weaponLevels' | 'armorLevels'
  >,
  size = 168,
): string {
  const armor = ARMOR_CATALOG[p.equippedArmor] ?? ARMOR_CATALOG.tunik_daun;
  const pants = PANTS_CATALOG[p.equippedPants] ?? PANTS_CATALOG.celana_kain;
  const weapon = WEAPON_CATALOG[p.equippedWeapon] ?? WEAPON_CATALOG.ketapel_kayu;
  const wLv = p.weaponLevels[weapon.id] ?? 0;
  const aLv = p.armorLevels[armor.id] ?? 0;
  const topLv = Math.max(wLv, aLv);
  const aura = getAuraInfo(topLv);
  const petDef = PET_CATALOG[p.pet] ?? PET_CATALOG.none;
  const gradId = `antG_${p.bodyColor.replace('#', '')}_${size}`;

  const hatSvgLayer =
    p.hat === 'crown'
      ? `<path d="M68 48L70 28l11 10 8-16 8 16 11-10 2 20z" fill="#fbbf24" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/><circle cx="89" cy="40" r="3.4" fill="#ef4444" stroke="#3b1e0a" stroke-width="1.4"/>`
      : p.hat === 'wizard'
        ? `<ellipse cx="88" cy="48" rx="34" ry="7.5" fill="#4c1d95" stroke="#2e1065" stroke-width="2.6"/><path d="M65 46L90 10l21 36z" fill="#7c3aed" stroke="#2e1065" stroke-width="2.6" stroke-linejoin="round"/><circle cx="90" cy="27" r="3" fill="#fde047"/>`
        : p.hat === 'bandana'
          ? `<rect x="57" y="42" width="62" height="10" rx="5" fill="#e11d48" stroke="#3b1e0a" stroke-width="2.5"/><path d="M57 47l-14 9 4 8 12-9z" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2"/>`
          : p.hat === 'samurai'
            ? `<path d="M59 48a30 22 0 0 1 60 0z" fill="#1e293b" stroke="#0f172a" stroke-width="2.6"/><path d="M89 28L63 11l10 23M89 28l26-17-10 23" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2" stroke-linejoin="round"/><circle cx="89" cy="34" r="4" fill="#ef4444"/>`
            : ''; // keep cute ears/antennae fully visible for 'explorer' when customizing! Actually show explorer cap cleanly when chosen:

  const glassesLayer =
    p.glasses === 'bulat'
      ? `<circle cx="82" cy="70" r="12" fill="rgba(186,230,253,0.35)" stroke="#78350f" stroke-width="3"/><circle cx="105" cy="70" r="12" fill="rgba(186,230,253,0.35)" stroke="#78350f" stroke-width="3"/>`
      : p.glasses === 'hitam'
        ? `<rect x="70" y="61" width="22" height="16" rx="6" fill="#0f172a" stroke="#334155" stroke-width="2"/><rect x="94" y="61" width="22" height="16" rx="6" fill="#0f172a" stroke="#334155" stroke-width="2"/>`
        : p.glasses === 'goggle'
          ? `<rect x="55" y="64" width="66" height="8" rx="4" fill="#78350f" stroke="#3b1e0a" stroke-width="1.6"/><circle cx="82" cy="70" r="11.5" fill="rgba(56,189,248,0.55)" stroke="#fbbf24" stroke-width="3.2"/><circle cx="105" cy="70" r="11.5" fill="rgba(56,189,248,0.55)" stroke="#fbbf24" stroke-width="3.2"/>`
          : p.glasses === 'bintang'
            ? `<polygon points="82,56 85,65 95,66 87,72 90,81 82,76 74,81 77,72 69,66 79,65" fill="rgba(236,72,153,0.72)" stroke="#3b1e0a" stroke-width="1.8"/><polygon points="105,56 108,65 118,66 110,72 113,81 105,76 97,81 100,72 92,66 102,65" fill="rgba(236,72,153,0.72)" stroke="#3b1e0a" stroke-width="1.8"/>`
            : '';

  const mouthLayer =
    p.mouth === 'seringai'
      ? `<path d="M77 92q16 6 29-7" fill="none" stroke="#3b1e0a" stroke-width="2.8" stroke-linecap="round"/>`
      : p.mouth === 'kaget'
        ? `<ellipse cx="95" cy="91" rx="6.5" ry="7.8" fill="#fb7185" stroke="#3b1e0a" stroke-width="2.4"/>`
        : p.mouth === 'lidah'
          ? `<path d="M76 89q16 12 28-1" fill="none" stroke="#3b1e0a" stroke-width="2.6" stroke-linecap="round"/><path d="M89 93v7a4.5 4.5 0 0 0 9 0v-7z" fill="#fb7185" stroke="#3b1e0a" stroke-width="2"/>`
          : p.mouth === 'kucing_w'
            ? `<path d="M79 90q8 9 14 0q8 9 14 0" fill="none" stroke="#3b1e0a" stroke-width="2.8" stroke-linecap="round"/>`
            : p.mouth === 'kumis'
              ? `<path d="M93 88c-5-6-15-5-17 4 5 1 11 1 17-4 6 5 12 5 17 4-2-9-12-10-17-4z" fill="#451a03" stroke="#1e1b4b" stroke-width="1.6"/>`
              : p.mouth === 'masker'
                ? `<path d="M72 82h40v13q-20 11-40 0z" fill="#334155" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/>`
                : p.mouth === 'permen'
                  ? `<path d="M79 90q12 6 22 0" fill="none" stroke="#3b1e0a" stroke-width="2.4" stroke-linecap="round"/><line x1="99" y1="90" x2="118" y2="95" stroke="#fde68a" stroke-width="3"/><circle cx="120" cy="95.5" r="6" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2"/>`
                  : `<path d="M73 89q18 14 34-2" fill="none" stroke="#3b1e0a" stroke-width="2.8" stroke-linecap="round"/>`;

  return `<svg width="${size}" height="${size}" viewBox="0 0 185 185" aria-label="Karakter Semut">
    <defs>
      <radialGradient id="${gradId}" cx="36%" cy="30%" r="72%">
        <stop offset="0%" stop-color="#fff7ed" stop-opacity="0.72"/>
        <stop offset="30%" stop-color="${p.bodyColor}"/>
        <stop offset="100%" stop-color="#4a1d06" stop-opacity="0.9"/>
      </radialGradient>
    </defs>
    ${topLv >= 3 ? `<circle cx="90" cy="98" r="68" fill="${aura.color}" opacity="0.16"/><circle cx="90" cy="98" r="64" fill="none" stroke="${aura.color}" stroke-width="4" stroke-dasharray="10 6" opacity="0.88"/>` : ''}
    <!-- Glowing oval ground shadow/pad -->
    <ellipse cx="90" cy="164" rx="46" ry="10" fill="rgba(45,25,10,0.28)"/>
    <!-- Companion Pet -->
    ${p.pet !== 'none' ? `<g transform="translate(12,20)">
      <ellipse cx="14" cy="12" rx="8" ry="4.5" transform="rotate(-30 14 12)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="1.6"/>
      <circle cx="20" cy="23" r="12" fill="${petDef.color}" stroke="#3b1e0a" stroke-width="2.4"/>
      <circle cx="23" cy="20" r="3" fill="#fff"/><circle cx="24" cy="20" r="1.5" fill="#0f172a"/>
    </g>` : ''}
    <!-- Articulated Multi-Layer Wings -->
    ${p.wing !== 'none' ? `<g transform="translate(52,82) scale(1.22)">${wingSvg(p.wing, 64)}</g>` : ''}
    <!-- Cute Pointed Striped Abdomen peeking up behind hip -->
    <path d="M84 134C64 148 48 134 50 118c10 2 22 6 34 16z" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M62 123q-2 10 4 17M71 127q-2 9 4 15" fill="none" stroke="rgba(59,30,10,0.35)" stroke-width="2"/>
    <!-- Bent Legs wearing Pants/Celana + BIG Plump Rounded Feet! -->
    <rect x="74" y="138" width="12" height="17" rx="5" fill="${pants.color}" stroke="#3b1e0a" stroke-width="2.5"/>
    <rect x="92" y="138" width="12" height="17" rx="5" fill="${pants.color}" stroke="#3b1e0a" stroke-width="2.5"/>
    <ellipse cx="83" cy="158" rx="14" ry="8.2" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.6"/>
    <ellipse cx="105" cy="156" rx="14" ry="8.2" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.6"/>
    <!-- Armored Zirah / Torso (slim cute waist like classic ant hero!) -->
    <path d="M72 106h34l4 33H68z" fill="${armor.color}" stroke="#3b1e0a" stroke-width="2.8" stroke-linejoin="round"/>
    <ellipse cx="70" cy="110" rx="8.5" ry="6" transform="rotate(-16 70 110)" fill="${armor.color}" stroke="#3b1e0a" stroke-width="2.4"/>
    <ellipse cx="108" cy="110" rx="8.5" ry="6" transform="rotate(16 108 110)" fill="${armor.color}" stroke="#3b1e0a" stroke-width="2.4"/>
    <rect x="70" y="126" width="38" height="7" rx="2.5" fill="${armor.trim}" stroke="#3b1e0a" stroke-width="2"/>
    <!-- Weapon peek on right side (evolves at +6/+9/+12!) -->
    <g transform="translate(106,96) rotate(-14)">${weaponSvg(weapon.id, 48, wLv)}</g>
    <!-- Cute Chubby Bent Arms & Fists posed forward! -->
    <path d="M77 116Q92 128 100 124" fill="none" stroke="#3b1e0a" stroke-width="11" stroke-linecap="round"/>
    <path d="M77 116Q92 128 100 124" fill="none" stroke="${p.bodyColor}" stroke-width="6.5" stroke-linecap="round"/>
    <ellipse cx="104" cy="127" rx="9" ry="7.5" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.5"/>
    <path d="M104 112Q116 122 114 128" fill="none" stroke="#3b1e0a" stroke-width="10" stroke-linecap="round"/>
    <path d="M104 112Q116 122 114 128" fill="none" stroke="${p.bodyColor}" stroke-width="5.8" stroke-linecap="round"/>
    <ellipse cx="116" cy="128" rx="8" ry="7" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.5"/>
    <!-- Customizable Ears / Club Antennae behind/on top of head -->
    ${renderEarsLayer(p.earStyle ?? 'pentol', p.bodyColor, 87, 45)}
    <!-- Big Cute 3/4 Bean-Shaped Glossy Head -->
    <path d="M56 76C54 50 68 42 90 42c24 0 34 12 34 26 6 2 8 10 5 18-4 12-18 22-40 22-22 0-32-12-33-32z" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="3"/>
    <!-- Glossy forehead & cheek specular highlights -->
    <ellipse cx="67" cy="60" rx="6.5" ry="4" transform="rotate(-28 67 60)" fill="#fff" opacity="0.5"/>
    <ellipse cx="63" cy="79" rx="5.5" ry="3.5" fill="#fff" opacity="0.32"/>
    <!-- Hat (only overrides top when non-explorer or show explorer brim cleanly) -->
    ${hatSvgLayer}
    <!-- Customizable Eyes (close-set big glossy oval cartoon eyes!) -->
    ${renderEyesLayer(p.eyeStyle ?? 'besar', 82, 70, 105, 70)}
    <!-- Glasses -->
    ${glassesLayer}
    <!-- Cheek blush -->
    <ellipse cx="69" cy="86" rx="5" ry="3" fill="#fb7185" opacity="0.48"/>
    <ellipse cx="115" cy="84" rx="5" ry="3" fill="#fb7185" opacity="0.48"/>
    <!-- Mouth -->
    ${mouthLayer}
  </svg>`;
}
