import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import Peer, { type DataConnection } from 'peerjs';
import type { GameAction, GameState, LobbyPlayer, NetMessage } from '../game/types';

const ROOM_PREFIX = 'cgfe-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getTransportLabel(): string {
  return isSupabaseConfigured() ? 'Supabase Realtime' : 'PeerJS P2P';
}

export function generateRoomCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

interface Envelope {
  msg: NetMessage;
  fromPlayerId?: string;
  toPlayerId?: string;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface MultiplayerCallbacks {
  onStatus: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onLobbySync: (roomCode: string, players: LobbyPlayer[], hostId: string, started: boolean) => void;
  onGameStart: (state: GameState) => void;
  onStateSync: (state: GameState) => void;
  onActionRequest: (action: GameAction, fromPlayerId: string) => void;
  onActionRejected: (reason: string) => void;
  onEmote: (playerId: string, name: string, emoji: string) => void;
  onGuestConnected: (playerId: string, name: string, avatarColor: string) => void;
  onGuestDisconnected: (playerId: string) => void;
  onKicked: (reason: string) => void;
}

export class MultiplayerClient {
  // Supabase Realtime state
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private helloRetryTimer: number | null = null;
  private knownGuests = new Set<string>();
  private myName = '';
  private myColor = '';

  // PeerJS fallback state
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private connToPlayer = new Map<string, string>();
  private pingTimer: number | null = null;
  private visibilityHandler: (() => void) | null = null;

  public role: 'none' | 'host' | 'guest' = 'none';
  public mode: 'supabase' | 'peerjs' = isSupabaseConfigured() ? 'supabase' : 'peerjs';
  public roomCode = '';
  public myPlayerId = '';
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    if (this.role === 'none') return false;
    if (this.mode === 'supabase') return this.channel !== null;
    return this.peer !== null && !this.peer.destroyed;
  }

