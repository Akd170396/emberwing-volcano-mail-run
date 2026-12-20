[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Akd170396/emberwing-volcano-mail-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Akd170396/emberwing-volcano-mail-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Emberwing — Volcano Mail Run

A complete browser flight game in hand-rolled WebGL: one sunset sortie over a
volcanic archipelago in a twin-prop mail plane.

**The sortie, in three acts**
1. **Ring tour** — thread 10 glowing sky-rings from the harbour, up the ash
   shoulder, over the crater crown and around the islets.
2. **Cargo drops** — parachute 3 mail crates onto painted beach targets.
3. **Home landing** — bring her back to the south strip, gear down, gentle,
   with fuel and hull to spare. A pilot grade (D to S) closes the debrief.

**Flying** — W/S throttle (wheel trims), arrow keys or mouse to pitch and
bank, G gear, B drop cargo, C camera (chase / cockpit / tower), P pause,
R restart, M mute. Stall, wind gusts, fuel burn and hull damage turn the
sortie into decisions; the HUD shows compass heading, speed and altitude
tapes, artificial horizon, annunciators and a chart minimap.

**World** — deterministic low-poly terrain: a smoking volcano with a lava
river, five islets, harbour towns with lit windows, a lighthouse, sailboats,
palm beaches, pine slopes, drifting clouds and a gull flock, all under a
gradient sunset sky. No network, no libraries: static files under `game/`.

Serve it with `node serve.ts`, then open http://localhost:8080 — or open
`game/index.html` from any static server. `main.ts` (Node 22) hands the game
in: it copies `game/` and `screenshots/` to `/output` and writes the dossier.

Built for the make.fun best-flight-game bounty:
https://make.fun/bounty/best-flight-game-20261220-1200?ref=s3svssng
