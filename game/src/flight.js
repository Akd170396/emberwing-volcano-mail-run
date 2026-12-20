// Emberwing flight model: throttle/turn discipline, stall, wind gusts,
// fuel burn, hull damage, ground handling and landing judgement.
import { terrainHeight, RUNWAY } from './world.js';
import { forwardVec } from './render3d.js';

export function newFlight() {
  return {
    pos: [0, 12, RUNWAY.z + 240], hdg: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, fuel: 100, hull: 100, gear: true,
    airborne: false, crashed: false, landed: false, stall: false,
    vspeed: 0, wind: 0, gustPhase: 0, airtime: 0,
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function stepFlight(f, input, dt, time) {
  if (f.crashed || f.landed) return;
  f.gustPhase += dt;
  f.wind = 6 + 5 * Math.sin(time * 0.13) + 3 * Math.sin(f.gustPhase * 0.9);
  const groundY = Math.max(terrainHeight(f.pos[0], f.pos[2]), 2) + 6;
  const onGround = f.pos[1] <= groundY + 0.6 && f.pitch <= 0.06;

  // throttle: W/S or Shift/Ctrl, mouse wheel trims it too
  if (input.throttleUp) f.throttle = clamp(f.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) f.throttle = clamp(f.throttle - dt * 0.7, 0, 1);
  if (input.wheel) { f.throttle = clamp(f.throttle + input.wheel, 0, 1); input.wheel = 0; }
  f.fuel = Math.max(0, f.fuel - dt * (0.35 + f.throttle * 1.5));
  const power = f.fuel > 0 ? f.throttle : 0;

  // pitch & roll answer at every speed, softer when slow (feel, not twitch)
  const authority = clamp(f.speed / 55, 0.25, 1);
  const pitchIn = (input.pitchUp ? 1 : 0) - (input.pitchDown ? 1 : 0) + input.mousePitch;
  const rollIn = (input.rollRight ? 1 : 0) - (input.rollLeft ? 1 : 0) + input.mouseRoll;
  if (!onGround || f.speed > 34) f.pitch = clamp(f.pitch + pitchIn * dt * 0.85 * authority, -0.62, 0.58);
  else f.pitch = clamp(f.pitch + pitchIn * dt * 0.5, 0, 0.30);
  f.roll += ((-rollIn * 0.95) - f.roll) * Math.min(1, dt * 4.2); // bank right = right wing down
  if (Math.abs(rollIn) < 0.05) f.roll += (0 - f.roll) * Math.min(1, dt * 1.6);

  // coordinated turn from bank; rudder A/D at low speed on the ground
  if (onGround && f.speed < 30) f.hdg += rollIn * dt * 0.55;
  else f.hdg += -f.roll * dt * clamp(f.speed / 60, 0.3, 1.15) * 0.62;
  f.hdg = ((f.hdg % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

  // energy: thrust vs drag vs gravity along the flight path
  const drag = 0.0016 * f.speed * f.speed + (f.gear ? 2.2 : 0);
  f.speed = clamp(f.speed + (power * 46 - drag - Math.sin(f.pitch) * 34) * dt, 0, 128);
  f.stall = f.airborne && f.speed < 34 && f.pos[1] > groundY + 4;
  if (f.stall) f.pitch = clamp(f.pitch - dt * 0.9, -0.62, 0.58);

  const fwd = forwardVec(f.hdg, f.pitch);
  const liftSink = f.airborne ? clamp((46 - f.speed) * 0.16, 0, 7) : 0;
  f.vspeed = fwd[1] * f.speed - liftSink;
  f.pos[0] += (fwd[0] * f.speed + f.wind * 0.35) * dt;
  f.pos[2] += fwd[2] * f.speed * dt;
  f.pos[1] += f.vspeed * dt;
  f.pos[0] = clamp(f.pos[0], -2400, 2400);
  f.pos[2] = clamp(f.pos[2], -2400, 2400);
  f.pos[1] = Math.min(f.pos[1], 1050);

  if (f.pos[1] <= groundY) {
    const onRunway = Math.abs(f.pos[0] - RUNWAY.x) < RUNWAY.wid / 2 + 6 &&
      Math.abs(f.pos[2] - RUNWAY.z) < RUNWAY.len / 2;
    const gentle = f.vspeed > -9 && Math.abs(f.roll) < 0.35;
    if (f.airborne && (!gentle || f.speed > 78)) {
      f.hull = Math.max(0, f.hull - (f.vspeed < -16 || f.speed > 95 ? 100 : 34));
      if (f.hull <= 0) { f.crashed = true; f.pos[1] = groundY; return; }
    }
    f.pos[1] = groundY;
    if (f.airborne && onRunway && f.speed < 62 && gentle) { f.landed = true; }
    if (!onRunway && f.speed > 26 && terrainHeight(f.pos[0], f.pos[2]) > 3) f.hull = Math.max(0, f.hull - dt * 9);
    f.airborne = false;
    if (f.speed > 40 && f.pitch > 0.10) { f.airborne = true; f.pos[1] = groundY + 1; }
  } else if (f.pos[1] > groundY + 3) {
    f.airborne = true; f.airtime += dt;
  }
  if (f.hull <= 0) f.crashed = true;
}
export { clamp };
