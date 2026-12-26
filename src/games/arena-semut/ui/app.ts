import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { getDisplayNameFromUser } from '../../../auth/auth';
import {
  ANT_RADIUS,
  ATTACK_MODES,
  FALL_DMG_SPEED,
  GRAVITY,
  ITEMS,
  KNOCK_BASE,
  KNOCK_SCALE,
  MAPS,
  MAX_ENERGY,
  WALK_ENERGY_PER_STEP,
  WALK_STEP_PX,
  WEAPONS,
  WIND_ACCEL,
  WORLD_H,
  WORLD_W,
  carveCrater,
  findSurfaceY,
  generateMapMask,
  getAttackMode,
  isSolid,
  launchVelocity,
  mulberry32,
} from '../game/physics';
import { computeBotShot } from '../game/ai';
import {
  BODY_COLORS,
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
  AttackModeId,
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

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface CloudObj {
  x: number;
  y: number;
  scale: number;
  speed: number;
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
  private motes: AmbientMote[] = [];
  private clouds: CloudObj[] = [];
  private hillFlowers: Array<{ x: number; h: number; color: string; phase: number }> = [];
  private shakeTimer = 0;
  private shakeMag = 0;
  private settleTimer = 0;
  private botThinkTimer = 0;
  private charging = false;
  private draggingAim = false;
  private chargePower = 0;
  private chargeDir = 1;
  private walkDistAccum = 0;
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

    this.initAmbientScenery(1337);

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
          a.energy = msg.energy;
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
      onSetMode: (playerId, mode) => {
        const a = this.ants.find((x) => x.id === playerId);
        if (a) a.attackMode = mode;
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
            loc.vx = 0;
            loc.vy = 0;
            loc.energy = inc.energy;
            loc.rage = inc.rage;
            loc.powActive = false;
            loc.attackMode = 'normal';
            loc.usedItems = [];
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

  private initAmbientScenery(seed: number) {
    const rng = mulberry32(seed);
    this.motes = [];
    for (let i = 0; i < 20; i++) {
      this.motes.push({
        x: rng() * WORLD_W,
        y: 60 + rng() * (WORLD_H - 160),
        r: 2 + rng() * 3.4,
        speed: 0.65 + rng() * 0.9,
        phase: rng() * Math.PI * 2,
      });
    }
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({
        x: (i / 6) * (WORLD_W + 260) - 100 + rng() * 80,
        y: 55 + rng() * 145,
        scale: 0.65 + rng() * 0.6,
        speed: 7 + rng() * 11,
      });
    }
    this.hillFlowers = [];
    const palette = ['#fb7185', '#fde047', '#fb923c', '#c084fc'];
    for (let i = 0; i < 8; i++) {
      this.hillFlowers.push({
        x: 110 + i * 140 + (rng() - 0.5) * 38,
        h: 34 + rng() * 34,
        color: palette[i % palette.length],
        phase: rng() * Math.PI * 2,
      });
    }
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
    this.initAmbientScenery(seed);
    this.mask = generateMapMask(mapId, seed);
    this.paintTerrainBitmap(seed);

    const team0Xs = configs.filter((c) => c.team === 0).length === 1 ? [190] : [155, 295];
    const team1Xs = configs.filter((c) => c.team === 1).length === 1 ? [1010] : [895, 1035];
    let t0i = 0;
    let t1i = 0;

    this.ants = configs.map((c, idx) => {
      let x = c.team === 0 ? team0Xs[t0i++] : team1Xs[t1i++];
      let sy = findSurfaceY(this.mask, x, 60);
      if (sy === null) {
        // Fallback scan away from any scenic gap so spawns are always grounded
        for (let off = 8; off <= 120; off += 8) {
          const left = findSurfaceY(this.mask, x - off, 60);
          if (left !== null) { x -= off; sy = left; break; }
          const right = findSurfaceY(this.mask, x + off, 60);
          if (right !== null) { x += off; sy = right; break; }
        }
      }
      sy = sy ?? 340;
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
        vx: 0,
        vy: 0,
        walking: false,
        walkPhase: 0,
        facing: c.team === 0 ? 1 : -1,
        angle: 45,
        hp: maxHp,
        maxHp,
        alive: true,
        energy: MAX_ENERGY,
        maxEnergy: MAX_ENERGY,
        rage: c.isBoss ? 25 : 40,
        powActive: false,
        weapon: 'bazooka',
        attackMode: 'normal',
        lastPower: null,
        usedItems: [],
        teleportActive: false,
        hurtTimer: 0,
        expr: 'idle',
        exprTimer: 0,
        squash: 0,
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
    this.draggingAim = false;
    this.chargePower = 0;
    this.walkDistAccum = 0;
    this.botThinkTimer = 0.95;

    this.screen = 'game';
    this.render();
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
    const rimC = parseHex(meta.groundRim);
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
          const c = depth <= 11 ? topC : depth <= 18 ? rimC : depth <= 95 ? midC : deepC;
          // subtle cartoon pebbles inside soil
          const pebble = depth > 24 && Math.sin(x * 0.25 + y * 0.17) * Math.cos(y * 0.21 - x * 0.08) > 0.72 ? 14 : 0;
          d[p] = Math.max(0, Math.min(255, c[0] + grain + pebble));
          d[p + 1] = Math.max(0, Math.min(255, c[1] + grain + pebble));
          d[p + 2] = Math.max(0, Math.min(255, c[2] + grain + pebble));
          d[p + 3] = 255;
        } else {
          depth = 0;
        }
      }
    }
    tctx.putImageData(img, 0, 0);

    // Crisp cartoon surface tufts / tiny flowers / glowing mushrooms / pebbles
    tctx.save();
    for (let x = 14; x < WORLD_W - 14; x += 20 + Math.floor(rng() * 14)) {
      for (let y = 80; y < WORLD_H - 12; y++) {
        if (this.mask[y * WORLD_W + x] === 1 && this.mask[(y - 1) * WORLD_W + x] === 0) {
          if (this.mapId === 'meadow') {
            tctx.strokeStyle = rng() > 0.45 ? '#22c55e' : '#15803d';
            tctx.lineWidth = 2.4;
            tctx.lineCap = 'round';
            tctx.beginPath();
            tctx.moveTo(x, y + 1);
            tctx.lineTo(x - 4, y - 6 - rng() * 5);
            tctx.moveTo(x, y + 1);
            tctx.lineTo(x + 3, y - 5 - rng() * 5);
            tctx.stroke();
            if (rng() > 0.72) {
              tctx.fillStyle = rng() > 0.5 ? '#fde047' : '#fb7185';
              tctx.beginPath();
              tctx.arc(x + 2, y - 8, 3.2, 0, Math.PI * 2);
              tctx.fill();
              tctx.fillStyle = '#fffbeb';
              tctx.beginPath();
              tctx.arc(x + 2, y - 8, 1.3, 0, Math.PI * 2);
              tctx.fill();
            }
          } else if (this.mapId === 'mushroom') {
            if (rng() > 0.62) {
              tctx.fillStyle = '#fef3c7';
              tctx.fillRect(x - 1.8, y - 7, 3.6, 8);
              tctx.fillStyle = rng() > 0.5 ? '#ec4899' : '#a855f7';
              tctx.beginPath();
              tctx.arc(x, y - 7, 6, Math.PI, 0);
              tctx.closePath();
              tctx.fill();
            }
          } else {
            tctx.fillStyle = rng() > 0.5 ? '#d97706' : '#92400e';
            tctx.beginPath();
            tctx.ellipse(x, y + 1, 4.5 + rng() * 3, 2.8, 0, 0, Math.PI * 2);
            tctx.fill();
          }
          y += 45; // skip rest of this pad before checking deeper soil
        }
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

    if (k === 'escape') {
      this.charging = false;
      this.draggingAim = false;
      this.syncHudDom();
      return;
    }

    if (k === ' ' && !this.charging && !this.draggingAim && this.isMyControl()) this.startCharging();
    if (this.isMyControl()) {
      const active = this.ants[this.activeSeat];
      if (active && e.shiftKey && (k === 'w' || k === 'arrowup')) {
        active.angle = Math.min(85, Math.round((active.angle + 5) / 5) * 5);
        this.syncHudDom();
      } else if (active && e.shiftKey && (k === 's' || k === 'arrowdown')) {
        active.angle = Math.max(5, Math.round((active.angle - 5) / 5) * 5);
        this.syncHudDom();
      }
      if (k === 'f') this.useItem('teleport');
      if (k === 'h') this.useItem('heal');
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

  private selectAttackMode(modeId: AttackModeId) {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    const def = getAttackMode(modeId);
    if (active.energy < def.energyCost) return;
    active.attackMode = modeId;
    if (active.powActive && modeId !== 'normal') active.powActive = false;
    arenaSfx.powerup();
    if (this.isOnline) this.mp.send({ type: 'SET_MODE', playerId: active.id, mode: modeId });
    this.syncHudDom();
  }

  private togglePow() {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl() || active.rage < 100) return;
    active.powActive = !active.powActive;
    if (active.powActive) {
      active.attackMode = 'normal';
      arenaSfx.powerup();
      this.spawnFloat(active.x, active.y - 46, '⚡ POW SIAP!', '#fde047');
    }
    this.syncHudDom();
  }

  private startCharging() {
    if (!this.isMyControl() || this.charging) return;
    this.charging = true;
    this.chargePower = 12;
    this.chargeDir = 1;
    const active = this.ants[this.activeSeat];
    if (active) active.expr = 'aim';
    this.syncHudDom();
  }

  private releaseShot() {
    if ((!this.charging && !this.draggingAim) || !this.isMyControl()) {
      this.charging = false;
      this.draggingAim = false;
      return;
    }
    this.charging = false;
    this.draggingAim = false;
    const active = this.ants[this.activeSeat];
    const power = Math.max(12, Math.min(100, Math.round(this.chargePower)));
    active.lastPower = power;

    const shot: ShotCommand = {
      playerId: active.id,
      x: active.x,
      y: active.y,
      facing: active.facing,
      angle: Math.round(active.angle),
      power,
      weapon: active.weapon,
      attackMode: active.powActive || active.teleportActive ? 'normal' : active.attackMode,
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

    ant.energy = Math.max(0, ant.energy - def.energyCost);
    ant.usedItems.push(itemId);
    // If remaining energy can no longer pay the selected attack mode, snap back to normal
    if (ant.energy < getAttackMode(ant.attackMode).energyCost) ant.attackMode = 'normal';

    if (itemId === 'teleport') {
      ant.teleportActive = true;
      ant.attackMode = 'normal';
    } else if (itemId === 'heal') {
      ant.healCharges -= 1;
      const healAmt = Math.min(280, ant.maxHp - ant.hp);
      ant.hp += healAmt;
      ant.expr = 'happy';
      ant.exprTimer = 1.1;
      ant.squash = 0.7;
      this.spawnFloat(ant.x, ant.y - 44, `+${healAmt} HP`, '#10b981');
      arenaSfx.heal();
      if (isLocal) this.syncHudDom();
      return true;
    }
    this.spawnFloat(ant.x, ant.y - 44, `${def.icon} ${def.shortLabel}!`, def.color);
    arenaSfx.powerup();
    if (isLocal) this.syncHudDom();
    return true;
  }

  private executeShotLocal(shot: ShotCommand) {
    const shooter = this.ants.find((a) => a.id === shot.playerId);
    const mode = getAttackMode(shot.attackMode);
    if (shooter) {
      shooter.x = shot.x;
      shooter.y = shot.y;
      shooter.facing = shot.facing;
      shooter.angle = shot.angle;
      shooter.lastPower = shot.power;
      shooter.squash = 1;
      shooter.expr = 'aim';
      shooter.exprTimer = 0.7;
      if (!shot.isTeleport && !shot.isPow) {
        shooter.energy = Math.max(0, shooter.energy - mode.energyCost);
      }
      shooter.attackMode = 'normal';
    }
    this.phase = 'firing';
    this.charging = false;
    this.draggingAim = false;
    this.shotQueue = [];

    if (shot.isPow) {
      for (const angOff of [-7, 0, 7]) {
        this.shotQueue.push({ shot, delay: 0.06, angleOffset: angOff });
      }
    } else if (shot.isTeleport) {
      this.shotQueue.push({ shot, delay: 0 });
    } else if (mode.simultaneous > 1) {
      // Wide spread shot (e.g. Sebar 3)
      for (let i = 0; i < mode.simultaneous; i++) {
        const angOff = (i - (mode.simultaneous - 1) / 2) * mode.spreadDeg;
        this.shotQueue.push({ shot, delay: 0.04, angleOffset: angOff });
      }
    } else {
      for (let i = 0; i < mode.shots; i++) {
        this.shotQueue.push({ shot, delay: i * 0.34 });
      }
    }
    if (shot.petBonus && !shot.isTeleport) {
      this.shotQueue.push({ shot, delay: 0.56, isPetOrb: true });
    }
    this.syncHudDom();
  }

  private spawnProjectileFromShot(shot: ShotCommand, angleOffset = 0, isPetOrb = false) {
    const mode = getAttackMode(shot.attackMode);
    const { vx, vy } = launchVelocity(shot.angle + angleOffset, shot.power, shot.facing);
    const modeMul = shot.isPow ? 1.3 : shot.isTeleport ? 1 : mode.damageMul;
    this.projectiles.push({
      x: shot.x + shot.facing * (isPetOrb ? -14 : 18),
      y: shot.y - (isPetOrb ? 38 : 22),
      vx,
      vy,
      ownerId: shot.playerId,
      weapon: shot.weapon,
      dmgMultiplier: modeMul * (1 + shot.forgeLevel * 0.06),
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

    // Ambient clouds & pollen
    for (const c of this.clouds) {
      c.x += (c.speed + this.wind * 3.5) * dt;
      if (c.x > WORLD_W + 180) c.x = -180;
      if (c.x < -180) c.x = WORLD_W + 180;
    }
    for (const m of this.motes) {
      m.phase += dt * 1.8;
      m.x += (this.wind * 18 + Math.sin(m.phase) * 14) * m.speed * dt;
      m.y += (8 + Math.cos(m.phase * 0.7) * 6) * m.speed * dt;
      if (m.x > WORLD_W + 16) m.x = -16;
      if (m.x < -16) m.x = WORLD_W + 16;
      if (m.y > WORLD_H) m.y = 40;
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    let anyAirborne = false;
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.hurtTimer > 0) a.hurtTimer = Math.max(0, a.hurtTimer - dt);
      if (a.squash > 0) a.squash = Math.max(0, a.squash - dt * 3.8);
      if (a.exprTimer > 0) {
        a.exprTimer -= dt;
        if (a.exprTimer <= 0 && a.alive) a.expr = 'idle';
      }
      a.walking = false;

      // Airborne knockback / gravity physics
      const grounded = isSolid(this.mask, a.x, a.y + 1) && a.vy >= 0;
      if (!grounded || a.vy < 0 || Math.abs(a.vx) > 2) {
        anyAirborne = true;
        a.vy += GRAVITY * 1.15 * dt;
        const nx = a.x + a.vx * dt;
        if (Math.abs(a.vx) > 1) {
          if (isSolid(this.mask, nx, a.y - 14)) {
            a.vx = 0;
          } else {
            a.x = nx;
          }
          a.vx *= Math.max(0, 1 - 1.4 * dt);
        }
        const ny = a.y + a.vy * dt;
        if (a.vy >= 0) {
          let landedY: number | null = null;
          for (let sy = Math.floor(a.y); sy <= Math.ceil(ny + 1); sy++) {
            if (isSolid(this.mask, a.x, sy)) {
              landedY = sy;
              break;
            }
          }
          if (landedY !== null) {
            const impactVy = a.vy;
            a.y = landedY;
            a.vy = 0;
            a.vx *= 0.25;
            if (Math.abs(a.vx) < 8) a.vx = 0;
            if (impactVy > FALL_DMG_SPEED && !a.isBoss) {
              const fallDmg = Math.min(180, Math.round((impactVy - FALL_DMG_SPEED) * 0.45));
              if (fallDmg >= 8) {
                a.hp = Math.max(0, a.hp - fallDmg);
                a.squash = 1;
                a.expr = 'hurt';
                a.exprTimer = 0.7;
                this.spawnFloat(a.x, a.y - 44, `-${fallDmg} Jatuh!`, '#f97316');
                if (a.hp <= 0) {
                  a.alive = false;
                  a.expr = 'ko';
                  arenaSfx.ko();
                }
              }
            } else if (impactVy > 140) {
              a.squash = 0.6;
            }
          } else {
            a.y = ny;
          }
        } else {
          if (isSolid(this.mask, a.x, ny - 24)) {
            a.vy = 0;
          } else {
            a.y = ny;
          }
        }

        if (a.x < -45 || a.x > WORLD_W + 45 || a.y > WORLD_H + 45) {
          a.alive = false;
          a.hp = 0;
          a.expr = 'ko';
          this.spawnFloat(Math.max(70, Math.min(WORLD_W - 70, a.x)), WORLD_H - 64, 'RING-OUT! KO!', '#ef4444');
          arenaSfx.ko();
        }
      }
    }

    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive) {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      if (this.turnTimer <= 0 && (!this.isOnline || this.mp.role === 'host')) {
        this.charging = false;
        this.draggingAim = false;
        this.endTurn();
        return;
      }

      if (this.isMyControl() && !this.draggingAim) {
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
            energy: active.energy,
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
            active.attackMode = active.isBoss ? 'double' : plan.attackMode;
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
              attackMode: usePow ? 'normal' : active.attackMode,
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
      if (p.trail.length > 22) p.trail.shift();

      if (!p.isTeleport && !p.isPetOrb && p.weapon === 'cluster' && !p.isSub && !p.hasSplit && p.vy > 20 && p.age > 0.25) {
        p.hasSplit = true;
        for (const offset of [-95, 95]) {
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
        if (a.id === p.ownerId && p.age < 0.24) continue;
        const hitR = a.isBoss ? ANT_RADIUS + 20 : ANT_RADIUS + 6;
        if (Math.hypot(p.x - a.x, p.y - (a.y - (a.isBoss ? 24 : 14))) <= hitR) {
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
            owner.vx = 0;
            owner.vy = 0;
            owner.expr = 'happy';
            owner.exprTimer = 0.9;
            owner.squash = 0.9;
            this.spawnBurst(owner.x, owner.y, '#38bdf8', 16);
            this.spawnFloat(owner.x, owner.y - 34, '✈️ Mendarat!', '#0284c7');
          }
        } else {
          this.explode(p);
        }
        this.projectiles.splice(i, 1);
      }
    }

    if (this.phase === 'firing' && this.shotQueue.length === 0 && this.projectiles.length === 0) {
      this.phase = 'settling';
      this.settleTimer = 0.9;
    }
    if (this.phase === 'settling') {
      this.settleTimer -= dt;
      const doneSettling = this.settleTimer <= 0 && (!anyAirborne || this.settleTimer <= -2.6);
      if (doneSettling && !this.checkMatchEnd() && (!this.isOnline || this.mp.role === 'host')) {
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
    if (ant.energy < WALK_ENERGY_PER_STEP) return false;
    const stepMove = 132 * dt;
    const nx = Math.max(18, Math.min(WORLD_W - 18, ant.x + dir * stepMove));
    for (let lift = -14; lift <= 12; lift++) {
      const ny = ant.y + lift;
      if (!isSolid(this.mask, nx, ny - 2) && isSolid(this.mask, nx, ny + 1)) {
        const dx = Math.abs(nx - ant.x);
        ant.x = nx;
        ant.y = ny;
        ant.walking = true;
        ant.walkPhase += dt * 15;
        this.walkDistAccum += dx;
        while (this.walkDistAccum >= WALK_STEP_PX && ant.energy >= WALK_ENERGY_PER_STEP) {
          this.walkDistAccum -= WALK_STEP_PX;
          ant.energy = Math.max(0, ant.energy - WALK_ENERGY_PER_STEP);
        }
        // Snap attack mode down to normal if energy dropped below cost
        if (ant.energy < getAttackMode(ant.attackMode).energyCost) {
          ant.attackMode = 'normal';
        }
        return true;
      }
    }
    return false;
  }

  private explode(p: Projectile) {
    const w = WEAPONS[p.weapon];
    const craterR = p.isPetOrb ? 18 : p.isPow ? w.craterRadius + 14 : w.craterRadius;
    const blastR = p.isPetOrb ? 50 : p.isPow ? w.blastRadius + 24 : w.blastRadius;
    carveCrater(this.mask, p.x, p.y, craterR);

    const tctx = this.terrainCtx;
    tctx.save();
    tctx.globalCompositeOperation = 'source-atop';
    tctx.fillStyle = 'rgba(59, 30, 10, 0.52)';
    tctx.beginPath();
    tctx.arc(p.x, p.y, craterR + 6, 0, Math.PI * 2);
    tctx.fill();
    tctx.globalCompositeOperation = 'destination-out';
    tctx.beginPath();
    tctx.arc(p.x, p.y, craterR, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    arenaSfx.boom(w.id === 'mortar' || p.isPow);
    this.shakeTimer = p.isPow ? 0.42 : 0.25;
    this.shakeMag = p.isPow ? 12 : w.id === 'mortar' ? 9 : 6;
    this.spawnBurst(p.x, p.y, p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : w.color, p.isPow ? 38 : 20);

    const shooter = this.ants.find((x) => x.id === p.ownerId);
    for (const a of this.ants) {
      if (!a.alive) continue;
      const bodyY = a.y - (a.isBoss ? 24 : 14);
      const dx = a.x - p.x;
      const dy = bodyY - p.y;
      const dist = Math.hypot(dx, dy);
      const effBlast = a.isBoss ? blastR + 22 : blastR;
      if (dist <= effBlast) {
        const falloff = 1 - (dist / effBlast) * 0.55;
        const baseDmg = p.isPetOrb ? PETS[shooter?.pet ?? 'ladybug'].bonusDmg : w.damage;
        const dmg = Math.max(15, Math.round(baseDmg * falloff * p.dmgMultiplier));
        a.hp = Math.max(0, a.hp - dmg);
        a.hurtTimer = 0.65;
        a.squash = 1;
        a.expr = 'hurt';
        a.exprTimer = 0.85;
        a.rage = Math.min(100, a.rage + 26);

        // Radial blast knockback!
        const nx = dist > 0.5 ? dx / dist : 0;
        const ny = dist > 0.5 ? dy / dist : -1;
        const knock = (KNOCK_BASE + KNOCK_SCALE * falloff) * (a.isBoss ? 0.22 : 1) * (p.isPetOrb ? 0.35 : 1);
        a.vx += nx * knock;
        a.vy += ny * knock - (a.isBoss ? 40 : 145);

        if (shooter && shooter.id !== a.id) {
          shooter.rage = Math.min(100, shooter.rage + 22);
          shooter.expr = 'happy';
          shooter.exprTimer = 1.0;
        }

        this.spawnFloat(a.x, a.y - (a.isBoss ? 70 : 44), p.isPetOrb ? `Pet -${dmg}` : `-${dmg}`, p.isPow ? '#fde047' : '#ef4444');
        if (a.hp <= 0) {
          a.alive = false;
          a.expr = 'ko';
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
        vy: Math.sin(ang) * spd - 65,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        size: 3.5 + Math.random() * 5,
        color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? color : '#fb7185',
        gravity: 340,
      });
    }
  }

  private spawnFloat(x: number, y: number, text: string, color: string) {
    this.floatTexts.push({ x, y, vy: -50, text, color, life: 1.3, maxLife: 1.3 });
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
    this.walkDistAccum = 0;
    this.botThinkTimer = 0.95;

    const a = this.ants[next];
    a.energy = a.maxEnergy;
    a.attackMode = 'normal';
    a.usedItems = [];
    a.teleportActive = false;
    a.powActive = false;

    if (this.isOnline && this.mp.role === 'host') {
      this.mp.send({ type: 'TURN_SYNC', activeSeat: this.activeSeat, wind: this.wind, turnNumber: this.turnNumber, ants: this.ants });
    }
    this.syncHudDom();
  }

  // ==================== MICRO-WORLD CANVAS RENDER ====================
  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const meta = MAPS[this.mapId];
    const nowSec = performance.now() / 1000;

    ctx.save();
    if (this.shakeTimer > 0) {
      const m = this.shakeMag * (this.shakeTimer / 0.35);
      ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
    }

    // 1. Vibrant cartoon sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, meta.skyTop);
    sky.addColorStop(0.55, meta.skyMid);
    sky.addColorStop(1, meta.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // 2. Rotating sunbeams & cheerful smiling sun/moon
    const sx = 1045;
    const sy = 104;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(nowSec * 0.14);
    ctx.strokeStyle = this.mapId === 'mushroom' ? 'rgba(233, 213, 255, 0.55)' : 'rgba(254, 240, 138, 0.72)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
      ctx.lineTo(Math.cos(a) * (i % 2 === 0 ? 84 : 74), Math.sin(a) * (i % 2 === 0 ? 84 : 74));
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(233,213,255,0.28)' : 'rgba(254,240,138,0.28)';
    ctx.beginPath();
    ctx.arc(sx, sy, 88, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.mapId === 'mushroom' ? '#ede9fe' : '#fde047';
    ctx.strokeStyle = this.mapId === 'mushroom' ? '#8b5cf6' : '#d97706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Happy sleepy-cute sun face
    ctx.fillStyle = this.mapId === 'mushroom' ? '#4c1d95' : '#78350f';
    ctx.beginPath();
    ctx.ellipse(sx - 13, sy - 4, 4, 5.5, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 13, sy - 4, 4, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.mapId === 'mushroom' ? '#4c1d95' : '#78350f';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(sx, sy + 5, 11, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sx - 22, sy + 8, 6, 3.6, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 22, sy + 8, 6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Fluffy cartoon clouds
    for (const c of this.clouds) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.scale, c.scale);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 56, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(-34, 6, 32, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(34, 6, 34, 17, 0, 0, Math.PI * 2);
      ctx.ellipse(2, -14, 28, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(186,230,253,0.45)';
      ctx.beginPath();
      ctx.ellipse(10, 14, 44, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Layered rolling hills
    ctx.fillStyle = meta.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    ctx.lineTo(0, 480);
    ctx.quadraticCurveTo(220, 355, 460, 465);
    ctx.quadraticCurveTo(720, 340, 970, 455);
    ctx.quadraticCurveTo(1110, 390, WORLD_W, 470);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = meta.hillNear;
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    ctx.lineTo(0, 535);
    ctx.quadraticCurveTo(300, 445, 620, 520);
    ctx.quadraticCurveTo(920, 435, WORLD_W, 530);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // 5. Swaying giant background flowers on meadow / mushrooms
    for (const fl of this.hillFlowers) {
      const sway = Math.sin(nowSec * 1.4 + fl.phase) * 0.12;
      ctx.save();
      ctx.translate(fl.x, 540);
      ctx.rotate(sway);
      if (this.mapId === 'meadow') {
        ctx.strokeStyle = '#3f8f3f';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -fl.h);
        ctx.stroke();
        ctx.fillStyle = fl.color;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 9, -fl.h + Math.sin(a) * 9, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, -fl.h, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.mapId === 'mushroom') {
        ctx.fillStyle = '#ede9fe';
        ctx.fillRect(-5, -fl.h, 10, fl.h);
        ctx.fillStyle = fl.color;
        ctx.beginPath();
        ctx.arc(0, -fl.h, 20, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Floating pollen / sparkles
    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(249,168,212,0.85)' : 'rgba(255,250,205,0.88)';
    for (const m of this.motes) {
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Destructible terrain bitmap
    ctx.drawImage(this.terrainCanvas, 0, 0);

    // 8. Aiming arc preview & slingshot indicator
    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive && this.isMyControl()) {
      if (this.draggingAim || this.charging) {
        // Ballistic preview dots (ignores wind so player still reads the wind dial!)
        const pwr = Math.max(12, Math.min(100, this.chargePower));
        const { vx: ivx, vy: ivy } = launchVelocity(active.angle, pwr, active.facing);
        let px = active.x + active.facing * 18;
        let py = active.y - 22;
        ctx.fillStyle = active.powActive ? '#fde047' : '#ffffff';
        ctx.strokeStyle = '#3b1e0a';
        ctx.lineWidth = 1.6;
        for (let i = 1; i <= 11; i++) {
          const tt = i * 0.06;
          const dx = px + ivx * tt;
          const dy = py + ivy * tt + 0.5 * GRAVITY * tt * tt;
          ctx.globalAlpha = Math.max(0.25, 1 - i * 0.075);
          ctx.beginPath();
          ctx.arc(dx, dy, Math.max(2.5, 5.5 - i * 0.25), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Floating angle/power pill right above active ant during drag/charge
        const pillText = `${Math.round(active.angle)}° · ${Math.round(pwr)}%`;
        ctx.font = '800 13px "Baloo 2", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#3b1e0a';
        ctx.beginPath();
        ctx.roundRect(active.x - 42, active.y - 96, 84, 24, 12);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.fillText(pillText, active.x, active.y - 79);
      } else {
        const rad = (active.angle * Math.PI) / 180;
        ctx.fillStyle = active.powActive ? '#fde047' : 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = 'rgba(59,30,10,0.6)';
        ctx.lineWidth = 1.4;
        for (let i = 1; i <= 5; i++) {
          const dist = 28 + i * 16;
          ctx.beginPath();
          ctx.arc(
            active.x + Math.cos(rad) * dist * active.facing,
            active.y - 22 - Math.sin(rad) * dist,
            Math.max(2.2, 5 - i * 0.4),
            0,
            Math.PI * 2,
          );
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // 9. Characters
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.isBoss) this.drawQueenBoss(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
      else this.drawChibiAnt(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
    }

    // 10. Projectiles
    for (const p of this.projectiles) {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const alpha = (i + 1) / p.trail.length;
        ctx.fillStyle = p.isPow
          ? `rgba(253,224,71,${alpha * 0.9})`
          : p.isPetOrb
            ? `rgba(56,189,248,${alpha * 0.78})`
            : p.isTeleport
              ? `rgba(125,211,252,${alpha * 0.78})`
              : `rgba(255,255,255,${alpha * 0.72})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, (p.isPow ? 4 : 2.2) + alpha * (p.isPow ? 7 : 5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      if (p.isTeleport) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(-10, -8);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : WEAPONS[p.weapon].color;
        ctx.strokeStyle = p.isPow ? '#fde047' : '#3b1e0a';
        ctx.lineWidth = p.isPow ? 3 : 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.isPow ? 11 : p.isPetOrb ? 6.5 : p.isSub ? 6 : 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11. Foreground framing giant grass blades (classic micro-world depth!)
    const fgColor1 = this.mapId === 'canyon' ? '#9a3412' : this.mapId === 'mushroom' ? '#4c1d95' : '#2e7d32';
    const fgColor2 = this.mapId === 'canyon' ? '#c2410c' : this.mapId === 'mushroom' ? '#6d28d9' : '#43a047';
    const drawBlade = (bx: number, by: number, tx: number, ty: number, w: number, col: string) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx - w, by);
      ctx.quadraticCurveTo(bx + (tx - bx) * 0.3, (by + ty) * 0.55, tx, ty);
      ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 + w * 0.6, (by + ty) * 0.55, bx + w, by);
      ctx.closePath();
      ctx.fill();
    };
    drawBlade(-8, WORLD_H + 10, 38, 430, 32, fgColor1);
    drawBlade(22, WORLD_H + 10, 92, 515, 22, fgColor2);
    drawBlade(WORLD_W + 8, WORLD_H + 10, WORLD_W - 42, 420, 34, fgColor1);
    drawBlade(WORLD_W - 22, WORLD_H + 10, WORLD_W - 96, 510, 22, fgColor2);

    // 12. Particles & floating combat numbers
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
      ctx.font = '800 22px "Baloo 2", sans-serif';
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 4.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawQueenBoss(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 180;
    const sq = a.squash * 0.14;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(1 + sq, 1 - sq);

    // Ground shadow
    ctx.fillStyle = 'rgba(28,42,18,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flapping wings
    const flap = Math.sin(t * 2) * 0.26;
    ctx.fillStyle = 'rgba(233, 213, 255, 0.78)';
    ctx.strokeStyle = '#581c87';
    ctx.lineWidth = 2.6;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(0, -38);
      ctx.rotate(dir * (0.58 - flap));
      ctx.beginPath();
      ctx.ellipse(dir * 28, -8, 30, 14, dir * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Carapace
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : '#6b21a8';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, -28, 36, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Golden Crown
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -50);
    ctx.lineTo(-14, -72);
    ctx.lineTo(-4, -56);
    ctx.lineTo(0, -76);
    ctx.lineTo(6, -56);
    ctx.lineTo(16, -72);
    ctx.lineTo(18, -50);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eyes
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-14, -28, 7.5, 0, Math.PI * 2);
    ctx.arc(4, -28, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.arc(-16, -28, 3.6, 0, Math.PI * 2);
    ctx.arc(2, -28, 3.6, 0, Math.PI * 2);
    ctx.fill();

    if (isActive) {
      ctx.fillStyle = '#fde047';
      ctx.font = '800 14px "Baloo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 3;
      ctx.strokeText(`⏱ ${Math.ceil(this.turnTimer)}`, 0, -86);
      ctx.fillText(`⏱ ${Math.ceil(this.turnTimer)}`, 0, -86);
    }
    ctx.restore();
  }

  private drawChibiAnt(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 220;
    const forgeInfo = getForgeInfo(a.forgeLevel);
    const sq = a.squash * 0.16;
    const blink = a.expr === 'idle' && Math.sin(t * 0.35 + a.seatIndex * 2.1) > 0.965;

    ctx.save();
    ctx.translate(a.x, a.y);

    // Soft ground shadow
    ctx.fillStyle = 'rgba(28,42,18,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Forge aura glow (+3/+6/+9/+12)
    if (a.forgeLevel >= 3) {
      ctx.save();
      ctx.strokeStyle = forgeInfo.auraColor;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.5 + Math.sin(t * 2) * 0.2;
      ctx.beginPath();
      ctx.arc(0, -20, 27 + Math.sin(t * 3) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Companion Pet
    if (a.pet !== 'none') {
      const petBob = Math.sin(t * 1.9 + a.seatIndex) * 5;
      const px = -a.facing * 27;
      const py = -39 + petBob;
      ctx.fillStyle = PETS[a.pet].color;
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px + a.facing * 2.5, py - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Turn arrow
    if (isActive) {
      const bob = Math.sin(t * 1.6) * 4;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -61 + bob);
      ctx.lineTo(-9, -74 + bob);
      ctx.lineTo(9, -74 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.save();
    ctx.scale(1 + sq, 1 - sq);

    // Cannon barrel
    ctx.save();
    ctx.translate(0, -19);
    const rad = (a.angle * Math.PI) / 180;
    ctx.rotate(a.facing === 1 ? -rad : Math.PI + rad);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = a.powActive ? '#fde047' : '#3b1e0a';
    ctx.lineWidth = a.powActive ? 3 : 2.3;
    ctx.fillRect(0, -5.5, 25, 11);
    ctx.strokeRect(0, -5.5, 25, 11);
    ctx.fillStyle = a.powActive ? '#ec4899' : WEAPONS[a.weapon].color;
    ctx.fillRect(19, -6.5, 7, 13);
    ctx.restore();

    ctx.save();
    ctx.scale(a.facing, 1);

    // Wings
    if (a.wing !== 'none') {
      const flap = Math.sin(t * 2.5) * 0.25;
      ctx.save();
      ctx.translate(-8, -19);
      ctx.rotate(-0.5 + flap);
      ctx.fillStyle = WINGS[a.wing].color;
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(-10, -4, 12.5, 6.5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Fluttering Scarf
    const scarfWave = Math.sin(t * 2.1 + this.wind) * 3.2;
    ctx.strokeStyle = a.team === 0 ? '#fde047' : '#7dd3fc';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -13);
    ctx.quadraticCurveTo(-14, -12 + scarfWave, -22, -7 + scarfWave);
    ctx.stroke();

    // Animated walking legs
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.8;
    const legOffsets = [-7, 0, 7];
    legOffsets.forEach((lx, i) => {
      const swing = a.walking ? Math.sin(a.walkPhase + i * 2.1) * 4.5 : 0;
      ctx.beginPath();
      ctx.moveTo(lx, -8);
      ctx.lineTo(lx - 2 + swing, 0);
      ctx.stroke();
    });

    // Cute Chibi Body & Head
    ctx.fillStyle = a.hurtTimer > 0 ? '#fda4af' : a.color;
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-9, -12, 8.8, 7.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3, -19, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Waving Antennae
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(4, -31);
    ctx.quadraticCurveTo(8, -40, 13, -38 + Math.sin(t) * 2);
    ctx.stroke();

    // Hat
    if (a.hat === 'explorer') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(3, -23, 12, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (a.hat === 'crown') {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-7, -29);
      ctx.lineTo(-6, -40);
      ctx.lineTo(1, -33);
      ctx.lineTo(4, -42);
      ctx.lineTo(9, -33);
      ctx.lineTo(13, -39);
      ctx.lineTo(13, -29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (a.hat === 'wizard') {
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath();
      ctx.moveTo(-10, -28);
      ctx.lineTo(16, -28);
      ctx.lineTo(4, -48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-9, -28, 24, 5.5);
    }

    // Expressive eyes & mouth!
    if (a.expr === 'ko') {
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -22); ctx.lineTo(11, -17);
      ctx.moveTo(11, -22); ctx.lineTo(6, -17);
      ctx.stroke();
    } else if (blink) {
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(5, -19); ctx.lineTo(11, -19);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, -19, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(9.4, -19, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8.6, -20.3, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    if (a.expr === 'hurt') {
      ctx.fillStyle = '#3b1e0a';
      ctx.beginPath();
      ctx.ellipse(9, -12, 2.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (a.expr === 'happy') {
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(8, -14, 3.2, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    // HP Bar & Name
    const bw = 54;
    const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = '#3b1e0a';
    ctx.beginPath();
    ctx.roundRect(a.x - bw / 2, a.y - 52, bw, 8, 4);
    ctx.fill();
    ctx.fillStyle = a.team === 0 ? '#ef4444' : '#0ea5e9';
    if (ratio > 0) {
      ctx.beginPath();
      ctx.roundRect(a.x - bw / 2 + 1.5, a.y - 50.5, Math.max(3, (bw - 3) * ratio), 5, 2.5);
      ctx.fill();
    }
    ctx.font = '800 11px "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    const label = a.forgeLevel > 0 ? `${a.name} +${a.forgeLevel}` : a.name;
    ctx.strokeText(label, a.x, a.y - 56);
    ctx.fillStyle = '#3b1e0a';
    ctx.fillText(label, a.x, a.y - 56);
    ctx.restore();
  }

  // ==================== DOM RENDER ====================
  private render() {
    this.root.innerHTML = this.screen === 'lobby' ? this.renderLobby() : this.renderGame();
    this.bindEvents();
  }

  private renderLobby(): string {
    return `
      <div class="as-lobby-wrap">
        <div class="as-lobby-hero">
          <div class="as-hero-pill">🐜 Artillery Kartun 2D · Energi 240</div>
          <h1 class="as-hero-title">ARENA SEMUT</h1>
          <div class="as-hero-sub">Drag-to-Aim · Platform Daun · Dungeon Boss · Tempa +12</div>
          <img src="/art/cover_arena_semut.svg" alt="Arena Semut" class="as-hero-cover" />
        </div>

        <div class="as-lobby-card">
          <div class="as-lobby-tabs">
            <button class="as-lobby-tab ${this.tab === 'local' ? 'active' : ''}" data-as="tab" data-tab="local">🎮 Main / Boss</button>
            <button class="as-lobby-tab ${this.tab === 'forge' ? 'active' : ''}" data-as="tab" data-tab="forge">⚒️ Tempa & Kostum</button>
            <button class="as-lobby-tab ${this.tab === 'host' ? 'active' : ''}" data-as="tab" data-tab="host">🔒 Buat Room</button>
            <button class="as-lobby-tab ${this.tab === 'join' ? 'active' : ''}" data-as="tab" data-tab="join">🔒 Gabung</button>
          </div>
          <div class="as-lobby-body">
            <div class="as-profile-strip">
              <span>⭐ Lv.${this.profile.level} · XP ${this.profile.xp}/${xpNeededForLevel(this.profile.level)}</span>
              <span>🪙 ${this.profile.coins} Koin · 💎 ${this.profile.stones} Batu · ⚒️ +${this.profile.forgeLevel}</span>
              <span>🏆 ${this.profile.wins} Menang (${this.profile.bossWins} Boss)</span>
            </div>

            ${this.tab === 'local' ? this.renderLocalTab() : ''}
            ${this.tab === 'forge' ? this.renderForgeTab() : ''}
            ${this.tab === 'host' || this.tab === 'join' ? this.renderOnlineTab() : ''}
            ${this.netMsg && (this.tab === 'host' || this.tab === 'join') ? `<div class="status-banner ${this.netErr ? 'error' : ''}">${escapeHtml(this.netMsg)}</div>` : ''}
          </div>
        </div>

        <div style="display:flex;gap:8px">
          <button class="as-btn-soft" data-as="hub">🏠 Katalog Game</button>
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
              <div class="as-map-swatch ${id}"></div>
              <div class="as-map-meta">
                <div class="as-map-name">${m.name}</div>
                <div class="as-map-desc">${m.desc}</div>
              </div>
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
        <div style="display:flex;justify-content:flex-end;margin-top:6px">
          <button class="as-btn-primary" data-as="start-local">Mulai Pertempuran ▶</button>
        </div>
      </div>
    `;
  }

  private renderForgeTab(): string {
    const info = getForgeInfo(this.profile.forgeLevel);
    return `
      <div class="as-plaza-stage">
        <div class="as-pedestal">
          <svg width="136" height="106" viewBox="0 0 130 106" aria-label="Preview Karakter Semut">
            ${this.profile.forgeLevel >= 3 ? `<circle cx="65" cy="56" r="42" fill="none" stroke="${info.auraColor}" stroke-width="5" opacity="0.65" stroke-dasharray="8 5"/>` : ''}
            ${this.profile.pet !== 'none' ? `<circle cx="28" cy="34" r="10.5" fill="${PETS[this.profile.pet].color}" stroke="#3b1e0a" stroke-width="2.2"/><circle cx="31" cy="32" r="2.6" fill="#fff"/>` : ''}
            ${this.profile.wing !== 'none' ? `<ellipse cx="42" cy="56" rx="18" ry="9" transform="rotate(-28 42 56)" fill="${WINGS[this.profile.wing].color}" stroke="#3b1e0a" stroke-width="2"/>` : ''}
            <ellipse cx="52" cy="66" rx="14" ry="11" fill="${this.profile.bodyColor}" stroke="#3b1e0a" stroke-width="2.6"/>
            <circle cx="68" cy="52" r="18" fill="${this.profile.bodyColor}" stroke="#3b1e0a" stroke-width="2.6"/>
            <path d="M70,35 Q76,22 86,25" fill="none" stroke="#3b1e0a" stroke-width="2.5" stroke-linecap="round"/>
            ${
              this.profile.hat === 'crown'
                ? `<path d="M56,42 L57,25 L64,34 L69,21 L74,34 L81,25 L81,42 Z" fill="#fbbf24" stroke="#3b1e0a" stroke-width="2.2"/>`
                : this.profile.hat === 'wizard'
                  ? `<path d="M50,42 L86,42 L69,15 Z" fill="#6d28d9" stroke="#3b1e0a" stroke-width="2.2"/>`
                  : this.profile.hat === 'bandana'
                    ? `<rect x="52" y="38" width="33" height="7" rx="3" fill="#e11d48" stroke="#3b1e0a" stroke-width="2"/>`
                    : `<path d="M56,42 A16,14 0 0 1 80,42 Z" fill="#fde047" stroke="#3b1e0a" stroke-width="2.2"/>`
            }
            <circle cx="75" cy="52" r="6" fill="#fff"/><circle cx="77" cy="52" r="3" fill="#0f172a"/><circle cx="75.5" cy="50.5" r="1.3" fill="#fff"/>
            <line x1="54" y1="77" x2="50" y2="90" stroke="#3b1e0a" stroke-width="3.6" stroke-linecap="round"/>
            <line x1="66" y1="70" x2="66" y2="90" stroke="#3b1e0a" stroke-width="3.6" stroke-linecap="round"/>
            <line x1="74" y1="68" x2="78" y2="90" stroke="#3b1e0a" stroke-width="3.6" stroke-linecap="round"/>
          </svg>
          <span class="as-pedestal-name">${escapeHtml(this.myName)} +${this.profile.forgeLevel}</span>
          <div class="as-swatch-row">
            ${BODY_COLORS.map(
              (c) =>
                `<button class="as-color-dot ${this.profile.bodyColor === c.hex ? 'active' : ''}" data-as="body-color" data-color="${c.hex}" title="${c.label}" style="background:${c.hex}"></button>`,
            ).join('')}
          </div>
        </div>
        <div class="as-forge-box">
          <div>
            <div style="font-size:11px;font-weight:800;color:#92400e;text-transform:uppercase">Ruang Tempa Senjata</div>
            <div class="as-forge-level">+${this.profile.forgeLevel} <small style="font-size:13px;color:#64748b">(${info.auraLabel})</small></div>
            <div style="font-size:12.5px;font-weight:800;color:#78350f;margin-top:4px">
              Bonus ATK: <b>+${this.profile.forgeLevel * 6}%</b> · Peluang Sukses: <b>${Math.round(info.successRate * 100)}%</b>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
            <span style="font-size:12px;font-weight:800;color:#78350f">Biaya: 💎 ${info.stoneCost} Batu · 🪙 ${info.coinCost} Koin</span>
            <button class="as-btn-primary" data-as="do-forge" ${this.profile.forgeLevel >= 12 ? 'disabled' : ''}>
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
          <button class="as-btn-primary" data-as="hub">🏠 Buka Katalog & Login</button>
        </div>
      `;
    }
    if (this.tab === 'host') {
      if (!this.onlineCode || this.mp.role !== 'host') {
        return `
          <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b> · Supabase Realtime</div>
          <div style="display:flex;justify-content:flex-end">
            <button class="as-btn-primary" data-as="create-room">Buat Room Arena Semut 🚀</button>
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
          <button class="as-btn-primary" data-as="start-online" ${this.onlineLobby.length !== 2 ? 'disabled' : ''}>Mulai (${this.onlineLobby.length}/2) ▶</button>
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
          <button class="as-btn-primary" data-as="join-room">Gabung Room →</button>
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
            <span class="as-hud-pill">${MAPS[this.mapId].name}</span>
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
              <path d="M10,48 A40,40 0 0 1 90,48" fill="#ffffff" stroke="#3b1e0a" stroke-width="3"/>
              <path d="M18,48 A32,32 0 0 1 82,48" fill="none" stroke="rgba(234,88,12,0.3)" stroke-width="1.5" stroke-dasharray="3 3"/>
              <line id="as-dial-needle" x1="50" y1="48" x2="78" y2="20" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
              <circle cx="50" cy="48" r="5" fill="#3b1e0a"/>
            </svg>
            <div class="as-angle-val" id="as-angle-el">45°</div>
            <div class="as-angle-btns">
              <button class="as-mini-btn" data-as="ang-down">−</button>
              <button class="as-mini-btn" data-as="ang-up">+</button>
            </div>
          </div>

          <div class="as-ctrl-mid">
            <div class="as-bar-row" style="justify-content:space-between">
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
                    return `<button class="as-util-btn" data-as="item" data-iid="${iid}" title="${it.name} (${it.energyCost} energi)">${it.icon} ${it.shortLabel} (${it.energyCost})</button>`;
                  })
                  .join('')}
                <button class="as-pow-btn" id="as-pow-btn" data-as="pow" title="Tekan P saat Amarah 100%!">
                  <span>⚡ POW</span>
                  <small id="as-pow-pct">0%</small>
                </button>
              </div>
            </div>

            <div class="as-energy-strip">
              <div class="as-energy-track">
                <div class="as-energy-fill" id="as-energy-fill" style="width:100%"></div>
                <div class="as-energy-text" id="as-energy-text">⚡ Energi 240 / 240</div>
              </div>
              <span class="as-mini-meters" id="as-meters-el"></span>
            </div>

            <div class="as-bar-row">
              ${ATTACK_MODES.map(
                (m) => `<button class="as-mode-btn" data-as="mode" data-mid="${m.id}" title="${m.desc}">
                  <span>${m.shortLabel}</span>
                  <small>${m.energyCost === 0 ? 'Gratis' : `⚡${m.energyCost}`}</small>
                </button>`,
              ).join('')}
            </div>

            <div class="as-power-wrap">
              <div class="as-power-fill" id="as-power-fill" style="width:0%"></div>
              <div class="as-power-prev" id="as-power-prev" style="display:none"></div>
              <div class="as-power-label" id="as-power-label">Tarik semut di arena (drag) atau tahan SPASI</div>
            </div>
          </div>

          <div class="as-fire-col">
            <div style="display:flex;gap:6px">
              <button class="as-mini-btn" id="as-walk-left" title="Jalan Kiri (−3 energi/langkah)">◀</button>
              <button class="as-mini-btn" id="as-walk-right" title="Jalan Kanan (−3 energi/langkah)">▶</button>
            </div>
            <button class="as-fire-btn" id="as-fire-btn">TEMBAK!</button>
          </div>
        </section>

        <div class="as-hint-row"><b>Drag di semut</b> untuk bidik · <b>A/D</b> jalan (3⚡/langkah) · <b>W/S</b> sudut (<b>Shift</b> ±5°) · <b>Q/E</b> senjata · <b>F</b> Fly · <b>H</b> Heal · <b>P</b> POW · tahan <b>SPASI</b> tembak!</div>

        ${
          this.matchResult
            ? `<div class="modal-backdrop">
                <div class="modal-card" style="text-align:center;font-family:'Nunito',sans-serif;border:3.5px solid #3b1e0a">
                  <div style="font-size:48px">🏆</div>
                  <h2 style="font-family:'Baloo 2',sans-serif">${this.matchResult.winningTeam === 'draw' ? 'Seri!' : `${escapeHtml(this.matchResult.winnerNames.join(' & '))} Menang!`}</h2>
                  <p class="modal-sub">Selesai dalam ${this.matchResult.turns} giliran.</p>
                  ${
                    this.matchResult.rewardCoins
                      ? `<div class="status-banner" style="margin-bottom:12px">🎁 Hadiah: <b>+${this.matchResult.rewardCoins} Koin</b> · <b>+${this.matchResult.rewardStones} Batu Tempa</b> · <b>+${this.matchResult.rewardXp} XP</b></div>`
                      : ''
                  }
                  <div class="modal-actions" style="justify-content:center;gap:10px">
                    <button class="as-btn-soft" data-as="leave-game">Kembali ke Lobi</button>
                    <button class="as-btn-primary" data-as="rematch">🔄 Main Lagi</button>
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
      timerEl.textContent = `⏱ ${Math.ceil(this.turnTimer)}`;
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
      needle.setAttribute('x2', (50 + Math.cos(rad) * 34 * active.facing).toFixed(1));
      needle.setAttribute('y2', (48 - Math.sin(rad) * 34).toFixed(1));
    }

    const boss = this.ants.find((a) => a.isBoss);
    const bossFill = this.root.querySelector<HTMLElement>('#as-boss-fill');
    const bossHp = this.root.querySelector('#as-boss-hp');
    if (boss && bossFill && bossHp) {
      bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      bossHp.textContent = `${boss.hp}/${boss.maxHp}`;
    }

    const eFill = this.root.querySelector<HTMLElement>('#as-energy-fill');
    const eText = this.root.querySelector('#as-energy-text');
    if (eFill && eText) {
      const pct = Math.max(0, Math.min(100, (active.energy / active.maxEnergy) * 100));
      eFill.style.width = `${pct}%`;
      eText.textContent = `⚡ Energi ${Math.round(active.energy)} / ${active.maxEnergy}`;
    }

    const meters = this.root.querySelector('#as-meters-el');
    if (meters) {
      meters.textContent = `HP ${active.hp}/${active.maxHp} · Tempa +${active.forgeLevel}`;
    }

    const fill = this.root.querySelector<HTMLElement>('#as-power-fill');
    if (fill) fill.style.width = `${this.charging || this.draggingAim ? this.chargePower : 0}%`;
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
      plab.textContent =
        this.charging || this.draggingAim
          ? `Tenaga: ${Math.round(this.chargePower)}% (${Math.round(active.angle)}°)`
          : active.lastPower !== null
            ? `Drag semut / tahan SPASI (terakhir: ${active.lastPower}%)`
            : 'Tarik semut di arena (drag) atau tahan SPASI';
    }

    const can = this.isMyControl();
    this.root.querySelectorAll<HTMLButtonElement>('.as-weapon-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.wid === active.weapon);
      b.disabled = !can;
    });
    this.root.querySelectorAll<HTMLButtonElement>('.as-mode-btn').forEach((b) => {
      const mid = b.dataset.mid as AttackModeId;
      const def = getAttackMode(mid);
      b.classList.toggle('active', !active.powActive && !active.teleportActive && active.attackMode === mid);
      b.disabled = !can || active.energy < def.energyCost || active.teleportActive;
    });
    this.root.querySelectorAll<HTMLButtonElement>('.as-util-btn').forEach((b) => {
      const id = b.dataset.iid as ItemId;
      const def = ITEMS[id];
      const used = active.usedItems.includes(id);
      b.classList.toggle('active', id === 'teleport' && active.teleportActive);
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
      fBtn.classList.toggle('charging', this.charging || this.draggingAim);
    }
  }

  private canvasToWorld(e: PointerEvent): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * WORLD_W,
      y: ((e.clientY - rect.top) / rect.height) * WORLD_H,
    };
  }

  private bindCanvas() {
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#as-canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;

    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.isMyControl()) return;
        const pt = this.canvasToWorld(e);
        const active = this.ants[this.activeSeat];
        if (!pt || !active) return;
        if (Math.hypot(pt.x - active.x, pt.y - (active.y - 18)) <= 120) {
          this.draggingAim = true;
          this.chargePower = 12;
          active.expr = 'aim';
          this.canvas?.setPointerCapture?.(e.pointerId);
          e.preventDefault();
          this.syncHudDom();
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.draggingAim || !this.isMyControl()) return;
        const pt = this.canvasToWorld(e);
        const active = this.ants[this.activeSeat];
        if (!pt || !active) return;
        // Pull backwards like a slingshot!
        const dx = active.x - pt.x;
        const dy = active.y - 18 - pt.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          active.facing = dx >= 0 ? 1 : -1;
          const deg = (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI;
          active.angle = Math.max(5, Math.min(85, deg));
          this.chargePower = Math.max(0, Math.min(100, dist * 0.72));
        }
        this.syncHudDom();
      });

      const endDrag = (e: PointerEvent) => {
        if (!this.draggingAim) return;
        try {
          this.canvas?.releasePointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
        if (this.chargePower >= 14) {
          this.releaseShot();
        } else {
          this.draggingAim = false;
          this.chargePower = 0;
          const active = this.ants[this.activeSeat];
          if (active) active.expr = 'idle';
          this.syncHudDom();
        }
      };

      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', () => {
        this.draggingAim = false;
        this.chargePower = 0;
        this.syncHudDom();
      });
    }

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
          case 'body-color':
            if (el.dataset.color) {
              this.profile.bodyColor = el.dataset.color;
              saveProfile(this.profile);
              this.render();
            }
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
              .hostRoom(this.myPlayerId, this.myName, this.profile.bodyColor)
              .then((code) => {
                this.onlineCode = code;
                this.onlineHostId = this.myPlayerId;
                this.onlineLobby = [
                  { id: this.myPlayerId, name: this.myName, isHost: true, isBot: false, botDifficulty: 'normal', team: 0, color: this.profile.bodyColor, connected: true },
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
                color: i === 0 ? p.color || '#ef4444' : '#0ea5e9',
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
          case 'mode': this.selectAttackMode(el.dataset.mid as AttackModeId); return;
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
