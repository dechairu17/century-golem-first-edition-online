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
import {
  HATS,
  PETS,
  WINGS,
  addReward,
  attemptForge,
  getForgeInfo,
  loadProfile,
  saveProfile,
  xpNeededForLevel,
} from '../game/profile';
import { arenaSfx, isArenaMuted, setArenaMuted } from '../game/sound';
import { ArenaMultiplayer, normalizeRoomCode } from '../net/multiplayer';
import type {
  AntConfig,
  AntState,
  BotDifficulty,
  HatId,
  ItemId,
  LobbyPlayer,
  MapId,
  MatchResult,
  PetId,
  PlayerProfile,
  ShotCommand,
  WeaponId,
  WingId,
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
  isPow: boolean;
  isPetOrb: boolean;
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
  private tab: 'local' | 'forge' | 'host' | 'join' = 'local';
  private selectedMap: MapId = 'meadow';
  private myName = 'Semut 1';
  private myPlayerId = `as-${Math.random().toString(36).slice(2, 9)}`;
  private profile: PlayerProfile = loadProfile();
  private forgeMsg = '';
  private forgeOk = false;

  private localMode: 'boss-pve' | '1v1-bot' | '1v1-local' | '2v2-bot' = 'boss-pve';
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
  private isBossBattle = false;
  private matchResult: MatchResult | null = null;

  // Real-time simulation
  private phase: 'aim' | 'firing' | 'settling' | 'ended' = 'aim';
  private projectiles: Projectile[] = [];
  private shotQueue: Array<{ shot: ShotCommand; delay: number; angleOffset?: number; isPetOrb?: boolean }> = [];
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
        this.isBossBattle = false;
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
      onFire: (shot) => this.executeShotLocal(shot),
      onTurnSync: (msg) => {
        this.activeSeat = msg.activeSeat;
        this.wind = msg.wind;
        this.turnNumber = msg.turnNumber;
        this.turnTimer = 30;
        this.phase = 'aim';
        for (const inc of msg.ants) {
          const loc = this.ants.find((x) => x.id === inc.id);
          if (loc) {
            loc.hp = inc.hp;
            loc.alive = inc.alive;
            loc.x = inc.x;
            loc.y = inc.y;
            loc.stamina = inc.stamina;
            loc.energy = inc.energy;
            loc.rage = inc.rage;
            loc.powActive = false;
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
    this.isBossBattle = this.localMode === 'boss-pve';
    const me: AntConfig = {
      id: 'a1',
      name: this.myName || 'Semut Ku',
      team: 0,
      isBot: false,
      botDifficulty: 'normal',
      color: this.profile.bodyColor,
      hatColor: '#fde047',
      hat: this.profile.hat,
      wing: this.profile.wing,
      pet: this.profile.pet,
      forgeLevel: this.profile.forgeLevel,
      maxHp: 1000 + (this.profile.level - 1) * 60,
    };

    const cfgs: AntConfig[] = [me];
    if (this.localMode === 'boss-pve') {
      cfgs.push(
        { id: 'ally1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: 'normal', color: '#f97316', hatColor: '#fef08a', hat: 'bandana', wing: 'none', pet: 'bee', forgeLevel: 2, maxHp: 900 },
        { id: 'boss', name: 'Ratu Kumbang', team: 1, isBot: true, isBoss: true, botDifficulty: this.botDiff, color: '#6b21a8', hatColor: '#fde047', hat: 'crown', wing: 'fire', pet: 'none', forgeLevel: 4, maxHp: 2100 },
      );
    } else if (this.localMode === '1v1-bot') {
      cfgs.push({
        id: 'b1', name: 'Bot Rival', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#a7f3d0', hat: 'wizard', wing: 'fairy', pet: 'firefly', forgeLevel: Math.max(0, this.profile.forgeLevel - 1),
      });
    } else if (this.localMode === '1v1-local') {
      cfgs.push({
        id: 'a2', name: 'Pemain 2', team: 1, isBot: false, botDifficulty: 'normal', color: '#0ea5e9', hatColor: '#f9a8d4', hat: 'crown', wing: 'angel', pet: 'bee', forgeLevel: 0,
      });
    } else {
      cfgs.push(
        { id: 'b1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: this.botDiff, color: '#f97316', hatColor: '#fef08a', hat: 'bandana', wing: 'none', pet: 'bee', forgeLevel: 1 },
        { id: 'b2', name: 'Bot Biru', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#bae6fd', hat: 'wizard', wing: 'fairy', pet: 'firefly', forgeLevel: 2 },
        { id: 'b3', name: 'Bot Ungu', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#8b5cf6', hatColor: '#ddd6fe', hat: 'crown', wing: 'none', pet: 'none', forgeLevel: 2 },
      );
    }
    this.initMatch(this.selectedMap, Math.floor(Math.random() * 999999), cfgs);
  }

  private initMatch(mapId: MapId, seed: number, configs: AntConfig[]) {
    this.mapId = mapId;
    this.mask = generateMapMask(mapId, seed);
    this.paintTerrainBitmap(seed);

    const team0Xs = configs.filter((c) => c.team === 0).length === 1 ? [210] : [165, 290];
    const team1Xs = configs.filter((c) => c.team === 1).length === 1 ? [960] : [900, 1025];
    let t0i = 0;
    let t1i = 0;

    this.ants = configs.map((c, idx) => {
      const x = c.team === 0 ? team0Xs[t0i++] : team1Xs[t1i++];
      const sy = findSurfaceY(this.mask, x, 60) ?? 320;
      const maxHp = c.maxHp ?? 1000;
      return {
        ...c,
        isBoss: Boolean(c.isBoss),
        hat: c.hat ?? 'explorer',
        wing: c.wing ?? 'none',
        pet: c.pet ?? 'none',
        forgeLevel: c.forgeLevel ?? 0,
        seatIndex: idx,
        x,
        y: sy,
        facing: c.team === 0 ? 1 : -1,
        angle: 45,
        hp: maxHp,
        maxHp,
        alive: true,
        stamina: 100,
        maxStamina: 100,
        energy: 100,
        maxEnergy: 100,
        rage: c.isBoss ? 25 : 40, // slight starting rage so POW arrives quickly!
        powActive: false,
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
    this.botThinkTimer = 1.05;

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
          const c = depth <= 15 ? topC : depth <= 95 ? midC : deepC;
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

    // Classic hand-painted surface details (grass tufts, tiny flowers/mushrooms/pebbles)
    tctx.save();
    for (let x = 14; x < WORLD_W - 14; x += 18 + Math.floor(rng() * 14)) {
      let sy = -1;
      for (let y = 40; y < WORLD_H - 10; y++) {
        if (this.mask[y * WORLD_W + x] === 1) {
          sy = y;
          break;
        }
      }
      if (sy < 0) continue;

      if (this.mapId === 'meadow') {
        tctx.strokeStyle = rng() > 0.4 ? '#22c55e' : '#16a34a';
        tctx.lineWidth = 2;
        tctx.beginPath();
        tctx.moveTo(x, sy + 1);
        tctx.lineTo(x - 4, sy - 6 - rng() * 5);
        tctx.moveTo(x, sy + 1);
        tctx.lineTo(x + 3, sy - 5 - rng() * 5);
        tctx.stroke();
        if (rng() > 0.68) {
          tctx.fillStyle = rng() > 0.5 ? '#fde047' : '#f9a8d4';
          tctx.beginPath();
          tctx.arc(x + 2, sy - 7, 2.8, 0, Math.PI * 2);
          tctx.fill();
        }
      } else if (this.mapId === 'mushroom') {
        if (rng() > 0.55) {
          tctx.fillStyle = '#fef3c7';
          tctx.fillRect(x - 1.5, sy - 6, 3, 7);
          tctx.fillStyle = rng() > 0.5 ? '#ec4899' : '#a855f7';
          tctx.beginPath();
          tctx.arc(x, sy - 6, 5.5, Math.PI, 0);
          tctx.closePath();
          tctx.fill();
        } else {
          tctx.fillStyle = '#c4b5fd';
          tctx.beginPath();
          tctx.arc(x, sy - 1, 2.2, 0, Math.PI * 2);
          tctx.fill();
        }
      } else {
        tctx.fillStyle = rng() > 0.5 ? '#b45309' : '#78350f';
        tctx.beginPath();
        tctx.ellipse(x, sy + 1, 4 + rng() * 3, 2.5, 0, 0, Math.PI * 2);
        tctx.fill();
      }
    }
    tctx.restore();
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
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === ' ' && !this.charging && this.isMyControl()) this.startCharging();
    if (this.isMyControl()) {
      if (k === '1') this.useItem('plus1');
      if (k === '2') this.useItem('plus2');
      if (k === '3') this.useItem('dmg50');
      if (k === '4') this.useItem('teleport');
      if (k === '5') this.useItem('heal');
      if (k === 'p') this.togglePow();
      if (k === 'q') this.cycleWeapon(-1);
      if (k === 'e') this.cycleWeapon(1);
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.key.toLowerCase());
    if (e.key === ' ' && this.charging) this.releaseShot();
  }

  private cycleWeapon(dir: 1 | -1) {
    const active = this.ants[this.activeSeat];
    if (!active) return;
    const order: WeaponId[] = ['bazooka', 'mortar', 'cluster'];
    const idx = order.indexOf(active.weapon);
    this.selectWeapon(order[(idx + dir + order.length) % order.length]);
  }

  private togglePow() {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl() || active.rage < 100) return;
    active.powActive = !active.powActive;
    if (active.powActive) {
      arenaSfx.powerup();
      this.spawnFloat(active.x, active.y - 44, '⚡ POW SIAP!', '#fde047');
    }
    this.syncHudDom();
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
      isPow: active.powActive,
      forgeLevel: active.forgeLevel,
      petBonus: active.pet !== 'none' && !active.teleportActive,
    };
    if (active.powActive) {
      active.rage = 0;
      active.powActive = false;
    }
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
      this.spawnFloat(ant.x, ant.y - 42, `+${healAmt} HP`, '#10b981');
      arenaSfx.heal();
      if (isLocal) this.syncHudDom();
      return true;
    }
    this.spawnFloat(ant.x, ant.y - 42, `${def.icon} ${def.shortLabel}!`, def.color);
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

    if (shot.isPow) {
      // Classic 3-way glowing POW Super Skill!
      for (const angOff of [-6, 0, 6]) {
        this.shotQueue.push({ shot, delay: 0.08, angleOffset: angOff });
      }
    } else {
      const totalShots = shot.isTeleport ? 1 : 1 + shot.extraShots;
      for (let i = 0; i < totalShots; i++) {
        this.shotQueue.push({ shot, delay: i * 0.34 });
      }
    }
    // Companion Pet fires a cute bonus orb!
    if (shot.petBonus && !shot.isTeleport) {
      this.shotQueue.push({ shot, delay: 0.55, isPetOrb: true });
    }
    this.syncHudDom();
  }

  private spawnProjectileFromShot(shot: ShotCommand, angleOffset = 0, isPetOrb = false) {
    const { vx, vy } = launchVelocity(shot.angle + angleOffset, shot.power, shot.facing);
    this.projectiles.push({
      x: shot.x + shot.facing * (isPetOrb ? -14 : 16),
      y: shot.y - (isPetOrb ? 38 : 22),
      vx,
      vy,
      ownerId: shot.playerId,
      weapon: shot.weapon,
      dmgMultiplier: shot.dmgMultiplier * (1 + shot.forgeLevel * 0.06) * (shot.isPow ? 1.3 : 1),
      isTeleport: shot.isTeleport,
      isSub: false,
      isPow: shot.isPow,
      isPetOrb,
      hasSplit: false,
      age: 0,
      trail: [],
    });
    arenaSfx.fire();
  }

  private update(dt: number) {
    if (this.screen !== 'game') return;

    for (const l of this.windLeaves) {
      l.x += (this.wind * 26 + 10) * l.speed * dt;
      l.y += 18 * l.speed * dt;
      if (l.x > WORLD_W + 20) l.x = -20;
      if (l.x < -20) l.x = WORLD_W + 20;
      if (l.y > WORLD_H + 10) l.y = -10;
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.hurtTimer > 0) a.hurtTimer = Math.max(0, a.hurtTimer - dt);
      if (!isSolid(this.mask, a.x, a.y + 1)) {
        a.y += 220 * dt;
        if (a.y > WORLD_H + 40) {
          a.alive = false;
          a.hp = 0;
          this.spawnFloat(Math.max(50, Math.min(WORLD_W - 50, a.x)), WORLD_H - 60, 'JATUH! KO!', '#ef4444');
          arenaSfx.ko();
        }
      }
    }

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
            active.weapon = active.isBoss ? 'mortar' : plan.weapon;
            if (plan.usePlus1) this.applyItemLocal(active, 'plus1', false);
            if (plan.useDmg50) this.applyItemLocal(active, 'dmg50', false);
            const usePow = active.isBoss && active.rage >= 100;
            if (usePow) active.rage = 0;
            this.executeShotLocal({
              playerId: active.id,
              x: active.x,
              y: active.y,
              facing: plan.facing,
              angle: plan.angle,
              power: plan.power,
              weapon: active.weapon,
              extraShots: active.isBoss ? 1 : active.pendingShots,
              dmgMultiplier: active.isBoss ? 0.72 : active.dmgMultiplier,
              isTeleport: false,
              isPow: usePow,
              forgeLevel: active.forgeLevel,
              petBonus: active.pet !== 'none',
            });
          } else {
            this.endTurn();
          }
        }
      }
    }

    if (this.phase === 'firing') {
      for (const item of this.shotQueue) item.delay -= dt;
      while (this.shotQueue.length > 0 && this.shotQueue[0].delay <= 0) {
        const next = this.shotQueue.shift()!;
        this.spawnProjectileFromShot(next.shot, next.angleOffset ?? 0, Boolean(next.isPetOrb));
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.vx += this.wind * WIND_ACCEL * dt;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 20) p.trail.shift();

      if (!p.isTeleport && !p.isPetOrb && p.weapon === 'cluster' && !p.isSub && !p.hasSplit && p.vy > 20 && p.age > 0.25) {
        p.hasSplit = true;
        for (const offset of [-90, 90]) {
          this.projectiles.push({ ...p, vx: p.vx + offset, vy: p.vy - 40, isSub: true, trail: [] });
        }
      }

      if (p.x < -80 || p.x > WORLD_W + 80 || p.y > WORLD_H + 80) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (const a of this.ants) {
        if (!a.alive) continue;
        if (a.id === p.ownerId && p.age < 0.25) continue;
        const hitR = a.isBoss ? ANT_RADIUS + 20 : ANT_RADIUS + 5;
        if (Math.hypot(p.x - a.x, p.y - (a.y - (a.isBoss ? 24 : 12))) <= hitR) {
          hit = true;
          break;
        }
      }
      if (!hit && p.age > 0.08 && isSolid(this.mask, p.x, p.y)) hit = true;

      if (hit) {
        if (p.isTeleport) {
          const owner = this.ants.find((a) => a.id === p.ownerId);
          if (owner && owner.alive) {
            owner.x = Math.max(30, Math.min(WORLD_W - 30, p.x));
            owner.y = Math.max(30, p.y - 16);
            this.spawnBurst(owner.x, owner.y, '#38bdf8', 16);
            this.spawnFloat(owner.x, owner.y - 30, '✈️ Mendarat!', '#0ea5e9');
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
      if (this.settleTimer <= 0 && !this.checkMatchEnd() && (!this.isOnline || this.mp.role === 'host')) {
        this.endTurn();
      }
    }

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
    const nx = Math.max(18, Math.min(WORLD_W - 18, ant.x + dir * 92 * dt));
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
    const craterR = p.isPetOrb ? 18 : p.isPow ? w.craterRadius + 14 : w.craterRadius;
    const blastR = p.isPetOrb ? 48 : p.isPow ? w.blastRadius + 24 : w.blastRadius;
    carveCrater(this.mask, p.x, p.y, craterR);

    const tctx = this.terrainCtx;
    tctx.save();
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = 'rgba(40, 20, 10, 0.55)';
    tctx.beginPath();
    tctx.arc(p.x, p.y, craterR + 6, 0, Math.PI * 2);
    tctx.fill();
    tctx.globalCompositeOperation = 'destination-out';
    tctx.beginPath();
    tctx.arc(p.x, p.y, craterR, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    arenaSfx.boom(w.id === 'mortar' || p.isPow);
    this.shakeTimer = p.isPow ? 0.42 : 0.26;
    this.shakeMag = p.isPow ? 13 : w.id === 'mortar' ? 10 : 6;
    this.spawnBurst(p.x, p.y, p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : w.color, p.isPow ? 38 : 18);

    const shooter = this.ants.find((x) => x.id === p.ownerId);
    for (const a of this.ants) {
      if (!a.alive) continue;
      const dist = Math.hypot(a.x - p.x, a.y - (a.isBoss ? 24 : 12) - p.y);
      const effBlast = a.isBoss ? blastR + 22 : blastR;
      if (dist <= effBlast) {
        const falloff = 1 - (dist / effBlast) * 0.55;
        const baseDmg = p.isPetOrb
          ? PETS[shooter?.pet ?? 'ladybug'].bonusDmg
          : w.damage;
        const dmg = Math.max(15, Math.round(baseDmg * falloff * p.dmgMultiplier));
        a.hp = Math.max(0, a.hp - dmg);
        a.hurtTimer = 0.65;
        a.rage = Math.min(100, a.rage + 26);
        if (shooter && shooter.id !== a.id) shooter.rage = Math.min(100, shooter.rage + 22);

        this.spawnFloat(a.x, a.y - (a.isBoss ? 68 : 40), p.isPetOrb ? `Pet -${dmg}` : `-${dmg}`, p.isPow ? '#fde047' : '#ef4444');
        if (a.hp <= 0) {
          a.alive = false;
          this.spawnBurst(a.x, a.y - 16, '#fde047', 30);
          this.spawnFloat(a.x, a.y - 62, 'KO! 💥', '#fb7185');
          arenaSfx.ko();
        }
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 240;
      this.particles.push({
        x, y,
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
    this.floatTexts.push({ x, y, vy: -48, text, color, life: 1.3, maxLife: 1.3 });
  }

  private checkMatchEnd(): boolean {
    const alive0 = this.ants.some((a) => a.team === 0 && a.alive);
    const alive1 = this.ants.some((a) => a.team === 1 && a.alive);
    if (!alive0 || !alive1) {
      this.phase = 'ended';
      const winningTeam = alive0 ? 0 : alive1 ? 1 : 'draw';
      let rewardCoins = 0;
      let rewardStones = 0;
      let rewardXp = 0;
      if (winningTeam === 0 && !this.isOnline) {
        rewardCoins = this.isBossBattle ? 190 : 110;
        rewardStones = this.isBossBattle ? 4 : 2;
        rewardXp = this.isBossBattle ? 90 : 50;
        addReward(this.profile, rewardCoins, rewardStones, rewardXp, this.isBossBattle);
      } else if (!this.isOnline) {
        rewardCoins = 40;
        rewardStones = 1;
        rewardXp = 20;
        this.profile.coins += rewardCoins;
        this.profile.stones += rewardStones;
        saveProfile(this.profile);
      }
      this.matchResult = {
        winningTeam,
        winnerNames: winningTeam === 'draw' ? [] : this.ants.filter((a) => a.team === winningTeam).map((a) => a.name),
        turns: this.turnNumber,
        rewardCoins,
        rewardStones,
        rewardXp,
        isBossBattle: this.isBossBattle,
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
    a.powActive = false;

    if (this.isOnline && this.mp.role === 'host') {
      this.mp.send({ type: 'TURN_SYNC', activeSeat: this.activeSeat, wind: this.wind, turnNumber: this.turnNumber, ants: this.ants });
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
      const m = this.shakeMag * (this.shakeTimer / 0.35);
      ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
    }

    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, meta.skyTop);
    sky.addColorStop(1, meta.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Sun glow
    ctx.fillStyle = 'rgba(255, 252, 220, 0.55)';
    ctx.beginPath();
    ctx.arc(1020, 110, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 253, 240, 0.92)';
    ctx.beginPath();
    ctx.arc(1020, 110, 40, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    for (const [cx, cy, r] of [[190, 95, 32], [540, 130, 26], [830, 88, 30]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.85, cy + 4, r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.8, cy + 6, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wind leaves
    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(249,168,212,0.88)' : 'rgba(254,240,138,0.85)';
    for (const l of this.windLeaves) {
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, l.size, l.size * 0.5, this.wind * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant parallax mountain silhouettes (classic Flash web-game depth!)
    ctx.fillStyle = this.mapId === 'canyon' ? 'rgba(180,83,9,0.22)' : this.mapId === 'mushroom' ? 'rgba(109,40,217,0.20)' : 'rgba(14,116,144,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    ctx.lineTo(0, 420);
    ctx.quadraticCurveTo(180, 270, 380, 395);
    ctx.quadraticCurveTo(600, 235, 830, 375);
    ctx.quadraticCurveTo(1040, 260, WORLD_W, 400);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();

    ctx.drawImage(this.terrainCanvas, 0, 0);

    // Aim dotted preview
    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive && this.isMyControl()) {
      const rad = (active.angle * Math.PI) / 180;
      ctx.fillStyle = active.powActive ? '#fde047' : 'rgba(255,255,255,0.9)';
      for (let i = 1; i <= 6; i++) {
        const dist = 28 + i * 16;
        ctx.beginPath();
        ctx.arc(
          active.x + Math.cos(rad) * dist * active.facing,
          active.y - 22 - Math.sin(rad) * dist,
          Math.max(2, 5 - i * 0.45),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }

    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.isBoss) this.drawQueenBoss(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
      else this.drawChibiAnt(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
    }

    for (const p of this.projectiles) {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const alpha = (i + 1) / p.trail.length;
        ctx.fillStyle = p.isPow
          ? `rgba(253,224,71,${alpha * 0.85})`
          : p.isPetOrb
            ? `rgba(56,189,248,${alpha * 0.75})`
            : p.isTeleport
              ? `rgba(125,211,252,${alpha * 0.75})`
              : `rgba(255,255,255,${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, (p.isPow ? 4 : 2) + alpha * (p.isPow ? 7 : 5), 0, Math.PI * 2);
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
        ctx.fillStyle = p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : WEAPONS[p.weapon].color;
        ctx.strokeStyle = p.isPow ? '#fde047' : '#1e1b4b';
        ctx.lineWidth = p.isPow ? 3 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.isPow ? 11 : p.isPetOrb ? 6 : p.isSub ? 5.5 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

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

  private drawQueenBoss(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 180;
    ctx.save();
    ctx.translate(a.x, a.y);

    // Flapping giant wings
    const flap = Math.sin(t * 2) * 0.25;
    ctx.fillStyle = 'rgba(233, 213, 255, 0.72)';
    ctx.strokeStyle = '#6b21a8';
    ctx.lineWidth = 2.5;
    ctx.save();
    ctx.translate(0, -38);
    ctx.rotate(-0.6 + flap);
    ctx.beginPath();
    ctx.ellipse(-28, -8, 30, 14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(0, -38);
    ctx.rotate(0.6 - flap);
    ctx.beginPath();
    ctx.ellipse(28, -8, 30, 14, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Carapace body
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : '#581c87';
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, -28, 36, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing golden crown
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-18, -50);
    ctx.lineTo(-14, -70);
    ctx.lineTo(-4, -56);
    ctx.lineTo(0, -74);
    ctx.lineTo(6, -56);
    ctx.lineTo(16, -70);
    ctx.lineTo(18, -50);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-14, -28, 7, 0, Math.PI * 2);
    ctx.arc(4, -28, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(-16, -28, 3.5, 0, Math.PI * 2);
    ctx.arc(2, -28, 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (isActive) {
      ctx.fillStyle = '#fde047';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`⏱ ${Math.ceil(this.turnTimer)}`, 0, -84);
    }
    ctx.restore();
  }

  private drawChibiAnt(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 220;
    const forgeInfo = getForgeInfo(a.forgeLevel);
    ctx.save();
    ctx.translate(a.x, a.y);

    // Weapon aura glow from Forge (+3/+6/+9/+12!)
    if (a.forgeLevel >= 3) {
      ctx.save();
      ctx.strokeStyle = forgeInfo.auraColor;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.45 + Math.sin(t * 2) * 0.2;
      ctx.beginPath();
      ctx.arc(0, -20, 26 + Math.sin(t * 3) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Companion Pet floating beside ant!
    if (a.pet !== 'none') {
      const petBob = Math.sin(t * 1.8) * 5;
      const px = -a.facing * 26;
      const py = -38 + petBob;
      ctx.fillStyle = PETS[a.pet].color;
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px + a.facing * 2, py - 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active turn indicator + countdown
    if (isActive) {
      const bob = Math.sin(t) * 4;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -58 + bob);
      ctx.lineTo(-8, -70 + bob);
      ctx.lineTo(8, -70 + bob);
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
    ctx.strokeStyle = a.powActive ? '#fde047' : '#0f172a';
    ctx.lineWidth = a.powActive ? 3 : 2;
    ctx.fillRect(0, -5.5, 25, 11);
    ctx.strokeRect(0, -5.5, 25, 11);
    ctx.fillStyle = a.powActive ? '#ec4899' : WEAPONS[a.weapon].color;
    ctx.fillRect(19, -6.5, 7, 13);
    ctx.restore();

    ctx.save();
    ctx.scale(a.facing, 1);

    // Wings!
    if (a.wing !== 'none') {
      const flap = Math.sin(t * 2.5) * 0.25;
      ctx.save();
      ctx.translate(-8, -18);
      ctx.rotate(-0.5 + flap);
      ctx.fillStyle = WINGS[a.wing].color;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(-10, -4, 12, 6, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Fluttering Scarf
    const scarfWave = Math.sin(t * 2 + this.wind) * 3;
    ctx.strokeStyle = a.team === 0 ? '#fde047' : '#7dd3fc';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -13);
    ctx.quadraticCurveTo(-14, -12 + scarfWave, -22, -7 + scarfWave);
    ctx.stroke();

    // Legs
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.6;
    for (const lx of [-7, 0, 7]) {
      ctx.beginPath();
      ctx.moveTo(lx, -8);
      ctx.lineTo(lx - 2, 0);
      ctx.stroke();
    }

    // Cute Chibi Body & Head
    ctx.fillStyle = a.hurtTimer > 0 ? '#fda4af' : a.color;
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(-9, -12, 8.5, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3, -19, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Waving Antennae
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, -30);
    ctx.quadraticCurveTo(8, -39, 13, -37 + Math.sin(t) * 2);
    ctx.stroke();

    // Customizable Hat
    if (a.hat === 'explorer') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(3, -22, 11.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (a.hat === 'crown') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-7, -28);
      ctx.lineTo(-6, -39);
      ctx.lineTo(1, -32);
      ctx.lineTo(4, -41);
      ctx.lineTo(9, -32);
      ctx.lineTo(13, -38);
      ctx.lineTo(13, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (a.hat === 'wizard') {
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath();
      ctx.moveTo(-10, -27);
      ctx.lineTo(16, -27);
      ctx.lineTo(4, -47);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-9, -27, 24, 5.5);
    }

    // Expressive Glossy Eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8, -19, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(9.2, -19, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8.5, -20.2, 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // HP Bar & Name
    const bw = 50;
    const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(a.x - bw / 2, a.y - 49, bw, 7);
    ctx.fillStyle = a.team === 0 ? '#ef4444' : '#0ea5e9';
    ctx.fillRect(a.x - bw / 2 + 1, a.y - 48, (bw - 2) * ratio, 5);
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    const label = a.forgeLevel > 0 ? `${a.name} +${a.forgeLevel}` : a.name;
    ctx.strokeText(label, a.x, a.y - 53);
    ctx.fillStyle = '#1e1b4b';
    ctx.fillText(label, a.x, a.y - 53);
    ctx.restore();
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
          <div class="hero-subtitle">Dungeon Boss · Tempa Senjata · PvP Online</div>
          <img src="/art/cover_arena_semut.svg" alt="Arena Semut" style="width:min(390px,90vw);border-radius:16px;border:3px solid #fff;box-shadow:0 12px 30px rgba(30,41,82,0.24);margin-top:8px" />
        </div>

        <div class="lobby-card" style="max-width:740px">
          <div class="lobby-tabs" style="grid-template-columns:repeat(4,1fr)">
            <button class="lobby-tab ${this.tab === 'local' ? 'active' : ''}" data-as="tab" data-tab="local">🎮 Main / Boss</button>
            <button class="lobby-tab ${this.tab === 'forge' ? 'active' : ''}" data-as="tab" data-tab="forge">⚒️ Tempa & Kostum</button>
            <button class="lobby-tab ${this.tab === 'host' ? 'active' : ''}" data-as="tab" data-tab="host">🔒 Buat Room</button>
            <button class="lobby-tab ${this.tab === 'join' ? 'active' : ''}" data-as="tab" data-tab="join">🔒 Gabung</button>
          </div>
          <div class="lobby-body">
            <div class="as-profile-strip">
              <span>Lv.${this.profile.level} · XP ${this.profile.xp}/${xpNeededForLevel(this.profile.level)}</span>
              <span>🪙 ${this.profile.coins} Koin · 💎 ${this.profile.stones} Batu · ⚒️ +${this.profile.forgeLevel}</span>
              <span>🏆 ${this.profile.wins} Menang (${this.profile.bossWins} Boss)</span>
            </div>

            ${this.tab === 'local' ? this.renderLocalTab() : ''}
            ${this.tab === 'forge' ? this.renderForgeTab() : ''}
            ${this.tab === 'host' || this.tab === 'join' ? this.renderOnlineTab() : ''}
            ${this.netMsg && (this.tab === 'host' || this.tab === 'join') ? `<div class="status-banner ${this.netErr ? 'error' : ''}">${escapeHtml(this.netMsg)}</div>` : ''}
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
      <div class="form-grid">
        <label class="field-label">Mode Bermain
          <select class="field-select" id="as-local-mode">
            <option value="boss-pve" ${this.localMode === 'boss-pve' ? 'selected' : ''}>👑 Dungeon Boss: Lawan Ratu Kumbang (Hadiah Besar!)</option>
            <option value="1v1-bot" ${this.localMode === '1v1-bot' ? 'selected' : ''}>Duel 1v1 vs Bot AI</option>
            <option value="1v1-local" ${this.localMode === '1v1-local' ? 'selected' : ''}>Duel 1v1 Lokal (2 Pemain 1 Layar)</option>
            <option value="2v2-bot" ${this.localMode === '2v2-bot' ? 'selected' : ''}>Seru 2v2 Bersama Bot Kawan</option>
          </select>
        </label>
        ${
          this.localMode !== '1v1-local'
            ? `<label class="field-label">Tingkat Kesulitan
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

  private renderForgeTab(): string {
    const info = getForgeInfo(this.profile.forgeLevel);
    return `
      <div class="as-plaza-stage">
        <div class="as-pedestal">
          <svg width="130" height="106" viewBox="0 0 130 106" aria-label="Preview Karakter Semut">
            ${this.profile.forgeLevel >= 3 ? `<circle cx="65" cy="56" r="42" fill="none" stroke="${info.auraColor}" stroke-width="5" opacity="0.55" stroke-dasharray="8 5"/>` : ''}
            ${this.profile.pet !== 'none' ? `<circle cx="28" cy="34" r="10" fill="${PETS[this.profile.pet].color}" stroke="#1e1b4b" stroke-width="2"/><circle cx="31" cy="32" r="2.5" fill="#fff"/>` : ''}
            ${this.profile.wing !== 'none' ? `<ellipse cx="42" cy="56" rx="18" ry="9" transform="rotate(-28 42 56)" fill="${WINGS[this.profile.wing].color}" stroke="#334155" stroke-width="2"/>` : ''}
            <ellipse cx="52" cy="66" rx="14" ry="11" fill="${this.profile.bodyColor}" stroke="#1e1b4b" stroke-width="2.5"/>
            <circle cx="68" cy="52" r="18" fill="${this.profile.bodyColor}" stroke="#1e1b4b" stroke-width="2.5"/>
            <path d="M70,35 Q76,22 86,25" fill="none" stroke="#1e1b4b" stroke-width="2.4" stroke-linecap="round"/>
            ${
              this.profile.hat === 'crown'
                ? `<path d="M56,42 L57,26 L64,34 L69,22 L74,34 L81,26 L81,42 Z" fill="#fbbf24" stroke="#1e1b4b" stroke-width="2"/>`
                : this.profile.hat === 'wizard'
                  ? `<path d="M51,42 L85,42 L69,16 Z" fill="#6d28d9" stroke="#1e1b4b" stroke-width="2.2"/>`
                  : this.profile.hat === 'bandana'
                    ? `<rect x="52" y="38" width="33" height="7" rx="3" fill="#e11d48" stroke="#1e1b4b" stroke-width="2"/>`
                    : `<path d="M56,42 A16,14 0 0 1 80,42 Z" fill="#fde047" stroke="#1e1b4b" stroke-width="2.2"/>`
            }
            <circle cx="75" cy="52" r="6" fill="#fff"/><circle cx="77" cy="52" r="3" fill="#0f172a"/><circle cx="75.5" cy="50.5" r="1.3" fill="#fff"/>
            <line x1="54" y1="77" x2="50" y2="90" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
            <line x1="66" y1="70" x2="66" y2="90" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
            <line x1="74" y1="68" x2="78" y2="90" stroke="#1e1b4b" stroke-width="3.5" stroke-linecap="round"/>
          </svg>
          <span class="as-pedestal-name">${escapeHtml(this.myName)} +${this.profile.forgeLevel}</span>
        </div>
        <div class="as-forge-box" style="margin-bottom:0">
          <div>
            <div style="font-size:11px;font-weight:800;color:#92400e;text-transform:uppercase">Ruang Tempa Senjata</div>
            <div class="as-forge-level">+${this.profile.forgeLevel} <small style="font-size:13px;color:#64748b">(${info.auraLabel})</small></div>
            <div style="font-size:12px;font-weight:700;color:#78350f;margin-top:3px">
              Bonus ATK: <b>+${this.profile.forgeLevel * 6}%</b> · Peluang Sukses: <b>${Math.round(info.successRate * 100)}%</b>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;align-items:flex-end">
            <span style="font-size:11.5px;font-weight:800;color:#78350f">Biaya: 💎 ${info.stoneCost} Batu · 🪙 ${info.coinCost} Koin</span>
            <button class="btn-gold" data-as="do-forge" ${this.profile.forgeLevel >= 12 ? 'disabled' : ''}>
              ${this.profile.forgeLevel >= 12 ? 'Maksimal +12!' : `Tempa ke +${this.profile.forgeLevel + 1} ⚒️`}
            </button>
          </div>
        </div>
      </div>
      ${this.forgeMsg ? `<div class="status-banner ${this.forgeOk ? '' : 'error'}" style="margin:0 0 12px">${escapeHtml(this.forgeMsg)}</div>` : ''}

      <div class="as-custom-grid">
        <label class="field-label">Helm / Topi
          <select class="field-select" id="as-hat-sel">
            ${(Object.keys(HATS) as HatId[])
              .map((id) => `<option value="${id}" ${this.profile.hat === id ? 'selected' : ''}>${HATS[id].icon} ${HATS[id].name}</option>`)
              .join('')}
          </select>
        </label>
        <label class="field-label">Sayap
          <select class="field-select" id="as-wing-sel">
            ${(Object.keys(WINGS) as WingId[])
              .map((id) => `<option value="${id}" ${this.profile.wing === id ? 'selected' : ''}>${WINGS[id].icon} ${WINGS[id].name}</option>`)
              .join('')}
          </select>
        </label>
        <label class="field-label">Pet Pendamping
          <select class="field-select" id="as-pet-sel">
            ${(Object.keys(PETS) as PetId[])
              .map((id) => `<option value="${id}" ${this.profile.pet === id ? 'selected' : ''}>${PETS[id].icon} ${PETS[id].name}</option>`)
              .join('')}
          </select>
        </label>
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
    const boss = this.ants.find((a) => a.isBoss);
    return `
      <div class="as-shell">
        <header class="as-hud">
          <div class="as-hud-left">
            <button class="as-hud-btn" data-as="hub">🏠 Katalog</button>
            <span class="as-brand">ARENA SEMUT</span>
            <span class="hud-pill" style="background:#451a03;color:#fde68a;border-color:#d97706">${MAPS[this.mapId].name}</span>
          </div>
          <div class="as-hud-center">
            <span class="as-wind-dial" id="as-wind-el"></span>
            <span class="as-timer-orb" id="as-timer-el"></span>
          </div>
          <div class="as-hud-right">
            <button class="as-hud-btn" data-as="mute">${isArenaMuted() ? '🔇 Suara' : '🔊 Suara'}</button>
            <button class="as-hud-btn" data-as="leave-game">🚪 Keluar</button>
          </div>
        </header>

        <div class="as-stage">
          <canvas class="as-canvas" id="as-canvas" width="${WORLD_W}" height="${WORLD_H}"></canvas>
          <div class="as-stage-banner" id="as-banner-el">Giliran: ${active ? escapeHtml(active.name) : ''}</div>
          ${
            boss && boss.alive
              ? `<div class="as-boss-bar" id="as-boss-bar">
                  <span>👑 Ratu Kumbang</span>
                  <div class="as-boss-track"><div class="as-boss-fill" id="as-boss-fill" style="width:${(boss.hp / boss.maxHp) * 100}%"></div></div>
                  <span id="as-boss-hp">${boss.hp}/${boss.maxHp}</span>
                </div>`
              : ''
          }
        </div>

        <section class="as-console">
          <div class="as-angle-box">
            <svg class="as-dial-svg" viewBox="0 0 100 54" aria-hidden="true">
              <path d="M10,48 A40,40 0 0 1 90,48" fill="#fef9c3" stroke="#d97706" stroke-width="3"/>
              <path d="M18,48 A32,32 0 0 1 82,48" fill="none" stroke="rgba(180,83,9,0.25)" stroke-width="1.5" stroke-dasharray="3 3"/>
              <line id="as-dial-needle" x1="50" y1="48" x2="78" y2="20" stroke="#dc2626" stroke-width="3.5" stroke-linecap="round"/>
              <circle cx="50" cy="48" r="5" fill="#78350f"/>
            </svg>
            <div class="as-angle-val" id="as-angle-el">45°</div>
            <div class="as-angle-btns">
              <button class="as-mini-btn" data-as="ang-down">−</button>
              <button class="as-mini-btn" data-as="ang-up">+</button>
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
                  return `<button class="as-item-btn" data-as="item" data-iid="${iid}">
                    <span class="as-item-key">${it.hotkey}</span>
                    <span class="as-item-icon">${it.icon}</span>
                    <span>${it.shortLabel}</span>
                  </button>`;
                })
                .join('')}
              <button class="as-pow-btn" id="as-pow-btn" data-as="pow" title="Tekan P saat Amarah 100%!">
                <span>⚡ POW</span>
                <small id="as-pow-pct">0%</small>
              </button>
            </div>

            <div class="as-power-wrap">
              <div class="as-power-fill" id="as-power-fill" style="width:0%"></div>
              <div class="as-power-prev" id="as-power-prev" style="display:none"></div>
              <div class="as-power-label" id="as-power-label">Tahan SPASI atau tombol TEMBAK</div>
            </div>

            <div class="as-mini-meters" id="as-meters-el"></div>
          </div>

          <div class="as-fire-col">
            <div style="display:flex;gap:5px">
              <button class="as-mini-btn" id="as-walk-left">◀</button>
              <button class="as-mini-btn" id="as-walk-right">▶</button>
            </div>
            <button class="as-fire-btn" id="as-fire-btn">TEMBAK!</button>
          </div>
        </section>

        <div class="as-hint-row"><b>A/D</b> jalan · <b>W/S</b> sudut · <b>Q/E</b> senjata · <b>1–5</b> item · <b>P</b> POW Super · tahan <b>SPASI</b> tembak!</div>

        ${
          this.matchResult
            ? `<div class="modal-backdrop">
                <div class="modal-card" style="text-align:center">
                  <div style="font-size:44px">🏆</div>
                  <h2>${this.matchResult.winningTeam === 'draw' ? 'Seri!' : `${escapeHtml(this.matchResult.winnerNames.join(' & '))} Menang!`}</h2>
                  <p class="modal-sub">Selesai dalam ${this.matchResult.turns} giliran.</p>
                  ${
                    this.matchResult.rewardCoins
                      ? `<div class="status-banner" style="margin-bottom:12px">🎁 Hadiah: <b>+${this.matchResult.rewardCoins} Koin</b> · <b>+${this.matchResult.rewardStones} Batu Tempa</b> · <b>+${this.matchResult.rewardXp} XP</b></div>`
                      : ''
                  }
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
    const needle = this.root.querySelector<SVGLineElement>('#as-dial-needle');
    if (needle) {
      const rad = (active.angle * Math.PI) / 180;
      const x2 = 50 + Math.cos(rad) * 34 * active.facing;
      const y2 = 48 - Math.sin(rad) * 34;
      needle.setAttribute('x2', x2.toFixed(1));
      needle.setAttribute('y2', y2.toFixed(1));
    }

    const boss = this.ants.find((a) => a.isBoss);
    const bossFill = this.root.querySelector<HTMLElement>('#as-boss-fill');
    const bossHp = this.root.querySelector('#as-boss-hp');
    if (boss && bossFill && bossHp) {
      bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      bossHp.textContent = `${boss.hp}/${boss.maxHp}`;
    }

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
      meters.textContent = `HP: ${active.hp}/${active.maxHp} · Stamina: ${Math.round(active.stamina)} · Energi: ${active.energy} · Tempa: +${active.forgeLevel}`;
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
    const powBtn = this.root.querySelector<HTMLButtonElement>('#as-pow-btn');
    const powPct = this.root.querySelector('#as-pow-pct');
    if (powBtn && powPct) {
      powPct.textContent = `${Math.round(active.rage)}%`;
      powBtn.classList.toggle('ready', active.rage >= 100 && !active.powActive);
      powBtn.classList.toggle('active', active.powActive);
      powBtn.disabled = !can || active.rage < 100;
    }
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
    const modeSel = this.root.querySelector<HTMLSelectElement>('#as-local-mode');
    modeSel?.addEventListener('change', () => {
      this.localMode = modeSel.value as typeof this.localMode;
      this.render();
    });
    const diffSel = this.root.querySelector<HTMLSelectElement>('#as-bot-diff');
    diffSel?.addEventListener('change', () => {
      this.botDiff = diffSel.value as BotDifficulty;
    });
    const hatSel = this.root.querySelector<HTMLSelectElement>('#as-hat-sel');
    hatSel?.addEventListener('change', () => {
      this.profile.hat = hatSel.value as HatId;
      saveProfile(this.profile);
      this.render();
    });
    const wingSel = this.root.querySelector<HTMLSelectElement>('#as-wing-sel');
    wingSel?.addEventListener('change', () => {
      this.profile.wing = wingSel.value as WingId;
      saveProfile(this.profile);
      this.render();
    });
    const petSel = this.root.querySelector<HTMLSelectElement>('#as-pet-sel');
    petSel?.addEventListener('change', () => {
      this.profile.pet = petSel.value as PetId;
      saveProfile(this.profile);
      this.render();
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
          case 'tab': this.tab = el.dataset.tab as typeof this.tab; this.forgeMsg = ''; this.render(); return;
          case 'map':
            this.selectedMap = el.dataset.map as MapId;
            if (this.isOnline && this.mp.role === 'host') this.syncOnlineLobby();
            this.render();
            return;
          case 'do-forge': {
            const res = attemptForge(this.profile);
            this.forgeMsg = res.message;
            this.forgeOk = Boolean(res.ok && res.succeeded);
            if (this.forgeOk) arenaSfx.powerup();
            this.render();
            return;
          }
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
              this.isBossBattle = false;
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
          case 'pow': this.togglePow(); return;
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
