import { GRAVITY, WIND_ACCEL, WORLD_H, WORLD_W, isSolid, launchVelocity } from './physics';
import type { AntState, WeaponId } from './types';

export interface BotPlan {
  facing: 1 | -1;
  angle: number;
  power: number;
  weapon: WeaponId;
  usePlus1: boolean;
  useDmg50: boolean;
}

/**
 * Ballistic solver for AI Ants:
 * Simulates candidate (angle, power) pairs accounting for GRAVITY + WIND + terrain!
 */
export function computeBotShot(
  shooter: AntState,
  target: AntState,
  mask: Uint8Array,
  wind: number,
): BotPlan {
  const facing: 1 | -1 = target.x >= shooter.x ? 1 : -1;
  const startX = shooter.x + facing * 14;
  const startY = shooter.y - 22;

  let bestAngle = 48;
  let bestPower = 60;
  let bestDist = Infinity;

  const candidateAngles = [25, 35, 45, 55, 65, 72];
  const dt = 0.045;

  for (const angle of candidateAngles) {
    for (let power = 20; power <= 98; power += 4) {
      let { vx, vy } = launchVelocity(angle, power, facing);
      let x = startX;
      let y = startY;
      let minDist = Infinity;

      for (let step = 0; step < 150; step++) {
        vx += wind * WIND_ACCEL * dt;
        vy += GRAVITY * dt;
        x += vx * dt;
        y += vy * dt;

        const d = Math.hypot(x - target.x, y - (target.y - 12));
        if (d < minDist) minDist = d;

        if (x < -40 || x > WORLD_W + 40 || y > WORLD_H + 40) break;
        if (step > 3 && isSolid(mask, x, y)) break;
      }

      if (minDist < bestDist) {
        bestDist = minDist;
        bestAngle = angle;
        bestPower = power;
      }
    }
  }

  // Apply realistic difficulty jitter
  const diff = shooter.botDifficulty;
  const angleErr = diff === 'easy' ? 10 : diff === 'normal' ? 4 : 1.5;
  const powerErr = diff === 'easy' ? 13 : diff === 'normal' ? 5.5 : 2;
  const finalAngle = Math.max(10, Math.min(82, Math.round(bestAngle + (Math.random() - 0.5) * 2 * angleErr)));
  const finalPower = Math.max(15, Math.min(100, Math.round(bestPower + (Math.random() - 0.5) * 2 * powerErr)));

  const weaponPool: WeaponId[] = diff === 'easy' ? ['bazooka'] : ['bazooka', 'mortar', 'cluster'];
  const weapon = weaponPool[Math.floor(Math.random() * weaponPool.length)];
  const usePlus1 = diff !== 'easy' && bestDist < 55 && shooter.energy >= 40 && Math.random() < 0.45;
  const useDmg50 = diff === 'hard' && bestDist < 42 && shooter.energy >= 45 && Math.random() < 0.5;

  return { facing, angle: finalAngle, power: finalPower, weapon, usePlus1, useDmg50 };
}
