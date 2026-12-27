import {
  ARMOR_CATALOG,
  MATERIAL_CATALOG,
  PET_CATALOG,
  WEAPON_CATALOG,
  WING_CATALOG,
  getAuraInfo,
} from '../game/catalog';
import type { ArmorId, HatId, MaterialId, PetId, PlayerProfile, WeaponItemId, WingId } from '../game/types';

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
        <path d="M22 21l6 4M36 20l-4 5" stroke="#78350f" stroke-width="2"/>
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
        <path d="M32 14V7" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
      </svg>`;
    case 'kendi_madu':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <ellipse cx="32" cy="37" rx="18" ry="17" fill="#d97706" stroke="#3b1e0a" stroke-width="3"/>
        <path d="M16 30c6 8 10-2 16 5s10-6 16-2c-1-10-8-16-16-16s-15 6-16 13z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2"/>
        <rect x="21" y="13" width="22" height="8" rx="4" fill="#fef08a" stroke="#3b1e0a" stroke-width="2.6"/>
        <circle cx="25" cy="41" r="3.5" fill="#fde68a" opacity="0.6"/>
        <circle cx="39" cy="43" r="2.2" fill="#ffffff" opacity="0.7"/>
      </svg>`;
    case 'petir_surya':
      return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="20" fill="#fde047" opacity="0.3"/>
        <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="#06b6d4" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M22 10c20 8 20 36 0 44" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="22" y1="10" x2="22" y2="54" stroke="#fef08a" stroke-width="2.4"/>
        <polygon points="14,32 48,27 56,32 48,37" fill="#fde047" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="36" cy="32" r="4" fill="#ffffff"/>
      </svg>`;
  }
}

// ==================== ARMOR / BAJU ILLUSTRATIONS ====================
export function armorSvg(id: ArmorId, size = 58): string {
  const def = ARMOR_CATALOG[id];
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M18 16l8-6h12l8 6 10 9-8 11-5-4v22H21V32l-5 4-8-11z" fill="${def.color}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
    <path d="M25 11l7 8 7-8" fill="none" stroke="${def.trim}" stroke-width="3.5" stroke-linecap="round"/>
    <rect x="21" y="38" width="22" height="6" rx="2" fill="${def.trim}" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="32" cy="41" r="3" fill="#fde047" stroke="#3b1e0a" stroke-width="1.5"/>
    ${id === 'zirah_surya' || id === 'baju_api' ? `<polygon points="32,22 38,29 32,35 26,29" fill="${def.trim}" stroke="#3b1e0a" stroke-width="1.8"/>` : ''}
    ${id === 'tunik_daun' ? `<path d="M32 20v16M25 27l7 4 7-4" fill="none" stroke="#14532d" stroke-width="2" stroke-linecap="round"/>` : ''}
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
  if (id === 'none') return `<div style="font-size:26px;opacity:0.45">🚫</div>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <path d="M30 34C18 14 4 18 10 38c4 10 14 10 20 2z" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M34 34c12-20 26-16 20 4-4 10-14 10-20 2z" fill="${def.color}" stroke="#3b1e0a" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="19" cy="28" r="3" fill="#ffffff" opacity="0.75"/>
    <circle cx="45" cy="28" r="3" fill="#ffffff" opacity="0.75"/>
  </svg>`;
}

export function petSvg(id: PetId, size = 54): string {
  const def = PET_CATALOG[id];
  if (id === 'none') return `<div style="font-size:26px;opacity:0.45">🚫</div>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64">
    <ellipse cx="22" cy="22" rx="10" ry="6" transform="rotate(-35 22 22)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="2"/>
    <ellipse cx="42" cy="22" rx="10" ry="6" transform="rotate(35 42 22)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="32" cy="36" r="15" fill="${def.color}" stroke="#3b1e0a" stroke-width="3"/>
    <circle cx="27" cy="33" r="4" fill="#ffffff"/><circle cx="28" cy="33" r="2" fill="#0f172a"/>
    <circle cx="37" cy="33" r="4" fill="#ffffff"/><circle cx="38" cy="33" r="2" fill="#0f172a"/>
    <path d="M27 42q5 4 10 0" fill="none" stroke="#3b1e0a" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

// ==================== UPGRADE MATERIALS / STONES / GEMS / CHARMS ====================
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

