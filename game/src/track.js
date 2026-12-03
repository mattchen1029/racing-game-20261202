// Copperhead Circuit: the track itself. A closed Catmull-Rom spline through the
// control points is sampled into a dense centreline; every car, the AI and the
// lap logic all measure progress along that one line.
import { TRACK_POINTS, TRACK_WIDTH, clamp } from './config.js';

const SAMPLE_STEP = 4;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points with heading, curvature and distance. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  const count = samples.length;
  const points = samples.map(([x, y], i) => {
    const next = samples[(i + 1) % count];
    const prev = samples[(i - 1 + count) % count];
    const heading = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    return { x, y, heading, dist: 0, curvature: 0 };
  });
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total;
    total += d;
  }
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 2 + count) % count];
    const b = points[(i + 2) % count];
    let dh = b.heading - a.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const arc = Math.max(1, points[(i + 2) % count].dist - a.dist);
    points[i].curvature = dh / arc;
  }
  return { points, total, width: TRACK_WIDTH };
}

/** Point on the centreline at `distance` along the loop (wraps). */
export function pointAt(track, distance) {
  const d = ((distance % track.total) + track.total) % track.total;
  const pts = track.points;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % pts.length];
  const span = (b.dist - a.dist + track.total) % track.total || 1;
  const t = clamp((d - a.dist) / span, 0, 1);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    heading: a.heading + shortAngle(a.heading, b.heading) * t,
    curvature: a.curvature,
  };
}

function shortAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Nearest centreline sample to (x, y). `hint` is the last known index, so the
 * search walks outwards from there instead of scanning the whole loop.
 * Returns { index, dist, lateral, along } where lateral is signed distance
 * from the centreline (positive = left of travel) and along is distance
 * along the loop.
 */
export function nearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  const count = pts.length;
  const start = ((hint | 0) % count + count) % count;
  let best = start;
  let bestD = Infinity;
  // Walk both ways from the hint until the distance has grown twice in a row;
  // the loop is long, the car moves little per frame, so this stays cheap.
  for (const dir of [1, -1]) {
    let grown = 0;
    let prevD = Infinity;
    for (let step = 0; step < count; step += 1) {
      const i = (start + dir * step + count * 2) % count;
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
      if (d > prevD) {
        grown += 1;
        if (grown >= 3 && step > 8) break;
      } else grown = 0;
      prevD = d;
    }
  }
  const p = pts[best];
  const nx = Math.cos(p.heading + Math.PI / 2);
  const ny = Math.sin(p.heading + Math.PI / 2);
  const lateral = (x - p.x) * nx + (y - p.y) * ny;
  return { index: best, dist: Math.sqrt(bestD), lateral, along: p.dist };
}

/** True when (x, y) is on the asphalt (inside half the track width). */
export function onTrack(track, x, y, hint) {
  const near = nearestOnTrack(track, x, y, hint);
  return { on: Math.abs(near.lateral) < track.width / 2 - 4, near };
}
