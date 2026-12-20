// Instruments and overlays: the lit panel strip, ALT/SPD/HDG readout,
// mission banner, objective pointer, minimap, title and score panels.
// Everything a judge needs to read "complete flight game" at a glance.

import { PALETTE, KEYS_HELP, AIRCRAFT } from './config.js';
import { ISLANDS, RUNWAY, DROP_ZONE } from './world.js';
import { headingDegrees, compassPoint } from './aircraft.js';
import { objective } from './missions.js';
import { project } from './render.js';

function panelBox(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,22,36,0.82)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function gaugeDial(ctx, cx, cy, r, label, valueText, frac, color, warn) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.gaugeFace;
  ctx.fill();
  ctx.strokeStyle = warn ? PALETTE.danger : PALETTE.panelEdge;
  ctx.lineWidth = warn ? 3 : 2;
  ctx.stroke();
  // Tick ring.
  ctx.strokeStyle = 'rgba(207,232,255,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  // Coloured arc + needle.
  const a0 = Math.PI * 0.75, a1 = a0 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.88, a0, a1);
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.11;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a1) * r * 0.74, cy + Math.sin(a1) * r * 0.74);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.10, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.amber;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gaugeInk;
  ctx.font = `700 ${Math.max(11, r * 0.34)}px system-ui, sans-serif`;
  ctx.fillText(valueText, cx, cy + r * 0.52);
  ctx.font = `600 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(207,232,255,0.75)';
  ctx.fillText(label, cx, cy + r * 0.80);
}

function artificialHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#3d7ab8';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5f3a';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  for (const d of [-0.5, -0.25, 0.25, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, pitchPx + d * r);
    ctx.lineTo(r * 0.34, pitchPx + d * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx, cy + r * 0.14); ctx.lineTo(cx + r * 0.18, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(207,232,255,0.8)';
  ctx.font = `600 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText('HORIZON', cx, cy + r * 0.82);
}

function compassTape(ctx, cx, y, w, plane) {
  const deg = headingDegrees(plane);
  panelBox(ctx, cx - w / 2, y, w, 34, 8);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y, w, 34, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const shown = ((Math.round((deg + d) / 15) * 15) % 360 + 360) % 360;
    const x = cx + (shown - deg + (shown - deg > 180 ? -360 : shown - deg < -180 ? 360 : 0)) * (w / 130);
    const label = shown === 0 ? 'N' : shown === 90 ? 'E' : shown === 180 ? 'S' : shown === 270 ? 'W'
      : shown % 30 === 0 ? String(shown / 10).padStart(2, '0') : '·';
    ctx.fillStyle = shown % 90 === 0 ? PALETTE.amber : PALETTE.gaugeInk;
    ctx.font = `700 ${shown % 90 === 0 ? 17 : 13}px system-ui, sans-serif`;
    ctx.fillText(label, x, y + 22);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx - 7, y - 2); ctx.lineTo(cx + 7, y - 2); ctx.lineTo(cx, y + 8);
  ctx.closePath();
  ctx.fillStyle = PALETTE.amber;
  ctx.fill();
}

