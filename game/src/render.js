// render.js — paints Ember Valley: sunset sky, projected terrain mesh,
// river and sea, village, bridge, turbines, runway, rings and clouds.
// A small painter's-algorithm 3D projector; no library, no images.
import {
  BOATS, BRIDGE, CLOUDS, HOUSES, LIGHTHOUSE, RING_COURSE, RUNWAY, TREES,
  TURBINES, WORLD, fieldTint, isWater, riverCenterX, terrainHeight,
} from "./world.js";

export const VIEW_W = 1280;
export const VIEW_H = 720;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;

// Orthonormal basis for a heading / pitch / roll triple (0 heading = north).
export function flightBasis(heading, pitch, roll) {
  const fwd = {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(heading) * Math.cos(pitch),
  };
  let right = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
  let up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const rolledRight = {
    x: right.x * cr - up.x * sr,
    y: right.y * cr - up.y * sr,
    z: right.z * cr - up.z * sr,
  };
  const rolledUp = {
    x: right.x * sr + up.x * cr,
    y: right.y * sr + up.y * cr,
    z: right.z * sr + up.z * cr,
  };
  right = rolledRight; up = rolledUp;
  return { fwd, right, up };
}

export function makeCamera(state) {
  const plane = flightBasis(state.heading, state.pitch, state.roll);
  if (state.camera === "cockpit") {
    return {
      pos: {
        x: state.x + plane.up.x * 2.4 + plane.fwd.x * 1.5,
        y: state.y + plane.up.y * 2.4 + plane.fwd.y * 1.5,
        z: state.z + plane.up.z * 2.4 + plane.fwd.z * 1.5,
      },
      basis: flightBasis(state.heading, state.pitch, state.roll * 0.85),
      focal: VIEW_H * 1.02,
    };
  }
  // Chase: tucked behind and above the tail, horizon kept honest.
  const back = 31, lift = 9.5;
  return {
    pos: {
      x: state.x - plane.fwd.x * back + plane.up.x * lift,
      y: state.y - plane.fwd.y * back + plane.up.y * lift,
      z: state.z - plane.fwd.z * back + plane.up.z * lift,
    },
    basis: flightBasis(state.heading, state.pitch * 0.45 - 0.085, state.roll * 0.5),
    focal: VIEW_H * 1.08,
  };
}

export function projector(camera) {
  const { pos, basis, focal } = camera;
  return (x, y, z) => {
    const dx = x - pos.x, dy = y - pos.y, dz = z - pos.z;
    const cx = dx * basis.right.x + dy * basis.right.y + dz * basis.right.z;
    const cy = dx * basis.up.x + dy * basis.up.y + dz * basis.up.z;
    const cz = dx * basis.fwd.x + dy * basis.fwd.y + dz * basis.fwd.z;
    if (cz < 2.5) return null;
    return {
      x: VIEW_W / 2 + (focal * cx) / cz,
      y: VIEW_H / 2 - (focal * cy) / cz,
      depth: cz,
      scale: focal / cz,
    };
  };
}

function poly(ctx, points, fill) {
  if (points.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function fogged(rgb, depth, warm = 0) {
  const t = clamp((depth - 900) / 5200, 0, 0.72);
  const haze = [238, 150, 112];
  const r = Math.round(mix(rgb[0], haze[0], t) + warm);
  const g = Math.round(mix(rgb[1], haze[1], t));
  const b = Math.round(mix(rgb[2], haze[2], t));
  return `rgb(${r},${g},${b})`;
}

// ---- sky -------------------------------------------------------------------

function drawSky(ctx, camera, project, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#241544");
  grad.addColorStop(0.34, "#5b2a63");
  grad.addColorStop(0.58, "#b44a63");
  grad.addColorStop(0.78, "#f07f4f");
  grad.addColorStop(1, "#ffc46b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // First stars in the indigo band.
  ctx.fillStyle = "rgba(255,244,214,0.85)";
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3) % VIEW_W);
    const sy = ((i * 97.7) % 190);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / 220);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The setting sun, low over the western ridge.
  const sunDir = {
    x: Math.sin(WORLD.sunAzimuth) * 9000,
    y: 620,
    z: Math.cos(WORLD.sunAzimuth) * 9000,
  };
  const sun = project(camera.pos.x + sunDir.x, sunDir.y, camera.pos.z + sunDir.z);
  if (sun) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 330);
    glow.addColorStop(0, "rgba(255,226,160,0.95)");
    glow.addColorStop(0.25, "rgba(255,170,90,0.55)");
    glow.addColorStop(1, "rgba(255,140,80,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 46, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe9b0";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 38, 0, Math.PI * 2);
    ctx.fillStyle = "#fff6d8";
    ctx.fill();
  }
}