  private getSupabase(): SupabaseClient {
    if (!this.supabase) {
      this.supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        realtime: {
          params: {
            eventsPerSecond: 15,
          },
        },
      });
    }
    return this.supabase;
  }

  public hostRoom(playerId: string, customCode?: string, name = 'Host', avatarColor = '#fde047'): Promise<string> {
    this.destroy();
    this.role = 'host';
    this.myPlayerId = playerId;
    this.myName = name;
    this.myColor = avatarColor;
    const code = normalizeRoomCode(customCode ?? generateRoomCode());
    this.roomCode = code;
    this.mode = isSupabaseConfigured() ? 'supabase' : 'peerjs';

    if (this.mode === 'supabase') {
      return this.hostWithSupabase(code, playerId);
    }
    return this.hostWithPeerJS(code);
  }

  public joinRoom(
    rawCode: string,
    playerId: string,
    name: string,
    avatarColor: string,
  ): Promise<void> {
    this.destroy();
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      return Promise.reject(new Error('Kode room tidak valid.'));
    }
    this.role = 'guest';
    this.roomCode = code;
    this.myPlayerId = playerId;
    this.myName = name;
    this.myColor = avatarColor;
    this.mode = isSupabaseConfigured() ? 'supabase' : 'peerjs';

    if (this.mode === 'supabase') {
      return this.joinWithSupabase(code, playerId, name, avatarColor);
    }
    return this.joinWithPeerJS(code, playerId, name, avatarColor);
  }

  // ==================== SUPABASE REALTIME ====================
  private hostWithSupabase(code: string, playerId: string): Promise<string> {
    this.callbacks.onStatus('connecting', 'Membuat room di Supabase Realtime...');
    const client = this.getSupabase();

    return new Promise((resolve, reject) => {
      let settled = false;
      const channel = client.channel(`${ROOM_PREFIX}${code}`, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: playerId },
        },
      });
      this.channel = channel;

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          const msg = 'Gagal terhubung ke Supabase Realtime. Periksa URL & Anon Key Vercel.';
          this.callbacks.onStatus('error', msg);
          this.destroy();
          reject(new Error(msg));
        }
      }, 14000);

      channel.on('broadcast', { event: 'msg' }, ({ payload }) => {
        this.handleSupabaseEnvelope(payload as Envelope);
      });

      channel.on('presence', { event: 'leave' }, ({ key }) => {
        if (key && key !== this.myPlayerId && this.knownGuests.has(key)) {
          this.knownGuests.delete(key);
          this.callbacks.onGuestDisconnected(key);
        }
      });

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          window.clearTimeout(timeout);
          try {
            await channel.track({
              playerId,
              name: this.myName,
              avatarColor: this.myColor,
              role: 'host',
              onlineAt: Date.now(),
            });
          } catch {
            // ignore track failure
          }
          if (!settled) {
            settled = true;
            this.callbacks.onStatus('connected', `Room ${code} siap (Supabase Realtime)!`);
            this.attachVisibilityReconnect();
            resolve(code);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          window.clearTimeout(timeout);
          if (!settled) {
            settled = true;
            const msg = 'Koneksi Supabase Realtime gagal. Pastikan Realtime aktif & env vars benar.';
            this.callbacks.onStatus('error', msg);
            this.destroy();
            reject(new Error(msg));
          } else {
            this.callbacks.onStatus('error', 'Koneksi realtime terputus sementara...');
          }
        }
      });
    });
  }

  private joinWithSupabase(
    code: string,
    playerId: string,
    name: string,
    avatarColor: string,
  ): Promise<void> {
    this.callbacks.onStatus('connecting', `Menghubungkan ke room ${code}...`);
    const client = this.getSupabase();

    return new Promise((resolve, reject) => {
      let settled = false;
      let attempts = 0;

      const channel = client.channel(`${ROOM_PREFIX}${code}`, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: playerId },
        },
      });
      this.channel = channel;

      const stopHelloRetry = () => {
        if (this.helloRetryTimer !== null) {
          window.clearInterval(this.helloRetryTimer);
          this.helloRetryTimer = null;
        }
      };

      const fail = (message: string) => {
        stopHelloRetry();
        if (!settled) {
          settled = true;
          this.callbacks.onStatus('error', message);
          this.destroy();
          reject(new Error(message));
        }
      };

      const markJoined = () => {
        stopHelloRetry();
        if (!settled) {
          settled = true;
          this.callbacks.onStatus('connected', `Terhubung ke room ${code} (Supabase)!`);
          this.attachVisibilityReconnect();
          resolve();
        }
      };

      channel.on('broadcast', { event: 'msg' }, ({ payload }) => {
        const env = payload as Envelope;
        if (!env || !env.msg) return;
        if (env.toPlayerId && env.toPlayerId !== this.myPlayerId) return;

        if (env.msg.type === 'LOBBY_SYNC' || env.msg.type === 'START_GAME' || env.msg.type === 'STATE_SYNC') {
          markJoined();
        }
        this.handleSupabaseEnvelope(env);
      });

      channel.on('presence', { event: 'leave' }, ({ key }) => {
        if (key && key !== this.myPlayerId) {
          // If host leaves briefly, inform user gently without kicking them out
          const state = channel.presenceState();
          const hasHost = Object.values(state)
            .flat()
            .some((entry) => (entry as { role?: string }).role === 'host');
          if (!hasHost && settled) {
            this.callbacks.onStatus('error', 'Host sedang reconnect atau keluar dari room.');
          }
        }
      });

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await channel.track({
              playerId,
              name,
              avatarColor,
              role: 'guest',
              onlineAt: Date.now(),
            });
          } catch {
            // ignore
          }

          const sendHello = () => {
            attempts += 1;
            this.sendSupabaseEnvelope({
              msg: { type: 'HELLO', playerId, name, avatarColor },
              fromPlayerId: playerId,
            });
            if (attempts >= 7 && !settled) {
              fail(`Room "${code}" tidak merespons. Pastikan host sudah membuka room.`);
            }
          };

          sendHello();
          stopHelloRetry();
          this.helloRetryTimer = window.setInterval(() => {
            if (settled) {
              stopHelloRetry();
              return;
            }
            sendHello();
          }, 1800);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          fail('Gagal terhubung ke Supabase Realtime.');
        }
      });
    });
  }

  private handleSupabaseEnvelope(env: Envelope) {
    if (!env || !env.msg) return;
    const msg = env.msg;

    if (this.role === 'host') {
      if (msg.type === 'HELLO') {
        this.knownGuests.add(msg.playerId);
        this.callbacks.onGuestConnected(msg.playerId, msg.name, msg.avatarColor);
        return;
      }
      if (msg.type === 'ACTION_REQUEST') {
        if (env.fromPlayerId && env.fromPlayerId === msg.action.playerId) {
          this.callbacks.onActionRequest(msg.action, env.fromPlayerId);
        }
        return;
      }
      if (msg.type === 'EMOTE') {
        this.broadcast(msg);
        this.callbacks.onEmote(msg.playerId, msg.name, msg.emoji);
      }
      return;
    }

    // Guest handling
    if (env.toPlayerId && env.toPlayerId !== this.myPlayerId) return;
    switch (msg.type) {
      case 'LOBBY_SYNC':
        this.callbacks.onLobbySync(msg.roomCode, msg.players, msg.hostId, msg.started);
        break;
      case 'START_GAME':
        this.callbacks.onGameStart(msg.state);
        break;
      case 'STATE_SYNC':
        this.callbacks.onStateSync(msg.state);
        break;
      case 'ACTION_REJECTED':
        this.callbacks.onActionRejected(msg.reason);
        break;
      case 'EMOTE':
        this.callbacks.onEmote(msg.playerId, msg.name, msg.emoji);
        break;
      case 'KICKED':
        this.callbacks.onKicked(msg.reason);
        this.destroy();
        break;
    }
  }

  private sendSupabaseEnvelope(env: Envelope) {
    if (!this.channel) return;
    this.channel.send({
      type: 'broadcast',
      event: 'msg',
      payload: env,
    }).catch(() => {
      // ignore transient send errors
    });
  }

  // ==================== PEERJS FALLBACK ====================
  private hostWithPeerJS(code: string): Promise<string> {
    this.callbacks.onStatus('connecting', 'Membuat room (PeerJS P2P)...');
    return new Promise((resolve, reject) => {
      const peer = new Peer(`${ROOM_PREFIX}${code}`, {
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;
      let settled = false;

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        this.callbacks.onStatus('connected', `Room ${code} siap! (Biarkan tab Host tetap terbuka)`);
        this.startKeepAlive();
        this.attachVisibilityReconnect();
        resolve(code);
      });

      peer.on('connection', (conn) => {
        this.setupHostGuestConnection(conn);
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          const msg =
            err.type === 'unavailable-id'
              ? 'Kode room sedang dipakai, coba lagi.'
              : `Gagal membuat room: ${err.message || err.type}`;
          this.callbacks.onStatus('error', msg);
          this.destroy();
          reject(new Error(msg));
        } else {
          this.callbacks.onStatus('error', `Koneksi bermasalah: ${err.message || err.type}`);
        }
      });

      peer.on('disconnected', () => {
        if (!peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // ignore
          }
        }
      });
    });
  }

  private setupHostGuestConnection(conn: DataConnection) {
    conn.on('data', (raw) => {
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'HELLO') {
        this.guestConns.set(msg.playerId, conn);
        this.connToPlayer.set(conn.peer, msg.playerId);
        this.callbacks.onGuestConnected(msg.playerId, msg.name, msg.avatarColor);
        return;
      }
      if (msg.type === 'PING') {
        this.safeSendPeer(conn, { type: 'PONG' });
        return;
      }
      if (msg.type === 'ACTION_REQUEST') {
        const senderId = this.connToPlayer.get(conn.peer);
        if (senderId && senderId === msg.action.playerId) {
          this.callbacks.onActionRequest(msg.action, senderId);
        }
        return;
      }
      if (msg.type === 'EMOTE') {
        this.broadcast(msg);
        this.callbacks.onEmote(msg.playerId, msg.name, msg.emoji);
      }
    });

    const handleClose = () => {
      const playerId = this.connToPlayer.get(conn.peer);
      if (playerId) {
        this.connToPlayer.delete(conn.peer);
        if (this.guestConns.get(playerId) === conn) {
          this.guestConns.delete(playerId);
          this.callbacks.onGuestDisconnected(playerId);
        }
      }
    };
    conn.on('close', handleClose);
    conn.on('error', handleClose);
  }

  private joinWithPeerJS(
    code: string,
    playerId: string,
    name: string,
    avatarColor: string,
    attempt = 1,
  ): Promise<void> {
    this.callbacks.onStatus(
      'connecting',
      attempt > 1
        ? `Mencoba ulang menghubungkan ke room ${code} (${attempt}/3)...`
        : `Menghubungkan ke room ${code}...`,
    );

    return new Promise((resolve, reject) => {
      const peer = new Peer({
        debug: 0,
        config: { iceServers: ICE_SERVERS },
      });
      this.peer = peer;
      let settled = false;

      const retryOrFail = (message: string, canRetry: boolean) => {
        if (settled) return;
        settled = true;
        if (this.peer) {
          try {
            this.peer.destroy();
          } catch {
            // ignore
          }
          this.peer = null;
        }
        if (canRetry && attempt < 3) {
          window.setTimeout(() => {
            this.joinWithPeerJS(code, playerId, name, avatarColor, attempt + 1)
              .then(resolve)
              .catch(reject);
          }, 1500);
          return;
        }
        this.callbacks.onStatus('error', message);
        this.destroy();
        reject(new Error(message));
      };

      const timeout = window.setTimeout(() => {
        retryOrFail(
          'Waktu habis mencari host. Pastikan tab Host tetap aktif (atau aktifkan Supabase Realtime).',
          true,
        );
      }, 10000);

      peer.on('open', () => {
        const conn = peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          window.clearTimeout(timeout);
          settled = true;
          this.safeSendPeer(conn, { type: 'HELLO', playerId, name, avatarColor });
          this.callbacks.onStatus('connected', `Terhubung ke room ${code}`);
          this.startKeepAlive();
          this.attachVisibilityReconnect();
          resolve();
        });

        conn.on('data', (raw) => {
          const msg = raw as NetMessage;
          if (!msg || typeof msg !== 'object') return;
          switch (msg.type) {
            case 'LOBBY_SYNC':
              this.callbacks.onLobbySync(msg.roomCode, msg.players, msg.hostId, msg.started);
              break;
            case 'START_GAME':
              this.callbacks.onGameStart(msg.state);
              break;
            case 'STATE_SYNC':
              this.callbacks.onStateSync(msg.state);
              break;
            case 'ACTION_REJECTED':
              this.callbacks.onActionRejected(msg.reason);
              break;
            case 'EMOTE':
              this.callbacks.onEmote(msg.playerId, msg.name, msg.emoji);
              break;
            case 'KICKED':
              this.callbacks.onKicked(msg.reason);
              this.destroy();
              break;
            case 'PING':
              this.safeSendPeer(conn, { type: 'PONG' });
              break;
          }
        });

        conn.on('close', () => {
          window.clearTimeout(timeout);
          if (this.role === 'guest') {
            this.callbacks.onStatus('error', 'Terputus dari host room.');
          }
        });

        conn.on('error', () => {
          window.clearTimeout(timeout);
          retryOrFail('Tidak dapat terhubung ke room. Periksa kode room.', true);
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        if (err.type === 'peer-unavailable') {
          retryOrFail(
            `Room "${code}" tidak ditemukan. Pastikan tab Host masih terbuka & tidak tidur.`,
            true,
          );
        } else {
          retryOrFail(`Gagal terhubung: ${err.message || err.type}`, false);
        }
      });
    });
  }

  // ==================== SHARED SEND API ====================
  public broadcast(msg: NetMessage) {
    if (this.role !== 'host') return;
    if (this.mode === 'supabase') {
      this.sendSupabaseEnvelope({ msg, fromPlayerId: this.myPlayerId });
      return;
    }
    for (const conn of this.guestConns.values()) {
      this.safeSendPeer(conn, msg);
    }
  }

  public sendToPlayer(playerId: string, msg: NetMessage) {
    if (this.mode === 'supabase') {
      this.sendSupabaseEnvelope({ msg, fromPlayerId: this.myPlayerId, toPlayerId: playerId });
      return;
    }
    const conn = this.guestConns.get(playerId);
    if (conn) this.safeSendPeer(conn, msg);
  }

  public sendToHost(msg: NetMessage) {
    if (this.role !== 'guest') return;
    if (this.mode === 'supabase') {
      this.sendSupabaseEnvelope({ msg, fromPlayerId: this.myPlayerId });
      return;
    }
    if (this.hostConn) this.safeSendPeer(this.hostConn, msg);
  }

  public sendEmote(playerId: string, name: string, emoji: string) {
    const msg: NetMessage = { type: 'EMOTE', playerId, name, emoji };
    if (this.role === 'host') {
      this.broadcast(msg);
      this.callbacks.onEmote(playerId, name, emoji);
    } else if (this.role === 'guest') {
      this.sendToHost(msg);
    } else {
      this.callbacks.onEmote(playerId, name, emoji);
    }
  }

  public kickGuest(playerId: string, reason = 'Dikeluarkan oleh host.') {
    if (this.role !== 'host') return;
    if (this.mode === 'supabase') {
      this.sendToPlayer(playerId, { type: 'KICKED', reason });
      this.knownGuests.delete(playerId);
      return;
    }
    const conn = this.guestConns.get(playerId);
    if (conn) {
      this.safeSendPeer(conn, { type: 'KICKED', reason });
      setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 80);
      this.guestConns.delete(playerId);
    }
  }

  private safeSendPeer(conn: DataConnection, msg: NetMessage) {
    try {
      if (conn.open) conn.send(msg);
    } catch {
      // ignore
    }
  }

  private attachVisibilityReconnect() {
    this.detachVisibilityReconnect();
    this.visibilityHandler = () => {
      if (document.visibilityState !== 'visible') return;
      if (this.mode === 'supabase' && this.channel) {
        this.channel.track({
          playerId: this.myPlayerId,
          name: this.myName,
          avatarColor: this.myColor,
          role: this.role,
          onlineAt: Date.now(),
        }).catch(() => {});
        if (this.role === 'guest') {
          this.sendSupabaseEnvelope({
            msg: { type: 'HELLO', playerId: this.myPlayerId, name: this.myName, avatarColor: this.myColor },
            fromPlayerId: this.myPlayerId,
          });
        }
      } else if (this.mode === 'peerjs' && this.peer && !this.peer.destroyed && this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private detachVisibilityReconnect() {
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private startKeepAlive() {
    this.stopKeepAlive();
    this.pingTimer = window.setInterval(() => {
      if (this.mode !== 'peerjs') return;
      if (this.role === 'guest' && this.hostConn?.open) {
        this.safeSendPeer(this.hostConn, { type: 'PING' });
      } else if (this.role === 'host') {
        this.broadcast({ type: 'PING' });
      }
    }, 12000);
  }

  private stopKeepAlive() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public destroy() {
    this.stopKeepAlive();
    this.detachVisibilityReconnect();
    if (this.helloRetryTimer !== null) {
      window.clearInterval(this.helloRetryTimer);
      this.helloRetryTimer = null;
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
    for (const conn of this.guestConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    this.connToPlayer.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'none';
    this.roomCode = '';
    this.callbacks.onStatus('idle');
  }
}
