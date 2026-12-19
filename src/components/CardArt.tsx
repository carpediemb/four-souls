import React from 'react';

interface CardArtProps {
  artId: string;
  size?: number;
}

/**
 * Hand-inked grimdark SVG illustrations inspired by Edmund McMillen's tabletop card art.
 * Uses thick sketchy ink strokes (#1b120e), warm parchment tones, tears, blood crimson, and ethereal soul cyan.
 */
export const CardArt: React.FC<CardArtProps> = ({ artId, size = 76 }) => {
  const s = { width: size, height: Math.round(size * 0.72) };

  // Characters
  if (artId.startsWith('char_')) {
    const isLost = artId === 'char_lost';
    const isBlue = artId === 'char_blue_baby';
    const isAzazel = artId === 'char_azazel';
    const isForgotten = artId === 'char_forgotten';
    const isJudas = artId === 'char_judas';
    const isCain = artId === 'char_cain';
    const isMaggy = artId === 'char_maggy';
    const isSamson = artId === 'char_samson';
    const isLilith = artId === 'char_lilith';
    const isLaz = artId === 'char_lazarus';
    const isEden = artId === 'char_eden';

    const skin = isLost
      ? '#dff8ff'
      : isBlue
      ? '#8fb6cf'
      : isAzazel
      ? '#4a3d42'
      : isForgotten
      ? '#ede6d8'
      : isLilith
      ? '#5b4448'
      : '#f2c8b8';

    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        {/* Background halo / ink shadow */}
        <ellipse cx="60" cy="76" rx="28" ry="6" fill="rgba(20,12,9,0.22)" />
        {isLost && <circle cx="60" cy="40" r="34" fill="rgba(103,232,249,0.24)" />}
        {/* Azazel wings */}
        {isAzazel && (
          <path d="M32 54 L10 34 L18 58 L30 62 Z M88 54 L110 34 L102 58 L90 62 Z" fill="#23191c" stroke="#140c0a" strokeWidth="3" />
        )}
        {/* Body */}
        {isLost ? (
          <path d="M44 52 C44 68 50 75 60 72 C70 75 76 68 76 52 Z" fill={skin} stroke="#1a120f" strokeWidth="3" />
        ) : (
          <rect x="47" y="54" width="26" height="20" rx="8" fill={skin} stroke="#1a120f" strokeWidth="3" />
        )}
        {/* Head */}
        <ellipse cx="60" cy="36" rx="26" ry="22" fill={skin} stroke="#1a120f" strokeWidth="3.2" />
        {/* Hair / Hats / Horns */}
        {isJudas && (
          <path d="M45 17 L50 4 L70 4 L75 17 Z" fill="#9e1c20" stroke="#1a120f" strokeWidth="3" />
        )}
        {isMaggy && (
          <path d="M34 32 C34 12 86 12 86 32 C76 22 44 22 34 32 Z" fill="#e5b842" stroke="#1a120f" strokeWidth="3" />
        )}
        {isSamson && (
          <>
            <path d="M34 28 C38 11 82 11 86 28" fill="#47281e" stroke="#1a120f" strokeWidth="3" />
            <rect x="35" y="21" width="50" height="6" rx="2" fill="#b91c1c" stroke="#1a120f" strokeWidth="2.2" />
          </>
        )}
        {isLaz && (
          <path d="M35 28 C40 10 80 10 85 28 C74 20 46 20 35 28 Z" fill="#c2592c" stroke="#1a120f" strokeWidth="3" />
        )}
        {isEden && (
          <path d="M38 22 L46 6 L56 17 L66 5 L76 18 L84 10 L82 24 Z" fill="#d9d2c5" stroke="#1a120f" strokeWidth="2.8" />
        )}
        {(isAzazel || isLilith) && (
          <path d="M42 18 L34 6 L49 14 Z M78 18 L86 6 L71 14 Z" fill="#23191c" stroke="#1a120f" strokeWidth="2.5" />
        )}
        {/* Eyes & Tears */}
        {isBlue ? (
          <>
            <path d="M45 32 L53 40 M53 32 L45 40 M67 32 L75 40 M75 32 L67 40" stroke="#1a120f" strokeWidth="3.2" strokeLinecap="round" />
          </>
        ) : isLilith ? (
          <rect x="36" y="30" width="48" height="10" rx="2" fill="#8b1e24" stroke="#1a120f" strokeWidth="2.5" />
        ) : (
          <>
            {/* Tears */}
            {!isForgotten && (
              <>
                <rect x="46" y="39" width="7" height="16" rx="3" fill="#67e8f9" opacity="0.85" />
                <rect x="67" y="39" width="7" height="16" rx="3" fill="#67e8f9" opacity="0.85" />
              </>
            )}
            <circle cx="49.5" cy="36" r="5.2" fill="#1a120f" />
            <circle cx="70.5" cy="36" r="5.2" fill="#1a120f" />
            {!isForgotten && (
              <>
                <circle cx="48" cy="34.5" r="1.8" fill="#fff" />
                <circle cx="69" cy="34.5" r="1.8" fill="#fff" />
              </>
            )}
          </>
        )}
        {isCain && (
          <>
            <line x1="36" y1="28" x2="84" y2="41" stroke="#1a120f" strokeWidth="2.6" />
            <circle cx="70.5" cy="36" r="6.5" fill="#1a120f" />
          </>
        )}
        {isForgotten && (
          <path d="M55 15 L60 24 L65 18" fill="none" stroke="#1a120f" strokeWidth="2.4" />
        )}
        {/* Mouth */}
        <path d="M54 47 Q60 43 66 47" fill="none" stroke="#1a120f" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }

  // Bosses & Monsters
  if (artId.startsWith('boss_') || artId.startsWith('mon_') || artId.startsWith('evt_')) {
    const isSatan = artId === 'boss_satan';
    const isHeart = artId === 'boss_moms_heart';
    const isDelirium = artId === 'boss_delirium';
    const isFly = artId.includes('fly') || artId === 'boss_duke' || artId === 'mon_pooter';
    const isEvent = artId.startsWith('evt_');

    if (isEvent) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <rect x="28" y="24" width="64" height="44" rx="8" fill={artId === 'evt_bombs' ? '#2c2528' : '#d99a26'} stroke="#140c0a" strokeWidth="3.5" />
          <path d="M28 42 H92" stroke="#140c0a" strokeWidth="3.5" />
          <rect x="53" y="35" width="14" height="16" rx="3" fill="#fef08a" stroke="#140c0a" strokeWidth="2.8" />
          <circle cx="60" cy="43" r="3" fill="#140c0a" />
        </svg>
      );
    }

    if (isHeart) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <path d="M60 76 C30 58 22 36 34 22 C44 10 56 18 60 28 C64 18 76 10 86 22 C98 36 90 58 60 76 Z" fill="#b91c1c" stroke="#140c0a" strokeWidth="3.5" />
          <path d="M46 28 C52 38 48 52 58 62 M74 30 C68 42 74 50 64 64" stroke="#fca5a5" strokeWidth="2.6" fill="none" />
          <circle cx="50" cy="39" r="4" fill="#140c0a" />
          <circle cx="70" cy="39" r="4" fill="#140c0a" />
        </svg>
      );
    }

    if (isSatan) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <path d="M36 28 C20 12 24 4 42 16 M84 28 C100 12 96 4 78 16" fill="#3a1c1e" stroke="#140c0a" strokeWidth="3.5" />
          <path d="M36 26 L60 74 L84 26 Q60 16 36 26 Z" fill="#52252a" stroke="#140c0a" strokeWidth="3.5" />
          <polygon points="48,36 56,40 48,43" fill="#ef4444" />
          <polygon points="72,36 64,40 72,43" fill="#ef4444" />
          <path d="M54 24 L60 14 L66 24" fill="none" stroke="#f87171" strokeWidth="2.6" />
        </svg>
      );
    }

    if (isDelirium) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <path d="M26 56 C22 24 42 10 60 12 C84 10 96 30 92 56 C88 74 74 68 68 76 C58 68 46 78 36 70 C28 66 28 62 26 56 Z" fill="#f3f4f6" stroke="#140c0a" strokeWidth="3.5" />
          <circle cx="48" cy="36" r="5" fill="#140c0a" />
          <circle cx="72" cy="38" r="6" fill="#140c0a" />
          <path d="M44 54 Q60 66 76 52" fill="#140c0a" />
          <circle cx="51" cy="35" r="1.5" fill="#fef08a" />
          <circle cx="71" cy="37" r="1.8" fill="#fef08a" />
        </svg>
      );
    }

    const isHorseman = artId === 'boss_horseman' || artId === 'boss_death';
    const isSpider = artId === 'mon_spider' || artId === 'mon_trite';
    const isGaper = artId === 'mon_gaper';

    if (isHorseman) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <path d="M22 68 Q60 44 98 68" fill="#3a2923" stroke="#140c0a" strokeWidth="3.2" />
          <ellipse cx="60" cy="36" rx="22" ry="20" fill="#e5dfd3" stroke="#140c0a" strokeWidth="3.2" />
          <path d="M40 24 L50 10 L60 22 L70 10 L80 24 Z" fill="#b45309" stroke="#140c0a" strokeWidth="2.5" />
          <circle cx="51" cy="36" r="5" fill="#140c0a" />
          <circle cx="69" cy="36" r="5" fill="#140c0a" />
          <circle cx="51" cy="36" r="2" fill="#fbbf24" />
          <circle cx="69" cy="36" r="2" fill="#fbbf24" />
          <path d="M51 49 H69 M55 46 V52 M60 46 V52 M65 46 V52" stroke="#140c0a" strokeWidth="2.4" />
          <path d="M84 14 C104 20 102 44 88 52" fill="none" stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    }

    if (isSpider) {
      return (
        <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
          <path d="M36 46 L16 32 M34 52 L14 54 M38 58 L20 72 M84 46 L104 32 M86 52 L106 54 M82 58 L100 72" stroke="#140c0a" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="60" cy="49" rx="24" ry="19" fill="#231c21" stroke="#140c0a" strokeWidth="3.2" />
          <circle cx="50" cy="46" r="3.8" fill="#ef4444" />
          <circle cx="60" cy="42" r="4.5" fill="#ef4444" />
          <circle cx="70" cy="46" r="3.8" fill="#ef4444" />
        </svg>
      );
    }

    const bodyFill = artId.startsWith('boss_') ? '#d99a8b' : isFly ? '#2b272c' : isGaper ? '#e6bfb0' : '#c78c7a';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        {isFly && (
          <>
            <ellipse cx="32" cy="32" rx="18" ry="10" transform="rotate(-24 32 32)" fill="rgba(220,235,250,0.75)" stroke="#140c0a" strokeWidth="2.5" />
            <ellipse cx="88" cy="32" rx="18" ry="10" transform="rotate(24 88 32)" fill="rgba(220,235,250,0.75)" stroke="#140c0a" strokeWidth="2.5" />
          </>
        )}
        <ellipse cx="60" cy="48" rx="30" ry="26" fill={bodyFill} stroke="#140c0a" strokeWidth="3.5" />
        {isGaper && (
          <>
            <rect x="44" y="42" width="7" height="16" rx="3" fill="#b91c1c" opacity="0.82" />
            <rect x="69" y="42" width="7" height="16" rx="3" fill="#b91c1c" opacity="0.82" />
          </>
        )}
        <circle cx="48" cy="40" r="5.5" fill="#140c0a" />
        <circle cx="72" cy="40" r="5.5" fill="#140c0a" />
        <circle cx="48" cy="40" r="2" fill="#ef4444" />
        <circle cx="72" cy="40" r="2" fill="#ef4444" />
        <path d="M40 54 Q60 72 80 54 Q60 60 40 54 Z" fill="#5e1114" stroke="#140c0a" strokeWidth="2.6" />
        <path d="M48 56 L51 62 M58 58 L60 64 M68 56 L66 62" stroke="#fff7ed" strokeWidth="2.4" />
      </svg>
    );
  }

  // Souls
  if (artId.startsWith('soul_') || artId === 'loot_lost_soul') {
    const tint = artId === 'soul_greed' ? '#fde047' : artId === 'soul_guppy' ? '#c084fc' : '#67e8f9';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <circle cx="60" cy="43" r="34" fill={tint} opacity="0.22" />
        <path d="M60 12 C78 12 88 26 88 44 C88 58 78 65 73 75 C67 69 64 70 60 76 C56 70 53 69 47 75 C42 65 32 58 32 44 C32 26 42 12 60 12 Z" fill={tint} stroke="#111827" strokeWidth="3.2" />
        <circle cx="50" cy="40" r="4.5" fill="#111827" />
        <circle cx="70" cy="40" r="4.5" fill="#111827" />
      </svg>
    );
  }

  // Rooms
  if (artId.startsWith('room_')) {
    const glow =
      artId === 'room_devil'
        ? '#ef4444'
        : artId === 'room_angel'
        ? '#67e8f9'
        : artId === 'room_treasure'
        ? '#fbbf24'
        : '#a78bfa';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <rect x="20" y="14" width="80" height="58" rx="6" fill="#23192c" stroke="#120c18" strokeWidth="3" />
        <path d="M44 72 V38 C44 26 76 26 76 38 V72 Z" fill={glow} opacity="0.28" stroke={glow} strokeWidth="2.5" />
        <circle cx="60" cy="46" r="10" fill={glow} />
      </svg>
    );
  }

  // Coins & Loot
  if (artId.includes('penny') || artId.includes('cents') || artId.includes('nickel') || artId.includes('dime') || artId === 'loot_diamonds') {
    const coinFill = artId.includes('nickel') || artId.includes('dime') ? '#cbd5e1' : '#f59e0b';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <circle cx="60" cy="43" r="28" fill={coinFill} stroke="#1a120f" strokeWidth="3.5" />
        <circle cx="60" cy="43" r="20" fill="none" stroke="#1a120f" strokeWidth="2" strokeDasharray="4 3" />
        <text x="60" y="51" textAnchor="middle" fontSize="24" fontWeight="900" fill="#1a120f">¢</text>
      </svg>
    );
  }

  if (artId.includes('pill')) {
    const c1 = artId.includes('red') ? '#dc2626' : '#2563eb';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <g transform="rotate(-24 60 43)">
          <rect x="26" y="29" width="68" height="28" rx="14" fill="#f8fafc" stroke="#140c0a" strokeWidth="3.5" />
          <path d="M60 29 H80 A14 14 0 0 1 80 57 H60 Z" fill={c1} stroke="#140c0a" strokeWidth="3.2" />
        </g>
      </svg>
    );
  }

  if (artId === 'loot_butter_bean') {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M36 52 C28 32 48 16 70 22 C88 28 92 48 76 62 C62 72 44 68 36 52 Z" fill="#fef08a" stroke="#140c0a" strokeWidth="3.5" />
        <path d="M48 40 Q60 32 68 42" fill="none" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
        <circle cx="88" cy="24" r="7" fill="#bef264" opacity="0.85" />
        <circle cx="96" cy="36" r="5" fill="#bef264" opacity="0.7" />
      </svg>
    );
  }

  if (artId === 'item_lord_pit' || artId === 'item_brimstone') {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M54 44 L16 20 L24 54 L46 60 Z M66 44 L104 20 L96 54 L74 60 Z" fill="#2c191d" stroke="#140c0a" strokeWidth="3.2" />
        <circle cx="60" cy="44" r="16" fill="#991b1b" stroke="#140c0a" strokeWidth="3.2" />
        <path d="M52 38 L60 52 L68 38" fill="none" stroke="#fde047" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (artId === 'item_dark_bum') {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <ellipse cx="60" cy="44" rx="24" ry="22" fill="#3b2d38" stroke="#140c0a" strokeWidth="3.5" />
        <circle cx="51" cy="40" r="4.5" fill="#ef4444" />
        <circle cx="69" cy="40" r="4.5" fill="#ef4444" />
        <path d="M50 54 Q60 60 70 54" fill="none" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (artId.includes('battery')) {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <rect x="38" y="20" width="44" height="52" rx="6" fill="#334155" stroke="#140c0a" strokeWidth="3.5" />
        <rect x="48" y="12" width="24" height="8" rx="2" fill="#94a3b8" stroke="#140c0a" strokeWidth="2.8" />
        <polygon points="62,28 48,48 59,48 56,64 72,43 61,43" fill="#fde047" stroke="#140c0a" strokeWidth="2" />
      </svg>
    );
  }

  if (artId === 'loot_credit') {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <rect x="20" y="22" width="80" height="46" rx="8" fill="#1e3a8a" stroke="#140c0a" strokeWidth="3.5" />
        <rect x="20" y="32" width="80" height="10" fill="#0f172a" />
        <rect x="30" y="48" width="18" height="10" rx="2" fill="#fbbf24" />
      </svg>
    );
  }

  if (artId.includes('knife') || artId.includes('razor') || artId.includes('blood')) {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M26 64 L54 44 L86 16 C92 28 84 46 62 56 L36 70 Z" fill="#cbd5e1" stroke="#140c0a" strokeWidth="3.2" />
        <path d="M72 28 C78 32 76 42 66 48" stroke="#dc2626" strokeWidth="4" fill="none" strokeLinecap="round" />
        <rect x="22" y="58" width="18" height="10" rx="3" transform="rotate(-30 31 63)" fill="#5c3621" stroke="#140c0a" strokeWidth="2.8" />
      </svg>
    );
  }

  if (artId.includes('bomb') || artId === 'item_mr_boom') {
    const fill = artId.includes('gold') ? '#eab308' : '#2c2529';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M68 24 C74 12 86 12 90 18" fill="none" stroke="#78350f" strokeWidth="3.5" />
        <circle cx="91" cy="18" r="6" fill="#f97316" />
        <circle cx="56" cy="49" r="25" fill={fill} stroke="#140c0a" strokeWidth="3.5" />
        <circle cx="47" cy="40" r="5" fill="rgba(255,255,255,0.28)" />
      </svg>
    );
  }

  if (artId.includes('d6') || artId.includes('dice') || artId.includes('d20')) {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <rect x="34" y="16" width="52" height="52" rx="10" fill="#b91c1c" stroke="#140c0a" strokeWidth="3.5" />
        <circle cx="47" cy="30" r="4.5" fill="#fff8eb" />
        <circle cx="73" cy="30" r="4.5" fill="#fff8eb" />
        <circle cx="60" cy="42" r="4.5" fill="#fff8eb" />
        <circle cx="47" cy="54" r="4.5" fill="#fff8eb" />
        <circle cx="73" cy="54" r="4.5" fill="#fff8eb" />
      </svg>
    );
  }

  if (artId.includes('guppy')) {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <polygon points="36,34 40,12 56,28" fill="#1e1b24" stroke="#110c0a" strokeWidth="3" />
        <polygon points="84,34 80,12 64,28" fill="#1e1b24" stroke="#110c0a" strokeWidth="3" />
        <ellipse cx="60" cy="48" rx="26" ry="22" fill="#1e1b24" stroke="#110c0a" strokeWidth="3.2" />
        <circle cx="50" cy="45" r="4.5" fill="#fde047" />
        <circle cx="70" cy="45" r="4.5" fill="#fde047" />
        <path d="M56 54 L60 58 L64 54" fill="none" stroke="#f9a8d4" strokeWidth="2.5" />
      </svg>
    );
  }

  if (artId.includes('heart') || artId.includes('mantle')) {
    const fill = artId.includes('soul') || artId.includes('mantle') ? '#38bdf8' : '#dc2626';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M60 72 C32 54 24 34 36 22 C46 12 56 20 60 28 C64 20 74 12 84 22 C96 34 88 54 60 72 Z" fill={fill} stroke="#140c0a" strokeWidth="3.5" />
        <path d="M44 29 C40 34 42 40 46 42" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      </svg>
    );
  }

  if (artId.includes('bone')) {
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <path d="M36 56 L78 24" stroke="#f3ede0" strokeWidth="14" strokeLinecap="round" />
        <circle cx="32" cy="52" r="8" fill="#f3ede0" stroke="#1a120f" strokeWidth="3" />
        <circle cx="40" cy="61" r="8" fill="#f3ede0" stroke="#1a120f" strokeWidth="3" />
        <circle cx="74" cy="20" r="8" fill="#f3ede0" stroke="#1a120f" strokeWidth="3" />
        <circle cx="83" cy="29" r="8" fill="#f3ede0" stroke="#1a120f" strokeWidth="3" />
        <path d="M38 54 L76 26" stroke="#1a120f" strokeWidth="2.5" strokeDasharray="3 5" />
      </svg>
    );
  }

  if (artId.includes('book') || artId.includes('belial') || artId.includes('tarot') || artId.includes('rune')) {
    const bookFill = artId.includes('belial') ? '#7f1d1d' : artId.includes('tarot') ? '#312e81' : '#5b3a29';
    return (
      <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
        <rect x="34" y="14" width="52" height="58" rx="6" fill={bookFill} stroke="#140c0a" strokeWidth="3.5" />
        <line x1="44" y1="15" x2="44" y2="71" stroke="#140c0a" strokeWidth="2.5" />
        <polygon points="64,28 74,44 64,58 54,44" fill="#fbbf24" stroke="#140c0a" strokeWidth="2" />
      </svg>
    );
  }

  // Generic Iconic Relic / Treasure Chest Emblem
  return (
    <svg viewBox="0 0 120 86" style={s} aria-hidden="true">
      <polygon points="60,12 92,34 80,72 40,72 28,34" fill="#d97706" stroke="#140c0a" strokeWidth="3.5" />
      <circle cx="60" cy="44" r="14" fill="#fef3c7" stroke="#140c0a" strokeWidth="3" />
      <circle cx="60" cy="44" r="5" fill="#b91c1c" />
    </svg>
  );
};
