import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { getDisplayNameFromUser } from '../../../auth/auth';
import {
  ARMOR_CATALOG,
  BUBBLE_CATALOG,
  EXPEDITION_STAGES,
  MATERIAL_CATALOG,
  PANTS_CATALOG,
  PET_CATALOG,
  QUESTS,
  WEAPON_CATALOG,
  WING_CATALOG,
  calcEquipmentStats,
  getAuraInfo,
} from '../game/catalog';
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
  addMaterial,
  addReward,
  buyArmor,
  buyBubble,
  buyGlasses,
  buyHat,
  buyMaterial,
  buyMouth,
  buyPants,
  buyPet,
  buyWeapon,
  buyWing,
  claimDailyCheckin,
  fuseStones,
  loadProfile,
  performForge,
  saveProfile,
  smeltMaterial,
  socketGem,
} from '../game/profile';
import { arenaSfx, isArenaMuted, setArenaMuted } from '../game/sound';
import { ArenaMultiplayer, normalizeRoomCode } from '../net/multiplayer';
import type {
  AntConfig,
  AntState,
  ArmorId,
  AttackModeId,
  BotDifficulty,
  BubbleId,
  CurrencyKind,
  EarStyleId,
  EyeStyleId,
  GlassesId,
  HatId,
  HubScreen,
  ItemId,
  LobbyPlayer,
  MapId,
  MatchResult,
  MaterialId,
  MouthId,
  OnlineMode,
  PantsId,
  PetId,
  PlayerProfile,
  ShotCommand,
  WeaponId,
  WeaponItemId,
  WingId,
} from '../game/types';
import {
  esc,
  renderArenaLobby,
  renderBag,
  renderExpedition,
  renderFaceSalon,
  renderForge,
  renderGuild,
  renderIslandHub,
  renderQuests,
  renderRank,
  renderShop,
  type ViewState,
} from './views';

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

export class ArenaSemutApp {
  private root: HTMLElement;
  private auth: AuthService;
  private onBackToHub: () => void;

  private screen: HubScreen = 'island';
  private profile: PlayerProfile = loadProfile();
  private myName = 'Semut Ku';
  private myPlayerId = `as-${Math.random().toString(36).slice(2, 9)}`;
  private toast = '';
  private toastErr = false;

  // Sub-view state
  private shopTab: 'weapon' | 'armor' | 'deco' | 'mat' = 'weapon';
  private shopFilter: 'all' | CurrencyKind = 'all';
  private bagTab: 'gear' | 'style' | 'mat' = 'gear';
  private faceTab: 'eyes' | 'ears' | 'mouth' = 'eyes';
  private hubChatText = 'Halo, ayo main!';
  private forgeTab: 'enhance' | 'fuse' | 'smelt' = 'enhance';
  private forgeTarget: 'weapon' | 'armor' = 'weapon';
  private forgeStones: MaterialId[] = [];
  private forgeLuck: MaterialId | null = null;
  private forgeProtect = false;

  // Arena lobby state
  private arenaTab: 'local' | 'host' | 'join' = 'local';
  private selectedMap: MapId = 'meadow';
  private localMode: '1v1-bot' | '1v1-local' | '2v2-bot' = '1v1-bot';
  private botDiff: BotDifficulty = 'normal';
  private activeStage: number | null = null;

  // Online
  private mp: ArenaMultiplayer;
  private isOnline = false;
  private onlineCode = '';
  private onlineMode: OnlineMode = '1v1';
  private onlineStage = 1;
  private onlineHostId = '';
  private onlineLobby: LobbyPlayer[] = [];
  private joinCode = '';
  private netMsg = '';
  private netErr = false;

  // Match simulation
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

