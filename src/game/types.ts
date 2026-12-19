export type GameMode = 'classic' | 'blitz';
export type BotPersonality = 'greedy' | 'schemer' | 'aggressive';
export type CardDeckType = 'character' | 'eternal' | 'treasure' | 'loot' | 'monster' | 'room' | 'bonus_soul';

export type ItemKind = 'active' | 'passive' | 'paid' | 'trinket';

export interface CharacterDef {
  id: string;
  name: string;
  hp: number;
  atk: number;
  startingItemId: string;
  startingSouls?: number;
  startingLootBonus?: number;
  verb: string;
  tagline: string;
  artId: string;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  eternal?: boolean;
  isGuppy?: boolean;
  artId: string;
  text: string;
  shortHint: string;
  effect: string;
  needsTarget?: 'none' | 'player' | 'other_player' | 'monster' | 'any_target' | 'roll' | 'item_destroy' | 'roll_delta' | 'bone_mode';
  paidCostCoins?: number;
  paidCostCounters?: number;
  atkBonus?: number;
  hpBonus?: number;
  rollBonus?: number;
  shopDiscount?: number;
  extraLootPlay?: number;
  extraAttack?: number;
  extraPurchase?: number;
}

export interface LootDef {
  id: string;
  name: string;
  category: 'coin' | 'bomb' | 'heart' | 'battery' | 'pill' | 'tarot' | 'rune' | 'trinket' | 'special';
  copies: number;
  artId: string;
  text: string;
  shortHint: string;
  effect: string;
  needsTarget?: 'none' | 'player' | 'other_player' | 'monster' | 'any_target' | 'roll' | 'stack_item' | 'shop_or_deck' | 'item_destroy';
  soulValue?: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  tier: 'basic' | 'mid' | 'boss' | 'megaboss' | 'event';
  hp: number;
  evasion: number;
  atk: number;
  souls: number;
  artId: string;
  rewardText: string;
  rewardCoins?: number;
  rewardLoot?: number;
  rewardTreasures?: number;
  text?: string;
  special?: string;
}

export interface RoomDef {
  id: string;
  name: string;
  artId: string;
  text: string;
  shortHint: string;
  effect: string;
}

export interface BonusSoulDef {
  id: 'soul_of_greed' | 'soul_of_gluttony' | 'soul_of_guppy';
  name: string;
  artId: string;
  requirement: string;
  threshold: number;
}

export interface CardInstance {
  uid: string;
  defId: string;
  tapped?: boolean;
  counters?: number;
  isEternal?: boolean;
}

export interface ActiveMonster {
  uid: string;
  defId: string;
  damage: number;
  atkMod: number;
  evasionMod: number;
}

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  personality?: BotPersonality;
  connected: boolean;
  characterId: string | null;
  characterTapped: boolean;
  hp: number;
  maxHp: number;
  baseAtk: number;
  tempAtkMod: number;
  tempRollMod: number;
  damagePrevent: number;
  coins: number;
  hand: CardInstance[];
  items: CardInstance[];
  souls: { uid: string; name: string; source: string; value: number; artId: string }[];
  freeLootPlaysLeft: number;
  attacksLeft: number;
  purchasesLeft: number;
  scavengeUsed: boolean;
  deadThisTurn: boolean;
  yieldUntilStackClears: boolean;
  fullControl: boolean;
  // Draft state
  draftOptions: string[];
  edenOptions: string[];
  // Chronicle stats
  stats: {
    monstersKilled: number;
    damageDealt: number;
    deaths: number;
    rollsModified: number;
    bribesPaid: number;
  };
}

export type StackItemType =
  | 'loot'
  | 'item_active'
  | 'item_paid'
  | 'combat_roll'
  | 'effect_roll'
  | 'player_death'
  | 'monster_death'
  | 'trigger';

export interface StackItem {
  id: string;
  type: StackItemType;
  controllerId: string;
  sourceUid?: string;
  sourceDefId?: string;
  title: string;
  description: string;
  artId: string;
  targetPlayerId?: string;
  targetMonsterUid?: string;
  targetStackId?: string;
  targetItemUid?: string;
  rollValue?: number;
  rollDelta?: number;
  rollPurpose?: 'attack' | 'pill' | 'pandora' | 'crooked_penny' | 'azazel' | 'wheel' | 'chest' | 'sac_room';
  evasionNeeded?: number;
  extraParam?: string;
  fizzled?: boolean;
}

export type PendingChoiceType =
  | 'death_penalty_item'
  | 'death_penalty_loot'
  | 'hand_limit_discard'
  | 'room_swap'
  | 'eden_treasure_draft'
  | 'cain_peek'
  | 'lilith_return';

export interface PendingChoice {
  id: string;
  type: PendingChoiceType;
  playerId: string;
  prompt: string;
  options: { id: string; label: string; sublabel?: string; defId?: string; cardType?: CardDeckType }[];
  count?: number;
  deadlineTs?: number;
}

export interface BribeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  coins: number;
  promise: string;
  createdAtRev: number;
  status: 'open' | 'accepted' | 'declined' | 'expired';
}

export interface CombatState {
  attackerId: string;
  monsterUid: string;
  slotIndex: number;
  rollsMade: number;
  firstFightHintShown?: boolean;
}

export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  tone: 'info' | 'combat' | 'soul' | 'stack' | 'death' | 'bribe' | 'room';
}

