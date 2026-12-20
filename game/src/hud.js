// hud.js — everything the pilot reads at a glance: compass tape, altitude
// and speed tapes, mission card, fuel and damage, minimap, messages and
// the end-of-sortie debrief.
import { VIEW_H, VIEW_W } from "./render.js";
import { PHASE, altitudeFeet, headingDegrees, missionText, nextRing, speedKnots } from "./flight.js";
import { RING_COURSE, RUNWAY, riverCenterX } from "./world.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FONT = "'Trebuchet MS', sans-serif";

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = "rgba(20,12,34,0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,130,0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function bar(ctx, x, y, w, fraction, colour, warnColour) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, 10, 5);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(10, w * clamp(fraction, 0, 1)), 10, 5);
  ctx.fillStyle = fraction < 0.22 && warnColour ? warnColour : colour;
  ctx.fill();
}

// ---- compass tape across the top ---------------------------------------------

function drawCompassTape(ctx, state) {
  const w = 460, x = VIEW_W / 2 - w / 2, y = 14, h = 44;
  panel(ctx, x, y, w, h, 10);
  const heading = headingDegrees(state);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  ctx.textAlign = "center";
  for (let deg = -70; deg <= 70; deg += 5) {
    const value = Math.round((heading + deg) / 5) * 5;
    const offset = ((value - heading + 540) % 360) - 180;
    const px = VIEW_W / 2 + offset * 3.1;
    const shown = ((value % 360) + 360) % 360;
    if (shown % 45 === 0) {
      const label = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][shown / 45];
      ctx.font = `700 19px ${FONT}`;
      ctx.fillStyle = label === "N" ? "#ffd166" : "#f4ecd8";
      ctx.fillText(label, px, y + 27);
    } else if (shown % 30 === 0) {
      ctx.font = `700 13px ${FONT}`;
      ctx.fillStyle = "rgba(244,236,216,0.85)";
      ctx.fillText(String(shown / 10).padStart(2, "0"), px, y + 25);
    }
    ctx.fillStyle = "rgba(255,217,160,0.8)";
    ctx.fillRect(px - 1, y + h - 11, 2, shown % 15 === 0 ? 8 : 5);
  }
  // Bearing bug for the next ring (or the runway).
  const target = nextRing(state) ?? { x: RUNWAY.x, z: RUNWAY.zNear + 300 };
  const bearing = (Math.atan2(target.x - state.x, target.z - state.z) * 180) / Math.PI;
  const rel = ((bearing - heading + 540) % 360) - 180;
  if (Math.abs(rel) < 72) {
    const px = VIEW_W / 2 + rel * 3.1;
    ctx.fillStyle = "#5eead4";
    ctx.beginPath();
    ctx.moveTo(px, y + 6); ctx.lineTo(px - 7, y + 16); ctx.lineTo(px + 7, y + 16);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Centre lubber line and digital heading.
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2, y + h + 2);
  ctx.lineTo(VIEW_W / 2 - 8, y + h + 14);
  ctx.lineTo(VIEW_W / 2 + 8, y + h + 14);
  ctx.closePath(); ctx.fill();
  panel(ctx, VIEW_W / 2 - 52, y + h + 15, 104, 34, 8);
  ctx.font = `700 21px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("HDG " + String(Math.round(heading)).padStart(3, "0") + "°", VIEW_W / 2, y + h + 39);
}

// ---- altitude and speed tapes --------------------------------------------------

function drawTape(ctx, side, state) {
  const isAlt = side === "alt";
  const value = isAlt ? altitudeFeet(state) : speedKnots(state);
  const step = isAlt ? 200 : 20;
  const perUnit = isAlt ? 0.085 : 1.55;
  const w = 104, h = 330;
  const x = isAlt ? VIEW_W - w - 18 : 18;
  const y = VIEW_H / 2 - h / 2 - 18;
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 10); ctx.clip();
  ctx.font = `700 15px ${FONT}`;
  const first = Math.floor((value - h / 2 / perUnit) / step) * step;
  for (let v = first; v < value + h / 2 / perUnit + step; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * perUnit;
    ctx.fillStyle = "rgba(255,217,160,0.9)";
    ctx.fillRect(isAlt ? x + 8 : x + w - 22, py - 1, 14, 2);
    if (Math.abs(py - (y + h / 2)) < 34) continue;
    ctx.fillStyle = "rgba(244,236,216,0.92)";
    ctx.textAlign = isAlt ? "left" : "right";
    ctx.fillText(isAlt ? v.toLocaleString("en-US") : String(v), isAlt ? x + 27 : x + w - 27, py + 5);
  }
  // Danger band: slow speed or low altitude.
  if ((!isAlt && value < 78) || (isAlt && value < 420)) {
    ctx.fillStyle = "rgba(255,80,60,0.20)";
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
  // Digital readout in the middle.
  const boxY = y + h / 2 - 25;
  ctx.beginPath();
  ctx.roundRect(x - 4, boxY, w + 8, 50, 9);
  ctx.fillStyle = "#ffd166";
  ctx.fill();
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#3a2410";
  ctx.fillText(isAlt ? "ALTITUDE FT" : "SPEED KT", x + w / 2, boxY + 17);
  ctx.font = `800 24px ${FONT}`;
  ctx.fillStyle = "#1c1226";
  ctx.fillText(value.toLocaleString("en-US"), x + w / 2, boxY + 42);
  if (isAlt) {
    const vs = Math.round(state.verticalSpeed * 197);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = vs >= 0 ? "#8ef2d2" : "#ffb09a";
    ctx.fillText((vs >= 0 ? "▲ +" : "▼ ") + vs + " fpm", x + w / 2, y + h + 22);
  } else {
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = "#ffd9a0";
    ctx.fillText("THR " + Math.round(state.throttle * 100) + "%", x + w / 2, y + h + 22);
  }
}

// ---- mission card ---------------------------------------------------------------

function drawMissionCard(ctx, state) {
  const x = 18, y = 16, w = 292, h = 132;
  panel(ctx, x, y, w, h, 14);
  ctx.textAlign = "left";
  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText("EMBER VALLEY AIRWAYS", x + 16, y + 27);
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(missionText(state), x + 16, y + 52);
  // Ring pips.
  RING_COURSE.forEach((ring, i) => {
    const px = x + 24 + i * 34, py = y + 74;
    ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.strokeStyle = i < state.ringIndex ? "#52ff9a" : i === state.ringIndex ? "#ffd166" : "rgba(94,234,212,0.7)";
    ctx.lineWidth = i === state.ringIndex ? 4 : 3;
    ctx.stroke();
    if (i < state.ringIndex) {
      ctx.fillStyle = "#52ff9a";
      ctx.font = `800 13px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("✓", px, py + 5);
      ctx.textAlign = "left";
    }
  });
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = "#8ef2d2";
  ctx.textAlign = "right";
  ctx.fillText(state.score.toLocaleString("en-US") + " pts", x + w - 16, y + 76);
  ctx.textAlign = "left";
  ctx.font = `700 12.5px ${FONT}`;
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText("FUEL", x + 16, y + 102);
  bar(ctx, x + 62, y + 93, 118, state.fuel / 100, "#ffb84d", "#ff5040");
  ctx.fillText(Math.round(state.fuel) + "%", x + 186, y + 102);
  ctx.fillText("HULL", x + 16, y + 124);
  bar(ctx, x + 62, y + 115, 118, 1 - state.damage / 100, "#5eead4", "#ff5040");
  ctx.fillText(Math.round(100 - state.damage) + "%", x + 186, y + 124);
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  ctx.textAlign = "right";
  ctx.fillStyle = "#f4ecd8";
  ctx.fillText(`${mins}:${String(secs).padStart(2, "0")}`, x + w - 16, y + 124);
  ctx.textAlign = "left";
}

