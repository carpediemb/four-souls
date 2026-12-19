import { chooseNextBotAction } from './game/bot';
import { createMatch, dispatchAction, projectClientView } from './game/engine';
import type { BotPersonality, GameAction, GameMode, MatchState } from './game/types';

export interface Env {
  ASSETS: Fetcher;
  GAME_ROOM: DurableObjectNamespace;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

interface SeatRecord {
  id: string;
  name: string;
  isBot: boolean;
  personality?: BotPersonality;
  seatToken: string;
  connected: boolean;
}

interface RoomData {
  roomCode: string;
  hostId: string | null;
  mode: GameMode;
  seats: SeatRecord[];
  match: MatchState | null;
  recentActionIds: string[];
}

export class GameRoom implements DurableObject {
  private state: DurableObjectState;
  private data: RoomData | null = null;
  private sockets = new Map<WebSocket, { seatId: string }>();
  private botTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  private async load(roomCodeHint?: string): Promise<RoomData> {
    if (this.data) return this.data;
    const stored = await this.state.storage.get<RoomData>('room');
    if (stored) {
      this.data = stored;
      for (const s of this.data.seats) {
        if (!s.isBot) s.connected = false;
      }
      return this.data;
    }
    this.data = {
      roomCode: (roomCodeHint || 'ROOM').toUpperCase(),
      hostId: null,
      mode: 'classic',
      seats: [],
      match: null,
      recentActionIds: [],
    };
    return this.data;
  }

  private async save(): Promise<void> {
    if (!this.data) return;
    await this.state.storage.put('room', this.data);
  }

  private broadcast(): void {
    if (!this.data) return;
    const room = this.data;
    const lobbyPayload = {
      roomCode: room.roomCode,
      hostId: room.hostId,
      mode: room.mode,
      started: room.match !== null,
      seats: room.seats.map((s) => ({
        id: s.id,
        name: s.name,
        isBot: s.isBot,
        personality: s.personality,
        connected: s.connected,
      })),
    };

    for (const [ws, meta] of this.sockets.entries()) {
      try {
        const msg = {
          type: 'SYNC',
          yourSeatId: meta.seatId,
          lobby: lobbyPayload,
          match: room.match ? projectClientView(room.match, meta.seatId) : null,
        };
        ws.send(JSON.stringify(msg));
      } catch {
        // Ignore stale sockets; close handler cleans them up
      }
    }
  }

  private scheduleBotStep(): void {
    if (this.botTimer) return;
    if (!this.data?.match || this.data.match.phase === 'victory') return;
    const nextAct = chooseNextBotAction(this.data.match);
    if (!nextAct) return;

    this.botTimer = setTimeout(async () => {
      this.botTimer = null;
      if (!this.data?.match || this.data.match.phase === 'victory') return;
      const act = chooseNextBotAction(this.data.match);
      if (act) {
        dispatchAction(this.data.match, act);
        await this.save();
        this.broadcast();
        this.scheduleBotStep();
      }
    }, 620);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const codeMatch = url.pathname.match(/\/api\/room\/([A-Z0-9]{4,8})/i);
    const roomCode = (codeMatch?.[1] || 'ROOM').toUpperCase();

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      await this.load(roomCode);
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();

      server.addEventListener('message', (evt) => {
        void this.handleMessage(server, String(evt.data));
      });

      server.addEventListener('close', () => {
        void this.handleDisconnect(server);
      });

      server.addEventListener('error', () => {
        void this.handleDisconnect(server);
      });

      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === 'GET') {
      const room = await this.load(roomCode);
      return Response.json({
        roomCode: room.roomCode,
        seatCount: room.seats.length,
        started: room.match !== null,
        hostName: room.seats.find((s) => s.id === room.hostId)?.name ?? null,
      });
    }

    return new Response('Method not allowed', { status: 405 });
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    const meta = this.sockets.get(ws);
    this.sockets.delete(ws);
    if (!meta || !this.data) return;

    const stillConnected = Array.from(this.sockets.values()).some((m) => m.seatId === meta.seatId);
    if (!stillConnected) {
      const seat = this.data.seats.find((s) => s.id === meta.seatId);
      if (seat) seat.connected = false;
      if (this.data.match) {
        const mp = this.data.match.players.find((p) => p.id === meta.seatId);
        if (mp) mp.connected = false;
      }
      // Transfer host badge if host disconnected in lobby
      if (this.data.hostId === meta.seatId && !this.data.match) {
        const nextHuman = this.data.seats.find((s) => !s.isBot && s.connected);
        if (nextHuman) this.data.hostId = nextHuman.id;
      }
      await this.save();
      this.broadcast();
    }
  }

  private async handleMessage(ws: WebSocket, raw: string): Promise<void> {
    const room = await this.load();
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      ws.send(JSON.stringify({ type: 'ERROR', error: 'Invalid JSON payload' }));
      return;
    }

    if (msg.type === 'PING') {
      ws.send(JSON.stringify({ type: 'PONG' }));
      return;
    }

