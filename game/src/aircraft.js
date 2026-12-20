// aircraft.js — the little tourer herself: a built-up 3D airframe for the
// chase view (fuselage, wings, canopy, spinning prop, gear, nav lights)
// and the lit instrument panel for the cockpit view.
import { VIEW_H, VIEW_W, flightBasis } from "./render.js";
import { altitudeFeet, headingDegrees, speedKnots } from "./flight.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Local airframe coordinates: x right, y up, z toward the nose.
function airframePolygons(state, t) {
  const cream = "#f6ead2", creamDark = "#e2cda6", red = "#c73e33";
  const redDark = "#9c2d26", glass = "#9fe8e2", metal = "#8d929c";
  const polys = [];
  const quad = (a, b, c, d, fill) => polys.push({ pts: [a, b, c, d], fill });
  const tri = (a, b, c, fill) => polys.push({ pts: [a, b, c], fill });

  // Fuselage: tapered sections from spinner to tail cone.
  const sections = [
    { z: 7.6, w: 0.55, top: 0.75, bot: -0.7 },
    { z: 5.6, w: 1.05, top: 1.15, bot: -1.0 },
    { z: 2.2, w: 1.18, top: 1.55, bot: -1.05 },
    { z: -1.6, w: 1.05, top: 1.35, bot: -0.95 },
    { z: -4.6, w: 0.72, top: 1.0, bot: -0.62 },
    { z: -7.4, w: 0.30, top: 0.72, bot: -0.25 },
  ];
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i], b = sections[i + 1];
    // Roof, flanks and belly, warm-lit from the setting sun (port side).
    quad([-a.w, a.top * 0.55, a.z], [a.w, a.top * 0.55, a.z],
         [b.w, b.top * 0.55, b.z], [-b.w, b.top * 0.55, b.z], cream);
    quad([-a.w, a.top * 0.55, a.z], [-b.w, b.top * 0.55, b.z],
         [-b.w * 0.8, b.bot, b.z], [-a.w * 0.8, a.bot, a.z], "#ffe3ba");
    quad([a.w, a.top * 0.55, a.z], [a.w * 0.8, a.bot, a.z],
         [b.w * 0.8, b.bot, b.z], [b.w, b.top * 0.55, b.z], creamDark);
    quad([-a.w * 0.8, a.bot, a.z], [a.w * 0.8, a.bot, a.z],
         [b.w * 0.8, b.bot, b.z], [-b.w * 0.8, b.bot, b.z], "#cdb691");
  }
  // Cheatline stripe along the flank.
  for (const side of [-1, 1]) {
    quad([side * 1.19, 0.18, 3.4], [side * 1.19, -0.28, 3.4],
         [side * 0.74, -0.1, -4.8], [side * 0.74, 0.32, -4.8], red);
  }
  // Engine cowling face and exhausts.
  quad([-0.85, 0.95, 7.55], [0.85, 0.95, 7.55], [0.7, -0.85, 7.55], [-0.7, -0.85, 7.55], redDark);
  // Canopy: a glasshouse catching the sky.
  quad([-0.82, 1.5, 2.9], [0.82, 1.5, 2.9], [0.66, 2.25, 0.6], [-0.66, 2.25, 0.6], glass);
  quad([-0.82, 1.5, 2.9], [-0.66, 2.25, 0.6], [-0.6, 2.1, -1.7], [-0.8, 1.42, -1.7], "#7fd4d8");
  quad([0.82, 1.5, 2.9], [0.8, 1.42, -1.7], [0.6, 2.1, -1.7], [0.66, 2.25, 0.6], "#6fc3cc");
  quad([-0.66, 2.25, 0.6], [0.66, 2.25, 0.6], [0.6, 2.1, -1.7], [-0.6, 2.1, -1.7], "#c8f4ee");
  // Pilot silhouette under the glass.
  tri([-0.34, 1.55, 0.4], [0.34, 1.55, 0.4], [0, 2.18, 0.35], "#3a2c44");

  // Main wing with dihedral, red tips and aileron lines.
  for (const side of [-1, 1]) {
    const rootY = 0.32, tipY = 1.28, span = 8.9;
    quad([side * 0.7, rootY, 2.5], [side * span, tipY, 1.55],
         [side * span, tipY, -0.75], [side * 0.7, rootY, -0.9],
         side < 0 ? "#f9efdb" : cream);
    quad([side * (span - 1.7), tipY - 0.17, 1.72], [side * span, tipY, 1.55],
         [side * span, tipY, -0.75], [side * (span - 1.7), tipY - 0.17, -0.62], red);
    quad([side * 0.7, rootY - 0.16, 2.5], [side * 0.7, rootY - 0.16, -0.9],
         [side * span, tipY - 0.16, -0.75], [side * span, tipY - 0.16, 1.55], "#d9c49c");
  }
  // Tailplane and fin with registration flash.
  for (const side of [-1, 1]) {
    quad([side * 0.25, 0.72, -6.1], [side * 3.3, 1.02, -6.55],
         [side * 3.3, 1.02, -7.75], [side * 0.25, 0.72, -7.7], cream);
    quad([side * 2.5, 0.95, -6.45], [side * 3.3, 1.02, -6.55],
         [side * 3.3, 1.02, -7.75], [side * 2.5, 0.95, -7.72], red);
  }
  quad([-0.14, 0.8, -5.7], [-0.14, 3.05, -7.0], [-0.14, 3.0, -7.85], [-0.14, 0.7, -7.8], red);
  quad([0.14, 0.8, -5.7], [0.14, 0.7, -7.8], [0.14, 3.0, -7.85], [0.14, 3.05, -7.0], redDark);
  quad([-0.16, 2.2, -6.75], [-0.16, 2.95, -7.05], [-0.16, 2.9, -7.8], [-0.16, 2.15, -7.75], cream);

  // Landing gear: legs, spats and wheels when down.
  if (state.gearDown) {
    for (const side of [-1, 1]) {
      quad([side * 1.5, -0.7, 1.7], [side * 1.95, -0.7, 1.7],
           [side * 2.15, -2.5, 1.55], [side * 1.8, -2.5, 1.55], metal);
      quad([side * 1.72, -2.35, 2.15], [side * 2.22, -2.35, 2.15],
           [side * 2.22, -3.25, 1.0], [side * 1.72, -3.25, 1.0], "#2c2c34");
    }
    quad([-0.16, -0.8, 5.9], [0.16, -0.8, 5.9], [0.16, -2.7, 5.9], [-0.16, -2.7, 5.9], metal);
    quad([-0.24, -2.55, 6.35], [0.24, -2.55, 6.35], [0.24, -3.3, 5.5], [-0.24, -3.3, 5.5], "#2c2c34");
  }
  // Flaps droop when selected.
  if (state.flaps > 0) {
    const droop = state.flaps * 0.34;
    for (const side of [-1, 1]) {
      quad([side * 1.1, 0.3, -0.9], [side * 4.6, 0.78, -0.82],
           [side * 4.6, 0.78 - droop, -1.85], [side * 1.1, 0.3 - droop, -1.9], creamDark);
    }
  }
  return polys;
}

