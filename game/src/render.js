// Renderer: a hand-written 3D projection on Canvas 2D.
// Sky, sea, faceted islands, harbour, runway, rings and the Kestrel herself
// are all polygons projected from world space — no images, no library.

import { PALETTE } from './config.js';
import { ISLANDS, RUNWAY, DROP_ZONE, BOATS, CLOUDS, coastWobble, islandScatter, hash01 } from './world.js';

const SUN_DIR = { x: 0.94, y: 0.13, z: 0.32 }; // low in the east, dawn

export function makeCamera(plane, mode) {
  const pitch = plane.pitch * (mode === 'cockpit' ? 0.92 : 0.55);
  const f = {
    x: Math.sin(plane.heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(plane.heading) * Math.cos(pitch)
  };
  const r = { x: Math.cos(plane.heading), y: 0, z: -Math.sin(plane.heading) };
  const u = {
    x: f.y * r.z - f.z * r.y,
    y: f.z * r.x - f.x * r.z,
    z: f.x * r.y - f.y * r.x
  };
  const back = mode === 'cockpit' ? 0 : 26;
  const lift = mode === 'cockpit' ? 1.6 : 7.5;
  return {
    pos: {
      x: plane.x - f.x * back,
      y: plane.y - f.y * back + lift,
      z: plane.z - f.z * back
    },
    f, r, u,
    roll: plane.bank * (mode === 'cockpit' ? 0.96 : 0.68)
  };
}

// World point -> camera space {x right, y up, z forward}.
function toCam(cam, p) {
  const dx = p.x - cam.pos.x, dy = p.y - cam.pos.y, dz = p.z - cam.pos.z;
  return {
    x: dx * cam.r.x + dy * cam.r.y + dz * cam.r.z,
    y: dx * cam.u.x + dy * cam.u.y + dz * cam.u.z,
    z: dx * cam.f.x + dy * cam.f.y + dz * cam.f.z
  };
}

function toScreen(cam, c, W, H) {
  const focal = H * 1.02;
  const cosR = Math.cos(-cam.roll), sinR = Math.sin(-cam.roll);
  const x = c.x * cosR - c.y * sinR;
  const y = c.x * sinR + c.y * cosR;
  return { x: W / 2 + (x / c.z) * focal, y: H / 2 - (y / c.z) * focal, z: c.z, scale: focal / c.z };
}

export function project(cam, p, W, H) {
  const c = toCam(cam, p);
  if (c.z < 1.5) return null;
  return toScreen(cam, c, W, H);
}

// Sutherland–Hodgman clip against the near plane, then project + fill.
function fillPoly(ctx, cam, pts, W, H, fill) {
  let poly = pts.map((p) => toCam(cam, p));
  const clipped = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const aIn = a.z >= 4, bIn = b.z >= 4;
    if (aIn) clipped.push(a);
    if (aIn !== bIn) {
      const t = (4 - a.z) / (b.z - a.z);
      clipped.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 4 });
    }
  }
  poly = clipped;
  if (poly.length < 3) return false;
  ctx.beginPath();
  poly.forEach((c, i) => {
    const s = toScreen(cam, c, W, H);
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f);
  const g = Math.min(255, ((n >> 8) & 255) * f);
  const b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawSkyAndSea(ctx, cam, W, H, plane, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.42, PALETTE.skyMid);
  sky.addColorStop(0.78, PALETTE.skyLow);
  sky.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun disc + glow, projected like everything else.
  const sunP = project(cam, {
    x: cam.pos.x + SUN_DIR.x * 9000,
    y: cam.pos.y + SUN_DIR.y * 9000,
    z: cam.pos.z + SUN_DIR.z * 9000
  }, W, H);
  if (sunP) {
    const glow = ctx.createRadialGradient(sunP.x, sunP.y, 0, sunP.x, sunP.y, H * 0.55);
    glow.addColorStop(0, 'rgba(255,214,150,0.85)');
    glow.addColorStop(0.25, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath();
    ctx.arc(sunP.x, sunP.y, H * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
  }

  // Sea: the lower half-plane below the projected horizon, rolled with us.
  const horizon = project(cam, { x: cam.pos.x + cam.f.x * 9000, y: 0, z: cam.pos.z + cam.f.z * 9000 }, W, H);
  const hy = horizon ? horizon.y : H * 0.55;
  ctx.save();
  ctx.translate(W / 2, hy);
  ctx.rotate(cam.roll * 0.9);
  const sea = ctx.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, '#7d6a8a');
  sea.addColorStop(0.08, PALETTE.seaMid);
  sea.addColorStop(0.5, PALETTE.seaDeep);
  sea.addColorStop(1, '#0e2a4a');
  ctx.fillStyle = sea;
  ctx.fillRect(-W, 0, W * 2, H * 1.6);
  ctx.restore();

  // Wave flecks on a snapped grid around the plane; sun-side flecks glitter.
  const step = 90;
  const gx = Math.round(plane.x / step), gz = Math.round(plane.z / step);
  for (let i = -16; i <= 16; i++) {
    for (let j = -16; j <= 16; j++) {
      const wx = (gx + i) * step + hash01((gx + i) * 31 + (gz + j)) * 60;
      const wz = (gz + j) * step + hash01((gz + j) * 17 + (gx + i)) * 60;
      const s = project(cam, { x: wx, y: 0, z: wz }, W, H);
      if (!s || s.z > 2600 || s.x < -20 || s.x > W + 20 || s.y < hy - 4 || s.y > H) continue;
      const lit = Math.max(0, (wx - plane.x) / 1400);
      ctx.fillStyle = lit > 0.25
        ? `rgba(255,179,107,${0.12 + lit * 0.4})`
        : 'rgba(190,225,255,0.20)';
      const wdt = Math.max(1, s.scale * 7);
      ctx.fillRect(s.x - wdt / 2, s.y, wdt, Math.max(1, s.scale * 0.7));
    }
  }
}

function drawClouds(ctx, cam, W, H, now) {
  const sorted = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x - cam.pos.x, c.z - cam.pos.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { c } of sorted) {
    const drift = (now * 6) % 9000;
    const s = project(cam, { x: c.x + drift * 0.14, y: c.y, z: c.z }, W, H);
    if (!s || s.z > 9500) continue;
    const r = c.r * s.scale;
    if (r < 4 || s.x < -r * 2 || s.x > W + r * 2 || s.y < -r || s.y > H) continue;
    for (let p = 0; p < c.puff; p++) {
      const ox = (hash01(c.x + p * 7) - 0.5) * r * 1.7;
      const oy = (hash01(c.z + p * 11) - 0.5) * r * 0.34;
      const pr = r * (0.42 + hash01(p * 3 + c.r) * 0.4);
      ctx.beginPath();
      ctx.ellipse(s.x + ox, s.y + oy + pr * 0.16, pr, pr * 0.34, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.cloudShade;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s.x + ox, s.y + oy, pr, pr * 0.34, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.cloudLit;
      ctx.fill();
    }
  }
}

// One island as stacked contour bands, faceted by bearing so the east
// slopes catch the dawn and the west slopes fall into shade.
function drawIsland(ctx, cam, W, H, isl) {
  const dist = Math.hypot(isl.x - cam.pos.x, isl.z - cam.pos.z);
  if (dist > 9800) return;
  const segs = dist < 2400 ? 30 : 20;
  const levels = [
    { fh: 0.0, color: PALETTE.beach },
    { fh: 0.10, color: PALETTE.grassLow },
    { fh: 0.38, color: PALETTE.grassHigh },
    { fh: 0.68, color: isl.h > 170 ? PALETTE.rock : PALETTE.grassLow },
    { fh: 0.90, color: isl.h > 170 ? PALETTE.peak : PALETTE.grassHigh }
  ];
  const ringAt = (fh) => {
    const q = 1 - Math.pow(fh, 1 / 1.35);
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const rr = isl.r * q * coastWobble(isl, a);
      pts.push({ x: isl.x + Math.cos(a) * rr, y: isl.h * fh, z: isl.z + Math.sin(a) * rr, a });
    }
    return pts;
  };
  // Base disc first (beach apron), then facet quads up the cone.
  fillPoly(ctx, cam, ringAt(0), W, H, shade(PALETTE.beach, 0.92));
  for (let li = 0; li < levels.length - 1; li++) {
    const lo = ringAt(levels[li].fh), hi = ringAt(levels[li + 1].fh);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const midA = lo[i].a + Math.PI / segs;
      const sunFace = 0.72 + 0.5 * Math.max(0, Math.cos(midA) * SUN_DIR.x + Math.sin(midA) * SUN_DIR.z);
      fillPoly(ctx, cam, [lo[i], lo[j], hi[j], hi[i]], W, H, shade(levels[li + 1].color, sunFace));
    }
  }
  fillPoly(ctx, cam, ringAt(0.90), W, H, shade(levels[levels.length - 1].color, 1.08));

  if (dist < 3400) {
    for (const tree of islandScatter(isl, 90, 'tree')) {
      const s = project(cam, tree, W, H);
      if (!s || s.z > 3400) continue;
      const hgt = 15 * tree.s * s.scale;
      if (hgt < 2) continue;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - hgt);
      ctx.lineTo(s.x - hgt * 0.32, s.y);
      ctx.lineTo(s.x + hgt * 0.32, s.y);
      ctx.closePath();
      ctx.fillStyle = tree.tone > 0.5 ? PALETTE.treeLit : PALETTE.treeDark;
      ctx.fill();
    }
  }
  if ((isl.home || isl.harbour) && dist < 3600) {
    for (const house of islandScatter(isl, isl.home ? 26 : 34, 'house')) {
      const s = project(cam, house, W, H);
      if (!s || s.z > 3600) continue;
      const wdt = 17 * house.s * s.scale, hgt = 10 * house.s * s.scale;
      if (wdt < 2) continue;
      ctx.fillStyle = house.tone > 0.5 ? '#e8dcc4' : '#d8c8a8';
      ctx.fillRect(s.x - wdt / 2, s.y - hgt, wdt, hgt);
      ctx.beginPath();
      ctx.moveTo(s.x - wdt * 0.62, s.y - hgt);
      ctx.lineTo(s.x, s.y - hgt * 1.55);
      ctx.lineTo(s.x + wdt * 0.62, s.y - hgt);
      ctx.closePath();
      ctx.fillStyle = '#a04a38';
      ctx.fill();
      ctx.fillStyle = '#ffd76b'; // lit dawn windows
      ctx.fillRect(s.x - wdt * 0.28, s.y - hgt * 0.62, Math.max(1, wdt * 0.16), Math.max(1, hgt * 0.3));
      ctx.fillRect(s.x + wdt * 0.12, s.y - hgt * 0.62, Math.max(1, wdt * 0.16), Math.max(1, hgt * 0.3));
    }
  }
}

