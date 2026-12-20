// main.js — Ember Valley Airways: input (keyboard + mouse), the game loop,
// synthesized engine and event sounds, and the screenshot poses.
import { PHASE, cycleFlaps, newSortie, stepFlight, stepRollout, toggleGear } from "./flight.js";
import { drawAircraftShadow, drawWorld } from "./render.js";
import { drawChaseAircraft, drawCockpit } from "./aircraft.js";
import { drawHud } from "./hud.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const briefing = document.getElementById("briefing");
const takeoffButton = document.getElementById("takeoff");

let state = newSortie();
const keys = new Set();
const mouse = { x: 0, y: 0, active: false, throttleKick: 0 };
let clock = 0;           // seconds of world time (sun, lamps, prop)
let lastFrame = performance.now();

// ---- synthesized sound: engine hum, ring chime, touchdown thud --------------

const sound = { ctx: null, engine: null, engineGain: null };
function startSound() {
  if (sound.ctx || state.muted) return;
  try {
    sound.ctx = new (window.AudioContext || window.webkitAudioContext)();
    sound.engine = sound.ctx.createOscillator();
    sound.engine.type = "sawtooth";
    const filter = sound.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    sound.engineGain = sound.ctx.createGain();
    sound.engineGain.gain.value = 0.0;
    sound.engine.connect(filter).connect(sound.engineGain).connect(sound.ctx.destination);
    sound.engine.start();
  } catch {
    sound.ctx = null;
  }
}
function updateEngineSound() {
  if (!sound.ctx || !sound.engine) return;
  const target = state.phase === PHASE.FLYING && !state.muted
    ? 0.018 + state.throttle * 0.05 : 0;
  sound.engineGain.gain.setTargetAtTime(target, sound.ctx.currentTime, 0.12);
  sound.engine.frequency.setTargetAtTime(
    52 + state.throttle * 88 + state.speed * 0.22, sound.ctx.currentTime, 0.1);
}
function chime(notes, spacing = 0.11, volume = 0.14) {
  if (!sound.ctx || state.muted) return;
  notes.forEach((freq, i) => {
    const osc = sound.ctx.createOscillator();
    const gain = sound.ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const at = sound.ctx.currentTime + i * spacing;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.55);
    osc.connect(gain).connect(sound.ctx.destination);
    osc.start(at);
    osc.stop(at + 0.6);
  });
}
function playEvent(event) {
  if (event === "ring") chime([880, 1174.7, 1568]);
  else if (event === "landed") chime([523.3, 659.3, 784, 1046.5], 0.13, 0.16);
  else if (event === "crash" || event === "splash") chime([196, 146.8, 98], 0.16, 0.2);
  else if (event === "fuel-empty") chime([659.3, 523.3], 0.18, 0.15);
}

// ---- input ---------------------------------------------------------------------

function readInput() {
  let bank = 0, pitchInput = 0, throttleDelta = 0;
  if (keys.has("a") || keys.has("arrowleft")) bank -= 1;
  if (keys.has("d") || keys.has("arrowright")) bank += 1;
  if (keys.has("w") || keys.has("arrowup")) pitchInput += 1;
  if (keys.has("s") || keys.has("arrowdown")) pitchInput -= 1;
  if (keys.has("shift")) throttleDelta += 1;
  if (keys.has("control")) throttleDelta -= 1;
  if (mouse.active && state.phase === PHASE.FLYING) {
    bank += mouse.x * 1.15;
    pitchInput += -mouse.y * 1.05;
  }
  throttleDelta += mouse.throttleKick;
  mouse.throttleKick *= 0.55;
  return {
    bank: Math.max(-1, Math.min(1, bank)),
    pitchInput: Math.max(-1, Math.min(1, pitchInput)),
    throttleDelta,
    brake: keys.has(" "),
  };
}