// ---- minimap ----------------------------------------------------------------------

function drawMinimap(ctx, state) {
  const size = 196, x = 18, y = VIEW_H - size - 16;
  panel(ctx, x, y, size, size, 16);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 14); ctx.clip();
  // Valley floor, sea to the east, ridge to the west.
  ctx.fillStyle = "#46683e";
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#2c5f7c";
  ctx.fillRect(x + size * 0.78, y, size * 0.22, size);
  ctx.fillStyle = "#6d5a6e";
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + size * 0.30, y);
  ctx.lineTo(x + size * 0.20, y + size); ctx.lineTo(x, y + size);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2e6e2";
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + size * 0.16, y); ctx.lineTo(x + size * 0.09, y + size); ctx.lineTo(x, y + size);
  ctx.closePath(); ctx.fill();
  const toMap = (wx, wz) => ({
    x: x + ((wx + 2400) / 5400) * size,
    y: y + size - ((wz + 3000) / 6600) * size,
  });
  // River.
  ctx.strokeStyle = "#57b6d9";
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let z = -2900; z <= 3300; z += 200) {
    const p = toMap(riverCenterX(z), z);
    if (z === -2900) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Village.
  const village = toMap(730, -260);
  ctx.fillStyle = "#ffd9a0";
  ctx.beginPath(); ctx.arc(village.x, village.y, 7, 0, Math.PI * 2); ctx.fill();
  // Runway.
  const r0 = toMap(RUNWAY.x, RUNWAY.zNear), r1 = toMap(RUNWAY.x, RUNWAY.zFar);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
  ctx.font = `800 11px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("36", r1.x + 6, r1.y + 4);
  // Rings.
  RING_COURSE.forEach((ring, i) => {
    const p = toMap(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(p.x, p.y, i === state.ringIndex ? 8 : 6, 0, Math.PI * 2);
    ctx.strokeStyle = i < state.ringIndex ? "#52ff9a" : i === state.ringIndex ? "#ffd166" : "#5eead4";
    ctx.lineWidth = 3;
    ctx.stroke();
  });
  // The aircraft, as a little arrow.
  const plane = toMap(state.x, state.z);
  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate(state.heading);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#c73e33";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.font = `800 12px ${FONT}`;
  ctx.fillStyle = "#ffd9a0";
  ctx.textAlign = "left";
  ctx.fillText("EMBER VALLEY", x + 12, y + size - 10);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("N ↑", x + size - 38, y + 20);
}

// ---- centre cues, messages, debrief -------------------------------------------------

function drawCentreCues(ctx, state, t) {
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  ctx.strokeStyle = "rgba(255,243,207,0.9)";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 21, cy);
  ctx.moveTo(cx + 21, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 21);
  ctx.stroke();
  // Flight-path marker drifts with pitch and roll.
  const fx = cx - state.roll * 90;
  const fy = cy + clamp(-state.pitch * 260, -70, 90) + clamp(-state.verticalSpeed * 1.1, -26, 40);
  ctx.strokeStyle = "#5eead4";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(fx, fy, 9, 0, Math.PI * 2);
  ctx.moveTo(fx - 24, fy); ctx.lineTo(fx - 10, fy);
  ctx.moveTo(fx + 10, fy); ctx.lineTo(fx + 24, fy);
  ctx.moveTo(fx, fy - 9); ctx.lineTo(fx, fy - 17);
  ctx.stroke();
  // Gear / flap / camera state, bottom right.
  const x = VIEW_W - 246, y = VIEW_H - 92;
  panel(ctx, x, y, 228, 76, 12);
  ctx.font = `700 14.5px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillStyle = state.gearDown ? "#52ff9a" : "#f4ecd8";
  ctx.fillText(state.gearDown ? "● GEAR DOWN" : "○ GEAR UP", x + 16, y + 26);
  ctx.fillStyle = state.flaps ? "#ffd166" : "#f4ecd8";
  ctx.fillText("FLAPS " + ["UP", "1", "FULL"][state.flaps], x + 132, y + 26);
  ctx.fillStyle = "#ffd9a0";
  ctx.font = `600 12.5px ${FONT}`;
  ctx.fillText("Mouse steer · Wheel throttle", x + 16, y + 48);
  ctx.fillText("G gear · F flaps · C camera", x + 16, y + 66);
  // Warning banner.
  if (state.warning && state.phase === PHASE.FLYING && Math.sin(t * 7) > -0.35) {
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = "center";
    const w = ctx.measureText(state.warning).width + 44;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy + 118, w, 42, 10);
    ctx.fillStyle = "rgba(160,32,24,0.88)";
    ctx.fill();
    ctx.fillStyle = "#fff3cf";
    ctx.fillText(state.warning, cx, cy + 147);
  }
}

