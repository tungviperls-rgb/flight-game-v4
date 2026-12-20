[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/tungviperls-rgb/flight-game-v4/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/tungviperls-rgb/flight-game-v4/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# Ember Valley Airways

A sunset flight game for the [make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
Thread five glowing rings over a river valley at dusk — past the village
church tower, the stone bridge, the wind turbines on the western ridge and
the harbour light — then bring her home to Runway 36 before the tank runs
dry. Chase and cockpit cameras, lit instruments, altitude / speed / heading
tapes, a compass with a bearing bug, a valley minimap, fuel and hull to
manage, gear and flaps for the landing, and a debrief that scores how
gently you touched down.

## Play

Serve the `game/` folder with any static server and open it in desktop
Chrome — no build step, no network requests, keyboard and mouse:

```sh
node serve.ts
# then open http://localhost:8080
```

- **Mouse** steer · **wheel / Shift / Ctrl** throttle
- **A D** bank · **W S** climb / descend · **Space** air brake
- **G** landing gear · **F** flaps · **C** chase / cockpit camera
- **P** pause · **R** restart sortie · **M** sound

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the kit's vendored `buildDossier`.

## Layout

- `game/src/world.js` — terrain, river, sea, village, airfield, landmarks
- `game/src/render.js` — sunset sky, projected terrain, runway, rings
- `game/src/aircraft.js` — the 3D airframe and the cockpit panel
- `game/src/flight.js` — flight model, missions, fuel, landing judgement
- `game/src/hud.js` — compass, tapes, mission card, minimap, debrief
- `game/src/main.js` — input, game loop, synthesized sound, shot poses

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
