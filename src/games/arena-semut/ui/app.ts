import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { getDisplayNameFromUser } from '../../../auth/auth';
import {
  ANT_RADIUS,
  GRAVITY,
  ITEMS,
  MAPS,
  WEAPONS,
  WIND_ACCEL,
  WORLD_H,
  WORLD_W,
  carveCrater,
  findSurfaceY,
  generateMapMask,
  isSolid,
  launchVelocity,
  mulberry32,
} from '../game/physics';
import { computeBotShot } from '../game/ai';
import { arenaSfx, isArenaMuted, setArenaMuted } from '../game/sound';
import { ArenaMultiplayer, normalizeRoomCode } from '../net/multiplayer';
import type {
  AntConfig,
  AntState,
  BotDifficulty,
  ItemId,
  LobbyPlayer,
  MapId,
  MatchResult,
  ShotCommand,
  WeaponId,
} from '../game/types';

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string;
  weapon: WeaponId;
  dmgMultiplier: number;
  isTeleport: boolean;
  isSub: boolean;
  hasSplit: boolean;
  age: number;
  trail: Array<{ x: number; y: number }>;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

function escapeHtml(t: string): string {
  return t.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export class ArenaSemutApp {
  private root: HTMLElement;
  private auth: AuthService;
  private onBackToHub: () => void;

  private screen: 'lobby' | 'game' = 'lobby';
  private tab: 'local' | 'host' | 'join' = 'local';
  private selectedMap: MapId = 'meadow';
  private myName = 'Semut 1';
  private myPlayerId = `as-${Math.random().toString(36).slice(2, 9)}`;

  private localMode: '1v1-bot' | '1v1-local' | '2v2-bot' = '1v1-bot';
  private botDiff: BotDifficulty = 'normal';

  // Online
  private mp: ArenaMultiplayer;
  private isOnline = false;
  private onlineCode = '';
  private onlineHostId = '';
  private onlineLobby: LobbyPlayer[] = [];
  private joinCode = '';
  private netMsg = '';
  private netErr = false;

  // Match state
  private mapId: MapId = 'meadow';
  private mask: Uint8Array = new Uint8Array(WORLD_W * WORLD_H);
  private terrainCanvas: HTMLCanvasElement;
  private terrainCtx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private ants: AntState[] = [];
  private activeSeat = 0;
  private turnNumber = 1;
  private wind = 0;
  private turnTimer = 30;
  private matchResult: MatchResult | null = null;

  // Real-time simulation
  private phase: 'aim' | 'firing' | 'settling' | 'ended' = 'aim';
  private projectiles: Projectile[] = [];
  private shotQueue: Array<{ shot: ShotCommand; delay: number }> = [];
  private particles: Particle[] = [];
  private floatTexts: FloatingText[] = [];
  private windLeaves: Array<{ x: number; y: number; size: number; speed: number }> = [];
  private shakeTimer = 0;
  private shakeMag = 0;
  private settleTimer = 0;
  private botThinkTimer = 0;
  private charging = false;
  private chargePower = 0;
  private chargeDir = 1;
  private keys = new Set<string>();
  private rafId: number | null = null;
  private lastTs = 0;
  private moveBroadcastAccum = 0;

  private keyDownBound = (e: KeyboardEvent) => this.onKeyDown(e);
  private keyUpBound = (e: KeyboardEvent) => this.onKeyUp(e);

  constructor(
    root: HTMLElement,
    options: { auth: AuthService; initialTab?: 'local' | 'host' | 'join'; onBackToHub: () => void },
  ) {
    this.root = root;
    this.auth = options.auth;
    this.onBackToHub = options.onBackToHub;
    if (options.initialTab) this.tab = options.initialTab;

    if (this.auth.user) {
      this.myPlayerId = this.auth.user.id;
      this.myName = getDisplayNameFromUser(this.auth.user);
    }

    this.terrainCanvas = document.createElement('canvas');
    this.terrainCanvas.width = WORLD_W;
    this.terrainCanvas.height = WORLD_H;
    this.terrainCtx = this.terrainCanvas.getContext('2d')!;

    for (let i = 0; i < 16; i++) {
      this.windLeaves.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        size: 3 + Math.random() * 4,
        speed: 0.7 + Math.random() * 0.8,
      });
    }

    this.mp = new ArenaMultiplayer({
      onStatus: (status, msg) => {
        this.netMsg = msg ?? '';
        this.netErr = status === 'error';
        if (this.screen === 'lobby') this.render();
      },
      onLobbySync: (code, mapId, players, hostId, started) => {
        this.onlineCode = code;
        this.selectedMap = mapId;
        this.onlineLobby = players;
        this.onlineHostId = hostId;
        if (!started && this.screen === 'game') {
          this.stopLoop();
          this.screen = 'lobby';
        }
        this.render();
      },
      onStartMatch: (msg) => {
        this.isOnline = true;
        this.initMatch(msg.mapId, msg.seed, msg.ants);
      },
      onMoveUpdate: (msg) => {
        const a = this.ants.find((x) => x.id === msg.playerId);
        if (a && a.id !== this.myPlayerId) {
          a.x = msg.x;
          a.y = msg.y;
          a.facing = msg.facing;
          a.angle = msg.angle;
          a.stamina = msg.stamina;
        }
      },
      onUseItem: (playerId, itemId) => {
        const a = this.ants.find((x) => x.id === playerId);
        if (a) this.applyItemLocal(a, itemId, false);
      },
      onSetWeapon: (playerId, weapon) => {
        const a = this.ants.find((x) => x.id === playerId);
        if (a) a.weapon = weapon;
        this.syncHudDom();
      },
      onFire: (shot) => {
        this.executeShotLocal(shot);
      },
      onTurnSync: (msg) => {
        this.activeSeat = msg.activeSeat;
        this.wind = msg.wind;
        this.turnNumber = msg.turnNumber;
        this.turnTimer = 30;
        this.phase = 'aim';
        // Only sync non-destructive authoritative stats
        for (const inc of msg.ants) {
          const loc = this.ants.find((x) => x.id === inc.id);
          if (loc) {
            loc.hp = inc.hp;
            loc.alive = inc.alive;
            loc.x = inc.x;
            loc.y = inc.y;
            loc.stamina = inc.stamina;
            loc.energy = inc.energy;
            loc.usedItems = [];
            loc.pendingShots = 0;
            loc.dmgMultiplier = 1;
            loc.teleportActive = false;
          }
        }
        this.checkMatchEnd();
        this.syncHudDom();
      },
      onGuestConnected: (playerId, name, color) => {
        if (this.mp.role !== 'host') return;
        const ex = this.onlineLobby.find((p) => p.id === playerId);
        if (ex) {
          ex.connected = true;
          ex.name = name || ex.name;
        } else {
          if (this.onlineLobby.length >= 2) {
            this.mp.kickGuest(playerId, 'Room Arena Semut penuh (2 pemain).');
            return;
          }
          this.onlineLobby.push({
            id: playerId,
            name: name || 'Semut Biru',
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            team: 1,
            color: color || '#0ea5e9',
            connected: true,
          });
        }
        this.syncOnlineLobby();
        this.render();
      },
      onGuestDisconnected: (playerId) => {
        if (this.mp.role !== 'host') return;
        const lp = this.onlineLobby.find((p) => p.id === playerId);
        if (lp) lp.connected = false;
        this.syncOnlineLobby();
        this.render();
      },
      onKicked: () => {
        this.onlineCode = '';
        this.onlineLobby = [];
        this.screen = 'lobby';
        this.render();
      },
    });
  }

  public mount() {
    window.addEventListener('keydown', this.keyDownBound);
    window.addEventListener('keyup', this.keyUpBound);
    this.render();
  }

  public unmount() {
    this.stopLoop();
    window.removeEventListener('keydown', this.keyDownBound);
    window.removeEventListener('keyup', this.keyUpBound);
    this.mp.destroy();
  }

  public handleAuthUpdate(user: User | null) {
    if (user) {
      this.myPlayerId = user.id;
      this.myName = getDisplayNameFromUser(user);
    }
    if (this.screen === 'lobby') this.render();
  }

  private stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private syncOnlineLobby() {
    this.mp.send({
      type: 'LOBBY_SYNC',
      roomCode: this.onlineCode,
      mapId: this.selectedMap,
      players: this.onlineLobby,
      hostId: this.onlineHostId,
      started: this.screen === 'game',
    });
  }

  private startLocalMatch() {
    this.isOnline = false;
    const cfgs: AntConfig[] = [];
    if (this.localMode === '1v1-bot') {
      cfgs.push(
        { id: 'a1', name: this.myName || 'Semut Merah', team: 0, isBot: false, botDifficulty: 'normal', color: '#ef4444', hatColor: '#fde047' },
        { id: 'b1', name: 'Bot Semut', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#a7f3d0' },
      );
    } else if (this.localMode === '1v1-local') {
      cfgs.push(
        { id: 'a1', name: 'Pemain 1', team: 0, isBot: false, botDifficulty: 'normal', color: '#ef4444', hatColor: '#fde047' },
        { id: 'a2', name: 'Pemain 2', team: 1, isBot: false, botDifficulty: 'normal', color: '#0ea5e9', hatColor: '#f9a8d4' },
      );
    } else {
      cfgs.push(
        { id: 'a1', name: this.myName || 'Semut 1', team: 0, isBot: false, botDifficulty: 'normal', color: '#ef4444', hatColor: '#fde047' },
        { id: 'b1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: this.botDiff, color: '#f97316', hatColor: '#fef08a' },
        { id: 'b2', name: 'Bot Biru', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#bae6fd' },
        { id: 'b3', name: 'Bot Ungu', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#8b5cf6', hatColor: '#ddd6fe' },
      );
    }
    this.initMatch(this.selectedMap, Math.floor(Math.random() * 999999), cfgs);
  }

  private initMatch(mapId: MapId, seed: number, configs: AntConfig[]) {
    this.mapId = mapId;
    this.mask = generateMapMask(mapId, seed);
    this.paintTerrainBitmap(seed);

    const team0Xs = configs.filter((c) => c.team === 0).length === 1 ? [210] : [165, 290];
    const team1Xs = configs.filter((c) => c.team === 1).length === 1 ? [980] : [900, 1025];
    let t0i = 0;
    let t1i = 0;

    this.ants = configs.map((c, idx) => {
      const x = c.team === 0 ? team0Xs[t0i++] : team1Xs[t1i++];
      const sy = findSurfaceY(this.mask, x, 60) ?? 320;
      return {
        ...c,
        seatIndex: idx,
        x,
        y: sy,
        facing: c.team === 0 ? 1 : -1,
        angle: 45,
        hp: 1000,
        maxHp: 1000,
        alive: true,
        stamina: 100,
        maxStamina: 100,
        energy: 100,
        maxEnergy: 100,
        weapon: 'bazooka',
        lastPower: null,
        usedItems: [],
        pendingShots: 0,
        dmgMultiplier: 1,
        teleportActive: false,
        hurtTimer: 0,
        healCharges: 2,
        connected: true,
      };
    });

    this.activeSeat = 0;
    this.turnNumber = 1;
    this.wind = Number(((mulberry32(seed + 7)() - 0.5) * 6).toFixed(1));
    this.turnTimer = 30;
    this.phase = 'aim';
    this.matchResult = null;
    this.projectiles = [];
    this.shotQueue = [];
    this.particles = [];
    this.floatTexts = [];
    this.charging = false;
    this.chargePower = 0;
    this.botThinkTimer = 1.1;

    this.screen = 'game';
    this.render();
    this.bindCanvas();
    this.lastTs = performance.now();
    this.stopLoop();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private paintTerrainBitmap(seed: number) {
    const meta = MAPS[this.mapId];
    const tctx = this.terrainCtx;
    const img = tctx.createImageData(WORLD_W, WORLD_H);
    const d = img.data;
    const parseHex = (h: string): [number, number, number] => [
      parseInt(h.slice(1, 3), 16),
      parseInt(h.slice(3, 5), 16),
      parseInt(h.slice(5, 7), 16),
    ];
    const topC = parseHex(meta.groundTop);
    const midC = parseHex(meta.groundFill);
    const deepC = parseHex(meta.groundDeep);
    const rng = mulberry32(seed + 99);

    for (let x = 0; x < WORLD_W; x++) {
      let depth = 0;
      for (let y = 0; y < WORLD_H; y++) {
        const idx = y * WORLD_W + x;
        if (this.mask[idx] === 1) {
          depth += 1;
          const p = idx * 4;
          const grain = (rng() - 0.5) * 14;
          const c = depth <= 14 ? topC : depth <= 95 ? midC : deepC;
          d[p] = Math.max(0, Math.min(255, c[0] + grain));
          d[p + 1] = Math.max(0, Math.min(255, c[1] + grain));
          d[p + 2] = Math.max(0, Math.min(255, c[2] + grain));
          d[p + 3] = 255;
        } else {
          depth = 0;
        }
      }
    }
    tctx.putImageData(img, 0, 0);
  }

  private isMyControl(): boolean {
    if (this.phase !== 'aim') return false;
    const active = this.ants[this.activeSeat];
    if (!active || !active.alive) return false;
    if (this.isOnline) return active.id === this.myPlayerId;
    return !active.isBot;
  }

  private onKeyDown(e: KeyboardEvent) {
    if (this.screen !== 'game') return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
      e.preventDefault();
    }
    this.keys.add(e.key.toLowerCase());
    if (e.key === ' ' && !this.charging && this.isMyControl()) {
      this.startCharging();
    }
    if (e.key === '1' && this.isMyControl()) this.selectWeapon('bazooka');
    if (e.key === '2' && this.isMyControl()) this.selectWeapon('mortar');
    if (e.key === '3' && this.isMyControl()) this.selectWeapon('cluster');
  }

  private onKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.key.toLowerCase());
    if (e.key === ' ' && this.charging) {
      this.releaseShot();
    }
  }

  private startCharging() {
    if (!this.isMyControl() || this.charging) return;
    this.charging = true;
    this.chargePower = 12;
    this.chargeDir = 1;
    this.syncHudDom();
  }

  private releaseShot() {
    if (!this.charging || !this.isMyControl()) {
      this.charging = false;
      return;
    }
    this.charging = false;
    const active = this.ants[this.activeSeat];
    const power = Math.max(12, Math.min(100, Math.round(this.chargePower)));
    active.lastPower = power;

    const shot: ShotCommand = {
      playerId: active.id,
      x: active.x,
      y: active.y,
      facing: active.facing,
      angle: active.angle,
      power,
      weapon: active.weapon,
      extraShots: active.pendingShots,
      dmgMultiplier: active.dmgMultiplier,
      isTeleport: active.teleportActive,
    };
    this.executeShotLocal(shot);
    if (this.isOnline) this.mp.send({ type: 'FIRE', shot });
  }

  private selectWeapon(weapon: WeaponId) {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    active.weapon = weapon;
    if (this.isOnline) this.mp.send({ type: 'SET_WEAPON', playerId: active.id, weapon });
    this.syncHudDom();
  }

  private useItem(itemId: ItemId) {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    if (this.applyItemLocal(active, itemId, true) && this.isOnline) {
      this.mp.send({ type: 'USE_ITEM', playerId: active.id, itemId });
    }
  }

  private applyItemLocal(ant: AntState, itemId: ItemId, isLocal: boolean): boolean {
    const def = ITEMS[itemId];
    if (ant.energy < def.energyCost) return false;
    if (itemId === 'heal' && ant.healCharges <= 0) return false;
    if (ant.usedItems.includes(itemId)) return false;

    ant.energy -= def.energyCost;
    ant.usedItems.push(itemId);

    if (itemId === 'plus1') ant.pendingShots += 1;
    else if (itemId === 'plus2') ant.pendingShots += 2;
    else if (itemId === 'dmg50') ant.dmgMultiplier *= 1.5;
    else if (itemId === 'teleport') ant.teleportActive = true;
    else if (itemId === 'heal') {
      ant.healCharges -= 1;
      const healAmt = Math.min(280, ant.maxHp - ant.hp);
      ant.hp += healAmt;
      this.spawnFloat(ant.x, ant.y - 36, `+${healAmt} HP`, '#10b981');
      arenaSfx.heal();
      if (isLocal) this.syncHudDom();
      return true;
    }

    this.spawnFloat(ant.x, ant.y - 36, `${def.icon} ${def.shortLabel}!`, def.color);
    arenaSfx.powerup();
    if (isLocal) this.syncHudDom();
    return true;
  }

  private executeShotLocal(shot: ShotCommand) {
    const shooter = this.ants.find((a) => a.id === shot.playerId);
    if (shooter) {
      shooter.x = shot.x;
      shooter.y = shot.y;
      shooter.facing = shot.facing;
      shooter.angle = shot.angle;
      shooter.lastPower = shot.power;
    }
    this.phase = 'firing';
    this.charging = false;
    this.shotQueue = [];
    const totalShots = shot.isTeleport ? 1 : 1 + shot.extraShots;
    for (let i = 0; i < totalShots; i++) {
      this.shotQueue.push({ shot, delay: i * 0.34 });
    }
    this.syncHudDom();
  }

  private spawnProjectileFromShot(shot: ShotCommand) {
    const { vx, vy } = launchVelocity(shot.angle, shot.power, shot.facing);
    this.projectiles.push({
      x: shot.x + shot.facing * 16,
      y: shot.y - 22,
      vx,
      vy,
      ownerId: shot.playerId,
      weapon: shot.weapon,
      dmgMultiplier: shot.dmgMultiplier,
      isTeleport: shot.isTeleport,
      isSub: false,
      hasSplit: false,
      age: 0,
      trail: [],
    });
    arenaSfx.fire();
  }

  private update(dt: number) {
    if (this.screen !== 'game') return;

    // Wind leaves drifting
    for (const l of this.windLeaves) {
      l.x += (this.wind * 26 + 10) * l.speed * dt;
      l.y += 18 * l.speed * dt;
      if (l.x > WORLD_W + 20) l.x = -20;
      if (l.x < -20) l.x = WORLD_W + 20;
      if (l.y > WORLD_H + 10) l.y = -10;
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Apply gravity to ants so carving craters makes them fall!
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.hurtTimer > 0) a.hurtTimer = Math.max(0, a.hurtTimer - dt);
      const groundBelow = isSolid(this.mask, a.x, a.y + 1);
      if (!groundBelow) {
        a.y += 220 * dt;
        if (a.y > WORLD_H + 40) {
          a.alive = false;
          a.hp = 0;
          this.spawnFloat(Math.max(50, Math.min(WORLD_W - 50, a.x)), WORLD_H - 60, 'JATUH! KO!', '#ef4444');
          arenaSfx.ko();
        }
      }
    }

    // Active aim controls
    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive) {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      if (this.turnTimer <= 0 && (!this.isOnline || this.mp.role === 'host')) {
        this.charging = false;
        this.endTurn();
        return;
      }

      if (this.isMyControl()) {
        let moved = false;
        if (this.keys.has('arrowleft') || this.keys.has('a')) {
          active.facing = -1;
          moved = this.tryWalk(active, -1, dt) || moved;
        }
        if (this.keys.has('arrowright') || this.keys.has('d')) {
          active.facing = 1;
          moved = this.tryWalk(active, 1, dt) || moved;
        }
        if (this.keys.has('arrowup') || this.keys.has('w')) {
          active.angle = Math.min(85, active.angle + 48 * dt);
          moved = true;
        }
        if (this.keys.has('arrowdown') || this.keys.has('s')) {
          active.angle = Math.max(5, active.angle - 48 * dt);
          moved = true;
        }

        if (this.charging) {
          this.chargePower += 68 * this.chargeDir * dt;
          if (this.chargePower >= 100) {
            this.chargePower = 100;
            this.chargeDir = -1;
          } else if (this.chargePower <= 12) {
            this.chargePower = 12;
            this.chargeDir = 1;
          }
        }

        this.moveBroadcastAccum += dt;
        if (moved && this.isOnline && this.moveBroadcastAccum > 0.08) {
          this.moveBroadcastAccum = 0;
          this.mp.send({
            type: 'MOVE_UPDATE',
            playerId: active.id,
            x: active.x,
            y: active.y,
            facing: active.facing,
            angle: active.angle,
            stamina: active.stamina,
          });
        }
        this.syncHudDom();
      } else if (active.isBot && (!this.isOnline || this.mp.role === 'host')) {
        this.botThinkTimer -= dt;
        if (this.botThinkTimer <= 0) {
          const enemies = this.ants.filter((x) => x.alive && x.team !== active.team);
          if (enemies.length > 0) {
            const target = enemies[Math.floor(Math.random() * enemies.length)];
            const plan = computeBotShot(active, target, this.mask, this.wind);
            active.facing = plan.facing;
            active.angle = plan.angle;
            active.weapon = plan.weapon;
            if (plan.usePlus1) this.applyItemLocal(active, 'plus1', false);
            if (plan.useDmg50) this.applyItemLocal(active, 'dmg50', false);
            this.executeShotLocal({
              playerId: active.id,
              x: active.x,
              y: active.y,
              facing: plan.facing,
              angle: plan.angle,
              power: plan.power,
              weapon: active.weapon,
              extraShots: active.pendingShots,
              dmgMultiplier: active.dmgMultiplier,
              isTeleport: false,
            });
          } else {
            this.endTurn();
          }
        }
      }
    }

    // Firing queue
    if (this.phase === 'firing') {
      for (const item of this.shotQueue) item.delay -= dt;
      while (this.shotQueue.length > 0 && this.shotQueue[0].delay <= 0) {
        const next = this.shotQueue.shift()!;
        this.spawnProjectileFromShot(next.shot);
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vx += this.wind * WIND_ACCEL * dt;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 18) p.trail.shift();

      // Cluster weapon splits right past apex!
      if (!p.isTeleport && p.weapon === 'cluster' && !p.isSub && !p.hasSplit && p.vy > 20 && p.age > 0.25) {
        p.hasSplit = true;
        for (const offset of [-90, 90]) {
          this.projectiles.push({
            ...p,
            vx: p.vx + offset,
            vy: p.vy - 40,
            isSub: true,
            trail: [],
          });
        }
      }

      if (p.x < -80 || p.x > WORLD_W + 80 || p.y > WORLD_H + 80) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit ant directly (skip owner briefly)
      let hit = false;
      for (const a of this.ants) {
        if (!a.alive) continue;
        if (a.id === p.ownerId && p.age < 0.25) continue;
        if (Math.hypot(p.x - a.x, p.y - (a.y - 12)) <= ANT_RADIUS + 4) {
          hit = true;
          break;
        }
      }
      if (!hit && p.age > 0.08 && isSolid(this.mask, p.x, p.y)) {
        hit = true;
      }

      if (hit) {
        if (p.isTeleport) {
          const owner = this.ants.find((a) => a.id === p.ownerId);
          if (owner && owner.alive) {
            owner.x = Math.max(30, Math.min(WORLD_W - 30, p.x));
            owner.y = Math.max(30, p.y - 16);
            this.spawnBurst(owner.x, owner.y, '#38bdf8', 16);
            this.spawnFloat(owner.x, owner.y - 28, '✈️ Mendarat!', '#0ea5e9');
          }
        } else {
          this.explode(p);
        }
        this.projectiles.splice(i, 1);
      }
    }

    if (this.phase === 'firing' && this.shotQueue.length === 0 && this.projectiles.length === 0) {
      this.phase = 'settling';
      this.settleTimer = 0.85;
    }

    if (this.phase === 'settling') {
      this.settleTimer -= dt;
      if (this.settleTimer <= 0) {
        if (!this.checkMatchEnd()) {
          if (!this.isOnline || this.mp.role === 'host') {
            this.endTurn();
          }
        }
      }
    }

    // Update particles & float texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private tryWalk(ant: AntState, dir: 1 | -1, dt: number): boolean {
    if (ant.stamina <= 0) return false;
    const step = 92 * dt;
    const nx = Math.max(18, Math.min(WORLD_W - 18, ant.x + dir * step));
    // Check slope up to 14px
    for (let lift = -14; lift <= 12; lift++) {
      const ny = ant.y + lift;
      if (!isSolid(this.mask, nx, ny - 2) && isSolid(this.mask, nx, ny + 1)) {
        ant.x = nx;
        ant.y = ny;
        ant.stamina = Math.max(0, ant.stamina - 38 * dt);
        return true;
      }
    }
    return false;
  }

  private explode(p: Projectile) {
    const w = WEAPONS[p.weapon];
    carveCrater(this.mask, p.x, p.y, w.craterRadius);

    // Erase crater from terrain bitmap + add scorched rim
    const tctx = this.terrainCtx;
    tctx.save();
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = 'rgba(40, 20, 10, 0.55)';
    tctx.beginPath();
    tctx.arc(p.x, p.y, w.craterRadius + 6, 0, Math.PI * 2);
    tctx.fill();
    tctx.globalCompositeOperation = 'destination-out';
    tctx.beginPath();
    tctx.arc(p.x, p.y, w.craterRadius, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    arenaSfx.boom(w.id === 'mortar');
    this.shakeTimer = 0.28;
    this.shakeMag = w.id === 'mortar' ? 10 : 6;
    this.spawnBurst(p.x, p.y, w.color, w.id === 'mortar' ? 28 : 18);

    // Apply splash damage
    for (const a of this.ants) {
      if (!a.alive) continue;
      const dist = Math.hypot(a.x - p.x, a.y - 12 - p.y);
      if (dist <= w.blastRadius) {
        const falloff = 1 - (dist / w.blastRadius) * 0.58;
        const dmg = Math.round(w.damage * falloff * p.dmgMultiplier);
        a.hp = Math.max(0, a.hp - dmg);
        a.hurtTimer = 0.6;
        this.spawnFloat(a.x, a.y - 38, `-${dmg}`, p.dmgMultiplier > 1 ? '#fde047' : '#ef4444');
        if (a.hp <= 0) {
          a.alive = false;
          this.spawnBurst(a.x, a.y - 12, '#fde047', 24);
          this.spawnFloat(a.x, a.y - 58, 'KO! 💥', '#fb7185');
          arenaSfx.ko();
        }
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        size: 3 + Math.random() * 5,
        color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? color : '#fb7185',
        gravity: 340,
      });
    }
  }

  private spawnFloat(x: number, y: number, text: string, color: string) {
    this.floatTexts.push({ x, y, vy: -48, text, color, life: 1.25, maxLife: 1.25 });
  }

  private checkMatchEnd(): boolean {
    const alive0 = this.ants.some((a) => a.team === 0 && a.alive);
    const alive1 = this.ants.some((a) => a.team === 1 && a.alive);
    if (!alive0 || !alive1) {
      this.phase = 'ended';
      const winningTeam = alive0 ? 0 : alive1 ? 1 : 'draw';
      this.matchResult = {
        winningTeam,
        winnerNames:
          winningTeam === 'draw'
            ? []
            : this.ants.filter((a) => a.team === winningTeam).map((a) => a.name),
        turns: this.turnNumber,
      };
      this.render();
      return true;
    }
    return false;
  }

  private endTurn() {
    if (this.checkMatchEnd()) return;
    let next = (this.activeSeat + 1) % this.ants.length;
    let guard = 0;
    while (!this.ants[next].alive && guard < this.ants.length) {
      next = (next + 1) % this.ants.length;
      guard++;
    }
    this.activeSeat = next;
    this.turnNumber += 1;
    this.wind = Number(((Math.random() - 0.5) * 6.4).toFixed(1));
    this.turnTimer = 30;
    this.phase = 'aim';
    this.botThinkTimer = 1.05;

    const a = this.ants[next];
    a.stamina = a.maxStamina;
    a.energy = a.maxEnergy;
    a.usedItems = [];
    a.pendingShots = 0;
    a.dmgMultiplier = 1;
    a.teleportActive = false;

    if (this.isOnline && this.mp.role === 'host') {
      this.mp.send({
        type: 'TURN_SYNC',
        activeSeat: this.activeSeat,
        wind: this.wind,
        turnNumber: this.turnNumber,
        ants: this.ants,
      });
    }
    this.syncHudDom();
  }

  // ==================== CANVAS RENDER ====================
  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const meta = MAPS[this.mapId];

    ctx.save();
    if (this.shakeTimer > 0) {
      const m = this.shakeMag * (this.shakeTimer / 0.28);
      ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
    }

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, meta.skyTop);
    sky.addColorStop(1, meta.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Sun glow
    ctx.fillStyle = 'rgba(255, 252, 220, 0.55)';
    ctx.beginPath();
    ctx.arc(1020, 110, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 253, 240, 0.9)';
    ctx.beginPath();
    ctx.arc(1020, 110, 38, 0, Math.PI * 2);
    ctx.fill();

    // Soft clouds
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    for (const [cx, cy, r] of [[190, 95, 32], [540, 130, 26], [830, 88, 30]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.85, cy + 4, r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.8, cy + 6, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wind leaves
    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(249,168,212,0.85)' : 'rgba(254,240,138,0.8)';
    for (const l of this.windLeaves) {
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.size, l.size * 0.5, this.wind * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Destructible terrain layer
    ctx.drawImage(this.terrainCanvas, 0, 0);

    // Aim guide dots for active ant
    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive && this.isMyControl()) {
      const rad = (active.angle * Math.PI) / 180;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      for (let i = 1; i <= 5; i++) {
        const dist = 26 + i * 16;
        const gx = active.x + Math.cos(rad) * dist * active.facing;
        const gy = active.y - 22 - Math.sin(rad) * dist;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(2, 4.8 - i * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw Ants
    for (const a of this.ants) {
      if (!a.alive) continue;
      this.drawAnt(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
    }

    // Draw Projectiles & smoke trails
    for (const p of this.projectiles) {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const alpha = (i + 1) / p.trail.length;
        ctx.fillStyle = p.isTeleport
          ? `rgba(125,211,252,${alpha * 0.7})`
          : `rgba(255,255,255,${alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2 + alpha * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      if (p.isTeleport) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = WEAPONS[p.weapon].color;
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.isSub ? 5.5 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Damage Texts
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawAnt(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    ctx.save();
    ctx.translate(a.x, a.y);

    // Active indicator chevron
    if (isActive) {
      const bob = Math.sin(performance.now() / 220) * 4;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -56 + bob);
      ctx.lineTo(-8, -68 + bob);
      ctx.lineTo(8, -68 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Cannon barrel
    ctx.save();
    ctx.translate(0, -18);
    const rad = (a.angle * Math.PI) / 180;
    ctx.rotate(a.facing === 1 ? -rad : Math.PI + rad);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillRect(0, -5, 24, 10);
    ctx.strokeRect(0, -5, 24, 10);
    ctx.fillStyle = WEAPONS[a.weapon].color;
    ctx.fillRect(19, -6, 6, 12);
    ctx.restore();

    // Cute ant body
    ctx.scale(a.facing, 1);
    // Legs
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.5;
    for (const lx of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(lx, -8);
      ctx.lineTo(lx - 2, 0);
      ctx.stroke();
    }
    // Abdomen & Thorax
    ctx.fillStyle = a.color;
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-9, -12, 8, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(3, -18, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Helmet
    ctx.fillStyle = a.hatColor;
    ctx.beginPath();
    ctx.arc(3, -21, 10, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, -18, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(8, -18, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // HP Bar & Name
    const bw = 48;
    const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(a.x - bw / 2, a.y - 46, bw, 7);
    ctx.fillStyle = a.team === 0 ? '#ef4444' : '#0ea5e9';
    ctx.fillRect(a.x - bw / 2 + 1, a.y - 45, (bw - 2) * ratio, 5);
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeText(a.name, a.x, a.y - 50);
    ctx.fillStyle = '#1e1b4b';
    ctx.fillText(a.name, a.x, a.y - 50);
  }

  // ==================== DOM RENDER ====================
  private render() {
    this.root.innerHTML = this.screen === 'lobby' ? this.renderLobby() : this.renderGame();
    this.bindEvents();
  }

  private renderLobby(): string {
    return `
      <div class="lobby-wrap">
        <div class="lobby-hero">
          <div class="hero-badge">Artillery Klasik · Nostalgia 2D</div>
          <h1 class="hero-title">ARENA SEMUT</h1>
          <div class="hero-subtitle">Terinspirasi Perjuangan Semut</div>
          <img src="/art/cover_arena_semut.svg" alt="Arena Semut" id="as-lobby-cover" style="width:min(400px,90vw);border-radius:16px;border:3px solid #fff;box-shadow:0 12px 30px rgba(30,41,82,0.24);margin-top:8px" />
        </div>

        <div class="lobby-card">
          <div class="lobby-tabs">
            <button class="lobby-tab ${this.tab === 'local' ? 'active' : ''}" data-as="tab" data-tab="local">🎮 Lokal + Bot AI</button>
            <button class="lobby-tab ${this.tab === 'host' ? 'active' : ''}" data-as="tab" data-tab="host">🔒 Buat Room (1v1)</button>
            <button class="lobby-tab ${this.tab === 'join' ? 'active' : ''}" data-as="tab" data-tab="join">🔒 Gabung Room</button>
          </div>
          <div class="lobby-body">
            <div class="as-map-grid">
              ${(Object.keys(MAPS) as MapId[])
                .map((id) => {
                  const m = MAPS[id];
                  return `<button class="as-map-card ${this.selectedMap === id ? 'active' : ''}" data-as="map" data-map="${id}">
                    <div class="as-map-name">${m.name}</div>
                    <div class="as-map-desc">${m.desc}</div>
                  </button>`;
                })
                .join('')}
            </div>

            ${this.tab === 'local' ? this.renderLocalTab() : this.renderOnlineTab()}
            ${this.netMsg && this.tab !== 'local' ? `<div class="status-banner ${this.netErr ? 'error' : ''}">${escapeHtml(this.netMsg)}</div>` : ''}
          </div>
        </div>

        <div class="lobby-footer-links">
          <button class="btn-icon" data-as="hub">🏠 Katalog Game</button>
        </div>
      </div>
    `;
  }

  private renderLocalTab(): string {
    return `
      <div class="form-grid">
        <label class="field-label">Mode Bermain
          <select class="field-select" id="as-local-mode">
            <option value="1v1-bot" ${this.localMode === '1v1-bot' ? 'selected' : ''}>Duel 1v1 vs Bot AI</option>
            <option value="1v1-local" ${this.localMode === '1v1-local' ? 'selected' : ''}>Duel 1v1 Lokal (2 Pemain 1 Layar)</option>
            <option value="2v2-bot" ${this.localMode === '2v2-bot' ? 'selected' : ''}>Seru 2v2 Bersama Bot Kawan</option>
          </select>
        </label>
        ${
          this.localMode !== '1v1-local'
            ? `<label class="field-label">Tingkat Bot AI
                <select class="field-select" id="as-bot-diff">
                  <option value="easy" ${this.botDiff === 'easy' ? 'selected' : ''}>Mudah</option>
                  <option value="normal" ${this.botDiff === 'normal' ? 'selected' : ''}>Normal</option>
                  <option value="hard" ${this.botDiff === 'hard' ? 'selected' : ''}>Sulit (Sniper Angin!)</option>
                </select>
              </label>`
            : ''
        }
        <div style="display:flex;justify-content:flex-end;margin-top:4px">
          <button class="btn-gold" data-as="start-local">Mulai Pertempuran ▶</button>
        </div>
      </div>
    `;
  }

  private renderOnlineTab(): string {
    if (!this.auth.user) {
      return `
        <div class="auth-gate">
          <div class="auth-lock-icon">🔒</div>
          <h3>Login Dulu untuk Online 1v1</h3>
          <p class="lobby-section-note" style="text-align:center">Masuk akun Supabase dari halaman <b>Katalog</b> untuk mabar Arena Semut online.</p>
          <button class="btn-gold" data-as="hub">🏠 Buka Katalog & Login</button>
        </div>
      `;
    }
    if (this.tab === 'host') {
      if (!this.onlineCode || this.mp.role !== 'host') {
        return `
          <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b> · Supabase Realtime</div>
          <div style="display:flex;justify-content:flex-end">
            <button class="btn-gold" data-as="create-room">Buat Room Arena Semut 🚀</button>
          </div>
        `;
      }
      return `
        <div class="room-code-box">
          <div><div style="font-size:11px;font-weight:700;color:#78350f">KODE ROOM</div><div class="room-code-val">${escapeHtml(this.onlineCode)}</div></div>
          <button class="btn-danger btn-sm" data-as="leave-room">Tutup Room</button>
        </div>
        <div class="seat-list">
          ${this.onlineLobby
            .map(
              (p) => `<div class="seat-row">
                <div class="seat-avatar" style="background:${p.color};cursor:default">${escapeHtml((p.name[0] || 'S').toUpperCase())}</div>
                <div style="flex:1;font-weight:700">${escapeHtml(p.name)}</div>
                ${p.isHost ? '<span class="seat-tag">Host</span>' : ''}
              </div>`,
            )
            .join('')}
        </div>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn-gold" data-as="start-online" ${this.onlineLobby.length !== 2 ? 'disabled' : ''}>Mulai (${this.onlineLobby.length}/2) ▶</button>
        </div>
      `;
    }
    if (this.mp.role === 'guest' && this.onlineLobby.length > 0) {
      return `
        <div class="room-code-box">
          <div><div style="font-size:11px;font-weight:700;color:#78350f">Room</div><div class="room-code-val">${escapeHtml(this.onlineCode)}</div></div>
          <button class="btn-danger btn-sm" data-as="leave-room">Keluar</button>
        </div>
        <p class="lobby-section-note" style="text-align:center">Menunggu host memulai pertempuran...</p>
      `;
    }
    return `
      <div class="form-grid">
        <label class="field-label">Kode Room Arena Semut
          <input class="field-input" id="as-join-code" value="${escapeHtml(this.joinCode)}" maxlength="8" placeholder="Contoh: S7M2T" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800" />
        </label>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn-gold" data-as="join-room">Gabung Room →</button>
        </div>
      </div>
    `;
  }

  private renderGame(): string {
    const active = this.ants[this.activeSeat];
    return `
      <div class="as-shell">
        <header class="as-hud">
          <div class="as-hud-left">
            <button class="btn-icon btn-sm" data-as="hub">🏠 Katalog</button>
            <span class="as-brand">ARENA SEMUT</span>
            <span class="hud-pill">${MAPS[this.mapId].name}</span>
            <span class="as-wind-pill" id="as-wind-el"></span>
            <span class="as-timer-pill" id="as-timer-el"></span>
          </div>
          <div class="as-hud-right">
            <button class="btn-icon btn-sm" data-as="mute">${isArenaMuted() ? '🔇' : '🔊'}</button>
            <button class="btn-icon btn-sm" data-as="leave-game">🚪 Keluar</button>
          </div>
        </header>

        <div class="as-stage">
          <canvas class="as-canvas" id="as-canvas" width="${WORLD_W}" height="${WORLD_H}"></canvas>
          <div class="as-stage-banner" id="as-banner-el">Giliran: ${active ? escapeHtml(active.name) : ''}</div>
        </div>

        <section class="as-console">
          <div class="as-angle-box">
            <span style="font-size:10px;font-weight:800;color:#64748b">SUDUT</span>
            <div class="as-angle-val" id="as-angle-el">45°</div>
            <div class="as-angle-btns">
              <button class="btn-secondary btn-sm" data-as="ang-down">−</button>
              <button class="btn-secondary btn-sm" data-as="ang-up">+</button>
            </div>
          </div>

          <div class="as-ctrl-mid">
            <div class="as-bar-row">
              ${(Object.keys(WEAPONS) as WeaponId[])
                .map((wid) => {
                  const w = WEAPONS[wid];
                  return `<button class="as-weapon-btn" data-as="weapon" data-wid="${wid}" title="${w.desc}">${w.icon} ${w.name}</button>`;
                })
                .join('')}
            </div>

            <div class="as-bar-row">
              ${(Object.keys(ITEMS) as ItemId[])
                .map((iid) => {
                  const it = ITEMS[iid];
                  return `<button class="as-item-btn" data-as="item" data-iid="${iid}">${it.icon} ${it.shortLabel} <small>${it.energyCost}E</small></button>`;
                })
                .join('')}
            </div>

            <div class="as-power-wrap">
              <div class="as-power-fill" id="as-power-fill" style="width:0%"></div>
              <div class="as-power-prev" id="as-power-prev" style="display:none"></div>
              <div class="as-power-label" id="as-power-label">Tahan SPASI atau tombol TEMBAK</div>
            </div>

            <div class="as-mini-meters" id="as-meters-el"></div>
          </div>

          <div class="as-fire-col">
            <div style="display:flex;gap:4px">
              <button class="btn-secondary btn-sm" id="as-walk-left">◀</button>
              <button class="btn-secondary btn-sm" id="as-walk-right">▶</button>
            </div>
            <button class="as-fire-btn" id="as-fire-btn">TEMBAK!</button>
          </div>
        </section>

        <div class="as-hint-row">Keyboard: <b>A/D</b> atau <b>◀/▶</b> jalan · <b>W/S</b> atau <b>▲/▼</b> sudut · <b>1/2/3</b> senjata · tahan <b>SPASI</b> untuk atur tenaga!</div>

        ${
          this.matchResult
            ? `<div class="modal-backdrop">
                <div class="modal-card" style="text-align:center">
                  <div style="font-size:44px">🏆</div>
                  <h2>${this.matchResult.winningTeam === 'draw' ? 'Seri!' : `${escapeHtml(this.matchResult.winnerNames.join(' & '))} Menang!`}</h2>
                  <p class="modal-sub">Pertempuran selesai dalam ${this.matchResult.turns} giliran.</p>
                  <div class="modal-actions" style="justify-content:center">
                    <button class="btn-secondary" data-as="leave-game">Kembali ke Lobi</button>
                    <button class="btn-gold" data-as="rematch">🔄 Main Lagi</button>
                  </div>
                </div>
              </div>`
            : ''
        }
      </div>
    `;
  }

  private syncHudDom() {
    const active = this.ants[this.activeSeat];
    if (!active) return;

    const windEl = this.root.querySelector('#as-wind-el');
    if (windEl) {
      const abs = Math.abs(this.wind).toFixed(1);
      windEl.textContent = this.wind === 0 ? 'Angin 0.0' : this.wind < 0 ? `◀◀ Angin ${abs}` : `Angin ${abs} ▶▶`;
    }
    const timerEl = this.root.querySelector('#as-timer-el');
    if (timerEl) {
      timerEl.textContent = `⏱ ${Math.ceil(this.turnTimer)}d`;
      timerEl.classList.toggle('low', this.turnTimer <= 8);
    }
    const bannerEl = this.root.querySelector('#as-banner-el');
    if (bannerEl) {
      bannerEl.textContent =
        this.phase === 'aim'
          ? `Giliran: ${active.name}${active.isBot ? ' (Bot berpikir...)' : ''}`
          : this.phase === 'firing'
            ? '💥 Tembakan Meluncur!'
            : 'Menunggu hasil...';
    }
    const angleEl = this.root.querySelector('#as-angle-el');
    if (angleEl) angleEl.textContent = `${Math.round(active.angle)}°`;

    const fill = this.root.querySelector<HTMLElement>('#as-power-fill');
    if (fill) fill.style.width = `${this.charging ? this.chargePower : 0}%`;
    const prev = this.root.querySelector<HTMLElement>('#as-power-prev');
    if (prev) {
      if (active.lastPower !== null) {
        prev.style.display = 'block';
        prev.style.left = `${active.lastPower}%`;
      } else {
        prev.style.display = 'none';
      }
    }
    const plab = this.root.querySelector('#as-power-label');
    if (plab) {
      plab.textContent = this.charging
        ? `Tenaga: ${Math.round(this.chargePower)}%`
        : active.lastPower !== null
          ? `Tahan SPASI / TEMBAK (terakhir: ${active.lastPower}%)`
          : 'Tahan SPASI atau tombol TEMBAK';
    }
    const meters = this.root.querySelector('#as-meters-el');
    if (meters) {
      meters.textContent = `HP: ${active.hp}/${active.maxHp} · Stamina: ${Math.round(active.stamina)} · Energi: ${active.energy}`;
    }

    const can = this.isMyControl();
    this.root.querySelectorAll<HTMLButtonElement>('.as-weapon-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.wid === active.weapon);
      b.disabled = !can;
    });
    this.root.querySelectorAll<HTMLButtonElement>('.as-item-btn').forEach((b) => {
      const id = b.dataset.iid as ItemId;
      const def = ITEMS[id];
      const used = active.usedItems.includes(id);
      b.classList.toggle('active', used);
      b.disabled = !can || used || active.energy < def.energyCost || (id === 'heal' && active.healCharges <= 0);
    });
    const fBtn = this.root.querySelector<HTMLButtonElement>('#as-fire-btn');
    if (fBtn) {
      fBtn.disabled = !can && !this.charging;
      fBtn.classList.toggle('charging', this.charging);
    }
  }

  private bindCanvas() {
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#as-canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.syncHudDom();
  }

  private bindEvents() {
    // Fix accidental template remnant inside renderLobby (clean fallback cover)
    const modeSel = this.root.querySelector<HTMLSelectElement>('#as-local-mode');
    modeSel?.addEventListener('change', () => {
      this.localMode = modeSel.value as typeof this.localMode;
      this.render();
    });
    const diffSel = this.root.querySelector<HTMLSelectElement>('#as-bot-diff');
    diffSel?.addEventListener('change', () => {
      this.botDiff = diffSel.value as BotDifficulty;
    });
    const jc = this.root.querySelector<HTMLInputElement>('#as-join-code');
    jc?.addEventListener('input', () => (this.joinCode = jc.value.toUpperCase()));

    this.root.querySelectorAll<HTMLElement>('[data-as]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const act = el.dataset.as;
        if (!act) return;
        e.stopPropagation();
        switch (act) {
          case 'hub': this.onBackToHub(); return;
          case 'tab': this.tab = el.dataset.tab as 'local' | 'host' | 'join'; this.render(); return;
          case 'map':
            this.selectedMap = el.dataset.map as MapId;
            if (this.isOnline && this.mp.role === 'host') this.syncOnlineLobby();
            this.render();
            return;
          case 'mute': setArenaMuted(!isArenaMuted()); this.render(); return;
          case 'start-local': this.startLocalMatch(); return;
          case 'rematch': this.startLocalMatch(); return;
          case 'create-room':
            this.mp
              .hostRoom(this.myPlayerId, this.myName, '#ef4444')
              .then((code) => {
                this.onlineCode = code;
                this.onlineHostId = this.myPlayerId;
                this.onlineLobby = [
                  { id: this.myPlayerId, name: this.myName, isHost: true, isBot: false, botDifficulty: 'normal', team: 0, color: '#ef4444', connected: true },
                ];
                this.render();
              })
              .catch(() => {});
            return;
          case 'join-room':
            this.mp
              .joinRoom(this.joinCode, this.myPlayerId, this.myName, '#0ea5e9')
              .then(() => {
                this.onlineCode = normalizeRoomCode(this.joinCode);
                this.render();
              })
              .catch(() => {});
            return;
          case 'start-online':
            if (this.mp.role === 'host' && this.onlineLobby.length === 2) {
              const seed = Math.floor(Math.random() * 999999);
              const ants: AntConfig[] = this.onlineLobby.map((p, i) => ({
                id: p.id,
                name: p.name,
                team: (i === 0 ? 0 : 1) as 0 | 1,
                isBot: false,
                botDifficulty: 'normal',
                color: i === 0 ? '#ef4444' : '#0ea5e9',
                hatColor: i === 0 ? '#fde047' : '#a7f3d0',
              }));
              this.isOnline = true;
              this.mp.send({ type: 'START_MATCH', mapId: this.selectedMap, seed, ants });
              this.initMatch(this.selectedMap, seed, ants);
            }
            return;
          case 'leave-room': this.mp.destroy(); this.onlineCode = ''; this.onlineLobby = []; this.render(); return;
          case 'leave-game':
            this.stopLoop();
            this.mp.destroy();
            this.isOnline = false;
            this.screen = 'lobby';
            this.render();
            return;
          case 'weapon': this.selectWeapon(el.dataset.wid as WeaponId); return;
          case 'item': this.useItem(el.dataset.iid as ItemId); return;
          case 'ang-up': {
            const a = this.ants[this.activeSeat];
            if (a && this.isMyControl()) {
              a.angle = Math.min(85, a.angle + 3);
              this.syncHudDom();
            }
            return;
          }
          case 'ang-down': {
            const a = this.ants[this.activeSeat];
            if (a && this.isMyControl()) {
              a.angle = Math.max(5, a.angle - 3);
              this.syncHudDom();
            }
            return;
          }
        }
      });
    });

    // Touch/mouse hold for Fire & Walk
    const fBtn = this.root.querySelector<HTMLButtonElement>('#as-fire-btn');
    if (fBtn) {
      fBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.startCharging();
      });
      fBtn.addEventListener('pointerup', () => this.releaseShot());
      fBtn.addEventListener('pointerleave', () => {
        if (this.charging) this.releaseShot();
      });
    }
    const wl = this.root.querySelector('#as-walk-left');
    wl?.addEventListener('pointerdown', () => this.keys.add('arrowleft'));
    wl?.addEventListener('pointerup', () => this.keys.delete('arrowleft'));
    wl?.addEventListener('pointerleave', () => this.keys.delete('arrowleft'));
    const wr = this.root.querySelector('#as-walk-right');
    wr?.addEventListener('pointerdown', () => this.keys.add('arrowright'));
    wr?.addEventListener('pointerup', () => this.keys.delete('arrowright'));
    wr?.addEventListener('pointerleave', () => this.keys.delete('arrowright'));

    if (this.screen === 'game') this.bindCanvas();
  }
}