// ---- terrain ---------------------------------------------------------------

function cellColour(x, z, h, slope, gx, gz, t) {
  const nearRiver = Math.abs(x - riverCenterX(z)) < 82 && h < 120;
  if (isWater(x, z, h) || nearRiver) {
    const sparkle = Math.abs(Math.sin(gx * 12.9 + gz * 7.7 + t * 1.6)) > 0.93;
    return sparkle ? [255, 190, 120] : [34, 102, 140];
  }
  if (h > 585) return [242, 228, 226];                    // snowfields
  if (h > 430) return [128, 104, 112];                    // bare rock
  if (h > 300) return [96, 102, 84];                      // high pasture
  if (h > 165) return [74, 108, 66];                      // wooded slopes
  if (h < 15) return [196, 168, 116];                     // sandy banks
  const field = fieldTint(gx, gz);                        // patchwork farms
  const shade = clamp(1 - slope * 0.55, 0.72, 1.08);
  return [field[0] * shade, field[1] * shade, field[2] * shade];
}

function drawTerrain(ctx, camera, project, t) {
  const step = 92;
  const reach = 3000;
  const cx0 = Math.round(camera.pos.x / step) * step;
  const cz0 = Math.round(camera.pos.z / step) * step;
  const n = Math.ceil(reach / step);
  const grid = new Map();
  const pointAt = (gx, gz) => {
    const key = gx + "," + gz;
    if (!grid.has(key)) {
      const x = cx0 + gx * step, z = cz0 + gz * step;
      const h = terrainHeight(x, z);
      grid.set(key, { x, z, h, screen: project(x, Math.max(h, 0.5), z) });
    }
    return grid.get(key);
  };
  const cells = [];
  for (let gz = -n; gz < n; gz++) {
    for (let gx = -n; gx < n; gx++) {
      const a = pointAt(gx, gz), b = pointAt(gx + 1, gz);
      const c = pointAt(gx + 1, gz + 1), d = pointAt(gx, gz + 1);
      if (!a.screen || !b.screen || !c.screen || !d.screen) continue;
      const depth = (a.screen.depth + c.screen.depth) / 2;
      if (depth > 4600) continue;
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
      const mh = (a.h + b.h + c.h + d.h) / 4;
      const slope = Math.abs(b.h - a.h) / step + Math.abs(d.h - a.h) / step;
      cells.push({ a, b, c, d, depth, mx, mz, mh, slope, gx: Math.round(mx / step), gz: Math.round(mz / step) });
    }
  }
  cells.sort((p, q) => q.depth - p.depth);
  for (const cell of cells) {
    const rgb = cellColour(cell.mx, cell.mz, cell.mh, cell.slope, cell.gx, cell.gz, t);
    poly(ctx, [cell.a.screen, cell.b.screen, cell.c.screen, cell.d.screen], fogged(rgb, cell.depth));
  }
}

// ---- flat features: road, bridge deck, runway ------------------------------