// ==================== LIVE PAPER-DOLL CHIBI ANT ====================
export function renderAntHeroSvg(
  p: Pick<PlayerProfile, 'bodyColor' | 'equippedWeapon' | 'equippedArmor' | 'hat' | 'wing' | 'pet' | 'weaponLevels' | 'armorLevels'>,
  size = 152,
): string {
  const armor = ARMOR_CATALOG[p.equippedArmor] ?? ARMOR_CATALOG.tunik_daun;
  const weapon = WEAPON_CATALOG[p.equippedWeapon] ?? WEAPON_CATALOG.ketapel_kayu;
  const wLv = p.weaponLevels[weapon.id] ?? 0;
  const aLv = p.armorLevels[armor.id] ?? 0;
  const topLv = Math.max(wLv, aLv);
  const aura = getAuraInfo(topLv);
  const wingDef = WING_CATALOG[p.wing] ?? WING_CATALOG.none;
  const petDef = PET_CATALOG[p.pet] ?? PET_CATALOG.none;

  const hatPath =
    p.hat === 'crown'
      ? `<path d="M62 49L64 28l11 10 8-15 8 15 11-10 2 21z" fill="#fbbf24" stroke="#3b1e0a" stroke-width="2.5" stroke-linejoin="round"/>`
      : p.hat === 'wizard'
        ? `<ellipse cx="83" cy="50" rx="28" ry="6" fill="#5b21b6" stroke="#3b1e0a" stroke-width="2.3"/><path d="M64 48L84 14l18 34z" fill="#7c3aed" stroke="#3b1e0a" stroke-width="2.4" stroke-linejoin="round"/>`
        : p.hat === 'bandana'
          ? `<rect x="59" y="46" width="48" height="10" rx="4" fill="#e11d48" stroke="#3b1e0a" stroke-width="2.3"/><path d="M59 51l-12 7 4 7 10-8z" fill="#f43f5e" stroke="#3b1e0a" stroke-width="2"/>`
          : p.hat === 'samurai'
            ? `<path d="M60 50a23 21 0 0 1 46 0z" fill="#1e293b" stroke="#3b1e0a" stroke-width="2.5"/><path d="M83 32L61 17l9 20M83 32l22-15-9 20" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2" stroke-linejoin="round"/>`
            : `<path d="M60 51a23 19 0 0 1 46 0z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.5"/><ellipse cx="83" cy="51" rx="27" ry="5" fill="#f59e0b" stroke="#3b1e0a" stroke-width="2.1"/>`;

  return `<svg width="${size}" height="${size}" viewBox="0 0 170 170" aria-label="Karakter Semut">
    ${topLv >= 3 ? `<circle cx="84" cy="90" r="64" fill="${aura.color}" opacity="0.18"/><circle cx="84" cy="90" r="58" fill="none" stroke="${aura.color}" stroke-width="4" stroke-dasharray="10 6" opacity="0.85"/>` : ''}
    <!-- Shadow -->
    <ellipse cx="84" cy="146" rx="42" ry="9" fill="rgba(45,25,10,0.28)"/>
    <!-- Companion Pet -->
    ${p.pet !== 'none' ? `<g transform="translate(18,28)">
      <ellipse cx="14" cy="14" rx="8" ry="4.5" transform="rotate(-30 14 14)" fill="#e0f2fe" stroke="#3b1e0a" stroke-width="1.6"/>
      <circle cx="19" cy="24" r="11" fill="${petDef.color}" stroke="#3b1e0a" stroke-width="2.4"/>
      <circle cx="22" cy="21" r="2.8" fill="#fff"/><circle cx="23" cy="21" r="1.4" fill="#0f172a"/>
    </g>` : ''}
    <!-- Wings -->
    ${p.wing !== 'none' ? `<path d="M68 95C42 66 26 78 40 108c6 12 20 8 28-4z" fill="${wingDef.color}" stroke="#3b1e0a" stroke-width="2.6" opacity="0.92"/>` : ''}
    <!-- Legs -->
    <path d="M72 126l-6 18M84 128l0 17M96 126l7 18" stroke="#3b1e0a" stroke-width="5.5" stroke-linecap="round"/>
    <!-- Ant Abdomen -->
    <ellipse cx="58" cy="108" rx="18" ry="15" transform="rotate(-14 58 108)" fill="${p.bodyColor}" stroke="#3b1e0a" stroke-width="3"/>
    <!-- Armor / Baju Torso -->
    <path d="M64 88h36l6 38H60z" fill="${armor.color}" stroke="#3b1e0a" stroke-width="3" stroke-linejoin="round"/>
    <rect x="61" y="109" width="42" height="7" rx="3" fill="${armor.trim}" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="82" cy="112.5" r="3.4" fill="#fde047" stroke="#3b1e0a" stroke-width="1.5"/>
    <!-- Equipped Weapon mini badge on side -->
    <g transform="translate(104,76) rotate(-8)">
      <circle cx="22" cy="26" r="20" fill="${weapon.color}" stroke="#3b1e0a" stroke-width="2.8"/>
      <circle cx="22" cy="26" r="13" fill="${weapon.accent}" opacity="0.88"/>
      <path d="M12 26h20M22 16v20" stroke="#3b1e0a" stroke-width="2.5" opacity="0.4"/>
    </g>
    <!-- Head -->
    <circle cx="83" cy="64" r="25" fill="${p.bodyColor}" stroke="#3b1e0a" stroke-width="3"/>
    <!-- Antennae -->
    <path d="M75 42Q68 25 58 28M92 42Q100 24 111 28" fill="none" stroke="#3b1e0a" stroke-width="3" stroke-linecap="round"/>
    <!-- Hat -->
    ${hatPath}
    <!-- Glossy Expressive Eyes & Smile -->
    <ellipse cx="78" cy="66" rx="7" ry="8.2" fill="#ffffff" stroke="#3b1e0a" stroke-width="2"/>
    <ellipse cx="95" cy="66" rx="7" ry="8.2" fill="#ffffff" stroke="#3b1e0a" stroke-width="2"/>
    <circle cx="80" cy="67" r="3.6" fill="#0f172a"/><circle cx="78.5" cy="64.5" r="1.5" fill="#fff"/>
    <circle cx="97" cy="67" r="3.6" fill="#0f172a"/><circle cx="95.5" cy="64.5" r="1.5" fill="#fff"/>
    <ellipse cx="69" cy="74" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.55"/>
    <ellipse cx="101" cy="74" rx="4.5" ry="2.6" fill="#fb7185" opacity="0.55"/>
    <path d="M81 77q6 5 12 0" fill="none" stroke="#3b1e0a" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}