function beginSortie() {
  if (state.phase === PHASE.BRIEFING) {
    state.phase = PHASE.FLYING;
    state.message = "River Gate ahead — thread the golden ring";
    state.messageUntil = clock + 4;
  }
  briefing.classList.add("hidden");
  startSound();
  if (sound.ctx && sound.ctx.state === "suspended") sound.ctx.resume();
}

function restartSortie() {
  const camera = state.camera;
  const muted = state.muted;
  state = newSortie();
  state.camera = camera;
  state.muted = muted;
  state.phase = PHASE.FLYING;
  state.message = "River Gate ahead — thread the golden ring";
  state.messageUntil = clock + 4;
  briefing.classList.add("hidden");
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  keys.add(key);
  if (event.repeat) return;
  if (key === "enter" || key === " ") beginSortie();
  else if (key === "r" && state.phase !== PHASE.BRIEFING) restartSortie();
  else if (key === "c") state.camera = state.camera === "chase" ? "cockpit" : "chase";
  else if (key === "g" && state.phase === PHASE.FLYING) { toggleGear(state, clock); chime([392], 0, 0.07); }
  else if (key === "f" && state.phase === PHASE.FLYING) cycleFlaps(state, clock);
  else if (key === "p") state.paused = !state.paused;
  else if (key === "m") { state.muted = !state.muted; if (!state.muted) startSound(); }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener("mouseleave", () => { mouse.active = false; mouse.x = 0; mouse.y = 0; });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  mouse.throttleKick += event.deltaY < 0 ? 2.6 : -2.6;
}, { passive: false });
canvas.addEventListener("click", beginSortie);
takeoffButton.addEventListener("click", beginSortie);

// ---- screenshot poses: real states of the same game, frozen for the camera ----

const SHOTS = {
  chase: {
    x: -60, y: 342, z: -760, heading: 0.58, pitch: 0.02, roll: -0.20,
    speed: 67, throttle: 0.72, ringIndex: 1, score: 950, fuel: 79, elapsed: 74,
    camera: "chase", message: "Village Gate ahead — mind the church tower",
  },
  cockpit: {
    x: 60, y: 318, z: -560, heading: 0.78, pitch: 0.03, roll: 0.10,
    speed: 64, throttle: 0.68, ringIndex: 1, score: 950, fuel: 77, elapsed: 96,
    camera: "cockpit", verticalSpeed: 2.4,
    message: "Village Gate — instruments lit, valley below",
  },
  approach: {
    x: -192, y: 128, z: 1505, heading: 0.015, pitch: -0.055, roll: 0.03,
    speed: 43, throttle: 0.34, ringIndex: 5, score: 4850, fuel: 31, elapsed: 402,
    camera: "chase", gearDown: true, flaps: 2, verticalSpeed: -2.6,
    message: "Final approach — Runway 36, gear down",
  },
  ring: {
    x: -1120, y: 478, z: 690, heading: 0.52, pitch: 0.01, roll: -0.34,
    speed: 71, throttle: 0.8, ringIndex: 3, score: 2900, fuel: 58, elapsed: 238,
    camera: "chase", message: "Turbine Gate — bank through the gold",
  },
};
const shotName = new URLSearchParams(location.search).get("shot");
const frozen = Boolean(shotName && SHOTS[shotName]);
if (frozen) {
  Object.assign(state, SHOTS[shotName]);
  state.phase = PHASE.FLYING;
  state.messageUntil = Infinity;
  briefing.classList.add("hidden");
  clock = 12.5;
}

// ---- the loop --------------------------------------------------------------------

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  if (!frozen) {
    if (!state.paused) clock += dt;
    const events = [];
    stepFlight(state, readInput(), dt, clock, events);
    stepRollout(state, dt);
    for (const event of events) playEvent(event);
    updateEngineSound();
  }
  const { project } = drawWorld(ctx, state, clock);
  if (state.camera === "chase") {
    drawAircraftShadow(ctx, state, project);
    drawChaseAircraft(ctx, state, project, clock);
  } else {
    drawCockpit(ctx, state, clock);
  }
  drawHud(ctx, state, clock, clock);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
