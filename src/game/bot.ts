import { ITEM_MAP, LOOT_MAP, MONSTER_MAP } from './cards';
import {
  computeLegalSummary,
  getEffectiveAtk,
  getPassiveRollBonus,
  getPlayer,
  getPriorityHolderId,
  getShopCost,
  getTotalSouls,
} from './engine';
import type { GameAction, MatchState, PlayerState } from './types';

function estimateWinChance(state: MatchState, bot: PlayerState, slotIdx: number): number {
  const mon = state.monsterSlots[slotIdx];
  if (!mon) return 0;
  const def = MONSTER_MAP.get(mon.defId);
  if (!def) return 0;

  const atk = getEffectiveAtk(state, bot);
  const rollBonus = getPassiveRollBonus(state, bot, true);
  const needed = Math.max(1, def.evasion + mon.evasionMod);
  const effectiveNeeded = Math.max(1, needed - rollBonus);
  const pHit = Math.max(1 / 6, Math.min(1, (7 - effectiveNeeded) / 6));

  const hitsNeeded = Math.ceil(Math.max(1, def.hp - mon.damage) / atk);
  const missesFatal = Math.ceil((bot.hp + bot.damagePrevent) / Math.max(1, def.atk + mon.atkMod));

  // Simple exact DP probability of getting hitsNeeded before missesFatal
  const memo = new Map<string, number>();
  const prob = (h: number, m: number): number => {
    if (h <= 0) return 1;
    if (m <= 0) return 0;
    const key = `${h},${m}`;
    if (memo.has(key)) return memo.get(key)!;
    const val = pHit * prob(h - 1, m) + (1 - pHit) * prob(h, m - 1);
    memo.set(key, val);
    return val;
  };
  return prob(hitsNeeded, missesFatal);
}

/**
 * Compute the next single legal action for whichever Bot currently needs to act
 * (draft, bribe response, pending choice, stack priority, or active turn).
 * Uses the exact same legal action rules as human players.
 */