function drawRoad(ctx, project) {
  ctx.lineCap = "round";
  for (let z = -2700; z < 2150; z += 130) {
    const x1 = riverCenterX(z) + 285, x2 = riverCenterX(z + 130) + 285;
    const a = project(x1, terrainHeight(x1, z) + 1.2, z);
    const b = project(x2, terrainHeight(x2, z + 130) + 1.2, z + 130);
    if (!a || !b) continue;
    ctx.strokeStyle = "rgba(52,48,58,0.92)";
    ctx.lineWidth = Math.max(1, 13 * a.scale);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = "rgba(255,220,150,0.75)";
    ctx.lineWidth = Math.max(0.6, 1.1 * a.scale);
    ctx.setLineDash([6 * a.scale, 7 * a.scale]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawCars(ctx, project, t) {
  for (let i = 0; i < 9; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const span = 4600;
    let z = -2600 + ((t * 26 * dir + i * 613) % span + span) % span;
    const x = riverCenterX(z) + 285 + dir * 4;
    const p = project(x, terrainHeight(x, z) + 3, z);
    if (!p || p.depth > 2400) continue;
    const s = Math.max(1.6, 5.2 * p.scale);
    ctx.fillStyle = ["#e8e2d4", "#c4453a", "#3a6ea8", "#e0a83c"][i % 4];
    ctx.fillRect(p.x - s, p.y - s * 0.42, s * 2, s * 0.84);
    // Headlights coming on in the dusk.
    ctx.fillStyle = "rgba(255,236,170,0.95)";
    ctx.beginPath(); ctx.arc(p.x + s * 0.9, p.y, s * 0.22, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBridge(ctx, project) {
  const z = BRIDGE.z;
  const x0 = riverCenterX(z) - 230, x1 = riverCenterX(z) + 330;
  const deck = [
    project(x0, BRIDGE.deckY, z - 15), project(x1, BRIDGE.deckY, z - 15),
    project(x1, BRIDGE.deckY, z + 15), project(x0, BRIDGE.deckY, z + 15),
  ];
  poly(ctx, deck, "#6b5a52");
  // Stone arches and piers down to the water.
  ctx.strokeStyle = "#8a7466";
  for (let i = 0; i < 4; i++) {
    const xa = x0 + ((x1 - x0) * i) / 4, xb = x0 + ((x1 - x0) * (i + 1)) / 4;
    const a = project(xa, BRIDGE.deckY - 4, z), b = project(xb, BRIDGE.deckY - 4, z);
    const mid = project((xa + xb) / 2, 6, z);
    if (!a || !b || !mid) continue;
    ctx.lineWidth = Math.max(1.5, 5 * a.scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mid.x, mid.y + 14 * a.scale, b.x, b.y);
    ctx.stroke();
  }
  // Lamp posts already lit.
  for (let i = 0; i <= 6; i++) {
    const x = x0 + ((x1 - x0) * i) / 6;
    const base = project(x, BRIDGE.deckY, z + 14);
    const top = project(x, BRIDGE.deckY + 13, z + 14);
    if (!base || !top) continue;
    ctx.strokeStyle = "#3c3430";
    ctx.lineWidth = Math.max(1, 1.4 * base.scale);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const glow = ctx.createRadialGradient(top.x, top.y, 0, top.x, top.y, 13 * base.scale + 3);
    glow.addColorStop(0, "rgba(255,214,140,0.95)");
    glow.addColorStop(1, "rgba(255,190,100,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(top.x, top.y, 13 * base.scale + 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRunway(ctx, project, t) {
  const y = WORLD.airfieldY + 0.7;
  const hw = RUNWAY.width / 2;
  const corners = [
    project(RUNWAY.x - hw, y, RUNWAY.zNear), project(RUNWAY.x + hw, y, RUNWAY.zNear),
    project(RUNWAY.x + hw, y, RUNWAY.zFar), project(RUNWAY.x - hw, y, RUNWAY.zFar),
  ];
  poly(ctx, corners, "#3d3a44");
  const strip = (x, z0, z1, w, colour) => {
    poly(ctx, [
      project(x - w, y + 0.25, z0), project(x + w, y + 0.25, z0),
      project(x + w, y + 0.25, z1), project(x - w, y + 0.25, z1),
    ], colour);
  };
  // Threshold piano keys, centreline dashes, edge lines.
  for (let i = -3; i <= 3; i++) strip(RUNWAY.x + i * 8, RUNWAY.zNear + 14, RUNWAY.zNear + 62, 2.4, "#f4ecd8");
  for (let z = RUNWAY.zNear + 110; z < RUNWAY.zFar - 90; z += 95) strip(RUNWAY.x, z, z + 48, 1.5, "#f4ecd8");
  strip(RUNWAY.x - hw + 2.5, RUNWAY.zNear, RUNWAY.zFar, 1.1, "#e8dcc0");
  strip(RUNWAY.x + hw - 2.5, RUNWAY.zNear, RUNWAY.zFar, 1.1, "#e8dcc0");
  // Touchdown zone marks.
  for (const dz of [190, 265]) {
    strip(RUNWAY.x - 13, RUNWAY.zNear + dz, RUNWAY.zNear + dz + 42, 3.4, "#f4ecd8");
    strip(RUNWAY.x + 13, RUNWAY.zNear + dz, RUNWAY.zNear + dz + 42, 3.4, "#f4ecd8");
  }
  // The big 36 at the threshold.
  const num = project(RUNWAY.x, y + 0.4, RUNWAY.zNear + 128);
  if (num && num.depth < 2600) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.scale(1, 0.42);
    ctx.font = `700 ${Math.max(9, 58 * num.scale)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(244,236,216,0.92)";
    ctx.fillText("36", 0, 0);
    ctx.restore();
  }
  // Edge lights and PAPI, glowing against the dusk.
  for (let z = RUNWAY.zNear; z <= RUNWAY.zFar; z += 118) {
    for (const side of [-1, 1]) {
      const p = project(RUNWAY.x + side * (hw + 7), y + 2.2, z);
      if (!p || p.depth > 3400) continue;
      const r = clamp(3.4 * p.scale, 1.1, 5);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
      glow.addColorStop(0, "rgba(255,224,150,1)");
      glow.addColorStop(1, "rgba(255,200,110,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = project(RUNWAY.x - hw - 26 - i * 11, y + 2.6, RUNWAY.zNear + 235);
    if (!p) continue;
    ctx.fillStyle = i < 2 ? "#ffffff" : "#ff4a3c";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(3.6 * p.scale, 1.2, 5.5), 0, Math.PI * 2); ctx.fill();
  }
  // Approach light bar flashing toward the pilot.
  for (let i = 1; i <= 5; i++) {
    const p = project(RUNWAY.x, y + 2, RUNWAY.zNear - i * 62);
    if (!p) continue;
    const on = Math.sin(t * 5 - i * 1.1) > 0.25;
    ctx.fillStyle = on ? "#fff3cf" : "rgba(255,220,150,0.35)";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(4 * p.scale, 1.2, 6), 0, Math.PI * 2); ctx.fill();
  }
  drawAirfieldBuildings(ctx, project, t);
}

function drawAirfieldBuildings(ctx, project, t) {
  // Two hangars, a little tower with lit cab, and the windsock.
  const hangar = (x, z, w, h, colour) => {
    const base = terrainHeight(x, z);
    const a = project(x - w / 2, base, z), b = project(x + w / 2, base, z);
    const c = project(x + w / 2, base + h, z), d = project(x - w / 2, base + h, z);
    const ridge = project(x, base + h * 1.42, z);
    poly(ctx, [a, b, c, d], colour);
    poly(ctx, [d, c, ridge], "#7a4a3a");
    if (a && b) {
      ctx.fillStyle = "rgba(255,214,140,0.9)";
      const doorW = (b.x - a.x) * 0.52;
      ctx.fillRect(a.x + (b.x - a.x - doorW) / 2, a.y - (a.y - d.y) * 0.62, doorW, (a.y - d.y) * 0.62);
    }
  };
  hangar(RUNWAY.x + 185, RUNWAY.zNear + 330, 120, 34, "#8d7a68");
  hangar(RUNWAY.x + 205, RUNWAY.zNear + 540, 96, 28, "#7d6c5e");
  const tx = RUNWAY.x - 190, tz = RUNWAY.zNear + 430;
  const tb = terrainHeight(tx, tz);
  poly(ctx, [
    project(tx - 13, tb, tz), project(tx + 13, tb, tz),
    project(tx + 10, tb + 62, tz), project(tx - 10, tb + 62, tz),
  ], "#e9dcc2");
  poly(ctx, [
    project(tx - 17, tb + 62, tz), project(tx + 17, tb + 62, tz),
    project(tx + 17, tb + 78, tz), project(tx - 17, tb + 78, tz),
  ], "#274b5e");
  const cab = project(tx, tb + 70, tz);
  if (cab) {
    ctx.fillStyle = "rgba(160,240,220,0.9)";
    ctx.fillRect(cab.x - 15 * cab.scale, cab.y - 4 * cab.scale, 30 * cab.scale, 7 * cab.scale);
  }
  // Rotating beacon.
  const beacon = project(tx, tb + 84, tz);
  if (beacon) {
    const on = Math.sin(t * 2.6) > 0;
    ctx.fillStyle = on ? "#7dffb0" : "#ffd9a0";
    ctx.beginPath(); ctx.arc(beacon.x, beacon.y, clamp(4.5 * beacon.scale, 1.4, 6), 0, Math.PI * 2); ctx.fill();
  }
  // Windsock, streaming in the evening breeze.
  const wx = RUNWAY.x + 95, wz = RUNWAY.zNear + 120;
  const wb = terrainHeight(wx, wz);
  const poleBase = project(wx, wb, wz), poleTop = project(wx, wb + 26, wz);
  const sockTip = project(wx + 17 + Math.sin(t * 2.2) * 2, wb + 23.5, wz + 4);
  if (poleBase && poleTop && sockTip) {
    ctx.strokeStyle = "#ddd6c8";
    ctx.lineWidth = Math.max(1, 1.6 * poleBase.scale);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    ctx.strokeStyle = "#ff7a36";
    ctx.lineWidth = Math.max(1.6, 5.5 * poleBase.scale);
    ctx.beginPath(); ctx.moveTo(poleTop.x, poleTop.y); ctx.lineTo(sockTip.x, sockTip.y); ctx.stroke();
  }
}

// ---- standing objects --------------------------------------------------------

function drawHouse(ctx, project, house) {
  const base = terrainHeight(house.x, house.z);
  const cos = Math.cos(house.rot), sin = Math.sin(house.rot);
  const corner = (lx, ly, lz) => project(
    house.x + lx * cos - lz * sin, base + ly, house.z + lx * sin + lz * cos);
  const hw = house.w / 2, hd = house.d / 2, h = house.h;
  const faces = [
    { pts: [corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, h, -hd), corner(-hw, h, -hd)], fill: house.wall, shade: 0.82 },
    { pts: [corner(hw, 0, -hd), corner(hw, 0, hd), corner(hw, h, hd), corner(hw, h, -hd)], fill: house.wall, shade: 1 },
    { pts: [corner(-hw, 0, hd), corner(-hw, 0, -hd), corner(-hw, h, -hd), corner(-hw, h, hd)], fill: house.wall, shade: 0.68 },
  ];
  for (const face of faces) {
    if (face.pts.some((p) => !p)) continue;
    poly(ctx, face.pts, shadeColour(face.fill, face.shade));
  }
  // Pitched roof (or the church spire).
  if (house.tower) {
    const apex = corner(0, h + 34, 0);
    poly(ctx, [corner(-hw - 3, h, -hd - 3), corner(hw + 3, h, -hd - 3), apex], house.roof);
    poly(ctx, [corner(hw + 3, h, -hd - 3), corner(hw + 3, h, hd + 3), apex], shadeColour(house.roof, 0.8));
    const clock = corner(0, h - 12, -hd - 0.5);
    if (clock) {
      ctx.fillStyle = "#fff3cf";
      ctx.beginPath(); ctx.arc(clock.x, clock.y, Math.max(1.6, 6.5 * clock.scale), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const ridgeY = h + house.w * 0.34;
    poly(ctx, [corner(-hw - 3, h, -hd - 3), corner(hw + 3, h, -hd - 3),
               corner(hw + 3, ridgeY, 0), corner(-hw - 3, ridgeY, 0)], house.roof);
    poly(ctx, [corner(hw + 3, h, -hd - 3), corner(hw + 3, h, hd + 3),
               corner(hw + 3, ridgeY, 0)], shadeColour(house.roof, 0.78));
  }
  // Windows coming on for the evening.
  const rows = Math.max(1, Math.floor(h / 13));
  for (let r = 0; r < rows; r++) {
    for (let cix = -1; cix <= 1; cix++) {
      if ((r * 3 + cix + Math.floor(house.x)) % 3 === 0) continue;
      const win = corner(cix * hw * 0.52, 6 + r * 12, -hd - 0.4);
      if (!win) continue;
      const s = Math.max(1.1, 3.6 * win.scale);
      ctx.fillStyle = `rgba(255,205,110,${0.55 + house.lit * 0.45})`;
      ctx.fillRect(win.x - s / 2, win.y - s * 0.7, s, s * 1.4);
    }
  }
}

function shadeColour(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawTree(ctx, project, tree) {
  const base = project(tree.x, tree.y, tree.z);
  const top = project(tree.x, tree.y + 30 * tree.s, tree.z);
  if (!base || !top) return;
  const w = Math.max(1.2, 11 * tree.s * base.scale);
  const green = tree.tone > 0.6 ? "#2e5d3a" : tree.tone > 0.3 ? "#38683e" : "#27502f";
  ctx.fillStyle = "#4a3423";
  ctx.fillRect(base.x - w * 0.09, base.y - w * 0.5, w * 0.18, w * 0.5);
  for (let tier = 0; tier < 3; tier++) {
    const ty = base.y - (base.y - top.y) * (tier / 3);
    const tw = w * (1 - tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(base.x - tw, ty);
    ctx.lineTo(base.x + tw, ty);
    ctx.lineTo(base.x, ty - (base.y - top.y) * 0.46);
    ctx.closePath();
    ctx.fillStyle = tier === 2 ? shadeColour("#3f7a44", 1) : green;
    ctx.fill();
  }
}

function drawTurbine(ctx, project, turbine, t) {
  const base = project(turbine.x, turbine.y, turbine.z);
  const hub = project(turbine.x, turbine.y + 96, turbine.z);
  if (!base || !hub) return;
  ctx.strokeStyle = "#eef0ea";
  ctx.lineWidth = Math.max(1.2, 4.2 * base.scale);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
  const bladeLen = 44 * hub.scale;
  ctx.lineWidth = Math.max(1, 3.4 * hub.scale);
  for (let i = 0; i < 3; i++) {
    const a = t * 1.15 + turbine.phase + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(hub.x + Math.cos(a) * bladeLen, hub.y + Math.sin(a) * bladeLen);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.4, 4 * hub.scale), 0, Math.PI * 2); ctx.fill();
  // Red obstruction light.
  if (Math.sin(t * 2 + turbine.phase) > 0.4) {
    ctx.fillStyle = "#ff5040";
    ctx.beginPath(); ctx.arc(hub.x, hub.y - 6 * hub.scale, Math.max(1.2, 2.6 * hub.scale), 0, Math.PI * 2); ctx.fill();
  }
}

function drawLighthouse(ctx, project, t) {
  const { x, z } = LIGHTHOUSE;
  const base = terrainHeight(x, z);
  const height = 88;
  for (let band = 0; band < 5; band++) {
    const y0 = base + (height * band) / 5, y1 = base + (height * (band + 1)) / 5;
    const w0 = 15 - band * 1.6, w1 = 15 - (band + 1) * 1.6;
    poly(ctx, [
      project(x - w0, y0, z), project(x + w0, y0, z),
      project(x + w1, y1, z), project(x - w1, y1, z),
    ], band % 2 === 0 ? "#f2ead8" : "#c4453a");
  }
  const lamp = project(x, base + height + 8, z);
  if (!lamp) return;
  // The beam sweeping the water.
  const sweep = Math.sin(t * 0.55) * 0.9;
  ctx.save();
  ctx.globalAlpha = 0.20;
  ctx.fillStyle = "#ffeeb8";
  ctx.beginPath();
  ctx.moveTo(lamp.x, lamp.y);
  ctx.lineTo(lamp.x + Math.cos(sweep) * 340 * lamp.scale * 8, lamp.y + 90 * lamp.scale * 8);
  ctx.lineTo(lamp.x + Math.cos(sweep) * 340 * lamp.scale * 8, lamp.y + 150 * lamp.scale * 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const glow = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 26 * lamp.scale + 4);
  glow.addColorStop(0, "rgba(255,240,190,1)");
  glow.addColorStop(1, "rgba(255,220,150,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 26 * lamp.scale + 4, 0, Math.PI * 2); ctx.fill();
}

function drawBoat(ctx, project, boat, t) {
  const bob = Math.sin(t * 0.9 + boat.x) * 1.2;
  const hullA = project(boat.x - 16, 2 + bob, boat.z);
  const hullB = project(boat.x + 16, 2 + bob, boat.z);
  const mast = project(boat.x, 42 + bob, boat.z);
  if (!hullA || !hullB || !mast) return;
  poly(ctx, [hullA, hullB, { x: hullB.x - 4 * hullB.scale, y: hullB.y + 5 * hullB.scale },
             { x: hullA.x + 4 * hullA.scale, y: hullA.y + 5 * hullA.scale }], "#5d4030");
  poly(ctx, [mast, { x: mast.x, y: hullA.y }, { x: hullB.x - 2, y: hullB.y - 2 }], "#fdf6e3");
  poly(ctx, [mast, { x: mast.x, y: hullA.y }, { x: hullA.x + 3, y: hullA.y - 2 }], "#f3d9b8");
}

function drawClouds(ctx, project) {
  const sorted = CLOUDS
    .map((cloud) => ({ cloud, p: project(cloud.x, cloud.y, cloud.z) }))
    .filter((c) => c.p && c.p.depth < 9000)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { cloud, p } of sorted) {
    const s = cloud.s * p.scale;
    if (s < 6) continue;
    for (let i = 0; i < cloud.puffs; i++) {
      const off = (i - (cloud.puffs - 1) / 2) * s * 0.52;
      const lift = Math.sin(cloud.seed + i * 1.7) * s * 0.13;
      const r = s * (0.34 + 0.13 * Math.abs(Math.sin(cloud.seed * 2 + i)));
      // Lit top, rose underside: a sunset cloud in two ellipses.
      ctx.fillStyle = "rgba(255,216,200,0.72)";
      ctx.beginPath(); ctx.ellipse(p.x + off, p.y - lift, r, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(214,120,130,0.42)";
      ctx.beginPath(); ctx.ellipse(p.x + off, p.y - lift + r * 0.30, r * 0.92, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ---- the rings ---------------------------------------------------------------

function drawRings(ctx, project, state, t) {
  const order = RING_COURSE
    .map((ring, i) => ({ ring, i, p: project(ring.x, ring.y, ring.z) }))
    .filter((r) => r.p)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { ring, i } of order) {
    const done = i < state.ringIndex;
    const active = i === state.ringIndex;
    const pulse = active ? 1 + Math.sin(t * 4.2) * 0.035 : 1;
    const points = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      points.push(project(
        ring.x + Math.cos(a) * ring.r * pulse,
        ring.y + Math.sin(a) * ring.r * pulse,
        ring.z + Math.sin(a) * 4,
      ));
    }
    if (points.some((p) => !p)) continue;
    const width = clamp(3.6 * points[0].scale, 1.4, 15);
    ctx.lineJoin = "round";
    const stroke = (style, w) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    if (active) stroke("rgba(255,170,60,0.38)", width * 3.1);
    stroke(done ? "rgba(110,230,160,0.55)" : active ? "#ffd166" : "rgba(94,234,212,0.8)", width);
    stroke("rgba(255,252,240,0.95)", Math.max(1, width * 0.34));
    // Four chevron lights chase around the active ring.
    if (active) {
      for (let k = 0; k < 4; k++) {
        const a = t * 1.7 + (k * Math.PI) / 2;
        const p = project(ring.x + Math.cos(a) * ring.r, ring.y + Math.sin(a) * ring.r, ring.z);
        if (!p) continue;
        ctx.fillStyle = "#fff3cf";
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(5 * p.scale, 1.6, 8), 0, Math.PI * 2); ctx.fill();
      }
      const label = project(ring.x, ring.y + ring.r + 26, ring.z);
      if (label && label.depth < 2400) {
        ctx.font = `700 ${clamp(17 * label.scale * 3, 12, 21)}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(30,16,40,0.55)";
        const w = ctx.measureText(ring.label.toUpperCase()).width + 18;
        ctx.fillRect(label.x - w / 2, label.y - 15, w, 24);
        ctx.fillStyle = "#ffe9b0";
        ctx.fillText(ring.label.toUpperCase(), label.x, label.y + 2);
      }
    }
  }
}

// ---- whole scene ---------------------------------------------------------------

export function drawWorld(ctx, state, t) {
  const camera = makeCamera(state);
  const project = projector(camera);
  drawSky(ctx, camera, project, t);
  // Distant valley floor so the world never ends at the mesh edge.
  const far = 7200;
  poly(ctx, [
    project(camera.pos.x - far, 1, camera.pos.z - far),
    project(camera.pos.x + far, 1, camera.pos.z - far),
    project(camera.pos.x + far, 1, camera.pos.z + far),
    project(camera.pos.x - far, 1, camera.pos.z + far),
  ], "#8a705c");
  drawTerrain(ctx, camera, project, t);
  drawRoad(ctx, project);
  drawRunway(ctx, project, t);
  drawBridge(ctx, project);
  drawCars(ctx, project, t);

  // Standing objects in one depth-sorted pass.
  const items = [];
  const add = (x, y, z, draw) => {
    const p = project(x, y, z);
    if (p && p.depth < 3800) items.push({ depth: p.depth, draw });
  };
  for (const house of HOUSES) add(house.x, 40, house.z, () => drawHouse(ctx, project, house));
  for (const tree of TREES) add(tree.x, tree.y + 14, tree.z, () => drawTree(ctx, project, tree));
  for (const turbine of TURBINES) add(turbine.x, turbine.y + 60, turbine.z, () => drawTurbine(ctx, project, turbine, t));
  for (const boat of BOATS) add(boat.x, 10, boat.z, () => drawBoat(ctx, project, boat, t));
  add(LIGHTHOUSE.x, 60, LIGHTHOUSE.z, () => drawLighthouse(ctx, project, t));
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  drawRings(ctx, project, state, t);
  drawClouds(ctx, project);

  // Warm haze hugging the valley floor.
  const haze = ctx.createLinearGradient(0, VIEW_H * 0.52, 0, VIEW_H);
  haze.addColorStop(0, "rgba(255,150,90,0)");
  haze.addColorStop(1, "rgba(255,140,80,0.16)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, VIEW_H * 0.52, VIEW_W, VIEW_H * 0.48);
  return { camera, project };
}

// The aircraft's shadow racing over fields and water below.
export function drawAircraftShadow(ctx, state, project) {
  const ground = Math.max(terrainHeight(state.x, state.z), 1);
  const heightAbove = state.y - ground;
  if (heightAbove > 620) return;
  const p = project(state.x + heightAbove * 0.35, ground + 1.5, state.z - heightAbove * 0.12);
  if (!p) return;
  const size = clamp(17 * p.scale * (1 - heightAbove / 900), 2, 90);
  ctx.save();
  ctx.globalAlpha = clamp(0.42 - heightAbove / 1600, 0.08, 0.42);
  ctx.fillStyle = "#1c1030";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size, size * 0.34, -state.heading * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
