import assert from 'node:assert/strict';
import { createMatch, dispatchAction, getTotalSouls, projectClientView } from '../src/game/engine';
import { chooseNextBotAction } from '../src/game/bot';
import { ITEM_MAP, MONSTER_MAP } from '../src/game/cards';

console.log('Running Four Souls v2 Engine Fixture & Simulation Suite...');

// 1. Verify Foothold + Prize Opening & Seat-Scoped Hand Projection
{
  const m = createMatch({
    players: [
      { id: 'p1', name: 'Alice', isBot: false },
      { id: 'p2', name: 'Bot1', isBot: true },
      { id: 'p3', name: 'Bot2', isBot: true },
    ],
    mode: 'blitz',
    seed: 12345,
  });

  const s0 = MONSTER_MAP.get(m.monsterSlots[0]!.defId)!;
  const s1 = MONSTER_MAP.get(m.monsterSlots[1]!.defId)!;
  assert.equal(s0.tier, 'basic', 'Slot 0 must open with an approachable basic monster');
  assert.equal(s1.tier, 'boss', 'Slot 1 must open with a 1-Soul boss');
  assert.equal(s1.souls, 1, 'Slot 1 opening boss must grant 1 Soul');

  // Draft all players
  for (const p of m.players) {
    const res = dispatchAction(m, { type: 'DRAFT_CHARACTER', playerId: p.id, characterId: p.draftOptions[0] });
    assert.equal(res.ok, true, `Draft failed: ${res.error}`);
    if (m.pendingChoice?.type === 'eden_treasure_draft') {
      dispatchAction(m, { type: 'RESOLVE_CHOICE', playerId: p.id, choiceId: m.pendingChoice.id, optionId: m.pendingChoice.options[0].id });
    }
  }
  assert.equal(m.phase, 'action');

  // Verify seat-scoped projection NEVER leaks opponents' hands
  const viewP1 = projectClientView(m, 'p1');
  assert.ok(viewP1.players[0].hand !== null && viewP1.players[0].hand.length >= 3, 'Self hand visible');
  assert.equal(viewP1.players[1].hand, null, 'Opponent 1 hand MUST be null');
  assert.equal(viewP1.players[2].hand, null, 'Opponent 2 hand MUST be null');
  assert.ok(viewP1.players[1].handCount >= 3, 'Opponent handCount still public');
  console.log('✓ Foothold+Prize opening & zero-leak projection verified');
}

// 2. Verify Exact v2 Card Fidelity: The Bone (5 counters -> Soul), Delirium (+2 Treasures), Bonus Soul of Greed (25c)
{
  const m = createMatch({
    players: [
      { id: 'p1', name: 'ForgottenOne', isBot: false },
      { id: 'p2', name: 'Rival', isBot: true },
    ],
    mode: 'classic',
    seed: 99,
  });
  m.players[0].draftOptions = ['the_forgotten', 'isaac', 'judas'];
  m.players[1].draftOptions = ['maggy', 'cain', 'samson'];
  dispatchAction(m, { type: 'DRAFT_CHARACTER', playerId: 'p1', characterId: 'the_forgotten' });
  dispatchAction(m, { type: 'DRAFT_CHARACTER', playerId: 'p2', characterId: 'maggy' });

  const p1 = m.players[0];
  const bone = p1.items.find((i) => i.defId === 'the_bone')!;
  assert.ok(bone, 'The Forgotten starts with The Bone');
  bone.counters = 4;
  // Cannot ascend at 4 counters!
  const failAscend = dispatchAction(m, { type: 'PAY_ITEM', playerId: 'p1', itemUid: bone.uid, mode: 'soul_5' });
  assert.equal(failAscend.ok, false, 'The Bone must NOT ascend at 4 counters (v2 requires 5)');

  // Tap to add 5th counter -> resolve stack -> ascend!
  const tap = dispatchAction(m, { type: 'ACTIVATE_ITEM', playerId: 'p1', itemUid: bone.uid });
  assert.equal(tap.ok, true);
  // Drain any bot priority
  let g = 0;
  while (m.stack.length > 0 && g++ < 10) {
    const ba = chooseNextBotAction(m);
    if (ba) dispatchAction(m, ba);
    else dispatchAction(m, { type: 'PASS_PRIORITY', playerId: 'p1' });
  }
  assert.equal(bone.counters, 5, 'The Bone should now have 5 counters');

  const okAscend = dispatchAction(m, { type: 'PAY_ITEM', playerId: 'p1', itemUid: bone.uid, mode: 'soul_5' });
  assert.equal(okAscend.ok, true);
  while (m.stack.length > 0 && g++ < 20) {
    const ba = chooseNextBotAction(m);
    if (ba) dispatchAction(m, ba);
    else dispatchAction(m, { type: 'PASS_PRIORITY', playerId: 'p1' });
  }
  assert.equal(getTotalSouls(p1), 1, 'The Bone ascended into +1 Soul at 5 counters!');

  // Delirium check
  const del = MONSTER_MAP.get('delirium')!;
  assert.equal(del.rewardTreasures, 2, 'Delirium rewards +2 Treasures per v2');
  assert.equal(del.souls, 1, 'Delirium grants 1 Soul');

  // Bribe transfer outside the stack
  p1.coins = 10;
  const offer = dispatchAction(m, { type: 'OFFER_BRIBE', playerId: 'p1', toPlayerId: 'p2', coins: 3, promise: 'Leave my roll alone' });
  assert.equal(offer.ok, true);
  const accept = dispatchAction(m, { type: 'RESPOND_BRIBE', playerId: 'p2', bribeId: m.bribes[0].id, accept: true });
  assert.equal(accept.ok, true);
  assert.equal(p1.coins, 7);
  assert.equal(m.players[1].coins, 6);
  console.log('✓ Exact v2 rules (The Bone 5 counters, Delirium, Bribes) verified');
}