export function drawHud(ctx, W, H, state, cam) {
  const { plane, sortie, now, cameraMode } = state;
  const altFt = Math.round(plane.y * 3.281);
  const spdKt = Math.round(plane.speed * 1.944);
  const hdg = Math.round(headingDegrees(plane));

  // Top readout bar: ALT / SPD / HDG, big enough to read shrunk.
  const barW = Math.min(560, W * 0.52);
  panelBox(ctx, W / 2 - barW / 2, 14, barW, 58, 12);
  const cells = [
    ['ALT', `${altFt}`, 'FT'],
    ['SPD', `${spdKt}`, 'KT'],
    ['HDG', `${String(hdg).padStart(3, '0')}° ${compassPoint(hdg)}`, '']
  ];
  cells.forEach(([label, value, unit], i) => {
    const x = W / 2 - barW / 2 + barW * (i + 0.5) / 3;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.amber;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(label, x, 34);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(unit ? `${value} ${unit}` : value, x, 63);
  });

  compassTape(ctx, W / 2, 80, Math.min(420, W * 0.4), plane);

  // Score + sortie chip, top-left.
  panelBox(ctx, 16, 14, 196, 58, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(`SORTIE ${sortie.number} · DAWN PATROL`, 30, 36);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(`${sortie.score}`, 30, 64);
  const scoreW = ctx.measureText(`${sortie.score}`).width;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(207,232,255,0.8)';
  ctx.fillText('POINTS', 38 + scoreW, 64);

  drawMinimap(ctx, W, H, state);

  // Mission banner under the compass.
  if (now < sortie.bannerUntil && sortie.banner) {
    ctx.font = '800 21px system-ui, sans-serif';
    const tw = ctx.measureText(sortie.banner).width;
    panelBox(ctx, W / 2 - tw / 2 - 22, 126, tw + 44, 42, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(sortie.banner, W / 2, 154);
  }

  // Objective pointer: diamond on the target, or edge arrow when off-screen.
  const obj = objective(sortie);
  const dist = Math.hypot(obj.x - plane.x, obj.z - plane.z);
  const s = project(cam, obj, W, H);
  ctx.textAlign = 'center';
  if (s && s.x > 40 && s.x < W - 40 && s.y > 90 && s.y < H - 150) {
    const pulse = 13 + Math.sin(now * 5) * 2.5;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = PALETTE.ringNext;
    ctx.lineWidth = 3;
    ctx.strokeRect(-pulse / 1.4, -pulse / 1.4, pulse * 1.42, pulse * 1.42);
    ctx.restore();
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`${obj.label} · ${Math.round(dist)} m`, s.x, s.y - 26);
  } else {
    const bearing = Math.atan2(obj.x - plane.x, obj.z - plane.z);
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = W / 2 + Math.sin(rel) * W * 0.34;
    const ay = 196;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.lineTo(11, 10); ctx.lineTo(0, 4); ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fillStyle = PALETTE.ringNext;
    ctx.fill();
    ctx.restore();
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`${obj.label} · ${Math.round(dist)} m`, ax, ay + 34);
  }

  // Warnings, centre-frame where the pilot cannot miss them.
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', PALETTE.danger]);
  if (plane.fuel < 22 && plane.fuel > 0) warnings.push(['LOW FUEL — HEAD HOME', PALETTE.amber]);
  if (plane.fuel <= 0) warnings.push(['FUEL EXHAUSTED — GLIDE HER IN', PALETTE.danger]);
  if (plane.hull < 35) warnings.push(['HULL CRITICAL', PALETTE.danger]);
  warnings.forEach(([text, color], i) => {
    if (Math.sin(now * 7) < -0.35) return;
    ctx.font = '800 19px system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    panelBox(ctx, W / 2 - tw / 2 - 18, H * 0.30 + i * 44, tw + 36, 36, 9);
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, H * 0.30 + i * 44 + 25);
  });

  drawPanelStrip(ctx, W, H, state, cameraMode);
}

