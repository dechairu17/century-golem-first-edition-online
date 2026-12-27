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
} from '../game/catalog';
import type {
  ArmorId,
  BubbleId,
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

// ==================== WEAPON ILLUSTRATIONS ====================
export function weaponSvg(id: WeaponItemId, size = 60): string {
  switch (id) {
    case 'ketapel_kayu':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <rect x="10" y="25" width="38" height="14" rx="6" transform="rotate(-18 30 32)" fill="#92400e" stroke="#3b1e0a" stroke-width="3"/>
        <rect x="40" y="18" width="10" height="20" rx="3" transform="rotate(-18 45 28)" fill="#fbbf24" stroke="#3b1e0a" stroke-width="2.6"/>
        <path d="M16 44l10-12 6 8-6 12z" fill="#78350f" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="28" cy="30" r="3" fill="#fde68a"/>
      </svg>`;
    case 'biji_ek':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <ellipse cx="32" cy="36" rx="18" ry="16" fill="#92400e" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M12 28c4-12 36-12 40 0-8 5-32 5-40 0z" fill="#d97706" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M32 18V9" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
        <circle cx="26" cy="38" r="3.5" fill="#fde68a" opacity="0.55"/>
      </svg>`;
    case 'bom_semangka':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <ellipse cx="32" cy="34" rx="20" ry="18" fill="#16a34a" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M24 17c-5 10-5 24 0 34M32 16c-2 11-2 25 0 36M40 17c5 10 5 24 0 34" fill="none" stroke="#14532d" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M34 16c4-6 10-6 12-2" fill="none" stroke="#4d7c0f" stroke-width="3.5" stroke-linecap="round"/>
        <ellipse cx="25" cy="27" rx="5" ry="3" transform="rotate(-24 25 27)" fill="#bbf7d0" opacity="0.7"/>
      </svg>`;
    case 'granat_nanas':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M32 22L22 9l10 5 4-8 2 10 10-5-10 12z" fill="#16a34a" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
        <ellipse cx="32" cy="39" rx="16" ry="17" fill="#f59e0b" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M20 31l24 16M20 47l24-16M32 23v32" stroke="#b45309" stroke-width="2" opacity="0.7"/>
        <ellipse cx="26" cy="34" rx="4" ry="2.6" transform="rotate(-25 26 34)" fill="#fef08a" opacity="0.75"/>
      </svg>`;
    case 'meriam_cabai':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M12 42c6-20 28-28 40-18 4 8-12 24-30 26-6 0-11-3-10-8z" fill="#dc2626" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M49 24c4-6 8-7 10-4" fill="none" stroke="#16a34a" stroke-width="4" stroke-linecap="round"/>
        <path d="M14 42l-6-4 5 8-3 5 8-3z" fill="#fde047" stroke="#f97316" stroke-width="1.5"/>
        <ellipse cx="31" cy="29" rx="7" ry="2.5" transform="rotate(-25 31 29)" fill="#fecaca" opacity="0.75"/>
      </svg>`;
    case 'lontar_durian':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <path d="M32 9l5 9 10-4-2 10 10 4-8 8 6 9-11 2-2 10-8-7-8 7-2-10-11-2 6-9-8-8 10-4-2-10 10 4z" fill="#84cc16" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="32" cy="34" r="14" fill="#a3e635" stroke="#3f6212" stroke-width="2"/>
        <circle cx="27" cy="29" r="3" fill="#fef08a" opacity="0.8"/>
      </svg>`;
    case 'kendi_madu':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <ellipse cx="32" cy="37" rx="18" ry="17" fill="#d97706" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M16 30c6 8 10-2 16 5s10-6 16-2c-1-10-8-16-16-16s-15 6-16 13z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2"/>
        <rect x="21" y="13" width="22" height="8" rx="4" fill="#fef08a" stroke="#3b1e0a" stroke-width="2.6"/>
        <circle cx="25" cy="41" r="3.5" fill="#fde68a" opacity="0.6"/>
      </svg>`;
    case 'petir_surya':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="20" fill="#fde047" opacity="0.3"/>
        <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="#06b6d4" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="22" y1="10" x2="22" y2="54" stroke="#fef08a" stroke-width="2.4"/>
        <polygon points="14,32 48,27 56,32 48,37" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
      </svg>`;
  }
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
      <path d="M16 28q16 22 32 0" fill="#fb7185" stroke="#3b1e0a" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M22 30h20" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'seringai') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
      <path d="M14 36q18 8 36-10" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
      <path d="M40 28l6 6" stroke="#3b1e0a" stroke-width="3" stroke-linecap="round"/>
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
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M30 34C18 14 4 18 10 38c4 10 14 10 20 2z" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M34 34c12-20 26-16 20 4-4 10-14 10-20 2z" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="19" cy="28" r="3" fill="#ffffff" opacity="0.75"/>
    <circle cx="45" cy="28" r="3" fill="#ffffff" opacity="0.75"/>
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

// ==================== GLOSSY 3D-SHADED BIPEDAL ANT WARRIOR ====================
export function renderAntHeroSvg(
  p: Pick<
    PlayerProfile,
    'bodyColor' | 'equippedWeapon' | 'equippedArmor' | 'equippedPants' | 'hat' | 'glasses' | 'mouth' | 'wing' | 'pet' | 'weaponLevels' | 'armorLevels'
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
  const wingDef = WING_CATALOG[p.wing] ?? WING_CATALOG.none;
  const petDef = PET_CATALOG[p.pet] ?? PET_CATALOG.none;
  const gradId = `antG_${p.bodyColor.replace('#', '')}_${size}`;

  const hatSvgLayer =
    p.hat === 'crown'
      ? `<path d="M68 50L70 28l11 10 8-16 8 16 11-10 2 22z" fill="#fbbf24" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/><circle cx="89" cy="42" r="3.4" fill="#ef4444" stroke="#3b1e0a" stroke-width="1.4"/>`
      : p.hat === 'wizard'
        ? `<ellipse cx="89" cy="52" rx="33" ry="7.5" fill="#4c1d95" stroke="#2e1065" stroke-width="2.6"/><path d="M66 50L91 12l21 38z" fill="#7c3aed" stroke="#2e1065" stroke-width="2.6" stroke-linejoin="round"/><circle cx="90" cy="30" r="3" fill="#fde047"/>`
        : p.hat === 'bandana'
          ? `<rect x="61" y="45" width="56" height="11" rx="5" fill="#e11d48" stroke="#3b1e0a" stroke-width="2.5"/><path d="M61 51l-15 9 5 9 12-10z" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2.2"/>`
          : p.hat === 'samurai'
            ? `<path d="M62 52a27 24 0 0 1 54 0z" fill="#1e293b" stroke="#0f172a" stroke-width="2.6"/><path d="M89 30L64 13l10 23M89 30l25-17-10 23" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2" stroke-linejoin="round"/><circle cx="89" cy="36" r="4" fill="#ef4444"/>`
            : `<path d="M62 52a27 21 0 0 1 54 0z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.6"/><ellipse cx="89" cy="52" rx="31" ry="5.8" fill="#f59e0b" stroke="#3b1e0a" stroke-width="2.2"/>`;

  const glassesLayer =
    p.glasses === 'bulat'
      ? `<circle cx="79" cy="69" r="9.5" fill="rgba(186,230,253,0.45)" stroke="#78350f" stroke-width="3"/><circle cx="101" cy="69" r="9.5" fill="rgba(186,230,253,0.45)" stroke="#78350f" stroke-width="3"/><line x1="88.5" y1="69" x2="91.5" y2="69" stroke="#78350f" stroke-width="3"/>`
      : p.glasses === 'hitam'
        ? `<rect x="69" y="61" width="19" height="14" rx="5" fill="#0f172a" stroke="#334155" stroke-width="2"/><rect x="92" y="61" width="19" height="14" rx="5" fill="#0f172a" stroke="#334155" stroke-width="2"/><line x1="88" y1="67" x2="92" y2="67" stroke="#0f172a" stroke-width="3"/>`
        : p.glasses === 'goggle'
          ? `<rect x="60" y="63" width="58" height="8" rx="4" fill="#78350f" stroke="#3b1e0a" stroke-width="1.6"/><circle cx="79" cy="68" r="10" fill="rgba(56,189,248,0.65)" stroke="#fbbf24" stroke-width="3.4"/><circle cx="101" cy="68" r="10" fill="rgba(56,189,248,0.65)" stroke="#fbbf24" stroke-width="3.4"/>`
          : p.glasses === 'bintang'
            ? `<polygon points="79,57 82,65 90,66 84,71 86,79 79,75 72,79 74,71 68,66 76,65" fill="rgba(236,72,153,0.75)" stroke="#3b1e0a" stroke-width="1.8"/><polygon points="101,57 104,65 112,66 106,71 108,79 101,75 94,79 96,71 90,66 98,65" fill="rgba(236,72,153,0.75)" stroke="#3b1e0a" stroke-width="1.8"/>`
            : '';

  const mouthLayer =
    p.mouth === 'seringai'
      ? `<path d="M81 84q10 6 19-6" fill="none" stroke="#3b1e0a" stroke-width="2.6" stroke-linecap="round"/>`
      : p.mouth === 'kumis'
        ? `<path d="M90 83c-5-6-15-5-17 4 5 1 11 1 17-4 6 5 12 5 17 4-2-9-12-10-17-4z" fill="#451a03" stroke="#1e1b4b" stroke-width="1.6"/>`
        : p.mouth === 'masker'
          ? `<path d="M73 78h34v13q-17 10-34 0z" fill="#334155" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/><path d="M78 84h24" stroke="#94a3b8" stroke-width="1.8"/>`
          : p.mouth === 'permen'
            ? `<path d="M83 84q7 4 14 0" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/><line x1="94" y1="84" x2="112" y2="90" stroke="#fde68a" stroke-width="3"/><circle cx="114" cy="91" r="6" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2"/>`
            : `<path d="M82 82q8 9 16 0" fill="#fb7185" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>`;

  return `<svg width="${size}" height="${size}" viewBox="0 0 185 185" aria-label="Karakter Semut">
    <defs>
      <radialGradient id="${gradId}" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#fff7ed" stop-opacity="0.72"/>
        <stop offset="32%" stop-color="${p.bodyColor}"/>
        <stop offset="100%" stop-color="#451a03" stop-opacity="0.92"/>
      </radialGradient>
    </defs>
    ${topLv >= 3 ? `<circle cx="90" cy="96" r="68" fill="${aura.color}" opacity="0.16"/><circle cx="90" cy="96" r="64" fill="none" stroke="${aura.color}" stroke-width="4" stroke-dasharray="10 6" opacity="0.88"/>` : ''}
    <!-- Ground shadow -->
    <ellipse cx="90" cy="164" rx="46" ry="10" fill="rgba(45,25,10,0.3)"/>
    <!-- Companion Pet -->
    ${p.pet !== 'none' ? `<g transform="translate(14,22)">
      <ellipse cx="14" cy="12" rx="8" ry="4.5" transform="rotate(-30 14 12)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="1.6"/>
      <circle cx="20" cy="23" r="12" fill="${petDef.color}" stroke="#3b1e0a" stroke-width="2.4"/>
      <circle cx="23" cy="20" r="3" fill="#fff"/><circle cx="24" cy="20" r="1.5" fill="#0f172a"/>
    </g>` : ''}
    <!-- Back Wings -->
    ${p.wing !== 'none' ? `<path d="M72 104C42 72 22 86 38 118c7 14 24 8 34-6z" fill="${wingDef.color}" stroke="#3b1e0a" stroke-width="2.6" opacity="0.94"/><path d="M108 104c30-32 50-18 34 14-7 14-24 8-34-6z" fill="${wingDef.color}" stroke="#3b1e0a" stroke-width="2.6" opacity="0.94"/>` : ''}
    <!-- Glossy Striped Ant Abdomen peeking behind waist -->
    <ellipse cx="60" cy="123" rx="19" ry="15" transform="rotate(-18 60 123)" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.8"/>
    <path d="M51 112q6 10 2 22M60 110q6 10 2 24" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2.5"/>
    <!-- Left Arm (behind body side) -->
    <path d="M68 104Q53 114 58 128" fill="none" stroke="#3b1e0a" stroke-width="10" stroke-linecap="round"/>
    <path d="M68 104Q53 114 58 128" fill="none" stroke="${p.bodyColor}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="59" cy="130" r="7" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.4"/>
    <!-- Real Bipedal Legs wearing Pants/Celana + Boots! -->
    <rect x="72" y="132" width="14" height="24" rx="5" fill="${pants.color}" stroke="#3b1e0a" stroke-width="2.6"/>
    <rect x="92" y="132" width="14" height="24" rx="5" fill="${pants.color}" stroke="#3b1e0a" stroke-width="2.6"/>
    <rect x="72" y="138" width="14" height="5" fill="${pants.trim}" opacity="0.85"/>
    <rect x="92" y="138" width="14" height="5" fill="${pants.trim}" opacity="0.85"/>
    <ellipse cx="77" cy="158" rx="11" ry="6.5" fill="#3b1e0a" stroke="#1e1b4b" stroke-width="1.5"/>
    <ellipse cx="101" cy="158" rx="11" ry="6.5" fill="#3b1e0a" stroke="#1e1b4b" stroke-width="1.5"/>
    <ellipse cx="75" cy="156" rx="4" ry="2" fill="#94a3b8" opacity="0.6"/>
    <ellipse cx="99" cy="156" rx="4" ry="2" fill="#94a3b8" opacity="0.6"/>
    <!-- Armored Zirah / Baju Torso + Shoulder Pauldrons -->
    <path d="M67 98h44l5 37H62z" fill="${armor.color}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="66" cy="102" rx="10" ry="7.5" transform="rotate(-18 66 102)" fill="${armor.color}" stroke="#3b1e0a" stroke-width="2.6"/>
    <ellipse cx="112" cy="102" rx="10" ry="7.5" transform="rotate(18 112 102)" fill="${armor.color}" stroke="#3b1e0a" stroke-width="2.6"/>
    <polygon points="89,102 95,109 89,116 83,109" fill="${armor.trim}" stroke="#3b1e0a" stroke-width="1.8"/>
    <rect x="64" y="122" width="50" height="8" rx="3" fill="${armor.trim}" stroke="#3b1e0a" stroke-width="2.2"/>
    <circle cx="89" cy="126" r="4" fill="#fde047" stroke="#3b1e0a" stroke-width="1.6"/>
    <!-- Right Arm holding Equipped Weapon in Hand! -->
    <path d="M111 105Q126 112 128 122" fill="none" stroke="#3b1e0a" stroke-width="10" stroke-linecap="round"/>
    <path d="M111 105Q126 112 128 122" fill="none" stroke="${p.bodyColor}" stroke-width="6" stroke-linecap="round"/>
    <g transform="translate(115,92) rotate(-14)">
      <rect x="4" y="14" width="38" height="14" rx="6" fill="${weapon.color}" stroke="#3b1e0a" stroke-width="2.8"/>
      <rect x="33" y="11" width="11" height="20" rx="4" fill="${weapon.accent}" stroke="#3b1e0a" stroke-width="2.4"/>
      <ellipse cx="18" cy="18" rx="6" ry="2.2" fill="#fff" opacity="0.45"/>
    </g>
    <circle cx="127" cy="122" r="7" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="2.4"/>
    <!-- Glossy Sculpted Head + Twin Curved Antennae -->
    <path d="M79 44Q71 21 57 25" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
    <path d="M99 44Q107 20 121 25" fill="none" stroke="#3b1e0a" stroke-width="4" stroke-linecap="round"/>
    <circle cx="57" cy="25" r="4.5" fill="${p.bodyColor}" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="121" cy="25" r="4.5" fill="${p.bodyColor}" stroke="#3b1e0a" stroke-width="2"/>
    <ellipse cx="89" cy="68" rx="30" ry="27" fill="url(#${gradId})" stroke="#3b1e0a" stroke-width="3"/>
    <ellipse cx="77" cy="53" rx="9" ry="5" transform="rotate(-24 77 53)" fill="#fff" opacity="0.45"/>
    <!-- Hat -->
    ${hatSvgLayer}
    <!-- Expressive Eyes -->
    <ellipse cx="79" cy="69" rx="8.2" ry="9.5" fill="#fff" stroke="#3b1e0a" stroke-width="2"/>
    <ellipse cx="101" cy="69" rx="8.2" ry="9.5" fill="#fff" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="81" cy="70" r="4.2" fill="#0f172a"/><circle cx="79" cy="67" r="1.8" fill="#fff"/>
    <circle cx="103" cy="70" r="4.2" fill="#0f172a"/><circle cx="101" cy="67" r="1.8" fill="#fff"/>
    <ellipse cx="67" cy="78" rx="5" ry="3" fill="#fb7185" opacity="0.55"/>
    <ellipse cx="111" cy="78" rx="5" ry="3" fill="#fb7185" opacity="0.55"/>
    <!-- Glasses & Mouth -->
    ${glassesLayer}
    ${mouthLayer}
  </svg>`;
}