function drawLighthouse(ctx, cam, W, H, isl, now) {
  const base = { x: isl.x + isl.r * 0.55, y: isl.h * 0.32, z: isl.z - isl.r * 0.3 };
  const s = project(cam, base, W, H);
  if (!s || s.z > 7000) return;
  const hgt = 62 * s.scale, wdt = 13 * s.scale;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#c8402e' : '#f2ead8';
    const y0 = s.y - (hgt / 4) * (i + 1);
    ctx.fillRect(s.x - wdt / 2 + i * wdt * 0.05, y0, wdt - i * wdt * 0.1, hgt / 4);
  }
  ctx.fillStyle = '#2c3a52';
  ctx.fillRect(s.x - wdt * 0.42, s.y - hgt - 7 * s.scale, wdt * 0.84, 8 * s.scale);
  const lampY = s.y - hgt - 3 * s.scale;
  const beamA = now * 0.7;
  ctx.save();
  ctx.globalAlpha = 0.20;
  ctx.beginPath();
  ctx.moveTo(s.x, lampY);
  ctx.lineTo(s.x + Math.cos(beamA) * 260 * s.scale, lampY + Math.sin(beamA) * 26 * s.scale - 12 * s.scale);
  ctx.lineTo(s.x + Math.cos(beamA) * 260 * s.scale, lampY + Math.sin(beamA) * 26 * s.scale + 12 * s.scale);
  ctx.closePath();
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(s.x, lampY, Math.max(2, 4.5 * s.scale), 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
}

