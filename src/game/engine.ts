import {
  BONUS_SOULS,
  CHARACTERS,
  CHARACTER_MAP,
  ITEM_MAP,
  LOOT_CARDS,
  LOOT_MAP,
  MONSTERS,
  MONSTER_MAP,
  ROOMS,
  ROOM_MAP,
  TREASURE_ITEMS,
} from './cards';
import type {
  ActiveMonster,
  BotPersonality,
  CardInstance,
  ClientMatchView,
  GameAction,
  GameMode,
  ItemDef,
  LegalActionSummary,
  LogEntry,
  LootDef,
  MatchState,
  PlayerState,
  PublicPlayerView,
  StackItem,
} from './types';

// Deterministic PRNG (Mulberry32 step)
export function nextRand(state: MatchState): number {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollD6(state: MatchState): number {
  return Math.floor(nextRand(state) * 6) + 1;
}

function shuffle<T>(state: MatchState, arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(state) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function allocUid(state: MatchState, prefix: string): string {
  state.nextUid += 1;
  return `${prefix}_${state.nextUid}`;
}

export function addLog(
  state: MatchState,
  text: string,
  tone: LogEntry['tone'] = 'info'
): void {
  state.nextLogId += 1;
  state.log.push({ id: state.nextLogId, turn: state.turnNumber, text, tone });
  if (state.log.length > 80) {
    state.log = state.log.slice(-80);
  }
}

export function getPlayer(state: MatchState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function getTotalSouls(player: PlayerState): number {
  return player.souls.reduce((acc, s) => acc + s.value, 0);
}

export function getGuppyCount(player: PlayerState): number {
  return player.items.filter((i) => ITEM_MAP.get(i.defId)?.isGuppy).length;
}

export function getEffectiveMaxHp(player: PlayerState): number {
  const char = player.characterId ? CHARACTER_MAP.get(player.characterId) : null;
  let maxHp = char ? char.hp : 2;
  for (const item of player.items) {
    const def = ITEM_MAP.get(item.defId);
    if (def?.hpBonus) maxHp += def.hpBonus;
  }
  return Math.max(1, maxHp);
}

export function getEffectiveAtk(state: MatchState, player: PlayerState): number {
  let atk = player.baseAtk + player.tempAtkMod;
  for (const item of player.items) {
    const def = ITEM_MAP.get(item.defId);
    if (def?.atkBonus) atk += def.atkBonus;
    if (def?.id === 'polyphemus' && state.combat?.attackerId === player.id && state.combat.rollsMade === 0) {
      atk += 1; // +1 base + +1 extra on first strike = +2 ATK!
    }
  }
  if (state.activeRoomId === 'room_devil') {
    atk += 1;
  }
  return Math.max(1, atk);
}

export function getPassiveRollBonus(state: MatchState, player: PlayerState, isCombat: boolean): number {
  let bonus = player.tempRollMod;
  for (const item of player.items) {
    const def = ITEM_MAP.get(item.defId);
    if (def?.rollBonus) bonus += def.rollBonus;
  }
  if (isCombat && state.activeRoomId === 'room_dice') {
    bonus += 1;
  }
  return bonus;
}

export function getShopCost(state: MatchState, player: PlayerState): number {
  let cost = 10;
  for (const item of player.items) {
    const def = ITEM_MAP.get(item.defId);
    if (def?.shopDiscount) cost -= def.shopDiscount;
  }
  if (state.activeRoomId === 'room_treasure') {
    cost -= 2;
  }
  return Math.max(1, cost);
}

export function hasItem(player: PlayerState, defId: string): boolean {
  return player.items.some((i) => i.defId === defId);
}

function drawLootCard(state: MatchState): CardInstance | null {
  if (state.lootDeck.length === 0) {
    if (state.lootDiscard.length === 0) return null;
    state.lootDeck = shuffle(state, state.lootDiscard);
    state.lootDiscard = [];
    addLog(state, 'Loot discard reshuffled into Loot deck.', 'info');
  }
  return state.lootDeck.pop() ?? null;
}

export function lootCards(state: MatchState, player: PlayerState, count: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < count; i++) {
    const c = drawLootCard(state);
    if (c) {
      player.hand.push(c);
      drawn.push(c);
    }
  }
  return drawn;
}

function drawTreasureCard(state: MatchState): CardInstance | null {
  if (state.treasureDeck.length === 0) {
    if (state.treasureDiscard.length === 0) return null;
    state.treasureDeck = shuffle(state, state.treasureDiscard);
    state.treasureDiscard = [];
    addLog(state, 'Treasure discard reshuffled.', 'info');
  }
  return state.treasureDeck.pop() ?? null;
}

export function grantTreasure(state: MatchState, player: PlayerState, card?: CardInstance | null): CardInstance | null {
  const picked = card ?? drawTreasureCard(state);
  if (!picked) return null;
  const def = ITEM_MAP.get(picked.defId);
  if (def?.id === 'dead_cat') {
    picked.counters = 3;
  } else if (def?.id === 'tech_x' || def?.id === 'the_bone') {
    picked.counters = picked.counters ?? 0;
  }
  picked.tapped = false;
  player.items.push(picked);
  const newMax = getEffectiveMaxHp(player);
  if (newMax > player.maxHp) {
    player.hp += newMax - player.maxHp;
    player.maxHp = newMax;
  }
  addLog(state, `${player.name} gained Treasure: ${def?.name ?? picked.defId}!`, 'info');
  return picked;
}

function refillShopSlot(state: MatchState, idx: number): void {
  if (!state.shopSlots[idx]) {
    state.shopSlots[idx] = drawTreasureCard(state);
  }
}

function drawMonsterCard(state: MatchState): CardInstance | null {
  if (state.monsterDeck.length === 0) {
    if (state.monsterDiscard.length === 0) return null;
    state.monsterDeck = shuffle(state, state.monsterDiscard);
    state.monsterDiscard = [];
    addLog(state, 'Monster discard reshuffled.', 'info');
  }
  return state.monsterDeck.pop() ?? null;
}

function createActiveMonster(card: CardInstance): ActiveMonster {
  return {
    uid: card.uid,
    defId: card.defId,
    damage: 0,
    atkMod: 0,
    evasionMod: 0,
  };
}

function resolveMonsterEvent(state: MatchState, activePlayer: PlayerState, card: CardInstance): void {
  const def = MONSTER_MAP.get(card.defId);
  state.monsterDiscard.push(card);
  if (!def) return;
  addLog(state, `EVENT REVEALED: ${def.name} — ${def.rewardText}`, 'room');
  if (def.special === 'event_troll_bombs') {
    dealDamageToPlayer(state, activePlayer, 1, 'Troll Bombs!');
    if (def.rewardCoins) activePlayer.coins += def.rewardCoins;
  } else {
    if (def.rewardCoins) activePlayer.coins += def.rewardCoins;
    if (def.rewardLoot) lootCards(state, activePlayer, def.rewardLoot);
    if (def.rewardTreasures) {
      for (let i = 0; i < def.rewardTreasures; i++) {
        grantTreasure(state, activePlayer);
      }
    }
  }
}

function refillMonsterSlot(state: MatchState, idx: number): void {
  const activePlayer = state.players[state.activePlayerIndex];
  let guard = 0;
  while (!state.monsterSlots[idx] && guard < 6) {
    guard += 1;
    const card = drawMonsterCard(state);
    if (!card) break;
    const def = MONSTER_MAP.get(card.defId);
    if (def?.tier === 'event') {
      resolveMonsterEvent(state, activePlayer, card);
      continue;
    }
    state.monsterSlots[idx] = createActiveMonster(card);
  }
}

export interface CreateMatchOptions {
  players: { id: string; name: string; isBot: boolean; personality?: BotPersonality }[];
  mode: GameMode;
  seed?: number;
}

export function createMatch(opts: CreateMatchOptions): MatchState {
  const seed = opts.seed ?? Math.floor(Math.random() * 1_000_000_000);
  const state: MatchState = {
    version: 1,
    seed,
    mode: opts.mode,
    soulTarget: opts.mode === 'blitz' ? 3 : 4,
    phase: 'draft',
    turnNumber: 1,
    activePlayerIndex: 0,
    monsterDiedThisTurn: false,
    players: [],
    lootDeck: [],
    lootDiscard: [],
    treasureDeck: [],
    treasureDiscard: [],
    monsterDeck: [],
    monsterDiscard: [],
    roomDeck: [],
    roomDiscard: [],
    shopSlots: [null, null],
    monsterSlots: [null, null],
    activeRoomId: null,
    bonusSouls: {
      soul_of_greed: { claimedBy: null },
      soul_of_gluttony: { claimedBy: null },
      soul_of_guppy: { claimedBy: null },
    },
    combat: null,
    stack: [],
    priorityOrder: [],
    priorityIndex: 0,
    priorityPassedIds: [],
    pendingChoice: null,
    bribes: [],
    winnerId: null,
    winningReason: null,
    decisiveMoment: null,
    log: [],
    nextLogId: 0,
    nextUid: 100,
  };

  // Build Loot Deck
  const rawLoot: CardInstance[] = [];
  for (const def of LOOT_CARDS) {
    for (let i = 0; i < def.copies; i++) {
      rawLoot.push({ uid: allocUid(state, 'loot'), defId: def.id });
    }
  }
  state.lootDeck = shuffle(state, rawLoot);

  // Build Treasure Deck
  const rawTreasures: CardInstance[] = TREASURE_ITEMS.map((def) => ({
    uid: allocUid(state, 'tr'),
    defId: def.id,
    tapped: false,
    counters: def.id === 'dead_cat' ? 3 : 0,
  }));
  state.treasureDeck = shuffle(state, rawTreasures);

  // Build Monster Deck with Foothold + Prize Opening!
  const basics = shuffle(
    state,
    MONSTERS.filter((m) => m.tier === 'basic').map((m) => ({
      uid: allocUid(state, 'mon'),
      defId: m.id,
    }))
  );
  const mids = shuffle(
    state,
    MONSTERS.filter((m) => m.tier === 'mid').map((m) => ({
      uid: allocUid(state, 'mon'),
      defId: m.id,
    }))
  );
  const starterBossIds = new Set(['monstro', 'larry_jr', 'duke_of_flies', 'pin', 'chub', 'peep', 'famine', 'mega_fatty']);
  const easyBosses = shuffle(
    state,
    MONSTERS.filter((m) => m.tier === 'boss' && starterBossIds.has(m.id)).map((m) => ({
      uid: allocUid(state, 'mon'),
      defId: m.id,
    }))
  );
  const hardBosses = shuffle(
    state,
    MONSTERS.filter((m) => (m.tier === 'boss' && !starterBossIds.has(m.id)) || m.tier === 'megaboss').map((m) => ({
      uid: allocUid(state, 'mon'),
      defId: m.id,
    }))
  );
  const events = shuffle(
    state,
    MONSTERS.filter((m) => m.tier === 'event').map((m) => ({
      uid: allocUid(state, 'mon'),
      defId: m.id,
    }))
  );

  // Slot 0 = guaranteed approachable Foothold basic monster
  const slot0Card = basics.pop()!;
  // Slot 1 = guaranteed attainable 1-Soul Boss prize
  const slot1Card = easyBosses.pop()!;
  state.monsterSlots = [createActiveMonster(slot0Card), createActiveMonster(slot1Card)];

  if (opts.mode === 'blitz') {
    // Balanced Blitz packets: early draws avoid mega-boss lockouts & droughts
    const poolNonBoss = shuffle(state, [...basics, ...mids, ...events]);
    const poolOneSoul = shuffle(state, [...easyBosses, ...hardBosses.filter((c) => MONSTER_MAP.get(c.defId)?.tier !== 'megaboss')]);
    const megas = hardBosses.filter((c) => MONSTER_MAP.get(c.defId)?.tier === 'megaboss');
    const rest = shuffle(state, [...poolNonBoss.slice(4), ...poolOneSoul.slice(4), ...megas]);
    const packet1 = shuffle(state, [
      ...poolNonBoss.slice(0, 2),
      ...poolOneSoul.slice(0, 2),
    ]);
    const packet2 = shuffle(state, [
      ...poolNonBoss.slice(2, 4),
      ...poolOneSoul.slice(2, 4),
    ]);
    // pop() draws from the END of array, so put packet1 at the end!
    state.monsterDeck = [...rest, ...packet2, ...packet1];
  } else {
    // Classic: put 2 basics near top so turn 1-2 feels dynamic, rest fully shuffled
    const earlyBasics = basics.splice(0, 2);
    const rest = shuffle(state, [...basics, ...mids, ...easyBosses, ...hardBosses, ...events]);
    state.monsterDeck = [...rest, ...earlyBasics];
  }

  // Build Room Deck (Requiem)
  state.roomDeck = shuffle(
    state,
    ROOMS.map((r) => r.id)
  );
  state.activeRoomId = state.roomDeck.pop() ?? null;

  // Populate Shop Slots
  refillShopSlot(state, 0);
  refillShopSlot(state, 1);

  // Deal 3 unique Characters per player (12 characters / up to 4 players = 3 disjoint options each!)
  const charPool = shuffle(
    state,
    CHARACTERS.map((c) => c.id)
  );

  state.players = opts.players.map((p, idx) => {
    const draftOptions = charPool.slice(idx * 3, idx * 3 + 3);
    const fallbackPersonalities: BotPersonality[] = ['greedy', 'schemer', 'aggressive'];
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      personality: p.isBot ? (p.personality ?? fallbackPersonalities[idx % fallbackPersonalities.length]) : undefined,
      connected: true,
      characterId: null,
      characterTapped: false,
      hp: 2,
      maxHp: 2,
      baseAtk: 1,
      tempAtkMod: 0,
      tempRollMod: 0,
      damagePrevent: 0,
      coins: 3,
      hand: [],
      items: [],
      souls: [],
      freeLootPlaysLeft: 1,
      attacksLeft: 1,
      purchasesLeft: 1,
      scavengeUsed: false,
      deadThisTurn: false,
      yieldUntilStackClears: false,
      fullControl: false,
      draftOptions,
      edenOptions: [],
      stats: {
        monstersKilled: 0,
        damageDealt: 0,
        deaths: 0,
        rollsModified: 0,
        bribesPaid: 0,
      },
    };
  });

  addLog(
    state,
    `Welcome to the Basement! ${opts.mode === 'blitz' ? '3-Soul Blitz' : '4-Soul Classic'} — Draft your Character!`,
    'info'
  );
  return state;
}

function finalizeDraftIfReady(state: MatchState): void {
  if (state.phase !== 'draft') return;
  if (state.pendingChoice) return;
  const allDrafted = state.players.every((p) => p.characterId !== null && p.edenOptions.length === 0);
  if (!allDrafted) return;

  // Deal starting hands (3 Loot + Cain's bonus)
  for (const p of state.players) {
    const char = CHARACTER_MAP.get(p.characterId!);
    const startLoot = 3 + (char?.startingLootBonus ?? 0);
    lootCards(state, p, startLoot);
  }

  state.phase = 'action';
  state.activePlayerIndex = 0;
  state.turnNumber = 1;
  beginTurn(state, true);
}

function beginTurn(state: MatchState, isFirstTurn = false): void {
  const active = state.players[state.activePlayerIndex];
  if (!active) return;

  // Recharge active player's Character & Items
  active.characterTapped = false;
  for (const item of active.items) {
    item.tapped = false;
  }

  active.deadThisTurn = false;
  active.tempAtkMod = 0;
  active.tempRollMod = 0;
  active.damagePrevent = 0;
  active.yieldUntilStackClears = false;
  for (const p of state.players) {
    p.yieldUntilStackClears = false;
  }

  // Turn allowances (with passive modifiers & room bonuses)
  let lootPlays = 1;
  let attacks = 1;
  let purchases = 1;
  let startLoot = 1;

  for (const item of active.items) {
    const def = ITEM_MAP.get(item.defId);
    if (def?.extraLootPlay) lootPlays += def.extraLootPlay;
    if (def?.extraAttack) attacks += def.extraAttack;
    if (def?.extraPurchase) purchases += def.extraPurchase;
    if (def?.effect === 'start_loot_1') startLoot += 1;
    if (def?.effect === 'goat_head') {
      active.coins += 2;
      addLog(state, `Goat Head grants ${active.name} +2¢.`, 'info');
    }
    if (def?.effect === 'dark_bum') {
      active.coins += 2;
      startLoot += 1;
      if (active.hp > 1) active.hp -= 1;
      addLog(state, `Dark Bum feeds ${active.name} +2¢ & +1 Loot.`, 'info');
    }
  }

  if (state.activeRoomId === 'room_library') startLoot += 1;
  if (state.activeRoomId === 'room_boss_rush') attacks += 1;
  if (state.activeRoomId === 'room_angel') {
    active.damagePrevent += 1;
    addLog(state, `Angel Room shields ${active.name} for 1 damage this turn.`, 'room');
  }

  active.freeLootPlaysLeft = lootPlays;
  active.attacksLeft = attacks;
  active.purchasesLeft = purchases;
  state.monsterDiedThisTurn = false;

  // Expire old bribes
  for (const b of state.bribes) {
    if (b.status === 'open') b.status = 'expired';
  }

  lootCards(state, active, startLoot);
  addLog(
    state,
    `Turn ${state.turnNumber}: ${active.name}'s turn${isFirstTurn ? ' begins' : ''} (Looted ${startLoot}).`,
    'info'
  );

  checkStateBasedActions(state);
}

// ---------- Priority & Legal Response Checks ----------

export function getPriorityHolderId(state: MatchState): string | null {
  if (state.phase === 'victory' || state.phase === 'draft') return null;
  if (state.pendingChoice) return state.pendingChoice.playerId;
  if (state.stack.length === 0) return state.players[state.activePlayerIndex]?.id ?? null;
  return state.priorityOrder[state.priorityIndex] ?? null;
}

export function canPlayLootCardNow(state: MatchState, player: PlayerState, card: CardInstance): boolean {
  if (state.phase !== 'action' || state.pendingChoice) return false;
  if (player.deadThisTurn) return false;
  const def = LOOT_MAP.get(card.defId);
  if (!def) return false;

  const isActive = state.players[state.activePlayerIndex]?.id === player.id;
  const hasFreeLoot = isActive && state.stack.length === 0 && player.freeLootPlaysLeft > 0;
  const hasTapLoot = !player.characterTapped;
  if (!hasFreeLoot && !hasTapLoot) return false;

  const hasStackRoll = state.stack.some((s) => (s.type === 'combat_roll' || s.type === 'effect_roll') && !s.fizzled);
  const hasCancelableStack = state.stack.some(
    (s) => (s.type === 'loot' || s.type === 'item_active' || s.type === 'item_paid') && !s.fizzled
  );

  // Context-sensitive legality so players aren't prompted with useless cards
  if (def.effect === 'reroll_die') return hasStackRoll;
  if (def.effect === 'cancel_top_stack') return hasCancelableStack;
  if (def.effect === 'the_fool') return state.combat !== null || state.stack.length > 0;
  if (def.effect === 'roll_plus_2') return hasStackRoll || (isActive && state.stack.length === 0);

  // On someone else's stack or combat roll, only allow genuinely reactive cards (or coins/draw if fullControl)
  if (state.stack.length > 0 && !player.fullControl) {
    const reactiveEffects = new Set([
      'reroll_die',
      'cancel_top_stack',
      'roll_plus_2',
      'dmg_1_any',
      'dmg_3_any',
      'prevent_1_dmg',
      'prevent_2_dmg',
      'kill_player',
      'the_sun',
      'the_fool',
      'dagaz',
      'recharge_player',
      'empress_buff',
    ]);
    return reactiveEffects.has(def.effect);
  }
  return true;
}

export function canActivateItemNow(state: MatchState, player: PlayerState, item: CardInstance): boolean {
  if (state.phase !== 'action' || state.pendingChoice) return false;
  if (player.deadThisTurn) return false;
  const def = ITEM_MAP.get(item.defId);
  if (!def || (def.kind !== 'active' && def.id !== 'the_bone')) return false;
  if (item.tapped) return false;

  const hasStackRoll = state.stack.some((s) => (s.type === 'combat_roll' || s.type === 'effect_roll') && !s.fizzled);
  const hasLivingMonsters = state.monsterSlots.some((m) => m !== null);

  if (def.effect === 'reroll_die' || def.effect === 'mod_roll_1' || def.effect === 'roll_plus_1' || def.effect === 'godhead_roll') {
    return hasStackRoll;
  }
  if (def.effect === 'dmg_1_monster') return hasLivingMonsters;
  if (def.effect === 'flush_monster') {
    return state.monsterSlots.some((m) => m !== null && m.uid !== state.combat?.monsterUid);
  }
  if (def.effect === 'glass_cannon') {
    return state.players.some((p) => p.items.some((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal && i.uid !== item.uid));
  }
  if (def.effect === 'cancel_attack_or_roll') {
    if (state.stack.length > 0) return state.combat?.attackerId === player.id;
    return true;
  }

  // On stack without Full Control, only prompt items that can meaningfully affect combat/stack
  if (state.stack.length > 0 && !player.fullControl) {
    const stackRelevant = new Set([
      'reroll_die',
      'mod_roll_1',
      'roll_plus_1',
      'godhead_roll',
      'd20_flex',
      'prevent_1_dmg',
      'prevent_2_dmg',
      'guppy_paw',
      'buff_atk_1',
      'dmg_1_monster',
      'dmg_1_any',
      'cancel_attack_or_roll',
      'recharge_self_other',
    ]);
    if (def.effect === 'd20_flex') return hasStackRoll;
    return stackRelevant.has(def.effect);
  }

  return true;
}

export function canPayItemNow(state: MatchState, player: PlayerState, item: CardInstance): boolean {
  if (state.phase !== 'action' || state.pendingChoice) return false;
  if (player.deadThisTurn) return false;
  const def = ITEM_MAP.get(item.defId);
  if (!def || def.kind !== 'paid') return false;

  if (def.id === 'the_bone') {
    const c = item.counters ?? 0;
    const hasStackRoll = state.stack.some((s) => (s.type === 'combat_roll' || s.type === 'effect_roll') && !s.fizzled);
    if (c >= 5) return true;
    if (c >= 2 && state.monsterSlots.some((m) => m !== null)) return true;
    if (c >= 1 && hasStackRoll) return true;
    return false;
  }
  if (def.id === 'razor_blade') {
    return player.hp > 1 && state.players[state.activePlayerIndex]?.id === player.id;
  }
  if (def.id === 'portable_slot') {
    return player.coins >= (def.paidCostCoins ?? 3) && state.stack.length === 0;
  }
  return false;
}

export function canPlayerRespondToStack(state: MatchState, player: PlayerState): boolean {
  if (state.stack.length === 0 || state.pendingChoice || player.deadThisTurn) return false;
  if (player.hand.some((c) => canPlayLootCardNow(state, player, c))) return true;
  if (player.items.some((i) => canActivateItemNow(state, player, i))) return true;
  if (player.items.some((i) => canPayItemNow(state, player, i))) return true;
  return false;
}

function isMatchPointStack(state: MatchState): boolean {
  const top = state.stack[state.stack.length - 1];
  if (!top) return false;
  if (top.sourceDefId === 'lost_soul' || top.sourceDefId === 'pandoras_box') return true;
  if (top.type === 'combat_roll' && state.combat) {
    const attacker = getPlayer(state, state.combat.attackerId);
    const mon = state.monsterSlots.find((m) => m?.uid === state.combat?.monsterUid);
    const monDef = mon ? MONSTER_MAP.get(mon.defId) : null;
    if (attacker && monDef && monDef.souls > 0 && getTotalSouls(attacker) + monDef.souls >= state.soulTarget) {
      return true;
    }
  }
  return false;
}

function pushStackItem(state: MatchState, item: StackItem, autoPassController = false): void {
  state.stack.push(item);
  const idx = state.players.findIndex((p) => p.id === item.controllerId);
  const order: string[] = [];
  for (let i = 0; i < state.players.length; i++) {
    order.push(state.players[(idx + i) % state.players.length].id);
  }
  state.priorityOrder = order;
  state.priorityIndex = 0;
  state.priorityPassedIds = [];

  // For smooth UX: if controller isn't in Full Control and just played a routine card (not a dice roll),
  // auto-pass controller's own immediate response unless they want Full Control.
  const controller = getPlayer(state, item.controllerId);
  if (autoPassController && controller && !controller.fullControl && item.type !== 'combat_roll' && item.type !== 'effect_roll') {
    state.priorityPassedIds.push(controller.id);
    state.priorityIndex = 1;
  }

  autoAdvancePriority(state);
}

export function autoAdvancePriority(state: MatchState): void {
  let guard = 0;
  while (state.stack.length > 0 && !state.pendingChoice && state.phase === 'action' && guard < 40) {
    guard += 1;

    if (state.priorityIndex >= state.priorityOrder.length) {
      resolveTopOfStack(state);
      if ((state.phase as MatchState['phase']) === 'victory' || state.pendingChoice) return;
      if (state.stack.length > 0) {
        // Reset priority clockwise from active player for next item on stack
        const order: string[] = [];
        for (let i = 0; i < state.players.length; i++) {
          order.push(state.players[(state.activePlayerIndex + i) % state.players.length].id);
        }
        state.priorityOrder = order;
        state.priorityIndex = 0;
        state.priorityPassedIds = [];
      }
      continue;
    }

    const holderId = state.priorityOrder[state.priorityIndex];
    const holder = getPlayer(state, holderId);
    if (!holder) {
      state.priorityIndex += 1;
      continue;
    }

    const canRespond = canPlayerRespondToStack(state, holder);
    const matchPoint = isMatchPointStack(state);

    // Bots decide in bot runner (not synchronously inside autoAdvance so UI can see stack or bot steps cleanly)
    // EXCEPT if a bot has ZERO legal responses, auto-pass it immediately!
    if (!canRespond) {
      if (!state.priorityPassedIds.includes(holder.id)) {
        state.priorityPassedIds.push(holder.id);
      }
      state.priorityIndex += 1;
      continue;
    }

    if (holder.yieldUntilStackClears && !holder.fullControl && !matchPoint) {
      if (!state.priorityPassedIds.includes(holder.id)) {
        state.priorityPassedIds.push(holder.id);
      }
      state.priorityIndex += 1;
      continue;
    }

    // Holder has legal responses and hasn't yielded -> pause here for human or bot decision!
    return;
  }
}

// ---------- Damage, Death & Resolution ----------

export function dealDamageToPlayer(state: MatchState, target: PlayerState, rawAmount: number, sourceLabel: string): void {
  if (rawAmount <= 0 || target.deadThisTurn) return;
  let amount = rawAmount;
  if (hasItem(target, 'dry_baby') && amount > 1) {
    amount -= 1;
  }
  if (target.damagePrevent > 0) {
    const blocked = Math.min(target.damagePrevent, amount);
    target.damagePrevent -= blocked;
    amount -= blocked;
    if (blocked > 0) {
      addLog(state, `${target.name} prevented ${blocked} damage from ${sourceLabel}!`, 'combat');
    }
  }
  if (amount <= 0) return;

  target.hp = Math.max(0, target.hp - amount);
  addLog(state, `${target.name} took ${amount} damage from ${sourceLabel} (${target.hp}/${target.maxHp} HP).`, 'combat');

  if (hasItem(target, 'fanny_pack')) {
    lootCards(state, target, 1);
    addLog(state, `Fanny Pack: ${target.name} Looted 1!`, 'info');
  }

  checkPlayerDeathTrigger(state, target);
}

function checkPlayerDeathTrigger(state: MatchState, target: PlayerState): void {
  if (target.hp > 0 || target.deadThisTurn) return;
  // Dead Cat check
  const deadCat = target.items.find((i) => i.defId === 'dead_cat' && (i.counters ?? 0) > 0);
  if (deadCat) {
    deadCat.counters = (deadCat.counters ?? 1) - 1;
    target.hp = 1;
    addLog(state, `Dead Cat saved ${target.name}! (${deadCat.counters} lives left)`, 'death');
    return;
  }
  const alreadyOnStack = state.stack.some((s) => s.type === 'player_death' && s.targetPlayerId === target.id && !s.fizzled);
  if (!alreadyOnStack) {
    pushStackItem(
      state,
      {
        id: allocUid(state, 'stk'),
        type: 'player_death',
        controllerId: target.id,
        targetPlayerId: target.id,
        title: `${target.name} is Dying!`,
        description: `Death Penalty awaits unless healed or prevented.`,
        artId: 'loot_death',
      },
      true
    );
  }
}

export function dealDamageToMonster(state: MatchState, mon: ActiveMonster, amount: number, sourcePlayer: PlayerState): void {
  const def = MONSTER_MAP.get(mon.defId);
  if (!def || amount <= 0) return;
  mon.damage += amount;
  sourcePlayer.stats.damageDealt += amount;
  const remHp = Math.max(0, def.hp - mon.damage);
  addLog(state, `${sourcePlayer.name} dealt ${amount} dmg to ${def.name} (${remHp}/${def.hp} HP left).`, 'combat');

  if (mon.damage >= def.hp) {
    killMonster(state, mon, sourcePlayer);
  }
}

function killMonster(state: MatchState, mon: ActiveMonster, killer: PlayerState): void {
  const def = MONSTER_MAP.get(mon.defId);
  if (!def) return;
  const slotIdx = state.monsterSlots.findIndex((m) => m?.uid === mon.uid);
  if (slotIdx === -1) return; // Already killed

  state.monsterSlots[slotIdx] = null;
  state.monsterDiedThisTurn = true;
  killer.stats.monstersKilled += 1;

  // End combat if this monster was the active target
  if (state.combat?.monsterUid === mon.uid) {
    state.combat = null;
    for (const s of state.stack) {
      if (s.type === 'combat_roll') s.fizzled = true;
    }
  }

  addLog(state, `${killer.name} SLAUGHTERED ${def.name}! (${def.rewardText})`, def.souls > 0 ? 'soul' : 'combat');

  // Grant rewards
  if (def.rewardCoins) killer.coins += def.rewardCoins;
  if (def.rewardLoot) lootCards(state, killer, def.rewardLoot);
  if (def.rewardTreasures) {
    for (let i = 0; i < def.rewardTreasures; i++) {
      grantTreasure(state, killer);
    }
  }

  // Room & Passive Kill Triggers
  if (state.activeRoomId === 'room_arcade') {
    killer.coins += 2;
    addLog(state, `The Arcade awards ${killer.name} +2¢ bonus.`, 'room');
  }
  for (const p of state.players) {
    if (hasItem(p, 'midas_touch')) {
      p.coins += 3;
      addLog(state, `Midas' Touch grants ${p.name} +3¢.`, 'info');
    }
  }
  if (hasItem(killer, 'brimstone')) {
    const rival = state.players.find((p) => p.id !== killer.id && !p.deadThisTurn);
    if (rival) {
      dealDamageToPlayer(state, rival, 1, 'Brimstone');
    }
  }
  if (def.special === 'boom_all') {
    for (const p of state.players) {
      dealDamageToPlayer(state, p, 1, 'Boom Fly explosion');
    }
  }

  // Soul reward or discard
  if (def.souls > 0) {
    killer.souls.push({
      uid: mon.uid,
      name: def.name,
      source: 'Boss Kill',
      value: def.souls,
      artId: def.artId,
    });
    state.decisiveMoment = `${killer.name} slayed ${def.name} for +${def.souls} Soul${def.souls > 1 ? 's' : ''}!`;
    addLog(state, `SOUL CLAIMED! ${killer.name} gained ${def.souls} Soul from ${def.name} (${getTotalSouls(killer)}/${state.soulTarget}).`, 'soul');
  } else {
    state.monsterDiscard.push({ uid: mon.uid, defId: mon.defId });
  }

  refillMonsterSlot(state, slotIdx);
  checkStateBasedActions(state);
}

function executePlayerDeath(state: MatchState, victim: PlayerState): void {
  if (victim.hp > 0 || victim.deadThisTurn) return;

  victim.deadThisTurn = true;
  victim.stats.deaths += 1;

  // End combat & fizzle combat rolls if attacker died
  if (state.combat?.attackerId === victim.id) {
    state.combat = null;
    for (const s of state.stack) {
      if (s.type === 'combat_roll') s.fizzled = true;
    }
  }

  // Lose 1 coin immediately
  if (victim.coins > 0) {
    victim.coins -= 1;
  }

  // Tap character & all items
  victim.characterTapped = true;
  for (const item of victim.items) {
    item.tapped = true;
  }

  // Active player who dies ends their turn actions
  if (state.players[state.activePlayerIndex]?.id === victim.id) {
    victim.attacksLeft = 0;
    victim.purchasesLeft = 0;
    victim.freeLootPlaysLeft = 0;
  }

  addLog(state, `${victim.name} DIED! Paying death penalties (-1¢, -1 Loot, -1 non-Eternal item).`, 'death');

  // Auto or prompt Loot discard
  if (victim.hand.length === 1) {
    const [disc] = victim.hand.splice(0, 1);
    state.lootDiscard.push(disc);
    addLog(state, `${victim.name} discarded ${LOOT_MAP.get(disc.defId)?.name ?? 'a card'} to death.`, 'death');
  } else if (victim.hand.length > 1) {
    if (victim.isBot) {
      // Bot discards cheapest penny/weakest card
      const idx = pickWeakestHandIndex(victim.hand);
      const [disc] = victim.hand.splice(idx, 1);
      state.lootDiscard.push(disc);
      addLog(state, `${victim.name} discarded ${LOOT_MAP.get(disc.defId)?.name ?? 'a card'} to death.`, 'death');
    } else {
      state.pendingChoice = {
        id: allocUid(state, 'ch'),
        type: 'death_penalty_loot',
        playerId: victim.id,
        prompt: 'Death Penalty: Choose 1 Loot card to discard',
        options: victim.hand.map((c) => ({
          id: c.uid,
          label: LOOT_MAP.get(c.defId)?.name ?? c.defId,
          sublabel: LOOT_MAP.get(c.defId)?.shortHint,
          defId: c.defId,
          cardType: 'loot',
        })),
      };
      // Non-eternal item penalty & post-death triggers run right after loot choice finishes!
      return;
    }
  }

  finishDeathItemPenaltyAndTriggers(state, victim);
}

function finishDeathItemPenaltyAndTriggers(state: MatchState, victim: PlayerState): void {
  const nonEternals = victim.items.filter((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal);
  if (nonEternals.length === 1) {
    const targetUid = nonEternals[0].uid;
    destroyPlayerItem(state, victim, targetUid);
  } else if (nonEternals.length > 1) {
    if (victim.isBot) {
      destroyPlayerItem(state, victim, nonEternals[0].uid);
    } else {
      state.pendingChoice = {
        id: allocUid(state, 'ch'),
        type: 'death_penalty_item',
        playerId: victim.id,
        prompt: 'Death Penalty: Choose 1 non-Eternal Item to destroy',
        options: nonEternals.map((i) => ({
          id: i.uid,
          label: ITEM_MAP.get(i.defId)?.name ?? i.defId,
          sublabel: ITEM_MAP.get(i.defId)?.shortHint,
          defId: i.defId,
          cardType: 'treasure',
        })),
      };
      return;
    }
  }

  applyPostDeathTriggers(state, victim);
}

function applyPostDeathTriggers(state: MatchState, victim: PlayerState): void {
  if (hasItem(victim, 'lazarus_rags')) {
    addLog(state, `Lazarus' Rags triggers! ${victim.name} gains +1 Treasure from death!`, 'soul');
    grantTreasure(state, victim);
  }
  if (hasItem(victim, 'guppys_collar')) {
    victim.coins += 2;
    addLog(state, `Guppy's Collar grants ${victim.name} +2¢.`, 'info');
  }
  if (state.activeRoomId === 'room_sacrifice') {
    victim.coins += 3;
    addLog(state, `Sacrifice Room pays ${victim.name} +3¢ blood money.`, 'room');
  }
  checkStateBasedActions(state);
}

function destroyPlayerItem(state: MatchState, owner: PlayerState, itemUid: string): void {
  const idx = owner.items.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return;
  const [removed] = owner.items.splice(idx, 1);
  state.treasureDiscard.push(removed);
  const newMax = getEffectiveMaxHp(owner);
  owner.maxHp = newMax;
  owner.hp = Math.min(owner.hp, owner.maxHp);
  addLog(state, `${owner.name}'s ${ITEM_MAP.get(removed.defId)?.name ?? removed.defId} was destroyed.`, 'death');
}

function pickWeakestHandIndex(hand: CardInstance[]): number {
  const priority = ['penny_1', 'penny_2', 'pill_blue', 'pill_red', 'penny_3'];
  for (const id of priority) {
    const idx = hand.findIndex((c) => c.defId === id);
    if (idx !== -1) return idx;
  }
  return 0;
}

function applyRollTriggers(state: MatchState, finalRoll: number): void {
  if (finalRoll === 1) {
    for (const p of state.players) {
      if (hasItem(p, 'the_relic')) {
        lootCards(state, p, 1);
        addLog(state, `The Relic: ${p.name} Looted 1 on a roll of 1!`, 'info');
      }
    }
  }
  if (finalRoll === 5) {
    for (const p of state.players) {
      if (hasItem(p, 'eye_of_greed')) {
        p.coins += 3;
        addLog(state, `Eye of Greed: ${p.name} gained +3¢ on a roll of 5!`, 'info');
      }
    }
  }
}

function resolveTopOfStack(state: MatchState): void {
  const item = state.stack.pop();
  if (!item) return;
  if (item.fizzled) {
    addLog(state, `${item.title} fizzled!`, 'stack');
    return;
  }

  const controller = getPlayer(state, item.controllerId);
  if (!controller) return;

  if (item.type === 'player_death') {
    const victim = getPlayer(state, item.targetPlayerId ?? item.controllerId);
    if (victim) executePlayerDeath(state, victim);
    return;
  }

  if (item.type === 'combat_roll') {
    if (!state.combat || state.combat.attackerId !== controller.id) {
      addLog(state, `Combat roll fizzled (combat ended).`, 'stack');
      return;
    }
    const mon = state.monsterSlots.find((m) => m?.uid === state.combat?.monsterUid);
    if (!mon) return;
    const monDef = MONSTER_MAP.get(mon.defId)!;
    const raw = item.rollValue ?? 1;
    const passiveBonus = getPassiveRollBonus(state, controller, true);
    const totalMod = (item.rollDelta ?? 0) + passiveBonus;
    const finalRoll = Math.max(1, Math.min(6, raw + totalMod));
    const needed = Math.max(1, monDef.evasion + mon.evasionMod);
    const hit = finalRoll >= needed;

    state.lastDiceEvent = {
      id: item.id,
      raw,
      final: finalRoll,
      rollerName: controller.name,
      outcome: hit ? 'hit' : 'miss',
      label: hit
        ? `Rolled ${raw}${totalMod !== 0 ? ` (${totalMod > 0 ? '+' : ''}${totalMod})` : ''} → ${finalRoll} vs ${needed}+ HIT!`
        : `Rolled ${raw}${totalMod !== 0 ? ` (${totalMod > 0 ? '+' : ''}${totalMod})` : ''} → ${finalRoll} vs ${needed}+ MISS!`,
    };

    applyRollTriggers(state, finalRoll);

    if (hit) {
      const dmg = getEffectiveAtk(state, controller);
      state.combat.rollsMade += 1;
      dealDamageToMonster(state, mon, dmg, controller);
    } else {
      state.combat.rollsMade += 1;
      const monDmg = Math.max(1, monDef.atk + mon.atkMod);
      dealDamageToPlayer(state, controller, monDmg, monDef.name);
    }
    checkStateBasedActions(state);
    return;
  }

  if (item.type === 'effect_roll') {
    const raw = item.rollValue ?? 1;
    const passiveBonus = getPassiveRollBonus(state, controller, false);
    const finalRoll = Math.max(1, Math.min(6, raw + (item.rollDelta ?? 0) + passiveBonus));
    state.lastDiceEvent = {
      id: item.id,
      raw,
      final: finalRoll,
      rollerName: controller.name,
      outcome: 'effect',
      label: `${item.title}: Final ${finalRoll}`,
    };
    applyRollTriggers(state, finalRoll);
    resolveEffectRollOutcome(state, controller, item, finalRoll);
    checkStateBasedActions(state);
    return;
  }

  if (item.type === 'loot') {
    const def = item.sourceDefId ? LOOT_MAP.get(item.sourceDefId) : null;
    if (def) {
      resolveCardEffect(state, controller, def.effect, item, def);
    }
    // Move played loot to discard unless Lost Soul turned into a Soul
    if (item.sourceUid && item.sourceDefId !== 'lost_soul') {
      state.lootDiscard.push({ uid: item.sourceUid, defId: item.sourceDefId! });
    }
    checkStateBasedActions(state);
    return;
  }

  if (item.type === 'item_active' || item.type === 'item_paid') {
    const def = item.sourceDefId ? ITEM_MAP.get(item.sourceDefId) : null;
    if (def) {
      resolveCardEffect(state, controller, def.effect, item, undefined, def);
    }
    checkStateBasedActions(state);
    return;
  }
}

function resolveEffectRollOutcome(state: MatchState, controller: PlayerState, item: StackItem, roll: number): void {
  if (item.rollPurpose === 'pill') {
    if (item.sourceDefId === 'pill_blue') {
      if (roll <= 2) {
        lootCards(state, controller, 1);
        addLog(state, `Blue Pill (${roll}): ${controller.name} Looted 1.`, 'info');
      } else if (roll <= 4) {
        lootCards(state, controller, 2);
        addLog(state, `Blue Pill (${roll}): ${controller.name} Looted 2!`, 'info');
      } else if (controller.hand.length > 0) {
        const idx = pickWeakestHandIndex(controller.hand);
        const [d] = controller.hand.splice(idx, 1);
        state.lootDiscard.push(d);
        addLog(state, `Blue Pill (${roll}): ${controller.name} discarded 1 Loot.`, 'info');
      }
    } else if (item.sourceDefId === 'pill_red') {
      if (roll <= 2) {
        controller.coins += 4;
        addLog(state, `Red Pill (${roll}): ${controller.name} gained +4¢.`, 'info');
      } else if (roll <= 4) {
        controller.coins += 7;
        addLog(state, `Red Pill (${roll}): ${controller.name} gained +7¢!`, 'info');
      } else {
        const lost = Math.min(3, controller.coins);
        controller.coins -= lost;
        addLog(state, `Red Pill (${roll}): ${controller.name} lost ${lost}¢.`, 'info');
      }
    }
  } else if (item.rollPurpose === 'crooked_penny') {
    if (roll >= 4) {
      const gained = controller.coins;
      controller.coins += gained;
      addLog(state, `Crooked Penny (${roll}): ${controller.name} DOUBLED coins to ${controller.coins}¢!`, 'soul');
    } else {
      controller.coins = Math.floor(controller.coins / 2);
      addLog(state, `Crooked Penny (${roll}): ${controller.name} halved coins to ${controller.coins}¢!`, 'death');
    }
  } else if (item.rollPurpose === 'pandora') {
    if (roll === 1) {
      controller.coins += 2;
      addLog(state, `Pandora's Box (1): ${controller.name} gained +2¢.`, 'info');
    } else if (roll === 2) {
      controller.coins += 4;
      addLog(state, `Pandora's Box (2): ${controller.name} gained +4¢.`, 'info');
    } else if (roll === 3) {
      lootCards(state, controller, 2);
      addLog(state, `Pandora's Box (3): ${controller.name} Looted 2.`, 'info');
    } else if (roll === 4) {
      controller.coins += 6;
      addLog(state, `Pandora's Box (4): ${controller.name} gained +6¢.`, 'info');
    } else if (roll === 5) {
      grantTreasure(state, controller);
      addLog(state, `Pandora's Box (5): ${controller.name} gained +1 Treasure!`, 'info');
    } else {
      controller.souls.push({
        uid: allocUid(state, 'soul'),
        name: "Pandora's Box",
        source: 'Rolled 6!',
        value: 1,
        artId: 'item_pandora',
      });
      state.decisiveMoment = `${controller.name} rolled a 6 on Pandora's Box for a Soul!`;
      addLog(state, `PANDORA'S BOX (6): ${controller.name} GAINED A SOUL!`, 'soul');
    }
  } else if (item.rollPurpose === 'wheel') {
    // Book of Sin / Portable Slot
    if (item.sourceDefId === 'book_of_sin') {
      if (roll <= 2) {
        controller.coins += 2;
        addLog(state, `Book of Sin (${roll}): ${controller.name} +2¢.`, 'info');
      } else if (roll <= 4) {
        lootCards(state, controller, 1);
        addLog(state, `Book of Sin (${roll}): ${controller.name} Loot 1.`, 'info');
      } else {
        controller.damagePrevent += 1;
        controller.coins += 2;
        addLog(state, `Book of Sin (${roll}): ${controller.name} +1 Shield & +2¢.`, 'info');
      }
    } else if (item.sourceDefId === 'portable_slot') {
      if (roll <= 2) {
        lootCards(state, controller, 1);
        addLog(state, `Portable Slot (${roll}): ${controller.name} Loot 1.`, 'info');
      } else if (roll <= 4) {
        controller.coins += 5;
        addLog(state, `Portable Slot (${roll}): ${controller.name} won +5¢!`, 'info');
      } else {
        lootCards(state, controller, 2);
        addLog(state, `Portable Slot (${roll}): ${controller.name} JACKPOT Loot 2!`, 'info');
      }
    }
  } else if (item.rollPurpose === 'azazel') {
    const mon = item.targetMonsterUid
      ? state.monsterSlots.find((m) => m?.uid === item.targetMonsterUid)
      : state.monsterSlots.find((m) => m !== null);
    if (roll >= 4 && mon) {
      addLog(state, `Lord of the Pit rolled ${roll} (4+): blasting ${MONSTER_MAP.get(mon.defId)?.name} for 1 damage!`, 'combat');
      dealDamageToMonster(state, mon, 1, controller);
    } else {
      addLog(state, `Lord of the Pit rolled ${roll} (needed 4+): brimstone beam missed!`, 'combat');
    }
  }
}

function findTopRollOnStack(state: MatchState, targetStackId?: string): StackItem | undefined {
  if (targetStackId) {
    const found = state.stack.find((s) => s.id === targetStackId && !s.fizzled);
    if (found) return found;
  }
  for (let i = state.stack.length - 1; i >= 0; i--) {
    const s = state.stack[i];
    if (!s.fizzled && (s.type === 'combat_roll' || s.type === 'effect_roll')) return s;
  }
  return undefined;
}

function resolveCardEffect(
  state: MatchState,
  controller: PlayerState,
  effect: string,
  stackItem: StackItem,
  lootDef?: LootDef,
  itemDef?: ItemDef
): void {
  const targetPlayer = stackItem.targetPlayerId
    ? getPlayer(state, stackItem.targetPlayerId)
    : controller;
  const targetMonster = stackItem.targetMonsterUid
    ? state.monsterSlots.find((m) => m?.uid === stackItem.targetMonsterUid)
    : state.combat
    ? state.monsterSlots.find((m) => m?.uid === state.combat?.monsterUid)
    : state.monsterSlots.find((m) => m !== null);

  switch (effect) {
    case 'gain_coins_1':
      controller.coins += 1;
      addLog(state, `${controller.name} gained 1¢.`, 'info');
      break;
    case 'gain_coins_2':
      controller.coins += 2;
      addLog(state, `${controller.name} gained 2¢.`, 'info');
      break;
    case 'gain_coins_3':
      controller.coins += 3;
      addLog(state, `${controller.name} gained 3¢.`, 'info');
      break;
    case 'gain_coins_4':
      controller.coins += 4;
      addLog(state, `${controller.name} gained 4¢.`, 'info');
      break;
    case 'gain_coins_5':
      controller.coins += 5;
      addLog(state, `${controller.name} gained 5¢!`, 'info');
      break;
    case 'gain_coins_10':
      controller.coins += 10;
      addLog(state, `${controller.name} gained A DIME (+10¢)!`, 'soul');
      break;
    case 'double_coins':
      controller.coins *= 2;
      addLog(state, `Two of Diamonds! ${controller.name} doubled coins to ${controller.coins}¢!`, 'soul');
      break;
    case 'loot_3':
      lootCards(state, controller, 3);
      addLog(state, `Jera Rune! ${controller.name} Looted 3 cards.`, 'info');
      break;
    case 'dagaz':
      controller.damagePrevent += 1;
      controller.tempRollMod += 1;
      addLog(state, `Dagaz Rune: ${controller.name} +1 Shield & +1 roll this turn.`, 'info');
      break;
    case 'free_treasure': {
      const shopIdx = state.shopSlots.findIndex((s) => s !== null);
      if (shopIdx !== -1) {
        const picked = state.shopSlots[shopIdx];
        state.shopSlots[shopIdx] = null;
        grantTreasure(state, controller, picked);
        refillShopSlot(state, shopIdx);
      } else {
        grantTreasure(state, controller);
      }
      break;
    }
    case 'gain_lost_soul':
      controller.souls.push({
        uid: stackItem.sourceUid ?? allocUid(state, 'soul'),
        name: 'Lost Soul',
        source: 'Loot Card',
        value: 1,
        artId: 'loot_lost_soul',
      });
      state.decisiveMoment = `${controller.name} claimed the Lost Soul!`;
      addLog(state, `LOST SOUL! ${controller.name} gained +1 Soul!`, 'soul');
      break;

    case 'dmg_1_any':
    case 'dmg_3_any': {
      const dmg = effect === 'dmg_3_any' ? 3 : 1;
      if (stackItem.targetMonsterUid && targetMonster) {
        dealDamageToMonster(state, targetMonster, dmg, controller);
      } else if (stackItem.targetPlayerId && targetPlayer) {
        dealDamageToPlayer(state, targetPlayer, dmg, stackItem.title);
      } else if (targetMonster) {
        dealDamageToMonster(state, targetMonster, dmg, controller);
      }
      break;
    }
    case 'dmg_1_monster':
      if (targetMonster) {
        dealDamageToMonster(state, targetMonster, 1, controller);
      }
      break;

    case 'prevent_1_dmg':
      if (targetPlayer) {
        targetPlayer.damagePrevent += 1;
        addLog(state, `${stackItem.title}: ${targetPlayer.name} prevents the next 1 damage.`, 'stack');
      }
      break;
    case 'prevent_2_dmg':
      if (targetPlayer) {
        targetPlayer.damagePrevent += 2;
        addLog(state, `${stackItem.title}: ${targetPlayer.name} prevents up to 2 damage!`, 'stack');
      }
      break;

    case 'buff_atk_1':
      if (targetPlayer) {
        targetPlayer.tempAtkMod += 1;
        addLog(state, `Blood Lust: ${targetPlayer.name} gains +1 ATK this turn!`, 'combat');
      }
      break;
    case 'empress_buff':
      if (targetPlayer) {
        targetPlayer.tempAtkMod += 1;
        targetPlayer.tempRollMod += 1;
        addLog(state, `The Empress: ${targetPlayer.name} gains +1 ATK & +1 roll this turn!`, 'combat');
      }
      break;

    case 'reroll_die': {
      const targetRoll = findTopRollOnStack(state, stackItem.targetStackId);
      if (targetRoll) {
        const oldVal = targetRoll.rollValue ?? 1;
        const newVal = rollD6(state);
        targetRoll.rollValue = newVal;
        targetRoll.description = `Rerolled ${oldVal} → ${newVal} by ${controller.name}!`;
        controller.stats.rollsModified += 1;
        state.decisiveMoment = `${controller.name} used ${stackItem.title} to reroll ${oldVal} → ${newVal}!`;
        state.lastDiceEvent = {
          id: targetRoll.id,
          raw: newVal,
          final: Math.max(1, Math.min(6, newVal + (targetRoll.rollDelta ?? 0))),
          rollerName: getPlayer(state, targetRoll.controllerId)?.name ?? 'Player',
          outcome: 'pending',
          label: `Rerolled ${oldVal} → ${newVal} (${stackItem.title})!`,
        };
        addLog(state, `${controller.name} used ${stackItem.title}: rerolled die ${oldVal} → ${newVal}!`, 'stack');
      }
      break;
    }

    case 'mod_roll_1': {
      const targetRoll = findTopRollOnStack(state, stackItem.targetStackId);
      const delta = stackItem.extraParam === '-1' ? -1 : 1;
      if (targetRoll) {
        targetRoll.rollDelta = (targetRoll.rollDelta ?? 0) + delta;
        controller.stats.rollsModified += 1;
        state.decisiveMoment = `${controller.name} bent a roll by ${delta > 0 ? '+1' : '-1'} with ${stackItem.title}!`;
        addLog(state, `${controller.name} shifted the die by ${delta > 0 ? '+1' : '-1'} with ${stackItem.title}!`, 'stack');
      }
      break;
    }

    case 'godhead_roll': {
      const targetRoll = findTopRollOnStack(state, stackItem.targetStackId);
      const setTo = stackItem.extraParam === '1' ? 1 : 6;
      if (targetRoll) {
        targetRoll.rollValue = setTo;
        targetRoll.rollDelta = 0;
        controller.stats.rollsModified += 1;
        state.decisiveMoment = `${controller.name} invoked Godhead to set the die to ${setTo}!`;
        addLog(state, `GODHEAD! ${controller.name} set the roll to a ${setTo}!`, 'soul');
      }
      break;
    }

    case 'roll_plus_1': {
      const targetRoll = findTopRollOnStack(state, stackItem.targetStackId);
      if (targetRoll) {
        targetRoll.rollDelta = (targetRoll.rollDelta ?? 0) + 1;
        controller.stats.rollsModified += 1;
        addLog(state, `${stackItem.title} adds +1 to the roll!`, 'stack');
      }
      break;
    }

    case 'roll_plus_2': {
      const targetRoll = findTopRollOnStack(state, stackItem.targetStackId);
      if (targetRoll) {
        targetRoll.rollDelta = (targetRoll.rollDelta ?? 0) + 2;
        controller.stats.rollsModified += 1;
        addLog(state, `The Magician adds +2 to the roll!`, 'stack');
      } else {
        controller.tempRollMod += 1;
        addLog(state, `The Magician grants ${controller.name} +1 to rolls this turn.`, 'stack');
      }
      break;
    }

    case 'd20_flex': {
      const targetRoll = findTopRollOnStack(state);
      if (targetRoll) {
        const oldVal = targetRoll.rollValue ?? 1;
        const newVal = rollD6(state);
        targetRoll.rollValue = newVal;
        controller.stats.rollsModified += 1;
        addLog(state, `D20 rerolled ${oldVal} → ${newVal}!`, 'stack');
      } else {
        lootCards(state, controller, 1);
        addLog(state, `D20: ${controller.name} Looted 1.`, 'info');
      }
      break;
    }

    case 'cancel_top_stack': {
      for (let i = state.stack.length - 1; i >= 0; i--) {
        const candidate = state.stack[i];
        if (!candidate.fizzled && (candidate.type === 'loot' || candidate.type === 'item_active' || candidate.type === 'item_paid')) {
          candidate.fizzled = true;
          state.decisiveMoment = `${controller.name} Butter Beaned ${candidate.title}!`;
          addLog(state, `BUTTER BEAN! ${controller.name} cancelled ${candidate.title}!`, 'stack');
          break;
        }
      }
      break;
    }

    case 'recharge_player':
      if (targetPlayer) {
        targetPlayer.characterTapped = false;
        for (const it of targetPlayer.items) it.tapped = false;
        addLog(state, `Lil Battery recharged all of ${targetPlayer.name}'s cards!`, 'info');
      }
      break;

    case 'recharge_self_other':
      controller.characterTapped = false;
      for (const it of controller.items) {
        if (it.uid !== stackItem.sourceUid) it.tapped = false;
      }
      addLog(state, `The Battery recharged ${controller.name}'s other items & Character!`, 'info');
      break;

    case 'kill_player':
      if (targetPlayer && !targetPlayer.deadThisTurn) {
        targetPlayer.hp = 0;
        addLog(state, `XIII. DEATH strikes ${targetPlayer.name}!`, 'death');
        checkPlayerDeathTrigger(state, targetPlayer);
      }
      break;

    case 'the_sun':
      controller.hp = controller.maxHp;
      controller.characterTapped = false;
      for (const it of controller.items) it.tapped = false;
      lootCards(state, controller, 1);
      addLog(state, `XIX. THE SUN! ${controller.name} healed to full, recharged all items, and Looted 1!`, 'soul');
      break;

    case 'the_fool':
      if (state.combat) {
        state.combat = null;
        for (const s of state.stack) {
          if (s.type === 'combat_roll') s.fizzled = true;
        }
      }
      addLog(state, `0. THE FOOL cancelled combat!`, 'stack');
      break;

    case 'steal_1_coin_or_2': {
      const victim = targetPlayer && targetPlayer.id !== controller.id ? targetPlayer : state.players.find((p) => p.id !== controller.id && p.coins > 0);
      if (victim && victim.coins > 0) {
        victim.coins -= 1;
        controller.coins += 1;
        addLog(state, `Forever Alone: ${controller.name} stole 1¢ from ${victim.name}.`, 'info');
      } else {
        controller.coins += 2;
        addLog(state, `Forever Alone: ${controller.name} scavenged +2¢.`, 'info');
      }
      break;
    }

    case 'steal_3_coins': {
      const victim = targetPlayer && targetPlayer.id !== controller.id ? targetPlayer : state.players.find((p) => p.id !== controller.id);
      if (victim) {
        const amt = Math.min(3, victim.coins);
        victim.coins -= amt;
        controller.coins += amt;
        addLog(state, `Jawbone: ${controller.name} stole ${amt}¢ from ${victim.name}!`, 'info');
      }
      break;
    }

    case 'joker_steal': {
      const victim = targetPlayer && targetPlayer.id !== controller.id ? targetPlayer : state.players.find((p) => p.id !== controller.id);
      if (victim) {
        const amt = Math.min(2, victim.coins);
        victim.coins -= amt;
        controller.coins += amt;
        let stoleCard = '';
        if (victim.hand.length > 0) {
          const rIdx = Math.floor(nextRand(state) * victim.hand.length);
          const [stolen] = victim.hand.splice(rIdx, 1);
          controller.hand.push(stolen);
          stoleCard = ' & 1 Loot card';
        }
        addLog(state, `Joker: ${controller.name} stole ${amt}¢${stoleCard} from ${victim.name}!`, 'info');
      }
      break;
    }

    case 'devil_deal_loot': {
      const victim = targetPlayer && targetPlayer.id !== controller.id ? targetPlayer : state.players.find((p) => p.id !== controller.id);
      const myNonEternal = controller.items.find((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal);
      const theirNonEternal = victim?.items.find((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal);
      if (myNonEternal && victim && theirNonEternal) {
        destroyPlayerItem(state, controller, myNonEternal.uid);
        const idx = victim.items.findIndex((i) => i.uid === theirNonEternal.uid);
        if (idx !== -1) {
          const [stolen] = victim.items.splice(idx, 1);
          controller.items.push(stolen);
          addLog(state, `The Devil! ${controller.name} sacrificed an item to steal ${ITEM_MAP.get(stolen.defId)?.name} from ${victim.name}!`, 'soul');
        }
      } else {
        controller.coins += 6;
        addLog(state, `The Devil grants ${controller.name} +6¢!`, 'info');
      }
      break;
    }

    case 'guppy_head': {
      const victim = targetPlayer && targetPlayer.id !== controller.id ? targetPlayer : state.players.find((p) => p.id !== controller.id && p.hand.length > 0);
      if (victim && victim.hand.length > 0) {
        const rIdx = Math.floor(nextRand(state) * victim.hand.length);
        const [stolen] = victim.hand.splice(rIdx, 1);
        controller.hand.push(stolen);
        addLog(state, `Guppy's Head: ${controller.name} stole 1 Loot card from ${victim.name}!`, 'info');
      } else {
        lootCards(state, controller, 1);
        addLog(state, `Guppy's Head: ${controller.name} Looted 1.`, 'info');
      }
      break;
    }

    case 'guppy_paw':
      if (controller.hp > 1 && targetPlayer) {
        controller.hp -= 1;
        targetPlayer.damagePrevent += 2;
        addLog(state, `Guppy's Paw: ${controller.name} paid 1 HP to shield ${targetPlayer.name} for 2 dmg!`, 'stack');
      } else if (targetPlayer) {
        targetPlayer.damagePrevent += 1;
        addLog(state, `Guppy's Paw shields ${targetPlayer.name} for 1 dmg.`, 'stack');
      }
      break;

    case 'cancel_attack_or_roll':
      if (state.combat && state.combat.attackerId === controller.id) {
        state.combat = null;
        for (const s of state.stack) {
          if (s.type === 'combat_roll') s.fizzled = true;
        }
        addLog(state, `Lord of the Pit: ${controller.name} flew out of combat safely!`, 'stack');
      } else {
        const targetMon = targetMonster ?? state.monsterSlots.find((m) => m !== null);
        const raw = rollD6(state);
        state.lastDiceEvent = {
          id: allocUid(state, 'die'),
          raw,
          final: raw,
          rollerName: controller.name,
          outcome: 'pending',
          label: `Lord of the Pit rolled ${raw} (needs 4+ for 1 dmg)`,
        };
        pushStackItem(
          state,
          {
            id: allocUid(state, 'stk'),
            type: 'effect_roll',
            controllerId: controller.id,
            sourceDefId: 'lord_of_the_pit',
            targetMonsterUid: targetMon?.uid,
            title: `Lord of the Pit Roll (${raw} vs 4+)`,
            description: `On 4+, deals 1 dmg to ${targetMon ? MONSTER_MAP.get(targetMon.defId)?.name : 'monster'}.`,
            artId: 'item_lord_pit',
            rollValue: raw,
            rollDelta: 0,
            rollPurpose: 'azazel',
            evasionNeeded: 4,
          },
          false
        );
      }
      break;

    case 'cain_scry': {
      const c1 = drawLootCard(state);
      const c2 = drawLootCard(state);
      if (!c1) break;
      if (!c2) {
        state.lootDeck.push(c1);
        break;
      }
      if (controller.isBot) {
        // Put higher-value card on top
        state.lootDeck.unshift(c2);
        state.lootDeck.push(c1);
        addLog(state, `Sleight of Hand: ${controller.name} arranged the top of the Loot deck.`, 'info');
      } else {
        // Store temporarily in deck, prompt which goes on top
        state.lootDeck.push(c1, c2);
        state.pendingChoice = {
          id: allocUid(state, 'ch'),
          type: 'cain_peek',
          playerId: controller.id,
          prompt: 'Sleight of Hand: Choose which Loot card stays on TOP (other goes to bottom)',
          options: [c1, c2].map((c) => ({
            id: c.uid,
            label: LOOT_MAP.get(c.defId)?.name ?? c.defId,
            sublabel: LOOT_MAP.get(c.defId)?.shortHint,
            defId: c.defId,
            cardType: 'loot',
          })),
        };
      }
      break;
    }

    case 'lilith_cycle': {
      lootCards(state, controller, 1);
      if (controller.hand.length <= 1) break;
      if (controller.isBot) {
        const idx = pickWeakestHandIndex(controller.hand);
        const [ret] = controller.hand.splice(idx, 1);
        state.lootDeck.push(ret);
        addLog(state, `Incubus: ${controller.name} cycled 1 Loot card.`, 'info');
      } else {
        state.pendingChoice = {
          id: allocUid(state, 'ch'),
          type: 'lilith_return',
          playerId: controller.id,
          prompt: 'Incubus: Choose 1 card from your hand to place back on top of Loot deck',
          options: controller.hand.map((c) => ({
            id: c.uid,
            label: LOOT_MAP.get(c.defId)?.name ?? c.defId,
            sublabel: LOOT_MAP.get(c.defId)?.shortHint,
            defId: c.defId,
            cardType: 'loot',
          })),
        };
      }
      break;
    }

    case 'the_bone': {
      const bone = controller.items.find((i) => i.uid === stackItem.sourceUid);
      if (!bone) break;
      const mode = stackItem.extraParam ?? 'charge';
      if (mode === 'charge') {
        bone.counters = (bone.counters ?? 0) + 1;
        addLog(state, `The Bone charged to ${bone.counters} counter${bone.counters === 1 ? '' : 's'}!`, 'info');
      } else if (mode === 'roll_1' && (bone.counters ?? 0) >= 1) {
        bone.counters = (bone.counters ?? 0) - 1;
        const r = findTopRollOnStack(state, stackItem.targetStackId);
        if (r) {
          r.rollDelta = (r.rollDelta ?? 0) + 1;
          controller.stats.rollsModified += 1;
          addLog(state, `The Bone spent 1 counter for +1 to the roll!`, 'stack');
        }
      } else if (mode === 'dmg_1' && (bone.counters ?? 0) >= 2) {
        bone.counters = (bone.counters ?? 0) - 2;
        if (targetMonster) dealDamageToMonster(state, targetMonster, 1, controller);
      } else if (mode === 'soul_5' && (bone.counters ?? 0) >= 5) {
        // Exact v2 rule: The Bone requires 5 counters to turn into a Soul!
        const idx = controller.items.findIndex((i) => i.uid === bone.uid);
        if (idx !== -1) controller.items.splice(idx, 1);
        controller.souls.push({
          uid: bone.uid,
          name: 'The Bone',
          source: '5 Counters Ascended',
          value: 1,
          artId: 'item_the_bone',
        });
        state.decisiveMoment = `${controller.name} ascended The Bone (5 counters) into a Soul!`;
        addLog(state, `THE BONE ASCENDED (5 counters)! ${controller.name} gained +1 Soul!`, 'soul');
      }
      break;
    }

    case 'tech_x': {
      const tech = controller.items.find((i) => i.uid === stackItem.sourceUid);
      if (!tech) break;
      if ((tech.counters ?? 0) >= 3 && targetMonster) {
        const def = MONSTER_MAP.get(targetMonster.defId);
        if (def && def.tier !== 'megaboss') {
          tech.counters = (tech.counters ?? 3) - 3;
          addLog(state, `TECH X BLAST! ${controller.name} obliterated ${def.name}!`, 'soul');
          killMonster(state, targetMonster, controller);
          break;
        }
      }
      tech.counters = (tech.counters ?? 0) + 1;
      addLog(state, `Tech X charged (${tech.counters}/3 counters).`, 'info');
      break;
    }

    case 'glass_cannon': {
      let destroyed = false;
      for (const p of state.players) {
        const targetIt = stackItem.targetItemUid
          ? p.items.find((i) => i.uid === stackItem.targetItemUid)
          : p.id !== controller.id
          ? p.items.find((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal)
          : undefined;
        if (targetIt && !targetIt.isEternal && !ITEM_MAP.get(targetIt.defId)?.eternal) {
          destroyPlayerItem(state, p, targetIt.uid);
          destroyed = true;
          break;
        }
      }
      if (destroyed && rollD6(state) <= 3 && stackItem.sourceUid) {
        destroyPlayerItem(state, controller, stackItem.sourceUid);
        addLog(state, `Glass Cannon shattered from the recoil!`, 'death');
      }
      break;
    }

    case 'cycle_shop_2c': {
      if (state.shopSlots[0]) {
        state.treasureDiscard.push(state.shopSlots[0]);
        state.shopSlots[0] = null;
        refillShopSlot(state, 0);
      }
      controller.coins += 2;
      addLog(state, `Mom's Shovel cycled Shop Slot 1 and dug up +2¢!`, 'info');
      break;
    }

    case 'flush_monster': {
      const idx = state.monsterSlots.findIndex((m) => m && m.uid === targetMonster?.uid && m.uid !== state.combat?.monsterUid);
      if (idx !== -1 && state.monsterSlots[idx]) {
        const flushed = state.monsterSlots[idx]!;
        state.monsterDiscard.push({ uid: flushed.uid, defId: flushed.defId });
        state.monsterSlots[idx] = null;
        refillMonsterSlot(state, idx);
        addLog(state, `Flush! ${controller.name} flushed ${MONSTER_MAP.get(flushed.defId)?.name} down the drain!`, 'info');
      }
      break;
    }

    case 'razor_blade':
      if (controller.hp > 1) {
        controller.hp -= 1;
        controller.tempAtkMod += 1;
        addLog(state, `Razor Blade: ${controller.name} paid 1 HP for +1 ATK this turn!`, 'combat');
      }
      break;

    case 'pill_blue':
    case 'pill_red':
    case 'crooked_penny':
    case 'pandoras_box':
    case 'book_of_sin':
    case 'portable_slot': {
      if (effect === 'pandoras_box' && stackItem.sourceUid) {
        destroyPlayerItem(state, controller, stackItem.sourceUid);
      }
      const raw = rollD6(state);
      const purpose =
        effect === 'pill_blue' || effect === 'pill_red'
          ? 'pill'
          : effect === 'crooked_penny'
          ? 'crooked_penny'
          : effect === 'pandoras_box'
          ? 'pandora'
          : 'wheel';
      state.lastDiceEvent = {
        id: allocUid(state, 'die'),
        raw,
        final: raw,
        rollerName: controller.name,
        outcome: 'pending',
        label: `${stackItem.title} rolled ${raw} (on stack)`,
      };
      pushStackItem(
        state,
        {
          id: allocUid(state, 'stk'),
          type: 'effect_roll',
          controllerId: controller.id,
          sourceDefId: stackItem.sourceDefId,
          title: `${stackItem.title} Roll (${raw})`,
          description: `Rolled a ${raw}! Anyone may modify before it resolves.`,
          artId: stackItem.artId,
          rollValue: raw,
          rollDelta: 0,
          rollPurpose: purpose,
        },
        false
      );
      break;
    }

    default:
      break;
  }
}

export function checkStateBasedActions(state: MatchState): void {
  if (state.phase === 'victory') return;

  // Check Bonus Souls (Greed 25¢, Gluttony 10+ Loot, Guppy 2+ Guppy items)
  for (const p of state.players) {
    if (!state.bonusSouls.soul_of_greed.claimedBy && p.coins >= 25) {
      state.bonusSouls.soul_of_greed.claimedBy = p.id;
      p.souls.push({
        uid: allocUid(state, 'bs'),
        name: 'Soul of Greed',
        source: '25¢+ Hoard',
        value: 1,
        artId: 'soul_greed',
      });
      state.decisiveMoment = `${p.name} hoarded ${p.coins}¢ and claimed the Soul of Greed!`;
      addLog(state, `BONUS SOUL! ${p.name} claimed Soul of Greed (25¢+)!`, 'soul');
    }
    if (!state.bonusSouls.soul_of_gluttony.claimedBy && p.hand.length >= 10) {
      state.bonusSouls.soul_of_gluttony.claimedBy = p.id;
      p.souls.push({
        uid: allocUid(state, 'bs'),
        name: 'Soul of Gluttony',
        source: '10+ Loot Hand',
        value: 1,
        artId: 'soul_gluttony',
      });
      state.decisiveMoment = `${p.name} hoarded ${p.hand.length} Loot cards and claimed the Soul of Gluttony!`;
      addLog(state, `BONUS SOUL! ${p.name} claimed Soul of Gluttony (10+ Loot)!`, 'soul');
    }
    if (!state.bonusSouls.soul_of_guppy.claimedBy && getGuppyCount(p) >= 2) {
      state.bonusSouls.soul_of_guppy.claimedBy = p.id;
      p.souls.push({
        uid: allocUid(state, 'bs'),
        name: 'Soul of Guppy',
        source: '2+ Guppy Items',
        value: 1,
        artId: 'soul_guppy',
      });
      state.decisiveMoment = `${p.name} assembled Guppy and claimed the Soul of Guppy!`;
      addLog(state, `BONUS SOUL! ${p.name} claimed Soul of Guppy (2+ Guppy items)!`, 'soul');
    }
  }

  // Check Victory!
  const winner = state.players.find((p) => getTotalSouls(p) >= state.soulTarget);
  if (winner) {
    state.phase = 'victory';
    state.winnerId = winner.id;
    state.winningReason = `${winner.name} reached ${getTotalSouls(winner)} Souls (${winner.souls.map((s) => s.name).join(', ')})!`;
    state.stack = [];
    state.pendingChoice = null;
    state.combat = null;
    addLog(state, `VICTORY! ${state.winningReason}`, 'soul');
  }
}

// ---------- End Phase & Turn Transition ----------

function proceedToEndPhase(state: MatchState): void {
  const active = state.players[state.activePlayerIndex];
  if (!active) return;

  // 1. Hand Limit check (max 10 Loot cards)
  if (active.hand.length > 10) {
    if (active.isBot) {
      while (active.hand.length > 10) {
        const idx = pickWeakestHandIndex(active.hand);
        const [d] = active.hand.splice(idx, 1);
        state.lootDiscard.push(d);
      }
      addLog(state, `${active.name} discarded down to 10 Loot cards.`, 'info');
    } else {
      state.pendingChoice = {
        id: allocUid(state, 'ch'),
        type: 'hand_limit_discard',
        playerId: active.id,
        prompt: `Hand Limit (10): Discard down to 10 Loot cards (${active.hand.length - 10} remaining)`,
        options: active.hand.map((c) => ({
          id: c.uid,
          label: LOOT_MAP.get(c.defId)?.name ?? c.defId,
          sublabel: LOOT_MAP.get(c.defId)?.shortHint,
          defId: c.defId,
          cardType: 'loot',
        })),
      };
      return;
    }
  }

  // 2. Requiem Room Swap option if a monster died this turn
  if (state.monsterDiedThisTurn && state.roomDeck.length > 0) {
    state.monsterDiedThisTurn = false;
    if (active.isBot) {
      if (nextRand(state) < 0.45) {
        swapActiveRoom(state, active);
      }
    } else {
      const currentRoom = state.activeRoomId ? ROOM_MAP.get(state.activeRoomId) : null;
      state.pendingChoice = {
        id: allocUid(state, 'ch'),
        type: 'room_swap',
        playerId: active.id,
        prompt: `A monster died this turn! Keep "${currentRoom?.name ?? 'current room'}" or cycle to a new Room?`,
        options: [
          { id: 'keep', label: `Keep ${currentRoom?.name ?? 'Room'}`, sublabel: currentRoom?.shortHint },
          { id: 'swap', label: 'Reveal New Room', sublabel: 'Discard current Room & draw next from Room Deck' },
        ],
      };
      return;
    }
  }

  // 3. Heal all players & surviving monsters to full HP
  for (const p of state.players) {
    p.maxHp = getEffectiveMaxHp(p);
    p.hp = p.maxHp;
    p.tempAtkMod = 0;
    p.tempRollMod = 0;
    p.damagePrevent = 0;
    p.deadThisTurn = false;
  }
  for (const m of state.monsterSlots) {
    if (m) m.damage = 0;
  }

  // 4. Advance turn clockwise
  state.activePlayerIndex = (state.activePlayerIndex + 1) % state.players.length;
  state.turnNumber += 1;
  state.combat = null;
  beginTurn(state, false);
}

function swapActiveRoom(state: MatchState, active: PlayerState): void {
  if (state.activeRoomId) state.roomDiscard.push(state.activeRoomId);
  if (state.roomDeck.length === 0 && state.roomDiscard.length > 0) {
    state.roomDeck = shuffle(state, state.roomDiscard);
    state.roomDiscard = [];
  }
  state.activeRoomId = state.roomDeck.pop() ?? null;
  const nextRoom = state.activeRoomId ? ROOM_MAP.get(state.activeRoomId) : null;
  addLog(state, `${active.name} shifted the Basement into: ${nextRoom?.name ?? 'Unknown Room'} (${nextRoom?.shortHint ?? ''})!`, 'room');
}

// ---------- Main Action Dispatcher ----------

export function dispatchAction(state: MatchState, action: GameAction): { ok: boolean; error?: string } {
  const player = getPlayer(state, action.playerId);
  if (!player) return { ok: false, error: 'Unknown player.' };

  // Public Breakable Bribes (happen outside the stack!)
  if (action.type === 'OFFER_BRIBE') {
    if (state.phase !== 'action') return { ok: false, error: 'Bribes only allowed during active play.' };
    const recipient = getPlayer(state, action.toPlayerId);
    if (!recipient || recipient.id === player.id) return { ok: false, error: 'Invalid bribe recipient.' };
    const amt = Math.max(1, Math.min(player.coins, Math.floor(action.coins)));
    if (amt <= 0 || player.coins < amt) return { ok: false, error: 'Not enough coins to bribe.' };
    // Replace any open offer from same sender
    for (const b of state.bribes) {
      if (b.fromPlayerId === player.id && b.status === 'open') b.status = 'expired';
    }
    const offer = {
      id: allocUid(state, 'br'),
      fromPlayerId: player.id,
      toPlayerId: recipient.id,
      coins: amt,
      promise: action.promise.slice(0, 80),
      createdAtRev: state.version,
      status: 'open' as const,
    };
    state.bribes.push(offer);
    addLog(state, `BARTER: ${player.name} offers ${recipient.name} ${amt}¢ — "${offer.promise}"`, 'bribe');
    state.version += 1;
    return { ok: true };
  }

  if (action.type === 'RESPOND_BRIBE') {
    const offer = state.bribes.find((b) => b.id === action.bribeId && b.status === 'open');
    if (!offer || offer.toPlayerId !== player.id) return { ok: false, error: 'Offer no longer open.' };
    const sender = getPlayer(state, offer.fromPlayerId);
    if (!sender) return { ok: false, error: 'Sender missing.' };
    if (action.accept && sender.coins >= offer.coins) {
      sender.coins -= offer.coins;
      player.coins += offer.coins;
      sender.stats.bribesPaid += offer.coins;
      offer.status = 'accepted';
      addLog(state, `DEAL STRUCK! ${sender.name} paid ${player.name} ${offer.coins}¢ for a promise ("${offer.promise}") — non-binding!`, 'bribe');
      checkStateBasedActions(state);
    } else {
      offer.status = 'declined';
      addLog(state, `${player.name} declined ${sender.name}'s ${offer.coins}¢ bribe.`, 'bribe');
    }
    state.version += 1;
    return { ok: true };
  }

  if (action.type === 'TOGGLE_YIELD') {
    player.yieldUntilStackClears = action.enabled;
    if (action.enabled && getPriorityHolderId(state) === player.id && state.stack.length > 0) {
      autoAdvancePriority(state);
    }
    state.version += 1;
    return { ok: true };
  }

  if (action.type === 'TOGGLE_FULL_CONTROL') {
    player.fullControl = action.enabled;
    state.version += 1;
    return { ok: true };
  }

  // Character Draft
  if (action.type === 'DRAFT_CHARACTER') {
    if (state.phase !== 'draft') return { ok: false, error: 'Not in draft phase.' };
    if (player.characterId) return { ok: false, error: 'Already drafted.' };
    if (!player.draftOptions.includes(action.characterId)) return { ok: false, error: 'Character not in your draft pool.' };
    const char = CHARACTER_MAP.get(action.characterId);
    if (!char) return { ok: false, error: 'Invalid character.' };

    player.characterId = char.id;
    player.hp = char.hp;
    player.maxHp = char.hp;
    player.baseAtk = char.atk;
    if (char.startingSouls) {
      player.souls.push({
        uid: allocUid(state, 'soul'),
        name: `${char.name}'s Soul`,
        source: 'Eternal Starting Soul',
        value: char.startingSouls,
        artId: 'soul_eternal',
      });
    }

    if (char.id === 'eden') {
      const picks: CardInstance[] = [];
      for (let i = 0; i < 3; i++) {
        const c = drawTreasureCard(state);
        if (c) picks.push(c);
      }
      player.edenOptions = picks.map((p) => p.defId);
      // Put drawn options back into pending choice (not lost)
      if (player.isBot && picks.length > 0) {
        const chosen = picks[0];
        chosen.isEternal = true;
        grantTreasure(state, player, chosen);
        player.edenOptions = [];
        for (let i = 1; i < picks.length; i++) state.treasureDeck.unshift(picks[i]);
      } else if (picks.length > 0) {
        // Keep them in treasureDiscard temporarily? No, store defIds in edenOptions and create card on pick
        for (const p of picks) state.treasureDeck.unshift(p);
        state.pendingChoice = {
          id: allocUid(state, 'ch'),
          type: 'eden_treasure_draft',
          playerId: player.id,
          prompt: 'Eden: Choose 1 Treasure to become your Eternal Starting Item!',
          options: picks.map((c) => ({
            id: c.defId,
            label: ITEM_MAP.get(c.defId)?.name ?? c.defId,
            sublabel: ITEM_MAP.get(c.defId)?.shortHint,
            defId: c.defId,
            cardType: 'treasure',
          })),
        };
      }
    } else {
      player.items.push({
        uid: allocUid(state, 'et'),
        defId: char.startingItemId,
        tapped: false,
        counters: 0,
        isEternal: true,
      });
    }

    addLog(state, `${player.name} drafted ${char.name}!`, 'info');
    finalizeDraftIfReady(state);
    state.version += 1;
    return { ok: true };
  }

  // Pending Choice Resolution
  if (action.type === 'RESOLVE_CHOICE') {
    const ch = state.pendingChoice;
    if (!ch || ch.id !== action.choiceId || ch.playerId !== player.id) {
      return { ok: false, error: 'No matching pending choice.' };
    }
    const valid = ch.options.find((o) => o.id === action.optionId);
    if (!valid) return { ok: false, error: 'Invalid choice option.' };

    state.pendingChoice = null;

    if (ch.type === 'eden_treasure_draft') {
      // Remove chosen card from treasureDeck if present & make eternal
      const idx = state.treasureDeck.findIndex((c) => c.defId === action.optionId);
      const card = idx !== -1 ? state.treasureDeck.splice(idx, 1)[0] : { uid: allocUid(state, 'et'), defId: action.optionId };
      card.isEternal = true;
      grantTreasure(state, player, card);
      player.edenOptions = [];
      finalizeDraftIfReady(state);
    } else if (ch.type === 'death_penalty_loot') {
      const idx = player.hand.findIndex((c) => c.uid === action.optionId);
      if (idx !== -1) {
        const [disc] = player.hand.splice(idx, 1);
        state.lootDiscard.push(disc);
        addLog(state, `${player.name} discarded ${LOOT_MAP.get(disc.defId)?.name} to death.`, 'death');
      }
      finishDeathItemPenaltyAndTriggers(state, player);
      autoAdvancePriority(state);
    } else if (ch.type === 'death_penalty_item') {
      destroyPlayerItem(state, player, action.optionId);
      applyPostDeathTriggers(state, player);
      autoAdvancePriority(state);
    } else if (ch.type === 'hand_limit_discard') {
      const idx = player.hand.findIndex((c) => c.uid === action.optionId);
      if (idx !== -1) {
        const [disc] = player.hand.splice(idx, 1);
        state.lootDiscard.push(disc);
      }
      proceedToEndPhase(state);
    } else if (ch.type === 'room_swap') {
      if (action.optionId === 'swap') {
        swapActiveRoom(state, player);
      }
      proceedToEndPhase(state);
    } else if (ch.type === 'cain_peek') {
      const topTwo = state.lootDeck.splice(-2, 2);
      const keepTop = topTwo.find((c) => c.uid === action.optionId) ?? topTwo[0];
      const other = topTwo.find((c) => c.uid !== keepTop?.uid);
      if (other) state.lootDeck.unshift(other);
      if (keepTop) state.lootDeck.push(keepTop);
      addLog(state, `Sleight of Hand: ${player.name} stacked the top of the Loot deck.`, 'info');
      autoAdvancePriority(state);
    } else if (ch.type === 'lilith_return') {
      const idx = player.hand.findIndex((c) => c.uid === action.optionId);
      if (idx !== -1) {
        const [ret] = player.hand.splice(idx, 1);
        state.lootDeck.push(ret);
        addLog(state, `Incubus: ${player.name} tucked 1 Loot card onto the deck.`, 'info');
      }
      autoAdvancePriority(state);
    }

    state.version += 1;
    return { ok: true };
  }

  if (state.phase !== 'action' || state.pendingChoice) {
    return { ok: false, error: 'Action unavailable right now.' };
  }

  const holderId = getPriorityHolderId(state);
  if (holderId !== player.id) {
    return { ok: false, error: 'You do not currently hold priority.' };
  }

  // Pass Priority on Stack
  if (action.type === 'PASS_PRIORITY') {
    if (state.stack.length === 0) return { ok: false, error: 'Stack is empty.' };
    if (!state.priorityPassedIds.includes(player.id)) {
      state.priorityPassedIds.push(player.id);
    }
    state.priorityIndex += 1;
    autoAdvancePriority(state);
    state.version += 1;
    return { ok: true };
  }

  // Play Loot Card
  if (action.type === 'PLAY_LOOT') {
    const idx = player.hand.findIndex((c) => c.uid === action.cardUid);
    if (idx === -1) return { ok: false, error: 'Card not in hand.' };
    const card = player.hand[idx];
    if (!canPlayLootCardNow(state, player, card)) return { ok: false, error: 'Cannot play that Loot card now.' };

    const isActive = state.players[state.activePlayerIndex]?.id === player.id;
    if (isActive && state.stack.length === 0 && player.freeLootPlaysLeft > 0) {
      player.freeLootPlaysLeft -= 1;
    } else if (!player.characterTapped) {
      player.characterTapped = true;
    } else {
      return { ok: false, error: 'No Loot plays left.' };
    }

    player.hand.splice(idx, 1);
    const def = LOOT_MAP.get(card.defId)!;
    const tgtPlayer = action.targetPlayerId ? getPlayer(state, action.targetPlayerId)?.name : null;
    const tgtMon = action.targetMonsterUid
      ? MONSTER_MAP.get(state.monsterSlots.find((m) => m?.uid === action.targetMonsterUid)?.defId ?? '')?.name
      : null;
    const tgtLabel = tgtPlayer ? ` → ${tgtPlayer}` : tgtMon ? ` → ${tgtMon}` : '';
    addLog(state, `${player.name} played ${def.name}${tgtLabel}!`, 'stack');

    pushStackItem(
      state,
      {
        id: allocUid(state, 'stk'),
        type: 'loot',
        controllerId: player.id,
        sourceUid: card.uid,
        sourceDefId: def.id,
        title: `${def.name}${tgtLabel}`,
        description: `${def.shortHint}${tgtLabel}`,
        artId: def.artId,
        targetPlayerId: action.targetPlayerId,
        targetMonsterUid: action.targetMonsterUid,
        targetStackId: action.targetStackId,
        targetItemUid: action.targetItemUid,
        extraParam: action.extraParam,
      },
      true
    );
    state.version += 1;
    return { ok: true };
  }

  // Activate Item (Tap)
  if (action.type === 'ACTIVATE_ITEM') {
    const item = player.items.find((i) => i.uid === action.itemUid);
    if (!item) return { ok: false, error: 'Item not found.' };
    if (!canActivateItemNow(state, player, item)) return { ok: false, error: 'Cannot activate that item now.' };
    const def = ITEM_MAP.get(item.defId)!;
    item.tapped = true;
    addLog(state, `${player.name} activated ${def.name}!`, 'stack');

    pushStackItem(
      state,
      {
        id: allocUid(state, 'stk'),
        type: 'item_active',
        controllerId: player.id,
        sourceUid: item.uid,
        sourceDefId: def.id,
        title: def.name,
        description: def.shortHint,
        artId: def.artId,
        targetPlayerId: action.targetPlayerId,
        targetMonsterUid: action.targetMonsterUid,
        targetStackId: action.targetStackId,
        targetItemUid: action.targetItemUid,
        extraParam: action.extraParam ?? (def.id === 'the_bone' ? 'charge' : undefined),
      },
      true
    );
    state.version += 1;
    return { ok: true };
  }

  // Paid Item Ability
  if (action.type === 'PAY_ITEM') {
    const item = player.items.find((i) => i.uid === action.itemUid);
    if (!item) return { ok: false, error: 'Item not found.' };
    if (!canPayItemNow(state, player, item)) return { ok: false, error: 'Cannot use paid ability now.' };
    const def = ITEM_MAP.get(item.defId)!;
    if (def.id === 'the_bone') {
      const c = item.counters ?? 0;
      const mode = action.mode ?? 'dmg_1';
      if (mode === 'soul_5' && c < 5) return { ok: false, error: 'The Bone requires 5 counters to become a Soul.' };
      if (mode === 'dmg_1' && c < 2) return { ok: false, error: 'The Bone requires 2 counters to deal 1 damage.' };
      if (mode === 'roll_1' && (c < 1 || !findTopRollOnStack(state))) {
        return { ok: false, error: 'The Bone requires 1 counter and a die on the stack.' };
      }
    }
    if (def.paidCostCoins) {
      if (player.coins < def.paidCostCoins) return { ok: false, error: 'Not enough coins.' };
      player.coins -= def.paidCostCoins;
    }
    addLog(state, `${player.name} triggered ${def.name} (${action.mode ?? 'paid'})!`, 'stack');

    pushStackItem(
      state,
      {
        id: allocUid(state, 'stk'),
        type: 'item_paid',
        controllerId: player.id,
        sourceUid: item.uid,
        sourceDefId: def.id,
        title: def.name,
        description: action.mode === 'soul_5' ? 'Ascend 5 counters into a Soul!' : def.shortHint,
        artId: def.artId,
        targetPlayerId: action.targetPlayerId,
        targetMonsterUid: action.targetMonsterUid,
        targetStackId: action.targetStackId,
        extraParam: action.mode,
      },
      true
    );
    state.version += 1;
    return { ok: true };
  }

  // Below actions require empty Stack and being Active Player
  if (state.stack.length > 0) {
    return { ok: false, error: 'Resolve the Stack first.' };
  }
  const active = state.players[state.activePlayerIndex];
  if (active.id !== player.id) {
    return { ok: false, error: 'Only the active player can take turn actions.' };
  }

  // Attack Monster
  if (action.type === 'ATTACK_MONSTER') {
    if (state.combat) return { ok: false, error: 'Already in combat.' };
    if (player.attacksLeft <= 0 || player.deadThisTurn) return { ok: false, error: 'No attacks remaining.' };

    let slotIdx = action.slotIndex;
    if (slotIdx === -1) {
      // Attack Top of Monster Deck!
      const topCard = drawMonsterCard(state);
      if (!topCard) return { ok: false, error: 'Monster deck is empty.' };
      const topDef = MONSTER_MAP.get(topCard.defId);
      if (topDef?.tier === 'event') {
        resolveMonsterEvent(state, player, topCard);
        checkStateBasedActions(state);
        state.version += 1;
        return { ok: true };
      }
      // Place into open slot or cover slot 0
      slotIdx = state.monsterSlots[0] === null ? 0 : state.monsterSlots[1] === null ? 1 : 0;
      if (state.monsterSlots[slotIdx]) {
        const prev = state.monsterSlots[slotIdx]!;
        state.monsterDiscard.push({ uid: prev.uid, defId: prev.defId });
      }
      state.monsterSlots[slotIdx] = createActiveMonster(topCard);
      addLog(state, `${player.name} braved the dark and revealed ${topDef?.name}!`, 'combat');
    }

    const mon = state.monsterSlots[slotIdx];
    if (!mon) return { ok: false, error: 'Empty monster slot.' };
    const monDef = MONSTER_MAP.get(mon.defId)!;

    player.attacksLeft -= 1;
    state.combat = {
      attackerId: player.id,
      monsterUid: mon.uid,
      slotIndex: slotIdx,
      rollsMade: 0,
    };
    addLog(state, `${player.name} attacks ${monDef.name} (${monDef.hp - mon.damage} HP, ${monDef.evasion}+ to hit)!`, 'combat');

    // Immediately roll the opening D6 onto the Stack!
    pushCombatRoll(state, player, mon);
    state.version += 1;
    return { ok: true };
  }

  // Follow-up Combat Roll
  if (action.type === 'ROLL_COMBAT') {
    if (!state.combat || state.combat.attackerId !== player.id) {
      return { ok: false, error: 'Not currently in combat.' };
    }
    const mon = state.monsterSlots.find((m) => m?.uid === state.combat?.monsterUid);
    if (!mon) {
      state.combat = null;
      return { ok: false, error: 'Monster is gone.' };
    }
    pushCombatRoll(state, player, mon);
    state.version += 1;
    return { ok: true };
  }

  // Purchase Treasure from Shop
  if (action.type === 'PURCHASE_SHOP') {
    if (state.combat) return { ok: false, error: 'Finish combat before shopping.' };
    if (player.purchasesLeft <= 0 || player.deadThisTurn) return { ok: false, error: 'No purchases remaining.' };
    const cost = getShopCost(state, player);
    if (player.coins < cost) return { ok: false, error: `Need ${cost}¢ to purchase.` };

    let picked: CardInstance | null = null;
    if (action.slotIndex === -1) {
      picked = drawTreasureCard(state);
    } else if (action.slotIndex === 0 || action.slotIndex === 1) {
      picked = state.shopSlots[action.slotIndex];
      if (!picked) return { ok: false, error: 'Shop slot empty.' };
      state.shopSlots[action.slotIndex] = null;
      refillShopSlot(state, action.slotIndex);
    }
    if (!picked) return { ok: false, error: 'Treasure deck empty.' };

    player.coins -= cost;
    player.purchasesLeft -= 1;
    addLog(state, `${player.name} spent ${cost}¢ in the Shop.`, 'info');
    grantTreasure(state, player, picked);
    checkStateBasedActions(state);
    state.version += 1;
    return { ok: true };
  }

  // Blitz Comeback Action: Scavenge (once per match if 0 non-eternals & trailing by 1+ Soul)
  if (action.type === 'SCAVENGE') {
    if (state.mode !== 'blitz') return { ok: false, error: 'Scavenge is a Blitz comeback rule.' };
    if (state.combat || player.attacksLeft <= 0 || player.scavengeUsed) {
      return { ok: false, error: 'Scavenge unavailable.' };
    }
    const nonEternals = player.items.filter((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal);
    const maxSouls = Math.max(...state.players.map(getTotalSouls));
    if (nonEternals.length > 0 || getTotalSouls(player) >= maxSouls) {
      return { ok: false, error: 'Scavenge requires 0 non-Eternal items and trailing in Souls.' };
    }
    player.attacksLeft -= 1;
    player.scavengeUsed = true;
    lootCards(state, player, 2);
    if (player.hand.length > 0) {
      const idx = pickWeakestHandIndex(player.hand);
      const [disc] = player.hand.splice(idx, 1);
      state.lootDiscard.push(disc);
    }
    addLog(state, `SCAVENGE! ${player.name} looted 2 and discarded 1 to climb back in!`, 'info');
    checkStateBasedActions(state);
    state.version += 1;
    return { ok: true };
  }

  // End Turn
  if (action.type === 'END_TURN') {
    if (state.combat) return { ok: false, error: 'Finish combat before ending turn.' };
    proceedToEndPhase(state);
    state.version += 1;
    return { ok: true };
  }

  return { ok: false, error: 'Unhandled action.' };
}

function pushCombatRoll(state: MatchState, attacker: PlayerState, mon: ActiveMonster): void {
  const monDef = MONSTER_MAP.get(mon.defId)!;
  const raw = rollD6(state);
  const passiveBonus = getPassiveRollBonus(state, attacker, true);
  const needed = Math.max(1, monDef.evasion + mon.evasionMod);
  const previewFinal = Math.max(1, Math.min(6, raw + passiveBonus));

  const id = allocUid(state, 'stk');
  state.lastDiceEvent = {
    id,
    raw,
    final: previewFinal,
    rollerName: attacker.name,
    outcome: 'pending',
    label: `Rolled ${raw}${passiveBonus ? ` (+${passiveBonus})` : ''} vs ${needed}+ (${previewFinal >= needed ? 'Would HIT' : 'Would MISS'})`,
  };

  addLog(
    state,
    `${attacker.name} rolled a ${raw} against ${monDef.name} (needs ${needed}+${passiveBonus ? `, +${passiveBonus} passive` : ''}) — on the Stack!`,
    'combat'
  );

  pushStackItem(
    state,
    {
      id,
      type: 'combat_roll',
      controllerId: attacker.id,
      targetMonsterUid: mon.uid,
      title: `Attack Roll: ${raw} vs ${monDef.name} (${needed}+)`,
      description: `${attacker.name} rolled ${raw}. Modify or Pass before damage lands!`,
      artId: monDef.artId,
      rollValue: raw,
      rollDelta: 0,
      rollPurpose: 'attack',
      evasionNeeded: needed,
    },
    false
  );
}

// ---------- Seat-Scoped Projection (ZERO Hidden Hand Leaks!) ----------

export function computeLegalSummary(state: MatchState, viewerId: string): LegalActionSummary {
  const player = getPlayer(state, viewerId);
  const empty: LegalActionSummary = {
    canPassPriority: false,
    canRespond: false,
    canEndTurn: false,
    canAttack: false,
    canPurchase: false,
    canScavenge: false,
    canRollCombat: false,
    canTapCharacterForLoot: false,
    playableLootUids: [],
    activatableItemUids: [],
    paidItemUids: [],
    hasPendingChoice: false,
    canBribe: false,
    shopCost: 10,
  };
  if (!player || state.phase !== 'action') return empty;

  const shopCost = getShopCost(state, player);
  const hasPendingChoice = state.pendingChoice?.playerId === viewerId;
  if (hasPendingChoice) {
    return { ...empty, hasPendingChoice: true, shopCost };
  }
  if (state.pendingChoice) {
    return { ...empty, shopCost };
  }

  const holderId = getPriorityHolderId(state);
  const hasPriority = holderId === viewerId;
  const isActive = state.players[state.activePlayerIndex]?.id === viewerId;
  const stackEmpty = state.stack.length === 0;

  const playableLootUids = hasPriority
    ? player.hand.filter((c) => canPlayLootCardNow(state, player, c)).map((c) => c.uid)
    : [];
  const activatableItemUids = hasPriority
    ? player.items.filter((i) => canActivateItemNow(state, player, i)).map((i) => i.uid)
    : [];
  const paidItemUids = hasPriority
    ? player.items.filter((i) => canPayItemNow(state, player, i)).map((i) => i.uid)
    : [];

  const nonEternals = player.items.filter((i) => !i.isEternal && !ITEM_MAP.get(i.defId)?.eternal);
  const maxSouls = Math.max(...state.players.map(getTotalSouls));

  return {
    canPassPriority: hasPriority && !stackEmpty,
    canRespond: hasPriority && !stackEmpty && (playableLootUids.length > 0 || activatableItemUids.length > 0 || paidItemUids.length > 0),
    canEndTurn: isActive && stackEmpty && state.combat === null,
    canAttack: isActive && stackEmpty && state.combat === null && player.attacksLeft > 0 && !player.deadThisTurn,
    canPurchase: isActive && stackEmpty && state.combat === null && player.purchasesLeft > 0 && player.coins >= shopCost && !player.deadThisTurn,
    canScavenge:
      state.mode === 'blitz' &&
      isActive &&
      stackEmpty &&
      state.combat === null &&
      player.attacksLeft > 0 &&
      !player.scavengeUsed &&
      !player.deadThisTurn &&
      nonEternals.length === 0 &&
      getTotalSouls(player) < maxSouls,
    canRollCombat: isActive && stackEmpty && state.combat?.attackerId === viewerId && !player.deadThisTurn,
    canTapCharacterForLoot: !player.characterTapped && !player.deadThisTurn,
    playableLootUids,
    activatableItemUids,
    paidItemUids,
    hasPendingChoice: false,
    canBribe: player.coins > 0 && state.players.length > 1,
    shopCost,
  };
}

export function projectClientView(state: MatchState, viewerId: string): ClientMatchView {
  const players: PublicPlayerView[] = state.players.map((p) => {
    const isSelf = p.id === viewerId;
    return {
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      personality: p.personality,
      connected: p.connected,
      characterId: p.characterId,
      characterTapped: p.characterTapped,
      hp: p.hp,
      maxHp: p.maxHp,
      effectiveAtk: getEffectiveAtk(state, p),
      tempRollMod: getPassiveRollBonus(state, p, true),
      damagePrevent: p.damagePrevent,
      coins: p.coins,
      handCount: p.hand.length,
      hand: isSelf ? p.hand : null,
      items: p.items,
      souls: p.souls,
      totalSouls: getTotalSouls(p),
      guppyCount: getGuppyCount(p),
      freeLootPlaysLeft: p.freeLootPlaysLeft,
      attacksLeft: p.attacksLeft,
      purchasesLeft: p.purchasesLeft,
      scavengeUsed: p.scavengeUsed,
      deadThisTurn: p.deadThisTurn,
      yieldUntilStackClears: p.yieldUntilStackClears,
      fullControl: p.fullControl,
      draftOptions: isSelf ? p.draftOptions : null,
      edenOptions: isSelf ? p.edenOptions : null,
      stats: p.stats,
    };
  });

  // Hide private choices (like Cain peek or discard hand) from non-owners
  const publicChoice =
    state.pendingChoice && state.pendingChoice.playerId === viewerId
      ? state.pendingChoice
      : state.pendingChoice
      ? {
          id: state.pendingChoice.id,
          type: state.pendingChoice.type,
          playerId: state.pendingChoice.playerId,
          prompt: `Waiting for ${getPlayer(state, state.pendingChoice.playerId)?.name ?? 'player'} to choose...`,
          options: [],
        }
      : null;

  return {
    version: state.version,
    viewerId,
    mode: state.mode,
    soulTarget: state.soulTarget,
    phase: state.phase,
    turnNumber: state.turnNumber,
    activePlayerId: state.players[state.activePlayerIndex]?.id ?? '',
    priorityHolderId: getPriorityHolderId(state),
    monsterDiedThisTurn: state.monsterDiedThisTurn,
    players,
    deckCounts: {
      loot: state.lootDeck.length,
      treasure: state.treasureDeck.length,
      monster: state.monsterDeck.length,
      room: state.roomDeck.length,
    },
    shopSlots: state.shopSlots,
    monsterSlots: state.monsterSlots,
    activeRoomId: state.activeRoomId,
    bonusSouls: state.bonusSouls,
    combat: state.combat,
    stack: state.stack,
    pendingChoice: publicChoice,
    bribes: state.bribes.filter((b) => b.status === 'open').slice(-4),
    winnerId: state.winnerId,
    winningReason: state.winningReason,
    decisiveMoment: state.decisiveMoment,
    log: state.log.slice(-30),
    legal: computeLegalSummary(state, viewerId),
    lastDiceEvent: state.lastDiceEvent,
  };
}
