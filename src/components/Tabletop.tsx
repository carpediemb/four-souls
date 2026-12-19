import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Coins,
  Crown,
  Dices,
  Flame,
  Handshake,
  Heart,
  Home,
  Layers,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BONUS_SOULS,
  CHARACTER_MAP,
  ITEM_MAP,
  LOOT_MAP,
  MONSTER_MAP,
  ROOM_MAP,
} from '../game/cards';
import type { CardInstance, ClientMatchView, GameAction, PublicPlayerView } from '../game/types';
import { sfx } from '../audio/sfx';
import { CardView, CardInspectorModal, type InspectableCard } from './CardView';
import { Dice3D } from './Dice3D';

interface TabletopProps {
  view: ClientMatchView;
  roomCode?: string | null;
  isHost?: boolean;
  onAction: (action: GameAction) => void;
  onRematch: () => void;
  onExit: () => void;
  onOpenRules: () => void;
  muted: boolean;
  onToggleMute: () => void;
  toast?: string | null;
}

interface PendingTargetPrompt {
  kind: 'loot' | 'item_active' | 'item_paid';
  uid: string;
  defId: string;
  title: string;
  needsTarget: string;
}

export const Tabletop: React.FC<TabletopProps> = ({
  view,
  roomCode,
  isHost = true,
  onAction,
  onRematch,
  onExit,
  onOpenRules,
  muted,
  onToggleMute,
  toast,
}) => {
  const [mobileTab, setMobileTab] = useState<'board' | 'rivals' | 'stack'>('board');
  const [inspected, setInspected] = useState<InspectableCard | null>(null);
  const [targetPrompt, setTargetPrompt] = useState<PendingTargetPrompt | null>(null);
  const [showRespondSheet, setShowRespondSheet] = useState(false);
  const [showBribeModal, setShowBribeModal] = useState(false);
  const [bribeTargetId, setBribeTargetId] = useState<string>('');
  const [bribeCoins, setBribeCoins] = useState<number>(2);
  const [bribePromise, setBribePromise] = useState<string>('Leave this roll alone');
  const [prevDiceId, setPrevDiceId] = useState<string | undefined>(undefined);
  const [prevSoulSum, setPrevSoulSum] = useState<number>(0);

  const me = useMemo(
    () => view.players.find((p) => p.id === view.viewerId) ?? view.players[0],
    [view.players, view.viewerId]
  );
  const rivals = useMemo(
    () => view.players.filter((p) => p.id !== me.id),
    [view.players, me.id]
  );
  const activePlayer = useMemo(
    () => view.players.find((p) => p.id === view.activePlayerId) ?? view.players[0],
    [view.players, view.activePlayerId]
  );
  const priorityHolder = useMemo(
    () => view.players.find((p) => p.id === view.priorityHolderId) ?? null,
    [view.players, view.priorityHolderId]
  );

  // Trigger procedural SFX on dice rolls and Soul claims
  useEffect(() => {
    if (view.lastDiceEvent && view.lastDiceEvent.id !== prevDiceId) {
      setPrevDiceId(view.lastDiceEvent.id);
      if (view.lastDiceEvent.outcome === 'pending') sfx.diceRoll();
      else if (view.lastDiceEvent.outcome === 'hit') sfx.hit();
      else if (view.lastDiceEvent.outcome === 'miss') sfx.hurt();
    }
  }, [view.lastDiceEvent, prevDiceId]);

  useEffect(() => {
    const sum = view.players.reduce((acc, p) => acc + p.totalSouls, 0);
    if (sum > prevSoulSum) {
      if (view.phase === 'victory') sfx.victory();
      else sfx.soulClaim();
    }
    setPrevSoulSum(sum);
  }, [view.players, view.phase, prevSoulSum]);

  useEffect(() => {
    if (!bribeTargetId && rivals.length > 0) {
      setBribeTargetId(rivals[0].id);
    }
  }, [rivals, bribeTargetId]);

  const send = (act: GameAction) => {
    setTargetPrompt(null);
    setShowRespondSheet(false);
    onAction(act);
  };

  // ---------- Character Draft Screen ----------
  if (view.phase === 'draft') {
    const myDraftOptions = me.draftOptions ?? [];
    const draftedChar = me.characterId ? CHARACTER_MAP.get(me.characterId) : null;
    const myPendingChoice = view.pendingChoice?.playerId === me.id ? view.pendingChoice : null;

    return (
      <div className="landing-shell" style={{ justifyContent: 'flex-start', paddingTop: 28 }}>
        <div className="landing-card" style={{ maxWidth: 920 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="title-eyebrow">
                {view.mode === 'blitz' ? '3-Soul Blitz' : '4-Soul Classic'}
                {roomCode ? ` · Room ${roomCode}` : ''}
              </div>
              <h2 style={{ fontFamily: 'var(--font-display)', margin: 0, fontSize: '1.65rem' }}>
                Draft Your Character
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {!draftedChar && myDraftOptions.length > 0 && (
                <button
                  type="button"
                  data-testid="pick-for-me-btn"
                  className="btn btn-gold btn-sm"
                  onClick={() => {
                    sfx.cardSnap();
                    send({ type: 'DRAFT_CHARACTER', playerId: me.id, characterId: myDraftOptions[0] });
                  }}
                >
                  <Dices size={15} /> Pick For Me
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={onExit}>
                <Home size={15} /> Leave
              </button>
            </div>
          </div>

          {!draftedChar ? (
            <>
              <p style={{ margin: '0 0 16px', color: 'var(--text-dim)', fontSize: '0.9rem' }}>
                Choose 1 of 3 unique Characters. Every character starts with an indestructible <strong>Eternal</strong> item.
              </p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 14,
                }}
              >
                {myDraftOptions.map((cid, idx) => {
                  const c = CHARACTER_MAP.get(cid);
                  if (!c) return null;
                  const eternal = ITEM_MAP.get(c.startingItemId);
                  return (
                    <div key={cid} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <CardView
                        testId={`draft-card-${idx}`}
                        deckType="character"
                        title={c.name}
                        artId={c.artId}
                        badge={c.startingSouls ? '+1 SOUL' : 'ETERNAL'}
                        playable
                        stats={[
                          { label: 'HP', value: String(c.hp), tone: 'hp' },
                          { label: 'ATK', value: String(c.atk), tone: 'atk' },
                          ...(c.startingSouls ? [{ label: 'SOUL', value: '+1', tone: 'soul' as const }] : []),
                        ]}
                        bodyText={`${c.verb} — ${eternal ? `${eternal.name}: ${eternal.shortHint}` : c.tagline}`}
                        footerHint="Click to Draft"
                        onClick={() => {
                          sfx.cardSnap();
                          send({ type: 'DRAFT_CHARACTER', playerId: me.id, characterId: cid });
                        }}
                        onInspect={() =>
                          setInspected({
                            deckType: 'character',
                            title: c.name,
                            artId: c.artId,
                            subtitle: `Eternal Item: ${eternal?.name ?? ''}`,
                            rulesText: `${c.tagline}\n\n${eternal?.text ?? ''}`,
                            stats: [
                              { label: 'HP', value: String(c.hp), tone: 'hp' },
                              { label: 'ATK', value: String(c.atk), tone: 'atk' },
                            ],
                          })
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '24px 12px' }}>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--soul-cyan)' }}>
                You drafted {draftedChar.name}!
              </div>
              <p style={{ color: 'var(--text-dim)', margin: '8px 0 0' }}>
                Waiting for remaining players to finish drafting...
              </p>
            </div>
          )}

          {/* Eden Eternal Draft Sub-Choice */}
          {myPendingChoice && myPendingChoice.type === 'eden_treasure_draft' && (
            <div className="modal-backdrop">
              <div className="modal-panel">
                <h3 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>Eden&apos;s Eternal Blessing</h3>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.88rem' }}>{myPendingChoice.prompt}</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
                  {myPendingChoice.options.map((opt) => {
                    const it = opt.defId ? ITEM_MAP.get(opt.defId) : null;
                    return (
                      <CardView
                        key={opt.id}
                        deckType="eternal"
                        title={opt.label}
                        artId={it?.artId ?? 'item_eden'}
                        bodyText={it?.text ?? opt.sublabel ?? ''}
                        playable
                        footerHint="Make Eternal"
                        onClick={() => {
                          sfx.soulClaim();
                          send({
                            type: 'RESOLVE_CHOICE',
                            playerId: me.id,
                            choiceId: myPendingChoice.id,
                            optionId: opt.id,
                          });
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
        <CardInspectorModal card={inspected} onClose={() => setInspected(null)} />
      </div>
    );
  }

  // ---------- Helper: Play Loot / Activate Item Click ----------
  const handleLootClick = (card: CardInstance) => {
    if (!view.legal.playableLootUids.includes(card.uid)) return;
    const def = LOOT_MAP.get(card.defId);
    if (!def) return;
    sfx.cardSnap();

    if (!def.needsTarget || def.needsTarget === 'none') {
      send({ type: 'PLAY_LOOT', playerId: me.id, cardUid: card.uid });
      return;
    }
    if (def.needsTarget === 'roll') {
      send({ type: 'PLAY_LOOT', playerId: me.id, cardUid: card.uid });
      return;
    }
    setTargetPrompt({
      kind: 'loot',
      uid: card.uid,
      defId: def.id,
      title: def.name,
      needsTarget: def.needsTarget,
    });
  };

  const handleItemClick = (item: CardInstance) => {
    const canAct = view.legal.activatableItemUids.includes(item.uid);
    const canPay = view.legal.paidItemUids.includes(item.uid);
    if (!canAct && !canPay) return;
    const def = ITEM_MAP.get(item.defId);
    if (!def) return;
    sfx.cardSnap();

    // The Bone has multi-mode modal (Tap to charge OR spend 1/2/5 counters!)
    if (def.id === 'the_bone') {
      setTargetPrompt({
        kind: canPay ? 'item_paid' : 'item_active',
        uid: item.uid,
        defId: def.id,
        title: `${def.name} (${item.counters ?? 0} counters)`,
        needsTarget: 'bone_mode',
      });
      return;
    }

    if (canPay && !canAct) {
      send({ type: 'PAY_ITEM', playerId: me.id, itemUid: item.uid });
      return;
    }

    if (!def.needsTarget || def.needsTarget === 'none' || def.needsTarget === 'roll') {
      send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: item.uid });
      return;
    }
    setTargetPrompt({
      kind: 'item_active',
      uid: item.uid,
      defId: def.id,
      title: def.name,
      needsTarget: def.needsTarget,
    });
  };

  const getCombatOddsText = (slotIdx: number): string => {
    const mon = view.monsterSlots[slotIdx];
    if (!mon) return '';
    const def = MONSTER_MAP.get(mon.defId);
    if (!def) return '';
    const needed = Math.max(1, def.evasion + mon.evasionMod);
    const effNeeded = Math.max(1, needed - me.tempRollMod);
    const pct = Math.round((Math.max(1, 7 - effNeeded) / 6) * 100);
    const hits = Math.ceil(Math.max(1, def.hp - mon.damage) / Math.max(1, me.effectiveAtk));
    const misses = Math.ceil((me.hp + me.damagePrevent) / Math.max(1, def.atk + mon.atkMod));
    return `Roll ${effNeeded}+ (${pct}% hit) · ${hits} hit${hits > 1 ? 's' : ''} kills · ${misses} miss${misses > 1 ? 'es' : ''} fatal`;
  };

  const activeRoom = view.activeRoomId ? ROOM_MAP.get(view.activeRoomId) : null;
  const topStack = view.stack.length > 0 ? view.stack[view.stack.length - 1] : null;
  const myTurn = view.activePlayerId === me.id;
  const myPriority = view.priorityHolderId === me.id;
  const myIncomingBribes = view.bribes.filter((b) => b.toPlayerId === me.id && b.status === 'open');
  const myPendingChoice = view.pendingChoice?.playerId === me.id ? view.pendingChoice : null;
  const myChar = me.characterId ? CHARACTER_MAP.get(me.characterId) : null;
  const greedOpen = !view.bonusSouls.soul_of_greed.claimedBy;
  const showGreedWarning = greedOpen && me.coins >= 18 && me.coins < 25;

  return (
    <div className="table-shell">
      {/* Top Sticky HUD */}
      <header className="top-hud">
        <div className="hud-group">
          <div data-testid="turn-banner" className={`turn-badge ${myTurn ? 'my-turn' : ''}`}>
            <Flame size={14} />
            <span>
              T{view.turnNumber} · {myTurn ? 'YOUR TURN' : `${activePlayer.name}'s Turn`}
            </span>
          </div>
          {roomCode && (
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                padding: '4px 8px',
                borderRadius: 8,
                background: '#2c1f19',
                border: '1px solid #6b4e38',
                color: '#fbbf24',
              }}
            >
              ROOM {roomCode}
            </span>
          )}
          <span
            style={{
              fontSize: '0.78rem',
              fontWeight: 800,
              color: 'var(--soul-cyan)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Sparkles size={13} /> First to {view.soulTarget} Souls
          </span>
        </div>

        {/* Bonus Souls Progress Shelf */}
        <div data-testid="bonus-souls-bar" className="bonus-shelf">
          {BONUS_SOULS.map((bs) => {
            const st = view.bonusSouls[bs.id];
            const claimer = st.claimedBy ? view.players.find((p) => p.id === st.claimedBy)?.name : null;
            const myProg =
              bs.id === 'soul_of_greed'
                ? `${me.coins}/25¢`
                : bs.id === 'soul_of_gluttony'
                ? `${me.handCount}/10`
                : `${me.guppyCount}/2`;
            return (
              <button
                key={bs.id}
                type="button"
                className={`bonus-pill ${claimer ? 'claimed' : ''}`}
                title={`${bs.name}: ${bs.requirement}`}
                onClick={() =>
                  setInspected({
                    deckType: 'bonus_soul',
                    title: bs.name,
                    artId: bs.artId,
                    subtitle: claimer ? `Claimed by ${claimer}` : 'Available Bonus Soul (+1 Soul)',
                    rulesText: bs.requirement,
                  })
                }
              >
                <Sparkles size={11} />
                <span>{bs.name.replace('Soul of ', '')}:</span>
                <strong>{claimer ? claimer : myProg}</strong>
              </button>
            );
          })}
        </div>

        <div className="hud-group">
          <button type="button" data-testid="rules-btn" className="btn btn-ghost btn-sm" onClick={onOpenRules}>
            <BookOpen size={14} /> Rules
          </button>
          <button
            type="button"
            data-testid="mute-btn"
            className="btn btn-ghost btn-sm"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={onToggleMute}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onExit} title="Return to Title">
            <Home size={14} />
          </button>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div
          style={{
            background: '#7f1d1d',
            color: '#fff',
            textAlign: 'center',
            padding: '6px 12px',
            fontSize: '0.82rem',
            fontWeight: 700,
          }}
        >
          {toast}
        </div>
      )}

      {/* Incoming Bribe Banner */}
      {myIncomingBribes.length > 0 && (
        <div style={{ padding: '8px 14px 0', maxWidth: 1520, width: '100%', margin: '0 auto' }}>
          {myIncomingBribes.map((br) => {
            const sender = view.players.find((p) => p.id === br.fromPlayerId);
            return (
              <div
                key={br.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '9px 14px',
                  borderRadius: 12,
                  background: 'linear-gradient(90deg, rgba(161,98,7,0.4) 0%, rgba(44,31,26,0.96) 100%)',
                  border: '1.5px solid #eab308',
                }}
              >
                <div style={{ fontSize: '0.86rem', fontWeight: 700 }}>
                  <Handshake size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  <strong>{sender?.name}</strong> offers you <strong>{br.coins}¢</strong>: &ldquo;{br.promise}&rdquo; (Non-binding!)
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => {
                      sfx.coin();
                      send({ type: 'RESPOND_BRIBE', playerId: me.id, bribeId: br.id, accept: true });
                    }}
                  >
                    Accept (+{br.coins}¢)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => send({ type: 'RESPOND_BRIBE', playerId: me.id, bribeId: br.id, accept: false })}
                  >
                    Decline
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pinned Top-of-Stack Priority Banner (Always Visible Across All Mobile Tabs!) */}
      {topStack && (
        <div style={{ padding: '8px 14px 0', maxWidth: 1520, width: '100%', margin: '0 auto' }}>
          <div className="pinned-stack-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              {topStack.rollValue !== undefined ? (
                <Dice3D
                  value={topStack.rollValue}
                  finalValue={Math.max(1, Math.min(6, topStack.rollValue + (topStack.rollDelta ?? 0)))}
                  outcome="pending"
                  rollingKey={topStack.id}
                />
              ) : (
                <Layers size={24} color="#67e8f9" />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#67e8f9', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  On The Stack ({view.stack.length}) · Resolves Next
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{topStack.title}</div>
                <div style={{ fontSize: '0.78rem', color: '#e2d4c4' }}>
                  {myPriority
                    ? 'Your priority! Play an instant response below, or Pass to resolve.'
                    : `Waiting for ${priorityHolder?.name ?? 'player'} to respond or pass...`}
                </div>
              </div>
            </div>

            {myPriority && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {view.legal.canRespond && (
                  <button
                    type="button"
                    data-testid="respond-btn"
                    className="btn btn-gold"
                    onClick={() => setShowRespondSheet(true)}
                  >
                    <Zap size={16} /> Respond ({view.legal.playableLootUids.length + view.legal.activatableItemUids.length + view.legal.paidItemUids.length})
                  </button>
                )}
                <button
                  type="button"
                  data-testid="pass-priority-btn"
                  className="btn btn-soul"
                  onClick={() => {
                    sfx.cardSnap();
                    send({ type: 'PASS_PRIORITY', playerId: me.id });
                  }}
                >
                  Pass &amp; Resolve
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Tab Bar (390px) */}
      <div className="mobile-tabs">
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'board' ? 'active' : ''}`}
          onClick={() => setMobileTab('board')}
        >
          Basement Board
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'rivals' ? 'active' : ''}`}
          onClick={() => setMobileTab('rivals')}
        >
          Rivals ({rivals.length})
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileTab === 'stack' ? 'active' : ''}`}
          onClick={() => setMobileTab('stack')}
        >
          Stack ({view.stack.length}) &amp; Log
        </button>
      </div>

      {/* Main Tabletop Grid */}
      <main className="table-grid">
        <div className="table-main">
          {/* Opponents Strip */}
          <section className={`opponents-row ${mobileTab !== 'rivals' ? 'hide-on-mobile' : ''}`}>
            {rivals.map((p) => {
              const ch = p.characterId ? CHARACTER_MAP.get(p.characterId) : null;
              const isAct = p.id === view.activePlayerId;
              const isPrio = p.id === view.priorityHolderId && view.stack.length > 0;
              return (
                <div
                  key={p.id}
                  className={`opponent-pod ${isAct ? 'active-seat' : ''} ${isPrio ? 'priority-seat' : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{p.name}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', fontWeight: 600 }}>
                        ({ch?.name ?? 'Drafting'})
                      </span>
                    </div>
                    <span className="stat-pill stat-soul">
                      <Sparkles size={10} /> {p.totalSouls}/{view.soulTarget}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: '0.76rem', color: '#e5d5c3', fontWeight: 700 }}>
                    <span style={{ color: '#fca5a5' }}>♥ {p.hp}/{p.maxHp}</span>
                    <span style={{ color: '#fdba74' }}>⚔ {p.effectiveAtk}</span>
                    <span style={{ color: '#fde047' }}>{p.coins}¢</span>
                    <span>🃏 {p.handCount}</span>
                    {p.guppyCount > 0 && <span style={{ color: '#c4b5fd' }}>🐱 {p.guppyCount}/2</span>}
                    {p.damagePrevent > 0 && <span style={{ color: '#67e8f9' }}>🛡 {p.damagePrevent}</span>}
                  </div>
                  {/* Compact Item Chips */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {p.items.map((it) => {
                      const d = ITEM_MAP.get(it.defId);
                      if (!d) return null;
                      return (
                        <button
                          key={it.uid}
                          type="button"
                          onClick={() =>
                            setInspected({
                              deckType: it.isEternal || d.eternal ? 'eternal' : 'treasure',
                              title: d.name,
                              artId: d.artId,
                              subtitle: `${p.name}'s ${it.isEternal || d.eternal ? 'Eternal' : 'Treasure'} Item`,
                              rulesText: d.text,
                            })
                          }
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 6px',
                            borderRadius: 6,
                            background: it.tapped ? 'rgba(0,0,0,0.4)' : d.isGuppy ? '#312e81' : '#3a2a22',
                            border: '1px solid #6b4e38',
                            color: it.tapped ? '#9c8a79' : '#f4ead5',
                            textDecoration: it.tapped ? 'line-through' : 'none',
                          }}
                        >
                          {d.name}
                          {it.counters ? ` (${it.counters})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Center Basement Arena (Room + Monsters + Shop) */}
          <section className={`arena-board ${mobileTab !== 'board' ? 'hide-on-mobile' : ''}`}>
            {/* Active Combat Banner + Dice Readout (avoid duplicate when topStack already shows pending die) */}
            {((view.combat && view.legal.canRollCombat) || (view.lastDiceEvent && topStack?.rollValue === undefined)) && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '8px 12px',
                  borderRadius: 12,
                  background: view.combat ? 'rgba(127, 29, 29, 0.35)' : 'rgba(18, 12, 10, 0.55)',
                  border: view.combat ? '1.5px solid #ef4444' : '1px solid #4e382b',
                }}
              >
                {view.lastDiceEvent ? (
                  <Dice3D
                    value={view.lastDiceEvent.raw}
                    finalValue={view.lastDiceEvent.final}
                    outcome={view.lastDiceEvent.outcome}
                    label={`${view.lastDiceEvent.rollerName}: ${view.lastDiceEvent.label}`}
                    rollingKey={view.lastDiceEvent.id}
                  />
                ) : (
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Combat in progress!</div>
                )}

                {view.legal.canRollCombat && (
                  <button
                    type="button"
                    data-testid="roll-dice-btn"
                    className="btn btn-primary"
                    onClick={() => {
                      sfx.diceRoll();
                      send({ type: 'ROLL_COMBAT', playerId: me.id });
                    }}
                  >
                    <Dices size={18} /> Roll D6 (Attack!)
                  </button>
                )}
              </div>
            )}

            {/* Compact Horizontal Room Banner on Mobile (keeps Monsters & Stats above the fold!) */}
            {activeRoom && (
              <button
                type="button"
                className="mobile-room-bar"
                onClick={() =>
                  setInspected({
                    deckType: 'room',
                    title: activeRoom.name,
                    artId: activeRoom.artId,
                    subtitle: 'Requiem Floor Modifier',
                    rulesText: `${activeRoom.text}\n\nAt the end of a turn where any monster died, the active player may cycle this Room.`,
                  })
                }
              >
                <span style={{ fontSize: '0.68rem', fontWeight: 900, background: '#4c2f6e', color: '#f3e8ff', padding: '2px 7px', borderRadius: 6 }}>
                  ROOM
                </span>
                <strong style={{ fontSize: '0.82rem', color: '#f4ead5' }}>{activeRoom.name}</strong>
                <span style={{ fontSize: '0.76rem', color: '#d8c5b0', flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeRoom.shortHint}
                </span>
                <span style={{ fontSize: '0.7rem', color: '#c4b5fd', fontWeight: 700 }}>Inspect</span>
              </button>
            )}

            <div className="arena-zones">
              {/* Requiem Room Zone (Desktop Card) */}
              <div className="desktop-room-col">
                <div className="arena-section-label">
                  <span>Active Room</span>
                  <span>{view.deckCounts.room} left</span>
                </div>
                {activeRoom && (
                  <CardView
                    testId="room-card"
                    deckType="room"
                    title={activeRoom.name}
                    artId={activeRoom.artId}
                    badge="ROOM"
                    bodyText={activeRoom.shortHint}
                    footerHint="Swaps on kill"
                    compact
                    onInspect={() =>
                      setInspected({
                        deckType: 'room',
                        title: activeRoom.name,
                        artId: activeRoom.artId,
                        subtitle: 'Requiem Floor Modifier',
                        rulesText: `${activeRoom.text}\n\nAt the end of a turn where any monster died, the active player may cycle this Room.`,
                      })
                    }
                  />
                )}
              </div>

              {/* Monster Slots + Monster Deck */}
              <div>
                <div className="arena-section-label">
                  <span>
                    <Swords size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                    Monsters ({view.legal.canAttack ? 'Click to Attack!' : `${me.attacksLeft} atk left`})
                  </span>
                  <span>Deck: {view.deckCounts.monster}</span>
                </div>
                <div className="card-slot-row">
                  {[0, 1].map((idx) => {
                    const mon = view.monsterSlots[idx];
                    if (!mon) {
                      return (
                        <div key={idx} className="deck-tile">
                          Empty Slot
                        </div>
                      );
                    }
                    const def = MONSTER_MAP.get(mon.defId)!;
                    const remHp = Math.max(0, def.hp - mon.damage);
                    const inFight = view.combat?.monsterUid === mon.uid;
                    return (
                      <CardView
                        key={mon.uid}
                        testId={`monster-slot-${idx}`}
                        deckType="monster"
                        title={def.name}
                        artId={def.artId}
                        badge={def.souls > 0 ? `${def.souls} SOUL` : def.tier.toUpperCase()}
                        playable={view.legal.canAttack}
                        inCombat={inFight}
                        stats={[
                          { label: 'HP', value: `${remHp}/${def.hp}`, tone: 'hp' },
                          { label: '🎲', value: `${def.evasion}+`, tone: 'ev' },
                          { label: 'ATK', value: String(def.atk), tone: 'atk' },
                          ...(def.souls > 0 ? [{ label: 'SOUL', value: String(def.souls), tone: 'soul' as const }] : []),
                        ]}
                        bodyText={`Reward: ${def.rewardText}`}
                        footerHint={getCombatOddsText(idx)}
                        onClick={
                          view.legal.canAttack
                            ? () => {
                                sfx.diceRoll();
                                send({ type: 'ATTACK_MONSTER', playerId: me.id, slotIndex: idx });
                              }
                            : undefined
                        }
                        onInspect={() =>
                          setInspected({
                            deckType: 'monster',
                            title: def.name,
                            artId: def.artId,
                            subtitle: def.souls > 0 ? `Boss · Awards ${def.souls} Soul` : 'Basement Monster',
                            rulesText: `Reward: ${def.rewardText}\n\nCombat Preview: ${getCombatOddsText(idx)}`,
                            stats: [
                              { label: 'HP', value: `${remHp}/${def.hp}`, tone: 'hp' },
                              { label: 'Evasion', value: `${def.evasion}+`, tone: 'ev' },
                              { label: 'ATK', value: String(def.atk), tone: 'atk' },
                            ],
                          })
                        }
                      />
                    );
                  })}

                  {/* Blind Top of Monster Deck */}
                  <button
                    type="button"
                    data-testid="monster-deck-btn"
                    className={`deck-tile ${view.legal.canAttack ? 'clickable' : ''}`}
                    disabled={!view.legal.canAttack}
                    onClick={() => {
                      sfx.diceRoll();
                      send({ type: 'ATTACK_MONSTER', playerId: me.id, slotIndex: -1 });
                    }}
                  >
                    <Skull size={26} color={view.legal.canAttack ? '#f87171' : '#8a7262'} />
                    <strong style={{ fontSize: '0.82rem' }}>Attack Top Deck</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                      Reveal mystery Monster or Chest Event ({view.deckCounts.monster})
                    </span>
                  </button>
                </div>
              </div>

              {/* Treasure Shop + Treasure Deck */}
              <div>
                <div className="arena-section-label">
                  <span>
                    <ShoppingBag size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                    Shop ({view.legal.shopCost}¢{showGreedWarning ? ` · Buying drops Greed!` : ''})
                  </span>
                  <span>Deck: {view.deckCounts.treasure}</span>
                </div>
                <div className="card-slot-row">
                  {[0, 1].map((idx) => {
                    const item = view.shopSlots[idx];
                    if (!item) {
                      return (
                        <div key={idx} className="deck-tile">
                          Sold Out
                        </div>
                      );
                    }
                    const def = ITEM_MAP.get(item.defId)!;
                    return (
                      <CardView
                        key={item.uid}
                        testId={`shop-slot-${idx}`}
                        deckType="treasure"
                        title={def.name}
                        artId={def.artId}
                        badge={def.isGuppy ? 'GUPPY' : `${view.legal.shopCost}¢`}
                        playable={view.legal.canPurchase}
                        stats={def.isGuppy ? [{ label: '🐱', value: 'GUPPY', tone: 'guppy' }] : undefined}
                        bodyText={def.shortHint}
                        footerHint={
                          view.legal.canPurchase
                            ? showGreedWarning
                              ? `Buy (${me.coins}¢ → ${me.coins - view.legal.shopCost}¢)`
                              : `Buy for ${view.legal.shopCost}¢`
                            : `Need ${view.legal.shopCost}¢`
                        }
                        onClick={
                          view.legal.canPurchase
                            ? () => {
                                sfx.coin();
                                send({ type: 'PURCHASE_SHOP', playerId: me.id, slotIndex: idx });
                              }
                            : undefined
                        }
                        onInspect={() =>
                          setInspected({
                            deckType: 'treasure',
                            title: def.name,
                            artId: def.artId,
                            subtitle: `Shop Treasure · Cost ${view.legal.shopCost}¢`,
                            rulesText: def.text,
                            keywords: [def.kind.toUpperCase(), ...(def.isGuppy ? ['GUPPY PIECE'] : [])],
                          })
                        }
                      />
                    );
                  })}

                  <button
                    type="button"
                    data-testid="treasure-deck-btn"
                    className={`deck-tile ${view.legal.canPurchase ? 'clickable' : ''}`}
                    disabled={!view.legal.canPurchase}
                    onClick={() => {
                      sfx.coin();
                      send({ type: 'PURCHASE_SHOP', playerId: me.id, slotIndex: -1 });
                    }}
                  >
                    <Crown size={24} color={view.legal.canPurchase ? '#fbbf24' : '#8a7262'} />
                    <strong style={{ fontSize: '0.82rem' }}>Blind Treasure</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                      Buy top card for {view.legal.shopCost}¢ ({view.deckCounts.treasure})
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Active Player Dashboard & Fanned Loot Hand */}
          <section className="player-dashboard">
            <div className="player-action-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: '1.05rem', color: '#fff5e6' }}>
                  {me.name} <span style={{ fontSize: '0.8rem', color: '#d8be9f' }}>({myChar?.name})</span>
                </div>
                <span className="stat-pill stat-hp" style={{ fontSize: '0.8rem', padding: '3px 8px' }}>
                  <Heart size={12} /> {me.hp}/{me.maxHp}
                </span>
                <span className="stat-pill stat-atk" style={{ fontSize: '0.8rem', padding: '3px 8px' }}>
                  <Swords size={12} /> {me.effectiveAtk} ATK
                </span>
                <span className="stat-pill stat-ev" style={{ fontSize: '0.8rem', padding: '3px 8px' }}>
                  <Coins size={12} /> {me.coins}¢
                </span>
                <span className="stat-pill stat-soul" style={{ fontSize: '0.8rem', padding: '3px 8px' }}>
                  <Sparkles size={12} /> {me.totalSouls}/{view.soulTarget} Souls
                </span>
                {me.damagePrevent > 0 && (
                  <span className="stat-pill stat-soul" style={{ fontSize: '0.78rem', padding: '3px 8px' }}>
                    <Shield size={12} /> Shield {me.damagePrevent}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {view.legal.canScavenge && (
                  <button
                    type="button"
                    data-testid="scavenge-btn"
                    className="btn btn-gold btn-sm"
                    onClick={() => {
                      sfx.cardSnap();
                      send({ type: 'SCAVENGE', playerId: me.id });
                    }}
                  >
                    Scavenge (+2 Loot, -1)
                  </button>
                )}
                {view.legal.canBribe && (
                  <button
                    type="button"
                    data-testid="bribe-btn"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowBribeModal(true)}
                  >
                    <Handshake size={14} /> Bribe
                  </button>
                )}
                <button
                  type="button"
                  data-testid="full-control-btn"
                  className="btn btn-ghost btn-sm"
                  style={me.fullControl ? { borderColor: '#67e8f9', color: '#67e8f9' } : undefined}
                  onClick={() => send({ type: 'TOGGLE_FULL_CONTROL', playerId: me.id, enabled: !me.fullControl })}
                >
                  {me.fullControl ? 'Full Control: ON' : 'Smart Priority'}
                </button>
                {view.legal.canEndTurn && (
                  <button
                    type="button"
                    data-testid="end-turn-btn"
                    className="btn btn-primary"
                    onClick={() => {
                      sfx.cardSnap();
                      send({ type: 'END_TURN', playerId: me.id });
                    }}
                  >
                    End Turn
                  </button>
                )}
              </div>
            </div>

            <div className="player-mat-grid">
              {/* Character + Owned Items */}
              <div>
                <div className="arena-section-label">
                  <span>
                    Character ({me.characterTapped ? 'Loot Tap Used' : 'Tap Ready for +1 Loot'}) &amp; Items ({me.items.length})
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                  {myChar && (
                    <div style={{ flex: '0 0 118px' }}>
                      <CardView
                        testId="character-tap-btn"
                        deckType="character"
                        title={myChar.name}
                        artId={myChar.artId}
                        tapped={me.characterTapped}
                        badge={me.freeLootPlaysLeft > 0 && myTurn ? `${me.freeLootPlaysLeft} Free` : 'Tap'}
                        bodyText={me.characterTapped ? 'Recharges next turn' : 'Untapped: play an extra Loot anytime!'}
                        compact
                        onInspect={() =>
                          setInspected({
                            deckType: 'character',
                            title: myChar.name,
                            artId: myChar.artId,
                            subtitle: `Base ${myChar.hp} HP · ${myChar.atk} ATK`,
                            rulesText: `${myChar.tagline}\n\nTap your Character card on any turn to play an additional Loot card onto the Stack.`,
                          })
                        }
                      />
                    </div>
                  )}

                  {me.items.map((item) => {
                    const def = ITEM_MAP.get(item.defId);
                    if (!def) return null;
                    const usable =
                      view.legal.activatableItemUids.includes(item.uid) ||
                      view.legal.paidItemUids.includes(item.uid);
                    return (
                      <div key={item.uid} style={{ flex: '0 0 124px' }}>
                        <CardView
                          testId={`my-item-${def.id}`}
                          deckType={item.isEternal || def.eternal ? 'eternal' : 'treasure'}
                          title={def.name}
                          artId={def.artId}
                          tapped={item.tapped}
                          playable={usable}
                          counters={item.counters}
                          badge={def.isGuppy ? 'GUPPY' : item.isEternal || def.eternal ? 'ETERNAL' : def.kind.toUpperCase()}
                          bodyText={def.shortHint}
                          footerHint={usable ? 'Click to Use!' : undefined}
                          compact
                          onClick={usable ? () => handleItemClick(item) : undefined}
                          onInspect={() =>
                            setInspected({
                              deckType: item.isEternal || def.eternal ? 'eternal' : 'treasure',
                              title: def.name,
                              artId: def.artId,
                              subtitle: item.isEternal || def.eternal ? 'Eternal Starting Item' : 'Treasure Item',
                              rulesText: def.text,
                              keywords: [def.kind.toUpperCase(), ...(def.isGuppy ? ['GUPPY'] : [])],
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Private Loot Hand */}
              <div>
                <div className="arena-section-label">
                  <span>
                    Your Private Loot Hand ({me.hand?.length ?? 0}/10)
                    {myTurn && me.freeLootPlaysLeft > 0 ? ` · ${me.freeLootPlaysLeft} Free Loot Play` : ''}
                  </span>
                  <span>Deck: {view.deckCounts.loot}</span>
                </div>
                <div className="hand-scroll">
                  {(me.hand ?? []).length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--text-dim)', fontSize: '0.84rem' }}>
                      Your Loot hand is empty. Draw 1 at the start of your next turn!
                    </div>
                  ) : (
                    (me.hand ?? []).map((card, idx) => {
                      const def = LOOT_MAP.get(card.defId);
                      if (!def) return null;
                      const playable = view.legal.playableLootUids.includes(card.uid);
                      return (
                        <div key={card.uid} className="hand-card-wrap">
                          <CardView
                            testId={`hand-card-${idx}`}
                            deckType="loot"
                            title={def.name}
                            artId={def.artId}
                            playable={playable}
                            badge={def.soulValue ? '+1 SOUL' : def.category.toUpperCase()}
                            bodyText={def.shortHint}
                            footerHint={playable ? 'Click to Play' : undefined}
                            compact
                            onClick={playable ? () => handleLootClick(card) : undefined}
                            onInspect={() =>
                              setInspected({
                                deckType: 'loot',
                                title: def.name,
                                artId: def.artId,
                                subtitle: `Loot Card · ${def.category.toUpperCase()}`,
                                rulesText: def.text,
                              })
                            }
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Rail: Live LIFO Stack + Action Log */}
        <aside data-testid="stack-panel" className={`right-rail ${mobileTab !== 'stack' ? 'hide-on-mobile' : ''}`}>
          <div className="rail-panel">
            <div className="arena-section-label" style={{ marginBottom: 2 }}>
              <span>
                <Layers size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                The Stack (LIFO)
              </span>
              <span style={{ color: view.stack.length > 0 ? 'var(--soul-cyan)' : 'var(--text-dim)' }}>
                {view.stack.length > 0 ? `${view.stack.length} pending` : 'Empty'}
              </span>
            </div>

            {view.stack.length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)', padding: '8px 4px' }}>
                Stack is clear. Active player may Play Loot, Purchase Treasure, or Attack a Monster.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[...view.stack].reverse().map((s, revIdx) => {
                  const isTop = revIdx === 0;
                  const owner = view.players.find((p) => p.id === s.controllerId);
                  return (
                    <div
                      key={s.id}
                      className={`stack-item-card ${isTop ? 'top-item' : ''} ${s.fizzled ? 'fizzled' : ''}`}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                        <strong style={{ fontSize: '0.82rem' }}>{s.title}</strong>
                        {isTop && (
                          <span
                            style={{
                              fontSize: '0.62rem',
                              fontWeight: 900,
                              background: '#0891b2',
                              color: '#fff',
                              padding: '1px 6px',
                              borderRadius: 99,
                            }}
                          >
                            RESOLVES NEXT
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#d8c5b0' }}>
                        {owner?.name}: {s.description}
                        {s.rollDelta ? ` (Mod ${s.rollDelta > 0 ? '+' : ''}${s.rollDelta})` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rail-panel" style={{ flex: 1 }}>
            <div className="arena-section-label" style={{ marginBottom: 2 }}>
              <span>Basement Log</span>
              <span>Turn {view.turnNumber}</span>
            </div>
            <div className="log-feed">
              {[...view.log].reverse().map((entry) => (
                <div key={entry.id} className={`log-line tone-${entry.tone}`}>
                  <span style={{ opacity: 0.6, marginRight: 5 }}>[T{entry.turn}]</span>
                  {entry.text}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* Quick Respond Sheet (Mobile & Desktop) */}
      {showRespondSheet && (
        <div className="modal-backdrop" onClick={() => setShowRespondSheet(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>Respond to the Stack</h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem', marginTop: -4 }}>
              Choose a legal Loot card or Item ability to add on top of the Stack (resolves FIRST!).
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {me.items
                .filter((i) => view.legal.activatableItemUids.includes(i.uid) || view.legal.paidItemUids.includes(i.uid))
                .map((it) => {
                  const def = ITEM_MAP.get(it.defId)!;
                  return (
                    <button
                      key={it.uid}
                      type="button"
                      className="btn btn-gold"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => handleItemClick(it)}
                    >
                      <span>{def.name}</span>
                      <span style={{ fontSize: '0.76rem', opacity: 0.85 }}>{def.shortHint}</span>
                    </button>
                  );
                })}
              {(me.hand ?? [])
                .filter((c) => view.legal.playableLootUids.includes(c.uid))
                .map((c) => {
                  const def = LOOT_MAP.get(c.defId)!;
                  return (
                    <button
                      key={c.uid}
                      type="button"
                      className="btn btn-primary"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => handleLootClick(c)}
                    >
                      <span>{def.name}</span>
                      <span style={{ fontSize: '0.76rem', opacity: 0.9 }}>{def.shortHint}</span>
                    </button>
                  );
                })}
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setShowRespondSheet(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Target Picker Modal */}
      {targetPrompt && (
        <div className="modal-backdrop" onClick={() => setTargetPrompt(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>{targetPrompt.title}</h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.86rem' }}>Choose target / mode:</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {targetPrompt.needsTarget === 'roll_delta' && targetPrompt.defId === 'book_of_belial' && (
                <>
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={() => send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, extraParam: '+1' })}
                  >
                    Add +1 to Top Roll
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, extraParam: '-1' })}
                  >
                    Subtract -1 from Top Roll
                  </button>
                </>
              )}

              {targetPrompt.needsTarget === 'roll_delta' && targetPrompt.defId === 'godhead' && (
                <>
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={() => send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, extraParam: '6' })}
                  >
                    Set Roll to 6!
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, extraParam: '1' })}
                  >
                    Set Roll to 1!
                  </button>
                </>
              )}

              {targetPrompt.needsTarget === 'bone_mode' && (() => {
                const bone = me.items.find((i) => i.uid === targetPrompt.uid);
                const c = bone?.counters ?? 0;
                const canTap = !bone?.tapped;
                const hasRoll = view.stack.some((s) => s.type === 'combat_roll' || s.type === 'effect_roll');
                return (
                  <>
                    {canTap && (
                      <button
                        type="button"
                        className="btn btn-gold"
                        onClick={() => send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, extraParam: 'charge' })}
                      >
                        Tap: Add +1 Counter ({c} → {c + 1})
                      </button>
                    )}
                    {c >= 1 && hasRoll && (
                      <button
                        type="button"
                        className="btn btn-soul"
                        onClick={() => send({ type: 'PAY_ITEM', playerId: me.id, itemUid: targetPrompt.uid, mode: 'roll_1' })}
                      >
                        Spend 1 Counter: +1 to Roll
                      </button>
                    )}
                    {c >= 2 && view.monsterSlots.map((m) =>
                      m ? (
                        <button
                          key={m.uid}
                          type="button"
                          className="btn btn-primary"
                          onClick={() =>
                            send({ type: 'PAY_ITEM', playerId: me.id, itemUid: targetPrompt.uid, mode: 'dmg_1', targetMonsterUid: m.uid })
                          }
                        >
                          Spend 2 Counters: 1 dmg to {MONSTER_MAP.get(m.defId)?.name}
                        </button>
                      ) : null
                    )}
                    {c >= 5 && (
                      <button
                        type="button"
                        className="btn btn-soul"
                        onClick={() => send({ type: 'PAY_ITEM', playerId: me.id, itemUid: targetPrompt.uid, mode: 'soul_5' })}
                      >
                        Spend 5 Counters: ASCEND INTO +1 SOUL!
                      </button>
                    )}
                  </>
                );
              })()}

              {(targetPrompt.needsTarget === 'player' || targetPrompt.needsTarget === 'any_target') &&
                view.players.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      targetPrompt.kind === 'loot'
                        ? send({ type: 'PLAY_LOOT', playerId: me.id, cardUid: targetPrompt.uid, targetPlayerId: p.id })
                        : send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, targetPlayerId: p.id })
                    }
                  >
                    Player: {p.name} ({p.hp}/{p.maxHp} HP · {p.coins}¢)
                  </button>
                ))}

              {targetPrompt.needsTarget === 'other_player' &&
                rivals.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      targetPrompt.kind === 'loot'
                        ? send({ type: 'PLAY_LOOT', playerId: me.id, cardUid: targetPrompt.uid, targetPlayerId: p.id })
                        : send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, targetPlayerId: p.id })
                    }
                  >
                    Rival: {p.name} ({p.coins}¢ · {p.handCount} cards)
                  </button>
                ))}

              {(targetPrompt.needsTarget === 'monster' || targetPrompt.needsTarget === 'any_target') &&
                view.monsterSlots.map((m) => {
                  if (!m) return null;
                  const def = MONSTER_MAP.get(m.defId)!;
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        targetPrompt.kind === 'loot'
                          ? send({ type: 'PLAY_LOOT', playerId: me.id, cardUid: targetPrompt.uid, targetMonsterUid: m.uid })
                          : send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, targetMonsterUid: m.uid })
                      }
                    >
                      Monster: {def.name} ({def.hp - m.damage}/{def.hp} HP)
                    </button>
                  );
                })}

              {targetPrompt.needsTarget === 'item_destroy' &&
                view.players.flatMap((p) =>
                  p.items
                    .filter((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal && i.uid !== targetPrompt.uid)
                    .map((i) => (
                      <button
                        key={i.uid}
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          send({ type: 'ACTIVATE_ITEM', playerId: me.id, itemUid: targetPrompt.uid, targetItemUid: i.uid })
                        }
                      >
                        Destroy {p.name}&apos;s {ITEM_MAP.get(i.defId)?.name}
                      </button>
                    ))
                )}
            </div>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setTargetPrompt(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Mandatory Pending Choice Modal (Death Penalty, Discard, Room Swap, Cain Scry, Lilith Return) */}
      {myPendingChoice && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <h3 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>Decision Required</h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.9rem' }}>{myPendingChoice.prompt}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myPendingChoice.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`choice-opt-${opt.id}`}
                  className="btn btn-gold"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    sfx.cardSnap();
                    send({
                      type: 'RESOLVE_CHOICE',
                      playerId: me.id,
                      choiceId: myPendingChoice.id,
                      optionId: opt.id,
                    });
                  }}
                >
                  <span>{opt.label}</span>
                  {opt.sublabel && <span style={{ fontSize: '0.78rem', opacity: 0.85 }}>{opt.sublabel}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Barter / Bribe Modal */}
      {showBribeModal && (
        <div className="modal-backdrop" onClick={() => setShowBribeModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>
              <Handshake size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Offer a Table Bargain
            </h3>
            <p style={{ color: 'var(--text-dim)', fontSize: '0.84rem' }}>
              Bribes transfer coins immediately outside the stack. Promises are <strong>non-binding</strong> — classic Four Souls betrayal!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                Recipient
                <select
                  value={bribeTargetId}
                  onChange={(e) => setBribeTargetId(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: 4,
                    padding: '10px',
                    borderRadius: 8,
                    background: '#160f0c',
                    color: '#fff',
                    border: '1.5px solid #6b4e38',
                  }}
                >
                  {rivals.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.coins}¢ · {r.totalSouls} Souls)
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                Offer Amount ({Math.min(bribeCoins, me.coins)}¢ of your {me.coins}¢)
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, Math.min(8, me.coins))}
                  value={Math.min(bribeCoins, me.coins)}
                  onChange={(e) => setBribeCoins(Number(e.target.value))}
                  style={{ width: '100%', marginTop: 6 }}
                />
              </label>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['Leave this roll alone', 'Reroll this for me', 'Buff my roll (+1)', 'Shield / Save me'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`mode-pill ${bribePromise === preset ? 'active' : ''}`}
                    onClick={() => setBribePromise(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ flex: 1 }}
                  disabled={!bribeTargetId || me.coins < 1}
                  onClick={() => {
                    sfx.coin();
                    send({
                      type: 'OFFER_BRIBE',
                      playerId: me.id,
                      toPlayerId: bribeTargetId,
                      coins: Math.min(bribeCoins, me.coins),
                      promise: bribePromise,
                    });
                    setShowBribeModal(false);
                  }}
                >
                  Send {Math.min(bribeCoins, me.coins)}¢ Offer
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setShowBribeModal(false)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Victory Chronicle Modal */}
      {view.phase === 'victory' && (() => {
        const winner = view.players.find((p) => p.id === view.winnerId);
        return (
          <div className="modal-backdrop">
            <div className="modal-panel" style={{ maxWidth: 560, textAlign: 'center' }}>
              <div className="title-eyebrow">Match Complete</div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', margin: '4px 0 8px', color: 'var(--soul-cyan)' }}>
                {winner?.name ?? 'Champion'} Claims {view.soulTarget} Souls!
              </h2>
              <p style={{ color: '#e6d6c3', fontSize: '0.92rem', marginBottom: 14 }}>
                {view.winningReason}
              </p>
              {view.decisiveMoment && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(56, 189, 248, 0.12)',
                    border: '1px solid var(--soul-cyan)',
                    fontSize: '0.84rem',
                    marginBottom: 16,
                  }}
                >
                  <strong>Decisive Moment:</strong> {view.decisiveMoment}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', marginBottom: 18 }}>
                {[...view.players]
                  .sort((a, b) => b.totalSouls - a.totalSouls)
                  .map((p: PublicPlayerView) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: p.id === view.winnerId ? 'rgba(181,43,45,0.28)' : 'rgba(0,0,0,0.3)',
                        border: '1px solid #594131',
                        fontSize: '0.84rem',
                      }}
                    >
                      <div>
                        <strong>{p.name}</strong> ({CHARACTER_MAP.get(p.characterId ?? '')?.name})
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}>
                          Kills: {p.stats.monstersKilled} · Dmg: {p.stats.damageDealt} · Deaths: {p.stats.deaths} · Rolls Bent: {p.stats.rollsModified}
                        </div>
                      </div>
                      <span className="stat-pill stat-soul" style={{ fontSize: '0.86rem', padding: '4px 9px' }}>
                        {p.totalSouls} Souls
                      </span>
                    </div>
                  ))}
              </div>

              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                {isHost && (
                  <button type="button" data-testid="rematch-btn" className="btn btn-primary" onClick={onRematch}>
                    Play Again (New Draft)
                  </button>
                )}
                <button type="button" data-testid="home-btn" className="btn btn-ghost" onClick={onExit}>
                  Return to Title
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Card Zoom Inspector */}
      <CardInspectorModal card={inspected} onClose={() => setInspected(null)} />
    </div>
  );
};
