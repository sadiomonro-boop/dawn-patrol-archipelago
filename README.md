# dawn-patrol-archipelago

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/sadiomonro-boop/dawn-patrol-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/sadiomonro-boop/dawn-patrol-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Dawn Patrol Archipelago** is a complete flight game set over a sunrise
archipelago. You fly the Kestrel KP-2, a cream-and-teal prop plane, on a
three-leg sortie: thread the five-ring gold course over the islands, drop a
cargo crate by parachute into the lit anchorage at Harbour Cay, then bring
her home to the island strip before the fuel runs dry. Hard landings bend
the hull, a stall drops the nose, the dawn breeze pushes you off course,
and every sortie after the first tightens the rings and trims the margin.

The whole world is drawn by a hand-written 3D projection on Canvas 2D —
faceted islands with beaches, trees and lit houses, a harbour with cranes
and sailboats, a lighthouse with a rotating beam, PAPI lights and approach
lights on the home runway — with no images, no library and no network
request. The lit instrument panel carries airspeed, artificial horizon,
altitude, fuel, hull and climb rate under a big ALT / SPD / HDG readout,
a compass tape and a minimap.

## The sortie

1. **Ring course** — five glowing rings sweep north-east into the sunrise.
   Centre hits pay a bonus; flying outside a ring means coming around again.
2. **Cargo drop** — line up over the green anchorage at Harbour Cay and
   press Space. The crate drifts under its parachute; accuracy pays.
3. **Bring her home** — land on the strip (watch the PAPI lights), stop,
   and collect landing, fuel, hull, time and smoothness bonuses.

Fuel and hull turn the flight into decisions: full throttle is fast but
thirsty, rough fields and heavy arrivals cost hull, and ditching in the
sea ends the sortie.

## Controls

| Keys | Action |
| --- | --- |
| W / S or ↑ / ↓ | pitch (push nose down / pull nose up) |
| A / D or ← / → | bank left / right (rudder while rolling) |
| Mouse | steer — position from centre is the stick |
| Shift / Ctrl (or wheel) | throttle up / down |
| Space or B | drop the cargo crate |
| C | chase / cockpit camera |
| P | pause |
| R | restart the sortie |
| M | mute the engine |

A gamepad's left stick and triggers work too. Engine and slipstream sound
is synthesised with WebAudio and starts on your first click or keypress.

## Screenshots

![Cover — chase view, first gold ring ahead over the dawn islands](screenshots/1-cover-ring-course.jpg)
![Cockpit — final approach to the home strip, PAPI lights and lit panel](screenshots/2-cockpit-final-approach.jpg)
![Low pass over Harbour Cay — cranes, sailboats and the drop zone](screenshots/3-harbour-cargo-run.jpg)
![Sortie complete — score breakdown on the home strip](screenshots/4-sortie-complete.jpg)

## Run it

```sh
python3 -m http.server 8000 --directory game
# then open http://localhost:8000 in desktop Chrome
```

Or hand the entry in exactly as the grader does (Node 22+):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

- `game/src/config.js` — tuning, dawn palette, wind, key help
- `game/src/world.js` — islands, runway, drop zone, ring anchors, terrain height
- `game/src/aircraft.js` — flight model: throttle, bank, stall, fuel, hull, ground handling
- `game/src/missions.js` — sortie state machine: rings, cargo, landing verdict, scoring
- `game/src/input.js` — keyboard, mouse stick, wheel throttle, gamepad
- `game/src/render.js` — 3D projection, sky/sea/islands/harbour/runway/rings, the Kestrel
- `game/src/hud.js` — ALT/SPD/HDG bar, compass tape, instrument panel, minimap, panels
- `game/src/audio.js` — synthesised engine, slipstream and event sounds
- `game/src/main.js` — game loop, particles, deterministic `?shot=1..4` scenes
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=kpeyh02w&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
