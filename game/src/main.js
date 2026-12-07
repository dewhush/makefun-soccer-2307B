// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between title, play, paused, goal-banner and full-time screens.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP, TEAMS } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_FULLTIME,
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_SHOT,
  TEAM_KANCIL,
  TEAM_KOMODO,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_PASS, createInput } from './input.js';
import {
  createRenderer,
  SCREEN_FULLTIME,
  SCREEN_GOAL,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function resultText(score) {
  if (score[TEAM_KANCIL] > score[TEAM_KOMODO]) return `${TEAMS[TEAM_KANCIL].name} win ${score[TEAM_KANCIL]}-${score[TEAM_KOMODO]}`;
  if (score[TEAM_KOMODO] > score[TEAM_KANCIL]) return `${TEAMS[TEAM_KOMODO].name} win ${score[TEAM_KOMODO]}-${score[TEAM_KANCIL]}`;
  return `Draw ${score[TEAM_KANCIL]}-${score[TEAM_KOMODO]}`;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  const sound = createSound();
  const unlock = () => sound.unlock();
  window.addEventListener('keydown', unlock, { once: true });
  window.addEventListener('pointerdown', unlock, { once: true });

  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let passQueued = false;
  let pendingAim = null;

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.whistle();
    announce(`Kick off. ${TEAMS[TEAM_KANCIL].name} against ${TEAMS[TEAM_KOMODO].name}.`);
  }

  function finish() {
    screen = SCREEN_FULLTIME;
    announce(`Full time. ${resultText(world.state.score)}. Press Space to play again.`);
  }

  function handleScreenKeys(actions) {
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) startMatch();
    else if (screen === SCREEN_FULLTIME && actions & ACTION_CONFIRM) startMatch();
    else if (screen === SCREEN_PLAY && actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused. Press P or Esc to resume.');
    } else if (screen === SCREEN_PAUSED && actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function readPointer() {
    const pointer = input.takePointer();
    if (pointer === null || screen !== SCREEN_PLAY) return;
    if (!world.pickControlled(pointer.x, pointer.y)) {
      passQueued = true;
      pendingAim = pointer;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    handleScreenKeys(actions);
    if (screen === SCREEN_PLAY && actions & ACTION_PASS) passQueued = true;
    readPointer();

    if (screen === SCREEN_PLAY || screen === SCREEN_GOAL) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const direction = input.direction();
        const stepInput = {
          dx: screen === SCREEN_PLAY ? direction.dx : 0,
          dy: screen === SCREEN_PLAY ? direction.dy : 0,
          sprint: screen === SCREEN_PLAY && input.isSprinting(),
          shoot: screen === SCREEN_PLAY && input.isShooting(),
          pass: screen === SCREEN_PLAY && passQueued,
          passX: pendingAim === null ? undefined : pendingAim.x,
          passY: pendingAim === null ? undefined : pendingAim.y,
        };
        passQueued = false;
        pendingAim = null;

        const events = world.step(STEP, stepInput, false);
        if (events & EVENT_SHOT) sound.kick();
        if (events & EVENT_KICK) sound.whistle();
        if (events & EVENT_GOAL) {
          screen = SCREEN_GOAL;
          const goal = world.state.lastGoal;
          announce(`Goal for ${TEAMS[goal.team].name}. ${resultText(world.state.score)}.`);
          sound.goal();
        }
        if (events & EVENT_FULLTIME) {
          finish();
          sound.whistle();
          break;
        }
        if (events & EVENT_KICK && screen === SCREEN_GOAL) {
          screen = SCREEN_PLAY;
          announce(`Kick off. ${resultText(world.state.score)}.`);
        }
      }
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen, '');
  }

  // Leaving the tab pauses a running game rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce(`Soccer: ${TEAMS[TEAM_KANCIL].name} versus ${TEAMS[TEAM_KOMODO].name}. Press Space to kick off.`);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
