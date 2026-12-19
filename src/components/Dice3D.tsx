import React from 'react';

interface Dice3DProps {
  value: number;
  finalValue?: number;
  outcome?: 'pending' | 'hit' | 'miss' | 'effect';
  label?: string;
  rollingKey?: string;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]],
};

export const Dice3D: React.FC<Dice3DProps> = ({ value, finalValue, outcome = 'pending', label, rollingKey }) => {
  const clamped = Math.max(1, Math.min(6, Math.round(finalValue ?? value)));
  const pips = PIP_POSITIONS[clamped] || PIP_POSITIONS[1];

  const bg =
    outcome === 'hit'
      ? '#15803d'
      : outcome === 'miss'
      ? '#991b1b'
      : outcome === 'pending'
      ? '#b45309'
      : '#3b82f6';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div
        key={rollingKey}
        className="dice-tumble"
        style={{
          width: 48,
          height: 48,
          borderRadius: 11,
          background: `linear-gradient(145deg, ${bg} 0%, #1a0f0c 135%)`,
          border: '2.5px solid #120b09',
          boxShadow:
            outcome === 'pending'
              ? '0 0 0 2px #fbbf24, 0 6px 16px rgba(251,191,36,0.4)'
              : '0 4px 10px rgba(0,0,0,0.45)',
          flexShrink: 0,
        }}
      >
        <svg viewBox="0 0 100 100" width="100%" height="100%" aria-label={`Die rolled ${clamped}`}>
          {pips.map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="9.5" fill="#fff7ed" />
          ))}
        </svg>
      </div>
      {label && (
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#fff4e6' }}>{label}</div>
          {outcome === 'pending' && (
            <div style={{ fontSize: '0.72rem', color: '#67e8f9', fontWeight: 700 }}>
              Die is on the Stack — damage hasn&apos;t landed yet!
            </div>
          )}
        </div>
      )}
    </div>
  );
};
