import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { PatchworkAction, PatchworkLobbyPlayer, PatchworkNetMessage, PatchworkState } from '../game/types';
import { getSupabaseClient, isSupabaseConfigured } from '../../../lib/supabase';

export { isSupabaseConfigured };

const ROOM_PREFIX = 'pw-v1-';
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
  msg: PatchworkNetMessage;
  fromPlayerId?: string;
  toPlayerId?: string;
}

export interface PatchworkNetCallbacks {
  onStatus: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onLobbySync: (roomCode: string, players: PatchworkLobbyPlayer[], hostId: string, started: boolean) => void;
  onGameStart: (state: PatchworkState) => void;
  onStateSync: (state: PatchworkState) => void;
  onActionRequest: (action: PatchworkAction, fromPlayerId: string) => void;
  onActionRejected: (reason: string) => void;
  onGuestConnected: (playerId: string, name: string, avatarColor: string) => void;
  onGuestDisconnected: (playerId: string) => void;
  onKicked: (reason: string) => void;
}

export class PatchworkMultiplayer {
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private helloTimer: number | null = null;
  private knownGuests = new Set<string>();
  public role: 'none' | 'host' | 'guest' = 'none';
  public roomCode = '';
  public myPlayerId = '';
  private cb: PatchworkNetCallbacks;

  constructor(cb: PatchworkNetCallbacks) {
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

  public hostRoom(playerId: string, name: string, avatarColor: string): Promise<string> {
    this.destroy();
    if (!isSupabaseConfigured()) {
      return Promise.reject(new Error('Supabase belum dikonfigurasi untuk room online Patchwork.'));
    }
    this.role = 'host';
    this.myPlayerId = playerId;
    const code = generateRoomCode();
    this.roomCode = code;
    this.cb.onStatus('connecting', 'Membuat room Patchwork di Supabase...');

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
          this.cb.onGuestConnected(env.msg.playerId, env.msg.name, env.msg.avatarColor);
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
          await ch.track({ playerId, name, avatarColor, role: 'host' }).catch(() => {});
          if (!settled) {
            settled = true;
            this.cb.onStatus('connected', `Room ${code} siap!`);
            resolve(code);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!settled) {
            settled = true;
            this.destroy();
            reject(new Error('Gagal membuat room Supabase Realtime.'));
          }
        }
      });
    });
  }

  public joinRoom(rawCode: string, playerId: string, name: string, avatarColor: string): Promise<void> {
    this.destroy();
    if (!isSupabaseConfigured()) {
      return Promise.reject(new Error('Supabase belum dikonfigurasi untuk room online Patchwork.'));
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
        const m = env.msg;
        if (m.type === 'LOBBY_SYNC' || m.type === 'START_GAME' || m.type === 'STATE_SYNC') {
          stop();
          if (!settled) {
            settled = true;
            this.cb.onStatus('connected', `Terhubung ke room ${code}!`);
            resolve();
          }
        }
        if (m.type === 'LOBBY_SYNC') this.cb.onLobbySync(m.roomCode, m.players, m.hostId, m.started);
        else if (m.type === 'START_GAME') this.cb.onGameStart(m.state);
        else if (m.type === 'STATE_SYNC') this.cb.onStateSync(m.state);
        else if (m.type === 'ACTION_REJECTED') this.cb.onActionRejected(m.reason);
        else if (m.type === 'KICKED') {
          this.cb.onKicked(m.reason);
          this.destroy();
        }
      });

      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await ch.track({ playerId, name, avatarColor, role: 'guest' }).catch(() => {});
          const sendHello = () => {
            attempts++;
            this.sendEnv({ msg: { type: 'HELLO', playerId, name, avatarColor }, fromPlayerId: playerId });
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

  public broadcast(msg: PatchworkNetMessage) {
    if (this.role === 'host') this.sendEnv({ msg, fromPlayerId: this.myPlayerId });
  }

  public sendToPlayer(playerId: string, msg: PatchworkNetMessage) {
    this.sendEnv({ msg, fromPlayerId: this.myPlayerId, toPlayerId: playerId });
  }

  public sendToHost(msg: PatchworkNetMessage) {
    if (this.role === 'guest') this.sendEnv({ msg, fromPlayerId: this.myPlayerId });
  }

  public kickGuest(playerId: string, reason = 'Dikeluarkan oleh host.') {
    this.sendToPlayer(playerId, { type: 'KICKED', reason });
    this.knownGuests.delete(playerId);
  }

  private sendEnv(payload: Envelope) {
    this.channel?.send({ type: 'broadcast', event: 'msg', payload }).catch(() => {});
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
