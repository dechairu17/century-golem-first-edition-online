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
  BODY_COLORS,
  BUBBLE_CATALOG,
  EAR_STYLES,
  EXPEDITION_STAGES,
  EYE_STYLES,
  MATERIAL_CATALOG,
  PANTS_CATALOG,
  PET_CATALOG,
  QUESTS,
  WEAPON_CATALOG,
  calcEquipmentStats,
  getAuraInfo,
  rollExpeditionGachaDeck,
} from '../game/catalog';
import {
  ANT_RADIUS,
  ATTACK_MODES,
  FALL_DMG_SPEED,
  GRAVITY,
  ITEMS,
  MAPS,
  MAX_ENERGY,
  WALK_ENERGY_PER_STEP,
  WALK_STEP_PX,
  WEAPONS,
  WIND_ACCEL,
  VIEW_H,
  VIEW_W,
  WORLD_H,
  WORLD_W,
  carveCrater,
  findSurfaceY,
  generateMapMask,
  getAttackMode,
  isSolid,
  launchVelocity,
  mulberry32,
  resolveAttackCombo,
} from '../game/physics';
import { computeBotShot } from '../game/ai';
import {
  addMaterial,
  addReward,
  applyGachaReward,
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
  grantXp,
  loadProfile,
  performForge,
  saveProfile,
  smeltMaterial,
  socketGem,
  toggleLoadoutItem,
  xpNeededForLevel,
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
  GachaCard,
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
import { currencyIcon, materialSvg, renderAntHeroSvg, weaponSvg, wingSvg } from './sprites';
import {
  bossEmoji,
  drawAnimatedWings,
  drawCustomProjectile,
  drawExpeditionBoss,
  drawHeldWeapon,
  drawParachute,
  getBurstTheme,
} from './effects';

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string;
  weapon: WeaponId;
  weaponItem?: WeaponItemId;
  bossKind?: import('../game/types').BossKind;
  dmgMultiplier: number;
  isTeleport: boolean;
  isNuke?: boolean;
  noWind?: boolean;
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
  shape?: 'dot' | 'petal' | 'spark' | 'seed';
  rot?: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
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
  private expeditionAlly: 'solo' | 'bot' = 'solo';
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
  private bedrockCanvas: HTMLCanvasElement;
  private bedrockCtx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private mapBgImages: Partial<Record<MapId, HTMLImageElement>> = {};
  private lastPortraitKey = '';
  private chatLog: Array<{ sender: string; text: string; color: string }> = [];

  private ants: AntState[] = [];
  private activeSeat = 0;
  private turnNumber = 1;
  private wind = 0;
  private turnTimer = 30;
  private isBossBattle = false;
  private matchResult: MatchResult | null = null;
  private gachaActive = false;
  private gachaCards: GachaCard[] = [];
  private gachaTurnOrder: string[] = [];
  private gachaPickerIdx = 0;
  private gachaPicksLeft: Record<string, number> = {};
  private gachaTimer = 10;
  private gachaBotDelay = 0.9;
  private gachaWonLabels: string[] = [];
  private gachaInterval: number | null = null;

  private phase: 'drop' | 'aim' | 'firing' | 'settling' | 'ended' = 'drop';
  private dropTimer = 14;
  private dropBroadcastAccum = 0;
  private camX = 0;
  private camY = 0;
  private camManual = false;
  private panDir: -1 | 0 | 1 = 0;
  private panDrag = { active: false, startX: 0, startY: 0, startCamX: 0, startCamY: 0 };
  private missionTimer = 0;
  private missionBossName = '';
  private projectiles: Projectile[] = [];
  private shotQueue: Array<{ shot: ShotCommand; delay: number; angleOffset?: number; isPetOrb?: boolean }> = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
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
    this.bedrockCanvas = document.createElement('canvas');
    this.bedrockCanvas.width = WORLD_W;
    this.bedrockCanvas.height = WORLD_H;
    this.bedrockCtx = this.bedrockCanvas.getContext('2d')!;
    this.initAmbientScenery(1337);

    // Preload all AI-painted battleground & Expedition maps
    (['meadow', 'canyon', 'mushroom', 'exp_butterfly', 'exp_sage', 'exp_demon'] as MapId[]).forEach((m) => {
      const img = new Image();
      img.src = `/art/as_map_${m}.jpg`;
      this.mapBgImages[m] = img;
    });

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
        if (a) {
          a.chatText = text; a.chatTimer = 4.2; a.bubble = bubble;
          this.pushChatLog(a.name, text, a.team === 0 ? '#fca5a5' : '#7dd3fc');
        }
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
            loc.dropping = false;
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
    const cfgs: AntConfig[] = [this.makeMyAntConfig()];
    if (this.expeditionAlly === 'bot') {
      cfgs.push({ id: 'ally1', name: 'Bot Kawan', team: 0, isBot: true, botDifficulty: 'normal', color: '#22c55e', hatColor: '#fef08a', weaponItem: 'bom_semangka', armorItem: 'rompi_kulit', hat: 'bandana', wing: 'none', pet: 'bee', forgeLevel: 2, atkBonus: 36, defBonus: 22, maxHp: 980 });
    }
    cfgs.push({ id: 'boss', name: stage.bossName, team: 1, isBot: true, isBoss: true, bossKind: stage.bossKind, botDifficulty: stage.difficulty, color: stage.bossColor, hatColor: stage.bossAccent, hat: 'crown', wing: 'fire', pet: 'none', forgeLevel: stage.stage, atkBonus: 20 + stage.stage * 10, defBonus: 12 + stage.stage * 5, maxHp: stage.bossHp });
    this.initMatch(stage.mapId, Math.floor(Math.random() * 999999), cfgs);
  }

  private initMatch(mapId: MapId, seed: number, configs: AntConfig[]) {
    this.mapId = mapId;
    this.initAmbientScenery(seed);
    this.mask = generateMapMask(mapId, seed, this.isBossBattle);
    this.paintTerrainBitmap(seed);

    const t0Count = configs.filter((c) => c.team === 0).length;
    const t1Count = configs.filter((c) => c.team === 1).length;
    const t0Map: Record<number, number[]> = { 1: [300], 2: [230, 520], 3: [185, 345, 555], 4: [170, 295, 505, 615] };
    const t1Map: Record<number, number[]> = { 1: [1860], 2: [1640, 1930], 3: [1605, 1815, 1975], 4: [1545, 1655, 1865, 1990] };
    const team0Xs = t0Map[Math.min(4, Math.max(1, t0Count))] ?? [300];
    const team1Xs = t1Map[Math.min(4, Math.max(1, t1Count))] ?? [1860];
    let t0i = 0;
    let t1i = 0;

    this.ants = configs.map((c, idx) => {
      let x = c.team === 0 ? team0Xs[t0i++] : team1Xs[t1i++];
      let sy = findSurfaceY(this.mask, x, 500);
      if (sy === null) {
        for (let off = 8; off <= 160; off += 8) {
          const left = findSurfaceY(this.mask, x - off, 500);
          if (left !== null) { x -= off; sy = left; break; }
          const right = findSurfaceY(this.mask, x + off, 500);
          if (right !== null) { x += off; sy = right; break; }
        }
      }
      sy = sy ?? 580;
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
        y: c.isBoss ? sy : 140,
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
        attackCombo: [],
        lastPower: null,
        lastAngle: null,
        dropping: !c.isBoss,
        usedItems: [],
        teleportActive: false,
        nukeActive: false,
        shieldActive: false,
        noWindShot: false,
        damageDealt: 0,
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
    this.wind = Number(((mulberry32(seed + 7)() - 0.5) * 4.4).toFixed(1));
    this.turnTimer = 30;
    this.lastPortraitKey = '';
    this.chatLog = [{ sender: 'Sistem', text: '🪂 Terjun payung! Tekan A/D atau ◀/▶ pilih tempat mendarat!', color: '#fde047' }];
    this.phase = 'drop';
    this.gachaActive = false;
    this.stopGachaTimer();
    this.gachaWonLabels = [];
    this.dropTimer = 14;
    this.dropBroadcastAccum = 0;
    this.camManual = false;
    this.panDir = 0;
    this.panDrag.active = false;
    const myStart = this.getViewerAnt() ?? this.ants[0];
    this.camX = this.clampCamX((myStart?.x ?? 300) - VIEW_W / 2);
    this.camY = 0;
    const boss = this.ants.find((a) => a.isBoss);
    this.missionBossName = boss?.name ?? '';
    this.missionTimer = boss ? 6.5 : 0;
    this.matchResult = null;
    this.projectiles = [];
    this.shotQueue = [];
    this.particles = [];
    this.shockwaves = [];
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
    const bctx = this.bedrockCtx;
    const img = tctx.createImageData(WORLD_W, WORLD_H);
    const d = img.data;
    const bImg = bctx.createImageData(WORLD_W, WORLD_H);
    const bd = bImg.data;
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
        const val = this.mask[idx];
        if (val > 0) {
          depth += 1;
          const p = idx * 4;
          const grain = (rng() - 0.5) * 14;
          if (!this.isBossBattle && val === 2) {
            // Indestructible chiseled slate-stone bedrock (visibly distinct from breakable dirt!)
            const seamY = y % 20 === 0;
            const seamX = (x + Math.floor(y / 20) * 18) % 36 === 0;
            const isRim = this.mask[(y - 1) * WORLD_W + x] === 1 || this.mask[(y - 2) * WORLD_W + x] === 1;
            const base = isRim ? [120, 130, 145] : seamY || seamX ? [38, 44, 56] : [68, 76, 92];
            bd[p] = Math.max(0, Math.min(255, base[0] + grain * 0.7));
            bd[p + 1] = Math.max(0, Math.min(255, base[1] + grain * 0.7));
            bd[p + 2] = Math.max(0, Math.min(255, base[2] + grain * 0.7));
            bd[p + 3] = 255;
          } else {
            const c = depth <= 11 ? topC : depth <= 18 ? rimC : depth <= 95 ? midC : deepC;
            const pebble = depth > 24 && Math.sin(x * 0.25 + y * 0.17) * Math.cos(y * 0.21 - x * 0.08) > 0.72 ? 14 : 0;
            d[p] = Math.max(0, Math.min(255, c[0] + grain + pebble));
            d[p + 1] = Math.max(0, Math.min(255, c[1] + grain + pebble));
            d[p + 2] = Math.max(0, Math.min(255, c[2] + grain + pebble));
            d[p + 3] = 255;
          }
        } else {
          depth = 0;
        }
      }
    }
    tctx.putImageData(img, 0, 0);
    bctx.putImageData(bImg, 0, 0);

    tctx.save();
    for (let x = 14; x < WORLD_W - 14; x += 20 + Math.floor(rng() * 14)) {
      for (let y = 80; y < WORLD_H - 12; y++) {
        if (this.mask[y * WORLD_W + x] > 0 && this.mask[(y - 1) * WORLD_W + x] === 0) {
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
          } else if (this.mapId === 'canyon' || this.mapId === 'exp_demon') {
            tctx.fillStyle = this.mapId === 'exp_demon' ? (rng() > 0.5 ? '#f97316' : '#581c87') : (rng() > 0.5 ? '#d97706' : '#92400e');
            tctx.beginPath(); tctx.ellipse(x, y + 1, 4.5 + rng() * 3, 2.8, 0, 0, Math.PI * 2); tctx.fill();
          } else if (this.mapId === 'exp_butterfly') {
            tctx.fillStyle = rng() > 0.5 ? '#f9a8d4' : '#fde047';
            tctx.beginPath(); tctx.arc(x, y - 3, 3.6, 0, Math.PI * 2); tctx.fill();
            tctx.fillStyle = '#fff1f2'; tctx.beginPath(); tctx.arc(x, y - 3, 1.4, 0, Math.PI * 2); tctx.fill();
          } else if (this.mapId === 'exp_sage') {
            tctx.fillStyle = rng() > 0.5 ? '#5eead4' : '#0f766e';
            tctx.fillRect(x - 1.5, y - 9, 3, 10);
          }
          y += 45;
        }
      }
    }
    tctx.restore();
  }

  private getViewerAnt(): AntState | undefined {
    if (this.isOnline) return this.ants.find((a) => a.id === this.myPlayerId);
    const active = this.ants[this.activeSeat];
    if (active && !active.isBot) return active;
    return this.ants.find((a) => a.id === 'a1') ?? this.ants.find((a) => !a.isBot);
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
      if (k === 'z' || k === 'f') { const lo = this.profile.loadoutItems ?? ['teleport', 'heal', 'nuke']; if (lo[0]) this.useItem(lo[0]); }
      if (k === 'x' || k === 'h') { const lo = this.profile.loadoutItems ?? ['teleport', 'heal', 'nuke']; if (lo[1]) this.useItem(lo[1]); }
      if (k === 'v') { const lo = this.profile.loadoutItems ?? ['teleport', 'heal', 'nuke']; if (lo[2]) this.useItem(lo[2]); }
      if (k === 'c') this.clearAttackCombo();
      if (k === 'p') this.togglePow();
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.key.toLowerCase());
    if (e.key === ' ' && this.charging) this.releaseShot();
  }

  private pushChatLog(sender: string, text: string, color: string) {
    this.chatLog.push({ sender, text, color });
    if (this.chatLog.length > 5) this.chatLog.shift();
    const feed = this.root.querySelector('#as-b-chat-feed');
    if (feed) {
      feed.innerHTML = this.chatLog
        .map((c) => `<div><b style="color:${c.color}">[${esc(c.sender)}]</b> ${esc(c.text)}</div>`)
        .join('');
    }
  }

  private addComboChip(modeId: AttackModeId) {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    if (active.teleportActive) return;
    if (active.attackCombo.length >= 5) return;
    const def = getAttackMode(modeId);
    const used = resolveAttackCombo(active.attackCombo).energyCost;
    if (used + def.energyCost > active.energy) return;
    active.attackCombo.push(modeId);
    active.attackMode = modeId;
    active.powActive = false;
    arenaSfx.powerup();
    this.syncHudDom();
  }

  private clearAttackCombo() {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl()) return;
    active.attackCombo = [];
    active.attackMode = 'normal';
    this.syncHudDom();
  }

  private togglePow() {
    const active = this.ants[this.activeSeat];
    if (!active || !this.isMyControl() || active.rage < 100) return;
    active.powActive = !active.powActive;
    if (active.powActive) { active.attackMode = 'normal'; arenaSfx.powerup(); this.spawnFloat(active.x, active.y - 46, '⚡ AMARAH SIAP!', '#fde047'); }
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
    active.lastAngle = Math.round(active.angle);
    const shot: ShotCommand = {
      playerId: active.id, x: active.x, y: active.y, facing: active.facing, angle: Math.round(active.angle), power,
      weapon: active.weapon,
      weaponItem: active.weaponItem,
      bossKind: active.bossKind,
      attackMode: active.powActive || active.teleportActive ? 'normal' : (active.attackCombo[0] ?? 'normal'),
      attackCombo: active.powActive || active.teleportActive ? [] : [...active.attackCombo],
      isTeleport: active.teleportActive,
      isNuke: Boolean(active.nukeActive),
      noWind: Boolean(active.noWindShot),
      isPow: active.powActive,
      forgeLevel: active.forgeLevel, atkBonus: active.atkBonus,
      petBonus: active.pet !== 'none' && !active.teleportActive,
    };
    if (active.powActive) { active.rage = 0; active.powActive = false; }
    active.nukeActive = false;
    active.noWindShot = false;
    if (shot.isPow) { active.chatText = 'AMARAH MEMUNCAK!'; active.chatTimer = 2.6; }
    this.executeShotLocal(shot);
    if (this.isOnline) this.mp.send({ type: 'FIRE', shot });
  }

  private trimComboToEnergy(ant: AntState) {
    while (ant.attackCombo.length > 0 && resolveAttackCombo(ant.attackCombo).energyCost > ant.energy) {
      ant.attackCombo.pop();
    }
    ant.attackMode = ant.attackCombo[ant.attackCombo.length - 1] ?? 'normal';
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
    if (itemId === 'teleport') {
      ant.teleportActive = true;
      ant.attackCombo = [];
      ant.attackMode = 'normal';
    } else if (itemId === 'nuke') {
      this.trimComboToEnergy(ant);
      ant.nukeActive = true;
    } else if (itemId === 'shield') {
      this.trimComboToEnergy(ant);
      ant.shieldActive = true;
    } else if (itemId === 'focus') {
      this.trimComboToEnergy(ant);
      ant.noWindShot = true;
    } else if (itemId === 'heal_team') {
      this.trimComboToEnergy(ant);
      for (const ally of this.ants) {
        if (ally.alive && ally.team === ant.team) {
          const healAmt = Math.min(200, ally.maxHp - ally.hp);
          ally.hp += healAmt; ally.expr = 'happy'; ally.exprTimer = 1.0;
          this.spawnFloat(ally.x, ally.y - 44, `+${healAmt} HP`, '#22c55e');
        }
      }
      arenaSfx.heal();
      if (isLocal) this.syncHudDom();
      return true;
    } else {
      this.trimComboToEnergy(ant);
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
    const comboList = shot.attackCombo && shot.attackCombo.length > 0
      ? shot.attackCombo
      : (shot.attackMode && shot.attackMode !== 'normal' ? [shot.attackMode] : []);
    const combo = resolveAttackCombo(comboList);
    if (shooter) {
      shooter.x = shot.x; shooter.y = shot.y; shooter.facing = shot.facing; shooter.angle = shot.angle;
      shooter.lastPower = shot.power; shooter.lastAngle = shot.angle;
      shooter.squash = 1; shooter.expr = 'aim'; shooter.exprTimer = 0.7;
      if (!shot.isTeleport && !shot.isPow) shooter.energy = Math.max(0, shooter.energy - combo.energyCost);
      shooter.attackCombo = [];
      shooter.attackMode = 'normal';
    }
    this.phase = 'firing'; this.charging = false; this.draggingAim = false; this.camManual = false; this.shotQueue = [];
    if (shot.isPow) {
      for (const angOff of [-6, 0, 6]) this.shotQueue.push({ shot, delay: 0.06, angleOffset: angOff });
    } else if (shot.isTeleport) {
      this.shotQueue.push({ shot, delay: 0 });
    } else {
      for (let s = 0; s < combo.shots; s++) {
        if (combo.simultaneous > 1) {
          for (let i = 0; i < combo.simultaneous; i++) {
            this.shotQueue.push({ shot, delay: s * 0.36 + 0.03, angleOffset: (i - (combo.simultaneous - 1) / 2) * combo.spreadDeg });
          }
        } else {
          this.shotQueue.push({ shot, delay: s * 0.36 });
        }
      }
    }
    if (shot.petBonus && !shot.isTeleport) this.shotQueue.push({ shot, delay: combo.shots * 0.36 + 0.22, isPetOrb: true });
    this.syncHudDom();
  }

  private spawnProjectileFromShot(shot: ShotCommand, angleOffset = 0, isPetOrb = false) {
    const comboList = shot.attackCombo && shot.attackCombo.length > 0
      ? shot.attackCombo
      : (shot.attackMode && shot.attackMode !== 'normal' ? [shot.attackMode] : []);
    const combo = resolveAttackCombo(comboList);
    const { vx, vy } = launchVelocity(shot.angle + angleOffset, shot.power, shot.facing);
    const modeMul = shot.isNuke ? 1.65 : shot.isPow ? 1.35 : shot.isTeleport ? 1 : combo.damageMul;
    const gearAtkMul = 1 + (shot.atkBonus ?? 0) / 180;
    this.projectiles.push({
      x: shot.x + shot.facing * (isPetOrb ? -14 : 18), y: shot.y - (isPetOrb ? 38 : 22), vx, vy,
      ownerId: shot.playerId, weapon: shot.weapon,
      weaponItem: shot.weaponItem,
      bossKind: shot.bossKind,
      dmgMultiplier: modeMul * gearAtkMul * (1 + shot.forgeLevel * 0.05),
      isTeleport: shot.isTeleport, isNuke: Boolean(shot.isNuke), noWind: Boolean(shot.noWind),
      isSub: false, isPow: shot.isPow, isPetOrb, hasSplit: false, age: 0, trail: [],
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
    if (this.missionTimer > 0) {
      this.missionTimer = Math.max(0, this.missionTimer - dt);
      if (this.missionTimer === 0) this.root.querySelector('#as-mission-card')?.remove();
    }
    if (this.panDir !== 0) {
      this.camManual = true;
      this.camX = this.clampCamX(this.camX + this.panDir * 760 * dt);
    }
    this.updateCamera(dt);

    // === PHASE DROP: Slow strategic parachute landing at match start! ===
    if (this.phase === 'drop') {
      this.dropTimer = Math.max(0, this.dropTimer - dt);
      this.dropBroadcastAccum += dt;
      const myViewer = this.getViewerAnt();
      let anyDropping = false;
      for (const a of this.ants) {
        if (!a.alive || !a.dropping) continue;
        anyDropping = true;
        const canSteer = this.isOnline ? a.id === this.myPlayerId : !a.isBot;
        let steer = 0;
        let fast = false;
        if (canSteer && myViewer && a.id === myViewer.id) {
          if (this.keys.has('arrowleft') || this.keys.has('a')) steer -= 1;
          if (this.keys.has('arrowright') || this.keys.has('d')) steer += 1;
          fast = this.keys.has('arrowdown') || this.keys.has('s');
        } else if (a.isBot) {
          // Bots drift softly over safe ground near their own lane
          const checkBelow = findSurfaceY(this.mask, a.x, Math.max(200, a.y));
          if (checkBelow === null) steer = a.x < WORLD_W / 2 ? -1 : 1;
        }
        if (steer !== 0) {
          a.facing = steer > 0 ? 1 : -1;
          a.x = Math.max(48, Math.min(WORLD_W - 48, a.x + steer * 145 * dt));
        }
        // Slow, strategic fall speed (52 px/s default, gentle 120 px/s when intentionally holding Down/S)
        const fallSpeed = fast ? 120 : 52;
        const prevY = a.y;
        a.y += fallSpeed * dt;
        // Check terrain touch
        let landedY: number | null = null;
        for (let sy = Math.floor(prevY); sy <= Math.ceil(a.y + 1); sy++) {
          if (isSolid(this.mask, a.x, sy)) { landedY = sy; break; }
        }
        if (landedY !== null) {
          a.y = landedY;
          a.vy = 0;
          a.dropping = false;
          a.squash = 0.72;
          this.spawnBurst(a.x, a.y, '#fde68a', 7);
          arenaSfx.powerup();
        } else if (a.y >= 695) {
          // Safety nudge if player hovered over an open chasm during drop-in
          let safeX = a.x;
          let safeY: number | null = null;
          for (let off = 12; off <= 380; off += 12) {
            const ly = findSurfaceY(this.mask, a.x - off, 500);
            if (ly !== null) { safeX = a.x - off; safeY = ly; break; }
            const ry = findSurfaceY(this.mask, a.x + off, 500);
            if (ry !== null) { safeX = a.x + off; safeY = ry; break; }
          }
          a.x = safeX;
          a.y = safeY ?? 590;
          a.vy = 0;
          a.dropping = false;
          a.squash = 0.7;
          this.spawnBurst(a.x, a.y, '#fde68a', 7);
        }
        if (this.isOnline && canSteer && this.dropBroadcastAccum >= 0.1) {
          this.mp.send({ type: 'MOVE_UPDATE', playerId: a.id, x: a.x, y: a.y, facing: a.facing, angle: a.angle, energy: a.energy });
        }
      }
      if (this.dropBroadcastAccum >= 0.1) this.dropBroadcastAccum = 0;

      if (!anyDropping || this.dropTimer <= 0) {
        for (const a of this.ants) {
          if (!a.alive || !a.dropping) continue;
          let safeY = findSurfaceY(this.mask, a.x, Math.max(460, a.y));
          let safeX = a.x;
          if (safeY === null) {
            for (let off = 12; off <= 380; off += 12) {
              const ly = findSurfaceY(this.mask, a.x - off, 500);
              if (ly !== null) { safeX = a.x - off; safeY = ly; break; }
              const ry = findSurfaceY(this.mask, a.x + off, 500);
              if (ry !== null) { safeX = a.x + off; safeY = ry; break; }
            }
          }
          a.x = safeX; a.y = safeY ?? 590; a.vy = 0; a.dropping = false;
        }
        this.phase = 'aim';
        this.camManual = false;
        this.turnTimer = 30;
        this.pushChatLog('Sistem', 'Semua mendarat! Pilih combo di kanan lalu tahan SPASI!', '#fde047');
        if (this.isOnline && this.mp.role === 'host') {
          this.mp.send({ type: 'TURN_SYNC', activeSeat: this.activeSeat, wind: this.wind, turnNumber: this.turnNumber, ants: this.ants });
        }
      }
      this.syncHudDom();
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i]; pt.life -= dt; pt.vy += pt.gravity * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      return;
    }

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
          // Calibrated smooth charge speed (42% / sec => ~2.1s across full ruler for pinpoint accuracy!)
          this.chargePower += 42 * this.chargeDir * dt;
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
              weapon: active.weapon, weaponItem: active.isBoss ? undefined : active.weaponItem, bossKind: active.bossKind,
              attackMode: usePow ? 'normal' : active.attackMode,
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
      if (!p.noWind) p.vx += this.wind * WIND_ACCEL * dt;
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
      pt.life -= dt; pt.vy += pt.gravity * dt;
      if (pt.shape === 'petal') { pt.vx += Math.sin(pt.life * 8 + (pt.rot ?? 0)) * 32 * dt; pt.rot = (pt.rot ?? 0) + dt * 4; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.r = sw.maxR * (1 - sw.life / sw.maxLife);
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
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
        this.trimComboToEnergy(ant);
        return true;
      }
    }
    return false;
  }

  private explode(p: Projectile) {
    const w = WEAPONS[p.weapon];
    const craterR = p.isPetOrb ? 18 : p.isNuke ? w.craterRadius + 46 : p.isPow ? w.craterRadius + 14 : w.craterRadius;
    const blastR = p.isPetOrb ? 50 : p.isNuke ? w.blastRadius + 62 : p.isPow ? w.blastRadius + 24 : w.blastRadius;
    // Expedition maps are 100% indestructible! Normal matches only carve destructible crust (`1`), never bedrock (`2`).
    if (!this.isBossBattle) {
      const carved = carveCrater(this.mask, p.x, p.y, craterR);
      if (carved > 0) {
        const tctx = this.terrainCtx;
        tctx.save();
        tctx.globalCompositeOperation = 'source-atop';
        tctx.fillStyle = 'rgba(59, 30, 10, 0.52)';
        tctx.beginPath(); tctx.arc(p.x, p.y, craterR + 6, 0, Math.PI * 2); tctx.fill();
        tctx.globalCompositeOperation = 'destination-out';
        tctx.beginPath(); tctx.arc(p.x, p.y, craterR, 0, Math.PI * 2); tctx.fill();
        tctx.restore();
      }
    }

    arenaSfx.boom(w.id === 'mortar' || p.isPow || Boolean(p.isNuke));
    this.shakeTimer = p.isNuke ? 0.58 : p.isPow ? 0.42 : 0.25;
    this.shakeMag = p.isNuke ? 18 : p.isPow ? 12 : w.id === 'mortar' ? 9 : 6;
    this.spawnThemedBurst(p, blastR);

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
        const shieldMit = a.shieldActive ? 0.55 : 1;
        const dmg = Math.max(15, Math.round(baseDmg * falloff * p.dmgMultiplier * defMit * shieldMit));
        a.hp = Math.max(0, a.hp - dmg);
        a.hurtTimer = 0.65; a.squash = 1; a.expr = 'hurt'; a.exprTimer = 0.85;
        a.rage = Math.min(100, a.rage + 26);

        // NO knockback fling! Ants stay firmly planted unless the crater removes ground directly beneath them.
        if (shooter && shooter.id !== a.id) {
          shooter.damageDealt = (shooter.damageDealt ?? 0) + dmg;
          shooter.rage = Math.min(100, shooter.rage + 22); shooter.expr = 'happy'; shooter.exprTimer = 1.0;
        }
        this.spawnFloat(a.x, a.y - (a.isBoss ? 70 : 44), p.isPetOrb ? `Pet -${dmg}` : p.isNuke ? `☢️ -${dmg}` : `-${dmg}`, p.isNuke || p.isPow ? '#fde047' : '#ef4444');
        if (a.hp <= 0) {
          a.alive = false; a.expr = 'ko';
          this.spawnBurst(a.x, a.y - 16, '#fde047', 30);
          this.spawnFloat(a.x, a.y - 62, 'KO! 💥', '#fb7185'); arenaSfx.ko();
        }
      }
    }
  }

  private spawnThemedBurst(p: Projectile, blastR: number) {
    const theme = getBurstTheme(p);
    this.shockwaves.push({ x: p.x, y: p.y, r: 8, maxR: blastR * 1.12, life: 0.36, maxLife: 0.36, color: theme.ringColor });
    for (let i = 0; i < theme.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 245;
      const size = theme.sizeMin + Math.random() * (theme.sizeMax - theme.sizeMin);
      this.particles.push({
        x: p.x, y: p.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (theme.shape === 'petal' ? 35 : 70),
        life: 0.4 + Math.random() * 0.52,
        maxLife: 0.92,
        size,
        color: theme.colors[i % theme.colors.length],
        gravity: theme.gravity,
        shape: theme.shape,
        rot: Math.random() * Math.PI * 2,
      });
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
      let leveledUp = false;
      const myTeam = this.isOnline
        ? (this.ants.find((a) => a.id === this.myPlayerId)?.team ?? 0)
        : 0;
      if (winningTeam === myTeam) {
        const st = this.activeStage ? EXPEDITION_STAGES.find((x) => x.stage === this.activeStage) : null;
        rewardCoins = st ? st.rewardCoins : (this.onlineMode === '2v2' ? 190 : 140);
        rewardGems = st ? st.rewardGems : (this.onlineMode === '2v2' ? 22 : 14);
        rewardXp = st ? st.rewardXp : 55;
        rewardStones = st ? [...st.rewardStones] : ['stone_1', 'stone_2'];
        leveledUp = addReward(this.profile, rewardCoins, rewardGems, rewardXp, rewardStones, this.isBossBattle, this.activeStage ?? undefined).leveledUp;
      } else {
        rewardCoins = 45; rewardGems = 5; rewardXp = 22; rewardStones = ['stone_1'];
        this.profile.coins += rewardCoins; this.profile.gems += rewardGems; this.profile.matchesPlayed += 1;
        addMaterial(this.profile, 'stone_1', 1);
        leveledUp = grantXp(this.profile, rewardXp).leveledUp;
        saveProfile(this.profile);
      }
      this.matchResult = {
        winningTeam, winnerNames: winningTeam === 'draw' ? [] : this.ants.filter((a) => a.team === winningTeam).map((a) => a.name),
        turns: this.turnNumber, rewardCoins, rewardGems, rewardStones, rewardXp, leveledUp, newLevel: this.profile.level,
        isBossBattle: this.isBossBattle, stageNum: this.activeStage ?? undefined,
      };
      if (this.isBossBattle && winningTeam === myTeam) {
        this.startExpeditionGacha(myTeam);
      } else {
        this.gachaActive = false;
      }
      this.render();
      return true;
    }
    return false;
  }

  private stopGachaTimer() {
    if (this.gachaInterval !== null) {
      window.clearInterval(this.gachaInterval);
      this.gachaInterval = null;
    }
  }

  private startExpeditionGacha(winningTeam: 0 | 1 | 'draw') {
    this.stopGachaTimer();
    this.gachaActive = true;
    this.gachaCards = rollExpeditionGachaDeck();
    this.gachaWonLabels = [];
    // Sort winning team by highest damageDealt FIRST!
    const winners = this.ants
      .filter((a) => a.team === winningTeam && !a.isBoss)
      .sort((a, b) => (b.damageDealt ?? 0) - (a.damageDealt ?? 0));
    this.gachaTurnOrder = winners.map((a) => a.id);
    this.gachaPicksLeft = {};
    for (const w of winners) this.gachaPicksLeft[w.id] = 2;
    this.gachaPickerIdx = 0;
    this.gachaTimer = 10;
    this.gachaBotDelay = 0.85;

    this.gachaInterval = window.setInterval(() => {
      if (!this.gachaActive) { this.stopGachaTimer(); return; }
      const pickerId = this.getCurrentGachaPickerId();
      if (!pickerId) {
        // Reveal remaining unpicked cards dimmed!
        this.gachaCards.forEach((c) => { c.revealed = true; });
        this.stopGachaTimer();
        this.render();
        return;
      }
      const picker = this.ants.find((a) => a.id === pickerId);
      if (picker?.isBot) {
        this.gachaBotDelay -= 0.25;
        if (this.gachaBotDelay <= 0) {
          this.pickRandomGachaCard(pickerId);
          this.gachaBotDelay = 0.9;
        }
      } else {
        this.gachaTimer = Math.max(0, this.gachaTimer - 0.25);
        const tEl = this.root.querySelector('#as-gacha-timer');
        if (tEl) tEl.textContent = `${Math.ceil(this.gachaTimer)}d`;
        if (this.gachaTimer <= 0) {
          this.pickRandomGachaCard(pickerId);
        }
      }
    }, 250);
  }

  private getCurrentGachaPickerId(): string | null {
    const anyLeft = this.gachaCards.some((c) => !c.pickedById);
    if (!anyLeft || this.gachaTurnOrder.length === 0) return null;
    for (let i = 0; i < this.gachaTurnOrder.length; i++) {
      const idx = (this.gachaPickerIdx + i) % this.gachaTurnOrder.length;
      const pid = this.gachaTurnOrder[idx];
      if ((this.gachaPicksLeft[pid] ?? 0) > 0) return pid;
    }
    return null;
  }

  private pickRandomGachaCard(pickerId: string) {
    const avail = this.gachaCards.filter((c) => !c.pickedById);
    if (avail.length === 0) return;
    const chosen = avail[Math.floor(Math.random() * avail.length)];
    this.pickGachaCard(pickerId, chosen.index);
  }

  private pickGachaCard(pickerId: string, cardIdx: number) {
    const card = this.gachaCards[cardIdx];
    if (!card || card.pickedById) return;
    const picker = this.ants.find((a) => a.id === pickerId);
    card.pickedById = pickerId;
    card.pickedByName = picker?.name ?? 'Pemain';
    card.revealed = true;
    this.gachaPicksLeft[pickerId] = Math.max(0, (this.gachaPicksLeft[pickerId] ?? 0) - 1);
    const isMe = this.isOnline ? pickerId === this.myPlayerId : pickerId === 'a1' || !picker?.isBot;
    if (isMe) {
      const prizeTxt = applyGachaReward(this.profile, card);
      this.gachaWonLabels.push(prizeTxt);
      arenaSfx.powerup();
    }
    this.gachaPickerIdx = (this.gachaPickerIdx + 1) % Math.max(1, this.gachaTurnOrder.length);
    this.gachaTimer = 10;
    if (!this.getCurrentGachaPickerId()) {
      this.gachaCards.forEach((c) => { c.revealed = true; });
      this.stopGachaTimer();
    }
    this.render();
  }

  private endTurn() {
    if (this.checkMatchEnd()) return;
    let next = (this.activeSeat + 1) % this.ants.length;
    let guard = 0;
    while (!this.ants[next].alive && guard < this.ants.length) { next = (next + 1) % this.ants.length; guard++; }
    this.activeSeat = next; this.turnNumber += 1;
    this.wind = Number(((Math.random() - 0.5) * 4.4).toFixed(1));
    this.turnTimer = 30; this.phase = 'aim'; this.camManual = false; this.walkDistAccum = 0; this.botThinkTimer = 0.95;
    const a = this.ants[next];
    a.energy = a.maxEnergy; a.attackMode = 'normal'; a.attackCombo = []; a.usedItems = []; a.teleportActive = false; a.nukeActive = false; a.shieldActive = false; a.noWindShot = false; a.powActive = false;
    if (this.isOnline && this.mp.role === 'host') {
      this.mp.send({ type: 'TURN_SYNC', activeSeat: this.activeSeat, wind: this.wind, turnNumber: this.turnNumber, ants: this.ants });
    }
    this.syncHudDom();
  }

  private clampCamX(x: number): number {
    return Math.max(0, Math.min(Math.max(0, WORLD_W - VIEW_W), x));
  }

  private clampCamY(y: number): number {
    return Math.max(0, Math.min(Math.max(0, WORLD_H - VIEW_H), y));
  }

  private updateCamera(dt: number) {
    if (this.camManual || this.panDrag.active) return;
    let targetX = this.camX;
    let targetY = this.camY;
    if (this.phase === 'firing' && this.projectiles.length > 0) {
      const p = this.projectiles[0];
      targetX = p.x - VIEW_W / 2;
      targetY = p.y - VIEW_H * 0.48;
    } else if (this.phase === 'drop') {
      const focus = this.getViewerAnt() ?? this.ants[0];
      if (focus) {
        targetX = focus.x - VIEW_W / 2;
        targetY = focus.y - VIEW_H * 0.42;
      }
    } else {
      const act = this.ants[this.activeSeat];
      if (act) {
        targetX = act.x - VIEW_W / 2;
        targetY = act.y - VIEW_H * 0.62;
      }
    }
    const alpha = 1 - Math.exp(-5.4 * dt);
    this.camX = this.clampCamX(this.camX + (this.clampCamX(targetX) - this.camX) * alpha);
    this.camY = this.clampCamY(this.camY + (this.clampCamY(targetY) - this.camY) * alpha);
  }

  // ==================== MICRO-WORLD CANVAS RENDER ====================
  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    const meta = MAPS[this.mapId];

    ctx.save();
    if (this.shakeTimer > 0) {
      const m = this.shakeMag * (this.shakeTimer / 0.35);
      ctx.translate((Math.random() - 0.5) * m * 2, (Math.random() - 0.5) * m * 2);
    }

    // Parallax AI-painted backdrop (moves gently as camera pans the 2160x880 world!)
    const bgImg = this.mapBgImages[this.mapId];
    const maxCamX = Math.max(1, WORLD_W - VIEW_W);
    const maxCamY = Math.max(1, WORLD_H - VIEW_H);
    const bgW = VIEW_W * 1.48;
    const bgH = VIEW_H * 1.18;
    const bgX = -(this.camX / maxCamX) * (bgW - VIEW_W);
    const bgY = -(this.camY / maxCamY) * (bgH - VIEW_H);
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      ctx.drawImage(bgImg, bgX, bgY, bgW, bgH);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      sky.addColorStop(0, meta.skyTop); sky.addColorStop(0.55, meta.skyMid); sky.addColorStop(1, meta.skyBottom);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // World-space camera transform!
    ctx.save();
    ctx.translate(-Math.round(this.camX), -Math.round(this.camY));

    // Subtle atmospheric pollen motes drifting gently with the wind
    ctx.fillStyle = this.mapId === 'mushroom' ? 'rgba(249,168,212,0.72)' : 'rgba(255,250,205,0.72)';
    for (const m of this.motes) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.85, 0, Math.PI * 2); ctx.fill(); }

    // Destructible carved foreground islands + indestructible stone bedrock layer
    ctx.drawImage(this.terrainCanvas, 0, 0);
    ctx.drawImage(this.bedrockCanvas, 0, 0);

    const active = this.ants[this.activeSeat];
    // No trajectory arc or direction dots when pressing Space or idling — only on mouse slingshot drag!
    if (this.phase === 'aim' && active && active.alive && this.isMyControl() && this.draggingAim) {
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
    }

    const nowSec = performance.now() / 1000;
    const viewer = this.getViewerAnt();
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (this.phase === 'drop' && a.dropping) {
        // Vertical landing guide line under YOUR OWN dropping ant
        if (viewer && a.id === viewer.id) {
          const ly = findSurfaceY(this.mask, a.x, Math.max(a.y, 120));
          ctx.save();
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = ly !== null ? 'rgba(253,224,71,0.85)' : 'rgba(239,68,68,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(a.x, a.y + 4); ctx.lineTo(a.x, ly ?? WORLD_H - 34); ctx.stroke();
          ctx.setLineDash([]);
          if (ly !== null) {
            ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.ellipse(a.x, ly + 1, 16 + Math.sin(nowSec * 7) * 3, 5, 0, 0, Math.PI * 2); ctx.stroke();
          } else {
            ctx.font = '800 13px "Baloo 2", sans-serif'; ctx.textAlign = 'center';
            ctx.fillStyle = '#ef4444'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 3;
            ctx.strokeText('⚠️ Jurang!', a.x, WORLD_H - 42); ctx.fillText('⚠️ Jurang!', a.x, WORLD_H - 42);
          }
          ctx.restore();
        }
        drawParachute(ctx, a, nowSec);
      }
      if (a.isBoss) drawExpeditionBoss(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim', this.turnTimer, nowSec);
      else this.drawChibiAnt(ctx, a, a.seatIndex === this.activeSeat && this.phase === 'aim');
    }

    for (const p of this.projectiles) {
      drawCustomProjectile(ctx, p, nowSec);
    }

    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife) * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4.5 * (sw.life / sw.maxLife) + 1;
      ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    const fg1 = this.mapId === 'canyon' ? '#9a3412' : this.mapId === 'mushroom' ? '#4c1d95' : this.mapId === 'exp_butterfly' ? '#9d174d' : this.mapId === 'exp_sage' ? '#115e59' : this.mapId === 'exp_demon' ? '#450a0a' : '#2e7d32';
    const fg2 = this.mapId === 'canyon' ? '#c2410c' : this.mapId === 'mushroom' ? '#6d28d9' : this.mapId === 'exp_butterfly' ? '#db2777' : this.mapId === 'exp_sage' ? '#14b8a6' : this.mapId === 'exp_demon' ? '#7f1d1d' : '#43a047';
    const blade = (bx: number, by: number, tx: number, ty: number, w: number, col: string) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(bx - w, by); ctx.quadraticCurveTo(bx + (tx - bx) * 0.3, (by + ty) * 0.55, tx, ty); ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 + w * 0.6, (by + ty) * 0.55, bx + w, by); ctx.closePath(); ctx.fill();
    };
    blade(-8, WORLD_H + 10, 44, 610, 38, fg1); blade(28, WORLD_H + 10, 108, 700, 26, fg2);
    blade(WORLD_W + 8, WORLD_H + 10, WORLD_W - 48, 600, 40, fg1); blade(WORLD_W - 28, WORLD_H + 10, WORLD_W - 112, 695, 26, fg2);

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'petal') {
        ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot ?? 0);
        ctx.beginPath(); ctx.ellipse(0, 0, pt.size * 1.25, pt.size * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      } else if (pt.shape === 'spark') {
        ctx.translate(pt.x, pt.y); ctx.rotate(Math.atan2(pt.vy, pt.vx));
        ctx.beginPath(); ctx.ellipse(0, 0, pt.size * 1.6, pt.size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      } else if (pt.shape === 'seed') {
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, pt.size * 0.72, pt.size * 1.15, 0.3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 22px "Baloo 2", sans-serif'; ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 4.5;
      ctx.strokeText(ft.text, ft.x, ft.y); ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1; ctx.restore(); // end world transform
    ctx.restore(); // end shake transform
    this.drawMinimap();
  }

  private drawMinimap() {
    const mctx = this.minimapCtx;
    if (!mctx || !this.minimapCanvas) return;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = 'rgba(20, 14, 10, 0.78)';
    mctx.fillRect(0, 0, mw, mh);
    mctx.drawImage(this.terrainCanvas, 0, 0, mw, mh);
    mctx.drawImage(this.bedrockCanvas, 0, 0, mw, mh);
    for (const a of this.ants) {
      if (!a.alive) continue;
      const mx = (a.x / WORLD_W) * mw;
      const my = (a.y / WORLD_H) * mh;
      mctx.fillStyle = a.seatIndex === this.activeSeat ? '#fde047' : a.team === 0 ? '#ef4444' : '#38bdf8';
      mctx.beginPath(); mctx.arc(mx, my - 2, a.isBoss ? 4.4 : 3.1, 0, Math.PI * 2); mctx.fill();
    }
    // Bright camera viewport rectangle (click/drag minimap to jump anywhere!)
    const vx = (this.camX / WORLD_W) * mw;
    const vy = (this.camY / WORLD_H) * mh;
    const vw = (VIEW_W / WORLD_W) * mw;
    const vh = (VIEW_H / WORLD_H) * mh;
    mctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    mctx.fillRect(vx, vy, vw, vh);
    mctx.strokeStyle = '#fde047';
    mctx.lineWidth = 2;
    mctx.strokeRect(vx + 0.5, vy + 0.5, vw - 1, vh - 1);
  }

  private drawChibiAnt(ctx: CanvasRenderingContext2D, a: AntState, isActive: boolean) {
    const t = performance.now() / 220;
    const aura = getAuraInfo(Math.max(a.forgeLevel, a.armorLevel));
    const armor = ARMOR_CATALOG[a.armorItem] ?? ARMOR_CATALOG.tunik_daun;
    const pants = PANTS_CATALOG[a.pantsItem] ?? PANTS_CATALOG.celana_kain;
    const sq = a.squash * 0.16;
    const blink = a.expr === 'idle' && Math.sin(t * 0.35 + a.seatIndex * 2.1) > 0.965;

    ctx.save(); ctx.translate(a.x, a.y);
    ctx.fillStyle = 'rgba(28,42,18,0.28)'; ctx.beginPath(); ctx.ellipse(0, 1, 21, 5.5, 0, 0, Math.PI * 2); ctx.fill();

    if (a.shieldActive) {
      ctx.save(); ctx.strokeStyle = '#818cf8'; ctx.fillStyle = 'rgba(129,140,248,0.18)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, -24, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }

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

    // Graceful animated multi-layered wings!
    drawAnimatedWings(ctx, a.wing, performance.now() / 1000, a.seatIndex);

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

    // Foreground Weapon (actual FRUIT thrown for fruit weapons, or evolved cannon at +6/+9/+12!)
    drawHeldWeapon(ctx, a.weaponItem, a.forgeLevel, a.angle, a.powActive);

    ctx.restore(); ctx.restore();

    // Classic translucent circular Angle Protractor Dial & Direction Pointer (ONLY for YOUR active ant!)
    const viewer = this.getViewerAnt();
    const showAngleDial = isActive && viewer && a.id === viewer.id;
    if (showAngleDial) {
      ctx.save();
      ctx.translate(0, -20);
      // Translucent segmented circular compass ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 45, 0, Math.PI * 2); ctx.stroke();
      // Short golden directional arrow pointer showing exact weapon angle (no long trajectory dots!)
      const pRad = (a.angle * Math.PI) / 180;
      const dx = Math.cos(pRad) * a.facing;
      const dy = -Math.sin(pRad);
      ctx.save();
      ctx.translate(dx * 42, dy * 42);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = a.powActive ? '#ec4899' : '#fde047';
      ctx.strokeStyle = '#3b1e0a'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-3, 0); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    // Name only (floating HP bar in world removed — top HUD keeps team HP bars cleanly!)
    // Fixed coordinate bug: uses local (0, ...) because ctx.translate(a.x, a.y) is still active!
    ctx.font = '800 11.5px "Nunito", sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = '#1e130c'; ctx.lineWidth = 3.5;
    const label = a.forgeLevel > 0 ? `${a.name} +${a.forgeLevel}` : a.name;
    ctx.strokeText(label, 0, -64); ctx.fillStyle = a.team === 0 ? '#fde047' : '#bae6fd'; ctx.fillText(label, 0, -64);

    // Classic angle readout badge right beneath feet for YOUR active ant!
    if (showAngleDial) {
      ctx.font = '800 14px "Baloo 2", sans-serif'; ctx.textAlign = 'center';
      ctx.strokeStyle = '#1e130c'; ctx.lineWidth = 4;
      ctx.strokeText(`${Math.round(a.angle)}°`, 0, 18);
      ctx.fillStyle = '#fde047';
      ctx.fillText(`${Math.round(a.angle)}°`, 0, 18);
    }

    // Styled Floating Chat Bubble (fixed local x=0!)
    if (a.chatText && (a.chatTimer ?? 0) > 0) {
      const b = BUBBLE_CATALOG[a.bubble ?? 'klasik'];
      ctx.font = '800 12.5px "Baloo 2", sans-serif';
      const tw = Math.min(200, Math.max(54, ctx.measureText(a.chatText).width + 22));
      const bx = -tw / 2;
      const by = -112;
      ctx.fillStyle = b.bg; ctx.strokeStyle = b.border; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(bx, by, tw, 28, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, by + 28); ctx.lineTo(0, by + 35); ctx.lineTo(6, by + 28); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = b.text; ctx.textAlign = 'center';
      ctx.fillText(a.chatText.slice(0, 26), 0, by + 18.5);
    }

    ctx.restore();
  }

  // ==================== DOM DISPATCH ====================
  private viewState(): ViewState {
    return {
      profile: this.profile, myName: this.myName, toast: this.toast, toastErr: this.toastErr, muted: isArenaMuted(),
      shopTab: this.shopTab, shopFilter: this.shopFilter, bagTab: this.bagTab, faceTab: this.faceTab, hubChatText: this.hubChatText,
      forgeTab: this.forgeTab, forgeTarget: this.forgeTarget, forgeStones: this.forgeStones, forgeLuck: this.forgeLuck, forgeProtect: this.forgeProtect,
      arenaTab: this.arenaTab, selectedMap: this.selectedMap, localMode: this.localMode, expeditionAlly: this.expeditionAlly, botDiff: this.botDiff,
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
    const team0 = this.ants.filter((a) => a.team === 0);
    const team1 = this.ants.filter((a) => a.team === 1);
    const rightTiles = ATTACK_MODES.filter((m) => m.id !== 'normal');
    const equippedWName = active ? (WEAPON_CATALOG[active.weaponItem]?.name ?? 'Meriam Kayu') : 'Meriam Kayu';

    const pill = (a: AntState) => `
      <div class="as-b-player-pill t${a.team} ${a.seatIndex === this.activeSeat ? 'active' : ''} ${a.alive ? '' : 'dead'}" data-hp-id="${a.id}">
        <div style="flex:1;min-width:0">
          <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${a.isBoss ? '👑 ' : ''}${esc(a.name)}</div>
          <div class="as-b-hp-mini"><div class="as-b-hp-fill ${a.team === 1 ? 't1' : ''}" id="as-hp-bar-${a.id}" style="width:${Math.max(0, (a.hp / a.maxHp) * 100)}%"></div></div>
          <div id="as-hp-txt-${a.id}" style="font-size:8.5px;color:#fde68a">${a.hp}/${a.maxHp}</div>
        </div>
      </div>`;

    return `
      <div class="as-battle-page">
        <div class="as-battle-frame">
          <div class="as-b-stage">
            <canvas class="as-b-canvas" id="as-canvas" width="${VIEW_W}" height="${VIEW_H}"></canvas>

            <!-- Top Overlay: Minimap | Team HP + Timer Orb | Portrait & Icons -->
            <div class="as-b-top">
              <canvas class="as-b-minimap" id="as-minimap" width="176" height="72" title="Klik/geser minimap untuk mengintip seluruh map!"></canvas>
              <div class="as-b-teams">
                <div class="as-b-team-group">${team0.map(pill).join('')}</div>
                <div class="as-b-timer" id="as-timer-el">${Math.ceil(this.turnTimer)}</div>
                <div class="as-b-team-group">${team1.map(pill).join('')}</div>
              </div>
              <div class="as-b-right-cluster">
                <div class="as-b-topbtns">
                  <button class="as-b-iconbtn" data-as="mute">${isArenaMuted() ? '🔇' : '🔊'}</button>
                  <button class="as-b-iconbtn" data-as="leave-game">🚪 Keluar</button>
                </div>
                <div class="as-b-portrait" id="as-b-portrait">
                  ${active && !active.isBoss ? renderAntHeroSvg({ bodyColor: active.color, equippedWeapon: active.weaponItem, equippedArmor: active.armorItem, equippedPants: active.pantsItem, hat: active.hat, glasses: active.glasses, eyeStyle: active.eyeStyle, earStyle: active.earStyle, mouth: active.mouth, wing: active.wing, pet: active.pet, weaponLevels: { [active.weaponItem]: active.forgeLevel }, armorLevels: { [active.armorItem]: active.armorLevel } }, 38) : `<span style="font-size:26px">${bossEmoji(active?.bossKind)}</span>`}
                  <div><div style="color:#fde047">${active ? esc(active.name) : ''}</div><div id="as-b-port-ang">${active ? `${Math.round(active.angle)}°` : ''}</div></div>
                </div>
              </div>
            </div>

            <div class="as-b-turn-toast" id="as-banner-el">Giliran: ${active ? esc(active.name) : ''}</div>
            <button class="as-b-focus-btn" id="as-focus-btn" title="Kembalikan kamera ke semut aktif">🎯 Fokus</button>
            <button class="as-b-pan-btn as-b-pan-left" id="as-pan-left" title="Geser kamera kiri">◀</button>
            <button class="as-b-pan-btn as-b-pan-right" id="as-pan-right" title="Geser kamera kanan">▶</button>

            ${this.missionTimer > 0 && this.missionBossName ? `<div class="as-b-mission-card" id="as-mission-card">
              <button class="as-b-mission-close" id="as-mission-close">✕</button>
              <div class="as-b-mission-col"><h4>Syarat menang</h4><p>▶ Mengalahkan <b>${esc(this.missionBossName)}</b></p></div>
              <div class="as-b-mission-col"><h4>Syarat kalah</h4><p>▶ Semua semut dikalahkan</p></div>
            </div>` : ''}

            <!-- Bottom-left translucent chat overlay -->
            <div class="as-b-chat-overlay">
              <div class="as-b-chat-feed" id="as-b-chat-feed">
                ${this.chatLog.map((c) => `<div><b style="color:${c.color}">[${esc(c.sender)}]</b> ${esc(c.text)}</div>`).join('')}
              </div>
              <div class="as-b-chat-inputrow">
                <input class="as-b-chat-input" id="as-game-chat" maxlength="24" placeholder="Ketik chat balon..." />
                ${['Halo!', 'Awas!', 'GG!'].map((t) => `<button class="as-b-chat-chip" data-as="say" data-text="${t}">${t}</button>`).join('')}
              </div>
            </div>

            <!-- Bottom-right active Combo Queue -->
            <div class="as-b-combo-strip" id="as-b-combo-strip">Combo: Normal (0⚡)</div>
          </div>

          <!-- Slim Classic Bottom Mahogany & Gold Bar (Image 2 Layout!) -->
          <section class="as-b-bar">
            <div class="as-b-left">
              <div class="as-b-left-top">
                <span class="as-b-angle-pill" id="as-angle-el">45°</span>
                <button class="as-b-microbtn" data-as="ang-down">−</button>
                <button class="as-b-microbtn" data-as="ang-up">+</button>
                <button class="as-b-microbtn" id="as-walk-left" title="Jalan Kiri">◀</button>
                <button class="as-b-microbtn" id="as-walk-right" title="Jalan Kanan">▶</button>
                <span class="as-b-wlock" id="as-b-wlock" title="Senjata terkunci sesuai yang dipakai di Tas">🔒 ${esc(equippedWName)}</span>
                <span class="as-b-last-pill" id="as-b-last-shot" title="Pengingat sudut & daya tembakan terakhirmu">📌 —</span>
              </div>
              <div class="as-b-ruler-wrap">
                <div class="as-b-ruler-prev" id="as-power-prev" style="display:none">
                  <div class="as-b-ruler-prev-tag" id="as-power-prev-lbl">0</div>
                  <div class="as-b-ruler-prev-line"></div>
                </div>
                <div class="as-b-ruler">
                  <div class="as-b-ruler-fill" id="as-power-fill" style="width:0%"></div>
                  <div class="as-b-ruler-nums"><span>0</span><span>10</span><span>20</span><span>30</span><span>40</span><span>50</span><span>60</span><span>70</span><span>80</span><span>90</span><span>100</span></div>
                </div>
              </div>
              <div class="as-b-energy">
                <div class="as-b-energy-fill" id="as-energy-fill" style="width:100%"></div>
                <div class="as-b-energy-lbl" id="as-energy-text">⚡ Energi 240 / 240</div>
              </div>
            </div>

            <div class="as-b-wind">
              <span class="as-b-wind-val" id="as-wind-val">0.0</span>
              <span class="as-b-wind-arrow" id="as-wind-arr">ANGIN</span>
            </div>

            <div class="as-b-right">
              ${(this.profile.loadoutItems ?? ['teleport', 'heal', 'nuke']).slice(0, 3).map((iid, idx) => {
                const it = ITEMS[iid];
                const hk = idx === 0 ? 'Z' : idx === 1 ? 'X' : 'V';
                return `<button class="as-b-util" data-as="item" data-iid="${iid}" title="${it.name} (${hk} · ${it.energyCost}⚡)">${it.icon}<small>${hk}</small></button>`;
              }).join('')}
              <button class="as-b-util" data-as="clear-combo" title="Reset Combo (C)">↺<small>C</small></button>
              ${rightTiles.map((m) => `<button class="as-b-tile" data-as="combo-add" data-mid="${m.id}" title="${m.desc}"><span>${m.shortLabel}</span><small>${m.energyCost}</small></button>`).join('')}
              <button class="as-b-fire-orb" id="as-fire-btn" data-as="pow" title="Amarah! Penuh 100% = klik / tekan P untuk aktifkan tembakan super! (Tembak: tahan SPASI atau tarik semut)"><span>AMARAH</span><small>0%</small></button>
            </div>
          </section>
        </div>

        ${this.matchResult && this.gachaActive ? this.renderGachaModal() : this.matchResult ? this.renderResultModal() : ''}
      </div>
    `;
  }

  private gachaCardArt(card: GachaCard): string {
    if (card.kind === 'mat' && card.matId) return materialSvg(card.matId, 38);
    if (card.kind === 'weapon' && card.weaponId) return weaponSvg(card.weaponId, 42, 0);
    if (card.kind === 'wing' && card.wingId) return wingSvg(card.wingId, 42);
    if (card.kind === 'gem') return currencyIcon('gem', 34);
    return currencyIcon('gold', 34);
  }

  private renderGachaModal(): string {
    const pickerId = this.getCurrentGachaPickerId();
    const picker = pickerId ? this.ants.find((a) => a.id === pickerId) : null;
    const isMyPick = Boolean(pickerId && (this.isOnline ? pickerId === this.myPlayerId : pickerId === 'a1' || !picker?.isBot));
    const dmgBoard = this.gachaTurnOrder
      .map((id) => {
        const a = this.ants.find((x) => x.id === id);
        return a ? `${esc(a.name)}: <b>${a.damageDealt ?? 0}</b> dmg` : '';
      })
      .filter(Boolean)
      .join(' · ');

    return `<div class="modal-backdrop">
      <div class="modal-card" style="max-width:560px;text-align:center;font-family:'Nunito',sans-serif;border:3.5px solid #c9922c">
        <h2 style="margin:0 0 4px;font-family:'Baloo 2',sans-serif">🃏 Gacha Hadiah Ngarai Ekspedisi!</h2>
        <div style="font-size:11.5px;font-weight:800;color:#78350f;margin-bottom:4px">Urutan damage tertinggi: ${dmgBoard}</div>
        <div style="font-size:12.5px;font-weight:800;color:#9a3412">
          ${pickerId ? (isMyPick ? `Giliranmu! Pilih <b>${this.gachaPicksLeft[pickerId] ?? 0} kartu lagi</b> · <span id="as-gacha-timer">${Math.ceil(this.gachaTimer)}d</span>` : `⏳ ${esc(picker?.name ?? 'Kawan')} sedang memilih kartu...`) : '✨ Semua kartu terbuka!'}
        </div>
        <div class="as-gacha-grid">
          ${this.gachaCards.map((c) => {
            const picked = Boolean(c.pickedById);
            const shown = picked || c.revealed;
            const canClick = isMyPick && !picked && Boolean(pickerId);
            return `<button class="as-gacha-card rarity-${c.rarity} ${shown ? 'revealed' : ''} ${c.revealed && !picked ? 'dim' : ''}" data-as="pick-gacha" data-idx="${c.index}" ${canClick ? '' : 'disabled'}>
              ${shown ? `${this.gachaCardArt(c)}<span class="as-rarity-tag ${c.rarity}">${c.rarity}</span><span>${esc(c.label)}</span>${picked ? `<small style="color:#9a3412">${esc(c.pickedByName ?? '')}</small>` : ''}` : `<span style="font-size:28px">❓</span><span>Kartu #${c.index + 1}</span>`}
            </button>`;
          }).join('')}
        </div>
        ${this.gachaWonLabels.length > 0 ? `<div style="font-size:11.5px;font-weight:800;color:#15803d;margin-bottom:8px">Didapat: ${this.gachaWonLabels.map(esc).join(', ')}</div>` : ''}
        ${!pickerId ? `<button class="as-btn-primary" data-as="close-gacha">🎁 Lihat Ringkasan Hadiah</button>` : ''}
      </div>
    </div>`;
  }

  private renderResultModal(): string {
    const r = this.matchResult!;
    const matCounts = new Map<MaterialId, number>();
    for (const m of r.rewardStones ?? []) matCounts.set(m, (matCounts.get(m) ?? 0) + 1);

    return `<div class="modal-backdrop">
      <div class="modal-card" style="text-align:center;font-family:'Nunito',sans-serif;border:3.5px solid #3b1e0a">
        <div style="font-size:44px">🏆</div>
        <h2 style="font-family:'Baloo 2',sans-serif">${r.winningTeam === 'draw' ? 'Seri!' : `${esc(r.winnerNames.join(' & '))} Menang!`}</h2>
        <p class="modal-sub">Selesai dalam ${r.turns} giliran.</p>
        ${r.leveledUp ? `<div class="as-lvup-banner">🎉 NAIK LEVEL ke LV.${r.newLevel ?? this.profile.level}! (+55 HP · +4 ATK · +3 DEF · +140 Koin · +18 Bintang Madu · +1 Batu Lv.2)</div>` : ''}
        <div class="as-reward-grid">
          ${r.rewardCoins ? `<div class="as-reward-chip">${currencyIcon('gold', 34)}<b>+${r.rewardCoins}</b><span>Koin</span></div>` : ''}
          ${r.rewardGems ? `<div class="as-reward-chip">${currencyIcon('gem', 34)}<b>+${r.rewardGems}</b><span>Bintang</span></div>` : ''}
          ${r.rewardXp ? `<div class="as-reward-chip"><span style="font-size:28px;line-height:34px">⭐</span><b>+${r.rewardXp}</b><span>EXP</span></div>` : ''}
          ${Array.from(matCounts.entries()).map(([mid, qty]) => `<div class="as-reward-chip">${materialSvg(mid, 34)}<b>×${qty}</b><span>${MATERIAL_CATALOG[mid].name.replace('Batu Tempa ', 'Batu ')}</span></div>`).join('')}
        </div>
        ${this.gachaWonLabels.length > 0 ? `<div style="font-size:11.5px;font-weight:800;color:#7c3aed;margin:0 0 10px">🃏 Gacha: ${this.gachaWonLabels.map(esc).join(' · ')}</div>` : ''}
        <div class="as-xp-bar" style="width:100%;margin:0 0 12px">
          <div class="as-xp-fill" style="width:${Math.min(100, (this.profile.xp / xpNeededForLevel(this.profile.level)) * 100)}%"></div>
          <span class="as-xp-lbl">LV.${this.profile.level} · EXP ${this.profile.xp} / ${xpNeededForLevel(this.profile.level)}</span>
        </div>
        <div class="modal-actions" style="justify-content:center;gap:10px">
          <button class="as-btn-soft" data-as="leave-game">⬅ Pulau Utama</button>
          <button class="as-btn-primary" data-as="rematch">🔄 Main Lagi</button>
        </div>
      </div>
    </div>`;
  }

  private syncHudDom() {
    const active = this.ants[this.activeSeat]; if (!active) return;
    const windVal = this.root.querySelector('#as-wind-val');
    const windArr = this.root.querySelector('#as-wind-arr');
    if (windVal && windArr) {
      const abs = Math.abs(this.wind).toFixed(1);
      windVal.textContent = abs;
      windArr.textContent = this.wind === 0 ? 'TENANG' : this.wind < 0 ? '◀◀ KIRI' : 'KANAN ▶▶';
    }
    const viewer = this.getViewerAnt();
    const isOwnTurn = viewer ? active.id === viewer.id : !active.isBot;

    const timerEl = this.root.querySelector('#as-timer-el');
    if (timerEl) { timerEl.textContent = `${Math.ceil(this.phase === 'drop' ? this.dropTimer : this.turnTimer)}`; timerEl.classList.toggle('low', this.phase !== 'drop' && this.turnTimer <= 8); }
    const bannerEl = this.root.querySelector('#as-banner-el');
    if (bannerEl) bannerEl.textContent = this.phase === 'drop' ? `🪂 Terjun! A/D atau ◀/▶ pilih posisi (${Math.ceil(this.dropTimer)}d)` : this.phase === 'aim' ? `Giliran: ${active.name}${active.isBot ? ' (Bot...)' : ''}` : this.phase === 'firing' ? '💥 Tembakan Meluncur!' : 'Menunggu...';
    const angleEl = this.root.querySelector('#as-angle-el');
    if (angleEl) angleEl.textContent = isOwnTurn ? `${Math.round(active.angle)}°` : '--°';
    const pKey = `${active.id}:${active.weaponItem}:${active.armorItem}:${active.forgeLevel}:${active.armorLevel}`;
    if (this.lastPortraitKey !== pKey) {
      const portEl = this.root.querySelector('#as-b-portrait');
      if (portEl) {
        portEl.innerHTML = `${!active.isBoss ? renderAntHeroSvg({ bodyColor: active.color, equippedWeapon: active.weaponItem, equippedArmor: active.armorItem, equippedPants: active.pantsItem, hat: active.hat, glasses: active.glasses, eyeStyle: active.eyeStyle, earStyle: active.earStyle, mouth: active.mouth, wing: active.wing, pet: active.pet, weaponLevels: { [active.weaponItem]: active.forgeLevel }, armorLevels: { [active.armorItem]: active.armorLevel } }, 38) : `<span style="font-size:26px">${bossEmoji(active.bossKind)}</span>`}<div><div style="color:#fde047">${esc(active.name)}</div><div id="as-b-port-ang"></div></div>`;
        this.lastPortraitKey = pKey;
      }
    }
    const portAng = this.root.querySelector('#as-b-port-ang');
    if (portAng) portAng.textContent = isOwnTurn ? `${Math.round(active.angle)}° · Amarah ${Math.round(active.rage)}%` : 'Lawan';
    const wLock = this.root.querySelector('#as-b-wlock'); if (wLock) wLock.textContent = `🔒 ${WEAPON_CATALOG[active.weaponItem]?.name ?? 'Meriam Kayu'}`;

    const lastPill = this.root.querySelector('#as-b-last-shot');
    if (lastPill) {
      if (viewer && viewer.lastPower !== null) {
        const angTxt = viewer.lastAngle !== null ? `${Math.round(viewer.lastAngle)}° · ` : '';
        lastPill.textContent = `📌 ${angTxt}${viewer.lastPower}`;
      } else {
        lastPill.textContent = '📌 —';
      }
    }

    for (const a of this.ants) {
      const bar = this.root.querySelector<HTMLElement>(`#as-hp-bar-${a.id}`);
      const txt = this.root.querySelector(`#as-hp-txt-${a.id}`);
      const pill = this.root.querySelector(`[data-hp-id="${a.id}"]`);
      if (bar) bar.style.width = `${Math.max(0, (a.hp / a.maxHp) * 100)}%`;
      if (txt) txt.textContent = `${a.hp}/${a.maxHp}`;
      if (pill) {
        pill.classList.toggle('active', a.seatIndex === this.activeSeat);
        pill.classList.toggle('dead', !a.alive);
      }
    }

    const comboInfo = resolveAttackCombo(active.attackCombo);
    const eRem = Math.max(0, active.energy - comboInfo.energyCost);
    const eFill = this.root.querySelector<HTMLElement>('#as-energy-fill'); const eText = this.root.querySelector('#as-energy-text');
    if (eFill && eText) {
      if (isOwnTurn) {
        eFill.style.width = `${Math.max(0, Math.min(100, (eRem / active.maxEnergy) * 100))}%`;
        eText.textContent = `⚡ Energi ${Math.round(eRem)} / ${active.maxEnergy}${comboInfo.energyCost > 0 ? ` (terpakai ${comboInfo.energyCost})` : ''}`;
      } else {
        eFill.style.width = '0%';
        eText.textContent = 'Giliran lawan — kekuatan disembunyikan';
      }
    }

    const comboStrip = this.root.querySelector('#as-b-combo-strip');
    if (comboStrip) {
      if (this.phase === 'drop') comboStrip.textContent = '🪂 Atur posisi mendaratmu! (↓ turun lebih cepat)';
      else if (!isOwnTurn) comboStrip.textContent = 'Menunggu giliranmu...';
      else if (active.powActive) comboStrip.innerHTML = `<span class="as-b-combo-tag">⚡ AMARAH SUPER SIAP!</span>`;
      else if (active.nukeActive) comboStrip.innerHTML = `<span class="as-b-combo-tag">☢️ BOM NUKLIR SIAP!</span>`;
      else if (active.noWindShot) comboStrip.innerHTML = `<span class="as-b-combo-tag">🎯 TANPA ANGIN!</span>`;
      else if (active.teleportActive) comboStrip.innerHTML = `<span class="as-b-combo-tag">✈️ Terbang</span>`;
      else if (active.attackCombo.length === 0) comboStrip.textContent = 'Combo: Normal (klik tile kanan untuk combo!)';
      else {
        comboStrip.innerHTML = `Combo: ${active.attackCombo.map((id) => `<span class="as-b-combo-tag">${getAttackMode(id).shortLabel}</span>`).join('+')} (${comboInfo.energyCost}⚡)`;
      }
    }

    // Power bar fills only during our own shot charge; reminder pin ALWAYS shows only our own last shot!
    const fill = this.root.querySelector<HTMLElement>('#as-power-fill');
    if (fill) fill.style.width = `${isOwnTurn && (this.charging || this.draggingAim) ? this.chargePower : 0}%`;
    const prev = this.root.querySelector<HTMLElement>('#as-power-prev');
    const prevLbl = this.root.querySelector('#as-power-prev-lbl');
    if (prev) {
      if (viewer && viewer.lastPower !== null) {
        prev.style.display = 'block';
        prev.style.left = `${Math.max(2, Math.min(98, viewer.lastPower))}%`;
        if (prevLbl) prevLbl.textContent = `${viewer.lastPower}`;
      } else {
        prev.style.display = 'none';
      }
    }

    const can = this.isMyControl();
    this.root.querySelectorAll<HTMLButtonElement>('.as-b-tile').forEach((b) => {
      const mid = b.dataset.mid as AttackModeId;
      const def = getAttackMode(mid);
      b.disabled = !can || active.teleportActive || active.attackCombo.length >= 5 || comboInfo.energyCost + def.energyCost > active.energy;
    });
    this.root.querySelectorAll<HTMLButtonElement>('.as-b-util').forEach((b) => {
      const id = b.dataset.iid as ItemId | undefined;
      if (!id) { b.disabled = !can || active.attackCombo.length === 0; return; }
      const used = active.usedItems.includes(id);
      b.classList.toggle('active', (id === 'teleport' && active.teleportActive) || (id === 'nuke' && Boolean(active.nukeActive)) || (id === 'shield' && Boolean(active.shieldActive)) || (id === 'focus' && Boolean(active.noWindShot)));
      b.disabled = !can || used || active.energy < ITEMS[id].energyCost || (id === 'heal' && active.healCharges <= 0);
    });
    const fBtn = this.root.querySelector<HTMLButtonElement>('#as-fire-btn');
    if (fBtn) {
      const ragePct = isOwnTurn ? Math.max(0, Math.min(100, Math.round(active.rage))) : 0;
      const powReady = isOwnTurn && active.rage >= 100;
      fBtn.style.setProperty('--pow-pct', `${ragePct}%`);
      fBtn.disabled = !can || !powReady;
      fBtn.classList.toggle('pow-ready', powReady);
      fBtn.classList.toggle('pow-active', isOwnTurn && active.powActive);
      fBtn.innerHTML = !isOwnTurn
        ? '<span>AMARAH</span><small>—</small>'
        : active.powActive
          ? '<span>AMARAH!</span><small>AKTIF</small>'
          : powReady
            ? '<span>AMARAH!</span><small>SIAP</small>'
            : `<span>AMARAH</span><small>${ragePct}%</small>`;
    }
  }

  private canvasToWorld(e: PointerEvent): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW_W + this.camX,
      y: ((e.clientY - rect.top) / rect.height) * VIEW_H + this.camY,
    };
  }

  private bindCanvas() {
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#as-canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.minimapCanvas = this.root.querySelector<HTMLCanvasElement>('#as-minimap');
    this.minimapCtx = this.minimapCanvas?.getContext('2d') ?? null;
    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        const pt = this.canvasToWorld(e); const active = this.ants[this.activeSeat];
        if (!pt) return;
        if (this.isMyControl() && active && Math.hypot(pt.x - active.x, pt.y - (active.y - 18)) <= 105) {
          this.draggingAim = true; this.chargePower = 12; active.expr = 'aim';
          this.canvas?.setPointerCapture?.(e.pointerId); e.preventDefault(); this.syncHudDom();
        } else {
          // Pan the wide 2160x880 map by dragging anywhere else!
          this.panDrag = { active: true, startX: e.clientX, startY: e.clientY, startCamX: this.camX, startCamY: this.camY };
          this.camManual = true;
          this.canvas?.setPointerCapture?.(e.pointerId);
        }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (this.panDrag.active && this.canvas) {
          const rect = this.canvas.getBoundingClientRect();
          const sx = rect.width > 0 ? VIEW_W / rect.width : 1;
          const sy = rect.height > 0 ? VIEW_H / rect.height : 1;
          this.camX = this.clampCamX(this.panDrag.startCamX - (e.clientX - this.panDrag.startX) * sx);
          this.camY = this.clampCamY(this.panDrag.startCamY - (e.clientY - this.panDrag.startY) * sy);
          return;
        }
        if (!this.draggingAim || !this.isMyControl()) return;
        const pt = this.canvasToWorld(e); const active = this.ants[this.activeSeat];
        if (!pt || !active) return;
        const dx = active.x - pt.x; const dy = active.y - 18 - pt.y; const dist = Math.hypot(dx, dy);
        if (dist > 8) { active.facing = dx >= 0 ? 1 : -1; active.angle = Math.max(5, Math.min(85, (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI)); this.chargePower = Math.max(0, Math.min(100, dist * 0.72)); }
        this.syncHudDom();
      });
      const endDrag = (e: PointerEvent) => {
        if (this.panDrag.active) {
          this.panDrag.active = false;
          try { this.canvas?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
          return;
        }
        if (!this.draggingAim) return;
        try { this.canvas?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
        if (this.chargePower >= 14) this.releaseShot();
        else { this.draggingAim = false; this.chargePower = 0; const active = this.ants[this.activeSeat]; if (active) active.expr = 'idle'; this.syncHudDom(); }
      };
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', () => { this.panDrag.active = false; this.draggingAim = false; this.chargePower = 0; this.syncHudDom(); });
      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.camManual = true;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.camX = this.clampCamX(this.camX + e.deltaX * 1.1);
        else if (e.shiftKey) this.camY = this.clampCamY(this.camY + e.deltaY * 0.8);
        else this.camX = this.clampCamX(this.camX + e.deltaY * 1.1);
      }, { passive: false });
    }
    if (this.minimapCanvas) {
      let mmDrag = false;
      const jumpTo = (e: PointerEvent) => {
        if (!this.minimapCanvas) return;
        const rect = this.minimapCanvas.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        this.camManual = true;
        this.camX = this.clampCamX(nx * WORLD_W - VIEW_W / 2);
        this.camY = this.clampCamY(ny * WORLD_H - VIEW_H / 2);
      };
      this.minimapCanvas.addEventListener('pointerdown', (e) => { mmDrag = true; this.minimapCanvas?.setPointerCapture?.(e.pointerId); jumpTo(e); });
      this.minimapCanvas.addEventListener('pointermove', (e) => { if (mmDrag) jumpTo(e); });
      this.minimapCanvas.addEventListener('pointerup', (e) => { mmDrag = false; try { this.minimapCanvas?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ } });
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
          case 'toggle-loadout': {
            const r = toggleLoadoutItem(this.profile, el.dataset.id as ItemId);
            this.setToast(r.msg, !r.ok); if (r.ok) arenaSfx.powerup(); this.render(); return;
          }
          case 'random-face': {
            const freeMouths: MouthId[] = ['senyum', 'seringai', 'kaget', 'lidah', 'kucing_w'];
            this.profile.eyeStyle = EYE_STYLES[Math.floor(Math.random() * EYE_STYLES.length)].id;
            this.profile.earStyle = EAR_STYLES[Math.floor(Math.random() * EAR_STYLES.length)].id;
            this.profile.mouth = freeMouths[Math.floor(Math.random() * freeMouths.length)];
            this.profile.bodyColor = BODY_COLORS[Math.floor(Math.random() * BODY_COLORS.length)].hex;
            saveProfile(this.profile); arenaSfx.powerup(); this.setToast('🎲 Gaya & warna semut diacak!'); this.render(); return;
          }
          case 'pick-gacha': {
            const pid = this.getCurrentGachaPickerId();
            if (pid) this.pickGachaCard(pid, Number(el.dataset.idx));
            return;
          }
          case 'close-gacha':
            this.stopGachaTimer(); this.gachaActive = false; this.render(); return;
          case 'exp-ally':
            this.expeditionAlly = (el.dataset.val === 'bot' ? 'bot' : 'solo');
            this.render(); return;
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
                  id: 'boss', name: stage.bossName, team: 1, isBot: true, isBoss: true, bossKind: stage.bossKind, botDifficulty: stage.difficulty,
                  color: stage.bossColor, hatColor: stage.bossAccent, hat: 'crown', wing: 'fire', pet: 'none',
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
          case 'leave-game': this.stopLoop(); this.gachaActive = false; this.stopGachaTimer(); this.mp.destroy(); this.isOnline = false; this.screen = 'island'; this.setToast(''); this.render(); return;
          case 'combo-add': this.addComboChip(el.dataset.mid as AttackModeId); return;
          case 'clear-combo': this.clearAttackCombo(); return;
          case 'item': this.useItem(el.dataset.iid as ItemId); return;
          case 'pow': this.togglePow(); return;
          case 'ang-up': { const a = this.ants[this.activeSeat]; if (a && this.isMyControl()) { a.angle = Math.min(85, a.angle + 3); this.syncHudDom(); } return; }
          case 'ang-down': { const a = this.ants[this.activeSeat]; if (a && this.isMyControl()) { a.angle = Math.max(5, a.angle - 3); this.syncHudDom(); } return; }
        }
      });
    });

    const wl = this.root.querySelector('#as-walk-left');
    wl?.addEventListener('pointerdown', () => this.keys.add('arrowleft'));
    wl?.addEventListener('pointerup', () => this.keys.delete('arrowleft'));
    wl?.addEventListener('pointerleave', () => this.keys.delete('arrowleft'));
    const wr = this.root.querySelector('#as-walk-right');
    wr?.addEventListener('pointerdown', () => this.keys.add('arrowright'));
    wr?.addEventListener('pointerup', () => this.keys.delete('arrowright'));
    wr?.addEventListener('pointerleave', () => this.keys.delete('arrowright'));

    const pLeft = this.root.querySelector('#as-pan-left');
    pLeft?.addEventListener('pointerdown', () => { this.panDir = -1; });
    pLeft?.addEventListener('pointerup', () => { this.panDir = 0; });
    pLeft?.addEventListener('pointerleave', () => { this.panDir = 0; });
    const pRight = this.root.querySelector('#as-pan-right');
    pRight?.addEventListener('pointerdown', () => { this.panDir = 1; });
    pRight?.addEventListener('pointerup', () => { this.panDir = 0; });
    pRight?.addEventListener('pointerleave', () => { this.panDir = 0; });
    this.root.querySelector('#as-focus-btn')?.addEventListener('click', () => { this.camManual = false; });
    this.root.querySelector('#as-mission-close')?.addEventListener('click', () => {
      this.missionTimer = 0;
      this.root.querySelector('#as-mission-card')?.remove();
    });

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
      this.pushChatLog(me.name, clean, me.team === 0 ? '#fca5a5' : '#7dd3fc');
      arenaSfx.powerup();
      if (this.isOnline) {
        this.mp.send({ type: 'CHAT', playerId: this.myPlayerId, text: clean, bubble: this.profile.bubble });
      }
    }
  }
}
