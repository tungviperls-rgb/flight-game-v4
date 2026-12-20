// flight.js — the sortie: flight model, controls state, missions, fuel,
// damage, ring scoring, landing judgement and crash handling.
import { RING_COURSE, RUNWAY, WORLD, terrainHeight } from "./world.js";

export const PHASE = {
  BRIEFING: "briefing",
  FLYING: "flying",
  LANDED: "landed",
  CRASHED: "crashed",
  DITCHED: "ditched",
};

export function newSortie() {
  return {
    phase: PHASE.BRIEFING,
    // Airborne south of the valley, already trimmed for the first ring.
    x: -40, y: 305, z: -1980,
    heading: 0.06,        // radians, 0 = north
    pitch: 0.015,         // radians, positive = nose up
    roll: 0,
    speed: 62,            // metres per second
    throttle: 0.62,
    verticalSpeed: 0,
    gearDown: false,
    flaps: 0,             // 0, 1 or 2 stages
    fuel: 100,
    damage: 0,
    score: 0,
    ringIndex: 0,
    ringsFlown: [],
    elapsed: 0,
    message: "",
    messageUntil: 0,
    warning: "",
    camera: "chase",      // "chase" or "cockpit"
    paused: false,
    muted: false,
    touchdown: null,
    bestLanding: null,
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function headingDegrees(state) {
  const deg = ((state.heading * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function altitudeFeet(state) {
  return Math.max(0, Math.round(state.y * 3.28084));
}

export function speedKnots(state) {
  return Math.round(state.speed * 1.94384);
}

export function nextRing(state) {
  return state.ringIndex < RING_COURSE.length ? RING_COURSE[state.ringIndex] : null;
}

export function missionText(state) {
  const ring = nextRing(state);
  if (ring) return `Ring ${state.ringIndex + 1}/5 — ${ring.label}`;
  return "All rings flown — land on Rwy 36";
}

function say(state, text, now, seconds = 3.2) {
  state.message = text;
  state.messageUntil = now + seconds;
}

// Advance the flight model. `input` carries the pilot's hands:
// { bank, pitchInput, throttleDelta, brake } each roughly in [-1, 1].
export function stepFlight(state, input, dt, now, events) {
  if (state.phase !== PHASE.FLYING || state.paused) return;
  state.elapsed += dt;

  // --- controls answer at every speed, softer when slow -------------------
  const authority = clamp(state.speed / 55, 0.35, 1.15);
  const targetRoll = clamp(input.bank, -1, 1) * 1.05;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.4);
  state.heading += (Math.tan(state.roll) * 9.81 / Math.max(24, state.speed)) * dt * 1.9;

  const pitchRate = clamp(input.pitchInput, -1, 1) * 0.52 * authority;
  state.pitch = clamp(state.pitch + pitchRate * dt, -0.62, 0.55);
  if (Math.abs(input.pitchInput) < 0.04) {
    state.pitch += (0.012 - state.pitch) * Math.min(1, dt * 0.55); // gentle trim
  }

  state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const flapDrag = state.flaps * 0.055;
  const gearDrag = state.gearDown ? 0.045 : 0;
  const brakeDrag = input.brake ? 0.16 : 0;
  const thrust = state.fuel > 0 ? state.throttle * 15.5 : 0;
  const drag = 0.0034 * state.speed * state.speed * (1 + flapDrag * 4 + gearDrag * 3 + brakeDrag * 5);
  const gravityAlongPath = -Math.sin(state.pitch) * 9.81;
  state.speed = clamp(state.speed + (thrust - drag + gravityAlongPath) * dt, 0, 118);

  // Fuel burn turns throttle discipline into a decision.
  if (state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - dt * (0.16 + state.throttle * state.throttle * 0.85));
    if (state.fuel === 0) { say(state, "Tank dry — glide her home!", now, 4); events.push("fuel-empty"); }
  }

  // --- move through the valley ---------------------------------------------
  const stallSpeed = 30 - state.flaps * 3.5;
  const stalled = state.speed < stallSpeed;
  const sink = stalled ? (stallSpeed - state.speed) * 0.55 : 0;
  const climb = Math.sin(state.pitch) * state.speed - sink;
  state.verticalSpeed = climb;
  const groundSpeed = Math.cos(state.pitch) * state.speed;
  state.x += Math.sin(state.heading) * groundSpeed * dt;
  state.z += Math.cos(state.heading) * groundSpeed * dt;
  state.y += climb * dt;

  // Soft valley walls: nudge a wandering pilot back toward the course.
  const range = Math.hypot(state.x, state.z - 200);
  if (range > WORLD.bounds) {
    const home = Math.atan2(-state.x, 200 - state.z);
    state.heading += wrapAngle(home - state.heading) * dt * 0.5;
    say(state, "Turning back to Ember Valley…", now, 1.6);
  }
  state.y = Math.min(state.y, 1500);

  // --- warnings the pilot can act on ---------------------------------------
  state.warning =
    stalled ? "STALL — nose down, add power" :
    state.fuel < 18 && state.fuel > 0 ? "LOW FUEL" :
    state.damage > 62 ? "AIRFRAME CRITICAL" : "";

  checkRings(state, now, events);
  checkGround(state, now, events);
}

function checkRings(state, now, events) {
  const ring = nextRing(state);
  if (!ring) return;
  const dist = Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z);
  if (dist < ring.r * 0.92) {
    const centred = 1 - dist / (ring.r * 0.92);
    const points = 400 + Math.round(centred * 600);
    state.score += points;
    state.ringsFlown.push(ring.label);
    state.ringIndex += 1;
    events.push("ring");
    if (state.ringIndex >= RING_COURSE.length) {
      say(state, `${ring.label} +${points} — now land on Runway 36, gear down (G)`, now, 5);
    } else {
      say(state, `${ring.label} threaded! +${points}`, now);
    }
  }
}

function onRunway(state) {
  return Math.abs(state.x - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
         state.z > RUNWAY.zNear - 30 && state.z < RUNWAY.zFar + 30;
}

function checkGround(state, now, events) {
  const ground = terrainHeight(state.x, state.z);
  const gearClearance = state.gearDown ? 3.2 : 1.4;
  if (state.y > ground + gearClearance) return;

  const gentle = state.verticalSpeed > -4.2 && Math.abs(state.roll) < 0.24;
  if (ground <= WORLD.seaLevel + 1.5 && !onRunway(state)) {
    state.phase = gentle && state.speed < 46 ? PHASE.DITCHED : PHASE.CRASHED;
    state.y = WORLD.seaLevel + 1;
    say(state, state.phase === PHASE.DITCHED
      ? "A smooth ditching — the harbour boat is coming."
      : "She hit the water hard.", now, 8);
    events.push("splash");
    return;
  }
  if (onRunway(state) && state.gearDown && gentle && state.speed < 58 &&
      Math.abs(wrapAngle(state.heading)) < 0.5) {
    const sinkScore = Math.max(0, 1 - Math.abs(state.verticalSpeed) / 4.2);
    const centreScore = Math.max(0, 1 - Math.abs(state.x - RUNWAY.x) / (RUNWAY.width / 2));
    const landingPoints = Math.round(500 + sinkScore * 700 + centreScore * 400 +
      (state.ringIndex >= RING_COURSE.length ? 600 : 0));
    state.score += landingPoints;
    state.phase = PHASE.LANDED;
    state.y = WORLD.airfieldY + gearClearance;
    state.touchdown = { sink: state.verticalSpeed, points: landingPoints };
    say(state, `Touchdown on Runway 36! Landing +${landingPoints}`, now, 8);
    events.push("landed");
    return;
  }
  if (gentle && state.speed < 40 && ground > 8) {
    // A rough field landing: survivable, costly, and it ends the sortie.
    state.damage = Math.min(100, state.damage + 38);
    state.phase = PHASE.LANDED;
    state.y = ground + gearClearance;
    say(state, state.gearDown
      ? "Down in a field — bent gear, whole pilot."
      : "Belly landing in the pasture. She will fly again.", now, 8);
    events.push("landed");
    return;
  }
  state.damage = 100;
  state.phase = PHASE.CRASHED;
  state.y = ground + 1;
  say(state, onRunway(state) && !state.gearDown
    ? "Gear up on the runway — sparks, then silence."
    : "The valley wins this one.", now, 8);
  events.push("crash");
}

// Rolling to a stop after touchdown, so landings read as landings.
export function stepRollout(state, dt) {
  if (state.phase !== PHASE.LANDED && state.phase !== PHASE.DITCHED) return;
  state.speed = Math.max(0, state.speed - dt * (state.phase === PHASE.DITCHED ? 9 : 6.5));
  state.x += Math.sin(state.heading) * state.speed * dt;
  state.z += Math.cos(state.heading) * state.speed * dt;
  state.roll += (0 - state.roll) * Math.min(1, dt * 2);
  state.pitch += (0 - state.pitch) * Math.min(1, dt * 2);
}

export function toggleGear(state, now) {
  state.gearDown = !state.gearDown;
  say(state, state.gearDown ? "Gear down — three greens" : "Gear up", now, 1.8);
  return state.gearDown;
}

export function cycleFlaps(state, now) {
  state.flaps = (state.flaps + 1) % 3;
  say(state, ["Flaps up", "Flaps one stage", "Full flaps"][state.flaps], now, 1.8);
  return state.flaps;
}
