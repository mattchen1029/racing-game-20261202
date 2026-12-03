// Copperhead Circuit: the rival drivers. Each one chases a point ahead on the
// racing line, brakes for corners it can see coming, and eases off or pushes
// a little depending on how far ahead of the player it is — the field stays
// close for a whole race instead of spreading out.
import { clamp, angleDelta } from './config.js';
import { pointAt } from './track.js';

/** Steering, throttle and brake for one rival this frame. */
export function aiDrive(car, track, rivals, player, dt) {
  void dt;
  const lookAhead = 90 + Math.abs(car.speed) * 0.55;
  const target = pointAt(track, car.along + lookAhead);
  // Each rival holds its own lane so the pack does not drive single file.
  const lane = car.aiLane ?? 0;
  const nx = Math.cos(target.heading + Math.PI / 2);
  const ny = Math.sin(target.heading + Math.PI / 2);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDelta(car.angle, wantAngle) * 2.2, -1, 1);

  // Brake for the corner ahead: the sharper the bend, the slower the entry.
  const ahead = pointAt(track, car.along + 220 + Math.abs(car.speed) * 0.5);
  const corner = Math.abs(ahead.curvature);
  let cornerSpeed = 360;
  if (corner > 0.0012) cornerSpeed = 235;
  if (corner > 0.0022) cornerSpeed = 185;
  if (corner > 0.0035) cornerSpeed = 145;

  // Rubber band: a rival far ahead of the player lifts, one behind pushes.
  // (The screenshot autopilot drives the player with this same function, so
  // a car with no skill set drives like a strong rival.)
  const skill = car.aiSkill ?? 0.92;
  let targetSpeed = cornerSpeed * (0.86 + skill * 0.16);
  if (player && !player.finished) {
    const gap = player.progress - car.progress;
    if (gap > 500) targetSpeed *= 1.12;
    else if (gap < -500) targetSpeed *= 0.9;
  }
  // Don't ram the car ahead: lift when closing fast on a slower car.
  for (const other of rivals) {
    if (other === car || other.finished) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 55 && other.speed < car.speed) targetSpeed = Math.min(targetSpeed, other.speed * 0.98);
  }

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 12 ? 1 : 0;
  return { throttle, brake, steer, drift: false };
}

/** Simple autopilot used by the screenshot scenes: drive the racing line. */
export function autopilotDrive(car, track) {
  return aiDrive(car, track, [], null, 0);
}