export function chooseNextBotAction(state: MatchState): GameAction | null {
  if (state.phase === 'victory') return null;

  // 1. Draft Phase — any bot without a character picks its favorite from its 3 options
  if (state.phase === 'draft') {
    const bot = state.players.find((p) => p.isBot && !p.characterId);
    if (bot && bot.draftOptions.length > 0) {
      const preferredOrder = ['isaac', 'judas', 'samson', 'the_lost', 'maggy', 'lazarus', 'the_forgotten', 'cain', 'azazel', 'blue_baby', 'lilith', 'eden'];
      const pick = preferredOrder.find((id) => bot.draftOptions.includes(id)) ?? bot.draftOptions[0];
      return { type: 'DRAFT_CHARACTER', playerId: bot.id, characterId: pick };
    }
    return null;
  }

  // 2. Open Bribes directed at a Bot
  const openBribe = state.bribes.find((b) => {
    if (b.status !== 'open') return false;
    const target = getPlayer(state, b.toPlayerId);
    return target?.isBot;
  });
  if (openBribe) {
    const target = getPlayer(state, openBribe.toPlayerId)!;
    const sender = getPlayer(state, openBribe.fromPlayerId);
    const senderNearWin = sender ? getTotalSouls(sender) >= state.soulTarget - 1 : false;
    // Greedy bot loves 2¢+ bribes unless sender is about to win!
    const threshold = target.personality === 'greedy' ? 2 : 3;
    const accept = openBribe.coins >= threshold && (!senderNearWin || openBribe.coins >= 5);
    return { type: 'RESPOND_BRIBE', playerId: target.id, bribeId: openBribe.id, accept };
  }

  // 3. Pending Choice owned by a Bot
  if (state.pendingChoice) {
    const owner = getPlayer(state, state.pendingChoice.playerId);
    if (owner?.isBot && state.pendingChoice.options.length > 0) {
      return {
        type: 'RESOLVE_CHOICE',
        playerId: owner.id,
        choiceId: state.pendingChoice.id,
        optionId: state.pendingChoice.options[0].id,
      };
    }
    return null;
  }

  // 4. Priority / Turn holder must be a Bot
  const holderId = getPriorityHolderId(state);
  if (!holderId) return null;
  const bot = getPlayer(state, holderId);
  if (!bot || !bot.isBot) return null;

  const legal = computeLegalSummary(state, bot.id);

  // 4A. Stack Response Decisions
  if (state.stack.length > 0) {
    const top = state.stack[state.stack.length - 1];

    // If top is a combat roll: decide whether to save self or sabotage a rival near winning!
    if (top.type === 'combat_roll' && !top.fizzled && state.combat) {
      const roller = getPlayer(state, top.controllerId);
      const mon = state.monsterSlots.find((m) => m?.uid === state.combat?.monsterUid);
      const monDef = mon ? MONSTER_MAP.get(mon.defId) : null;
      const needed = top.evasionNeeded ?? 4;
      const passiveBonus = roller ? getPassiveRollBonus(state, roller, true) : 0;
      const currentFinal = Math.max(1, Math.min(6, (top.rollValue ?? 1) + (top.rollDelta ?? 0) + passiveBonus));
      const isHit = currentFinal >= needed;

      if (roller?.id === bot.id && !isHit) {
        // Try to save my own miss!
        // Book of Belial / Spoon Bender / The Magician if within 1-2 of hitting
        if (needed - currentFinal <= 1) {
          const belial = legal.activatableItemUids.find((u) => {
            const it = bot.items.find((i) => i.uid === u);
            return it && (it.defId === 'book_of_belial' || it.defId === 'spoon_bender');
          });
          if (belial) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: belial, targetStackId: top.id, extraParam: '+1' };
        }
        const godhead = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'godhead');
        if (godhead) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: godhead, targetStackId: top.id, extraParam: '6' };

        const d6 = legal.activatableItemUids.find((u) => {
          const d = bot.items.find((i) => i.uid === u)?.defId;
          return d === 'the_d6' || d === 'd20';
        });
        if (d6) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: d6, targetStackId: top.id };

        const diceShard = legal.playableLootUids.find((u) => bot.hand.find((c) => c.uid === u)?.defId === 'dice_shard');
        if (diceShard && (bot.hp <= (monDef?.atk ?? 1) || (monDef?.souls ?? 0) > 0)) {
          return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: diceShard, targetStackId: top.id };
        }

        // Prevent lethal damage with Yum Heart / Holy Mantle / Soul Heart
        if (bot.hp <= (monDef?.atk ?? 1)) {
          const shieldItem = legal.activatableItemUids.find((u) => {
            const d = bot.items.find((i) => i.uid === u)?.defId;
            return d === 'yum_heart' || d === 'holy_mantle' || d === 'book_of_shadows';
          });
          if (shieldItem) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: shieldItem, targetPlayerId: bot.id };
          const escape = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'lord_of_the_pit');
          if (escape) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: escape };
          const soulHeart = legal.playableLootUids.find((u) => {
            const d = bot.hand.find((c) => c.uid === u)?.defId;
            return d === 'soul_heart' || d === 'tarot_hierophant' || d === 'the_sun' || d === 'dagaz';
          });
          if (soulHeart) return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: soulHeart, targetPlayerId: bot.id };
        }
      } else if (roller && roller.id !== bot.id && isHit && monDef && monDef.souls > 0) {
        // Sabotage rival boss kill (especially if Schemer or rival is near winning!)
        const rivalWinning = getTotalSouls(roller) + monDef.souls >= state.soulTarget;
        const shouldSabotage = rivalWinning || (bot.personality === 'schemer' && monDef.hp - mon!.damage <= getEffectiveAtk(state, roller));
        if (shouldSabotage) {
          if (currentFinal === needed) {
            const belial = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'book_of_belial');
            if (belial) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: belial, targetStackId: top.id, extraParam: '-1' };
          }
          const godhead = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'godhead');
          if (godhead) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: godhead, targetStackId: top.id, extraParam: '1' };

          const reroller = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'the_d6');
          if (reroller) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: reroller, targetStackId: top.id };

          const shard = legal.playableLootUids.find((u) => bot.hand.find((c) => c.uid === u)?.defId === 'dice_shard');
          if (shard && rivalWinning) return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: shard, targetStackId: top.id };
        }
      }
    }

    // Cancel Lost Soul or Death targeting self with Butter Bean!
    if ((top.sourceDefId === 'lost_soul' && top.controllerId !== bot.id) || (top.sourceDefId === 'tarot_death' && top.targetPlayerId === bot.id)) {
      const bean = legal.playableLootUids.find((u) => bot.hand.find((c) => c.uid === u)?.defId === 'butter_bean');
      if (bean) return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: bean };
    }

    return { type: 'PASS_PRIORITY', playerId: bot.id };
  }

  // 4B. Mid-Combat Follow-up Roll
  if (legal.canRollCombat) {
    // If low HP and Azazel can escape, bail out!
    if (bot.hp === 1 && bot.damagePrevent === 0) {
      const escape = legal.activatableItemUids.find((u) => bot.items.find((i) => i.uid === u)?.defId === 'lord_of_the_pit');
      if (escape) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: escape };
    }
    return { type: 'ROLL_COMBAT', playerId: bot.id };
  }

  // 4C. Active Turn Decisions (Stack Empty)

  // Always ascend The Bone at 5 counters!
  const bone = bot.items.find((i) => i.defId === 'the_bone');
  if (bone && (bone.counters ?? 0) >= 5) {
    return { type: 'PAY_ITEM', playerId: bot.id, itemUid: bone.uid, mode: 'soul_5' };
  }

  // Play Lost Soul immediately if in hand!
  const lostSoulUid = legal.playableLootUids.find((u) => bot.hand.find((c) => c.uid === u)?.defId === 'lost_soul');
  if (lostSoulUid) return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: lostSoulUid };

  // Play high-value Loot (Credit Card, Jera, Two of Diamonds, Coins) using free loot play
  if (bot.freeLootPlaysLeft > 0 && legal.playableLootUids.length > 0) {
    const priorityLoot = ['credit_card', 'jera', 'two_of_diamonds', 'dime', 'nickel', 'penny_4', 'penny_3', 'penny_2', 'penny_1', 'joker', 'pill_red', 'pill_blue'];
    for (const defId of priorityLoot) {
      const uid = legal.playableLootUids.find((u) => bot.hand.find((c) => c.uid === u)?.defId === defId);
      if (uid) {
        if (defId === 'two_of_diamonds' && bot.coins < 5) continue;
        const richestRival = state.players
          .filter((p) => p.id !== bot.id)
          .sort((a, b) => b.coins - a.coins)[0];
        return { type: 'PLAY_LOOT', playerId: bot.id, cardUid: uid, targetPlayerId: richestRival?.id };
      }
    }
  }

  // Use proactive Activated items (The Bone charge, Forever Alone, Jawbone, Guppy's Head, Book of Sin, Pandora's Box, Tech X, Blood Lust, Mr. Boom)
  for (const uid of legal.activatableItemUids) {
    const it = bot.items.find((i) => i.uid === uid);
    if (!it) continue;
    const def = ITEM_MAP.get(it.defId);
    if (!def) continue;
    if (['the_bone', 'book_of_sin', 'sleight_of_hand', 'incubus', 'moms_shovel', 'pandoras_box'].includes(def.id)) {
      return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: uid };
    }
    if (def.id === 'forever_alone' || def.id === 'jawbone' || def.id === 'guppys_head') {
      const rival = state.players.filter((p) => p.id !== bot.id).sort((a, b) => b.coins - a.coins)[0];
      return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: uid, targetPlayerId: rival?.id };
    }
    if (def.id === 'blood_lust' && legal.canAttack) {
      return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: uid, targetPlayerId: bot.id };
    }
    if (def.id === 'mr_boom' || def.id === 'moms_knife' || def.id === 'tech_x') {
      const boss = state.monsterSlots.find((m) => m && (MONSTER_MAP.get(m.defId)?.souls ?? 0) > 0) ?? state.monsterSlots.find((m) => m !== null);
      if (boss) return { type: 'ACTIVATE_ITEM', playerId: bot.id, itemUid: uid, targetMonsterUid: boss.uid };
    }
  }

  // Purchase Treasure if affordable (unless close to Soul of Greed 25¢ and unclaimed!)
  if (legal.canPurchase) {
    const shopCost = getShopCost(state, bot);
    const greedOpen = !state.bonusSouls.soul_of_greed.claimedBy;
    const holdForGreed = greedOpen && bot.coins >= 20 && bot.personality === 'greedy';
    if (!holdForGreed && bot.coins >= shopCost) {
      // Prefer Guppy items or strong passives!
      let bestSlot = -1;
      let bestScore = 1;
      for (let i = 0; i < 2; i++) {
        const s = state.shopSlots[i];
        if (!s) continue;
        const d = ITEM_MAP.get(s.defId);
        let score = 2;
        if (d?.isGuppy) score += 4;
        if (d?.atkBonus) score += 3;
        if (d?.hpBonus) score += 2;
        if (d?.rollBonus) score += 3;
        if (score > bestScore) {
          bestScore = score;
          bestSlot = i;
        }
      }
      return { type: 'PURCHASE_SHOP', playerId: bot.id, slotIndex: bestSlot };
    }
  }

  // Attack Monster if odds are favorable!
  if (legal.canAttack) {
    const candidates: { slot: number; score: number; chance: number }[] = [];
    for (let i = 0; i < 2; i++) {
      const mon = state.monsterSlots[i];
      if (!mon) continue;
      const def = MONSTER_MAP.get(mon.defId)!;
      const chance = estimateWinChance(state, bot, i);
      let value = 1 + (def.rewardCoins ?? 0) * 0.2 + (def.rewardTreasures ?? 0) * 2.5 + (def.rewardLoot ?? 0) * 0.5 + def.souls * 5;
      // Lazarus loves fighting even risky battles!
      const riskFloor = bot.characterId === 'lazarus' ? 0.25 : bot.personality === 'aggressive' ? 0.38 : 0.48;
      if (chance >= riskFloor) {
        candidates.push({ slot: i, score: chance * value, chance });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length > 0) {
      return { type: 'ATTACK_MONSTER', playerId: bot.id, slotIndex: candidates[0].slot };
    }
    if (legal.canScavenge) {
      return { type: 'SCAVENGE', playerId: bot.id };
    }
    // If both slots are terrifying, occasionally poke top of deck if Lazarus or aggressive
    if ((bot.characterId === 'lazarus' || bot.personality === 'aggressive') && state.monsterDeck.length > 0) {
      return { type: 'ATTACK_MONSTER', playerId: bot.id, slotIndex: -1 };
    }
  }

  // End Turn
  if (legal.canEndTurn) {
    return { type: 'END_TURN', playerId: bot.id };
  }

  return null;
}
