import type { AntState, BossKind, WeaponId, WeaponItemId, WingId } from '../game/types';
import { WEAPONS } from '../game/physics';
import { FRUIT_WEAPON_IDS, getWeaponEvolution } from '../game/catalog';

export interface RenderProjectileLike {
  x: number;
  y: number;
  vx: number;
  vy: number;
  weapon: WeaponId;
  weaponItem?: WeaponItemId;
  bossKind?: BossKind;
  isTeleport: boolean;
  isNuke?: boolean;
  isSub: boolean;
  isPow: boolean;
  isPetOrb: boolean;
  age: number;
  trail: Array<{ x: number; y: number }>;
}

export interface BurstTheme {
  colors: string[];
  ringColor: string;
  count: number;
  gravity: number;
  sizeMin: number;
  sizeMax: number;
  shape: 'dot' | 'petal' | 'spark' | 'seed';
}

export function bossEmoji(kind: BossKind | undefined): string {
  if (kind === 'butterfly') return '🦋';
  if (kind === 'sage') return '🌀';
  if (kind === 'demon') return '👹';
  return '👑';
}

export function getTrailRgba(p: RenderProjectileLike, alpha: number): string {
  if (p.isTeleport) return `rgba(125,211,252,${alpha * 0.78})`;
  if (p.isNuke) return `rgba(239,68,68,${alpha * 0.94})`;
  if (p.isPetOrb) return `rgba(56,189,248,${alpha * 0.8})`;
  if (p.isPow) return `rgba(253,224,71,${alpha * 0.92})`;
  if (p.bossKind === 'butterfly') return `rgba(244,114,182,${alpha * 0.88})`;
  if (p.bossKind === 'sage') return `rgba(45,212,191,${alpha * 0.85})`;
  if (p.bossKind === 'demon') return `rgba(249,115,22,${alpha * 0.88})`;
  switch (p.weaponItem) {
    case 'bom_semangka': return `rgba(251,113,133,${alpha * 0.78})`;
    case 'semangka_emas': return `rgba(250,204,21,${alpha * 0.9})`;
    case 'apel_es': return `rgba(125,211,252,${alpha * 0.88})`;
    case 'roket_bambu': return `rgba(249,115,22,${alpha * 0.82})`;
    case 'naga_kristal': return `rgba(192,132,252,${alpha * 0.92})`;
    case 'granat_nanas': return `rgba(250,204,21,${alpha * 0.82})`;
    case 'meriam_cabai': return `rgba(249,115,22,${alpha * 0.9})`;
    case 'lontar_durian': return `rgba(163,230,53,${alpha * 0.82})`;
    case 'kendi_madu': return `rgba(250,204,21,${alpha * 0.88})`;
    case 'petir_surya': return `rgba(34,211,238,${alpha * 0.92})`;
    case 'biji_ek': return `rgba(217,119,6,${alpha * 0.76})`;
    default: return `rgba(255,248,220,${alpha * 0.72})`;
  }
}

