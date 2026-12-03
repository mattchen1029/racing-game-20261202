// Copperhead Circuit: screenshot scenes behind ?shot=title|start|race|finish.
// Each one plays the real rules forward from a fresh race for a fixed number
// of steps, steered by the same autopilot the rivals use, so the frame is
// what a real game looks like and the same seed always gives the same frame.
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './render.js';
import { autopilotDrive } from './ai.js';

const STEP = 1 / 60;

/**
 * Stage the named scene on a fresh race and return the screen to draw.
 * `race` is the object main.js builds (track, cars, player, ...); this
 * function drives it forward and leaves it posed for the screenshot.
 */
export function stageShot(name, race) {
  if (name === 'title') {
    race.resetRace();
    race.screen = SCREEN_TITLE;
    race.selectedCar = 1;
    return SCREEN_TITLE;
  }
  race.resetRace();
  race.beginRace();
  if (name === 'start') {
    // Lights out, first seconds of the launch: the pack bunched at turn one.
    for (let i = 0; i < 3.4 / STEP; i += 1) race.step(STEP, true);
    race.screen = SCREEN_RACE;
    return SCREEN_RACE;
  }
  if (name === 'finish') {
    // Drive the whole race out: the player crosses the line and the results
    // board shows. The autopilot is quick enough to win from the front row.
    for (let i = 0; i < 400 / STEP; i += 1) {
      race.step(STEP, true);
      if (race.screen === SCREEN_RESULTS) break;
    }
    if (race.screen !== SCREEN_RESULTS) {
      // Fallback: pose the results board with the race as it stands.
      race.finishRace();
    }
    return SCREEN_RESULTS;
  }
  // Default: 'race' — mid-race, the player fighting through the pack on
  // the twisty infield, speed up and a rival alongside.
  for (let i = 0; i < 52 / STEP; i += 1) race.step(STEP, true);
  race.screen = SCREEN_RACE;
  return SCREEN_RACE;
}

/** Autopilot input for the player car during a staged scene. */
export function shotPlayerInput(race) {
  return autopilotDrive(race.player, race.track);
}

export { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS };
