// Emberwing HUD: compass tape, speed & altitude tapes, artificial horizon,
// mission card, chart minimap, fuel/hull bars, cockpit dashboard, title and
// debrief screens. Everything is drawn big and readable at a glance.
import { RINGS, TARGETS, RUNWAY, terrainHeight } from './world.js';

const INK = '#ffffff', GOLD = '#ffd34d', PANEL = 'rgba(10,18,48,0.72)';
function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
}
function text(ctx, s, x, y, size, col = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
const pad3 = n => String(Math.round(((n % 360) + 360) % 360)).padStart(3, '0');

export function drawHud(ctx, W, H, s) {
  ctx.clearRect(0, 0, W, H);
  if (s.phase === 'title') { title(ctx, W, H, s); return; }
  const f = s.flight, hdgDeg = f.hdg * 180 / Math.PI;
  const knots = Math.round(f.speed * 1.94), feet = Math.max(0, Math.round(f.pos[1] * 3.28));

  // mission card, top-left
  panel(ctx, 16, 14, 330, 104);
  text(ctx, 'EMBERWING · VOLCANO MAIL RUN', 32, 36, 16, GOLD);
  text(ctx, s.objective, 32, 62, 17);
  text(ctx, `Score ${s.score.toLocaleString()}   ${s.clock}   Wind ${Math.round(f.wind)} kt`, 32, 88, 15, '#cfe4ff', 'left', 600);
  for (let i = 0; i < RINGS.length; i++) {
    ctx.beginPath(); ctx.arc(42 + i * 30, 108 - 0, 0, 0, 0); // spacing anchor (dots below)
    ctx.beginPath(); ctx.arc(40 + i * 29, 104, 10, 0, Math.PI * 2);
    ctx.fillStyle = i < s.ringIdx ? '#3ddc74' : i === s.ringIdx ? GOLD : 'rgba(255,255,255,0.28)';
    ctx.fill(); text(ctx, String(i + 1), 40 + i * 29, 104.5, 11, '#12204a', 'center', 800);
  }

  // compass tape, top-centre
  const cw = 430, cx = W / 2 - cw / 2;
  panel(ctx, cx, 14, cw, 52, 12);
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx + 4, 16, cw - 8, 48, 10); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdgDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (deg - hdgDeg + ((deg - hdgDeg) > 180 ? -360 : (deg - hdgDeg) < -180 ? 360 : 0)) * 3.1;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(255,255,255,0.6)'; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 52); ctx.lineTo(x, major ? 38 : 45); ctx.stroke();
    if (major) text(ctx, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] || pad3(deg).slice(0, 2), x, 28, 16, deg === 0 ? GOLD : INK, 'center', 800);
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(W / 2 - 9, 14); ctx.lineTo(W / 2 + 9, 14); ctx.lineTo(W / 2, 27); ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill();
  text(ctx, `HDG ${pad3(hdgDeg)}°`, W / 2, 82, 17, INK, 'center', 800);

  // speed tape (left) and altitude tape (right): big numerals first
  tape(ctx, 16, H * 0.30, 'SPEED', knots, 'knots', f.throttle, `THR ${Math.round(f.throttle * 100)}%`);
  tape(ctx, W - 166, H * 0.30, 'ALTITUDE', feet.toLocaleString(), 'feet',
    Math.min(1, f.pos[1] / 700), `${f.vspeed >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(f.vspeed * 197))} fpm`);

  // fuel / hull bars bottom-left
  bar(ctx, 16, H - 78, 240, 'FUEL', f.fuel, f.fuel < 22 ? '#ff5a4d' : '#3ddc74');
  bar(ctx, 16, H - 44, 240, 'HULL', f.hull, f.hull < 40 ? '#ff5a4d' : '#4dc3ff');

  // artificial horizon + annunciators, bottom-centre (chase view)
  if (!s.cockpit) horizon(ctx, W / 2, H - 74, 52, f);
  annunciators(ctx, W / 2, H - 148, s);

  // chart minimap bottom-right
  minimap(ctx, W - 216, H - 216, 200, s);

  // objective marker: arrow + distance to the next ring / target / runway
  if (s.marker && s.phase === 'fly') {
    const [mx, my, dist, label] = s.marker;
    const x = Math.max(70, Math.min(W - 70, mx)), y = Math.max(120, Math.min(H - 190, my));
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(my - y, mx - x) + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 10); ctx.lineTo(-12, 10); ctx.closePath();
    ctx.fillStyle = GOLD; ctx.fill(); ctx.restore();
    panel(ctx, x - 86, y - 52, 172, 30, 9);
    text(ctx, `${label} · ${Math.round(dist)} m`, x, y - 36, 15, GOLD, 'center', 800);
  }

  // centre banner messages
  if (s.banner) {
    ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
    const w = Math.min(W - 80, ctx.measureText(s.banner).width + 64);
    panel(ctx, W / 2 - w / 2, 104, w, 52, 16);
    text(ctx, s.banner, W / 2, 131, 28, GOLD, 'center', 800);
  }
  if (f.stall && s.phase === 'fly') {
    panel(ctx, W / 2 - 130, 168, 260, 44, 12);
    text(ctx, '⚠ STALL — nose down!', W / 2, 191, 21, '#ff6b5e', 'center', 800);
  }

  if (s.cockpit && s.phase !== 'title') cockpit(ctx, W, H, s);
  if (s.phase === 'title') title(ctx, W, H, s);
  if (s.phase === 'debrief') debrief(ctx, W, H, s);
  if (s.paused) {
    ctx.fillStyle = 'rgba(8,10,34,0.55)'; ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 30, 54, GOLD, 'center', 800);
    text(ctx, 'P to resume · R to restart the sortie', W / 2, H / 2 + 22, 21, INK, 'center', 600);
  }
}

