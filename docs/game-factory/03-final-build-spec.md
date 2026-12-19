# The Binding of Isaac: Four Souls — Final Build Specification

## Feedback Decision Matrix (Gemini + Codex Synthesis)

| Proposal / Source | Decision | Rationale |
| :--- | :--- | :--- |
| Fast priority with `Pass`, `Auto-Pass`, `Full Control` & no leaked "has response" badge (Codex #1) | **Accepted** | Preserves authentic LIFO stack & dice-interrupt tension without bogging down routine turns or leaking hidden hands. |
| Open with 1 foothold basic monster + 1 attainable 1-Soul boss (Codex #2) | **Accepted** | Eliminates Turn-1 bricking while showing an immediate Soul prize on the board from turn one. |
| Exact v2 card fidelity: The Bone = 5 counters, Holy Mantle = targeted damage prevention, Delirium = +2 Treasures + 1 Soul (Codex Edge Cases) | **Accepted** | Prevents mixed-edition rules contradictions; every card's effect is backed by deterministic engine unit fixtures. |
| Cut launch pool to 6 characters / 60 cards (Codex #3) | **Modified** | User explicitly selected the 12+ character / 120+ card expanded roster. We keep the full 12 iconic Characters, 12 Eternal Items, 8 Requiem Rooms, 3 Bonus Souls, and 120+ total cards across decks (100+ distinct effect-tested definitions + balanced multi-copy Loot staples like pennies, bombs, hearts, pills, dice shards) so every card is 100% functional and fixture-tested. |
| Blitz comeback `Scavenge` action (Codex #4) | **Accepted** | Gives stalled Blitz players (0 non-Eternal items, trailing by 1+ Soul) a once-per-match `Loot 2, Discard 1` comeback option without gifting free Souls. |
| Decision-aid Bonus Soul shelf & explicit combat odds (`Next roll: 4+ · 50% to hit · Need X hits`) (Codex #5 & UX) | **Accepted** | Makes risk/reward crystal clear before committing to combat or spending pennies near 25¢ Greed threshold; includes 4 Guppy items so Soul of Guppy is genuinely achievable. |
| Public, breakable bargains outside the stack (Codex #6) | **Accepted** | 1-click penny offer (`1¢–5¢`) + preset promise (`Leave roll alone`, `Reroll for me`, `Buff roll`, `Save me`) transfers coins immediately outside the stack with classic Four Souls non-binding betrayal; AI bots also weigh bribes logically. |
| Default Quick Play to 1 Human + 2 Smart Bots (Greedy & Schemer) using identical legal-action engine (Codex #7) | **Accepted** | 3-seat table gives lively multi-player stack politics without 4-seat downtime; players can still pick 2, 3, or 4 seats in Lobby/Setup. |
| Server-side seat-scoped state projection & Durable Object storage persistence (Codex Multiplayer) | **Accepted** | Prevents private Loot hand leaks over WebSockets, protects against hibernation resets, and enables smooth mobile rejoin via `sessionStorage` seat tokens. |
| Defer extra polish & use neutral placeholders (Codex Scope) | **Modified** | We deliver high-craft original hand-inked grimdark SVG illustrations for every card archetype and character, clean atmospheric basement styling, Web Audio procedural SFX, and full victory chronicle right at launch while guaranteeing zero console/network errors. |

---

## Locked Scope & Mechanics

### 1. Play Modes & Match Configuration
- **Quick Play vs Bots** (default 3 seats: You + 2 Smart AI Bots; configurable 2–4 seats; 4 Souls Classic or 3 Souls Blitz).
- **Host Room (Multi-Device + QR):** Creates a 4-character room code (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) on Cloudflare Durable Object `GameRoom`, renders a client-side SVG QR code (`?room=XXXX`), lets friends join from phones/browsers, and lets Host add/remove Smart AI Bots before starting (minimum 2 total seats to start).
- **Join Room:** Auto-populates room code from `?room=XXXX` or manual entry, accepts player nickname, persists `{ roomCode, playerId, seatToken }` in `sessionStorage` for automatic reconnect.

### 2. Complete Card Roster (12 Characters + 120+ Cards)
- **12 Playable Characters & Eternal Starting Items:**
  1. **Isaac** (2 HP, 1 ATK) — *The D6* (`Tap: Choose a dice roll on the stack and reroll it`).
  2. **Maggy** (2 HP, 1 ATK) — *Yum Heart* (`Tap: Prevent the next 1 damage a player would take this turn`).
  3. **Cain** (2 HP, 1 ATK) — *Sleight of Hand* (`Tap: Peek at top 2 Loot cards, put 1 on top and 1 on bottom; +1 Loot on game start`).
  4. **Judas** (2 HP, 1 ATK) — *Book of Belial* (`Tap: Add +1 or -1 to a dice roll on the stack`).
  5. **Samson** (2 HP, 1 ATK) — *Blood Lust* (`Tap: Target player gains +1 ATK until end of turn`).
  6. **Lazarus** (2 HP, 1 ATK) — *Lazarus' Rags* (`Passive: Whenever you die, after paying death penalties, gain +1 Treasure`).
  7. **Blue Baby** (2 HP, 1 ATK) — *Forever Alone* (`Tap: Steal 1¢ from target player OR discard top Loot card and gain 2¢`).
  8. **Azazel** (2 HP, 1 ATK) — *Lord of the Pit* (`Tap: Cancel an active attack you are in, or deal 1 damage to a monster on 4+`).
  9. **Eden** (2 HP, 1 ATK) — *Eternal Blessing* (Draft 1 of 3 random Treasures at match start and make it Eternal!).
  10. **The Lost** (1 HP, 1 ATK, starts with **1 Eternal Soul**) — *Holy Mantle* (`Tap: Prevent the next instance of damage a player would take this turn`).
  11. **Lilith** (2 HP, 1 ATK) — *Incubus* (`Tap: Peek at a player's hand or draw 1 Loot and put 1 card back on top of Loot deck`).
  12. **The Forgotten** (2 HP, 1 ATK) — *The Bone* (`Tap: Add 1 counter to The Bone. Paid: Remove 1 counter for +1 roll; Remove 2 counters to deal 1 dmg to monster/player; Remove 5 counters to turn into a Soul!`).
- **Treasure Deck (42 distinct Treasure items):** Including 4 Guppy pieces (*Guppy's Head*, *Guppy's Paw*, *Guppy's Collar*, *Guppy's Tail*), iconic passives (*Polyphemus*, *Sacred Heart*, *Brimstone*, *Cricket's Head*, *Meat!*, *Champion Belt*, *Steam Sale*, *Goat Head*, *Synthoil*, *Pentagram*, *Starter Deck*, *Sack Head*, *Midas' Touch*, *Restock*, *The Relic*, *Fanny Pack*, *Dark Bum*, *Dry Baby*, *Dead Cat*, *Godhead*), iconic actives (*Mom's Knife*, *Spoon Bender*, *Decoy*, *The Battery*, *Mr. Boom*, *Book of Shadows*, *Glass Cannon*, *Tech X*, *Book of Sin*, *Crystal Ball*, *Crooked Penny*, *Pandora's Box*, *Jawbone*, *Razor Blade*, *Potato Peeler*, *Flush!*, *Blank Card*, *D20*).
- **Loot Deck (62 total cards across 28 distinct definitions):** Pennies (1¢, 2¢, 3¢, 4¢, Nickel 5¢, Dime 10¢), *Bomb!*, *Gold Bomb!*, *Lil Battery*, *Soul Heart*, *Two of Diamonds*, *Butter Bean!*, *Dice Shard*, *Pills!* (Blue/Red/Yellow), *Tarot Cards* (The Fool, The Magician, The High Priestess, The Empress, The Emperor, Death, Temperance, The Devil, The Sun, Judgement, The World, Wheel of Fortune), *Jera*, *Dagaz*, *Credit Card*, *Joker*, *Lost Soul* (instant 1 Soul!).
- **Monster & Event Deck (36 distinct cards):**
  - Tier-1 Foothold Monsters (Fly, Pooter, Gaper, Spider, Horf, Dip, Clotty, Squirt, Hopper, Mulligan, Black Bony, Trite)
  - Mid-Tier Monsters (Fatty, Keeper Head, Knight, Host, Boom Fly, Gurglings, Greed Gaper, Red Host, Stoney)
  - Iconic Bosses (1 Soul: Monstro, Larry Jr., Duke of Flies, Pin, Chub, Gurdy, Peep, Pestilence, Famine, War, Death, Mega Fatty, Rag Man; 2 Souls / Mega-Rewards: Mom!, Satan!, Delirium (+2 Treasures & 1 Soul))
  - Monster Deck Events (Chest, Ambush!, Troll Bombs, Secret Room, Devil Deal)
- **Requiem Room Deck (8 Rooms):** *Treasure Room*, *Devil Room*, *Dice Room*, *Arcade*, *Library*, *Sacrifice Room*, *Angel Room*, *Boss Rush*.
- **Bonus Souls (3 Face-Up Goals):**
  - *Soul of Greed* (first to 25¢+)
  - *Soul of Gluttony* (first to 10+ Loot cards in hand)
  - *Soul of Guppy* (first to control 2+ Guppy items)

### 3. Faithful Turn, Stack & Priority Engine
1. **Start Phase:** Recharge active player's Character & Items → resolve Room/Item start triggers → Loot 1.
2. **Action Phase (Stack Empty):** Active player can Play 1 free Loot card, Tap Character for an extra Loot play, Purchase 1 Treasure (10¢ or Steam Sale 5¢), Attack 1 Monster (Slot 1, Slot 2, or Blind Top of Deck), Activate/Pay Items, or (Blitz comeback) Scavenge.
3. **The Stack (LIFO) & Smart Priority:**
   - Loot plays, Activated/Paid item abilities, and **Dice Rolls** (combat attack rolls & effect rolls) go onto the Stack before resolving!
   - Priority passes sequentially starting from the player who pushed the item. Seats with zero legal responses (or `Auto-Pass` enabled unless a match-point/soul roll occurs) automatically pass silently without leaking hand info.
   - Players with legal plays see a crisp Priority Bar (`Pass` / `Respond` / `Full Control` / `Offer Bribe`) with a 12s multiplayer timer (15s on match-point Soul rolls).
   - Resolving a Combat Roll compares final modified die (`1..6` clamped) against Monster Evasion: hit deals player's ATK damage to monster; miss deals monster's ATK damage to player.
4. **Death & End Phase:**
   - Reaching 0 HP pushes Death onto the stack (preventable by Yum Heart, Holy Mantle, Soul Heart, etc.). When Death resolves: active combat ends (combat rolls fizzle), player pays Death Penalty (destroy 1 non-Eternal item, discard 1 Loot, lose 1¢, tap all items/character; skipped gracefully if none owned).
   - End Phase: check hand limit (max 10 Loot cards, discard excess), optional Room cycle if a monster died this turn, heal all players & surviving monsters to full HP, advance turn.
5. **Victory Check:** Evaluated immediately after every stack resolution & state change. First player to reach `soulTarget` (4 in Classic, 3 in Blitz) triggers the Victory Chronicle.

---

## UI Screens & Interactive Test Hooks

| Screen | Key Elements & `data-testid` Hooks |
| :--- | :--- |
| **Title / Home** | `data-testid="quick-play-btn"`, `data-testid="host-game-btn"`, `data-testid="join-game-btn"`, `data-testid="mode-classic-btn"`, `data-testid="mode-blitz-btn"`, `data-testid="rules-btn"`, `data-testid="mute-btn"` |
| **Host Lobby** | `data-testid="room-code"`, `data-testid="room-qr"` (local SVG), `data-testid="copy-invite-btn"`, `data-testid="add-bot-btn"`, `data-testid="start-game-btn"`, live player list |
| **Join Screen** | `data-testid="join-code-input"`, `data-testid="player-name-input"`, `data-testid="join-submit-btn"` |
| **Character Draft** | 3 selectable character cards (`data-testid="draft-card-0..2"`), `data-testid="pick-for-me-btn"`, Eden Eternal Treasure sub-draft if Eden picked |
| **Active Tabletop** | Top HUD (`data-testid="turn-banner"`, `data-testid="bonus-souls-bar"`), Opponents Strip, Basement Board (`data-testid="monster-slot-0"`, `data-testid="monster-slot-1"`, `data-testid="monster-deck-btn"`, `data-testid="shop-slot-0"`, `data-testid="shop-slot-1"`, `data-testid="treasure-deck-btn"`, `data-testid="room-card"`), Live Stack & Log (`data-testid="stack-panel"`), Player Action Dock (`data-testid="pass-priority-btn"`, `data-testid="respond-btn"`, `data-testid="end-turn-btn"`, `data-testid="bribe-btn"`, `data-testid="roll-dice-btn"`, `data-testid="character-tap-btn"`, `data-testid="hand-card-0..N"`) |
| **Card Inspector Modal** | Full grimdark art, keywords, stats, exact rules text, close button (`data-testid="inspector-close-btn"`) |
| **Victory / Rematch** | Winner showcase, Soul breakdown, Match Chronicle highlights, `data-testid="rematch-btn"`, `data-testid="home-btn"` |

---

## Verification Checklist (Stage 4 Codex Playtest)
1. **Desktop (1440×900) & Mobile (390×844):** Zero console errors, zero uncaught exceptions, zero failed requests, zero horizontal overflow (`overflowX <= 4px`).
2. **Solo Quick Play Flow:** Click Quick Play → complete Character Draft → enter Tabletop → play a Loot card, attack a Monster, observe D6 roll on Stack, resolve combat, purchase a Treasure or end turn, verify Bots take turns smoothly and never stall.
3. **Stack & Priority Interruption:** Confirm dice rolls pause briefly when human has a response (e.g., D6, Book of Belial, Bomb, Dice Shard) and clearly display `Pass` / `Respond` with zero ambiguity.
4. **Card Inspector & Rules Drawer:** Tap/click card inspect icon and verify crisp readable card zoom modal and close flow on both desktop and mobile.
5. **Multiplayer Host + QR Join Probe:** Host creates room → verify 4-char `room-code` & local SVG `room-qr` → second mobile context opens `/?room=XXXX`, fills nickname `CodexQA`, joins room → verify `CodexQA` appears live on Host lobby and both clients stay synced with zero WebSocket errors.
