// Emberwing — Volcano Mail Run.
// One sunset sortie in three acts: thread ten sky-rings over a volcanic
// archipelago, parachute three mail crates onto beach targets, then bring
// the twin-prop home to the south strip before fuel or hull runs out.
import { Renderer, planeMatrix, forwardVec } from './render3d.js';
import { RINGS, RING_R, TARGETS, RUNWAY, terrainHeight } from './world.js';
import { newFlight, stepFlight, clamp } from './flight.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { drawHud } from './hud.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = new Renderer(glCanvas);
const input = new Input(glCanvas);
const sound = new Sound();

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');           // deterministic screenshot presets

const S = {
  phase: 'title', paused: false, time: 0, clockT: 0,
  flight: newFlight(), ringIdx: 0, score: 0, cargoLeft: 3, cargoHit: 0,
  crates: [], particles: [], banner: '', bannerT: 0, camera: 0, // 0 chase 1 cockpit 2 tower
  objective: 'Press ENTER — your mail plane waits on the strip',
  debriefTitle: '', debriefSub: '', debriefRows: [], propAngle: 0, warnT: 0,
};

function reset() {
  S.flight = newFlight(); S.ringIdx = 0; S.score = 0; S.cargoLeft = 3; S.cargoHit = 0;
  S.crates = []; S.particles = []; S.clockT = 0; S.paused = false;
  S.objective = 'Take off north — W for throttle, ↑ to climb';
  banner('South strip, sunset. Mail is loaded, Captain.');
}
function banner(msg, secs = 3.4) { S.banner = msg; S.bannerT = secs; }
function clock() {
  const t = Math.floor(S.clockT);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function objectiveNow() {
  const f = S.flight;
  if (!f.airborne && S.ringIdx === 0) return 'Take off north — W for throttle, ↑ to climb';
  if (S.ringIdx < RINGS.length) return `Ring ${S.ringIdx + 1} of ${RINGS.length} — ${RINGS[S.ringIdx].name}`;
  if (S.cargoLeft > 0) return `Drop mail (B) on a beach target — ${S.cargoLeft} aboard`;
  return 'Final approach — Home runway, gear down (G)';
}
function targetPoint() {
  if (S.ringIdx < RINGS.length) { const r = RINGS[S.ringIdx]; return [r.x, r.y, r.z, `${S.ringIdx + 1} · ${r.name}`]; }
  if (S.cargoLeft > 0) {
    let best = null, bd = 1e9;
    for (const t of TARGETS) {
      const d = Math.hypot(t.x - S.flight.pos[0], t.z - S.flight.pos[2]);
      if (d < bd) { bd = d; best = t; }
    }
    return [best.x, best.y + 30, best.z, best.name];
  }
  return [RUNWAY.x, 40, RUNWAY.z + 200, 'Home runway'];
}

function dropCargo() {
  if (S.cargoLeft <= 0 || !S.flight.airborne) { banner(S.cargoLeft <= 0 ? 'Cargo bay is empty.' : 'You are still on the ground!'); return; }
  S.cargoLeft--;
  const f = S.flight, fwd = forwardVec(f.hdg, f.pitch);
  S.crates.push({
    x: f.pos[0], y: f.pos[1] - 6, z: f.pos[2],
    vx: fwd[0] * f.speed * 0.55, vy: -2, vz: fwd[2] * f.speed * 0.55, landed: false,
  });
  sound.drop(); banner('Mail away! Watch the parachute…', 2.2);
}

function finish(crashed) {
  const f = S.flight;
  S.phase = 'debrief';
  const fuelBonus = Math.round(f.fuel) * 6, hullBonus = Math.round(f.hull) * 4;
  if (!crashed) { S.score += fuelBonus + hullBonus + 800; sound.fanfare(); }
  const grade = crashed ? '—' : S.score > 9000 ? 'S · Sky Legend' : S.score > 7000 ? 'A · Mail Ace'
    : S.score > 5000 ? 'B · Steady Hand' : S.score > 3000 ? 'C · Sunset Tourist' : 'D · Lucky to be home';
  S.debriefTitle = crashed ? '✈ DOWN IN THE ASHES' : '✈ DELIVERY COMPLETE';
  S.debriefSub = crashed ? 'The isles keep the mail tonight. The plane, less so.'
    : 'Every letter home before dark. The harbour lights are lit for you.';
  S.debriefRows = [
    ['Rings threaded', `${S.ringIdx} / ${RINGS.length}`],
    ['Crates on target', `${S.cargoHit} / 3`],
    ['Flight time', clock()],
    ['Fuel remaining', `${Math.round(f.fuel)}%`],
    ['Hull remaining', `${Math.round(f.hull)}%`],
    ['Pilot grade', grade],
  ];
}

function update(dt) {
  S.time += dt;
  if (S.bannerT > 0) { S.bannerT -= dt; if (S.bannerT <= 0) S.banner = ''; }
  if (input.take('KeyM')) { sound.muted = !sound.muted; banner(sound.muted ? 'Sound off' : 'Sound on', 1.4); }
  if (S.phase === 'title') {
    // slow orbit around the parked plane for the cover shot
    S.flight.pos = [0, 12, RUNWAY.z + 240]; S.flight.hdg = 0.5; S.flight.throttle = 0.25;
    S.propAngle += dt * 9;
    if (input.take('Enter') || input.take('Click')) { sound.start(); reset(); S.phase = 'fly'; }
    input.clearFrame(); return;
  }
  if (S.phase === 'debrief') {
    if (input.take('Enter') || input.take('KeyR') || input.take('Click')) { sound.start(); reset(); S.phase = 'fly'; }
    input.clearFrame(); return;
  }
  if (input.take('KeyP')) S.paused = !S.paused;
  if (input.take('KeyR')) { reset(); }
  if (S.paused) { input.clearFrame(); return; }
  S.clockT += dt;
  if (input.take('KeyC')) { S.camera = (S.camera + 1) % 3; banner(['Chase camera', 'Cockpit camera', 'Tower camera'][S.camera], 1.4); }
  if (input.take('KeyG')) { S.flight.gear = !S.flight.gear; banner(S.flight.gear ? 'Gear down' : 'Gear up — cleaner, faster', 1.4); }
  if (input.take('KeyB') || input.take('Space')) dropCargo();

  const f = S.flight;
  stepFlight(f, input, dt, S.time);
  S.propAngle += dt * (4 + f.throttle * 46);
  S.objective = objectiveNow();
  sound.engine(f.throttle, f.speed, true);
  if ((f.stall || f.fuel < 15) && S.time - S.warnT > 1.1) { S.warnT = S.time; sound.warn(); }

  // ring threading: pass within the hoop, centred shots pay more
  if (S.ringIdx < RINGS.length) {
    const r = RINGS[S.ringIdx];
    const d = Math.hypot(f.pos[0] - r.x, f.pos[1] - r.y, f.pos[2] - r.z);
    if (d < RING_R * 0.92) {
      const centred = d < RING_R * 0.38;
      S.score += centred ? 650 : 420;
      S.ringIdx++; sound.ring();
      banner(centred ? `🎯 Dead centre — ${r.name}! +650` : `⭕ ${r.name} threaded! +420`);
      burst(r.x, r.y, r.z, [1, 0.8, 0.25], 26);
      if (S.ringIdx === RINGS.length) setTimeout(() => banner('All rings! Now drop the mail — B over a beach target.'), 3600);
    }
  }
  // crates fall under parachute, drift with the wind, score on the target
  for (const c of S.crates) {
    if (c.landed) continue;
    c.vy = Math.max(c.vy - dt * 22, -13);
    c.vx += (f.wind * 0.5 - c.vx) * dt * 0.5; c.vz += (0 - c.vz) * dt * 0.5;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const gy = Math.max(terrainHeight(c.x, c.z), 1) + 3;
    if (c.y <= gy) {
      c.y = gy; c.landed = true;
      let best = 1e9, name = '';
      for (const t of TARGETS) { const d = Math.hypot(c.x - t.x, c.z - t.z); if (d < best) { best = d; name = t.name; } }
      if (best < 55) { S.cargoHit++; S.score += best < 22 ? 900 : 600; sound.thud(true); banner(`📦 Mail delivered to ${name}! +${best < 22 ? 900 : 600}`); burst(c.x, c.y + 8, c.z, [0.4, 1, 0.55], 22); }
      else { sound.thud(false); banner(`📦 Crate down ${Math.round(best)} m from ${name} — the goats will fetch it.`); }
    }
  }
  // exhaust puffs + wingtip vapour at speed
  if (f.airborne && Math.random() < 0.75) {
    const back = forwardVec(f.hdg, f.pitch);
    S.particles.push({
      x: f.pos[0] - back[0] * 14, y: f.pos[1] - back[1] * 14 - 1, z: f.pos[2] - back[2] * 14,
      s: 1.4 + Math.random() * 1.8, col: f.speed > 85 ? [1, 1, 1] : [0.75, 0.72, 0.78], life: 0.9,
    });
  }
  S.particles = S.particles.filter(p => (p.life -= dt) > 0);
  if (f.crashed) { burst(f.pos[0], f.pos[1] + 6, f.pos[2], [1, 0.45, 0.1], 60); finish(true); }
  else if (f.landed && S.ringIdx >= 4) finish(false);
  else if (f.landed) { banner('Down safely — but the mail run is not done. W to roll again!'); f.landed = false; }
  input.clearFrame();
}
function burst(x, y, z, col, n) {
  for (let i = 0; i < n; i++) S.particles.push({
    x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, z: z + (Math.random() - 0.5) * 30,
    s: 1.6 + Math.random() * 2.4, col, life: 1.4,
  });
}

function cameraFor() {
  const f = S.flight, fwd = forwardVec(f.hdg, f.pitch);
  if (S.phase === 'title') {
    const a = 0.85 + Math.sin(S.time * 0.07) * 0.25;
    return { cam: [f.pos[0] + Math.sin(a) * 74, f.pos[1] + 26, f.pos[2] - Math.cos(a) * 74],
             look: [f.pos[0], f.pos[1] + 4, f.pos[2] - 30], hdg: f.hdg + a };
  }
  if (S.camera === 1) { // cockpit: pilot eye, nose + props in frame
    const eye = [f.pos[0] + fwd[0] * 7, f.pos[1] + 5.2, f.pos[2] + fwd[2] * 7];
    return { cam: eye, look: [eye[0] + fwd[0] * 120, eye[1] + fwd[1] * 120 - 4, eye[2] + fwd[2] * 120], hdg: f.hdg };
  }
  if (S.camera === 2) { // tower: watch from the harbour
    return { cam: [330, 150, 980], look: f.pos, hdg: Math.atan2(f.pos[0] - 330, -(f.pos[2] - 980)) };
  }
  // chase: behind, above, slightly offset so the plane sits big in frame
  const back = 52, up = 15;
  const cam = [f.pos[0] - fwd[0] * back + Math.cos(f.hdg) * 7,
               f.pos[1] - fwd[1] * back + up,
               f.pos[2] - fwd[2] * back + Math.sin(f.hdg) * 7];
  const look = [f.pos[0] + fwd[0] * 90, f.pos[1] + fwd[1] * 90 + 2, f.pos[2] + fwd[2] * 90];
  return { cam, look, hdg: f.hdg };
}

// project the objective into screen space for the HUD marker
function markerFor(camInfo, W, H) {
  const [tx, ty, tz, label] = targetPoint();
  const f = S.flight;
  const dist = Math.hypot(tx - f.pos[0], ty - f.pos[1], tz - f.pos[2]);
  const dx = tx - camInfo.cam[0], dy = ty - camInfo.cam[1], dz = tz - camInfo.cam[2];
  const fx = camInfo.look[0] - camInfo.cam[0], fy = camInfo.look[1] - camInfo.cam[1], fz = camInfo.look[2] - camInfo.cam[2];
  const fl = Math.hypot(fx, fy, fz), fwd = [fx / fl, fy / fl, fz / fl];
  const rx = fwd[2] * 0 - 0, rz = 0; // right = fwd × up, simplified below
  const right = [ -fwd[2], 0, fwd[0] ];
  const rl = Math.hypot(right[0], right[2]) || 1; right[0] /= rl; right[2] /= rl;
  const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
  const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
  const cxp = dx * right[0] + dy * right[1] + dz * right[2];
  const cyp = dx * up[0] + dy * up[1] + dz * up[2];
  const focal = (H / 2) / Math.tan(0.56);
  if (cz < 8) return [W / 2 + (cxp >= 0 ? 1 : -1) * W * 0.42, H * 0.42, dist, label];
  return [W / 2 + cxp / cz * focal, H / 2 - cyp / cz * focal, dist, label];
}

function frame() {
  const W = innerWidth, H = innerHeight;
  if (hudCanvas.width !== W || hudCanvas.height !== H) { hudCanvas.width = W; hudCanvas.height = H; }
  const camInfo = cameraFor();
  const f = S.flight;
  renderer.draw({
    cam: camInfo.cam, look: camInfo.look, camHdg: camInfo.hdg, time: S.time,
    ringIdx: S.ringIdx, crates: S.crates, particles: S.particles,
    planeMat: planeMatrix(f.pos, f.hdg, f.pitch, f.roll),
    propAngle: S.propAngle, gear: f.gear, cockpit: S.camera === 1 && S.phase === 'fly',
  });
  drawHud(hudCtx, W, H, {
    flight: f, phase: S.phase, paused: S.paused, time: S.time, clock: clock(),
    ringIdx: S.ringIdx, score: S.score, cargoLeft: S.cargoLeft,
    objective: S.objective, banner: S.banner, cockpit: S.camera === 1,
    marker: markerFor(camInfo, W, H),
    debriefTitle: S.debriefTitle, debriefSub: S.debriefSub, debriefRows: S.debriefRows,
  });
}

// ---- deterministic screenshot presets: real game states, frozen mid-action ----
function applyShot(name) {
  const f = S.flight;
  S.phase = 'fly'; S.time = 42;
  if (name === 'cover') {          // chase view, big plane, ring + volcano ahead
    Object.assign(f, { pos: [-295, 192, 255], hdg: -0.56, pitch: 0.10, roll: -0.30, speed: 74, throttle: 0.78, fuel: 86, hull: 100, gear: false, airborne: true, vspeed: 6, wind: 8 });
    S.ringIdx = 1; S.score = 650; S.clockT = 74; S.camera = 0;
    S.banner = 'Palm Bend ahead — thread the ring!';
  } else if (name === 'cockpit') { // final approach over the harbour
    Object.assign(f, { pos: [6, 132, 1900], hdg: 0.02, pitch: -0.07, roll: 0.05, speed: 52, throttle: 0.34, fuel: 41, hull: 92, gear: true, airborne: true, vspeed: -4, wind: 7 });
    S.ringIdx = 10; S.cargoLeft = 0; S.cargoHit = 3; S.score = 8120; S.clockT = 386; S.camera = 1;
    S.banner = 'Final approach — Home runway ahead';
  } else if (name === 'crater') {  // high over the crater crown ring
    Object.assign(f, { pos: [-330, 505, -300], hdg: 0.44, pitch: 0.06, roll: -0.38, speed: 82, throttle: 0.88, fuel: 64, hull: 100, gear: false, airborne: true, vspeed: 5, wind: 11 });
    S.ringIdx = 3; S.score = 1950; S.clockT = 168; S.camera = 0;
    S.banner = 'Crater Crown — mind the ash!';
  } else if (name === 'title') {
    S.phase = 'title'; S.time = 42;
  }
  S.objective = objectiveNow();
  if (name === 'title') S.objective = 'Press ENTER — your mail plane waits on the strip';
}

if (SHOT) {
  applyShot(SHOT);
  frame();
  // render a few frames so layout/fonts settle, then hold still for the camera
  let n = 0; const iv = setInterval(() => { frame(); if (++n > 8) clearInterval(iv); }, 90);
} else {
  let last = performance.now();
  const loop = now => {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    update(dt); frame();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
