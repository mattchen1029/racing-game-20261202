// Copperhead Circuit: everything on screen. A fixed north-up camera follows
// the player, the world is drawn in layers (grass, asphalt, curbs, scenery,
// skid marks, cars, particles), and the HUD — lap, speed, position, minimap —
// sits on top in screen space, off the road.
import { VIEW, CARS, LAPS, formatTime, kmh, clamp, mulberry32 } from './config.js';
import { nearestOnTrack } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';

const ZOOM = 0.78;

/** Scenery placed once per race from a seed: trees, tyre stacks, a grandstand. */
export function makeDecorations(track, seed) {
  const random = mulberry32(seed);
  const trees = [];
  const tires = [];
  let guard = 0;
  while (trees.length < 46 && guard < 600) {
    guard += 1;
    const x = 40 + random() * 1440;
    const y = 40 + random() * 1000;
    const near = nearestOnTrack(track, x, y, 0);
    if (near.dist < track.width / 2 + 46) continue;
    trees.push({ x, y, r: 13 + random() * 12, shade: random() });
  }
  guard = 0;
  while (tires.length < 14 && guard < 400) {
    guard += 1;
    const x = 60 + random() * 1400;
    const y = 60 + random() * 960;
    const near = nearestOnTrack(track, x, y, 0);
    if (near.dist < track.width / 2 + 26 || near.dist > track.width / 2 + 120) continue;
    tires.push({ x, y, rot: random() * Math.PI });
  }
  return { trees, tires, stands: [{ x: 640, y: 150 }] };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTrack(ctx, game) {
  const { track } = game;
  const pts = track.points;
  // Grass.
  ctx.fillStyle = '#3d7a34';
  ctx.fillRect(-80, -80, 1680, 1240);
  // Mown stripes, faint, so the grass is not flat.
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 1080; y += 120) ctx.fillRect(0, y, 1520, 60);
  // Asphalt: one thick stroke of the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = '#33363d';
  ctx.lineWidth = track.width;
  ctx.stroke();
  ctx.strokeStyle = '#3a3d45';
  ctx.lineWidth = track.width - 14;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Red/white curbs on the corners: short dashes hugging the inside edge
  // where the curvature is high.
  for (let i = 0; i < pts.length; i += 6) {
    const p = pts[i];
    if (Math.abs(p.curvature) < 0.0016) continue;
    const side = p.curvature > 0 ? 1 : -1;
    const nx = Math.cos(p.heading + (Math.PI / 2) * side);
    const ny = Math.sin(p.heading + (Math.PI / 2) * side);
    ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#d33a2c' : '#f5f5f5';
    ctx.fillRect(p.x + nx * (track.width / 2 - 2) - 5, p.y + ny * (track.width / 2 - 2) - 5, 10, 10);
  }
  // Start/finish: a checkered band across the line.
  const start = pts[0];
  const nx = Math.cos(start.heading + Math.PI / 2);
  const ny = Math.sin(start.heading + Math.PI / 2);
  for (let row = -2; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const dark = (row + col) % 2 === 0;
      ctx.fillStyle = dark ? '#111' : '#fff';
      const ox = nx * (col * 13 - track.width / 2);
      const oy = ny * (col * 13 - track.width / 2);
      const fx = Math.cos(start.heading) * row * 6;
      const fy = Math.sin(start.heading) * row * 6;
      ctx.fillRect(start.x + ox + fx - 6, start.y + oy + fy - 3, 13, 6);
    }
  }
}

function drawDecorations(ctx, game) {
  const { trees, tires, stands } = game.decorations;
  for (const t of tires) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.rot);
    ctx.fillStyle = '#1d1f24';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const tree of trees) {
    ctx.fillStyle = tree.shade > 0.5 ? '#2c6b24' : '#357a2a';
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of stands) {
    ctx.fillStyle = '#7a5c2e';
    ctx.fillRect(s.x - 110, s.y - 26, 220, 52);
    ctx.fillStyle = '#8f6f3a';
    for (let i = 0; i < 4; i += 1) ctx.fillRect(s.x - 110, s.y - 26 + i * 13, 220, 8);
    ctx.fillStyle = '#20242a';
    ctx.fillRect(s.x - 110, s.y - 34, 220, 8);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COPPERHEAD GRANDSTAND', s.x, s.y - 42);
  }
}

function drawSkids(ctx, game) {
  ctx.lineCap = 'round';
  for (const mark of game.skidMarks) {
    ctx.strokeStyle = `rgba(12,12,14,${0.5 * mark.life})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  for (const puff of game.smoke) {
    ctx.fillStyle = `rgba(230,230,230,${0.35 * puff.life})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  if (isPlayer) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  // Body: a silhouette with nose, cabin and spoiler, not a plain box.
  ctx.fillStyle = car.def.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  ctx.fillStyle = car.def.accent;
  ctx.fillRect(-2, -CAR_WIDTH / 2 + 1, 8, CAR_WIDTH - 2);
  ctx.fillStyle = '#1b1e24';
  roundRect(ctx, -6, -7, 12, 14, 3);
  ctx.fill();
  ctx.fillStyle = car.def.color;
  ctx.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.shortName, 8, 0);
  ctx.restore();
  // Name tag above rivals.
  if (!isPlayer) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(car.name).width + 12;
    roundRect(ctx, car.x - w / 2, car.y - 40, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.name, car.x, car.y - 31);
  }
}

