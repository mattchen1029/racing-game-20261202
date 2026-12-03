// Copperhead Circuit: car physics. One arcade model for the player and the
// rivals alike — accelerate, brake, steer, drift — with grass slowing a car
// that runs wide and a little slide when the handbrake is held.
import { PHYSICS, clamp, angleDelta } from './config.js';
import { nearestOnTrack } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

/** A car on the circuit. `def` is one entry of CARS in config.js. */
export class Car {
  constructor(def, name, isPlayer) {
    this.def = def;
    this.name = name;
    this.isPlayer = isPlayer;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.drifting = false;
    this.offTrack = false;
    this.skid = 0;
    this.nearIndex = 0;
    this.along = 0;
    this.lateral = 0;
    this.lap = 1;
    this.progress = 0;
    this.finished = false;
    this.finishTime = null;
    this.lastLapTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.checkpoint = false;
    this.lapFlash = 0;
  }

  placeAt(point, lateral, angle, along = 0) {
    const nx = Math.cos(angle + Math.PI / 2);
    const ny = Math.sin(angle + Math.PI / 2);
    this.x = point.x + nx * lateral;
    this.y = point.y + ny * lateral;
    this.angle = angle;
    this.speed = 0;
    this.nearIndex = 0;
    this.along = along;
    this.lateral = lateral;
    this.lap = 1;
    this.progress = 0;
    this.finished = false;
    this.finishTime = null;
    this.checkpoint = false;
  }

  /**
   * Step the car one frame. `input` is { throttle 0..1, brake 0..1,
   * steer -1..1, drift } and `track` the built circuit.
   */
  update(dt, input, track) {
    const def = this.def;
    const near = nearestOnTrack(track, this.x, this.y, this.nearIndex);
    this.nearIndex = near.index;
    this.along = near.along;
    this.lateral = near.lateral;
    this.offTrack = Math.abs(near.lateral) > track.width / 2 - 2;

    const grip = this.offTrack ? PHYSICS.offTrackGrip : 1;
    const top = this.offTrack ? Math.min(def.topSpeed, PHYSICS.grassSlow + 60) : def.topSpeed;

    if (input.throttle > 0) {
      this.speed += def.accel * input.throttle * dt * (this.offTrack ? PHYSICS.offTrackDrag : 1);
    }
    if (input.brake > 0) {
      this.speed -= def.brake * input.brake * dt;
      if (this.speed < 0) this.speed = Math.max(this.speed, -PHYSICS.reverseSpeed * 0.6);
    }
    // Rolling drag, stronger off the asphalt.
    this.speed -= this.speed * (this.offTrack ? 0.55 : 0.12) * dt;
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);
    if (this.speed < -PHYSICS.reverseSpeed) this.speed = -PHYSICS.reverseSpeed;
    if (Math.abs(this.speed) < 2 && input.throttle === 0 && input.brake === 0) this.speed = 0;

    const speedFactor = clamp(Math.abs(this.speed) / 160, 0, 1);
    const steerAuthority = (1 - PHYSICS.steerAtSpeed * speedFactor) * def.turn;
    this.drifting = Boolean(input.drift) && Math.abs(this.speed) > 90;
    const turnRate = steerAuthority * (this.drifting ? PHYSICS.driftTurn * def.drift : 1);
    this.angle += input.steer * turnRate * dt * Math.sign(this.speed || 1);

    // The car slides a little sideways while drifting; otherwise it follows
    // its nose. Skid marks and smoke read off `skid`.
    const slide = this.drifting ? 0.35 : 0.92;
    const forwardX = Math.cos(this.angle);
    const forwardY = Math.sin(this.angle);
    const vx = forwardX * this.speed;
    const vy = forwardY * this.speed;
    this.vx = vx;
    this.vy = vy;
    const driftX = -forwardY;
    const driftY = forwardX;
    const latVel = (this.prevVx ?? vx) * driftX + (this.prevVy ?? vy) * driftY;
    this.prevVx = vx;
    this.prevVy = vy;
    this.x += (vx + driftX * latVel * (1 - slide) * 0.4) * dt;
    this.y += (vy + driftY * latVel * (1 - slide) * 0.4) * dt;
    this.skid = this.drifting && Math.abs(this.speed) > 120 ? 1 : Math.max(0, this.skid - dt * 4);
  }

  /** Push two overlapping cars apart so the field cannot stack up. */
  static separate(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = 30;
    if (d === 0 || d >= min) return;
    const push = ((min - d) / 2) * PHYSICS.collisionPush * 0.016;
    const nx = dx / d;
    const ny = dy / d;
    a.x -= nx * push;
    a.y -= ny * push;
    b.x += nx * push;
    b.y += ny * push;
    const swap = (a.speed + b.speed) / 2;
    a.speed = a.speed * 0.92 + swap * 0.08;
    b.speed = b.speed * 0.92 + swap * 0.08;
  }
}

/**
 * Race progress: total distance covered around the loop, counting laps, with a
 * mid-track checkpoint so reversing over the line cannot fake a lap.
 * Returns 'lap' when a lap completes, 'finish' on the final lap, else null.
 */
export function advanceLap(car, track, raceTime) {
  const total = track.total;
  if (car.lastAlong === undefined) car.lastAlong = car.along;
  let delta = car.along - car.lastAlong;
  if (delta < -total / 2) delta += total;
  if (delta > total / 2) delta -= total;
  car.lastAlong = car.along;
  car.progress += delta;
  // A lap is banked only after the car passed the far side of the circuit.
  const inLap = car.progress % total;
  if (inLap > total * 0.4 && inLap < total * 0.9) car.checkpoint = true;
  const completed = Math.floor(car.progress / total);
  if (completed >= car.lap && car.checkpoint) {
    car.checkpoint = false;
    const lapTime = raceTime - car.lapStart;
    car.lastLapTime = lapTime;
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = raceTime;
    car.lap = completed + 1;
    car.lapFlash = 1;
    if (car.lap > 3) {
      car.finished = true;
      car.finishTime = raceTime;
      return 'finish';
    }
    return 'lap';
  }
  return null;
}

/** Rank the cars: finished first (by time), then by lap, then by progress. */
export function rankCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (a.lap !== b.lap) return b.lap - a.lap;
    return b.progress - a.progress;
  });
}

export { angleDelta };