export function getBurstTheme(p: RenderProjectileLike): BurstTheme {
  if (p.isNuke) {
    return { colors: ['#fef08a', '#f97316', '#dc2626', '#450a0a'], ringColor: '#fde047', count: 64, gravity: 150, sizeMin: 5.5, sizeMax: 12, shape: 'spark' };
  }
  if (p.isPetOrb) {
    return { colors: ['#38bdf8', '#e0f2fe', '#fde047'], ringColor: '#38bdf8', count: 16, gravity: 220, sizeMin: 3, sizeMax: 5.5, shape: 'spark' };
  }
  if (p.bossKind === 'butterfly') {
    return { colors: ['#ec4899', '#f9a8d4', '#fde047', '#c084fc'], ringColor: '#f472b6', count: p.isPow ? 42 : 26, gravity: 85, sizeMin: 4.5, sizeMax: 8.5, shape: 'petal' };
  }
  if (p.bossKind === 'sage') {
    return { colors: ['#14b8a6', '#99f6e4', '#fde047', '#38bdf8'], ringColor: '#2dd4bf', count: p.isPow ? 42 : 28, gravity: 130, sizeMin: 3.5, sizeMax: 7, shape: 'spark' };
  }
  if (p.bossKind === 'demon') {
    return { colors: ['#dc2626', '#f97316', '#fde047', '#581c87'], ringColor: '#ef4444', count: p.isPow ? 48 : 30, gravity: 260, sizeMin: 4, sizeMax: 9, shape: 'spark' };
  }
  switch (p.weaponItem) {
    case 'bom_semangka':
      return { colors: ['#f43f5e', '#16a34a', '#1e293b', '#fda4af'], ringColor: '#fb7185', count: p.isPow ? 44 : 28, gravity: 320, sizeMin: 3.5, sizeMax: 7.5, shape: 'seed' };
    case 'semangka_emas':
      return { colors: ['#fde047', '#f43f5e', '#f59e0b', '#fef9c3'], ringColor: '#fde047', count: p.isPow ? 50 : 34, gravity: 280, sizeMin: 4, sizeMax: 8, shape: 'seed' };
    case 'apel_es':
      return { colors: ['#38bdf8', '#e0f2fe', '#0284c7', '#ffffff'], ringColor: '#7dd3fc', count: p.isPow ? 44 : 28, gravity: 180, sizeMin: 3.5, sizeMax: 7.5, shape: 'spark' };
    case 'roket_bambu':
      return { colors: ['#f97316', '#84cc16', '#fde047', '#dc2626'], ringColor: '#f97316', count: p.isPow ? 40 : 26, gravity: 240, sizeMin: 3.5, sizeMax: 7, shape: 'spark' };
    case 'naga_kristal':
      return { colors: ['#a855f7', '#fde047', '#ec4899', '#38bdf8'], ringColor: '#c084fc', count: p.isPow ? 54 : 36, gravity: 120, sizeMin: 4, sizeMax: 9, shape: 'spark' };
    case 'granat_nanas':
      return { colors: ['#f59e0b', '#fde047', '#22c55e', '#fef08a'], ringColor: '#facc15', count: p.isPow ? 40 : 26, gravity: 290, sizeMin: 3.5, sizeMax: 7, shape: 'spark' };
    case 'meriam_cabai':
      return { colors: ['#dc2626', '#f97316', '#fde047', '#fff7ed'], ringColor: '#f97316', count: p.isPow ? 44 : 28, gravity: 190, sizeMin: 4, sizeMax: 8.5, shape: 'spark' };
    case 'lontar_durian':
      return { colors: ['#84cc16', '#facc15', '#fef08a', '#365314'], ringColor: '#a3e635', count: p.isPow ? 42 : 26, gravity: 310, sizeMin: 4, sizeMax: 7.5, shape: 'seed' };
    case 'kendi_madu':
      return { colors: ['#eab308', '#fde047', '#fef9c3', '#d97706'], ringColor: '#facc15', count: p.isPow ? 40 : 24, gravity: 250, sizeMin: 4, sizeMax: 8, shape: 'dot' };
    case 'petir_surya':
      return { colors: ['#06b6d4', '#fde047', '#ffffff', '#38bdf8'], ringColor: '#22d3ee', count: p.isPow ? 48 : 30, gravity: 110, sizeMin: 3.5, sizeMax: 7.5, shape: 'spark' };
    case 'biji_ek':
      return { colors: ['#b45309', '#f59e0b', '#fde68a', '#78350f'], ringColor: '#d97706', count: p.isPow ? 38 : 22, gravity: 340, sizeMin: 3.5, sizeMax: 7, shape: 'dot' };
    default:
      return { colors: ['#f59e0b', '#fde047', '#d6d3d1', '#78350f'], ringColor: WEAPONS[p.weapon].color, count: p.isPow ? 38 : 22, gravity: 320, sizeMin: 3.2, sizeMax: 6.5, shape: 'dot' };
  }
}

