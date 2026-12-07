// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world with a fixed seed and a small scripted autopilot, so the same
// seed always produces the same frame. The goal scene only stops once the real rules have
// actually credited a goal to Kancil FC.
import { MATCH, PITCH, SHOT, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_PASS } from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY } from './render.js';

const IDLE = { dx: 0, dy: 0, sprint: false, shoot: false, pass: false };

function nearestOutfield(state, team, x, y) {
  let best = -1;
  let bestDistance = Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player.index;
    }
  }
  return best;
}

/**
 * A small deterministic pilot for the controlled Kancil player: switch to the nearest
 * teammate when the ball is loose, chase it, dribble at the right goal, pass when pressed
 * and shoot once inside range.
 */
export function createPilot(world) {
  let holdFrames = 0;
  let shootCooldown = 0;
  let passCooldown = 0;

  return function pilot(dt) {
    const state = world.state;
    const input = { dx: 0, dy: 0, sprint: false, shoot: false, pass: false };
    if (state.fullTime || state.goalTimer > 0) return input;
    const ball = state.ball;
    const carrier = state.carrier >= 0 ? state.players[state.carrier] : null;
    const controlled = state.players[state.controlled];
    shootCooldown = Math.max(0, shootCooldown - dt);
    passCooldown = Math.max(0, passCooldown - dt);

    if (state.carrier !== state.controlled) {
      const nearest = nearestOutfield(state, 0, ball.x, ball.y);
      if (nearest !== -1 && nearest !== state.controlled) {
        const other = state.players[nearest];
        const here = Math.hypot(controlled.x - ball.x, controlled.y - ball.y);
        const there = Math.hypot(other.x - ball.x, other.y - ball.y);
        if (there + 14 < here) world.setControlled(nearest);
      }
    }

    const player = state.players[state.controlled];
    const hasBall = carrier !== null && carrier.index === player.index;
    let targetX;
    let targetY;
    if (hasBall) {
      targetX = PITCH.x + PITCH.w - 40;
      targetY = PITCH.centerY + (player.y < PITCH.centerY ? -46 : 46);
    } else {
      targetX = ball.x;
      targetY = ball.y;
    }
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const length = Math.hypot(dx, dy);
    if (length > 3) {
      input.dx = dx / length;
      input.dy = dy / length;
    }
    input.sprint = length > 70;

    if (hasBall) {
      const goalDistance = Math.hypot(PITCH.x + PITCH.w - player.x, PITCH.centerY - player.y);
      let closest = Infinity;
      for (const other of state.players) {
        if (other.team === player.team) continue;
        closest = Math.min(closest, Math.hypot(other.x - player.x, other.y - player.y));
      }
      if (goalDistance < SHOT.range && shootCooldown <= 0) {
        if (holdFrames === 0) {
          holdFrames = 1;
          input.shoot = true;
        } else if (holdFrames < 7) {
          holdFrames += 1;
          input.shoot = true;
        } else {
          holdFrames = 0;
          input.shoot = false;
          shootCooldown = 0.4;
        }
      } else if (holdFrames > 0) {
        holdFrames = 0;
        input.shoot = false;
      }
      if (passCooldown <= 0 && goalDistance > 130 && closest < 52) {
        input.pass = true;
        passCooldown = 1.4;
      }
    } else {
      holdFrames = 0;
    }
    return input;
  };
}

/**
 * Stage a named scene on `world` and return { screen, best }. `best` is unused by the
 * renderer but kept for the starter's shot contract.
 */
export function stageShot(name, world) {
  world.reset();
  const pilot = createPilot(world);

  if (name === 'start') {
    // Just after kickoff: the controlled kicker stays at the centre while the teams spread.
    for (let index = 0; index < Math.round(1.5 / STEP); index += 1) {
      world.step(STEP, { dx: 0, dy: 0, sprint: false, shoot: false, pass: false }, false);
    }
    return { screen: SCREEN_PLAY, best: '' };
  }

  if (name === 'play') {
    let forced = false;
    for (let index = 0; index < Math.round(60 / STEP); index += 1) {
      const input = pilot(STEP);
      if (!forced && world.state.matchTime >= 8 && world.state.carrier === world.state.controlled) {
        input.pass = true;
        forced = true;
      }
      const events = world.step(STEP, input, false);
      if (events & EVENT_PASS && world.state.matchTime >= 8) {
        // Leave the ball in flight: a few frames past the pass.
        for (let extra = 0; extra < 5; extra += 1) world.step(STEP, pilot(STEP), false);
        return { screen: SCREEN_PLAY, best: '' };
      }
    }
    return { screen: SCREEN_PLAY, best: '' };
  }

  if (name === 'goal') {
    for (let index = 0; index < 9000; index += 1) {
      const events = world.step(STEP, pilot(STEP), false);
      if (events & EVENT_GOAL) {
        for (let extra = 0; extra < 6; extra += 1) world.step(STEP, IDLE, false);
        return { screen: SCREEN_GOAL, best: '' };
      }
      if (events & EVENT_FULLTIME) break;
    }
    return { screen: SCREEN_PLAY, best: '' };
  }

  // end: play the whole 90:00 out.
  for (let index = 0; index < 9000; index += 1) {
    const events = world.step(STEP, pilot(STEP), false);
    if (events & EVENT_FULLTIME) break;
  }
  return { screen: SCREEN_FULLTIME, best: '' };
}