function drawHarbour(ctx, cam, W, H, now) {
  // Piers reaching into the anchorage.
  for (let i = 0; i < 3; i++) {
    const px = 250 + i * 210, pz = 1210 + i * 60;
    fillPoly(ctx, cam, [
      { x: px - 14, y: 3, z: pz - 130 }, { x: px + 14, y: 3, z: pz - 130 },
      { x: px + 14, y: 3, z: pz + 60 }, { x: px - 14, y: 3, z: pz + 60 }
    ], W, H, '#6a563e');
  }
  // Cranes over the quay.
  for (const cx of [330, 560]) {
    const base = project(cam, { x: cx, y: 14, z: 1330 }, W, H);
    if (!base || base.z > 6000) continue;
    const hgt = 74 * base.scale;
    ctx.strokeStyle = '#37455e';
    ctx.lineWidth = Math.max(1.5, 3.4 * base.scale);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - hgt);
    ctx.lineTo(base.x + 58 * base.scale, base.y - hgt * 0.92);
    ctx.moveTo(base.x + 44 * base.scale, base.y - hgt * 0.94);
    ctx.lineTo(base.x + 44 * base.scale, base.y - hgt * 0.45);
    ctx.stroke();
    ctx.fillStyle = '#c8553d';
    ctx.fillRect(base.x + 38 * base.scale, base.y - hgt * 0.45, 12 * base.scale, 9 * base.scale);
  }
  for (const boat of BOATS) {
    const s = project(cam, { x: boat.x, y: 0, z: boat.z }, W, H);
    if (!s || s.z > 6500) continue;
    const len = 44 * s.scale, hgt = 9 * s.scale;
    ctx.beginPath();
    ctx.moveTo(s.x - len / 2, s.y - hgt);
    ctx.lineTo(s.x + len / 2, s.y - hgt);
    ctx.lineTo(s.x + len * 0.34, s.y);
    ctx.lineTo(s.x - len * 0.34, s.y);
    ctx.closePath();
    ctx.fillStyle = boat.hull;
    ctx.fill();
    ctx.strokeStyle = '#e8e3d5';
    ctx.lineWidth = Math.max(1, 1.6 * s.scale);
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - hgt);
    ctx.lineTo(s.x, s.y - hgt - 34 * s.scale);
    ctx.lineTo(s.x + 16 * s.scale, s.y - hgt - 2 * s.scale);
    ctx.closePath();
    ctx.fillStyle = 'rgba(242,234,216,0.92)';
    ctx.fill();
  }
  // Anchorage buoys blink in sequence around the drop zone.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = project(cam, {
      x: DROP_ZONE.x + Math.cos(a) * 130, y: 1, z: DROP_ZONE.z + Math.sin(a) * 130
    }, W, H);
    if (!s) continue;
    const on = Math.sin(now * 2.4 + i * 1.05) > 0.2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1.6, 3.2 * s.scale), 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ffd76b' : '#8a6a30';
    ctx.fill();
  }
}

function drawRunway(ctx, cam, W, H, now) {
  const fx = Math.sin(RUNWAY.heading), fz = Math.cos(RUNWAY.heading);
  const rx = fz, rz = -fx;
  const corner = (along, across, y = RUNWAY.thresholdAlt + 0.4) => ({
    x: RUNWAY.x + fx * along + rx * across,
    y, z: RUNWAY.z + fz * along + rz * across
  });
  const L = RUNWAY.length / 2, Wd = RUNWAY.width / 2;
  // Apron, strip, threshold piano keys, centreline dashes.
  fillPoly(ctx, cam, [corner(-L - 70, -Wd - 46), corner(L + 70, -Wd - 46), corner(L + 70, Wd + 46), corner(-L - 70, Wd + 46)], W, H, '#5d6a52');
  fillPoly(ctx, cam, [corner(-L, -Wd), corner(L, -Wd), corner(L, Wd), corner(-L, Wd)], W, H, PALETTE.runway);
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    fillPoly(ctx, cam, [
      corner(-L + 8, i * 6 - 1.8), corner(-L + 52, i * 6 - 1.8),
      corner(-L + 52, i * 6 + 1.8), corner(-L + 8, i * 6 + 1.8)
    ], W, H, '#eef2f5');
  }
  for (let a = -L + 80; a < L - 40; a += 64) {
    fillPoly(ctx, cam, [corner(a, -1.4), corner(a + 34, -1.4), corner(a + 34, 1.4), corner(a, 1.4)], W, H, '#eef2f5');
  }
  // Edge lights and approach light bar, glowing in the dawn.
  const light = (p, color, r) => {
    const s = project(cam, p, W, H);
    if (!s) return;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.min(9, Math.max(1.4, r * s.scale)), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (let a = -L; a <= L; a += 52) {
    light(corner(a, -Wd - 3, RUNWAY.thresholdAlt + 1.6), PALETTE.runwayEdge, 1.7);
    light(corner(a, Wd + 3, RUNWAY.thresholdAlt + 1.6), PALETTE.runwayEdge, 1.7);
  }
  for (let i = 1; i <= 5; i++) {
    const blink = Math.sin(now * 5 - i * 1.2) > 0;
    light(corner(-L - i * 46, 0, RUNWAY.thresholdAlt + 1.2), blink ? '#ffffff' : '#9ab6cc', 2.0);
  }
  // PAPI: two red, two white when you are on the glide path.
  for (let i = 0; i < 4; i++) {
    light(corner(-L + 120, -Wd - 14 - i * 7, RUNWAY.thresholdAlt + 1.4), i < 2 ? '#ff5a4d' : '#ffffff', 1.9);
  }
  // Windsock by the apron.
  const sockBase = project(cam, corner(-L + 40, Wd + 34, RUNWAY.thresholdAlt), W, H);
  if (sockBase && sockBase.z < 4000) {
    const hgt = 26 * sockBase.scale;
    ctx.strokeStyle = '#d8dee8';
    ctx.lineWidth = Math.max(1, 1.8 * sockBase.scale);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockBase.x, sockBase.y - hgt);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y - hgt);
    ctx.lineTo(sockBase.x + 17 * sockBase.scale, sockBase.y - hgt + 3 * sockBase.scale);
    ctx.lineTo(sockBase.x, sockBase.y - hgt + 6 * sockBase.scale);
    ctx.closePath();
    ctx.fillStyle = '#e8764d';
    ctx.fill();
  }
}

function drawRing(ctx, cam, W, H, ring, state, now) {
  const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
  const pts = [];
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push({
      x: ring.x + rx * Math.cos(a) * ring.radius,
      y: ring.y + Math.sin(a) * ring.radius,
      z: ring.z + rz * Math.cos(a) * ring.radius
    });
  }
  const pulse = state === 'next' ? 1 + Math.sin(now * 4.2) * 0.05 : 1;
  ctx.lineJoin = 'round';
  for (const pass of [{ w: 13, a: 0.16 }, { w: 6.5, a: 0.5 }, { w: 3.2, a: 1 }]) {
    ctx.beginPath();
    let started = false, scale = 1;
    for (const p of pts) {
      const s = project(cam, p, W, H);
      if (!s) { started = false; continue; }
      scale = s.scale;
      if (!started) { ctx.moveTo(s.x, s.y); started = true; }
      else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = state === 'next' ? PALETTE.ringNext
      : state === 'done' ? PALETTE.ringDone : PALETTE.ringLater;
    ctx.globalAlpha = pass.a * (state === 'done' ? 0.55 : 1);
    ctx.lineWidth = Math.max(1.2, pass.w * scale * pulse);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Orb lights around the rim; the next ring's orbs chase around it.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (state === 'next' ? now * 1.6 : 0);
    const s = project(cam, {
      x: ring.x + rx * Math.cos(a) * ring.radius,
      y: ring.y + Math.sin(a) * ring.radius,
      z: ring.z + rz * Math.cos(a) * ring.radius
    }, W, H);
    if (!s) continue;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1.6, 3.4 * s.scale), 0, Math.PI * 2);
    ctx.fillStyle = state === 'next' ? '#fff3c4' : '#bfe9ff';
    ctx.fill();
  }
}

