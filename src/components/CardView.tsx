import React from 'react';
import { Eye, Flame, Heart, Shield, Skull, Sparkles, Swords } from 'lucide-react';
import { CardArt } from './CardArt';
import type { CardDeckType } from '../game/types';

export interface InspectableCard {
  deckType: CardDeckType;
  title: string;
  artId: string;
  rulesText: string;
  subtitle?: string;
  stats?: { label: string; value: string; tone?: 'hp' | 'ev' | 'atk' | 'soul' | 'guppy' }[];
  keywords?: string[];
}

interface CardViewProps {
  deckType: CardDeckType;
  title: string;
  artId: string;
  bodyText: string;
  footerHint?: string;
  playable?: boolean;
  tapped?: boolean;
  inCombat?: boolean;
  stats?: { label: string; value: string; tone?: 'hp' | 'ev' | 'atk' | 'soul' | 'guppy' }[];
  badge?: string;
  counters?: number;
  testId?: string;
  onClick?: () => void;
  onInspect?: () => void;
  compact?: boolean;
}

export const CardView: React.FC<CardViewProps> = ({
  deckType,
  title,
  artId,
  bodyText,
  footerHint,
  playable,
  tapped,
  inCombat,
  stats,
  badge,
  counters,
  testId,
  onClick,
  onInspect,
  compact,
}) => {
  return (
    <div
      data-testid={testId}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      className={[
        'fs-card',
        `deck-${deckType}`,
        playable ? 'playable' : '',
        tapped ? 'tapped' : '',
        inCombat ? 'in-combat' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="fs-card-header">
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {badge && (
          <span
            style={{
              fontSize: '0.62rem',
              padding: '1px 5px',
              borderRadius: 4,
              background: 'rgba(0,0,0,0.28)',
              color: '#fff',
              flexShrink: 0,
            }}
          >
            {badge}
          </span>
        )}
      </div>

      <div className="fs-card-art">
        <CardArt artId={artId} size={compact ? 60 : 76} />
        {onInspect && (
          <button
            type="button"
            className="inspect-badge"
            title={`Inspect ${title}`}
            aria-label={`Inspect ${title}`}
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
          >
            <Eye size={12} />
          </button>
        )}
        {typeof counters === 'number' && counters > 0 && (
          <div
            style={{
              position: 'absolute',
              bottom: 4,
              left: 5,
              background: '#1e1b4b',
              color: '#e0e7ff',
              border: '1.5px solid #818cf8',
              borderRadius: 99,
              padding: '1px 7px',
              fontSize: '0.68rem',
              fontWeight: 800,
            }}
          >
            {counters} ctr
          </div>
        )}
        {tapped && (
          <div
            style={{
              position: 'absolute',
              bottom: 4,
              right: 5,
              background: 'rgba(18,12,10,0.85)',
              color: '#fca5a5',
              borderRadius: 4,
              padding: '1px 5px',
              fontSize: '0.64rem',
              fontWeight: 800,
            }}
          >
            USED ↷
          </div>
        )}
      </div>

      <div className="fs-card-body">
        {stats && stats.length > 0 && (
          <div className="fs-stat-row" style={{ flexWrap: 'wrap' }}>
            {stats.map((st, idx) => (
              <span key={idx} className={`stat-pill stat-${st.tone ?? 'ev'}`}>
                {st.tone === 'hp' && <Heart size={10} />}
                {st.tone === 'atk' && <Swords size={10} />}
                {st.tone === 'soul' && <Sparkles size={10} />}
                {st.label} {st.value}
              </span>
            ))}
          </div>
        )}
        <div style={{ fontWeight: 600, fontSize: compact ? '0.74rem' : '0.78rem', lineHeight: 1.28 }}>{bodyText}</div>
        {footerHint && (
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              color: '#7c2d12',
              borderTop: '1px dashed rgba(28,20,16,0.2)',
              paddingTop: 3,
              marginTop: 2,
            }}
          >
            {footerHint}
          </div>
        )}
      </div>
    </div>
  );
};

interface CardInspectorModalProps {
  card: InspectableCard | null;
  onClose: () => void;
}

export const CardInspectorModal: React.FC<CardInspectorModalProps> = ({ card, onClose }) => {
  if (!card) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
        <div className={`fs-card deck-${card.deckType}`} style={{ pointerEvents: 'none' }}>
          <div className="fs-card-header" style={{ padding: '10px 14px', fontSize: '1.05rem' }}>
            <span>{card.title}</span>
            <span style={{ fontSize: '0.72rem', opacity: 0.85, textTransform: 'uppercase' }}>{card.deckType}</span>
          </div>
          <div className="fs-card-art" style={{ aspectRatio: '16 / 10', padding: 14 }}>
            <CardArt artId={card.artId} size={132} />
          </div>
          <div className="fs-card-body" style={{ padding: '12px 14px', fontSize: '0.9rem', gap: 10 }}>
            {card.subtitle && <div style={{ fontWeight: 800, color: '#6b3a1c' }}>{card.subtitle}</div>}
            {card.stats && card.stats.length > 0 && (
              <div className="fs-stat-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {card.stats.map((st, idx) => (
                  <span key={idx} className={`stat-pill stat-${st.tone ?? 'ev'}`} style={{ fontSize: '0.82rem', padding: '3px 8px' }}>
                    {st.label} {st.value}
                  </span>
                ))}
              </div>
            )}
            <div style={{ lineHeight: 1.45, fontWeight: 500 }}>{card.rulesText}</div>
            {card.keywords && card.keywords.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {card.keywords.map((kw) => (
                  <span
                    key={kw}
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: 'rgba(28,20,16,0.12)',
                      padding: '2px 8px',
                      borderRadius: 99,
                    }}
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          data-testid="inspector-close-btn"
          className="btn btn-ghost"
          style={{ width: '100%', marginTop: 14 }}
          onClick={onClose}
        >
          Close Inspector
        </button>
      </div>
    </div>
  );
};

export const Icons = { Flame, Heart, Shield, Skull, Sparkles, Swords };