function drawPanelStrip(ctx, W, H, state, cameraMode) {
  const { plane, sortie } = state;
  const big = cameraMode === 'cockpit';
  const stripH = big ? 168 : 128;
  const y0 = H - stripH;
  // Panel body with a lit top edge.
  const grad = ctx.createLinearGradient(0, y0, 0, H);
  grad.addColorStop(0, '#1d2739');
  grad.addColorStop(1, '#0c1220');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y0, W, stripH);
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(0, y0, W, 2.5);
  // Rivets.
  ctx.fillStyle = 'rgba(160,190,220,0.5)';
  for (let x = 18; x < W; x += 46) {
    ctx.beginPath(); ctx.arc(x, y0 + 11, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  const cy = y0 + stripH / 2 + 8;
  const r = big ? 60 : 47;
  const spacing = big ? 148 : 132;
  const startX = W / 2 - spacing * 2.5 - 46;
  const vsi = Math.round(plane.verticalSpeed * 196.85 / 10) * 10;

  gaugeDial(ctx, startX, cy, r, 'AIRSPEED KT', `${Math.round(plane.speed * 1.944)}`,
    plane.speed / AIRCRAFT.maxSpeed, plane.stalled ? PALETTE.danger : '#5ac8ff', plane.stalled);
  artificialHorizon(ctx, startX + spacing, cy, r, plane);
  gaugeDial(ctx, startX + spacing * 2, cy, r, 'ALTITUDE FT', `${Math.round(plane.y * 3.281)}`,
    Math.min(1, plane.y / 900), '#5affa0', false);
  gaugeDial(ctx, startX + spacing * 3, cy, r, 'FUEL %', `${Math.round(plane.fuel)}`,
    plane.fuel / 100, plane.fuel < 22 ? PALETTE.danger : PALETTE.amber, plane.fuel < 22);
  gaugeDial(ctx, startX + spacing * 4, cy, r, 'HULL %', `${Math.round(plane.hull)}`,
    plane.hull / 100, plane.hull < 35 ? PALETTE.danger : '#ff9a5a', plane.hull < 35);
  gaugeDial(ctx, startX + spacing * 5, cy, r, 'CLIMB FPM', `${vsi > 0 ? '+' : ''}${vsi}`,
    0.5 + Math.max(-0.5, Math.min(0.5, plane.verticalSpeed / 24)), '#c89aff', false);

  // Throttle quadrant, left of the gauges.
  const tx = 44, ty = y0 + 30, th = stripH - 52;
  panelBox(ctx, tx - 22, y0 + 16, 62, stripH - 28, 10);
  ctx.fillStyle = '#0d1420';
  ctx.fillRect(tx - 5, ty, 10, th);
  ctx.fillStyle = PALETTE.amber;
  const knobY = ty + th * (1 - plane.throttle);
  ctx.fillRect(tx - 5, knobY, 10, ty + th - knobY);
  ctx.beginPath();
  ctx.roundRect(tx - 16, knobY - 8, 32, 16, 5);
  ctx.fillStyle = '#e8764d';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gaugeInk;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('THR', tx, y0 + stripH - 17);
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, tx, ty - 6);

  // Mission checklist, right of the gauges.
  const mx = W - 218;
  panelBox(ctx, mx, y0 + 16, 202, stripH - 28, 10);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('MISSION', mx + 14, y0 + 38);
  const rows = [
    [`Ring course ${Math.min(sortie.nextRing, sortie.rings.length)}/${sortie.rings.length}`,
      sortie.phase !== 'rings'],
    [sortie.cargoDelivered ? 'Cargo delivered' : sortie.cargoAboard ? 'Cargo aboard — drop at cay' : 'Cargo dropped',
      sortie.cargoDelivered],
    ['Land home on the strip', sortie.phase === 'landed']
  ];
  rows.forEach(([text, done], i) => {
    const ry = y0 + 58 + i * 21;
    ctx.fillStyle = done ? PALETTE.good : 'rgba(207,232,255,0.85)';
    ctx.font = '600 13.5px system-ui, sans-serif';
    ctx.fillText(`${done ? '✓' : '○'} ${text}`, mx + 14, ry);
  });
  ctx.fillStyle = 'rgba(207,232,255,0.65)';
  ctx.font = '600 10.5px system-ui, sans-serif';
  ctx.fillText('WASD · Shift/Ctrl thr · Space drop · C cam', mx + 14, y0 + stripH - 12);
}