// 2B. Verify Azazel Lord of the Pit BOTH branches (cancel attack + out-of-combat 4+ roll) & text alignment
{
  const lotpDef = ITEM_MAP.get('lord_of_the_pit')!;
  assert.ok(lotpDef.shortHint.includes('4+: 1 dmg'), 'Lord of the Pit shortHint matches spec');
  assert.ok(lotpDef.text.includes('roll 4+'), 'Lord of the Pit full text matches spec');

  const m = createMatch({
    players: [
      { id: 'az', name: 'AzazelPlayer', isBot: false },
      { id: 'r1', name: 'Rival', isBot: true },
    ],
    mode: 'classic',
    seed: 42,
  });
  m.players[0].draftOptions = ['azazel', 'isaac', 'judas'];
  m.players[1].draftOptions = ['maggy', 'cain', 'samson'];
  dispatchAction(m, { type: 'DRAFT_CHARACTER', playerId: 'az', characterId: 'azazel' });
  dispatchAction(m, { type: 'DRAFT_CHARACTER', playerId: 'r1', characterId: 'maggy' });
  const lotp = m.players[0].items.find((i) => i.defId === 'lord_of_the_pit')!;

  // Branch A: out-of-combat -> pushes azazel 4+ effect roll onto stack
  const outCombat = dispatchAction(m, { type: 'ACTIVATE_ITEM', playerId: 'az', itemUid: lotp.uid });
  assert.equal(outCombat.ok, true);
  // Drain stack
  let g = 0;
  while (m.stack.length > 0 && g++ < 15) {
    const ba = chooseNextBotAction(m);
    if (ba) dispatchAction(m, ba);
    else dispatchAction(m, { type: 'PASS_PRIORITY', playerId: 'az' });
  }
  assert.equal(m.lastDiceEvent?.label.includes('Lord of the Pit'), true, 'Out-of-combat branch rolled Lord of the Pit die');

  // Branch B: in-combat -> cancels active attack cleanly
  lotp.tapped = false;
  m.players[0].fullControl = true;
  dispatchAction(m, { type: 'ATTACK_MONSTER', playerId: 'az', slotIndex: 1 });
  assert.ok(m.combat !== null, 'Combat started against slot 1');
  const cancelAct = dispatchAction(m, { type: 'ACTIVATE_ITEM', playerId: 'az', itemUid: lotp.uid });
  assert.equal(cancelAct.ok, true);
  while (m.stack.length > 0 && g++ < 30) {
    const ba = chooseNextBotAction(m);
    if (ba) dispatchAction(m, ba);
    else dispatchAction(m, { type: 'PASS_PRIORITY', playerId: 'az' });
  }
  assert.equal(m.combat, null, 'In-combat branch cancelled active attack cleanly');
  console.log('✓ Azazel Lord of the Pit both branches & text verified');
}

// 3. Verify 15 Full 3-Bot Matches Complete Cleanly Without Stalls or Errors
let totalTurns = 0;
let victories = 0;
for (let seed = 1; seed <= 15; seed++) {
  const mode = seed % 2 === 0 ? 'classic' : 'blitz';
  const m = createMatch({
    players: [
      { id: 'b1', name: 'IsaacBot', isBot: true, personality: 'greedy' },
      { id: 'b2', name: 'JudasBot', isBot: true, personality: 'schemer' },
      { id: 'b3', name: 'SamsonBot', isBot: true, personality: 'aggressive' },
    ],
    mode,
    seed: seed * 777 + 13,
  });

  let steps = 0;
  while (m.phase !== 'victory' && steps < 2500) {
    steps += 1;
    const act = chooseNextBotAction(m);
    assert.ok(act !== null, `Bot stalled on seed=${seed} step=${steps} phase=${m.phase} stack=${m.stack.length} choice=${m.pendingChoice?.type}`);
    const res = dispatchAction(m, act);
    assert.equal(res.ok, true, `Bot produced illegal action ${act.type}: ${res.error}`);
  }
  assert.equal(m.phase, 'victory', `Match seed=${seed} (${mode}) did not reach victory within 2500 steps (turn=${m.turnNumber})`);
  victories += 1;
  totalTurns += m.turnNumber;
}

console.log(`✓ ${victories}/15 full bot matches completed cleanly! Avg turns: ${(totalTurns / victories).toFixed(1)}`);
console.log(`✓ Total distinct card defs loaded: ${ITEM_MAP.size} items, ${MONSTER_MAP.size} monsters/events`);
