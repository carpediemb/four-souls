# The Binding of Isaac: Four Souls — Game Plan v1

## Game Overview
- **Slug:** `four-souls`
- **Genre / Category:** `Card` (Tabletop Strategy / Sacrifice & Betrayal Card Battler)
- **Elevator Pitch:** A high-craft digital tabletop adaptation of Edmund McMillen's *The Binding of Isaac: Four Souls* (v2 / Requiem rules). Draft an iconic Isaac character, build cursed treasure combos, battle grotesque basement bosses on a live LIFO reaction stack, barter or backstab rivals mid-roll, and race to claim 4 Souls first.
- **Target Audience & Session Length:** Fans of *Binding of Isaac*, *Magic: The Gathering*, and cutthroat tabletop nights; 10–25 min standard 4-Soul match (plus a 3-Soul Blitz option for faster sessions).

## Player Modes & Multiplayer
- **Supported Modes:**
  1. **Solo / Quick Play vs. Smart AI Bots (1 Human + 1–3 AI):** Instant zero-friction launch directly into a 1-of-3 Character Draft and full tabletop match with personality-driven AI bots (Aggressive, Greedy, Schemer).
  2. **Hybrid Multi-Device Host + QR Join (2–4 Players, with optional AI Bot backfill):** One player hosts a live room on Cloudflare Durable Objects, displaying a 4-letter Room Code + locally rendered SVG QR code (`https://four-souls.carpediem007.workers.dev/?room=XXXX`). Friends scan and join from phones or laptops with zero accounts, and the host can add Smart AI Bots so even 1–2 humans can play a lively 3–4 player table.
- **Host + Join Flow:** Host clicks "Host Room" → sees 4-letter code (`data-testid="room-code"`), QR code (`data-testid="room-qr"`), copyable invite link, match target selector (4 Souls Classic / 3 Souls Blitz), and player/bot roster. Guests open `?room=XXXX`, auto-fill room code, enter nickname, and sync privately (each player sees only their own Loot hand while the shared Basement board, Shop, Monsters, Room, and live Stack stay synchronized over WebSockets).
- **Player Count Buckets (`jengames.com`):** `["1", "2", "3+"]`

## Core Game Loop & Win Conditions
1. **Onboarding & Draft:**
   - Choose Quick Solo vs. Bots, Host Multiplayer Room, or Join Room.
   - **Pick 1-of-3 Character Draft:** Each player is dealt 3 unique Characters from a 12-character roster (Isaac, Maggy, Cain, Judas, Samson, Lazarus, Blue Baby, Azazel, Eden, The Lost, Lilith, The Forgotten), each paired with their faithful Eternal starting item. (Eden drafts 1 of 3 Treasure cards as their Eternal item!)
   - Starting state: 3¢, 3 Loot cards, 2 face-up Shop Treasure slots, 2 face-up Monster slots (seeded with approachable non-boss monsters early), 1 active Requiem Room card, and 3 face-up Bonus Souls outside the game.
2. **Faithful Four Souls v2 Turn Structure:**
   - **Start Phase:** Recharge (untap) your Character & all Active items; resolve start-of-turn triggers; **Loot 1** card from the Loot Deck.
   - **Action Phase:** Perform actions in any order while the Stack is empty:
     - **Play 1 Loot Card** (free turn loot play) + tap Character card anytime to play an **extra Loot Card** (including out of turn in response!).
     - **Purchase 1 Treasure** (10¢ for either face-up Shop item or the blind top of the Treasure Deck).
     - **Attack 1 Monster** (either active Monster slot or blind top of Monster Deck). Combat uses a D6 roll against the Monster's Evasion value (`Roll >= Evasion` deals player's Attack damage to the monster; misses deal the Monster's Attack damage to the player). Every dice roll goes onto the **Stack** before resolving so players can respond with D6 rerolls, Book of Belial +/-1, Bombs, Butter Bean, etc.!
     - **Activate / Pay Items** anytime you hold priority.
   - **Death & Death Penalty:** If a player reaches 0 HP, combat ends and they suffer the Death Penalty: destroy 1 non-Eternal item, discard 1 Loot card, lose 1¢, and tap all remaining items/character. (Lazarus's Rags triggers +1 Treasure on death; The Lost's Holy Mantle prevents death once per turn cycle!)
   - **End Phase:** Heal all players and surviving monsters to full HP; if a monster died this turn, active player may swap the active **Room** card; discard down to max hand size (10 Loot cards); pass turn clockwise.
