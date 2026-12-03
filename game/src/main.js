// Copperhead Circuit: the game itself. A three-lap top-down sprint around an
// original circuit against three AI rivals, played with keyboard and mouse.
// Title screen (pick one of three cars) -> countdown lights -> race -> results.
import { VIEW, CARS, RIVALS, LAPS, COUNTDOWN, clamp, formatTime } from './config.js';
import { buildTrack, pointAt } from './track.js';
import { Car, advanceLap, rankCars } from './car.js';
import { aiDrive } from './ai.js';
import { Input } from './input.js';
import { RaceAudio } from './audio.js';
import { draw, makeDecorations, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './render.js';
import { stageShot, shotPlayerInput } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

const input = new Input(canvas);
const audio = new RaceAudio();
const track = buildTrack();

const race = {
  track,
  cars: [],
  player: null,
  screen: SCREEN_TITLE,
  raceTime: 0,
  countdownT: 0,
  lights: 0,
  lightsBeeped: 0,
  flash: null,
  flashT: 0,
  results: [],
  skidMarks: [],
  smoke: [],
  decorations: makeDecorations(track, seed),
  selectedCar: 0,
  input,
  bestLapEver: null,
  positions: [],
  finishedCount: 0,
};

/** Put all four cars on the grid, two rows of two, behind the start line. */
function gridCars() {
  const cars = [];
  const playerDef = CARS[race.selectedCar];
  const player = new Car(playerDef, 'YOU', true);
  player.shortName = 'YOU';
  cars.push(player);
  RIVALS.forEach((rival, i) => {
    const car = new Car(CARS[rival.car], rival.name, false);
    car.shortName = rival.name.slice(0, 2);
    car.aiSkill = rival.skill;
    car.aiLane = [-26, 26, -14][i] ?? 0;
    cars.push(car);
  });
  // Grid order: player on pole, rivals behind in two rows.
  const slots = [
    { row: 0, lateral: -26 },
    { row: 0, lateral: 26 },
    { row: 1, lateral: -26 },
    { row: 1, lateral: 26 },
  ];
  cars.forEach((car, i) => {
    const slot = slots[i];
    const dist = track.total - 70 - slot.row * 48;
    const point = pointAt(track, dist);
    car.placeAt(point, slot.lateral, point.heading, dist);
    car.lapStart = 0;
    car.progress = 0;
    car.lastAlong = dist;
  });
  race.cars = cars;
  race.player = player;
  race.positions = rankCars(cars);
  return cars;
}

race.resetRace = function resetRace() {
  gridCars();
  race.raceTime = 0;
  race.countdownT = 0;
  race.lights = 0;
  race.lightsBeeped = 0;
  race.flash = null;
  race.flashT = 0;
  race.results = [];
  race.skidMarks = [];
  race.smoke = [];
  race.finishedCount = 0;
};

race.beginRace = function beginRace() {
  race.resetRace();
  race.screen = SCREEN_COUNTDOWN;
};

race.finishRace = function finishRace() {
  const ranked = rankCars(race.cars);
  race.results = ranked.map((car) => ({
    car,
    // A car still out on the circuit when the board goes up has no total.
    time: car.finishTime ?? null,
    best: car.bestLap ?? null,
  }));
  race.screen = SCREEN_RESULTS;
  audio.fanfare();
  if (status) status.textContent = `Race over. You finished ${ranked.indexOf(race.player) + 1} of 4.`;
};

/** One fixed step of the race: move every car, count laps, drop skid marks. */
race.step = function step(dt, autopilot) {
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdownT += dt;
    race.lights = race.countdownT < COUNTDOWN.hold * 3
      ? Math.max(1, Math.floor(race.countdownT / COUNTDOWN.hold) + 1)
      : 3;
    if (race.lights > race.lightsBeeped && race.lights <= 3) {
      race.lightsBeeped = race.lights;
      if (!autopilot) audio.beep(false);
    }
    if (race.countdownT >= COUNTDOWN.hold * 3 + 0.35) {
      race.screen = SCREEN_RACE;
      race.lights = 3;
      if (!autopilot) audio.beep(true);
    }
    return;
  }
  if (race.screen !== SCREEN_RACE) return;
  race.raceTime += dt;
  const playerInput = autopilot ? shotPlayerInput(race) : input.drive();
  race.player.update(dt, playerInput, track);
  for (const car of race.cars) {
    if (car === race.player) continue;
    const rivals = race.cars.filter((c) => c !== car);
    car.update(dt, aiDrive(car, track, rivals, race.player, dt), track);
  }
  // Keep the cars from stacking on each other.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      Car.separate(race.cars[i], race.cars[j]);
    }
  }
  for (const car of race.cars) {
    const event = advanceLap(car, track, race.raceTime);
    if (event === 'lap' && car === race.player) {
      race.flash = car.lap > LAPS ? 'FINISH!' : car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap}/${LAPS}`;
      race.flashT = 1.6;
    }
    if (event === 'finish') {
      race.finishedCount += 1;
      if (car === race.player) {
        race.flash = 'FINISH!';
        race.flashT = 2;
      }
    }
  }
  race.positions = rankCars(race.cars);
  // Once the player is home, give the rest of the field a few seconds to
  // cross the line too, so the results board shows real times, not the clock.
  if (race.player.finished && race.raceTime - race.player.finishTime > 8) {
    race.finishRace();
    return;
  }
  if (race.cars.every((c) => c.finished)) {
    race.finishRace();
    return;
  }
  // Skid marks and tyre smoke from the player's drift.
  const p = race.player;
  if (p.skid > 0) {
    const bx = p.x - Math.cos(p.angle) * 14;
    const by = p.y - Math.sin(p.angle) * 14;
    race.skidMarks.push({ x1: bx, y1: by, x2: bx - p.vx * dt, y2: by - p.vy * dt, life: 1 });
    if (race.skidMarks.length > 400) race.skidMarks.splice(0, race.skidMarks.length - 400);
    if (Math.random() < 0.5) {
      race.smoke.push({ x: bx, y: by, r: 5 + Math.random() * 6, life: 1 });
    }
  }
  for (const mark of race.skidMarks) mark.life -= dt * 0.05;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);
  for (const puff of race.smoke) {
    puff.life -= dt * 1.4;
    puff.r += dt * 14;
  }
  race.smoke = race.smoke.filter((s) => s.life > 0);
  if (p.lapFlash > 0) p.lapFlash -= dt;
  if (race.flashT > 0) race.flashT -= dt;
  if (!autopilot) {
    audio.setDrive(clamp(Math.abs(p.speed) / p.def.topSpeed, 0, 1), p.skid > 0);
  }
};

/** Title-screen clicks: pick a car card. */
function titleClick() {
  const cardW = 250;
  const gap = 30;
  const totalW = cardW * 3 + gap * 2;
  const x0 = (VIEW.width - totalW) / 2;
  const y0 = 190;
  for (let i = 0; i < 3; i += 1) {
    const x = x0 + i * (cardW + gap);
    if (input.mouse.x >= x && input.mouse.x <= x + cardW && input.mouse.y >= y0 && input.mouse.y <= y0 + 210) {
      race.selectedCar = i;
      audio.ensure();
      return;
    }
  }
}

function frame(now) {
  const dt = Math.min(1 / 30, (now - frame.last) / 1000 || 1 / 60);
  frame.last = now;
  if (race.screen === SCREEN_TITLE) {
    if (input.consumeClick()) titleClick();
    if (input.wasPressed('enter')) {
      audio.ensure();
      race.beginRace();
    }
  } else if (race.screen === SCREEN_RESULTS) {
    if (input.wasPressed('r')) race.beginRace();
    if (input.wasPressed('enter')) {
      race.resetRace();
      race.screen = SCREEN_TITLE;
    }
  } else {
    if (input.wasPressed('r')) race.beginRace();
    race.step(dt, false);
  }
  if (input.wasPressed('m')) {
    const muted = audio.toggleMute();
    if (status) status.textContent = muted ? 'Sound off.' : 'Sound on.';
  }
  draw(ctx, race);
  requestAnimationFrame(frame);
}
frame.last = 0;

// A screenshot scene renders one posed frame and stops; anything else plays.
if (shotName) {
  race.resetRace();
  stageShot(shotName, race);
  draw(ctx, race);
  document.title = `Copperhead Circuit — shot ${shotName}`;
  window.__shotReady = true;
} else {
  race.resetRace();
  race.screen = SCREEN_TITLE;
  if (status) {
    status.textContent = 'Copperhead Circuit. Pick a car, press Enter to race. '
      + 'Arrows or WASD to drive, Space to drift, R to restart.';
  }
  requestAnimationFrame(frame);
}

// A handle for play-testing and screenshots; the game itself never reads it.
window.__race = race;

export { race, formatTime };