    if (msg.type === 'JOIN') {
      const name = String(msg.name || 'Player').trim().slice(0, 18) || 'Player';
      const existingToken = typeof msg.seatToken === 'string' ? msg.seatToken : '';
      const modePref = msg.mode === 'blitz' ? 'blitz' : msg.mode === 'classic' ? 'classic' : undefined;

      // Rejoin existing seat by seatToken
      let seat = existingToken ? room.seats.find((s) => s.seatToken === existingToken) : undefined;
      if (seat) {
        seat.connected = true;
        if (name && !room.match) seat.name = name;
        if (room.match) {
          const mp = room.match.players.find((p) => p.id === seat!.id);
          if (mp) mp.connected = true;
        }
      } else {
        if (room.match) {
          ws.send(JSON.stringify({ type: 'ERROR', error: 'Match already started. Ask host for a rematch or start a new room.' }));
          return;
        }
        if (room.seats.length >= 4) {
          ws.send(JSON.stringify({ type: 'ERROR', error: 'Room is full (max 4 players).' }));
          return;
        }
        const seatId = `p_${crypto.randomUUID().slice(0, 8)}`;
        const seatToken = crypto.randomUUID();
        seat = {
          id: seatId,
          name,
          isBot: false,
          seatToken,
          connected: true,
        };
        room.seats.push(seat);
        if (!room.hostId) {
          room.hostId = seat.id;
          if (modePref) room.mode = modePref;
        }
      }

      this.sockets.set(ws, { seatId: seat.id });
      await this.save();
      ws.send(
        JSON.stringify({
          type: 'JOINED',
          roomCode: room.roomCode,
          seatId: seat.id,
          seatToken: seat.seatToken,
        })
      );
      this.broadcast();
      this.scheduleBotStep();
      return;
    }

    const meta = this.sockets.get(ws);
    if (!meta) {
      ws.send(JSON.stringify({ type: 'ERROR', error: 'Not joined to room.' }));
      return;
    }

    if (msg.type === 'SET_MODE') {
      if (room.hostId !== meta.seatId || room.match) return;
      room.mode = msg.mode === 'blitz' ? 'blitz' : 'classic';
      await this.save();
      this.broadcast();
      return;
    }

    if (msg.type === 'ADD_BOT') {
      if (room.hostId !== meta.seatId || room.match) return;
      if (room.seats.length >= 4) return;
      const botNames = ['Bum-Bo Bot', 'Keeper Bot', 'Guppy Bot', 'Delirium Bot'];
      const personalities: BotPersonality[] = ['greedy', 'schemer', 'aggressive'];
      const botIdx = room.seats.filter((s) => s.isBot).length;
      room.seats.push({
        id: `bot_${crypto.randomUUID().slice(0, 6)}`,
        name: botNames[botIdx % botNames.length],
        isBot: true,
        personality: personalities[botIdx % personalities.length],
        seatToken: '',
        connected: true,
      });
      await this.save();
      this.broadcast();
      return;
    }

    if (msg.type === 'REMOVE_BOT') {
      if (room.hostId !== meta.seatId || room.match) return;
      const targetId = String(msg.seatId || '');
      room.seats = room.seats.filter((s) => !(s.isBot && s.id === targetId));
      await this.save();
      this.broadcast();
      return;
    }

    if (msg.type === 'START_MATCH' || msg.type === 'REMATCH') {
      if (room.hostId !== meta.seatId) {
        ws.send(JSON.stringify({ type: 'ERROR', error: 'Only the host can start the match.' }));
        return;
      }
      // Auto-add 1 bot if host is solo and clicked Start Match
      if (room.seats.length < 2) {
        room.seats.push({
          id: `bot_${crypto.randomUUID().slice(0, 6)}`,
          name: 'Bum-Bo Bot',
          isBot: true,
          personality: 'greedy',
          seatToken: '',
          connected: true,
        });
      }
      // Rotate seat order on rematch for fairness
      if (msg.type === 'REMATCH' && room.seats.length > 1) {
        const first = room.seats.shift()!;
        room.seats.push(first);
      }
      room.match = createMatch({
        players: room.seats.map((s) => ({
          id: s.id,
          name: s.name,
          isBot: s.isBot,
          personality: s.personality,
        })),
        mode: room.mode,
      });
      await this.save();
      this.broadcast();
      this.scheduleBotStep();
      return;
    }

    if (msg.type === 'GAME_ACTION') {
      if (!room.match) return;
      const actionId = typeof msg.actionId === 'string' ? msg.actionId : '';
      if (actionId && room.recentActionIds.includes(actionId)) {
        return; // Idempotent duplicate ignored
      }
      const action = msg.action as GameAction;
      if (!action || typeof action !== 'object') return;
      // Enforce authoritative seat identity!
      const safeAction = { ...action, playerId: meta.seatId } as GameAction;
      const res = dispatchAction(room.match, safeAction);
      if (!res.ok) {
        ws.send(JSON.stringify({ type: 'ERROR', error: res.error || 'Illegal move.' }));
        return;
      }
      if (actionId) {
        room.recentActionIds.push(actionId);
        if (room.recentActionIds.length > 60) room.recentActionIds.shift();
      }
      await this.save();
      this.broadcast();
      this.scheduleBotStep();
      return;
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const code = generateRoomCode();
      return Response.json({ roomCode: code });
    }

    const roomMatch = url.pathname.match(/^\/api\/room\/([A-Z0-9]{4,8})(\/ws)?$/i);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      const id = env.GAME_ROOM.idFromName(code);
      const stub = env.GAME_ROOM.get(id);
      return stub.fetch(request);
    }

    // Serve static frontend assets via Workers Assets binding
    return env.ASSETS.fetch(request);
  },
};
