import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { AntConfig, ArenaNetMessage, AttackModeId, BubbleId, ItemId, LobbyPlayer, MapId, OnlineMode, ShotCommand, WeaponId } from '../game/types';
import { getSupabaseClient, isSupabaseConfigured } from '../../../lib/supabase';

export { isSupabaseConfigured };

const ROOM_PREFIX = 'as-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

interface Envelope {
  msg: ArenaNetMessage;
  fromPlayerId?: string;
  toPlayerId?: string;
}

export interface ArenaNetCallbacks {
  onStatus: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onLobbySync: (roomCode: string, mapId: MapId, mode: OnlineMode, stageNum: number, players: LobbyPlayer[], hostId: string, started: boolean) => void;
  onStartMatch: (msg: Extract<ArenaNetMessage, { type: 'START_MATCH' }>) => void;
  onMoveUpdate: (msg: Extract<ArenaNetMessage, { type: 'MOVE_UPDATE' }>) => void;
  onUseItem: (playerId: string, itemId: ItemId) => void;
  onSetWeapon: (playerId: string, weapon: WeaponId) => void;
  onSetMode: (playerId: string, mode: AttackModeId) => void;
  onFire: (shot: ShotCommand) => void;
  onTurnSync: (msg: Extract<ArenaNetMessage, { type: 'TURN_SYNC' }>) => void;
  onChat?: (playerId: string, text: string, bubble: BubbleId) => void;
  onGuestConnected: (playerId: string, name: string, color: string, config?: AntConfig) => void;
  onGuestDisconnected: (playerId: string) => void;
  onKicked: (reason: string) => void;
}

export class ArenaMultiplayer {
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private helloTimer: number | null = null;
  private knownGuests = new Set<string>();
  public role: 'none' | 'host' | 'guest' = 'none';
  public roomCode = '';
  public myPlayerId = '';
  private cb: ArenaNetCallbacks;

  constructor(cb: ArenaNetCallbacks) {
    this.cb = cb;
  }

  private getClient(): SupabaseClient {
    if (!this.supabase) {
      const c = getSupabaseClient();
      if (!c) throw new Error('Supabase belum dikonfigurasi.');
      this.supabase = c;
    }
    return this.supabase;
  }