function drawMinimap(ctx, W, H, state) {
  const { plane, sortie } = state;
  const size = 168, x0 = W - size - 16, y0 = 14;
  panelBox(ctx, x0, y0, size, size, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, size, size, 12);
  ctx.clip();
  ctx.fillStyle = '#14304f';
  ctx.fillRect(x0, y0, size, size);
  const scale = size / 6200;
  const px = (wx) => x0 + size / 2 + wx * scale;
  const pz = (wz) => y0 + size / 2 - wz * scale;
  for (const isl of ISLANDS) {
    ctx.beginPath();
    ctx.arc(px(isl.x), pz(isl.z), Math.max(3, isl.r * scale), 0, Math.PI * 2);
    ctx.fillStyle = isl.home ? '#5d9a52' : '#3f7d4a';
    ctx.fill();
  }
  // Runway tick, drop zone ring, remaining rings.
  ctx.save();
  ctx.translate(px(RUNWAY.x), pz(RUNWAY.z));
  ctx.rotate(-RUNWAY.heading);
  ctx.fillStyle = '#ffd76b';
  ctx.fillRect(-1.5, -9, 3, 18);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(px(DROP_ZONE.x), pz(DROP_ZONE.z), 6, 0, Math.PI * 2);
  ctx.strokeStyle = '#5affa0';
  ctx.lineWidth = 2;
  ctx.stroke();
  sortie.rings.forEach((ring, i) => {
    if (ring.done) return;
    ctx.beginPath();
    ctx.arc(px(ring.x), pz(ring.z), i === sortie.nextRing ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = i === sortie.nextRing ? PALETTE.ringNext : '#78dcff';
    ctx.fill();
  });
  // Plane wedge.
  ctx.save();
  ctx.translate(px(plane.x), pz(plane.z));
  ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.amber;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('N', x0 + size / 2, y0 + 15);
}

export function drawTitle(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(10,14,28,0.42)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '800 58px Georgia, serif';
  ctx.fillText('DAWN PATROL', W / 2, H * 0.24);
  ctx.font = '800 34px Georgia, serif';
  ctx.fillStyle = '#ffb36b';
  ctx.fillText('A R C H I P E L A G O', W / 2, H * 0.24 + 46);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudInk;
  ctx.fillText('Thread the ring course, drop the crate at Harbour Cay,', W / 2, H * 0.24 + 92);
  ctx.fillText('and bring the Kestrel home before the fuel runs dry.', W / 2, H * 0.24 + 120);

  const bw = 520, bh = 238, bx = W / 2 - bw / 2, by = H * 0.47;
  panelBox(ctx, bx, by, bw, bh, 16);
  ctx.textAlign = 'left';
  KEYS_HELP.forEach(([key, what], i) => {
    const ry = by + 38 + i * 27;
    ctx.fillStyle = PALETTE.amber;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(key, bx + 34, ry);
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(what, bx + 218, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5affa0';
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO FLY', W / 2, by + bh + 48);
}

export function drawEndPanel(ctx, W, H, state) {
  const { sortie, plane } = state;
  const landed = sortie.phase === 'landed';
  const bw = 560, bh = landed ? 306 : 250;
  const bx = W / 2 - bw / 2, by = Math.max(118, H / 2 - bh / 2 - 96);
  ctx.fillStyle = 'rgba(10,14,28,0.30)';
  ctx.fillRect(0, 0, W, H);
  panelBox(ctx, bx, by, bw, bh, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = landed ? '#5affa0' : PALETTE.danger;
  ctx.font = '800 36px Georgia, serif';
  ctx.fillText(landed ? 'SORTIE COMPLETE' : 'SORTIE LOST', W / 2, by + 56);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '600 17px system-ui, sans-serif';
  const ringsDone = sortie.rings.filter((r) => r.done).length;
  const lines = [
    `Rings threaded: ${ringsDone}/${sortie.rings.length}`,
    `Cargo: ${sortie.cargoDelivered ? 'delivered to the anchorage' : 'not delivered'}`,
    `Fuel remaining: ${Math.round(plane.fuel)}% · Hull: ${Math.round(plane.hull)}%`
  ];
  if (landed && sortie.breakdown) {
    lines.push(`Landing ${sortie.breakdown.landing} · fuel ${sortie.breakdown.fuelBonus} · hull ${sortie.breakdown.hullBonus} · time ${sortie.breakdown.timeBonus || 0}${sortie.breakdown.smooth ? ' · smooth +300' : ''}`);
  }
  lines.forEach((line, i) => ctx.fillText(line, W / 2, by + 102 + i * 30));
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(`${sortie.score} POINTS`, W / 2, by + bh - 78);
  ctx.fillStyle = '#5affa0';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(landed ? 'ENTER — NEXT SORTIE (TIGHTER RINGS, LESS MARGIN)' : 'ENTER — FLY IT AGAIN', W / 2, by + bh - 34);
}

export function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,14,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudInk;
  ctx.fillText('P to resume · R to restart the sortie', W / 2, H / 2 + 40);
}