  private phase: 'aim' | 'firing' | 'settling' | 'ended' = 'aim';
  private projectiles: Projectile[] = [];
  private shotQueue: Array<{ shot: ShotCommand; delay: number; angleOffset?: number; isPetOrb?: boolean }> = [];
  private particles: Particle[] = [];
  private floatTexts: FloatingText[] = [];
  private motes: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];
  private clouds: Array<{ x: number; y: number; scale: number; speed: number }> = [];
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
    if (options.initialTab === 'host' || options.initialTab === 'join') {
      this.screen = 'arena';
      this.arenaTab = options.initialTab;
    }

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
        if (this.screen === 'arena') this.render();
      },
      onLobbySync: (code, mapId, mode, stageNum, players, hostId, started) => {
        this.onlineCode = code;
        this.selectedMap = mapId;
        this.onlineMode = mode;
        this.onlineStage = stageNum;
        this.onlineLobby = players;
        this.onlineHostId = hostId;
        if (!started && this.screen === 'game') {
          this.stopLoop();
          this.screen = 'arena';
        }
        this.render();
      },
      onStartMatch: (msg) => {
        this.isOnline = true;
        this.onlineMode = msg.mode ?? '1v1';
        this.isBossBattle = this.onlineMode === 'expedition';
        this.activeStage = msg.stageNum ?? null;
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
      onChat: (playerId, text, bubble) => {
        const a = this.ants.find((x) => x.id === playerId);
        if (a) { a.chatText = text; a.chatTimer = 4.2; a.bubble = bubble; }
      },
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
      onGuestConnected: (playerId, name, color, config) => {
        if (this.mp.role !== 'host') return;
        const maxSlots = this.onlineMode === '1v1' ? 2 : 4;
        const ex = this.onlineLobby.find((p) => p.id === playerId);
        if (ex) {
          ex.connected = true;
          ex.name = name || ex.name;
          if (config) ex.config = { ...config, id: playerId };
        } else {
          if (this.onlineLobby.length >= maxSlots) {
            this.mp.kickGuest(playerId, `Room sudah penuh (${maxSlots} pemain).`);
            return;
          }
          const t0 = this.onlineLobby.filter((p) => p.team === 0).length;
          const t1 = this.onlineLobby.filter((p) => p.team === 1).length;
          const team: 0 | 1 = this.onlineMode === 'expedition' ? 0 : t0 <= t1 ? 0 : 1;
          this.onlineLobby.push({
            id: playerId,
            name: name || 'Semut Biru',
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            team,
            color: color || '#0ea5e9',
            connected: true,
            config: config ? { ...config, id: playerId, team } : undefined,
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
        this.screen = 'arena';
        this.render();
      },
    });
  }

  private setToast(msg: string, err = false) {
    this.toast = msg;
    this.toastErr = err;
  }

  private initAmbientScenery(seed: number) {
    const rng = mulberry32(seed);
    this.motes = [];
    for (let i = 0; i < 20; i++) {
      this.motes.push({ x: rng() * WORLD_W, y: 60 + rng() * (WORLD_H - 160), r: 2 + rng() * 3.4, speed: 0.65 + rng() * 0.9, phase: rng() * Math.PI * 2 });
    }
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({ x: (i / 6) * (WORLD_W + 260) - 100 + rng() * 80, y: 55 + rng() * 145, scale: 0.65 + rng() * 0.6, speed: 7 + rng() * 11 });
    }
    this.hillFlowers = [];
    const palette = ['#fb7185', '#fde047', '#fb923c', '#c084fc'];
    for (let i = 0; i < 8; i++) {
      this.hillFlowers.push({ x: 110 + i * 140 + (rng() - 0.5) * 38, h: 34 + rng() * 34, color: palette[i % palette.length], phase: rng() * Math.PI * 2 });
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
    if (this.screen !== 'game') this.render();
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
      mode: this.onlineMode,
      stageNum: this.onlineStage,
      players: this.onlineLobby,
      hostId: this.onlineHostId,
      started: this.screen === 'game',
    });
  }

  private makeMyAntConfig(idOverride?: string, teamOverride: 0 | 1 = 0): AntConfig {
    const st = calcEquipmentStats(this.profile);
    return {
      id: idOverride ?? 'a1',
      name: this.myName || 'Semut Ku',
      team: teamOverride,
      isBot: false,
      botDifficulty: 'normal',
      color: this.profile.bodyColor,
      hatColor: '#fde047',
      weaponItem: this.profile.equippedWeapon,
      armorItem: this.profile.equippedArmor,
      pantsItem: this.profile.equippedPants,
      hat: this.profile.hat,
      glasses: this.profile.glasses,
      eyeStyle: this.profile.eyeStyle,
      earStyle: this.profile.earStyle,
      mouth: this.profile.mouth,
      bubble: this.profile.bubble,
      wing: this.profile.wing,
      pet: this.profile.pet,
      forgeLevel: st.wLevel,
      armorLevel: st.aLevel,
      atkBonus: st.atk,
      defBonus: st.def,
      maxHp: st.maxHp,
    };
  }

  private startLocalMatch() {
    this.isOnline = false;
    this.isBossBattle = false;
    this.activeStage = null;
    const cfgs: AntConfig[] = [this.makeMyAntConfig()];
    if (this.localMode === '1v1-bot') {
      cfgs.push({
        id: 'b1', name: 'Bot Rival', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#a7f3d0', weaponItem: 'bom_semangka', armorItem: 'rompi_kulit', hat: 'wizard', wing: 'fairy', pet: 'firefly', forgeLevel: 1, atkBonus: 32, defBonus: 20, maxHp: 1050,
      });
    } else if (this.localMode === '1v1-local') {
      cfgs.push({
        id: 'a2', name: 'Pemain 2', team: 1, isBot: false, botDifficulty: 'normal', color: '#0ea5e9', hatColor: '#f9a8d4', weaponItem: 'granat_nanas', armorItem: 'zirah_kumbang', hat: 'crown', wing: 'angel', pet: 'bee', forgeLevel: 0, atkBonus: 28, defBonus: 18, maxHp: 1050,
      });
    } else {
      cfgs.push(
        { id: 'b1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: this.botDiff, color: '#f97316', hatColor: '#fef08a', weaponItem: 'meriam_cabai', armorItem: 'rompi_kulit', hat: 'bandana', wing: 'none', pet: 'bee', forgeLevel: 1, atkBonus: 26, defBonus: 16, maxHp: 960 },
        { id: 'b2', name: 'Bot Biru', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#0ea5e9', hatColor: '#bae6fd', weaponItem: 'bom_semangka', armorItem: 'zirah_kumbang', hat: 'wizard', wing: 'fairy', pet: 'firefly', forgeLevel: 2, atkBonus: 32, defBonus: 20, maxHp: 1000 },
        { id: 'b3', name: 'Bot Ungu', team: 1, isBot: true, botDifficulty: this.botDiff, color: '#8b5cf6', hatColor: '#ddd6fe', weaponItem: 'biji_ek', armorItem: 'tunik_daun', hat: 'crown', wing: 'none', pet: 'none', forgeLevel: 1, atkBonus: 28, defBonus: 14, maxHp: 960 },
      );
    }
    this.initMatch(this.selectedMap, Math.floor(Math.random() * 999999), cfgs);
  }

  private startExpeditionStage(stageNum: number) {
    const stage = EXPEDITION_STAGES.find((x) => x.stage === stageNum);
    if (!stage) return;
    this.isOnline = false;
    this.isBossBattle = true;
    this.activeStage = stageNum;
    const cfgs: AntConfig[] = [
      this.makeMyAntConfig(),
      { id: 'ally1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: 'normal', color: '#22c55e', hatColor: '#fef08a', weaponItem: 'bom_semangka', armorItem: 'rompi_kulit', hat: 'bandana', wing: 'none', pet: 'bee', forgeLevel: 2, atkBonus: 36, defBonus: 22, maxHp: 980 },
      { id: 'boss', name: stage.bossName, team: 1, isBot: true, isBoss: true, botDifficulty: stage.difficulty, color: stage.bossColor, hatColor: '#fde047', hat: 'crown', wing: 'fire', pet: 'none', forgeLevel: stage.stage, atkBonus: 20 + stage.stage * 10, defBonus: 12 + stage.stage * 5, maxHp: stage.bossHp },
    ];
    this.initMatch(stage.mapId, Math.floor(Math.random() * 999999), cfgs);
  }

  private initMatch(mapId: MapId, seed: number, configs: AntConfig[]) {
    this.mapId = mapId;
    this.initAmbientScenery(seed);
    this.mask = generateMapMask(mapId, seed);
    this.paintTerrainBitmap(seed);

    const t0Count = configs.filter((c) => c.team === 0).length;
    const t1Count = configs.filter((c) => c.team === 1).length;
    const t0Map: Record<number, number[]> = { 1: [190], 2: [155, 295], 3: [130, 235, 345], 4: [115, 200, 295, 385] };
    const t1Map: Record<number, number[]> = { 1: [1010], 2: [895, 1035], 3: [855, 955, 1055], 4: [815, 900, 985, 1070] };
    const team0Xs = t0Map[Math.min(4, Math.max(1, t0Count))] ?? [190];
    const team1Xs = t1Map[Math.min(4, Math.max(1, t1Count))] ?? [1010];
    let t0i = 0;
    let t1i = 0;

    this.ants = configs.map((c, idx) => {
      let x = c.team === 0 ? team0Xs[t0i++] : team1Xs[t1i++];
      let sy = findSurfaceY(this.mask, x, 60);
      if (sy === null) {
        for (let off = 8; off <= 120; off += 8) {
          const left = findSurfaceY(this.mask, x - off, 60);
          if (left !== null) { x -= off; sy = left; break; }
          const right = findSurfaceY(this.mask, x + off, 60);
          if (right !== null) { x += off; sy = right; break; }
        }
      }
      sy = sy ?? 340;
      const wItem: WeaponItemId = c.weaponItem ?? 'ketapel_kayu';
      const defaultArchetype = WEAPON_CATALOG[wItem]?.archetype ?? 'bazooka';
      const maxHp = c.maxHp ?? 1000;
      return {
        ...c,
        isBoss: Boolean(c.isBoss),
        weaponItem: wItem,
        armorItem: c.armorItem ?? 'tunik_daun',
        pantsItem: c.pantsItem ?? 'celana_kain',
        hat: c.hat ?? 'explorer',
        glasses: c.glasses ?? 'none',
        eyeStyle: c.eyeStyle ?? 'besar',
        earStyle: c.earStyle ?? 'pentol',
        mouth: c.mouth ?? 'senyum',
        bubble: c.bubble ?? 'klasik',
        wing: c.wing ?? 'none',
        pet: c.pet ?? 'none',
        forgeLevel: c.forgeLevel ?? 0,
        armorLevel: c.armorLevel ?? 0,
        atkBonus: c.atkBonus ?? 18,
        defBonus: c.defBonus ?? 10,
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
        weapon: defaultArchetype,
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
    const parseHex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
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

    tctx.save();
    for (let x = 14; x < WORLD_W - 14; x += 20 + Math.floor(rng() * 14)) {
      for (let y = 80; y < WORLD_H - 12; y++) {
        if (this.mask[y * WORLD_W + x] === 1 && this.mask[(y - 1) * WORLD_W + x] === 0) {
          if (this.mapId === 'meadow') {
            tctx.strokeStyle = rng() > 0.45 ? '#22c55e' : '#15803d';
            tctx.lineWidth = 2.4;
            tctx.lineCap = 'round';
            tctx.beginPath();
            tctx.moveTo(x, y + 1); tctx.lineTo(x - 4, y - 6 - rng() * 5);
            tctx.moveTo(x, y + 1); tctx.lineTo(x + 3, y - 5 - rng() * 5);
            tctx.stroke();
            if (rng() > 0.72) {
              tctx.fillStyle = rng() > 0.5 ? '#fde047' : '#fb7185';
              tctx.beginPath(); tctx.arc(x + 2, y - 8, 3.2, 0, Math.PI * 2); tctx.fill();
              tctx.fillStyle = '#fffbeb';
              tctx.beginPath(); tctx.arc(x + 2, y - 8, 1.3, 0, Math.PI * 2); tctx.fill();
            }
          } else if (this.mapId === 'mushroom' && rng() > 0.62) {
            tctx.fillStyle = '#fef3c7';
            tctx.fillRect(x - 1.8, y - 7, 3.6, 8);
            tctx.fillStyle = rng() > 0.5 ? '#ec4899' : '#a855f7';
            tctx.beginPath(); tctx.arc(x, y - 7, 6, Math.PI, 0); tctx.closePath(); tctx.fill();
          } else if (this.mapId === 'canyon') {
            tctx.fillStyle = rng() > 0.5 ? '#d97706' : '#92400e';
            tctx.beginPath(); tctx.ellipse(x, y + 1, 4.5 + rng() * 3, 2.8, 0, 0, Math.PI * 2); tctx.fill();
          }
          y += 45;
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
    if (k === 'escape') { this.charging = false; this.draggingAim = false; this.syncHudDom(); return; }
    // Skip hotkeys while typing in battle chat box
    if (document.activeElement?.tagName === 'INPUT') return;
    if (k === ' ' && !this.charging && !this.draggingAim && this.isMyControl()) this.startCharging();
    if (this.isMyControl()) {
      const active = this.ants[this.activeSeat];
      if (active && e.shiftKey && (k === 'w' || k === 'arrowup')) { active.angle = Math.min(85, Math.round((active.angle + 5) / 5) * 5); this.syncHudDom(); }
      else if (active && e.shiftKey && (k === 's' || k === 'arrowdown')) { active.angle = Math.max(5, Math.round((active.angle - 5) / 5) * 5); this.syncHudDom(); }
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
    this.selectWeapon(order[(order.indexOf(active.weapon) + dir + order.length) % order.length]);
  }

  private selectAttackMode(modeId: AttackModeId) {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    if (active.energy < getAttackMode(modeId).energyCost) return;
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
    if (active.powActive) { active.attackMode = 'normal'; arenaSfx.powerup(); this.spawnFloat(active.x, active.y - 46, '⚡ POW SIAP!', '#fde047'); }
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
    if ((!this.charging && !this.draggingAim) || !this.isMyControl()) { this.charging = false; this.draggingAim = false; return; }
    this.charging = false;
    this.draggingAim = false;
    const active = this.ants[this.activeSeat];
    const power = Math.max(12, Math.min(100, Math.round(this.chargePower)));
    active.lastPower = power;
    const shot: ShotCommand = {
      playerId: active.id, x: active.x, y: active.y, facing: active.facing, angle: Math.round(active.angle), power,
      weapon: active.weapon, attackMode: active.powActive || active.teleportActive ? 'normal' : active.attackMode,
      isTeleport: active.teleportActive, isPow: active.powActive, forgeLevel: active.forgeLevel, atkBonus: active.atkBonus,
      petBonus: active.pet !== 'none' && !active.teleportActive,
    };
    if (active.powActive) { active.rage = 0; active.powActive = false; }
    if (shot.isPow) { active.chatText = 'RASAKAN POW!'; active.chatTimer = 2.6; }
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
    if (this.applyItemLocal(active, itemId, true) && this.isOnline) this.mp.send({ type: 'USE_ITEM', playerId: active.id, itemId });
  }

  private applyItemLocal(ant: AntState, itemId: ItemId, isLocal: boolean): boolean {
    const def = ITEMS[itemId];
    if (ant.energy < def.energyCost || (itemId === 'heal' && ant.healCharges <= 0) || ant.usedItems.includes(itemId)) return false;
    ant.energy = Math.max(0, ant.energy - def.energyCost);
    ant.usedItems.push(itemId);
    if (ant.energy < getAttackMode(ant.attackMode).energyCost) ant.attackMode = 'normal';
    if (itemId === 'teleport') { ant.teleportActive = true; ant.attackMode = 'normal'; }
    else {
      ant.healCharges -= 1;
      const healAmt = Math.min(320, ant.maxHp - ant.hp);
      ant.hp += healAmt; ant.expr = 'happy'; ant.exprTimer = 1.1; ant.squash = 0.7;
      this.spawnFloat(ant.x, ant.y - 44, `+${healAmt} HP`, '#10b981'); arenaSfx.heal();
      if (isLocal) this.syncHudDom();
      return true;
    }
    this.spawnFloat(ant.x, ant.y - 44, `${def.icon} ${def.shortLabel}!`, def.color); arenaSfx.powerup();
    if (isLocal) this.syncHudDom();
    return true;
  }

  private executeShotLocal(shot: ShotCommand) {
    const shooter = this.ants.find((a) => a.id === shot.playerId);
    const mode = getAttackMode(shot.attackMode);
    if (shooter) {
      shooter.x = shot.x; shooter.y = shot.y; shooter.facing = shot.facing; shooter.angle = shot.angle; shooter.lastPower = shot.power;
      shooter.squash = 1; shooter.expr = 'aim'; shooter.exprTimer = 0.7;
      if (!shot.isTeleport && !shot.isPow) shooter.energy = Math.max(0, shooter.energy - mode.energyCost);
      shooter.attackMode = 'normal';
    }
    this.phase = 'firing'; this.charging = false; this.draggingAim = false; this.shotQueue = [];
    if (shot.isPow) {
      for (const angOff of [-7, 0, 7]) this.shotQueue.push({ shot, delay: 0.06, angleOffset: angOff });
    } else if (shot.isTeleport) {
      this.shotQueue.push({ shot, delay: 0 });
    } else if (mode.simultaneous > 1) {
      for (let i = 0; i < mode.simultaneous; i++) this.shotQueue.push({ shot, delay: 0.04, angleOffset: (i - (mode.simultaneous - 1) / 2) * mode.spreadDeg });
    } else {
      for (let i = 0; i < mode.shots; i++) this.shotQueue.push({ shot, delay: i * 0.34 });
    }
    if (shot.petBonus && !shot.isTeleport) this.shotQueue.push({ shot, delay: 0.56, isPetOrb: true });
    this.syncHudDom();
  }

  private spawnProjectileFromShot(shot: ShotCommand, angleOffset = 0, isPetOrb = false) {
    const mode = getAttackMode(shot.attackMode);
    const { vx, vy } = launchVelocity(shot.angle + angleOffset, shot.power, shot.facing);
    const modeMul = shot.isPow ? 1.3 : shot.isTeleport ? 1 : mode.damageMul;
    const gearAtkMul = 1 + (shot.atkBonus ?? 0) / 180;
    this.projectiles.push({
      x: shot.x + shot.facing * (isPetOrb ? -14 : 18), y: shot.y - (isPetOrb ? 38 : 22), vx, vy,
      ownerId: shot.playerId, weapon: shot.weapon,
      dmgMultiplier: modeMul * gearAtkMul * (1 + shot.forgeLevel * 0.05),
      isTeleport: shot.isTeleport, isSub: false, isPow: shot.isPow, isPetOrb, hasSplit: false, age: 0, trail: [],
    });
    arenaSfx.fire();
  }

  private update(dt: number) {
    if (this.screen !== 'game') return;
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
      if (a.exprTimer > 0) { a.exprTimer -= dt; if (a.exprTimer <= 0 && a.alive) a.expr = 'idle'; }
      if (a.chatTimer && a.chatTimer > 0) { a.chatTimer = Math.max(0, a.chatTimer - dt); if (a.chatTimer <= 0) a.chatText = undefined; }
      a.walking = false;

      const grounded = isSolid(this.mask, a.x, a.y + 1) && a.vy >= 0;
      if (!grounded || a.vy < 0 || Math.abs(a.vx) > 2) {
        anyAirborne = true;
        a.vy += GRAVITY * 1.15 * dt;
        const nx = a.x + a.vx * dt;
        if (Math.abs(a.vx) > 1) {
          if (isSolid(this.mask, nx, a.y - 14)) a.vx = 0; else a.x = nx;
          a.vx *= Math.max(0, 1 - 1.4 * dt);
        }
        const ny = a.y + a.vy * dt;
        if (a.vy >= 0) {
          let landedY: number | null = null;
          for (let sy = Math.floor(a.y); sy <= Math.ceil(ny + 1); sy++) if (isSolid(this.mask, a.x, sy)) { landedY = sy; break; }
          if (landedY !== null) {
            const impactVy = a.vy;
            a.y = landedY; a.vy = 0; a.vx *= 0.25; if (Math.abs(a.vx) < 8) a.vx = 0;
            if (impactVy > FALL_DMG_SPEED && !a.isBoss) {
              const fallDmg = Math.min(180, Math.round((impactVy - FALL_DMG_SPEED) * 0.45));
              if (fallDmg >= 8) {
                a.hp = Math.max(0, a.hp - fallDmg); a.squash = 1; a.expr = 'hurt'; a.exprTimer = 0.7;
                this.spawnFloat(a.x, a.y - 44, `-${fallDmg} Jatuh!`, '#f97316');
                if (a.hp <= 0) { a.alive = false; a.expr = 'ko'; arenaSfx.ko(); }
              }
            } else if (impactVy > 140) a.squash = 0.6;
          } else a.y = ny;
        } else {
          if (isSolid(this.mask, a.x, ny - 24)) a.vy = 0; else a.y = ny;
        }
        if (a.x < -45 || a.x > WORLD_W + 45 || a.y > WORLD_H + 45) {
          a.alive = false; a.hp = 0; a.expr = 'ko';
          this.spawnFloat(Math.max(70, Math.min(WORLD_W - 70, a.x)), WORLD_H - 64, 'RING-OUT! KO!', '#ef4444');
          arenaSfx.ko();
        }
      }
    }

    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive) {
      this.turnTimer = Math.max(0, this.turnTimer - dt);
      if (this.turnTimer <= 0 && (!this.isOnline || this.mp.role === 'host')) { this.charging = false; this.draggingAim = false; this.endTurn(); return; }
      if (this.isMyControl() && !this.draggingAim) {
        let moved = false;
        if (this.keys.has('arrowleft') || this.keys.has('a')) { active.facing = -1; moved = this.tryWalk(active, -1, dt) || moved; }
        if (this.keys.has('arrowright') || this.keys.has('d')) { active.facing = 1; moved = this.tryWalk(active, 1, dt) || moved; }
        if (this.keys.has('arrowup') || this.keys.has('w')) { active.angle = Math.min(85, active.angle + 48 * dt); moved = true; }
        if (this.keys.has('arrowdown') || this.keys.has('s')) { active.angle = Math.max(5, active.angle - 48 * dt); moved = true; }
        if (this.charging) {
          this.chargePower += 68 * this.chargeDir * dt;
          if (this.chargePower >= 100) { this.chargePower = 100; this.chargeDir = -1; }
          else if (this.chargePower <= 12) { this.chargePower = 12; this.chargeDir = 1; }
        }
        this.moveBroadcastAccum += dt;
        if (moved && this.isOnline && this.moveBroadcastAccum > 0.08) {
          this.moveBroadcastAccum = 0;
          this.mp.send({ type: 'MOVE_UPDATE', playerId: active.id, x: active.x, y: active.y, facing: active.facing, angle: active.angle, energy: active.energy });
        }
        this.syncHudDom();
      } else if (active.isBot && (!this.isOnline || this.mp.role === 'host')) {
        this.botThinkTimer -= dt;
        if (this.botThinkTimer <= 0) {
          const enemies = this.ants.filter((x) => x.alive && x.team !== active.team);
          if (enemies.length > 0) {
            const target = enemies[Math.floor(Math.random() * enemies.length)];
            const plan = computeBotShot(active, target, this.mask, this.wind);
            active.facing = plan.facing; active.angle = plan.angle;
            active.weapon = active.isBoss ? 'mortar' : plan.weapon;
            active.attackMode = active.isBoss ? 'double' : plan.attackMode;
            const usePow = active.isBoss && active.rage >= 100;
            if (usePow) active.rage = 0;
            const shot: ShotCommand = {
              playerId: active.id, x: active.x, y: active.y, facing: plan.facing, angle: plan.angle, power: plan.power,
              weapon: active.weapon, attackMode: usePow ? 'normal' : active.attackMode,
              isTeleport: false, isPow: usePow, forgeLevel: active.forgeLevel, atkBonus: active.atkBonus, petBonus: active.pet !== 'none',
            };
            this.executeShotLocal(shot);
            if (this.isOnline && this.mp.role === 'host') this.mp.send({ type: 'FIRE', shot });
          } else this.endTurn();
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
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 22) p.trail.shift();

      if (!p.isTeleport && !p.isPetOrb && p.weapon === 'cluster' && !p.isSub && !p.hasSplit && p.vy > 20 && p.age > 0.25) {
        p.hasSplit = true;
        for (const offset of [-95, 95]) this.projectiles.push({ ...p, vx: p.vx + offset, vy: p.vy - 40, isSub: true, trail: [] });
      }
      if (p.x < -80 || p.x > WORLD_W + 80 || p.y > WORLD_H + 80) { this.projectiles.splice(i, 1); continue; }

      let hit = false;
      for (const a of this.ants) {
        if (!a.alive || (a.id === p.ownerId && p.age < 0.24)) continue;
        const hitR = a.isBoss ? ANT_RADIUS + 20 : ANT_RADIUS + 6;
        if (Math.hypot(p.x - a.x, p.y - (a.y - (a.isBoss ? 24 : 14))) <= hitR) { hit = true; break; }
      }
      if (!hit && p.age > 0.08 && isSolid(this.mask, p.x, p.y)) hit = true;

      if (hit) {
        if (p.isTeleport) {
          const owner = this.ants.find((a) => a.id === p.ownerId);
          if (owner && owner.alive) {
            owner.x = Math.max(30, Math.min(WORLD_W - 30, p.x)); owner.y = Math.max(30, p.y - 16);
            owner.vx = 0; owner.vy = 0; owner.expr = 'happy'; owner.exprTimer = 0.9; owner.squash = 0.9;
            this.spawnBurst(owner.x, owner.y, '#38bdf8', 16);
            this.spawnFloat(owner.x, owner.y - 34, '✈️ Mendarat!', '#0284c7');
          }
        } else this.explode(p);
        this.projectiles.splice(i, 1);
      }
    }

    if (this.phase === 'firing' && this.shotQueue.length === 0 && this.projectiles.length === 0) { this.phase = 'settling'; this.settleTimer = 0.9; }
    if (this.phase === 'settling') {
      this.settleTimer -= dt;
      if (this.settleTimer <= 0 && (!anyAirborne || this.settleTimer <= -2.6) && !this.checkMatchEnd() && (!this.isOnline || this.mp.role === 'host')) this.endTurn();
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt; pt.vy += pt.gravity * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.life -= dt; ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private tryWalk(ant: AntState, dir: 1 | -1, dt: number): boolean {
    if (ant.energy < WALK_ENERGY_PER_STEP) return false;
    const nx = Math.max(18, Math.min(WORLD_W - 18, ant.x + dir * 132 * dt));
    for (let lift = -14; lift <= 12; lift++) {
      const ny = ant.y + lift;
      if (!isSolid(this.mask, nx, ny - 2) && isSolid(this.mask, nx, ny + 1)) {
        const dx = Math.abs(nx - ant.x);
        ant.x = nx; ant.y = ny; ant.walking = true; ant.walkPhase += dt * 15;
        this.walkDistAccum += dx;
        while (this.walkDistAccum >= WALK_STEP_PX && ant.energy >= WALK_ENERGY_PER_STEP) {
          this.walkDistAccum -= WALK_STEP_PX; ant.energy = Math.max(0, ant.energy - WALK_ENERGY_PER_STEP);
        }
        if (ant.energy < getAttackMode(ant.attackMode).energyCost) ant.attackMode = 'normal';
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
    tctx.beginPath(); tctx.arc(p.x, p.y, craterR + 6, 0, Math.PI * 2); tctx.fill();
    tctx.globalCompositeOperation = 'destination-out';
    tctx.beginPath(); tctx.arc(p.x, p.y, craterR, 0, Math.PI * 2); tctx.fill();
    tctx.restore();

    arenaSfx.boom(w.id === 'mortar' || p.isPow);
    this.shakeTimer = p.isPow ? 0.42 : 0.25;
    this.shakeMag = p.isPow ? 12 : w.id === 'mortar' ? 9 : 6;
    this.spawnBurst(p.x, p.y, p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : w.color, p.isPow ? 38 : 20);

    const shooter = this.ants.find((x) => x.id === p.ownerId);
    for (const a of this.ants) {
      if (!a.alive) continue;
      const dx = a.x - p.x;
      const dy = a.y - (a.isBoss ? 24 : 14) - p.y;
      const dist = Math.hypot(dx, dy);
      const effBlast = a.isBoss ? blastR + 22 : blastR;
      if (dist <= effBlast) {
        const falloff = 1 - (dist / effBlast) * 0.55;
        const baseDmg = p.isPetOrb ? (PET_CATALOG[shooter?.pet ?? 'ladybug'].bonusDmg ?? 55) : w.damage;
        const defMit = 1 - Math.min(0.45, a.defBonus / 240);
        const dmg = Math.max(15, Math.round(baseDmg * falloff * p.dmgMultiplier * defMit));
        a.hp = Math.max(0, a.hp - dmg);
        a.hurtTimer = 0.65; a.squash = 1; a.expr = 'hurt'; a.exprTimer = 0.85;
        a.rage = Math.min(100, a.rage + 26);

        const nx = dist > 0.5 ? dx / dist : 0;
        const ny = dist > 0.5 ? dy / dist : -1;
        const knock = (KNOCK_BASE + KNOCK_SCALE * falloff) * (a.isBoss ? 0.22 : 1) * (p.isPetOrb ? 0.35 : 1);
        a.vx += nx * knock; a.vy += ny * knock - (a.isBoss ? 40 : 145);

        if (shooter && shooter.id !== a.id) { shooter.rage = Math.min(100, shooter.rage + 22); shooter.expr = 'happy'; shooter.exprTimer = 1.0; }
        this.spawnFloat(a.x, a.y - (a.isBoss ? 70 : 44), p.isPetOrb ? `Pet -${dmg}` : `-${dmg}`, p.isPow ? '#fde047' : '#ef4444');
        if (a.hp <= 0) {
          a.alive = false; a.expr = 'ko';
          this.spawnBurst(a.x, a.y - 16, '#fde047', 30);
          this.spawnFloat(a.x, a.y - 62, 'KO! 💥', '#fb7185'); arenaSfx.ko();
        }
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 240;
      this.particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 65, life: 0.35 + Math.random() * 0.45, maxLife: 0.8, size: 3.5 + Math.random() * 5, color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? color : '#fb7185', gravity: 340 });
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
      let rewardGems = 0;
      let rewardStones: MaterialId[] = [];
      let rewardXp = 0;
      const myTeam = this.isOnline
        ? (this.ants.find((a) => a.id === this.myPlayerId)?.team ?? 0)
        : 0;
      if (winningTeam === myTeam) {
        const st = this.activeStage ? EXPEDITION_STAGES.find((x) => x.stage === this.activeStage) : null;
        rewardCoins = st ? st.rewardCoins : (this.onlineMode === '2v2' ? 190 : 140);
        rewardGems = st ? st.rewardGems : (this.onlineMode === '2v2' ? 22 : 14);
        rewardXp = st ? st.rewardXp : 55;
        rewardStones = st ? [...st.rewardStones] : ['stone_1', 'stone_2'];
        addReward(this.profile, rewardCoins, rewardGems, rewardXp, rewardStones, this.isBossBattle, this.activeStage ?? undefined);
      } else {
        rewardCoins = 45; rewardGems = 5; rewardXp = 22; rewardStones = ['stone_1'];
        this.profile.coins += rewardCoins; this.profile.gems += rewardGems; this.profile.matchesPlayed += 1;
        addMaterial(this.profile, 'stone_1', 1); saveProfile(this.profile);
      }
      this.matchResult = {
        winningTeam, winnerNames: winningTeam === 'draw' ? [] : this.ants.filter((a) => a.team === winningTeam).map((a) => a.name),
        turns: this.turnNumber, rewardCoins, rewardGems, rewardStones, rewardXp, isBossBattle: this.isBossBattle, stageNum: this.activeStage ?? undefined,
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
    while (!this.ants[next].alive && guard < this.ants.length) { next = (next + 1) % this.ants.length; guard++; }
    this.activeSeat = next; this.turnNumber += 1;
    this.wind = Number(((Math.random() - 0.5) * 6.4).toFixed(1));
    this.turnTimer = 30; this.phase = 'aim'; this.walkDistAccum = 0; this.botThinkTimer = 0.95;
    const a = this.ants[next];
    a.energy = a.maxEnergy; a.attackMode = 'normal'; a.usedItems = []; a.teleportActive = false; a.powActive = false;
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

    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, meta.skyTop); sky.addColorStop(0.55, meta.skyMid); sky.addColorStop(1, meta.skyBottom);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Smiling rotating sun / moon
    const sx = 1045; const sy = 104;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(nowSec * 0.14);
    ctx.strokeStyle = this.mapId === 'mushroom' ? 'rgba(233,213,255,0.55)' : 'rgba(254,240,138,0.72)';
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); ctx.lineTo(Math.cos(a) * (i % 2 === 0 ? 84 : 74), Math.sin(a) * (i % 2 === 0 ? 84 : 74)); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = this.mapId === 'mushroom' ? '#ede9fe' : '#fde047';
    ctx.strokeStyle = this.mapId === 'mushroom' ? '#8b5cf6' : '#d97706'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = this.mapId === 'mushroom' ? '#4c1d95' : '#78350f';
    ctx.beginPath(); ctx.ellipse(sx - 13, sy - 4, 4, 5.5, 0, 0, Math.PI * 2); ctx.ellipse(sx + 13, sy - 4, 4, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = this.mapId === 'mushroom' ? '#4c1d95' : '#78350f'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(sx, sy + 5, 11, 0.25, Math.PI - 0.25); ctx.stroke();

    for (const c of this.clouds) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.scale, c.scale);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.ellipse(0, 0, 56, 22, 0, 0, Math.PI * 2); ctx.ellipse(-34, 6, 32, 16, 0, 0, Math.PI * 2); ctx.ellipse(34, 6, 34, 17, 0, 0, Math.PI * 2); ctx.ellipse(2, -14, 28, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = meta.hillFar;
    ctx.beginPath(); ctx.moveTo(0, WORLD_H); ctx.lineTo(0, 480); ctx.quadraticCurveTo(220, 355, 460, 465); ctx.quadraticCurveTo(720, 340, 970, 455); ctx.quadraticCurveTo(1110, 390, WORLD_W, 470); ctx.lineTo(WORLD_W, WORLD_H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = meta.hillNear;
    ctx.beginPath(); ctx.moveTo(0, WORLD_H); ctx.lineTo(0, 535); ctx.quadraticCurveTo(300, 445, 620, 520); ctx.quadraticCurveTo(920, 435, WORLD_W, 530); ctx.lineTo(WORLD_W, WORLD_H); ctx.closePath(); ctx.fill();

    for (const fl of this.hillFlowers) {
      ctx.save(); ctx.translate(fl.x, 540); ctx.rotate(Math.sin(nowSec * 1.4 + fl.phase) * 0.12);
      if (this.mapId === 'meadow') {
        ctx.strokeStyle = '#3f8f3f'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -fl.h); ctx.stroke();
        ctx.fillStyle = fl.color;
        for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(a) * 9, -fl.h + Math.sin(a) * 9, 7, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(0, -fl.h, 5.5, 0, Math.PI * 2); ctx.fill();
      } else if (this.mapId === 'mushroom') {
        ctx.fillStyle = '#ede9fe'; ctx.fillRect(-5, -fl.h, 10, fl.h);
        ctx.fillStyle = fl.color; ctx.beginPath(); ctx.arc(0, -fl.h, 20, Math.PI, 0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(249,168,212,0.85)' : 'rgba(255,250,205,0.88)';
    for (const m of this.motes) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill(); }

    ctx.drawImage(this.terrainCanvas, 0, 0);

    const active = this.ants[this.activeSeat];
    if (this.phase === 'aim' && active && active.alive && this.isMyControl()) {
      if (this.draggingAim || this.charging) {
        const pwr = Math.max(12, Math.min(100, this.chargePower));
        const { vx: ivx, vy: ivy } = launchVelocity(active.angle, pwr, active.facing);
        ctx.fillStyle = active.powActive ? '#fde047' : '#ffffff'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.6;
        for (let i = 1; i <= 11; i++) {
          const tt = i * 0.06;
          ctx.globalAlpha = Math.max(0.25, 1 - i * 0.075);
          ctx.beginPath(); ctx.arc(active.x + active.facing * 18 + ivx * tt, active.y - 22 + ivy * tt + 0.5 * GRAVITY * tt * tt, Math.max(2.5, 5.5 - i * 0.25), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.font = '800 13px "Baloo 2", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#3b1e0a'; ctx.beginPath(); ctx.roundRect(active.x - 42, active.y - 96, 84, 24, 12); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.fillText(`${Math.round(active.angle)}° · ${Math.round(pwr)}%`, active.x, active.y - 79);
      } else {
        const rad = (active.angle * Math.PI) / 180;
        ctx.fillStyle = active.powActive ? '#fde047' : 'rgba(255,255,255,0.92)'; ctx.strokeStyle = 'rgba(59,30,10,0.6)'; ctx.lineWidth = 1.4;
        for (let i = 1; i <= 5; i++) {
          const dist = 28 + i * 16;
          ctx.beginPath(); ctx.arc(active.x + Math.cos(rad) * dist * active.facing, active.y - 22 - Math.sin(rad) * dist, Math.max(2.2, 5 - i * 0.4), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
    }

    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.isBoss) this.drawQueenBoss(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
      else this.drawChibiAnt(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
    }

    for (const p of this.projectiles) {
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i]; const alpha = (i + 1) / p.trail.length;
        ctx.fillStyle = p.isPow ? `rgba(253,224,71,${alpha * 0.9})` : p.isPetOrb ? `rgba(56,189,248,${alpha * 0.78})` : p.isTeleport ? `rgba(125,211,252,${alpha * 0.78})` : `rgba(255,255,255,${alpha * 0.72})`;
        ctx.beginPath(); ctx.arc(t.x, t.y, (p.isPow ? 4 : 2.2) + alpha * (p.isPow ? 7 : 5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx));
      if (p.isTeleport) {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -8); ctx.lineTo(-5, 0); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = p.isPow ? '#ec4899' : p.isPetOrb ? '#38bdf8' : WEAPONS[p.weapon].color;
        ctx.strokeStyle = p.isPow ? '#fde047' : '#3b1e0a'; ctx.lineWidth = p.isPow ? 3 : 2.4;
        ctx.beginPath(); ctx.arc(0, 0, p.isPow ? 11 : p.isPetOrb ? 6.5 : p.isSub ? 6 : 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    const fg1 = this.mapId === 'canyon' ? '#9a3412' : this.mapId === 'mushroom' ? '#4c1d95' : '#2e7d32';
    const fg2 = this.mapId === 'canyon' ? '#c2410c' : this.mapId === 'mushroom' ? '#6d28d9' : '#43a047';
    const blade = (bx: number, by: number, tx: number, ty: number, w: number, col: string) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(bx - w, by); ctx.quadraticCurveTo(bx + (tx - bx) * 0.3, (by + ty) * 0.55, tx, ty); ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 + w * 0.6, (by + ty) * 0.55, bx + w, by); ctx.closePath(); ctx.fill();
    };
    blade(-8, WORLD_H + 10, 38, 430, 32, fg1); blade(22, WORLD_H + 10, 92, 515, 22, fg2);
    blade(WORLD_W + 8, WORLD_H + 10, WORLD_W - 42, 420, 34, fg1); blade(WORLD_W - 22, WORLD_H + 10, WORLD_W - 96, 510, 22, fg2);

    for (const pt of this.particles) { ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife); ctx.fillStyle = pt.color; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 22px "Baloo 2", sans-serif'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 4.5;
      ctx.strokeText(ft.text, ft.x, ft.y); ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1; ctx.restore();
  }

  private drawQueenBoss(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 180; const sq = a.squash * 0.14;
    ctx.save(); ctx.translate(a.x, a.y); ctx.scale(1 + sq, 1 - sq);
    ctx.fillStyle = 'rgba(28,42,18,0.28)'; ctx.beginPath(); ctx.ellipse(0, 1, 34, 8, 0, 0, Math.PI * 2); ctx.fill();
    const flap = Math.sin(t * 2) * 0.26;
    ctx.fillStyle = 'rgba(233,213,255,0.78)'; ctx.strokeStyle = '#581c87'; ctx.lineWidth = 2.6;
    for (const dir of [-1, 1]) { ctx.save(); ctx.translate(0, -38); ctx.rotate(dir * (0.58 - flap)); ctx.beginPath(); ctx.ellipse(dir * 28, -8, 30, 14, dir * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = a.hurtTimer > 0 ? '#fecdd3' : a.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(0, -28, 36, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-18, -50); ctx.lineTo(-14, -72); ctx.lineTo(-4, -56); ctx.lineTo(0, -76); ctx.lineTo(6, -56); ctx.lineTo(16, -72); ctx.lineTo(18, -50); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-14, -28, 7.5, 0, Math.PI * 2); ctx.arc(4, -28, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.arc(-16, -28, 3.6, 0, Math.PI * 2); ctx.arc(2, -28, 3.6, 0, Math.PI * 2); ctx.fill();
    if (isActive) { ctx.fillStyle = '#fde047'; ctx.font = '800 14px "Baloo 2", sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 3; ctx.strokeText(`⏱ ${Math.ceil(this.turnTimer)}`, 0, -86); ctx.fillText(`⏱ ${Math.ceil(this.turnTimer)}`, 0, -86); }
    ctx.restore();
  }

  private drawChibiAnt(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 220;
    const aura = getAuraInfo(Math.max(a.forgeLevel, a.armorLevel));
    const armor = ARMOR_CATALOG[a.armorItem] ?? ARMOR_CATALOG.tunik_daun;
    const pants = PANTS_CATALOG[a.pantsItem] ?? PANTS_CATALOG.celana_kain;
    const wDef = WEAPON_CATALOG[a.weaponItem] ?? WEAPON_CATALOG.ketapel_kayu;
    const sq = a.squash * 0.16;
    const blink = a.expr === 'idle' && Math.sin(t * 0.35 + a.seatIndex * 2.1) > 0.965;

    ctx.save(); ctx.translate(a.x, a.y);
    ctx.fillStyle = 'rgba(28,42,18,0.28)'; ctx.beginPath(); ctx.ellipse(0, 1, 21, 5.5, 0, 0, Math.PI * 2); ctx.fill();

    if (Math.max(a.forgeLevel, a.armorLevel) >= 3) {
      ctx.save(); ctx.strokeStyle = aura.color; ctx.lineWidth = 3; ctx.globalAlpha = 0.52 + Math.sin(t * 2) * 0.2;
      ctx.beginPath(); ctx.arc(0, -24, 30 + Math.sin(t * 3) * 2.5, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (a.pet !== 'none') {
      const px = -a.facing * 29; const py = -44 + Math.sin(t * 1.9 + a.seatIndex) * 5;
      ctx.fillStyle = PET_CATALOG[a.pet].color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + a.facing * 2.5, py - 2, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    if (isActive) {
      const bob = Math.sin(t * 1.6) * 4;
      ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, -68 + bob); ctx.lineTo(-9, -80 + bob); ctx.lineTo(9, -80 + bob); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    ctx.save(); ctx.scale(1 + sq, 1 - sq);
    ctx.save(); ctx.scale(a.facing, 1);

    // Back Wings
    if (a.wing !== 'none') {
      ctx.save(); ctx.translate(-9, -25); ctx.rotate(-0.5 + Math.sin(t * 2.5) * 0.25);
      ctx.fillStyle = WING_CATALOG[a.wing].color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(-11, -3, 13, 6.8, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }

    // Glossy Striped Ant Abdomen behind waist
    ctx.fillStyle = a.hurtTimer > 0 ? '#fda4af' : a.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.ellipse(-11, -15, 9.5, 7.6, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Articulated Bipedal Legs wearing Pants/Celana + Boots!
    const swing = a.walking ? Math.sin(a.walkPhase) * 6 : 0;
    const legDraw = (ox: number, sw: number) => {
      ctx.fillStyle = pants.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(ox + sw * 0.4, -12, 7.5, 11, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b1e0a';
      ctx.beginPath(); ctx.ellipse(ox + 4.5 + sw * 0.5, -1, 6, 3.3, 0, 0, Math.PI * 2); ctx.fill();
    };
    legDraw(-5, -swing);
    legDraw(2, swing);

    // Armored Zirah / Baju Torso + Shoulder Pauldron + Belt
    ctx.fillStyle = a.hurtTimer > 0 ? '#fda4af' : armor.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.roundRect(-7.5, -26, 18, 16, 4.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = armor.trim; ctx.fillRect(-7, -15, 17, 3.5);
    ctx.beginPath(); ctx.ellipse(-6, -24, 5.8, 4.2, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Arm & Weapon held in hand!
    ctx.save(); ctx.translate(4, -22);
    const rad = (a.angle * Math.PI) / 180;
    ctx.rotate(-rad);
    ctx.fillStyle = wDef.color; ctx.strokeStyle = a.powActive ? '#fde047' : '#3b1e0a'; ctx.lineWidth = a.powActive ? 3 : 2.2;
    ctx.beginPath(); ctx.roundRect(2, -5.5, 25, 11, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = a.powActive ? '#ec4899' : wDef.accent; ctx.fillRect(20, -6.5, 7, 13);
    // Hand gripping cannon
    ctx.fillStyle = a.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(4, 2, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Customizable Ears / Club Antennae on top of head
    ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.2;
    if (a.earStyle === 'kelinci') {
      ctx.fillStyle = a.color;
      ctx.beginPath(); ctx.ellipse(-4, -48, 4, 11, -0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(7, -48, 4, 11, 0.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath(); ctx.ellipse(-4, -48, 1.8, 7, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(7, -48, 1.8, 7, 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (a.earStyle === 'kucing') {
      ctx.fillStyle = a.color;
      ctx.beginPath(); ctx.moveTo(-9, -38); ctx.lineTo(-7, -51); ctx.lineTo(1, -40); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -40); ctx.lineTo(12, -51); ctx.lineTo(13, -38); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (a.earStyle === 'tanduk') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.moveTo(-6, -39); ctx.lineTo(-13, -52); ctx.lineTo(0, -42); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -39); ctx.lineTo(14, -52); ctx.lineTo(11, -39); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (a.earStyle === 'daun') {
      ctx.strokeStyle = '#15803d'; ctx.beginPath(); ctx.moveTo(2, -41); ctx.lineTo(2, -49); ctx.stroke();
      ctx.fillStyle = '#4ade80'; ctx.strokeStyle = '#14532d'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(-4, -50, 6, 3.2, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(8, -50, 6, 3.2, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (a.earStyle === 'lengkung') {
      ctx.beginPath(); ctx.moveTo(0, -39); ctx.quadraticCurveTo(-5, -51, -12, -47 + Math.sin(t) * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -39); ctx.quadraticCurveTo(11, -51, 17, -47 + Math.sin(t + 1) * 2); ctx.stroke();
    } else {
      // Classic chubby bent club antennae ('pentol')
      ctx.fillStyle = a.color;
      ctx.beginPath(); ctx.moveTo(-2, -39); ctx.lineTo(-6, -47); ctx.lineTo(2, -52); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(3, -52, 4.5, 3, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -39); ctx.lineTo(4, -47); ctx.lineTo(12, -52); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(13, -52, 4.5, 3, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Sculpted Glossy Bean Head
    ctx.fillStyle = a.hurtTimer > 0 ? '#fda4af' : a.color; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(2, -31, 14, 12.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.44)';
    ctx.beginPath(); ctx.ellipse(-3, -37, 4.8, 2.4, -0.35, 0, Math.PI * 2); ctx.fill();

    // All 5 Hats
    if (a.hat === 'explorer') {
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(2, -35, 12.5, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (a.hat === 'crown') {
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(-7, -52); ctx.lineTo(0, -45); ctx.lineTo(3, -54); ctx.lineTo(8, -45); ctx.lineTo(12, -51); ctx.lineTo(12, -40); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (a.hat === 'wizard') {
      ctx.fillStyle = '#6d28d9'; ctx.beginPath(); ctx.moveTo(-12, -39); ctx.lineTo(16, -39); ctx.lineTo(3, -59); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (a.hat === 'samurai') {
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(2, -36, 12.5, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.moveTo(2, -45); ctx.lineTo(-10, -56); ctx.lineTo(-2, -43); ctx.moveTo(2, -45); ctx.lineTo(14, -56); ctx.lineTo(6, -43); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#e11d48'; ctx.fillRect(-11, -39, 26, 5.5);
    }

    // Eyes (respects customizable eyeStyle!)
    if (a.expr === 'ko') {
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(5, -34); ctx.lineTo(11, -28); ctx.moveTo(11, -34); ctx.lineTo(5, -28); ctx.stroke();
    } else if (blink || a.eyeStyle === 'imut') {
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(8, -30, 4.2, Math.PI, 0); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(8, -31, 5.2, 6.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = a.eyeStyle === 'hati' ? '#ec4899' : '#0f172a';
      ctx.beginPath(); ctx.arc(9.4, -30.5, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8.5, -32.4, 1.2, 0, Math.PI * 2); ctx.fill();
      if (a.eyeStyle === 'keren') {
        ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(3, -38); ctx.lineTo(13, -35); ctx.stroke();
      } else if (a.eyeStyle === 'ngantuk') {
        ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(2.5, -32.5); ctx.lineTo(13.5, -32.5); ctx.stroke();
      }
    }

    // Glasses / Kacamata
    if (a.glasses === 'bulat') {
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(186,230,253,0.4)';
      ctx.beginPath(); ctx.arc(8, -31, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (a.glasses === 'hitam') {
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(2, -35, 12, 7.5, 2.5); ctx.fill();
    } else if (a.glasses === 'goggle') {
      ctx.fillStyle = '#78350f'; ctx.fillRect(-10, -33, 22, 4);
      ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(8, -31, 5.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (a.glasses === 'bintang') {
      ctx.fillStyle = '#ec4899'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(8, -31, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Mouth / Mulut
    if (a.expr === 'hurt' || a.mouth === 'kaget') {
      ctx.fillStyle = '#fb7185'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(9, -23, 2.8, 3.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (a.mouth === 'lidah') {
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(8, -25, 3.5, 0.1, Math.PI - 0.1); ctx.stroke();
      ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(9, -21.5, 2.3, 0, Math.PI); ctx.fill();
    } else if (a.mouth === 'kucing_w') {
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(6, -24, 2.2, 0.1, Math.PI); ctx.arc(10.5, -24, 2.2, 0, Math.PI - 0.1); ctx.stroke();
    } else if (a.mouth === 'kumis') {
      ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.ellipse(8, -24, 5.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    } else if (a.mouth === 'masker') {
      ctx.fillStyle = '#334155'; ctx.fillRect(0, -26, 15, 6);
    } else if (a.mouth === 'permen') {
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(9, -24); ctx.lineTo(18, -22); ctx.stroke();
      ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(19, -22, 3.2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(8, -26, 3.8, 0.1, Math.PI - 0.1); ctx.stroke();
    }

    ctx.restore(); ctx.restore();

    // HP Bar & Name
    const bw = 56; const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = '#3b1e0a'; ctx.beginPath(); ctx.roundRect(a.x - bw / 2, a.y - 62, bw, 8, 4); ctx.fill();
    ctx.fillStyle = a.team === 0 ? '#ef4444' : '#0ea5e9';
    if (ratio > 0) { ctx.beginPath(); ctx.roundRect(a.x - bw / 2 + 1.5, a.y - 60.5, Math.max(3, (bw - 3) * ratio), 5, 2.5); ctx.fill(); }
    ctx.font = '800 11px "Nunito", sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5;
    const label = a.forgeLevel > 0 ? `${a.name} +${a.forgeLevel}` : a.name;
    ctx.strokeText(label, a.x, a.y - 66); ctx.fillStyle = '#3b1e0a'; ctx.fillText(label, a.x, a.y - 66);

    // Styled Floating Chat Bubble!
    if (a.chatText && (a.chatTimer ?? 0) > 0) {
      const b = BUBBLE_CATALOG[a.bubble ?? 'klasik'];
      ctx.font = '800 12.5px "Baloo 2", sans-serif';
      const tw = Math.min(200, Math.max(54, ctx.measureText(a.chatText).width + 22));
      const bx = a.x - tw / 2;
      const by = a.y - 108;
      ctx.fillStyle = b.bg; ctx.strokeStyle = b.border; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(bx, by, tw, 28, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(a.x - 6, by + 28); ctx.lineTo(a.x, by + 35); ctx.lineTo(a.x + 6, by + 28); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = b.text; ctx.textAlign = 'center';
      ctx.fillText(a.chatText.slice(0, 26), a.x, by + 18.5);
    }

    ctx.restore();
  }

  // ==================== DOM DISPATCH ====================
  private viewState(): ViewState {
    return {
      profile: this.profile, myName: this.myName, toast: this.toast, toastErr: this.toastErr, muted: isArenaMuted(),
      shopTab: this.shopTab, shopFilter: this.shopFilter, bagTab: this.bagTab, faceTab: this.faceTab, hubChatText: this.hubChatText,
      forgeTab: this.forgeTab, forgeTarget: this.forgeTarget, forgeStones: this.forgeStones, forgeLuck: this.forgeLuck, forgeProtect: this.forgeProtect,
      arenaTab: this.arenaTab, selectedMap: this.selectedMap, localMode: this.localMode, botDiff: this.botDiff,
      hasAuth: Boolean(this.auth.user), onlineCode: this.onlineCode, onlineMode: this.onlineMode, onlineStage: this.onlineStage, onlineRole: this.mp.role, onlineLobby: this.onlineLobby,
      joinCode: this.joinCode, netMsg: this.netMsg, netErr: this.netErr,
    };
  }

  private render() {
    const s = this.viewState();
    switch (this.screen) {
      case 'island': this.root.innerHTML = renderIslandHub(s); break;
      case 'shop': this.root.innerHTML = renderShop(s); break;
      case 'forge': this.root.innerHTML = renderForge(s); break;
      case 'bag': this.root.innerHTML = renderBag(s); break;
      case 'face': this.root.innerHTML = renderFaceSalon(s); break;
      case 'expedition': this.root.innerHTML = renderExpedition(s); break;
      case 'arena': this.root.innerHTML = renderArenaLobby(s); break;
      case 'quests': this.root.innerHTML = renderQuests(s); break;
      case 'rank': this.root.innerHTML = renderRank(s); break;
      case 'guild': this.root.innerHTML = renderGuild(s); break;
      case 'game': this.root.innerHTML = this.renderGame(); break;
    }
    this.bindEvents();
  }

  private renderGame(): string {
    const active = this.ants[this.activeSeat];
    const boss = this.ants.find((a) => a.isBoss);
    return `
      <div class="as-shell">
        <header class="as-hud">
          <div class="as-hud-left">
            <button class="as-hud-btn" data-as="leave-game">⬅ Pulau</button>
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
          <div class="as-stage-banner" id="as-banner-el">Giliran: ${active ? esc(active.name) : ''}</div>
          ${boss && boss.alive ? `<div class="as-boss-bar"><span>👑 ${esc(boss.name)}</span><div class="as-boss-track"><div class="as-boss-fill" id="as-boss-fill" style="width:${(boss.hp / boss.maxHp) * 100}%"></div></div><span id="as-boss-hp">${boss.hp}/${boss.maxHp}</span></div>` : ''}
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
                ${(Object.keys(WEAPONS) as WeaponId[]).map((wid) => `<button class="as-weapon-btn" data-as="weapon" data-wid="${wid}" title="${WEAPONS[wid].desc}">${WEAPONS[wid].icon} ${WEAPONS[wid].name}</button>`).join('')}
              </div>
              <div class="as-bar-row">
                ${(Object.keys(ITEMS) as ItemId[]).map((iid) => `<button class="as-util-btn" data-as="item" data-iid="${iid}">${ITEMS[iid].icon} ${ITEMS[iid].shortLabel} (${ITEMS[iid].energyCost})</button>`).join('')}
                <button class="as-pow-btn" id="as-pow-btn" data-as="pow"><span>⚡ POW</span> <small id="as-pow-pct">0%</small></button>
              </div>
            </div>
            <div class="as-energy-strip">
              <div class="as-energy-track"><div class="as-energy-fill" id="as-energy-fill" style="width:100%"></div><div class="as-energy-text" id="as-energy-text">⚡ Energi 240 / 240</div></div>
              <span class="as-mini-meters" id="as-meters-el"></span>
            </div>
            <div class="as-bar-row">
              ${ATTACK_MODES.map((m) => `<button class="as-mode-btn" data-as="mode" data-mid="${m.id}" title="${m.desc}"><span>${m.shortLabel}</span><small>${m.energyCost === 0 ? 'Gratis' : `⚡${m.energyCost}`}</small></button>`).join('')}
            </div>
            <div class="as-power-wrap"><div class="as-power-fill" id="as-power-fill" style="width:0%"></div><div class="as-power-prev" id="as-power-prev" style="display:none"></div><div class="as-power-label" id="as-power-label">Drag semut atau tahan SPASI</div></div>
          </div>

          <div class="as-fire-col">
            <div style="display:flex;gap:6px"><button class="as-mini-btn" id="as-walk-left">◀</button><button class="as-mini-btn" id="as-walk-right">▶</button></div>
            <button class="as-fire-btn" id="as-fire-btn">TEMBAK!</button>
          </div>
        </section>

        <div class="as-chat-bar">
          <span style="font-size:12px;font-weight:800">💬</span>
          ${['Halo!', 'Awas!', 'Mantap!', 'GG!'].map((t) => `<button class="as-chat-quick" data-as="say" data-text="${t}">${t}</button>`).join('')}
          <input class="field-input" id="as-game-chat" maxlength="24" placeholder="Ketik chat balon..." style="width:140px;padding:3px 8px;font-size:11.5px;border-radius:999px" />
          <button class="as-chat-quick" data-as="say-input">Kirim</button>
        </div>

        <div class="as-hint-row"><b>Drag semut</b> untuk bidik · <b>A/D</b> jalan (3⚡) · <b>W/S</b> sudut (<b>Shift</b> ±5°) · <b>Q/E</b> senjata · <b>F</b> Fly · <b>H</b> Heal · <b>P</b> POW · tahan <b>SPASI</b> tembak!</div>

        ${this.matchResult ? `<div class="modal-backdrop">
          <div class="modal-card" style="text-align:center;font-family:'Nunito',sans-serif;border:3.5px solid #3b1e0a">
            <div style="font-size:46px">🏆</div>
            <h2 style="font-family:'Baloo 2',sans-serif">${this.matchResult.winningTeam === 'draw' ? 'Seri!' : `${esc(this.matchResult.winnerNames.join(' & '))} Menang!`}</h2>
            <p class="modal-sub">Selesai dalam ${this.matchResult.turns} giliran.</p>
            ${this.matchResult.rewardCoins ? `<div class="as-toast" style="margin:0 0 12px">🎁 +${this.matchResult.rewardCoins} Koin · +${this.matchResult.rewardGems ?? 0} Bintang Madu · +${this.matchResult.rewardXp ?? 0} XP${this.matchResult.rewardStones?.length ? `<br>Bahan: ${this.matchResult.rewardStones.map((id) => MATERIAL_CATALOG[id].name).join(', ')}` : ''}</div>` : ''}
            <div class="modal-actions" style="justify-content:center;gap:10px">
              <button class="as-btn-soft" data-as="leave-game">⬅ Pulau Utama</button>
              <button class="as-btn-primary" data-as="rematch">🔄 Main Lagi</button>
            </div>
          </div>
        </div>` : ''}
      </div>
    `;
  }

  private syncHudDom() {
    const active = this.ants[this.activeSeat]; if (!active) return;
    const windEl = this.root.querySelector('#as-wind-el');
    if (windEl) { const abs = Math.abs(this.wind).toFixed(1); windEl.textContent = this.wind === 0 ? 'Angin 0.0' : this.wind < 0 ? `◀◀ Angin ${abs}` : `Angin ${abs} ▶▶`; }
    const timerEl = this.root.querySelector('#as-timer-el');
    if (timerEl) { timerEl.textContent = `⏱ ${Math.ceil(this.turnTimer)}`; timerEl.classList.toggle('low', this.turnTimer <= 8); }
    const bannerEl = this.root.querySelector('#as-banner-el');
    if (bannerEl) bannerEl.textContent = this.phase === 'aim' ? `Giliran: ${active.name}${active.isBot ? ' (Bot...)' : ''}` : this.phase === 'firing' ? '💥 Tembakan Meluncur!' : 'Menunggu hasil...';
    const angleEl = this.root.querySelector('#as-angle-el'); if (angleEl) angleEl.textContent = `${Math.round(active.angle)}°`;
    const needle = this.root.querySelector<SVGLineElement>('#as-dial-needle');
    if (needle) { const rad = (active.angle * Math.PI) / 180; needle.setAttribute('x2', (50 + Math.cos(rad) * 34 * active.facing).toFixed(1)); needle.setAttribute('y2', (48 - Math.sin(rad) * 34).toFixed(1)); }
    const boss = this.ants.find((a) => a.isBoss);
    const bossFill = this.root.querySelector<HTMLElement>('#as-boss-fill'); const bossHp = this.root.querySelector('#as-boss-hp');
    if (boss && bossFill && bossHp) { bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`; bossHp.textContent = `${boss.hp}/${boss.maxHp}`; }
    const eFill = this.root.querySelector<HTMLElement>('#as-energy-fill'); const eText = this.root.querySelector('#as-energy-text');
    if (eFill && eText) { eFill.style.width = `${Math.max(0, Math.min(100, (active.energy / active.maxEnergy) * 100))}%`; eText.textContent = `⚡ Energi ${Math.round(active.energy)} / ${active.maxEnergy}`; }
    const meters = this.root.querySelector('#as-meters-el'); if (meters) meters.textContent = `HP ${active.hp}/${active.maxHp} · ATK ${active.atkBonus} · DEF ${active.defBonus}`;
    const fill = this.root.querySelector<HTMLElement>('#as-power-fill'); if (fill) fill.style.width = `${this.charging || this.draggingAim ? this.chargePower : 0}%`;
    const prev = this.root.querySelector<HTMLElement>('#as-power-prev'); if (prev) { prev.style.display = active.lastPower !== null ? 'block' : 'none'; if (active.lastPower !== null) prev.style.left = `${active.lastPower}%`; }
    const plab = this.root.querySelector('#as-power-label'); if (plab) plab.textContent = this.charging || this.draggingAim ? `Tenaga: ${Math.round(this.chargePower)}% (${Math.round(active.angle)}°)` : active.lastPower !== null ? `Drag semut / tahan SPASI (terakhir: ${active.lastPower}%)` : 'Drag semut atau tahan SPASI';

    const can = this.isMyControl();
    this.root.querySelectorAll<HTMLButtonElement>('.as-weapon-btn').forEach((b) => { b.classList.toggle('active', b.dataset.wid === active.weapon); b.disabled = !can; });
    this.root.querySelectorAll<HTMLButtonElement>('.as-mode-btn').forEach((b) => { const mid = b.dataset.mid as AttackModeId; b.classList.toggle('active', !active.powActive && !active.teleportActive && active.attackMode === mid); b.disabled = !can || active.energy < getAttackMode(mid).energyCost || active.teleportActive; });
    this.root.querySelectorAll<HTMLButtonElement>('.as-util-btn').forEach((b) => { const id = b.dataset.iid as ItemId; const used = active.usedItems.includes(id); b.classList.toggle('active', id === 'teleport' && active.teleportActive); b.disabled = !can || used || active.energy < ITEMS[id].energyCost || (id === 'heal' && active.healCharges <= 0); });
    const powBtn = this.root.querySelector<HTMLButtonElement>('#as-pow-btn'); const powPct = this.root.querySelector('#as-pow-pct');
    if (powBtn && powPct) { powPct.textContent = `${Math.round(active.rage)}%`; powBtn.classList.toggle('ready', active.rage >= 100 && !active.powActive); powBtn.classList.toggle('active', active.powActive); powBtn.disabled = !can || active.rage < 100; }
    const fBtn = this.root.querySelector<HTMLButtonElement>('#as-fire-btn'); if (fBtn) { fBtn.disabled = !can && !this.charging; fBtn.classList.toggle('charging', this.charging || this.draggingAim); }
  }

  private canvasToWorld(e: PointerEvent): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return { x: ((e.clientX - rect.left) / rect.width) * WORLD_W, y: ((e.clientY - rect.top) / rect.height) * WORLD_H };
  }

  private bindCanvas() {
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#as-canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.isMyControl()) return;
        const pt = this.canvasToWorld(e); const active = this.ants[this.activeSeat];
        if (!pt || !active) return;
        if (Math.hypot(pt.x - active.x, pt.y - (active.y - 18)) <= 120) {
          this.draggingAim = true; this.chargePower = 12; active.expr = 'aim';
          this.canvas?.setPointerCapture?.(e.pointerId); e.preventDefault(); this.syncHudDom();
        }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.draggingAim || !this.isMyControl()) return;
        const pt = this.canvasToWorld(e); const active = this.ants[this.activeSeat];
        if (!pt || !active) return;
        const dx = active.x - pt.x; const dy = active.y - 18 - pt.y; const dist = Math.hypot(dx, dy);
        if (dist > 8) { active.facing = dx >= 0 ? 1 : -1; active.angle = Math.max(5, Math.min(85, (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI)); this.chargePower = Math.max(0, Math.min(100, dist * 0.72)); }
        this.syncHudDom();
      });
      const endDrag = (e: PointerEvent) => {
        if (!this.draggingAim) return;
        try { this.canvas?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
        if (this.chargePower >= 14) this.releaseShot();
        else { this.draggingAim = false; this.chargePower = 0; const active = this.ants[this.activeSeat]; if (active) active.expr = 'idle'; this.syncHudDom(); }
      };
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', () => { this.draggingAim = false; this.chargePower = 0; this.syncHudDom(); });
    }
    this.syncHudDom();
  }

  private bindEvents() {
    this.root.querySelector<HTMLSelectElement>('#as-local-mode')?.addEventListener('change', (e) => { this.localMode = (e.target as HTMLSelectElement).value as typeof this.localMode; this.render(); });
    this.root.querySelector<HTMLSelectElement>('#as-bot-diff')?.addEventListener('change', (e) => { this.botDiff = (e.target as HTMLSelectElement).value as BotDifficulty; });
    this.root.querySelector<HTMLSelectElement>('#as-coop-stage')?.addEventListener('change', (e) => {
      this.onlineStage = Number((e.target as HTMLSelectElement).value) || 1;
      if (this.onlineCode && this.mp.role === 'host') this.syncOnlineLobby();
      this.render();
    });
    this.root.querySelector<HTMLInputElement>('#as-join-code')?.addEventListener('input', (e) => { this.joinCode = (e.target as HTMLInputElement).value.toUpperCase(); });
    this.root.querySelector<HTMLInputElement>('#as-bubble-input')?.addEventListener('input', (e) => {
      this.hubChatText = (e.target as HTMLInputElement).value;
      const pv = this.root.querySelector('.as-bubble-preview');
      if (pv) pv.textContent = this.hubChatText || 'Ayo bertempur!';
    });
    this.root.querySelector<HTMLInputElement>('#as-game-chat')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const val = (e.target as HTMLInputElement).value.trim();
        if (val) { this.sendChatBubble(val); (e.target as HTMLInputElement).value = ''; }
      }
    });

    this.root.querySelectorAll<HTMLElement>('[data-as]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const act = el.dataset.as; if (!act) return;
        e.stopPropagation();
        switch (act) {
          case 'hub': this.onBackToHub(); return;
          case 'mute': setArenaMuted(!isArenaMuted()); this.render(); return;
          case 'nav':
            this.screen = el.dataset.to as HubScreen;
            this.setToast('');
            if (el.dataset.shoptab) this.shopTab = el.dataset.shoptab as typeof this.shopTab;
            this.render(); return;
          case 'checkin': {
            const r = claimDailyCheckin(this.profile);
            this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return;
          }
          case 'shop-tab': this.shopTab = el.dataset.tab as typeof this.shopTab; this.setToast(''); this.render(); return;
          case 'shop-filter': this.shopFilter = el.dataset.val as typeof this.shopFilter; this.render(); return;
          case 'body-color':
            if (el.dataset.color) { this.profile.bodyColor = el.dataset.color; saveProfile(this.profile); this.render(); }
            return;
          case 'buy-weapon': { const r = buyWeapon(this.profile, el.dataset.id as WeaponItemId); this.forgeTarget = 'weapon'; this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-armor': { const r = buyArmor(this.profile, el.dataset.id as ArmorId); this.forgeTarget = 'armor'; this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-pants': { const r = buyPants(this.profile, el.dataset.id as PantsId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-hat': { const r = buyHat(this.profile, el.dataset.id as HatId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-glasses': { const r = buyGlasses(this.profile, el.dataset.id as GlassesId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-mouth': { const r = buyMouth(this.profile, el.dataset.id as MouthId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-bubble': { const r = buyBubble(this.profile, el.dataset.id as BubbleId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-wing': { const r = buyWing(this.profile, el.dataset.id as WingId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'buy-pet': { const r = buyPet(this.profile, el.dataset.id as PetId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'bag-tab': this.bagTab = el.dataset.tab as typeof this.bagTab; this.render(); return;
          case 'face-tab': this.faceTab = el.dataset.tab as typeof this.faceTab; this.render(); return;
          case 'set-eye':
            this.profile.eyeStyle = el.dataset.id as EyeStyleId;
            saveProfile(this.profile); arenaSfx.powerup(); this.setToast('👀 Gaya mata diperbarui!'); this.render(); return;
          case 'set-ear':
            this.profile.earStyle = el.dataset.id as EarStyleId;
            saveProfile(this.profile); arenaSfx.powerup(); this.setToast('👂 Gaya telinga / antena diperbarui!'); this.render(); return;
          case 'set-mouth':
            this.profile.mouth = el.dataset.id as MouthId;
            saveProfile(this.profile); arenaSfx.powerup(); this.setToast('😄 Gaya mulut diperbarui!'); this.render(); return;
          case 'say': if (el.dataset.text) this.sendChatBubble(el.dataset.text); return;
          case 'say-input': {
            const inp = this.root.querySelector<HTMLInputElement>('#as-game-chat');
            const val = inp?.value.trim();
            if (val) { this.sendChatBubble(val); if (inp) inp.value = ''; }
            return;
          }
          case 'buy-mat': { const r = buyMaterial(this.profile, el.dataset.id as MaterialId, 1); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'forge-tab': this.forgeTab = el.dataset.tab as typeof this.forgeTab; this.setToast(''); this.render(); return;
          case 'forge-target': this.forgeTarget = el.dataset.val as 'weapon' | 'armor'; this.setToast(''); this.render(); return;
          case 'slot-mat': {
            const id = el.dataset.id as MaterialId;
            const m = MATERIAL_CATALOG[id];
            const owned = this.profile.materials[id] ?? 0;
            if (m.kind === 'stone') {
              const used = this.forgeStones.filter((x) => x === id).length;
              if (this.forgeStones.length >= 3) this.setToast('Maksimal 3 Batu Tempa per percobaan!', true);
              else if (used >= owned) this.setToast(`Stok ${m.name} sudah dipakai semua di slot.`, true);
              else { this.forgeStones.push(id); this.setToast(''); }
            } else if (m.kind === 'luck') {
              this.forgeLuck = id; this.setToast('');
            } else if (m.kind === 'protect') {
              this.forgeProtect = true; this.setToast('');
            }
            this.render(); return;
          }
          case 'unslot-stone': {
            const idx = Number(el.dataset.idx);
            if (!Number.isNaN(idx) && idx < this.forgeStones.length) { this.forgeStones.splice(idx, 1); this.render(); }
            return;
          }
          case 'unslot-luck': this.forgeLuck = null; this.render(); return;
          case 'toggle-protect':
            if (!this.forgeProtect && (this.profile.materials.protect ?? 0) < 1) { this.setToast('Kamu belum punya Segel Pelindung — beli di Toko!', true); }
            else this.forgeProtect = !this.forgeProtect;
            this.render(); return;
          case 'do-forge': {
            const r = performForge(this.profile, this.forgeTarget, this.forgeStones, this.forgeLuck, this.forgeProtect);
            this.setToast(r.msg, !r.ok || !r.succeeded);
            if (r.ok) {
              this.forgeStones = []; this.forgeLuck = null; this.forgeProtect = false;
              if (r.succeeded) arenaSfx.powerup();
            }
            this.render(); return;
          }
          case 'fuse-stone': { const r = fuseStones(this.profile, el.dataset.id as MaterialId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'socket-gem': { const r = socketGem(this.profile, this.forgeTarget, el.dataset.id as MaterialId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'smelt-mat': { const r = smeltMaterial(this.profile, el.dataset.id as MaterialId); this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return; }
          case 'claim-quest': {
            const q = QUESTS.find((x) => x.id === el.dataset.id);
            if (q && !this.profile.claimedQuests.includes(q.id)) {
              const { cur, goal } = q.check(this.profile);
              if (cur >= goal) {
                this.profile.claimedQuests.push(q.id);
                this.profile.coins += q.rewardCoins;
                this.profile.gems += q.rewardGems;
                if (q.rewardMat) addMaterial(this.profile, q.rewardMat, 1);
                saveProfile(this.profile);
                arenaSfx.powerup();
                this.setToast(`🎁 Klaim ${q.title}: +${q.rewardCoins} Koin, +${q.rewardGems} Bintang Madu!`);
              }
            }
            this.render(); return;
          }
          case 'arena-tab': this.arenaTab = el.dataset.tab as typeof this.arenaTab; this.render(); return;
          case 'map':
            this.selectedMap = el.dataset.map as MapId;
            if (this.isOnline && this.mp.role === 'host') this.syncOnlineLobby();
            this.render(); return;
          case 'start-local': this.startLocalMatch(); return;
          case 'start-boss': this.startExpeditionStage(Number(el.dataset.stage)); return;
          case 'rematch':
            if (this.isOnline) {
              this.stopLoop(); this.screen = 'arena'; this.matchResult = null;
              if (this.mp.role === 'host') this.syncOnlineLobby();
              this.render();
            } else if (this.activeStage) this.startExpeditionStage(this.activeStage);
            else this.startLocalMatch();
            return;
          case 'open-coop':
            this.screen = 'arena'; this.arenaTab = 'host'; this.onlineMode = 'expedition'; this.setToast(''); this.render(); return;
          case 'online-mode':
            this.onlineMode = el.dataset.val as OnlineMode;
            if (this.onlineMode === 'expedition') this.onlineLobby.forEach((p) => { p.team = 0; });
            else if (this.onlineMode === '1v1') {
              this.onlineLobby = this.onlineLobby.slice(0, 2);
              this.onlineLobby.forEach((p, i) => { p.team = (i === 0 ? 0 : 1) as 0 | 1; });
            } else {
              this.onlineLobby.forEach((p, i) => { p.team = (i % 2 === 0 ? 0 : 1) as 0 | 1; });
            }
            if (this.onlineCode && this.mp.role === 'host') this.syncOnlineLobby();
            this.render(); return;
          case 'copy-code':
            navigator.clipboard?.writeText(this.onlineCode).then(() => { this.setToast(`📋 Kode room ${this.onlineCode} disalin!`); this.render(); }).catch(() => {});
            return;
          case 'swap-team': {
            const lp = this.onlineLobby.find((p) => p.id === el.dataset.id);
            if (lp) { lp.team = lp.team === 0 ? 1 : 0; this.syncOnlineLobby(); this.render(); }
            return;
          }
          case 'remove-bot':
            this.onlineLobby = this.onlineLobby.filter((p) => p.id !== el.dataset.id);
            this.syncOnlineLobby(); this.render(); return;
          case 'add-online-bot': {
            const maxSlots = this.onlineMode === '1v1' ? 2 : 4;
            if (this.onlineLobby.length >= maxSlots) return;
            const t0 = this.onlineLobby.filter((p) => p.team === 0).length;
            const t1 = this.onlineLobby.filter((p) => p.team === 1).length;
            const team: 0 | 1 = this.onlineMode === 'expedition' ? 0 : t0 <= t1 ? 0 : 1;
            const bid = `bot-${Date.now().toString(36).slice(-4)}`;
            const bColors = ['#f97316', '#22c55e', '#0ea5e9', '#ec4899'];
            const color = bColors[this.onlineLobby.length % bColors.length];
            this.onlineLobby.push({
              id: bid, name: `Bot ${this.onlineLobby.length + 1}`, isHost: false, isBot: true, botDifficulty: 'normal', team, color, connected: true,
              config: { id: bid, name: `Bot ${this.onlineLobby.length + 1}`, team, isBot: true, botDifficulty: 'normal', color, hatColor: '#fde047', weaponItem: 'bom_semangka', armorItem: 'rompi_kulit', hat: 'bandana', wing: 'fairy', pet: 'bee', forgeLevel: 1, atkBonus: 32, defBonus: 20, maxHp: 980 },
            });
            this.syncOnlineLobby(); this.render(); return;
          }
          case 'create-room': {
            const myCfg = this.makeMyAntConfig(this.myPlayerId, 0);
            this.mp.hostRoom(this.myPlayerId, this.myName, this.profile.bodyColor).then((code) => {
              this.onlineCode = code; this.onlineHostId = this.myPlayerId;
              this.onlineLobby = [{ id: this.myPlayerId, name: this.myName, isHost: true, isBot: false, botDifficulty: 'normal', team: 0, color: this.profile.bodyColor, connected: true, config: myCfg }];
              this.syncOnlineLobby();
              this.render();
            }).catch(() => {});
            return;
          }
          case 'join-room': {
            const myCfg = this.makeMyAntConfig(this.myPlayerId, 1);
            this.mp.joinRoom(this.joinCode, this.myPlayerId, this.myName, this.profile.bodyColor, myCfg).then(() => { this.onlineCode = normalizeRoomCode(this.joinCode); this.render(); }).catch(() => {});
            return;
          }
          case 'start-online':
            if (this.mp.role === 'host') {
              const seed = Math.floor(Math.random() * 999999);
              const ants: AntConfig[] = this.onlineLobby.map((p) => {
                const base = p.id === this.myPlayerId
                  ? this.makeMyAntConfig(this.myPlayerId, p.team)
                  : p.config
                    ? { ...p.config, id: p.id, name: p.name, team: p.team, isBot: p.isBot }
                    : { id: p.id, name: p.name, team: p.team, isBot: p.isBot, botDifficulty: p.botDifficulty, color: p.color, hatColor: '#fde047', weaponItem: 'ketapel_kayu' as WeaponItemId, armorItem: 'tunik_daun' as ArmorId };
                return base;
              });
              let mapForMatch: MapId = this.selectedMap;
              let stageNum: number | undefined;
              if (this.onlineMode === 'expedition') {
                const stage = EXPEDITION_STAGES.find((x) => x.stage === this.onlineStage) ?? EXPEDITION_STAGES[0];
                mapForMatch = stage.mapId;
                stageNum = stage.stage;
                ants.push({
                  id: 'boss', name: stage.bossName, team: 1, isBot: true, isBoss: true, botDifficulty: stage.difficulty,
                  color: stage.bossColor, hatColor: '#fde047', hat: 'crown', wing: 'fire', pet: 'none',
                  forgeLevel: stage.stage, atkBonus: 20 + stage.stage * 10, defBonus: 12 + stage.stage * 5, maxHp: stage.bossHp,
                });
              }
              this.isOnline = true;
              this.isBossBattle = this.onlineMode === 'expedition';
              this.activeStage = stageNum ?? null;
              this.mp.send({ type: 'START_MATCH', mapId: mapForMatch, mode: this.onlineMode, stageNum, seed, ants });
              this.initMatch(mapForMatch, seed, ants);
            }
            return;
          case 'leave-room': this.mp.destroy(); this.onlineCode = ''; this.onlineLobby = []; this.render(); return;
          case 'leave-game': this.stopLoop(); this.mp.destroy(); this.isOnline = false; this.screen = 'island'; this.setToast(''); this.render(); return;
          case 'weapon': this.selectWeapon(el.dataset.wid as WeaponId); return;
          case 'mode': this.selectAttackMode(el.dataset.mid as AttackModeId); return;
          case 'item': this.useItem(el.dataset.iid as ItemId); return;
          case 'pow': this.togglePow(); return;
          case 'ang-up': { const a = this.ants[this.activeSeat]; if (a && this.isMyControl()) { a.angle = Math.min(85, a.angle + 3); this.syncHudDom(); } return; }
          case 'ang-down': { const a = this.ants[this.activeSeat]; if (a && this.isMyControl()) { a.angle = Math.max(5, a.angle - 3); this.syncHudDom(); } return; }
        }
      });
    });

    const fBtn = this.root.querySelector<HTMLButtonElement>('#as-fire-btn');
    if (fBtn) {
      fBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.startCharging(); });
      fBtn.addEventListener('pointerup', () => this.releaseShot());
      fBtn.addEventListener('pointerleave', () => { if (this.charging) this.releaseShot(); });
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

  private sendChatBubble(text: string) {
    const clean = text.trim().slice(0, 26);
    if (!clean) return;
    const me = this.isOnline
      ? this.ants.find((a) => a.id === this.myPlayerId)
      : this.ants.find((a) => a.id === 'a1') ?? this.ants[this.activeSeat];
    if (me) {
      me.chatText = clean;
      me.chatTimer = 4.2;
      me.bubble = this.profile.bubble;
      arenaSfx.powerup();
      if (this.isOnline) {
        this.mp.send({ type: 'CHAT', playerId: this.myPlayerId, text: clean, bubble: this.profile.bubble });
      }
    }
  }
}