  public hostRoom(playerId: string, name: string, color: string): Promise<string> {
    this.destroy();
    if (!isSupabaseConfigured()) {
      return Promise.reject(new Error('Supabase belum dikonfigurasi.'));
    }
    this.role = 'host';
    this.myPlayerId = playerId;
    const code = generateRoomCode();
    this.roomCode = code;
    this.cb.onStatus('connecting', 'Membuat room Arena Semut...');

    const client = this.getClient();
    return new Promise((resolve, reject) => {
      let settled = false;
      const ch = client.channel(`${ROOM_PREFIX}${code}`, {
        config: { broadcast: { self: false }, presence: { key: playerId } },
      });
      this.channel = ch;

      ch.on('broadcast', { event: 'msg' }, ({ payload }) => {
        const env = payload as Envelope;
        if (!env?.msg) return;
        this.handleMsg(env.msg);
      });

      ch.on('presence', { event: 'leave' }, ({ key }) => {
        if (key && key !== playerId && this.knownGuests.has(key)) {
          this.knownGuests.delete(key);
          this.cb.onGuestDisconnected(key);
        }
      });

      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ playerId, name, color, role: 'host' }).catch(() => {});
          if (!settled) {
            settled = true;
            this.cb.onStatus('connected', `Room ${code} siap!`);
            resolve(code);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!settled) {
            settled = true;
            this.destroy();
            reject(new Error('Gagal membuat room.'));
          }
        }
      });
    });
  }

  public joinRoom(rawCode: string, playerId: string, name: string, color: string, config?: AntConfig): Promise<void> {
    this.destroy();
    if (!isSupabaseConfigured()) {
      return Promise.reject(new Error('Supabase belum dikonfigurasi.'));
    }
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) return Promise.reject(new Error('Kode room tidak valid.'));
    this.role = 'guest';
    this.roomCode = code;
    this.myPlayerId = playerId;
    this.cb.onStatus('connecting', `Menghubungkan ke room ${code}...`);

    const client = this.getClient();
    return new Promise((resolve, reject) => {
      let settled = false;
      let attempts = 0;
      const ch = client.channel(`${ROOM_PREFIX}${code}`, {
        config: { broadcast: { self: false }, presence: { key: playerId } },
      });
      this.channel = ch;

      const stop = () => {
        if (this.helloTimer !== null) {
          window.clearInterval(this.helloTimer);
          this.helloTimer = null;
        }
      };

      ch.on('broadcast', { event: 'msg' }, ({ payload }) => {
        const env = payload as Envelope;
        if (!env?.msg) return;
        if (env.toPlayerId && env.toPlayerId !== playerId) return;
        if (env.msg.type === 'LOBBY_SYNC' || env.msg.type === 'START_MATCH') {
          stop();
          if (!settled) {
            settled = true;
            this.cb.onStatus('connected', `Terhubung ke room ${code}!`);
            resolve();
          }
        }
        this.handleMsg(env.msg);
      });

      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ playerId, name, color, role: 'guest' }).catch(() => {});
          const sendHello = () => {
            attempts++;
            this.send({ type: 'HELLO', playerId, name, color, config });
            if (attempts >= 7 && !settled) {
              stop();
              settled = true;
              this.destroy();
              reject(new Error(`Room "${code}" tidak merespons.`));
            }
          };
          sendHello();
          this.helloTimer = window.setInterval(() => {
            if (settled) stop();
            else sendHello();
          }, 1800);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          stop();
          if (!settled) {
            settled = true;
            this.destroy();
            reject(new Error('Gagal terhubung ke room.'));
          }
        }
      });
    });
  }

  private handleMsg(msg: ArenaNetMessage) {
    switch (msg.type) {
      case 'HELLO':
        if (this.role === 'host') {
          this.knownGuests.add(msg.playerId);
          this.cb.onGuestConnected(msg.playerId, msg.name, msg.color, msg.config);
        }
        break;
      case 'LOBBY_SYNC':
        this.cb.onLobbySync(msg.roomCode, msg.mapId, msg.mode ?? '1v1', msg.stageNum ?? 1, msg.players, msg.hostId, msg.started);
        break;
      case 'START_MATCH':
        this.cb.onStartMatch(msg);
        break;
      case 'MOVE_UPDATE':
        this.cb.onMoveUpdate(msg);
        break;
      case 'USE_ITEM':
        this.cb.onUseItem(msg.playerId, msg.itemId);
        break;
      case 'SET_WEAPON':
        this.cb.onSetWeapon(msg.playerId, msg.weapon);
        break;
      case 'SET_MODE':
        this.cb.onSetMode(msg.playerId, msg.mode);
        break;
      case 'FIRE':
        this.cb.onFire(msg.shot);
        break;
      case 'TURN_SYNC':
        this.cb.onTurnSync(msg);
        break;
      case 'CHAT':
        this.cb.onChat?.(msg.playerId, msg.text, msg.bubble);
        break;
      case 'KICKED':
        this.cb.onKicked(msg.reason);
        this.destroy();
        break;
    }
  }

  public send(msg: ArenaNetMessage, toPlayerId?: string) {
    this.channel
      ?.send({
        type: 'broadcast',
        event: 'msg',
        payload: { msg, fromPlayerId: this.myPlayerId, toPlayerId } as Envelope,
      })
      .catch(() => {});
  }

  public kickGuest(playerId: string, reason = 'Dikeluarkan oleh host.') {
    this.send({ type: 'KICKED', reason }, playerId);
    this.knownGuests.delete(playerId);
  }

  public destroy() {
    if (this.helloTimer !== null) {
      window.clearInterval(this.helloTimer);
      this.helloTimer = null;
    }
    if (this.channel) {
      try {
        this.supabase?.removeChannel(this.channel);
      } catch {
        // ignore
      }
      this.channel = null;
    }
    this.knownGuests.clear();
    this.role = 'none';
    this.roomCode = '';
    this.cb.onStatus('idle');
  }
}
