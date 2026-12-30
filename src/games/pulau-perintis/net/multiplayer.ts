import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { CatanAction, CatanLobbyPlayer, CatanNetMessage, CatanState } from '../game/types';
import { getSupabaseClient, isSupabaseConfigured } from '../../../lib/supabase';

export { isSupabaseConfigured };

const ROOM_PREFIX = 'pp-v1-';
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
  msg: CatanNetMessage;
  fromPlayerId?: string;
  toPlayerId?: string;
}

export interface CatanNetCallbacks {
  onStatus: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onLobbySync: (roomCode: string, players: CatanLobbyPlayer[], hostId: string, started: boolean) => void;
  onGameStart: (state: CatanState) => void;
  onStateSync: (state: CatanState) => void;
  onActionRequest: (action: CatanAction, fromPlayerId: string) => void;
  onActionRejected: (reason: string) => void;
  onGuestConnected: (playerId: string, name: string, color: string) => void;
  onGuestDisconnected: (playerId: string) => void;
  onKicked: (reason: string) => void;
}

export class CatanMultiplayer {
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private helloTimer: number | null = null;
  private knownGuests = new Set<string>();
  public role: 'none' | 'host' | 'guest' = 'none';
  public roomCode = '';
  public myPlayerId = '';
  private cb: CatanNetCallbacks;

  constructor(cb: CatanNetCallbacks) {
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
    if (!isSupabaseConfigured()) return Promise.reject(new Error('Supabase belum dikonfigurasi.'));
    this.role = 'host';
    this.myPlayerId = playerId;
    const code = generateRoomCode();
    this.roomCode = code;
    this.cb.onStatus('connecting', 'Membuat room Pulau Perintis...');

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
        if (env.msg.type === 'HELLO') {
          this.knownGuests.add(env.msg.playerId);
          this.cb.onGuestConnected(env.msg.playerId, env.msg.name, env.msg.color);
        } else if (env.msg.type === 'ACTION_REQUEST' && env.fromPlayerId === env.msg.action.playerId) {
          this.cb.onActionRequest(env.msg.action, env.fromPlayerId);
        }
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

  public joinRoom(rawCode: string, playerId: string, name: string, color: string): Promise<void> {
    this.destroy();
    if (!isSupabaseConfigured()) return Promise.reject(new Error('Supabase belum dikonfigurasi.'));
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
        if (env.msg.type === 'LOBBY_SYNC' || env.msg.type === 'GAME_START') {
          stop();
          if (!settled) {
            settled = true;
            this.cb.onStatus('connected', `Terhubung ke room ${code}!`);
            resolve();
          }
        }
        switch (env.msg.type) {
          case 'LOBBY_SYNC': this.cb.onLobbySync(env.msg.roomCode, env.msg.players, env.msg.hostId, env.msg.started); break;
          case 'GAME_START': this.cb.onGameStart(env.msg.state); break;
          case 'STATE_SYNC': this.cb.onStateSync(env.msg.state); break;
          case 'ACTION_REJECTED': this.cb.onActionRejected(env.msg.reason); break;
          case 'KICKED': this.cb.onKicked(env.msg.reason); this.destroy(); break;
        }
      });

      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ playerId, name, color, role: 'guest' }).catch(() => {});
          const sendHello = () => {
            attempts++;
            this.send({ type: 'HELLO', playerId, name, color });
            if (attempts >= 7 && !settled) {
              stop(); settled = true; this.destroy();
              reject(new Error(`Room "${code}" tidak merespons.`));
            }
          };
          sendHello();
          this.helloTimer = window.setInterval(() => { if (settled) stop(); else sendHello(); }, 1800);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          stop();
          if (!settled) { settled = true; this.destroy(); reject(new Error('Gagal terhubung ke room.')); }
        }
      });
    });
  }

  public send(msg: CatanNetMessage, toPlayerId?: string) {
    this.channel
      ?.send({ type: 'broadcast', event: 'msg', payload: { msg, fromPlayerId: this.myPlayerId, toPlayerId } as Envelope })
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
      this.supabase?.removeChannel(this.channel).catch(() => {});
      this.channel = null;
    }
    this.knownGuests.clear();
    this.role = 'none';
    this.roomCode = '';
  }
}
