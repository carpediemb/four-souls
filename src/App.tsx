import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Copy,
  Dices,
  Home,
  Layers,
  Play,
  QrCode,
  Sparkles,
  Swords,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { chooseNextBotAction } from './game/bot';
import { createMatch, dispatchAction, projectClientView } from './game/engine';
import type { ClientMatchView, GameAction, GameMode, MatchState } from './game/types';
import { sfx } from './audio/sfx';
import { QrCodeSvg } from './components/QrCodeSvg';
import { Tabletop } from './components/Tabletop';

type Screen = 'home' | 'host_lobby' | 'join' | 'playing';

interface LobbySeat {
  id: string;
  name: string;
  isBot: boolean;
  personality?: string;
  connected: boolean;
}

interface LobbyState {
  roomCode: string;
  hostId: string | null;
  mode: GameMode;
  started: boolean;
  seats: LobbySeat[];
}

export const App: React.FC = () => {
  const [screen, setScreen] = useState<Screen>('home');
  const [mode, setMode] = useState<GameMode>('classic');
  const [soloSeats, setSoloSeats] = useState<number>(3);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('four_souls_name') || 'Isaac';
    } catch {
      return 'Isaac';
    }
  });
  const [joinCode, setJoinCode] = useState<string>('');
  const [muted, setMuted] = useState<boolean>(() => sfx.isMuted());
  const [showRules, setShowRules] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Solo local match state
  const [localMatch, setLocalMatch] = useState<MatchState | null>(null);
  const [localVersion, setLocalVersion] = useState<number>(0);

  // Multiplayer WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const [mpRoomCode, setMpRoomCode] = useState<string | null>(null);
  const [mpSeatId, setMpSeatId] = useState<string | null>(null);
  const [mpLobby, setMpLobby] = useState<LobbyState | null>(null);
  const [mpView, setMpView] = useState<ClientMatchView | null>(null);
  const [mpConnecting, setMpConnecting] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Auto-detect ?room=XXXX deep link on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (roomParam.length >= 4) {
      setJoinCode(roomParam);
      setScreen('join');
    }
  }, []);

  // Save player name
  useEffect(() => {
    try {
      localStorage.setItem('four_souls_name', playerName);
    } catch {
      // ignore
    }
  }, [playerName]);

  const toggleMute = () => {
    const next = !muted;
    sfx.setMuted(next);
    setMuted(next);
  };

  // ---------- Solo Mode ----------
  const startSoloMatch = (chosenMode: GameMode = mode, seatCount: number = soloSeats) => {
    sfx.cardSnap();
    const botRoster: { name: string; personality: 'greedy' | 'schemer' | 'aggressive' }[] = [
      { name: 'Bum-Bo Bot', personality: 'greedy' },
      { name: 'Judas Bot', personality: 'schemer' },
      { name: 'Samson Bot', personality: 'aggressive' },
    ];
    const players = [
      { id: 'human', name: playerName.trim() || 'You', isBot: false },
      ...botRoster.slice(0, Math.max(1, Math.min(3, seatCount - 1))).map((b, i) => ({
        id: `bot_${i + 1}`,
        name: b.name,
        isBot: true,
        personality: b.personality,
      })),
    ];
    const match = createMatch({ players, mode: chosenMode });
    setLocalMatch(match);
    setLocalVersion(1);
    setMpView(null);
    setMpRoomCode(null);
    setScreen('playing');
  };

  // Drive local bots smoothly on a 540ms tick
  useEffect(() => {
    if (!localMatch || screen !== 'playing' || localMatch.phase === 'victory') return;
    const nextBotAction = chooseNextBotAction(localMatch);
    if (!nextBotAction) return;

    const timer = setTimeout(() => {
      setLocalMatch((prev) => {
        if (!prev || prev.phase === 'victory') return prev;
        const act = chooseNextBotAction(prev);
        if (act) {
          dispatchAction(prev, act);
        }
        return prev;
      });
      setLocalVersion((v) => v + 1);
    }, 260);

    return () => clearTimeout(timer);
  }, [localMatch, localVersion, screen]);

  const soloView = useMemo<ClientMatchView | null>(() => {
    if (!localMatch) return null;
    void localVersion;
    return projectClientView(localMatch, 'human');
  }, [localMatch, localVersion]);

  // ---------- Multiplayer WebSocket ----------
  const disconnectWs = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setMpLobby(null);
    setMpView(null);
    setMpRoomCode(null);
    setMpSeatId(null);
    setMpConnecting(false);
  }, []);

  const connectToRoom = useCallback(
    (code: string, nickname: string, modePref?: GameMode) => {
      disconnectWs();
      const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (cleanCode.length < 4) {
        showToast('Enter a valid 4-letter Room Code.');
        return;
      }
      setMpConnecting(true);
      setMpRoomCode(cleanCode);

      let savedToken = '';
      try {
        savedToken = sessionStorage.getItem(`fs_token_${cleanCode}`) || '';
      } catch {
        savedToken = '';
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/room/${cleanCode}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      let pingInterval: ReturnType<typeof setInterval> | null = null;

      ws.onopen = () => {
        setMpConnecting(false);
        ws.send(
          JSON.stringify({
            type: 'JOIN',
            name: nickname.trim() || 'Player',
            seatToken: savedToken,
            mode: modePref,
          })
        );
        pingInterval = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 22000);
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data));
          if (data.type === 'JOINED') {
            setMpSeatId(data.seatId);
            try {
              sessionStorage.setItem(`fs_token_${cleanCode}`, data.seatToken);
            } catch {
              // ignore
            }
          } else if (data.type === 'SYNC') {
            setMpLobby(data.lobby);
            if (data.yourSeatId) setMpSeatId(data.yourSeatId);
            if (data.match) {
              setMpView(data.match);
              setScreen('playing');
            } else {
              setMpView(null);
              setScreen('host_lobby');
            }
          } else if (data.type === 'ERROR') {
            showToast(data.error || 'Room error.');
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        setMpConnecting(false);
        showToast('Connection error — check room code or retry.');
      };

      ws.onclose = () => {
        if (pingInterval) clearInterval(pingInterval);
        setMpConnecting(false);
      };
    },
    [disconnectWs, showToast]
  );

  const handleHostRoom = async () => {
    sfx.cardSnap();
    setMpConnecting(true);
    try {
      const resp = await fetch('/api/rooms', { method: 'POST' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const { roomCode } = (await resp.json()) as { roomCode: string };
      setScreen('host_lobby');
      connectToRoom(roomCode, playerName || 'Host', mode);
    } catch {
      setMpConnecting(false);
      showToast('Could not create multiplayer room. Try Quick Play vs Bots!');
    }
  };

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleGameAction = (action: GameAction) => {
    if (mpView && mpRoomCode) {
      sendWs({
        type: 'GAME_ACTION',
        actionId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        action,
      });
      return;
    }
    if (localMatch) {
      const res = dispatchAction(localMatch, action);
      if (!res.ok && res.error) {
        showToast(res.error);
      } else {
        setLocalVersion((v) => v + 1);
      }
    }
  };

  const handleRematch = () => {
    if (mpView && mpRoomCode) {
      sendWs({ type: 'REMATCH' });
    } else {
      startSoloMatch(mode, soloSeats);
    }
  };

  const handleExitToTitle = () => {
    disconnectWs();
    setLocalMatch(null);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setScreen('home');
  };

  // ---------- Active Match Screen ----------
  const activeView = mpView ?? soloView;
  if (screen === 'playing' && activeView) {
    const isHost = mpLobby ? mpLobby.hostId === mpSeatId : true;
    return (
      <>
        <Tabletop
          view={activeView}
          roomCode={mpRoomCode}
          isHost={isHost}
          onAction={handleGameAction}
          onRematch={handleRematch}
          onExit={handleExitToTitle}
          onOpenRules={() => setShowRules(true)}
          muted={muted}
          onToggleMute={toggleMute}
          toast={toast}
        />
        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </>
    );
  }

  // ---------- Host / Room Lobby Screen ----------
  if (screen === 'host_lobby') {
    const code = mpLobby?.roomCode || mpRoomCode || '....';
    const inviteUrl = `${window.location.origin}/?room=${code}`;
    const isHost = !mpLobby || mpLobby.hostId === mpSeatId;
    const seats = mpLobby?.seats ?? [];

    return (
      <div className="landing-shell">
        <div className="landing-card" style={{ maxWidth: 740 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div className="title-eyebrow">Live Cloudflare Room</div>
              <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, fontSize: '1.6rem' }}>
                Basement Lobby
              </h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleExitToTitle}>
              <Home size={14} /> Leave Room
            </button>
          </div>

          {toast && (
            <div style={{ background: '#7f1d1d', padding: '8px 12px', borderRadius: 10, marginBottom: 14, fontSize: '0.84rem', fontWeight: 700 }}>
              {toast}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18, alignItems: 'center' }}>
            {/* Room Code + QR Card */}
            <div
              style={{
                background: 'rgba(14, 9, 8, 0.72)',
                border: '1.5px solid #6b4e38',
                borderRadius: 16,
                padding: 18,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.18em', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                Room Code
              </div>
              <div
                data-testid="room-code"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '2.4rem',
                  fontWeight: 900,
                  letterSpacing: '0.18em',
                  color: '#fde047',
                  lineHeight: 1,
                }}
              >
                {code}
              </div>
              <QrCodeSvg value={inviteUrl} size={172} />
              <button
                type="button"
                data-testid="copy-invite-btn"
                className="btn btn-ghost btn-sm"
                style={{ width: '100%' }}
                onClick={() => {
                  void navigator.clipboard?.writeText(inviteUrl).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Invite Link Copied!' : 'Copy Invite Link'}
              </button>
            </div>

            {/* Connected Players & Settings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {isHost && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`mode-pill ${(mpLobby?.mode ?? mode) === 'classic' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => sendWs({ type: 'SET_MODE', mode: 'classic' })}
                  >
                    4 Souls Classic
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${(mpLobby?.mode ?? mode) === 'blitz' ? 'active' : ''}`}
                    style={{ flex: 1 }}
                    onClick={() => sendWs({ type: 'SET_MODE', mode: 'blitz' })}
                  >
                    3 Souls Blitz
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', fontWeight: 800, letterSpacing: '0.08em', color: 'var(--text-dim)', textTransform: 'uppercase' }}>
                <span>Seated Players ({seats.length}/4)</span>
                <span style={{ color: seats.length >= 2 ? '#34d399' : '#fbbf24' }}>
                  {seats.length >= 2 ? 'Ready to Start' : 'Min 2 (or Auto-Bot)'}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {seats.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#2b1e18',
                      border: '1.5px solid #5c4333',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.9rem' }}>
                      {s.isBot ? <Bot size={16} color="#fbbf24" /> : <Users size={16} color="#67e8f9" />}
                      <span>{s.name}</span>
                      {s.id === mpLobby?.hostId && (
                        <span style={{ fontSize: '0.68rem', background: '#7f1d1d', padding: '2px 6px', borderRadius: 6 }}>HOST</span>
                      )}
                      {s.id === mpSeatId && (
                        <span style={{ fontSize: '0.68rem', color: '#67e8f9' }}>(You)</span>
                      )}
                    </div>
                    {isHost && s.isBot && (
                      <button
                        type="button"
                        aria-label={`Remove ${s.name}`}
                        onClick={() => sendWs({ type: 'REMOVE_BOT', seatId: s.id })}
                        style={{ color: '#fca5a5', padding: 4 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
                {seats.length === 0 && (
                  <div style={{ color: 'var(--text-dim)', fontSize: '0.86rem' }}>
                    {mpConnecting ? 'Connecting to room...' : 'Waiting for players...'}
                  </div>
                )}
              </div>

              {isHost ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                  {seats.length < 4 && (
                    <button
                      type="button"
                      data-testid="add-bot-btn"
                      className="btn btn-gold"
                      onClick={() => {
                        sfx.cardSnap();
                        sendWs({ type: 'ADD_BOT' });
                      }}
                    >
                      <Bot size={16} /> Add Smart AI Bot
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="start-game-btn"
                    className="btn btn-primary"
                    disabled={seats.length === 0}
                    onClick={() => {
                      sfx.soulClaim();
                      sendWs({ type: 'START_MATCH' });
                    }}
                  >
                    <Play size={16} /> Start Match {seats.length < 2 ? '(Auto-Adds 1 Bot)' : `(${seats.length} Players)`}
                  </button>
                </div>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--soul-cyan)', fontWeight: 700, fontSize: '0.88rem', padding: 10 }}>
                  Seated! Waiting for host to start the Character Draft...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- Join Room Screen ----------
  if (screen === 'join') {
    return (
      <div className="landing-shell">
        <div className="landing-card" style={{ maxWidth: 460 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div className="title-eyebrow">Join Multiplayer Table</div>
              <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, fontSize: '1.5rem' }}>Enter Room Code</h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleExitToTitle}>
              <Home size={14} /> Back
            </button>
          </div>

          {toast && (
            <div style={{ background: '#7f1d1d', padding: '8px 12px', borderRadius: 10, marginBottom: 14, fontSize: '0.84rem', fontWeight: 700 }}>
              {toast}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sfx.cardSnap();
              connectToRoom(joinCode, playerName || 'Player');
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <label style={{ fontSize: '0.84rem', fontWeight: 700 }}>
              4-Letter Room Code
              <input
                data-testid="join-code-input"
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder="e.g. K7MP"
                required
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: '#140d0a',
                  border: '2px solid #6b4e38',
                  color: '#fde047',
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.35rem',
                  fontWeight: 900,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                }}
              />
            </label>

            <label style={{ fontSize: '0.84rem', fontWeight: 700 }}>
              Your Nickname
              <input
                data-testid="player-name-input"
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 18))}
                placeholder="Enter your name"
                required
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: '#140d0a',
                  border: '2px solid #6b4e38',
                  color: '#fff',
                  fontSize: '1rem',
                  fontWeight: 700,
                }}
              />
            </label>

            <button
              type="submit"
              data-testid="join-submit-btn"
              className="btn btn-primary"
              disabled={mpConnecting}
            >
              <Play size={16} /> {mpConnecting ? 'Joining...' : 'Join Room'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ---------- Landing / Title Screen ----------
  return (
    <div className="landing-shell">
      <div className="landing-card">
        <div className="title-crest">
          <div className="title-eyebrow">Grimdark Basement Tabletop · v2 + Requiem</div>
          <h1 className="title-main">The Binding of Isaac: Four Souls</h1>
          <p className="title-sub">
            Draft an iconic character, stack cursed treasures, interrupt dice rolls on a live LIFO stack, strike breakable table bargains, and claim 4 Souls first.
          </p>
        </div>

        {/* Mode & Seat Config */}
        <div className="mode-pills">
          <button
            type="button"
            data-testid="mode-classic-btn"
            className={`mode-pill ${mode === 'classic' ? 'active' : ''}`}
            onClick={() => setMode('classic')}
          >
            4 Souls Classic
          </button>
          <button
            type="button"
            data-testid="mode-blitz-btn"
            className={`mode-pill ${mode === 'blitz' ? 'active' : ''}`}
            onClick={() => setMode('blitz')}
          >
            3 Souls Blitz (+Scavenge)
          </button>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'rgba(14,9,8,0.6)', padding: '3px 6px', borderRadius: 99, border: '1px solid #523b2d' }}>
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSoloSeats(n)}
                style={{
                  padding: '5px 10px',
                  borderRadius: 99,
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  background: soloSeats === n ? '#8f1d1f' : 'transparent',
                  color: soloSeats === n ? '#fff' : 'var(--text-dim)',
                }}
              >
                {n}P
              </button>
            ))}
          </div>
        </div>

        {/* 3 Primary Action Tiles */}
        <div className="landing-actions">
          <button
            type="button"
            data-testid="quick-play-btn"
            className="action-tile featured"
            onClick={() => startSoloMatch(mode, soloSeats)}
          >
            <Swords size={26} color="#fca5a5" />
            <div className="action-tile-title">Play vs Smart Bots</div>
            <div className="action-tile-desc">
              Instant {soloSeats}-seat match with 1-of-3 Character Draft and Greedy/Schemer AI.
            </div>
          </button>

          <button
            type="button"
            data-testid="host-game-btn"
            className="action-tile"
            onClick={handleHostRoom}
          >
            <QrCode size={26} color="#fde047" />
            <div className="action-tile-title">Host Room (QR)</div>
            <div className="action-tile-desc">
              Spin up a 4-letter Room Code + QR for 2–4 phones with private hands &amp; AI backfill.
            </div>
          </button>

          <button
            type="button"
            data-testid="join-game-btn"
            className="action-tile"
            onClick={() => {
              sfx.cardSnap();
              setScreen('join');
            }}
          >
            <Users size={26} color="#67e8f9" />
            <div className="action-tile-title">Join with Code</div>
            <div className="action-tile-desc">
              Hop into a friend&apos;s room with a 4-letter code — no account needed.
            </div>
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
          <button type="button" data-testid="rules-btn" className="btn btn-ghost btn-sm" onClick={() => setShowRules(true)}>
            <BookOpen size={14} /> How to Play (60s Guide)
          </button>
          <button type="button" data-testid="mute-btn" className="btn btn-ghost btn-sm" onClick={toggleMute}>
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {muted ? 'Audio Muted' : 'Audio On'}
          </button>
        </div>

        <div className="feature-strip">
          <span className="feature-chip"><Sparkles size={11} style={{ verticalAlign: 'middle' }} /> 12 Iconic Characters</span>
          <span className="feature-chip"><Layers size={11} style={{ verticalAlign: 'middle' }} /> True LIFO Stack + Smart Priority</span>
          <span className="feature-chip"><Dices size={11} style={{ verticalAlign: 'middle' }} /> 120+ Cards &amp; Requiem Rooms</span>
          <span className="feature-chip">3 Bonus Souls (Greed · Gluttony · Guppy)</span>
        </div>
      </div>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
};