function drawDropZone(ctx, cam, W, H, now, active) {
  for (const [radius, alpha] of [[130, 0.9], [86, 0.55], [42, 0.4]]) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const s = project(cam, {
        x: DROP_ZONE.x + Math.cos(a) * radius, y: 1.2,
        z: DROP_ZONE.z + Math.sin(a) * radius
      }, W, H);
      if (!s) { started = false; continue; }
      if (!started) { ctx.moveTo(s.x, s.y); started = true; }
      else ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = active ? '#5affa0' : 'rgba(140,220,255,0.6)';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -now * 26;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (active) {
    // A pillar of light so the zone reads from kilometres out.
    const top = project(cam, { x: DROP_ZONE.x, y: 190, z: DROP_ZONE.z }, W, H);
    const bot = project(cam, { x: DROP_ZONE.x, y: 0, z: DROP_ZONE.z }, W, H);
    if (top && bot) {
      const grad = ctx.createLinearGradient(bot.x, bot.y, top.x, top.y);
      grad.addColorStop(0, 'rgba(90,255,160,0.34)');
      grad.addColorStop(1, 'rgba(90,255,160,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(3, 26 * bot.scale);
      ctx.beginPath();
      ctx.moveTo(bot.x, bot.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
  }
}

export function drawWorld(ctx, W, H, state) {
  const { plane, sortie, now, cameraMode } = state;
  const cam = makeCamera(plane, cameraMode);
  drawSkyAndSea(ctx, cam, W, H, plane, now);
  drawClouds(ctx, cam, W, H, now);

  const islandsFarToNear = [...ISLANDS].sort((a, b) =>
    Math.hypot(b.x - cam.pos.x, b.z - cam.pos.z) - Math.hypot(a.x - cam.pos.x, a.z - cam.pos.z));
  for (const isl of islandsFarToNear) {
    drawIsland(ctx, cam, W, H, isl);
    if (isl.lighthouse) drawLighthouse(ctx, cam, W, H, isl, now);
    if (isl.harbour) drawHarbour(ctx, cam, W, H, now);
  }
  drawRunway(ctx, cam, W, H, now);
  drawDropZone(ctx, cam, W, H, now, sortie.phase === 'cargo');

  sortie.rings.forEach((ring, i) => {
    if (ring.done && sortie.phase !== 'rings') return; // course flown: sky clears
    const st = ring.done ? 'done' : (i === sortie.nextRing && sortie.phase === 'rings' ? 'next' : 'later');
    drawRing(ctx, cam, W, H, ring, st, now);
  });

  // The falling crate under its parachute.
  if (sortie.crate) {
    const c = sortie.crate;
    const s = project(cam, c, W, H);
    if (s) {
      const wdt = Math.max(3, 7 * s.scale);
      if (!c.landed) {
        ctx.beginPath();
        ctx.arc(s.x, s.y - wdt * 1.5, wdt * 1.15, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = '#e8764d';
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,240,240,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s.x - wdt * 1.15, s.y - wdt * 1.5); ctx.lineTo(s.x, s.y);
        ctx.moveTo(s.x + wdt * 1.15, s.y - wdt * 1.5); ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.fillStyle = '#8a6a3e';
      ctx.fillRect(s.x - wdt / 2, s.y, wdt, wdt * 0.8);
      ctx.strokeStyle = '#5d4526';
      ctx.strokeRect(s.x - wdt / 2, s.y, wdt, wdt * 0.8);
    }
  }

  // Particles: exhaust, ring bursts, spray, splash.
  for (const p of state.particles) {
    const s = project(cam, p, W, H);
    if (!s) continue;
    ctx.globalAlpha = Math.max(0, Math.min(0.85, p.life));
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1, p.size * s.scale * (1.6 - p.life)), 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  return cam;
}

// The Kestrel from the chase camera: a built-looking prop plane, big in
// frame, banked and pitched with the pilot's hands, prop a spinning blur.
export function drawPlaneChase(ctx, W, H, plane, sortie, now) {
  const cx = W / 2, cy = H * 0.60 + plane.pitch * H * 0.10;
  const span = W * 0.40;                 // wingspan on screen
  const u = span / 2;                    // half-span unit
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank * 0.82);

  // Soft shadow blob of exhaust haze behind the cowling.
  ctx.beginPath();
  ctx.ellipse(0, u * 0.10, u * 0.30, u * 0.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,30,50,0.18)';
  ctx.fill();

  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * u * 0.10, -u * 0.055);
    ctx.lineTo(side * u * 0.99, -u * 0.20);   // leading edge, slight dihedral
    ctx.lineTo(side * u * 1.0, -u * 0.115);   // tip
    ctx.lineTo(side * u * 0.12, u * 0.075);   // trailing edge
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -u * 0.2, 0, u * 0.08);
    g.addColorStop(0, '#f4e9d2');
    g.addColorStop(1, '#d9c49c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Teal tip band + roundel.
    ctx.beginPath();
    ctx.moveTo(side * u * 0.80, -u * 0.172);
    ctx.lineTo(side * u * 0.99, -u * 0.20);
    ctx.lineTo(side * u * 1.0, -u * 0.115);
    ctx.lineTo(side * u * 0.81, -u * 0.088);
    ctx.closePath();
    ctx.fillStyle = '#177e7a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * u * 0.58, -u * 0.085, u * 0.075, 0, Math.PI * 2);
    ctx.fillStyle = '#177e7a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * u * 0.58, -u * 0.085, u * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#f4e9d2';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * u * 0.58, -u * 0.085, u * 0.020, 0, Math.PI * 2);
    ctx.fillStyle = '#e8764d';
    ctx.fill();
    // Aileron hinge line.
    ctx.beginPath();
    ctx.moveTo(side * u * 0.45, u * 0.028);
    ctx.lineTo(side * u * 0.94, -u * 0.10);
    ctx.strokeStyle = 'rgba(90,70,40,0.5)';
    ctx.stroke();
  };
  wing(-1); wing(1);

  // Tailplane and fin, nearer the camera so drawn after the wings.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * u * 0.05, u * 0.20);
    ctx.lineTo(side * u * 0.40, u * 0.13);
    ctx.lineTo(side * u * 0.41, u * 0.19);
    ctx.lineTo(side * u * 0.06, u * 0.27);
    ctx.closePath();
    ctx.fillStyle = '#e9dcbe';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.5)';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-u * 0.028, u * 0.24);
  ctx.lineTo(0, -u * 0.02);
  ctx.lineTo(u * 0.028, u * 0.24);
  ctx.closePath();
  ctx.fillStyle = '#177e7a';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-u * 0.028, u * 0.24);
  ctx.lineTo(0, u * 0.10);
  ctx.lineTo(u * 0.028, u * 0.24);
  ctx.closePath();
  ctx.fillStyle = '#e8764d';
  ctx.fill();

  // Fuselage: tapered body from tail (near, low) to cowling (far, high).
  const body = ctx.createLinearGradient(-u * 0.12, 0, u * 0.12, 0);
  body.addColorStop(0, '#c9b184');
  body.addColorStop(0.5, '#f7edd6');
  body.addColorStop(1, '#b89a6c');
  ctx.beginPath();
  ctx.moveTo(-u * 0.045, u * 0.30);
  ctx.quadraticCurveTo(-u * 0.115, u * 0.05, -u * 0.105, -u * 0.16);
  ctx.quadraticCurveTo(-u * 0.09, -u * 0.30, 0, -u * 0.315);
  ctx.quadraticCurveTo(u * 0.09, -u * 0.30, u * 0.105, -u * 0.16);
  ctx.quadraticCurveTo(u * 0.115, u * 0.05, u * 0.045, u * 0.30);
  ctx.quadraticCurveTo(0, u * 0.345, -u * 0.045, u * 0.30);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,40,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Orange cheatline along the spine.
  ctx.beginPath();
  ctx.moveTo(-u * 0.02, u * 0.29);
  ctx.quadraticCurveTo(-u * 0.035, 0, -u * 0.03, -u * 0.24);
  ctx.lineTo(u * 0.03, -u * 0.24);
  ctx.quadraticCurveTo(u * 0.035, 0, u * 0.02, u * 0.29);
  ctx.closePath();
  ctx.fillStyle = 'rgba(232,118,77,0.85)';
  ctx.fill();

  // Canopy glass with dawn reflection and frame ribs.
  const glass = ctx.createLinearGradient(0, -u * 0.26, 0, u * 0.02);
  glass.addColorStop(0, '#bfe4ff');
  glass.addColorStop(0.55, '#4a7ba6');
  glass.addColorStop(1, '#274b6b');
  ctx.beginPath();
  ctx.moveTo(-u * 0.062, u * 0.015);
  ctx.quadraticCurveTo(-u * 0.07, -u * 0.20, 0, -u * 0.245);
  ctx.quadraticCurveTo(u * 0.07, -u * 0.20, u * 0.062, u * 0.015);
  ctx.quadraticCurveTo(0, u * 0.045, -u * 0.062, u * 0.015);
  ctx.closePath();
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = '#3a4a5e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-u * 0.045, -u * 0.10);
  ctx.quadraticCurveTo(0, -u * 0.135, u * 0.045, -u * 0.10);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-u * 0.028, -u * 0.17, u * 0.016, u * 0.05, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,220,180,0.75)';
  ctx.fill();

  // Engine cowling ring + exhaust stubs.
  ctx.beginPath();
  ctx.ellipse(0, -u * 0.295, u * 0.085, u * 0.045, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#177e7a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,60,58,0.7)';
  ctx.stroke();

  // Propeller: translucent blur disc, two blade ghosts, spinner.
  const propR = u * 0.34;
  ctx.beginPath();
  ctx.ellipse(0, -u * 0.31, propR, propR * 0.30, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,58,0.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,44,58,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const off of [0, Math.PI]) {
    const a = plane.propAngle + off;
    ctx.beginPath();
    ctx.moveTo(0, -u * 0.31);
    ctx.lineTo(Math.cos(a) * propR, -u * 0.31 + Math.sin(a) * propR * 0.30);
    ctx.strokeStyle = 'rgba(30,32,44,0.55)';
    ctx.lineWidth = u * 0.028;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -u * 0.31, u * 0.032, 0, Math.PI * 2);
  ctx.fillStyle = '#e8764d';
  ctx.fill();

  // Fixed gear legs and spats below the wings.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * u * 0.16, u * 0.02);
    ctx.lineTo(side * u * 0.21, u * 0.20);
    ctx.strokeStyle = '#5d6a7a';
    ctx.lineWidth = u * 0.022;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * u * 0.215, u * 0.225, u * 0.045, u * 0.062, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2c3442';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * u * 0.215, u * 0.225, u * 0.020, u * 0.032, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#9ab6cc';
    ctx.fill();
  }

  // Slung cargo crate while it is still aboard.
  if (sortie.cargoAboard) {
    ctx.strokeStyle = 'rgba(60,50,30,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-u * 0.05, u * 0.06); ctx.lineTo(-u * 0.045, u * 0.17);
    ctx.moveTo(u * 0.05, u * 0.06); ctx.lineTo(u * 0.045, u * 0.17);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3e';
    ctx.fillRect(-u * 0.055, u * 0.17, u * 0.11, u * 0.085);
    ctx.strokeStyle = '#5d4526';
    ctx.strokeRect(-u * 0.055, u * 0.17, u * 0.11, u * 0.085);
    ctx.beginPath();
    ctx.moveTo(-u * 0.055, u * 0.17); ctx.lineTo(u * 0.055, u * 0.255);
    ctx.moveTo(u * 0.055, u * 0.17); ctx.lineTo(-u * 0.055, u * 0.255);
    ctx.stroke();
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(now * 6) > 0.55;
  const nav = (x, y, color, on) => {
    ctx.beginPath();
    ctx.arc(x, y, u * 0.020, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = on ? 1 : 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  nav(-u * 0.99, -u * 0.16, '#ff4d4d', true);
  nav(u * 0.99, -u * 0.16, '#3dff7a', true);
  nav(0, u * 0.335, '#ffffff', blink);
  ctx.restore();
}

// Cockpit foreground: cowling nose, prop arc and canopy frame. The lit
// instrument panel itself is drawn by hud.js over this.
export function drawCockpitNose(ctx, W, H, plane, now) {
  const cx = W / 2;
  const noseY = H * 0.86;
  // Prop blur arc across the windscreen.
  ctx.beginPath();
  ctx.ellipse(cx, noseY - H * 0.10, W * 0.30, H * 0.30, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.strokeStyle = 'rgba(35,38,52,0.28)';
  ctx.lineWidth = H * 0.035;
  ctx.stroke();
  const a = plane.propAngle;
  ctx.beginPath();
  ctx.moveTo(cx, noseY - H * 0.10);
  ctx.lineTo(cx + Math.cos(a) * W * 0.30, noseY - H * 0.10 + Math.sin(a) * H * 0.30);
  ctx.strokeStyle = 'rgba(30,32,44,0.4)';
  ctx.lineWidth = 7;
  ctx.stroke();
  // Cowling hump.
  const cowl = ctx.createLinearGradient(cx - W * 0.13, 0, cx + W * 0.13, 0);
  cowl.addColorStop(0, '#0f5f5c');
  cowl.addColorStop(0.5, '#1d9a94');
  cowl.addColorStop(1, '#0f5f5c');
  ctx.beginPath();
  ctx.moveTo(cx - W * 0.135, H);
  ctx.quadraticCurveTo(cx - W * 0.12, noseY, cx, noseY - H * 0.035);
  ctx.quadraticCurveTo(cx + W * 0.12, noseY, cx + W * 0.135, H);
  ctx.closePath();
  ctx.fillStyle = cowl;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - W * 0.02, H);
  ctx.quadraticCurveTo(cx - W * 0.015, noseY, cx, noseY - H * 0.03);
  ctx.quadraticCurveTo(cx + W * 0.015, noseY, cx + W * 0.02, H);
  ctx.closePath();
  ctx.fillStyle = 'rgba(232,118,77,0.9)';
  ctx.fill();
  // Canopy frame pillars and top rail.
  ctx.strokeStyle = '#232c3c';
  ctx.lineWidth = Math.max(10, W * 0.014);
  ctx.beginPath();
  ctx.moveTo(W * 0.015, H);
  ctx.quadraticCurveTo(W * 0.05, H * 0.34, W * 0.20, H * 0.045);
  ctx.moveTo(W * 0.985, H);
  ctx.quadraticCurveTo(W * 0.95, H * 0.34, W * 0.80, H * 0.045);
  ctx.moveTo(W * 0.20, H * 0.045);
  ctx.quadraticCurveTo(W * 0.5, -H * 0.015, W * 0.80, H * 0.045);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,160,200,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.045, H * 0.9);
  ctx.quadraticCurveTo(W * 0.075, H * 0.36, W * 0.215, H * 0.07);
  ctx.stroke();
}