export function drawParachute(ctx: CanvasRenderingContext2D, a: AntState, nowSec: number) {
  const sway = Math.sin(nowSec * 3.1 + a.seatIndex * 1.7) * 0.14;
  const canopyMain = a.team === 0 ? '#ec4899' : '#0ea5e9';
  const canopyAlt = '#fef9c3';
  ctx.save();
  ctx.translate(a.x, a.y - 26);
  ctx.rotate(sway);

  // Suspension cords
  ctx.strokeStyle = 'rgba(59, 30, 10, 0.85)';
  ctx.lineWidth = 1.6;
  for (const hx of [-26, -10, 10, 26]) {
    ctx.beginPath();
    ctx.moveTo(hx, -34);
    ctx.lineTo(0, 0);
    ctx.stroke();
  }

  // Striped dome canopy
  ctx.beginPath();
  ctx.arc(0, -34, 29, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = canopyMain;
  ctx.fill();
  ctx.strokeStyle = '#3b1e0a';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Cream center stripe
  ctx.beginPath();
  ctx.ellipse(0, -34, 10, 28, 0, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = canopyAlt;
  ctx.fill();
  ctx.strokeStyle = 'rgba(59,30,10,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Scalloped bottom rim
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.arc(i * 11, -34, 5.5, 0, Math.PI);
  }
  ctx.fill();
  ctx.restore();
}

export function drawCustomProjectile(ctx: CanvasRenderingContext2D, p: RenderProjectileLike, nowSec: number) {
  // Trail
  for (let i = 0; i < p.trail.length; i++) {
    const t = p.trail[i];
    const alpha = (i + 1) / p.trail.length;
    ctx.fillStyle = getTrailRgba(p, alpha);
    const r = (p.isPow ? 4.5 : p.bossKind ? 3.4 : 2.2) + alpha * (p.isPow ? 7 : p.bossKind ? 5.8 : 4.6);
    ctx.beginPath();
    if (p.bossKind === 'butterfly' && i % 3 === 0) {
      ctx.ellipse(t.x, t.y, r * 1.15, r * 0.55, p.age * 5 + i, 0, Math.PI * 2);
    } else {
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  const rot = Math.atan2(p.vy, p.vx);
  const spin = nowSec * 9;

  if (p.isTeleport) {
    ctx.rotate(rot);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-10, -8.5); ctx.lineTo(-5, 0); ctx.lineTo(-10, 8.5);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (p.isNuke) {
    ctx.rotate(rot);
    ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 16;
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.moveTo(-22, -7); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.lineTo(-22, 7); ctx.lineTo(-15, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1f2937'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(-8, -9, 24, 18, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.fillRect(6, -8, 6, 16);
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-1, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (p.isPetOrb) {
    const pulse = 1 + Math.sin(nowSec * 18) * 0.16;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-2, -2, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (p.bossKind === 'butterfly') {
    // Glowing flapping energy butterfly orb!
    const flap = Math.sin(nowSec * 24) * 0.45;
    ctx.rotate(rot);
    ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 12;
    ctx.fillStyle = p.isPow ? '#fde047' : '#f472b6';
    ctx.strokeStyle = '#831843'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(-2, -7 + flap * 5, 10, 6, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-2, 7 - flap * 5, 10, 6, 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath(); ctx.ellipse(1, 0, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  } else if (p.bossKind === 'sage') {
    // Swirling jade-cyan wind rune vortex!
    ctx.rotate(spin);
    ctx.shadowColor = '#2dd4bf'; ctx.shadowBlur = 12;
    ctx.strokeStyle = p.isPow ? '#fde047' : '#5eead4'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(0, 0, p.isPow ? 13 : 10, 0, Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, p.isPow ? 8.5 : 6.2, Math.PI * 0.4, Math.PI * 1.9); ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  } else if (p.bossKind === 'demon') {
    // Blazing crimson-purple demon meteor!
    ctx.rotate(rot);
    ctx.shadowColor = '#ef4444'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(0, -11); ctx.lineTo(0, 11); ctx.lineTo(-20, 6); ctx.lineTo(-14, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.isPow ? '#fef08a' : '#7f1d1d';
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, p.isPow ? 12 : 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(3, -3, 2.2, 0, Math.PI * 2); ctx.arc(3, 3, 2.2, 0, Math.PI * 2); ctx.fill();
  } else {
    // Weapon-specific projectiles!
    const sz = p.isSub ? 0.72 : p.isPow ? 1.28 : 1;
    ctx.scale(sz, sz);
    switch (p.weaponItem) {
      case 'bom_semangka': {
        ctx.rotate(spin * 0.8);
        ctx.fillStyle = '#15803d'; ctx.strokeStyle = '#052e16'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-7, -5); ctx.quadraticCurveTo(0, -8, 7, -5); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(-7, 5); ctx.quadraticCurveTo(0, 8, 7, 5); ctx.stroke();
        break;
      }
      case 'granat_nanas': {
        ctx.rotate(spin * 0.7);
        ctx.fillStyle = '#16a34a'; ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(0, -16); ctx.lineTo(4, -8); ctx.moveTo(-7, -7); ctx.lineTo(-4, -14); ctx.lineTo(0, -8); ctx.moveTo(7, -7); ctx.lineTo(4, -14); ctx.lineTo(0, -8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(5, 4); ctx.moveTo(5, -4); ctx.lineTo(-5, 4); ctx.stroke();
        break;
      }
      case 'meriam_cabai': {
        ctx.rotate(rot);
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.moveTo(-18, -5); ctx.lineTo(-6, -4); ctx.lineTo(-6, 4); ctx.lineTo(-18, 5); ctx.lineTo(-12, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -5); ctx.quadraticCurveTo(6, -6, 14, 0); ctx.quadraticCurveTo(6, 7, -8, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#16a34a'; ctx.fillRect(-10, -3, 3.5, 6);
        break;
      }
      case 'lontar_durian': {
        ctx.rotate(spin);
        ctx.fillStyle = '#84cc16'; ctx.strokeStyle = '#365314'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const ang = (i * Math.PI) / 6;
          const rad = i % 2 === 0 ? 12.5 : 8;
          if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      case 'kendi_madu': {
        ctx.rotate(spin * 0.5);
        ctx.fillStyle = '#f59e0b'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 1, 9, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.ellipse(0, -6, 6.5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      }
      case 'petir_surya': {
        ctx.rotate(rot);
        ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#fef08a'; ctx.strokeStyle = '#0891b2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -5); ctx.lineTo(-6, 0); ctx.lineTo(-10, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(4, 0, 3, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'semangka_emas': {
        ctx.rotate(spin * 0.85);
        ctx.shadowColor = '#fde047'; ctx.shadowBlur = 10;
        ctx.fillStyle = '#eab308'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(0, 0, 11.5, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(-6, -5); ctx.lineTo(6, -5); ctx.moveTo(-6, 5); ctx.lineTo(6, 5); ctx.stroke();
        break;
      }
      case 'apel_es': {
        ctx.rotate(spin * 0.75);
        ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 10;
        ctx.fillStyle = '#0ea5e9'; ctx.strokeStyle = '#082f49'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-2.5, 1, 7.2, 0, Math.PI * 2); ctx.arc(3.5, 1, 6.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.ellipse(-4, -2, 2.8, 1.5, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(3, -12); ctx.stroke();
        break;
      }
      case 'roket_bambu': {
        ctx.rotate(rot);
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.moveTo(-16, -4); ctx.lineTo(-6, -3); ctx.lineTo(-6, 3); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#65a30d'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-8, -5.5, 20, 11, 3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-1, -5.5); ctx.lineTo(-1, 5.5); ctx.moveTo(6, -5.5); ctx.lineTo(6, 5.5); ctx.stroke();
        break;
      }
      case 'naga_kristal': {
        ctx.rotate(rot);
        ctx.shadowColor = '#c084fc'; ctx.shadowBlur = 14;
        ctx.fillStyle = '#ec4899';
        ctx.beginPath(); ctx.moveTo(-20, -6); ctx.lineTo(-6, -4); ctx.lineTo(-6, 4); ctx.lineTo(-20, 6); ctx.lineTo(-14, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#7c3aed'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.3;
        ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(14, 0); ctx.lineTo(-8, 8); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      case 'biji_ek': {
        ctx.rotate(rot + 0.3);
        ctx.fillStyle = '#b45309'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(1, 0, 9.5, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.beginPath(); ctx.arc(-4, 0, 8.2, Math.PI * 0.5, Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      }
      default: {
        ctx.rotate(rot);
        ctx.fillStyle = p.isPow ? '#ec4899' : WEAPONS[p.weapon].color;
        ctx.strokeStyle = p.isPow ? '#fde047' : '#3b1e0a';
        ctx.lineWidth = p.isPow ? 3 : 2.3;
        ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(-2.5, -2.5, 2.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
    }
  }
  ctx.restore();
}

/** Graceful animated multi-layered wings (no more stubby ovals!) */
export function drawAnimatedWings(ctx: CanvasRenderingContext2D, wingId: WingId, nowSec: number, seatIndex = 0) {
  if (wingId === 'none') return;
  const flap = Math.sin(nowSec * 6.8 + seatIndex) * 0.32;
  ctx.save();
  ctx.translate(-7, -23);
  ctx.rotate(-0.32 + flap);

  if (wingId === 'angel') {
    ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-18, -28, -38, -22, -34, -6);
    ctx.lineTo(-24, -4);
    ctx.lineTo(-28, 6);
    ctx.lineTo(-16, 4);
    ctx.lineTo(-14, 12);
    ctx.quadraticCurveTo(-4, 10, 0, 2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(-22, -12); ctx.moveTo(-4, 2); ctx.lineTo(-18, 2); ctx.stroke();
  } else if (wingId === 'fire') {
    ctx.fillStyle = '#f97316'; ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-20, -28); ctx.lineTo(-34, -12); ctx.lineTo(-26, -4);
    ctx.lineTo(-31, 8); ctx.lineTo(-18, 6); ctx.lineTo(-12, 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(-22, -15); ctx.stroke();
  } else if (wingId === 'crystal') {
    ctx.fillStyle = 'rgba(34,211,238,0.88)'; ctx.strokeStyle = '#083344'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-24, -26); ctx.lineTo(-36, -6); ctx.lineTo(-24, 3); ctx.lineTo(-28, 14); ctx.lineTo(-10, 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(224,242,254,0.8)';
    ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-21, -18); ctx.lineTo(-17, -4); ctx.closePath(); ctx.fill();
  } else {
    // Fairy butterfly double-layered iridescent wings!
    ctx.fillStyle = 'rgba(125,211,252,0.88)'; ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-18, -30, -38, -16, -24, 2);
    ctx.bezierCurveTo(-30, 14, -12, 20, -2, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(-18, -11, 2.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Draw either the actual FRUIT ready to throw OR the evolved cannon (+6 / +9 / +12)! */
export function drawHeldWeapon(
  ctx: CanvasRenderingContext2D,
  weaponItem: WeaponItemId,
  forgeLevel: number,
  angleDeg: number,
  powActive: boolean,
) {
  const evo = getWeaponEvolution(weaponItem, forgeLevel);
  ctx.save();
  ctx.translate(6, -20);
  ctx.rotate(-(angleDeg * Math.PI) / 180);

  if (evo.tier > 0 || powActive) {
    ctx.shadowColor = powActive ? '#ec4899' : evo.glow;
    ctx.shadowBlur = powActive ? 14 : evo.tier * 4 + 3;
  }

  if (FRUIT_WEAPON_IDS.has(weaponItem)) {
    // Hand cradling actual fruit ready to hurl!
    ctx.save();
    ctx.translate(15, 0);
    switch (weaponItem) {
      case 'bom_semangka':
      case 'semangka_emas':
        ctx.fillStyle = weaponItem === 'semangka_emas' ? (evo.tier >= 2 ? evo.color : '#eab308') : evo.tier > 0 ? evo.color : '#16a34a';
        ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, 0, 9.5, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = weaponItem === 'semangka_emas' ? '#fef08a' : '#4ade80'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
        break;
      case 'granat_nanas':
        ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.moveTo(4, -4); ctx.lineTo(11, -1); ctx.lineTo(4, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#f59e0b'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(-1, 0, 7.5, 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case 'meriam_cabai':
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#dc2626'; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-7, -4); ctx.quadraticCurveTo(5, -5, 12, 0); ctx.quadraticCurveTo(5, 6, -7, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'lontar_durian':
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#84cc16'; ctx.strokeStyle = '#365314'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case 'apel_es':
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#0ea5e9'; ctx.strokeStyle = '#082f49'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(-2, -2.5, 2.2, 0, Math.PI * 2); ctx.fill();
        break;
      case 'kendi_madu':
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#f59e0b'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 7.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      default: // biji_ek
        ctx.fillStyle = evo.tier > 0 ? evo.color : '#b45309'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(1, 0, 8, 6.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
    }
    ctx.restore();
    // Little arm extending forward
    ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(10, 1); ctx.stroke();
  } else {
    // Non-fruit cannon / bow / dragon barrel evolving at +6 / +9 / +12!
    ctx.fillStyle = evo.color;
    ctx.strokeStyle = powActive ? '#fde047' : evo.tier >= 2 ? '#fde047' : '#3b1e0a';
    ctx.lineWidth = evo.tier >= 2 || powActive ? 2.6 : 2.2;
    ctx.beginPath(); ctx.roundRect(0, -5.5, 28 + evo.tier * 2, 11, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = powActive ? '#ec4899' : evo.accent;
    ctx.fillRect(21 + evo.tier * 2, -6.5, 7.5, 13);
    if (evo.tier >= 2) {
      // Ornamental evolved fins on +9 / +12 barrels!
      ctx.fillStyle = evo.accent;
      ctx.beginPath(); ctx.moveTo(10, -5.5); ctx.lineTo(4, -12); ctx.lineTo(16, -5.5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, 5.5); ctx.lineTo(4, 12); ctx.lineTo(16, 5.5); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3b1e0a'; ctx.beginPath(); ctx.ellipse(28 + evo.tier * 2, 0, 2, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawExpeditionBoss(
  ctx: CanvasRenderingContext2D,
  a: AntState,
  isActive: boolean,
  turnTimer: number,
  nowSec: number,
) {
  const sq = a.squash * 0.14;
  const bob = Math.sin(nowSec * 3.2 + a.seatIndex) * 5;
  ctx.save();
  ctx.translate(a.x, a.y);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(28, 16, 18, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, bob);
  ctx.scale(a.facing === -1 ? -(1 + sq) : 1 + sq, 1 - sq);

  const kind: BossKind = a.bossKind ?? 'butterfly';

  if (kind === 'butterfly') {
    // === SELIR KUPU / PERMAISURI KUPU ===
    const flap = Math.sin(nowSec * 7.5) * 0.34;
    const isPurple = a.color === '#9333ea';
    const wMain = isPurple ? '#c084fc' : '#f472b6';
    const wEdge = isPurple ? '#581c87' : '#be185d';
    const wSpot = isPurple ? '#f9a8d4' : '#fde047';

    // Shimmering aura ring
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, -40, 58 + Math.sin(nowSec * 4) * 4, 42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Back & front 4 iridescent swallowtail butterfly wings
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(-6, -42);
      ctx.rotate(side * (0.48 - flap));
      // Lower swallowtail wing
      ctx.fillStyle = wMain;
      ctx.strokeStyle = wEdge;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(side * 34, 8, side * 42, 32, side * 14, 40);
      ctx.quadraticCurveTo(side * 6, 30, 0, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Upper wide silk wing
      const grad = ctx.createLinearGradient(0, -42, side * 52, 6);
      grad.addColorStop(0, '#fff1f2');
      grad.addColorStop(0.5, wMain);
      grad.addColorStop(1, wEdge);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(side * 22, -48, side * 66, -34, side * 48, 8);
      ctx.quadraticCurveTo(side * 20, 14, 0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Luminous eyespot & gold veins
      ctx.fillStyle = wSpot;
      ctx.beginPath(); ctx.ellipse(side * 29, -15, 7, 5, side * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fdf4ff';
      ctx.beginPath(); ctx.arc(side * 30, -16, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Flowing silk sash ribbons
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.quadraticCurveTo(-30, -10 + Math.sin(nowSec * 5) * 6, -44, -2);
    ctx.stroke();

    // Graceful gown torso & delicate chibi head
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : isPurple ? '#7e22ce' : '#db2777';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, -34);
    ctx.lineTo(10, -34);
    ctx.lineTo(17, -8);
    ctx.quadraticCurveTo(0, -2, -17, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-10, -26, 20, 3.5);

    // Head
    ctx.fillStyle = a.hurtTimer > 0 ? '#ffe4e6' : '#ffe4d6';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -48, 17, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dark silk hair bangs
    ctx.fillStyle = isPurple ? '#3b0764' : '#4a044e';
    ctx.beginPath();
    ctx.arc(0, -52, 17, Math.PI * 0.95, Math.PI * 2.05);
    ctx.closePath();
    ctx.fill();

    // Graceful curved antennae with golden pearls
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, -63); ctx.quadraticCurveTo(-18, -80, -24, -72);
    ctx.moveTo(5, -63); ctx.quadraticCurveTo(18, -80, 24, -72);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath(); ctx.arc(-24, -72, 3.6, 0, Math.PI * 2); ctx.arc(24, -72, 3.6, 0, Math.PI * 2); ctx.fill();

    // Ornate lotus tiara
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-10, -61); ctx.lineTo(-5, -73); ctx.lineTo(0, -65); ctx.lineTo(5, -75); ctx.lineTo(10, -61); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Big glossy expressive eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(-5.5, -47, 5.2, 6, 0, 0, Math.PI * 2); ctx.ellipse(6.5, -47, 5.2, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isPurple ? '#7e22ce' : '#be185d';
    ctx.beginPath(); ctx.arc(-4.2, -46.5, 3, 0, Math.PI * 2); ctx.arc(7.8, -46.5, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-5, -48.5, 1.3, 0, Math.PI * 2); ctx.arc(7, -48.5, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(244,114,182,0.5)';
    ctx.beginPath(); ctx.ellipse(-10, -42, 3.5, 1.8, 0, 0, Math.PI * 2); ctx.ellipse(12, -42, 3.5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'sage') {
    // === MASTER NGARAI AHLI ===
    // Swirling jade wind-cloud pedestal
    ctx.fillStyle = 'rgba(153, 246, 228, 0.72)';
    ctx.strokeStyle = '#0f766e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-10, -8, 22, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(12, -8, 22, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(0, -13, 26, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flowing teal/cream sage robes
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : '#0f766e';
    ctx.strokeStyle = '#134e4a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-16, -42);
    ctx.lineTo(16, -42);
    ctx.lineTo(25, -10);
    ctx.quadraticCurveTo(0, -2, -25, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.moveTo(-5, -42); ctx.lineTo(5, -42); ctx.lineTo(0, -16); ctx.closePath(); ctx.fill();

    // Orbiting luminous rune orbs
    for (let i = 0; i < 3; i++) {
      const ang = nowSec * 2.8 + (i * Math.PI * 2) / 3;
      const ox = Math.cos(ang) * 42;
      const oy = -42 + Math.sin(ang) * 14;
      ctx.fillStyle = '#5eead4'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(ox, oy, 6.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Jade Wind-Fan / Staff
    ctx.save(); ctx.translate(18, -32); ctx.rotate(Math.sin(nowSec * 3) * 0.14);
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -28); ctx.stroke();
    ctx.fillStyle = '#2dd4bf'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -28, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Head & long white beard
    ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -52, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(-8, -42); ctx.quadraticCurveTo(2, -20, 14, -36); ctx.lineTo(10, -44); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Wide conical jade sage hat
    ctx.fillStyle = '#115e59'; ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-36, -57); ctx.lineTo(0, -84); ctx.lineTo(36, -57); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.fillRect(-3.5, -88, 7, 7);

    // Glowing cyan mystic eyes
    ctx.fillStyle = '#2dd4bf';
    ctx.beginPath(); ctx.arc(-4, -52, 3.6, 0, Math.PI * 2); ctx.arc(7, -52, 3.6, 0, Math.PI * 2); ctx.fill();
  } else {
    // === RAJA SILUMAN / KAISAR SILUMAN ===
    const flap = Math.sin(nowSec * 5.2) * 0.25;
    const isEmperor = a.color === '#450a0a';

    // Dark ember aura
    const aura = ctx.createRadialGradient(0, -40, 12, 0, -40, 62);
    aura.addColorStop(0, 'rgba(249,115,22,0.45)');
    aura.addColorStop(1, 'rgba(127,29,29,0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, -40, 62, 0, Math.PI * 2); ctx.fill();

    // Massive tattered demon wings
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 10, -42);
      ctx.rotate(side * (0.28 - flap));
      ctx.fillStyle = '#2e1065';
      ctx.strokeStyle = isEmperor ? '#fbbf24' : '#f97316';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * 42, -32);
      ctx.lineTo(side * 54, -4);
      ctx.lineTo(side * 38, 6);
      ctx.lineTo(side * 42, 22);
      ctx.lineTo(side * 18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Armored obsidian/crimson torso + spiked pauldrons
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : a.color;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-22, -48);
    ctx.lineTo(22, -48);
    ctx.lineTo(28, -10);
    ctx.quadraticCurveTo(0, 0, -28, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing molten chest core
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(0, -28, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(0, -28, 4.2, 0, Math.PI * 2); ctx.fill();

    // Spiked shoulder armor
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#1f2937'; ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(side * 14, -48); ctx.lineTo(side * 34, -56); ctx.lineTo(side * 28, -36); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Fierce horned demon head
    ctx.fillStyle = isEmperor ? '#1f2937' : '#450a0a';
    ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, -56, 20, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Massive curved horns
    ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -68);
      ctx.quadraticCurveTo(side * 36, -88, side * 26, -100);
      ctx.quadraticCurveTo(side * 18, -82, side * 6, -70);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Blazing ember eyes
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-11, -59); ctx.lineTo(-2, -55); ctx.lineTo(-9, -51); ctx.closePath();
    ctx.moveTo(13, -59); ctx.lineTo(4, -55); ctx.lineTo(11, -51); ctx.closePath();
    ctx.fill();

    // Jagged grin
    ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(-3, -43); ctx.lineTo(2, -46); ctx.lineTo(7, -43); ctx.lineTo(11, -46); ctx.stroke();
  }
  ctx.restore();

  if (isActive) {
    ctx.fillStyle = '#fde047';
    ctx.font = '800 14px "Baloo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 3;
    ctx.strokeText(`⏱ ${Math.ceil(turnTimer)}`, 0, -96 + bob);
    ctx.fillText(`⏱ ${Math.ceil(turnTimer)}`, 0, -96 + bob);
  }
  ctx.restore();
}