function drawWorld(ctx, game) {
  const player = game.player;
  // When the view is wider than the world, centre it instead of clamping
  // into a range whose upper bound is below its lower one.
  const viewW = VIEW.width / ZOOM;
  const viewH = VIEW.height / ZOOM;
  const camX = viewW >= 1520 ? (1520 - viewW) / 2 : clamp(player.x - viewW / 2, -60, 1520 - viewW + 60);
  const camY = viewH >= 1080 ? (1080 - viewH) / 2 : clamp(player.y - viewH / 2, -60, 1080 - viewH + 60);
  ctx.save();
  ctx.scale(ZOOM, ZOOM);
  ctx.translate(-camX, -camY);
  drawTrack(ctx, game);
  drawDecorations(ctx, game);
  drawSkids(ctx, game);
  const ordered = [...game.cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) drawCar(ctx, car, car === player);
  ctx.restore();
  // Speed lines at the screen edges when the player is flat out.
  const speedRatio = Math.abs(player.speed) / player.def.topSpeed;
  if (speedRatio > 0.82 && game.screen === SCREEN_RACE) {
    ctx.strokeStyle = `rgba(255,255,255,${(speedRatio - 0.82) * 2.2})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const y = ((i * 137 + Math.floor(performance.now() / 16) * 30) % 760) - 20;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(70, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(VIEW.width, y + 40);
      ctx.lineTo(VIEW.width - 70, y + 40);
      ctx.stroke();
    }
  }
}

function drawMinimap(ctx, game) {
  const w = 216;
  const h = 152;
  const x0 = VIEW.width - w - 16;
  const y0 = VIEW.height - h - 16;
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, x0 - 6, y0 - 6, w + 12, h + 12, 10);
  ctx.fill();
  const sx = w / 1520;
  const sy = h / 1080;
  ctx.strokeStyle = '#cfd3d8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  game.track.points.forEach((p, i) => {
    const px = x0 + p.x * sx;
    const py = y0 + p.y * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car === game.player ? '#ffd23e' : car.def.color;
    ctx.beginPath();
    ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car === game.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawHud(ctx, game) {
  const player = game.player;
  const position = game.positions.indexOf(player) + 1;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and times.
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  roundRect(ctx, 14, 12, 250, 84, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 28, 44);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText(`TIME  ${formatTime(game.raceTime)}`, 28, 68);
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(`BEST  ${formatTime(player.bestLap)}`, 28, 88);
  // Top-centre: position.
  const ord = ['1st', '2nd', '3rd', '4th'][position - 1] ?? `${position}th`;
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  roundRect(ctx, VIEW.width / 2 - 70, 12, 140, 56, 10);
  ctx.fill();
  ctx.fillStyle = position === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ord, VIEW.width / 2, 52);
  // Top-right: speed.
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  roundRect(ctx, VIEW.width - 194, 12, 180, 84, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(player.speed)), VIEW.width - 66, 56);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '15px sans-serif';
  ctx.fillText('km/h', VIEW.width - 28, 56);
  ctx.fillStyle = player.offTrack ? '#ff5a4e' : '#9fb3c8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(player.offTrack ? 'OFF TRACK — SLOW' : player.drifting ? 'DRIFT!' : 'ON TRACK', VIEW.width - 28, 82);
  // Flash messages: lap changes, final lap, finish.
  if (game.flash && game.flashT > 0) {
    ctx.globalAlpha = clamp(game.flashT, 0, 1);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.flash, VIEW.width / 2, 170);
    ctx.globalAlpha = 1;
  }
  // Countdown lights.
  if (game.screen === SCREEN_COUNTDOWN) {
    const lit = game.lights;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = 'rgba(10,12,16,0.8)';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 90 + i * 90, 300, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i < lit ? '#ff3b30' : '#3a3f47';
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 90 + i * 90, 300, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The green GO! flashes for the first second of the race itself.
  if (game.screen === SCREEN_RACE && game.raceTime < 0.9) {
    ctx.fillStyle = '#37d67a';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', VIEW.width / 2, 420);
  }
  drawMinimap(ctx, game);
}

function drawCarCard(ctx, car, x, y, w, selected, hovered) {
  ctx.fillStyle = selected ? 'rgba(255,210,62,0.22)' : 'rgba(10,12,16,0.72)';
  roundRect(ctx, x, y, w, 210, 12);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffd23e' : hovered ? '#ffffff' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = selected ? 3 : 1.5;
  roundRect(ctx, x, y, w, 210, 12);
  ctx.stroke();
  // Car silhouette, top view.
  ctx.save();
  ctx.translate(x + w / 2, y + 78);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = car.color;
  roundRect(ctx, -17, -34, 34, 68, 9);
  ctx.fill();
  ctx.fillStyle = car.accent;
  ctx.fillRect(-17, -6, 34, 10);
  ctx.fillStyle = '#1b1e24';
  roundRect(ctx, -12, -14, 24, 22, 4);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(car.name, x + w / 2, y + 150);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '14px sans-serif';
  ctx.fillText(car.blurb, x + w / 2, y + 174);
  // Stat bars are drawn by the title screen, under each card.
}

export function drawTitle(ctx, game) {
  // Dimmed track behind the menu.
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(8,10,14,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText('COPPERHEAD CIRCUIT', VIEW.width / 2, 118);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('A three-lap sprint against three rivals. Pick your car, mind the hairpin.', VIEW.width / 2, 152);
  const cardW = 250;
  const gap = 30;
  const totalW = cardW * 3 + gap * 2;
  const x0 = (VIEW.width - totalW) / 2;
  const y0 = 190;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cardW + gap);
    const hovered = game.input.mouse.x >= x && game.input.mouse.x <= x + cardW
      && game.input.mouse.y >= y0 && game.input.mouse.y <= y0 + 210;
    drawCarCard(ctx, car, x, y0, cardW, game.selectedCar === i, hovered);
    // Stat bars under each card.
    const stats = [
      ['SPEED', car.topSpeed / 380],
      ['ACCEL', car.accel / 270],
      ['GRIP', car.grip / 4.5],
    ];
    stats.forEach(([label, value], j) => {
      const by = y0 + 224 + j * 22;
      ctx.fillStyle = '#9fb3c8';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, by + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 62, by - 6, cardW - 62, 10);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(x + 62, by - 6, (cardW - 62) * clamp(value, 0, 1), 10);
    });
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Click a car, then press ENTER to race', VIEW.width / 2, 560);
  ctx.fillStyle = '#c8d2de';
  ctx.font = '16px sans-serif';
  ctx.fillText('Drive: ↑ / W accelerate · ↓ / S brake · ← → / A D steer · SPACE handbrake drift · R restart · M mute', VIEW.width / 2, 596);
  ctx.fillText('3 laps · first across the line wins · grass slows you down, the racing line does not', VIEW.width / 2, 624);
  if (game.bestLapEver !== null) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`Your best lap here: ${formatTime(game.bestLapEver)}`, VIEW.width / 2, 658);
  }
}

export function drawResults(ctx, game) {
  drawWorld(ctx, game);
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const results = game.results;
  const playerPos = results.findIndex((r) => r.car === game.player) + 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = playerPos === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `YOU FINISHED ${['1st', '2nd', '3rd', '4th'][playerPos - 1]}`, VIEW.width / 2, 120);
  ctx.fillStyle = '#c8d2de';
  ctx.font = '18px sans-serif';
  ctx.fillText('Copperhead Circuit · 3 laps', VIEW.width / 2, 152);
  const x0 = VIEW.width / 2 - 330;
  const y0 = 200;
  ctx.fillStyle = 'rgba(10,12,16,0.8)';
  roundRect(ctx, x0, y0, 660, 250, 12);
  ctx.fill();
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText('POS', x0 + 24, y0 + 36);
  ctx.fillText('DRIVER', x0 + 110, y0 + 36);
  ctx.fillText('CAR', x0 + 300, y0 + 36);
  ctx.fillText('TOTAL', x0 + 450, y0 + 36);
  ctx.fillText('BEST LAP', x0 + 560, y0 + 36);
  results.forEach((r, i) => {
    const y = y0 + 72 + i * 44;
    const isPlayer = r.car === game.player;
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${i + 1}`, x0 + 24, y);
    ctx.fillText(r.car.name === 'YOU' ? 'YOU' : r.car.name + (isPlayer ? '  (YOU)' : ''), x0 + 110, y);
    ctx.fillStyle = r.car.def.color;
    ctx.fillRect(x0 + 300, y - 14, 26, 14);
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#fff';
    ctx.fillText(formatTime(r.time), x0 + 450, y);
    ctx.fillText(formatTime(r.best), x0 + 560, y);
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again · ENTER for the title screen', VIEW.width / 2, 500);
}

/** Draw one frame for the game's current screen. */
export function draw(ctx, game) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (game.screen === SCREEN_TITLE) {
    drawTitle(ctx, game);
    return;
  }
  if (game.screen === SCREEN_RESULTS) {
    drawResults(ctx, game);
    return;
  }
  drawWorld(ctx, game);
  drawHud(ctx, game);
}