export interface MatchState {
  version: number;
  seed: number;
  mode: GameMode;
  soulTarget: number;
  phase: 'draft' | 'action' | 'end' | 'victory';
  turnNumber: number;
  activePlayerIndex: number;
  monsterDiedThisTurn: boolean;
  players: PlayerState[];
  // Decks & discards
  lootDeck: CardInstance[];
  lootDiscard: CardInstance[];
  treasureDeck: CardInstance[];
  treasureDiscard: CardInstance[];
  monsterDeck: CardInstance[];
  monsterDiscard: CardInstance[];
  roomDeck: string[];
  roomDiscard: string[];
  // Table zones
  shopSlots: (CardInstance | null)[];
  monsterSlots: (ActiveMonster | null)[];
  activeRoomId: string | null;
  bonusSouls: Record<BonusSoulDef['id'], { claimedBy: string | null; destroyed?: boolean }>;
  // Dynamic runtime zones
  combat: CombatState | null;
  stack: StackItem[];
  priorityOrder: string[];
  priorityIndex: number;
  priorityPassedIds: string[];
  pendingChoice: PendingChoice | null;
  bribes: BribeOffer[];
  // Winner & highlights
  winnerId: string | null;
  winningReason: string | null;
  decisiveMoment: string | null;
  // History
  log: LogEntry[];
  nextLogId: number;
  nextUid: number;
  lastDiceEvent?: {
    id: string;
    raw: number;
    final: number;
    rollerName: string;
    outcome: 'pending' | 'hit' | 'miss' | 'effect';
    label: string;
  };
}

export interface LegalActionSummary {
  canPassPriority: boolean;
  canRespond: boolean;
  canEndTurn: boolean;
  canAttack: boolean;
  canPurchase: boolean;
  canScavenge: boolean;
  canRollCombat: boolean;
  canTapCharacterForLoot: boolean;
  playableLootUids: string[];
  activatableItemUids: string[];
  paidItemUids: string[];
  hasPendingChoice: boolean;
  canBribe: boolean;
  shopCost: number;
}

export interface PublicPlayerView {
  id: string;
  name: string;
  isBot: boolean;
  personality?: BotPersonality;
  connected: boolean;
  characterId: string | null;
  characterTapped: boolean;
  hp: number;
  maxHp: number;
  effectiveAtk: number;
  tempRollMod: number;
  damagePrevent: number;
  coins: number;
  handCount: number;
  hand: CardInstance[] | null; // ONLY populated for the viewer themselves!
  items: CardInstance[];
  souls: PlayerState['souls'];
  totalSouls: number;
  guppyCount: number;
  freeLootPlaysLeft: number;
  attacksLeft: number;
  purchasesLeft: number;
  scavengeUsed: boolean;
  deadThisTurn: boolean;
  yieldUntilStackClears: boolean;
  fullControl: boolean;
  draftOptions: string[] | null; // ONLY populated for viewer
  edenOptions: string[] | null; // ONLY populated for viewer
  stats: PlayerState['stats'];
}

export interface ClientMatchView {
  version: number;
  viewerId: string;
  mode: GameMode;
  soulTarget: number;
  phase: MatchState['phase'];
  turnNumber: number;
  activePlayerId: string;
  priorityHolderId: string | null;
  monsterDiedThisTurn: boolean;
  players: PublicPlayerView[];
  deckCounts: {
    loot: number;
    treasure: number;
    monster: number;
    room: number;
  };
  shopSlots: (CardInstance | null)[];
  monsterSlots: (ActiveMonster | null)[];
  activeRoomId: string | null;
  bonusSouls: MatchState['bonusSouls'];
  combat: CombatState | null;
  stack: StackItem[];
  pendingChoice: PendingChoice | null;
  bribes: BribeOffer[];
  winnerId: string | null;
  winningReason: string | null;
  decisiveMoment: string | null;
  log: LogEntry[];
  legal: LegalActionSummary;
  lastDiceEvent?: MatchState['lastDiceEvent'];
}

export type GameAction =
  | { type: 'DRAFT_CHARACTER'; playerId: string; characterId: string }
  | { type: 'PLAY_LOOT'; playerId: string; cardUid: string; targetPlayerId?: string; targetMonsterUid?: string; targetStackId?: string; targetItemUid?: string; extraParam?: string }
  | { type: 'ACTIVATE_ITEM'; playerId: string; itemUid: string; targetPlayerId?: string; targetMonsterUid?: string; targetStackId?: string; targetItemUid?: string; extraParam?: string }
  | { type: 'PAY_ITEM'; playerId: string; itemUid: string; mode?: string; targetPlayerId?: string; targetMonsterUid?: string; targetStackId?: string }
  | { type: 'ATTACK_MONSTER'; playerId: string; slotIndex: number } // 0, 1, or -1 for blind top of deck
  | { type: 'ROLL_COMBAT'; playerId: string }
  | { type: 'PURCHASE_SHOP'; playerId: string; slotIndex: number } // 0, 1, or -1 for blind top of treasure deck
  | { type: 'SCAVENGE'; playerId: string }
  | { type: 'PASS_PRIORITY'; playerId: string }
  | { type: 'TOGGLE_YIELD'; playerId: string; enabled: boolean }
  | { type: 'TOGGLE_FULL_CONTROL'; playerId: string; enabled: boolean }
  | { type: 'END_TURN'; playerId: string }
  | { type: 'RESOLVE_CHOICE'; playerId: string; choiceId: string; optionId: string }
  | { type: 'OFFER_BRIBE'; playerId: string; toPlayerId: string; coins: number; promise: string }
  | { type: 'RESPOND_BRIBE'; playerId: string; bribeId: string; accept: boolean };
