import Peer, { type DataConnection } from 'peerjs';
import type { GameAction, GameState, LobbyPlayer, NetMessage } from '../game/types';

const ROOM_PREFIX = 'cgfe-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>(); // playerId -> conn
  private connToPlayer = new Map<string, string>(); // peerId -> playerId
  private pingTimer: number | null = null;

  public role: 'none' | 'host' | 'guest' = 'none';
  public roomCode = '';
  public myPlayerId = '';
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return this.role !== 'none' && this.peer !== null && !this.peer.destroyed;
  }

  public hostRoom(playerId: string, customCode?: string): Promise<string> {
    this.destroy();
    this.role = 'host';
    this.myPlayerId = playerId;
    const code = normalizeRoomCode(customCode ?? generateRoomCode());
    this.roomCode = code;
    this.callbacks.onStatus('connecting', 'Membuat ruang multiplayer...');

    return new Promise((resolve, reject) => {
      const peer = new Peer(`${ROOM_PREFIX}${code}`, {
        debug: 0,
      });
      this.peer = peer;

      let settled = false;

      peer.on('open', () => {
        if (settled) return;
        settled = true;
        this.callbacks.onStatus('connected', `Room ${code} siap!`);
        this.startKeepAlive();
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
        this.safeSend(conn, { type: 'PONG' });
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
    this.callbacks.onStatus('connecting', `Menghubungkan ke room ${code}...`);

    return new Promise((resolve, reject) => {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;
      let settled = false;

      const fail = (message: string) => {
        if (!settled) {
          settled = true;
          this.callbacks.onStatus('error', message);
          this.destroy();
          reject(new Error(message));
        }
      };

      const timeout = window.setTimeout(() => {
        fail('Waktu habis saat mencari host room. Pastikan kode benar & host aktif.');
      }, 15000);

      peer.on('open', () => {
        const conn = peer.connect(`${ROOM_PREFIX}${code}`, { reliable: true });
        this.hostConn = conn;

        conn.on('open', () => {
          window.clearTimeout(timeout);
          settled = true;
          this.safeSend(conn, { type: 'HELLO', playerId, name, avatarColor });
          this.callbacks.onStatus('connected', `Terhubung ke room ${code}`);
          this.startKeepAlive();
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
              this.safeSend(conn, { type: 'PONG' });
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
          fail('Tidak dapat terhubung ke room. Periksa kode room.');
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        if (err.type === 'peer-unavailable') {
          fail(`Room "${code}" tidak ditemukan.`);
        } else {
          fail(`Gagal terhubung: ${err.message || err.type}`);
        }
      });
    });
  }

  public broadcast(msg: NetMessage) {
    if (this.role !== 'host') return;
    for (const conn of this.guestConns.values()) {
      this.safeSend(conn, msg);
    }
  }

  public sendToPlayer(playerId: string, msg: NetMessage) {
    const conn = this.guestConns.get(playerId);
    if (conn) this.safeSend(conn, msg);
  }

  public sendToHost(msg: NetMessage) {
    if (this.role !== 'guest' || !this.hostConn) return;
    this.safeSend(this.hostConn, msg);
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
    const conn = this.guestConns.get(playerId);
    if (conn) {
      this.safeSend(conn, { type: 'KICKED', reason });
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

  private safeSend(conn: DataConnection, msg: NetMessage) {
    try {
      if (conn.open) {
        conn.send(msg);
      }
    } catch {
      // ignore closed send errors
    }
  }

  private startKeepAlive() {
    this.stopKeepAlive();
    this.pingTimer = window.setInterval(() => {
      if (this.role === 'guest' && this.hostConn?.open) {
        this.safeSend(this.hostConn, { type: 'PING' });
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