export function drawChaseAircraft(ctx, state, project, t) {
  const basis = flightBasis(state.heading, state.pitch, state.roll);
  const toWorld = ([x, y, z]) => project(
    state.x + basis.right.x * x + basis.up.x * y + basis.fwd.x * z,
    state.y + basis.right.y * x + basis.up.y * y + basis.fwd.y * z,
    state.z + basis.right.z * x + basis.up.z * y + basis.fwd.z * z,
  );
  const polys = airframePolygons(state, t)
    .map((poly) => ({ fill: poly.fill, pts: poly.pts.map(toWorld) }))
    .filter((poly) => poly.pts.every(Boolean));
  polys.sort((a, b) =>
    Math.max(...b.pts.map((p) => p.depth)) - Math.max(...a.pts.map((p) => p.depth)));
  for (const poly of polys) {
    ctx.beginPath();
    ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
    for (const p of poly.pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fillStyle = poly.fill;
    ctx.fill();
    ctx.strokeStyle = "rgba(70,40,30,0.20)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Propeller: blurred disc, two ghost blades, red spinner.
  const hub = toWorld([0, 0.05, 7.95]);
  const tipA = toWorld([0, 3.15, 7.95]);
  if (hub && tipA) {
    const radius = Math.hypot(tipA.x - hub.x, tipA.y - hub.y);
    ctx.save();
    ctx.globalAlpha = 0.20 + state.throttle * 0.10;
    ctx.fillStyle = "#f4e8d8";
    ctx.beginPath(); ctx.arc(hub.x, hub.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "#4a3428";
    ctx.lineWidth = Math.max(2, radius * 0.07);
    const spin = t * (14 + state.throttle * 46);
    for (let i = 0; i < 2; i++) {
      const a = spin + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(hub.x - Math.cos(a) * radius, hub.y - Math.sin(a) * radius);
      ctx.lineTo(hub.x + Math.cos(a) * radius, hub.y + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#c73e33";
    ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(3, radius * 0.13), 0, Math.PI * 2); ctx.fill();
  }
  // Navigation lights: port red, starboard green, tail white strobe.
  const lights = [
    { at: [-8.9, 1.3, 0.4], colour: "#ff4038" },
    { at: [8.9, 1.3, 0.4], colour: "#38ff88" },
    { at: [0, 0.75, -7.85], colour: "#ffffff" },
  ];
  for (const light of lights) {
    const p = toWorld(light.at);
    if (!p) continue;
    const blink = light.colour === "#ffffff" ? (Math.sin(t * 6) > 0.72 ? 1 : 0.25) : 1;
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 17 * blink);
    glow.addColorStop(0, light.colour);
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.save();
    ctx.globalAlpha = 0.85 * blink;
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, 17 * blink, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---- cockpit -----------------------------------------------------------------

function gauge(ctx, cx, cy, r, label, drawFace) {
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = "#17121f"; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#101826"; ctx.fill();
  ctx.strokeStyle = "rgba(255,205,130,0.75)";
  ctx.lineWidth = 1.6; ctx.stroke();
  drawFace();
  ctx.font = `700 ${Math.max(9, r * 0.24)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText(label, cx, cy + r * 0.66);
}

function needle(ctx, cx, cy, r, angle, colour = "#ffd166") {
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, r * 0.055);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.8, cy + Math.sin(angle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = "#f4ecd8";
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();
}

function tickRing(ctx, cx, cy, r, count, from, to) {
  ctx.strokeStyle = "rgba(240,230,210,0.85)";
  for (let i = 0; i <= count; i++) {
    const a = from + ((to - from) * i) / count;
    const long = i % 5 === 0;
    ctx.lineWidth = long ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * (long ? 0.78 : 0.86), cy + Math.sin(a) * r * (long ? 0.78 : 0.86));
    ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
}

export function drawCockpit(ctx, state, t) {
  const W = VIEW_W, H = VIEW_H;
  // Engine cowling nose below the windscreen.
  ctx.beginPath();
  ctx.moveTo(W * 0.40, H * 0.72);
  ctx.quadraticCurveTo(W * 0.5, H * 0.60, W * 0.60, H * 0.72);
  ctx.lineTo(W * 0.63, H * 0.80);
  ctx.lineTo(W * 0.37, H * 0.80);
  ctx.closePath();
  ctx.fillStyle = "#a9342c";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,190,130,0.5)";
  ctx.lineWidth = 2; ctx.stroke();

  // Windscreen pillars and roof frame.
  ctx.fillStyle = "#241a30";
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.085, 0); ctx.lineTo(W * 0.20, H * 0.78); ctx.lineTo(0, H * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.915, 0); ctx.lineTo(W * 0.80, H * 0.78); ctx.lineTo(W, H * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.055);
  ctx.fillStyle = "rgba(255,190,120,0.35)";
  ctx.fillRect(0, H * 0.055, W, 3);

  // Magnetic compass on the glareshield.
  const compassX = W / 2, compassY = H * 0.105;
  ctx.beginPath(); ctx.arc(compassX, compassY, 27, 0, Math.PI * 2);
  ctx.fillStyle = "#101826"; ctx.fill();
  ctx.strokeStyle = "#ffd9a0"; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = "700 15px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#8ef2d2";
  const cardinal = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(headingDegrees(state) / 45) % 8];
  ctx.fillText(cardinal, compassX, compassY + 2);
  ctx.font = "700 11px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText(String(Math.round(headingDegrees(state))).padStart(3, "0") + "°", compassX, compassY + 17);

  // Instrument panel.
  const panelY = H * 0.735;
  const grad = ctx.createLinearGradient(0, panelY, 0, H);
  grad.addColorStop(0, "#2c2138");
  grad.addColorStop(1, "#150e20");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(W * 0.06, H);
  ctx.lineTo(W * 0.10, panelY + 26);
  ctx.quadraticCurveTo(W / 2, panelY - 34, W * 0.90, panelY + 26);
  ctx.lineTo(W * 0.94, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,205,130,0.55)";
  ctx.lineWidth = 2; ctx.stroke();

  const gy = H * 0.865, r = 57;
  const slots = [0.255, 0.375, 0.5, 0.625, 0.745];
  // Airspeed.
  gauge(ctx, W * slots[0], gy, r, "KNOTS", () => {
    tickRing(ctx, W * slots[0], gy, r, 20, Math.PI * 0.75, Math.PI * 2.25);
    const a = Math.PI * 0.75 + clamp(speedKnots(state) / 220, 0, 1) * Math.PI * 1.5;
    needle(ctx, W * slots[0], gy, r, a);
    ctx.font = "700 17px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(speedKnots(state)), W * slots[0], gy + r * 0.42);
  });
  // Artificial horizon.
  gauge(ctx, W * slots[1], gy, r, "HORIZON", () => {
    const cx = W * slots[1];
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, gy, r - 3, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, gy + clamp(state.pitch * 130, -34, 34));
    ctx.rotate(state.roll);
    ctx.fillStyle = "#3d7ea6"; ctx.fillRect(-r, -r * 1.6, r * 2, r * 1.6);
    ctx.fillStyle = "#8a5a34"; ctx.fillRect(-r, 0, r * 2, r * 1.6);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-r, -1.5, r * 2, 3);
    ctx.restore();
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, gy); ctx.lineTo(cx - r * 0.16, gy);
    ctx.moveTo(cx + r * 0.16, gy); ctx.lineTo(cx + r * 0.55, gy);
    ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(cx, gy, 4, 0, Math.PI * 2); ctx.fill();
  });
  // Altimeter.
  gauge(ctx, W * slots[2], gy, r, "ALT FT", () => {
    const cx = W * slots[2];
    tickRing(ctx, cx, gy, r, 10, -Math.PI / 2, Math.PI * 1.5);
    const feet = altitudeFeet(state);
    needle(ctx, cx, gy, r, -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2);
    needle(ctx, cx, gy, r * 0.62, -Math.PI / 2 + ((feet % 10000) / 10000) * Math.PI * 2, "#8ef2d2");
    ctx.font = "700 16px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(feet.toLocaleString("en-US"), cx, gy + r * 0.42);
  });
  // Heading gyro.
  gauge(ctx, W * slots[3], gy, r, "HEADING", () => {
    const cx = W * slots[3];
    ctx.font = "700 15px 'Trebuchet MS', sans-serif";
    const labels = ["N", "E", "S", "W"];
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + i * (Math.PI / 2) - state.heading;
      ctx.fillStyle = i === 0 ? "#ffd166" : "#e8e2d4";
      ctx.fillText(labels[i], cx + Math.cos(a) * r * 0.68, gy + Math.sin(a) * r * 0.68 + 5);
    }
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(cx, gy - r * 0.92); ctx.lineTo(cx - 6, gy - r * 0.72); ctx.lineTo(cx + 6, gy - r * 0.72);
    ctx.closePath(); ctx.fill();
    // Little aeroplane symbol.
    ctx.strokeStyle = "#8ef2d2"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, gy - r * 0.3); ctx.lineTo(cx, gy + r * 0.34);
    ctx.moveTo(cx - r * 0.42, gy + r * 0.02); ctx.lineTo(cx + r * 0.42, gy + r * 0.02);
    ctx.stroke();
  });
  // Vertical speed + fuel.
  gauge(ctx, W * slots[4], gy, r, "CLIMB", () => {
    const cx = W * slots[4];
    tickRing(ctx, cx, gy, r, 10, Math.PI * 0.8, Math.PI * 2.2);
    const vs = clamp(state.verticalSpeed * 3.28, -20, 20); // hundreds of ft/min
    const a = Math.PI * 1.5 + (vs / 20) * Math.PI * 0.7;
    needle(ctx, cx, gy, r, a, vs < -6 ? "#ff8a70" : "#8ef2d2");
    ctx.font = "700 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText((vs >= 0 ? "+" : "") + Math.round(vs * 100), cx, gy + r * 0.42);
  });

  // Annunciator lights: gear, flaps, fuel.
  const lamps = [
    { label: "GEAR", on: state.gearDown, colour: "#52ff9a" },
    { label: "FLAP " + state.flaps, on: state.flaps > 0, colour: "#ffd166" },
    { label: "FUEL", on: state.fuel < 20, colour: Math.sin(t * 6) > 0 ? "#ff5040" : "#7c2a24" },
  ];
  lamps.forEach((lamp, i) => {
    const x = W * (0.435 + i * 0.065), y = H * 0.755;
    ctx.fillStyle = lamp.on ? lamp.colour : "rgba(90,80,100,0.6)";
    ctx.beginPath();
    ctx.roundRect(x - 32, y - 11, 64, 22, 6);
    ctx.fill();
    ctx.font = "700 11px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = lamp.on ? "#1c1226" : "#b8acc4";
    ctx.fillText(lamp.label, x, y + 4);
  });

  // Yoke and throttle quadrant.
  const yokeX = W * 0.5, yokeY = H * 0.985;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(state.roll * 0.8);
  ctx.strokeStyle = "#17121f";
  ctx.lineWidth = 13; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-72, -34); ctx.quadraticCurveTo(0, 6, 72, -34);
  ctx.stroke();
  ctx.strokeStyle = "#3a2c4a";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-72, -34); ctx.quadraticCurveTo(0, 6, 72, -34);
  ctx.stroke();
  ctx.restore();
  const thrX = W * 0.855, thrY = H * 0.93;
  ctx.fillStyle = "#17121f";
  ctx.beginPath(); ctx.roundRect(thrX - 17, thrY - 74, 34, 92, 9); ctx.fill();
  ctx.strokeStyle = "rgba(255,205,130,0.6)"; ctx.lineWidth = 1.6; ctx.stroke();
  const leverY = thrY + 8 - state.throttle * 72;
  ctx.strokeStyle = "#c8cdd4"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(thrX, thrY + 12); ctx.lineTo(thrX, leverY); ctx.stroke();
  ctx.fillStyle = "#c73e33";
  ctx.beginPath(); ctx.arc(thrX, leverY, 11, 0, Math.PI * 2); ctx.fill();
  ctx.font = "700 11px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#ffd9a0";
  ctx.fillText("THR", thrX, thrY + 32);
}