function tape(ctx, x, y, label, value, unit, frac, sub) {
  panel(ctx, x, y, 150, 168, 16);
  text(ctx, label, x + 75, y + 26, 15, '#9fc2ff', 'center', 800);
  text(ctx, String(value), x + 75, y + 72, 52, INK, 'center', 800);
  text(ctx, unit, x + 75, y + 108, 16, '#cfe4ff', 'center', 600);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.roundRect(x + 18, y + 126, 114, 10, 5); ctx.fill();
  ctx.fillStyle = '#4dc3ff'; ctx.beginPath(); ctx.roundRect(x + 18, y + 126, 114 * Math.max(0, Math.min(1, frac)), 10, 5); ctx.fill();
  text(ctx, sub, x + 75, y + 152, 15, GOLD, 'center', 800);
}
function bar(ctx, x, y, w, label, pct, col) {
  panel(ctx, x, y, w, 28, 9);
  text(ctx, label, x + 12, y + 15, 13, INK, 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.roundRect(x + 62, y + 8, w - 118, 12, 6); ctx.fill();
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x + 62, y + 8, (w - 118) * Math.max(0, pct) / 100, 12, 6); ctx.fill();
  text(ctx, `${Math.round(pct)}%`, x + w - 12, y + 15, 13, INK, 'right', 800);
}
function horizon(ctx, cx, cy, r, f) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(f.roll);
  const dy = f.pitch * r * 1.5;
  ctx.fillStyle = '#2e7fd9'; ctx.fillRect(-r * 1.6, -r * 1.6 + dy, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-r * 1.6, dy, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, dy - 1.5, r * 3.2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,211,77,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 30, cy);
  ctx.stroke();
  text(ctx, 'HORIZON', cx, cy + r + 13, 11, '#cfe4ff', 'center', 800);
}
function annunciators(ctx, cx, y, s) {
  const items = [
    ['STALL', s.flight.stall, '#ff5a4d'], ['GEAR', s.flight.gear, '#3ddc74'],
    ['RING', s.ringIdx < RINGS.length, GOLD], ['CARGO', s.cargoLeft > 0, '#4dc3ff'],
  ];
  items.forEach(([label, on, col], i) => {
    const x = cx - 132 + i * 68;
    panel(ctx, x, y, 60, 24, 7);
    text(ctx, label, x + 30, y + 13, 12, on ? col : 'rgba(255,255,255,0.35)', 'center', 800);
  });
}
function minimap(ctx, x, y, size, s) {
  panel(ctx, x, y, size, size, 14);
  text(ctx, 'CHART', x + 14, y + 18, 13, GOLD, 'left', 800);
  text(ctx, 'N ↑', x + size - 14, y + 18, 13, INK, 'right', 800);
  const map = (wx, wz) => [x + size / 2 + wx / 2400 * (size / 2 - 8), y + size / 2 + wz / 2400 * (size / 2 - 8)];
  // island blobs from the real heightfield
  for (let gz = -2200; gz <= 2200; gz += 200) for (let gx = -2200; gx <= 2200; gx += 200) {
    const h = terrainHeight(gx, gz); if (h < 0) continue;
    const [px, py] = map(gx, gz);
    ctx.fillStyle = h > 260 ? '#e8e2da' : h > 90 ? '#2c7a3c' : '#3f9e4d';
    ctx.beginPath(); ctx.arc(px, py, 9.5, 0, Math.PI * 2); ctx.fill();
  }
  const [rx, ry] = map(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#222'; ctx.fillRect(rx - 2, ry - 13, 4, 26);
  RINGS.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(px, py, i === s.ringIdx ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < s.ringIdx ? '#3ddc74' : i === s.ringIdx ? GOLD : '#ffffff'; ctx.fill();
  });
  TARGETS.forEach(t => {
    const [px, py] = map(t.x, t.z);
    ctx.strokeStyle = '#ff8a5e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke();
  });
  const [px, py] = map(s.flight.pos[0], s.flight.pos[2]);
  ctx.save(); ctx.translate(px, py); ctx.rotate(s.flight.hdg);
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.closePath();
  ctx.fillStyle = GOLD; ctx.fill(); ctx.strokeStyle = '#12204a'; ctx.stroke(); ctx.restore();
}
function cockpit(ctx, W, H, s) {
  const f = s.flight;
  // dashboard arc with five lit gauges
  ctx.beginPath();
  ctx.ellipse(W / 2, H + H * 0.34, W * 0.42, H * 0.52, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = 'rgba(12,16,34,0.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,77,0.7)'; ctx.lineWidth = 3; ctx.stroke();
  const gauges = [
    ['SPEED', Math.min(1, f.speed / 120)], ['ALTITUDE', Math.min(1, f.pos[1] / 800)],
    null, ['THROTTLE', f.throttle], ['FUEL', f.fuel / 100],
  ];
  gauges.forEach((g, i) => {
    const gx = W / 2 + (i - 2) * 148, gy = H - 86;
    if (!g) { horizon(ctx, gx, gy, 54, f); return; }
    ctx.beginPath(); ctx.arc(gx, gy, 54, 0, Math.PI * 2);
    ctx.fillStyle = '#0d1730'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI * 0.75 + k / 8 * Math.PI * 1.5;
      ctx.strokeStyle = k > 6 ? '#ff6b5e' : '#cfe4ff'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * 44, gy + Math.sin(a) * 44);
      ctx.lineTo(gx + Math.cos(a) * 50, gy + Math.sin(a) * 50); ctx.stroke();
    }
    const a = Math.PI * 0.75 + g[1] * Math.PI * 1.5;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * 42, gy + Math.sin(a) * 42); ctx.stroke();
    ctx.beginPath(); ctx.arc(gx, gy, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    text(ctx, g[0], gx, gy + 68, 12, '#cfe4ff', 'center', 800);
  });
  // canopy frame
  ctx.strokeStyle = 'rgba(10,14,30,0.85)'; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.moveTo(-10, H); ctx.quadraticCurveTo(W * 0.16, H * 0.3, W * 0.30, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W + 10, H); ctx.quadraticCurveTo(W * 0.84, H * 0.3, W * 0.70, -10); ctx.stroke();
}
function title(ctx, W, H, s) {
  ctx.fillStyle = 'rgba(10,8,38,0.34)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'EMBERWING', W / 2, H * 0.16, 92, GOLD, 'center', 800);
  text(ctx, 'VOLCANO MAIL RUN · sunset over the Ashen Isles', W / 2, H * 0.16 + 62, 24, INK, 'center', 700);
  const cards = [
    ['1 · RING TOUR', 'Thread 10 glowing rings', 'from harbour to crater crown'],
    ['2 · CARGO DROPS', 'Parachute 3 mail crates', 'onto the beach targets (B)'],
    ['3 · HOME LANDING', 'Bring her back to the strip', 'gentle, gear down, fuel left'],
  ];
  cards.forEach((c, i) => {
    const x = W / 2 - 480 + i * 330, y = H * 0.40;
    panel(ctx, x, y, 300, 128, 18);
    text(ctx, c[0], x + 150, y + 34, 22, GOLD, 'center', 800);
    text(ctx, c[1], x + 150, y + 70, 18, INK, 'center', 600);
    text(ctx, c[2], x + 150, y + 98, 18, '#cfe4ff', 'center', 600);
  });
  panel(ctx, W / 2 - 430, H * 0.40 + 156, 860, 96, 16);
  text(ctx, 'W/S throttle · ↑↓ pitch · ←→ / mouse bank · G gear · B drop cargo · C camera · P pause', W / 2, H * 0.40 + 188, 20, INK, 'center', 700);
  text(ctx, 'Watch fuel, hull and the stall — the volcano does not forgive.', W / 2, H * 0.40 + 222, 18, '#ffd9a0', 'center', 600);
  const pulse = 0.75 + 0.25 * Math.sin(s.time * 4);
  ctx.globalAlpha = pulse;
  text(ctx, '▶  PRESS ENTER TO FLY', W / 2, H * 0.40 + 302, 34, GOLD, 'center', 800);
  ctx.globalAlpha = 1;
}
function debrief(ctx, W, H, s) {
  ctx.fillStyle = 'rgba(10,8,38,0.52)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 340, H * 0.18, 680, 430, 22);
  text(ctx, s.debriefTitle, W / 2, H * 0.18 + 58, 44, GOLD, 'center', 800);
  text(ctx, s.debriefSub, W / 2, H * 0.18 + 104, 20, INK, 'center', 600);
  s.debriefRows.forEach((row, i) => {
    const y = H * 0.18 + 158 + i * 40;
    text(ctx, row[0], W / 2 - 280, y, 20, '#cfe4ff', 'left', 600);
    text(ctx, row[1], W / 2 + 280, y, 20, INK, 'right', 800);
  });
  text(ctx, `SCORE  ${s.score.toLocaleString()}`, W / 2, H * 0.18 + 372, 36, GOLD, 'center', 800);
  text(ctx, 'ENTER / R — fly the sortie again', W / 2, H * 0.18 + 412, 19, INK, 'center', 700);
}
