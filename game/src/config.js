// Copperhead Circuit: configuration — track shape, cars, race rules, tuning.
// Every number here is original to this game; the track is a closed loop drawn
// from these control points, so the circuit's shape comes from this one list.
export const VIEW = { width: 1280, height: 720 };

export const LAPS = 3;
export const TRACK_WIDTH = 104;
export const START_HEADING = -Math.PI / 2;

// Control points of the circuit centreline, in world coordinates. The loop runs
// clockwise: a long start straight, a tight right hairpin, a sweeping left
// esses section, a fast banked right, then a twisty infield back to the line.
export const TRACK_POINTS = [
  [640, 240],
  [980, 230],
  [1240, 300],
  [1380, 470],
  [1330, 700],
  [1120, 830],
  [900, 780],
  [830, 620],
  [640, 560],
  [470, 640],
  [330, 830],
  [180, 760],
  [120, 540],
  [220, 340],
  [420, 250],
];

export const WORLD = { width: 1520, height: 1080 };

// Three cars to pick from. They really do drive differently: the Falcon is
// fastest on the straight but slides wide, the Boulder grips and forgives,
// the Vortex sits in the middle.
export const CARS = [
  {
    id: 'vortex',
    name: 'VORTEX GT',
    color: '#e63b2e',
    accent: '#ffd23e',
    topSpeed: 335,
    accel: 235,
    brake: 420,
    grip: 3.4,
    turn: 2.9,
    drift: 1.0,
    blurb: 'Balanced all-rounder',
  },
  {
    id: 'falcon',
    name: 'FALCON S',
    color: '#f2a007',
    accent: '#22242a',
    topSpeed: 375,
    accel: 260,
    brake: 400,
    grip: 2.7,
    turn: 3.2,
    drift: 1.25,
    blurb: 'Fastest, slides wide',
  },
  {
    id: 'boulder',
    name: 'BOULDER 4x4',
    color: '#2e7fd6',
    accent: '#e8f2ff',
    topSpeed: 305,
    accel: 215,
    brake: 460,
    grip: 4.3,
    turn: 2.5,
    drift: 0.8,
    blurb: 'Grips, forgives mistakes',
  },
];

// Rival drivers: name, car index, skill (0..1, higher is faster and braver).
export const RIVALS = [
  { name: 'MARA', car: 1, skill: 0.94 },
  { name: 'JUNO', car: 2, skill: 0.88 },
  { name: 'PIKE', car: 0, skill: 0.82 },
];

export const PHYSICS = {
  offTrackGrip: 0.45,
  offTrackDrag: 0.55,
  grassSlow: 150,
  reverseSpeed: 120,
  steerAtSpeed: 0.55,
  driftGrip: 0.45,
  driftTurn: 1.55,
  collisionPush: 60,
};

// Countdown lights, in seconds.
export const COUNTDOWN = { lights: 3, hold: 0.6 };

// Deterministic random numbers (mulberry32) so a screenshot seed always
// renders the same frame.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest signed angle from `from` to `to`, in (-PI, PI].
export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function kmh(speedPx) {
  return Math.round(speedPx * 0.9);
}