const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="modal-backdrop" onClick={onClose}>
    <div className="modal-panel" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
      <h2 style={{ fontFamily: 'var(--font-display)', marginTop: 0, color: '#fde047' }}>
        Four Souls — Quick Start Rules
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.88rem', color: '#e6d6c3' }}>
        <div>
          <strong>Goal:</strong> Be the first player to collect <strong>4 Souls</strong> (or <strong>3 Souls</strong> in Blitz). Earn Souls by slaying Bosses, claiming Bonus Souls (25¢ Greed, 10+ Loot Gluttony, 2+ Guppy items), playing Lost Soul, rolling 6 on Pandora&apos;s Box, or ascending The Bone at 5 counters!
        </div>
        <div>
          <strong>Your Turn:</strong>
          <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
            <li><strong>Start:</strong> All your items &amp; Character recharge; draw 1 Loot card.</li>
            <li><strong>Actions (any order):</strong> Play 1 free Loot card, tap your Character to play an extra Loot anytime, Buy 1 Shop Treasure (10¢), and Attack 1 Monster!</li>
            <li><strong>End:</strong> Discard down to 10 Loot; if a monster died, you may cycle the Requiem Room; everyone heals to full HP!</li>
          </ul>
        </div>
        <div>
          <strong>Combat &amp; The LIFO Stack:</strong> Rolling a D6 puts the die onto <em>The Stack</em> BEFORE damage lands! Anyone with a legal response (The D6, Book of Belial, Dice Shard, Bomb!, Yum Heart, Butter Bean!) may respond on top — last card played resolves FIRST!
        </div>
        <div>
          <strong>Death Penalty:</strong> Reaching 0 HP ends combat, costs 1¢, 1 Loot card, 1 non-Eternal item, and taps your remaining cards. (Eternal starting items can never be destroyed!)
        </div>
        <div>
          <strong>Table Bartering:</strong> Offer pennies anytime to bribe rivals or AI bots — coins transfer immediately, and promises are famously non-binding!
        </div>
      </div>
      <button type="button" data-testid="rules-close-btn" className="btn btn-primary" style={{ width: '100%', marginTop: 16 }} onClick={onClose}>
        Got It — Into the Basement!
      </button>
    </div>
  </div>
);