3. **Scoring, Comeback Mechanics & Escalation:**
   - **Boss Souls:** Defeating Boss monsters grants 1 (or 2 for mega-bosses like Mom's Heart / Satan / Delirium) Souls directly to your Soul pile.
   - **Bonus Souls (Always-Visible Progress Shelf):**
     - *Soul of Greed* (first to hold 25¢+)
     - *Soul of Gluttony* (first to hold 10+ Loot cards)
     - *Soul of Guppy* (first to control 2+ Guppy items)
   - **Special Soul Cards:** Lost Soul (Loot), Pandora's Box (roll 6), The Bone (3 counters), The Lost's Eternal Soul.
   - **Anti-Snowball & Comeback Hooks:** Because the Stack is open to all players on Boss-kill rolls and big plays, rivals naturally gang up on the soul leader using Loot cards, Dice manipulation, and Bartering bribes.
4. **Victory Condition & Rematch Flow:**
   - First player to reach **4 Souls** (or **3 Souls** in Blitz Mode) wins immediately upon state-based check!
   - Full Victory Chronicle modal showing Soul breakdown, MVP items, damage dealt, betrayals/rerolls landed, and 1-click **"Play Again (Same Room)"** rematch reset.

## Engagement & Fun Upgrades
All 7 user-approved upgrades from Stage 1B research:
1. **Pick 1-of-3 Character Draft (12 Iconic Characters):** Isaac (The D6), Maggy (Yum Heart), Cain (Sleight of Hand), Judas (Book of Belial), Samson (Blood Lust), Lazarus (Lazarus' Rags), Blue Baby (Forever Alone), Azazel (Lord of the Pit), Eden (Draft Eternal Treasure), The Lost (Holy Mantle + Eternal Soul), Lilith (Incubus), The Forgotten (The Bone).
2. **Requiem Room Deck:** Active global Room slot (Treasure Room, Devil Room, Dice Room, Sacrifice Room, Arcade, Library, Shop Upgrade, Boss Rush, Curse Room, Angel Room) that bends table rules and can be cycled whenever a monster dies.
3. **Visual LIFO Stack + Smart Priority Auto-Pass:** MTG-Arena-style animated vertical stack showing unresolved Dice Rolls, Loot, and Activated abilities, with smart priority that automatically passes players with zero legal responses and offers a quick priority countdown timer in multiplayer so games never stall.
4. **Live Table Bartering & Bribes (Players + Smart Bots):** 1-click penny offer modal during priority/action windows ("Offer 3¢ — Spare my roll!") with table callout chips ("Deal!", "Backstab!", "Hold Fire!") that AI bots actively evaluate based on greed and soul standings.
5. **Tactile D6 Roll Drama & Live Combat Odds Preview:** Animated tumbling 3D-feel D6 with sound/impact shake, live "Need 4+ (50%)" odds badge, active modifier chips (+1 roll, +1 dmg), and Death Penalty warning before committing to combat.
6. **Smart Monster Deck Pacing & Bonus Souls Progress Shelf:** Seeds approachable Tier-1 monsters near the top of the Monster Deck to eliminate Turn-1 boss lockouts, paired with a permanent Bonus Souls HUD showing live pips toward Greed, Gluttony, and Guppy.
7. **Tap/Hover Card Inspector & Bespoke Grimdark Illustrated Art:** Every card in our 120+ card library (12 Characters + 12 Eternal Items + 40+ Treasure Items + 40+ Loot Cards + 35+ Monsters/Bosses + 12 Rooms + 3 Bonus Souls) features bespoke grimdark hand-inked SVG art, clear keyword icons, and instant full-size zoom inspection on desktop and mobile.

## Visual Direction, Audio & UX
- **Aesthetic & Palette:** Grimdark Basement Tabletop inspired by Edmund McMillen's gritty ink-and-parchment art style.
  - Table background: deep basement stone & aged cellar timber (`#161210` → `#241B17`)
  - Parchment card stock: warm aged vellum (`#EFE4CC` / `#D9C5A0`) with heavy hand-inked charcoal borders (`#1C1512`)
  - Accent signature hex (for `jengames.com` card): `#9E2A2B` (Basement Crimson) with Foil Soul Cyan (`#67E8F9`), Penny Gold (`#EAB308`), and Treasure Ochre (`#D97706`).
- **Typography:** Expressive display serif/hand-lettered title font paired with crisp, ultra-legible sans-serif card rules text (minimum 12–13px readable body even on mobile, plus 1-tap full zoom inspector).
- **Audio & Juice:** Procedural Web Audio API synthesizer with persistent Mute toggle — parchment card snap, clattering wooden D6 tumble, meaty hit crunch, heart-loss thud, coin clink, ominous stack-interrupt chime, and ethereal choir chord when claiming a Soul.
- **Desktop (1440x900) & Mobile (390x844) Priorities:**
  - Desktop: Full tabletop view — top Opponent Strip (compact clickable player mats with HP, ¢, Souls, Items), center Basement Board (Room + Monster Slots + Monster Deck + Shop Slots + Treasure Deck + Bonus Souls), right collapsible Live Stack & Action Log rail, bottom Active Player Dashboard + fanned Loot Hand.
  - Mobile (390x844): Zero horizontal overflow; sticky compact turn/soul header, scrollable card-rail tabs (Board / Opponents / Stack-Log) above a thumb-friendly bottom Hand & Action Dock so every button is effortlessly reachable one-handed.

## Technical Architecture
- **Frontend:** TypeScript + React + Vite bundled cleanly into `./dist`, with deterministic shared rules engine (`src/game/engine.ts`, `src/game/cards.ts`, `src/game/bot.ts`) usable identically both in local Solo mode (zero-latency client execution) and authoritative Multiplayer mode (running inside Cloudflare Durable Object!).
- **Multiplayer Realtime Sync:** Cloudflare Worker (`src/worker.ts`) serving static Vite `./dist` assets via `ASSETS` binding + Durable Object `GameRoom` (`GET /api/room/:code/ws`, `POST /api/rooms`) with state projection that hides other players' private Loot hands while broadcasting public table state, stack windows, dice animations, and bribe offers.
- **QR Code Generation:** Client-side bundled `qrcode` SVG renderer (`data-testid="room-qr"`) — zero external QR API dependencies.
- **Deployment Target:** `https://four-souls.carpediem007.workers.dev` on Cloudflare account `3ab8ba861c376f301ac4445ff0777f62` and GitHub archive `https://github.com/carpediemb/four-souls`.

## Research Sources
- [Four Souls Official Extended Rulebook](https://foursouls.com/rules/extended-rulebook/) — Authoritative v2 game zones, LIFO stack & priority rules, Loot play timing, and Requiem Room deck mechanics.
- [Four Souls Comprehensive Rules Reference](https://www.bgames.com.ua/rules/the_binding_of_isaac_four_souls_eng.pdf) — Exact Bonus Soul triggers (Greed 25¢, Gluttony 10 Loot, Guppy 2 items), Lost Soul, Pandora's Box, The Bone, and death-fizzle edge cases.
- [r/FourSouls Community House Rules & Pacing Discussion](https://www.reddit.com/r/FourSouls/comments/1ityqqs/how_yall_play_the_game_looking_for_some_ideas/) — Community consensus favoring Pick 1-of-3 Character drafting and seeding early basic monsters near the top of the deck to prevent Turn-1 boss lockouts.
- [r/FourSouls Deck Lists & Character Balance Thread](https://www.reddit.com/r/FourSouls/comments/1bjhzyc/four_souls_deck_lists/) — Player feedback highlighting character draft fairness and rewarding Room cycling.
- [Maestro Media — Binding of Isaac: Four Souls Requiem Overview](https://maestromedia.com/pages/binding-of-isaac) — Core pillars of cooperation, bartering, betrayal, and combo synergy.
