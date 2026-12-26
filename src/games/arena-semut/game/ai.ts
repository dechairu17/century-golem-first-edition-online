import { GRAVITY, WIND_ACCEL, WORLD_H, WORLD_W, isSolid, launchVelocity } from './physics';
import type { AntState, AttackModeId, WeaponId } from './types';

export interface BotPlan {
  facing: 1 | -1;
  angle: number;
  power: number;
  weapon: WeaponId;
  attackMode: AttackModeId;
}

/**
 * Fast ballistic solver for AI Ants:
 * Evaluates candidate (angle, power) pairs accounting for GRAVITY + WIND + terrain.
 */
export function computeBotShot(
  shooter: AntState,
  target: AntState,
  mask: Uint8Array,
  wind: number,
): BotPlan {
  const facing: 1 | -1 = target.x >= shooter.x ? 1 : -1;
  const startX = shooter.x + facing * 16;
  const startY = shooter.y - 22;

  let bestAngle = 48;
  let bestPower = 60;
  let bestDist = Infinity;

  const candidateAngles = [24, 34, 44, 54, 64, 74];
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

  // Apply difficulty jitter
  const diff = shooter.botDifficulty;
  const angleErr = diff === 'easy' ? 10 : diff === 'normal' ? 4 : 1.5;
  const powerErr = diff === 'easy' ? 13 : diff === 'normal' ? 5.5 : 2;
  const finalAngle = Math.max(10, Math.min(82, Math.round(bestAngle + (Math.random() - 0.5) * 2 * angleErr)));
  const finalPower = Math.max(15, Math.min(100, Math.round(bestPower + (Math.random() - 0.5) * 2 * powerErr)));

  const weaponPool: WeaponId[] = diff === 'easy' ? ['bazooka'] : ['bazooka', 'mortar', 'cluster'];
  const weapon = weaponPool[Math.floor(Math.random() * weaponPool.length)];

  // Choose an energy attack mode suited to accuracy & remaining energy
  let attackMode: AttackModeId = 'normal';
  if (diff === 'normal' && bestDist < 55 && shooter.energy >= 55 && Math.random() < 0.5) {
    attackMode = shooter.energy >= 110 && Math.random() < 0.35 ? 'double' : 'pow20';
  } else if (diff === 'hard' && bestDist < 48 && shooter.energy >= 70) {
    const roll = Math.random();
    if (shooter.energy >= 110 && roll < 0.38) attackMode = roll < 0.2 ? 'double' : 'triple';
    else if (shooter.energy >= 85 && roll < 0.78) attackMode = 'pow50';
    else attackMode = 'pow30';
  }

  return { facing, angle: finalAngle, power: finalPower, weapon, attackMode };
}
