# The Binding of Isaac: Four Souls — Release Changelog

## Live Links
- **Live Game:** https://four-souls.carpediem007.workers.dev
- **JenGames Factory Listing:** https://jengames.com/factory/ (with custom 16:9 box cover art `/assets/cover-four-souls.webp`)
- **GitHub Repository:** https://github.com/carpediemb/four-souls

## Top Features & Upgrades Adopted (Gemini + Codex Synthesis)
1. **12 Iconic Characters & Faithful v2 Eternal Items (1-of-3 Draft):** Isaac (The D6), Maggy (Yum Heart), Cain (Sleight of Hand), Judas (Book of Belial), Samson (Blood Lust), Lazarus (Lazarus' Rags), Blue Baby (Forever Alone), Azazel (Lord of the Pit — both attack-cancel & 4+ monster damage roll), Eden (Draft 1-of-3 Eternal Treasure), The Lost (1 Eternal Soul + Holy Mantle), Lilith (Incubus), and The Forgotten (The Bone — exact v2 5-counter Soul ascension).
2. **120+ Card Library, 8 Requiem Rooms & 3 Bonus Souls:** 42 Treasures (including 4 Guppy pieces for *Soul of Guppy*), 62 Loot cards, 36 Monsters/Bosses/Events (including Delirium's v2 +2 Treasures, Satan!, Mom's Heart!, Monstro, Four Horsemen), 8 Requiem Rooms, and live Bonus Souls progress tracking (*Greed* 25¢, *Gluttony* 10 Loot, *Guppy* 2+ items).
3. **True LIFO Reaction Stack + Smart Priority:** Dice rolls, Loot cards, Activated/Paid items, and Player Deaths resolve LIFO on a visual Stack with `Respond`, `Pass & Resolve`, and `Full Control` toggle—auto-passing seats with zero legal responses without leaking hidden hands.
4. **Foothold + Prize Opening & Blitz Scavenge:** Slot 1 always opens with an approachable basic monster while Slot 2 opens with a 1-Soul Boss; 3-Soul Blitz includes the `Scavenge` (`Loot 2, Discard 1`) comeback rule for stalled players.
5. **Public, Breakable Table Bargains:** 1-click coin bribe offers outside the stack with classic non-binding promises—evaluated dynamically by both humans and Greedy/Schemer AI bots.
6. **Authoritative Cloudflare Durable Objects Multiplayer:** 4-letter Room Code + locally rendered SVG QR code (`?room=XXXX`), seat-scoped state projection (zero hidden Loot hand leaks), Durable Object storage persistence, `sessionStorage` seat-token rejoin, and optional AI Bot backfill.
7. **Grimdark Tabletop Visuals & Procedural Web Audio:** Hand-inked grimdark SVG card art library, tactile animated D6 roller with explicit hit/miss combat odds, full-card Inspector modal, and procedural Web Audio SFX with persistent Mute toggle.

## Issues Discovered & Fixed During QA
- **Engine Fixture Catch:** Added per-mode counter validation for *The Bone* so `soul_5` strictly requires 5 counters at dispatch time.
- **Codex Round 1 QA (`P2-01`):** Fixed Azazel's *Lord of the Pit* to implement both spec branches (`Cancel active attack` OR `Roll 4+ for 1 dmg to a monster`), expanded bespoke card art across Pills/Butter Bean/Horsemen/Gaper/Spider/Battery/Credit Card/Knives, added compact mobile Room banner so monsters stay above the fold at `390×844`, deduplicated the live dice banner, clarified Stack target labels, and sped up solo bot turns (`260ms`).
- **Codex Round 2 QA (`P2-01`):** Fixed mobile hand heading & card clipping at `390×844` by adding `min-width: 0` on `.player-mat-grid` children, wrapping section headers, and rendering the mobile Loot hand as a responsive 2-column grid (verified `clippedCards: 0` & `overflowX: 0`).

## Final Verification & Eval Gate Summary
- **Engine Unit & Simulation Suite (`npm run test:engine`):** PASS (all v2 card/projection fixtures + 15/15 full 3-bot matches completing cleanly, avg 13.3 turns).
- **Eval Gate 1A (`plan`) & 1B (`review`):** PASS (185 web sources consulted by Codex `gpt-6.2-sol`).
- **Eval Gate 2 (`smoke --multiplayer`):** PASS (HTTP 200, 0 console/page/network errors, 0px overflow on desktop & mobile, live Room Code & local SVG QR verified).
- **Stage 4 Live Browser QA (2 Codex Rounds + Live 2-Device E2E Verification):** 0 P0 blockers, 0 P1 bugs, 0 console/network errors, full solo combat + Soul claim verified, live 2-device Host + Guest draft, synchronized combat, zero mobile hand clipping, and seamless page-reload rejoin verified.
- **Eval Gate 4 (`jengames-verify --target factory`):** PASS (`https://jengames.com/factory/` HTTP 200, live game URL HTTP 200, custom 16:9 cover art HTTP 200, all existing Factory games preserved).