function drawMessage(ctx, state, now) {
  if (!state.message || now > state.messageUntil) return;
  ctx.font = `800 27px ${FONT}`;
  ctx.textAlign = "center";
  const w = ctx.measureText(state.message).width + 52;
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 - w / 2, VIEW_H * 0.205, w, 50, 14);
  ctx.fillStyle = "rgba(20,12,34,0.78)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.8)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText(state.message, VIEW_W / 2, VIEW_H * 0.205 + 35);
}

function drawDebrief(ctx, state) {
  if (state.phase === PHASE.FLYING || state.phase === PHASE.BRIEFING) return;
  const w = 560, h = 300, x = VIEW_W / 2 - w / 2, y = VIEW_H / 2 - h / 2 - 30;
  panel(ctx, x, y, w, h, 20);
  ctx.textAlign = "center";
  const titles = {
    [PHASE.LANDED]: "SORTIE COMPLETE",
    [PHASE.DITCHED]: "DOWN ON THE WATER",
    [PHASE.CRASHED]: "SORTIE LOST",
  };
  ctx.font = `800 36px ${FONT}`;
  ctx.fillStyle = state.phase === PHASE.CRASHED ? "#ff9a86" : "#ffd9a0";
  ctx.fillText(titles[state.phase], VIEW_W / 2, y + 58);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = "#f4ecd8";
  ctx.fillText(state.message, VIEW_W / 2, y + 92);
  const rows = [
    ["Rings threaded", `${state.ringIndex} / 5`],
    ["Fuel remaining", Math.round(state.fuel) + "%"],
    ["Hull remaining", Math.round(100 - state.damage) + "%"],
    ["Flight time", `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}`],
  ];
  if (state.touchdown) rows.push(["Touchdown sink", Math.abs(Math.round(state.touchdown.sink * 197)) + " fpm"]);
  ctx.font = `600 18px ${FONT}`;
  rows.forEach(([label, value], i) => {
    const ry = y + 132 + i * 31;
    ctx.textAlign = "left";
    ctx.fillStyle = "#e8cfae";
    ctx.fillText(label, x + 70, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(value, x + w - 70, ry);
  });
  ctx.textAlign = "center";
  ctx.font = `800 30px ${FONT}`;
  ctx.fillStyle = "#8ef2d2";
  ctx.fillText(state.score.toLocaleString("en-US") + " points", VIEW_W / 2, y + h - 52);
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText("Press R to fly the evening sortie again", VIEW_W / 2, y + h - 22);
}

export function drawHud(ctx, state, t, now) {
  drawCompassTape(ctx, state);
  drawTape(ctx, "spd", state);
  drawTape(ctx, "alt", state);
  drawMissionCard(ctx, state);
  drawMinimap(ctx, state);
  drawCentreCues(ctx, state, t);
  drawMessage(ctx, state, now);
  if (state.paused && state.phase === PHASE.FLYING) {
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText("PAUSED — press P to resume", VIEW_W / 2, VIEW_H * 0.4);
  }
  drawDebrief(ctx, state);
  // Gentle vignette to seat the scene.
  const vignette = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vignette.addColorStop(0, "rgba(10,4,20,0)");
  vignette.addColorStop(1, "rgba(10,4,20,0.34)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
