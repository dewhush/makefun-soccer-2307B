// Drawing only: the world state and the current screen in, pixels out. The 1280x720 field is
// scaled to fit the window. Flat shapes and canvas text: a striped pitch with full markings,
// goals with nets, numbered players, a ball with a shrinking shadow, a big scoreboard, a
// bouncing crowd, a goal banner with confetti, and the title, pause and full-time screens.
import { CONFETTI_COLOURS, CROWD_COLOURS, FIELD, FONT, MATCH, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { TEAM_KANCIL, TEAM_KOMODO } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

function makeCrowd() {
  const random = createRandom(0x5ecc01);
  const dots = [];
  const add = (x, y) => {
    dots.push({
      x,
      y,
      r: 2.4 + random() * 2.4,
      colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
      phase: random() * Math.PI * 2,
    });
  };
  for (let index = 0; index < 150; index += 1) add(52 + random() * 1176, 80 + random() * 34);
  for (let index = 0; index < 80; index += 1) add(52 + random() * 1176, 666 + random() * 38);
  for (let index = 0; index < 46; index += 1) add(40 + random() * 20, 122 + random() * 532);
  for (let index = 0; index < 46; index += 1) add(1222 + random() * 20, 122 + random() * 532);
  return dots;
}

function makeConfetti() {
  const random = createRandom(0xc0ff33);
  const dots = [];
  for (let index = 0; index < 90; index += 1) {
    dots.push({
      x: 80 + random() * 1120,
      y: 70 + random() * 320,
      speed: 80 + random() * 210,
      size: 3 + random() * 5,
      colour: CONFETTI_COLOURS[Math.floor(random() * CONFETTI_COLOURS.length)],
      phase: random() * Math.PI * 2,
    });
  }
  return dots;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = makeCrowd();
  const confetti = makeConfetti();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    const py = (clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function font(size) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    return fonts.get(size);
  }

  function text(value, x, y, size, colour, align, weight) {
    context.font = (weight ? `${weight} ` : '') + font(size);
    context.fillStyle = colour;
    context.textAlign = align || 'center';
    context.fillText(value, x, y);
  }

  function panel(x, y, width, height) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
  }

  function drawCrowd(state, cheer) {
    const elapsed = cheer ? MATCH.goalBanner - state.goalTimer : 0;
    for (let index = 0; index < crowd.length; index += 1) {
      const dot = crowd[index];
      const bounce = cheer ? 4 + Math.sin(elapsed * 18 + dot.phase) * 3 : Math.sin(state.matchTime * 1.8 + dot.phase) * 0.6;
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, dot.y + bounce, dot.r * (cheer ? 1.22 : 1), 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    const stripes = 10;
    const stripeWidth = PITCH.w / stripes;
    for (let index = 0; index < stripes; index += 1) {
      context.fillStyle = index % 2 === 0 ? PALETTE.grass : PALETTE.grassDark;
      context.fillRect(PITCH.x + index * stripeWidth, PITCH.y, stripeWidth + 0.6, PITCH.h);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

    const midY = PITCH.centerY;
    context.beginPath();
    context.moveTo(PITCH.centerX, PITCH.y);
    context.lineTo(PITCH.centerX, PITCH.y + PITCH.h);
    context.stroke();

    context.beginPath();
    context.arc(PITCH.centerX, midY, PITCH.circle, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.centerX, midY, 4, 0, Math.PI * 2);
    context.fill();

    const halfBox = PITCH.penaltyWidth / 2;
    const halfSix = PITCH.sixWidth / 2;
    context.strokeRect(PITCH.x, midY - halfBox, PITCH.penaltyDepth, PITCH.penaltyWidth);
    context.strokeRect(PITCH.x, midY - halfSix, PITCH.sixDepth, PITCH.sixWidth);
    context.strokeRect(PITCH.x + PITCH.w - PITCH.penaltyDepth, midY - halfBox, PITCH.penaltyDepth, PITCH.penaltyWidth);
    context.strokeRect(PITCH.x + PITCH.w - PITCH.sixDepth, midY - halfSix, PITCH.sixDepth, PITCH.sixWidth);

    context.beginPath();
    context.arc(PITCH.x + PITCH.penaltySpot, midY, 3.4, 0, Math.PI * 2);
    context.arc(PITCH.x + PITCH.w - PITCH.penaltySpot, midY, 3.4, 0, Math.PI * 2);
    context.fill();

    context.beginPath();
    context.arc(PITCH.x, PITCH.y, PITCH.corner, 0, Math.PI / 2);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.w, PITCH.y, PITCH.corner, Math.PI / 2, Math.PI);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x, PITCH.y + PITCH.h, PITCH.corner, -Math.PI / 2, 0);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.w, PITCH.y + PITCH.h, PITCH.corner, Math.PI, Math.PI * 1.5);
    context.stroke();
  }

  function drawNet(x, y, width, height) {
    context.save();
    context.strokeStyle = PALETTE.net;
    context.lineWidth = 1;
    context.beginPath();
    for (let offset = 6; offset < width; offset += 9) {
      context.moveTo(x + offset, y);
      context.lineTo(x + offset, y + height);
    }
    for (let offset = 6; offset < height; offset += 9) {
      context.moveTo(x, y + offset);
      context.lineTo(x + width, y + offset);
    }
    context.stroke();
    context.restore();
  }

  function drawGoals() {
    const top = PITCH.centerY - PITCH.goalMouth / 2;
    const height = PITCH.goalMouth;
    const depth = PITCH.goalDepth;

    context.fillStyle = PALETTE.goalFill;
    context.fillRect(PITCH.x - depth, top, depth, height);
    drawNet(PITCH.x - depth, top, depth, height);
    context.strokeStyle = PALETTE.white;
    context.lineWidth = 5;
    context.strokeRect(PITCH.x - depth, top, depth, height);

    context.fillStyle = PALETTE.goalFill;
    context.fillRect(PITCH.x + PITCH.w, top, depth, height);
    drawNet(PITCH.x + PITCH.w, top, depth, height);
    context.strokeRect(PITCH.x + PITCH.w, top, depth, height);
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = Math.max(0, ball.z);
    const shrink = 1 / (1 + lift / 90);
    context.fillStyle = `rgba(0, 0, 0, ${0.28 * shrink})`;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 3, 8 * shrink, 3.6 * shrink, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.white;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.ballEdge;
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = PALETTE.ballEdge;
    context.beginPath();
    context.arc(ball.x - 1.5, ball.y - lift - 1.5, 2.1, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayers(state) {
    for (const player of state.players) {
      const team = TEAMS[player.team];
      context.fillStyle = PALETTE.playerShadow;
      context.beginPath();
      context.ellipse(player.x + 1, player.y + 8, PLAYER.radius * 1.05, PLAYER.radius * 0.5, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = player.role === 'GK' ? team.gk : team.color;
      context.beginPath();
      if (player.dive > 0) context.ellipse(player.x, player.y, PLAYER.radius * 1.35, PLAYER.radius * 0.78, 0, 0, Math.PI * 2);
      else context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.dark;
      context.lineWidth = 2;
      context.stroke();

      context.fillStyle = player.role === 'GK' ? PALETTE.gkText : PALETTE.white;
      context.textBaseline = 'middle';
      text(String(player.number), player.x, player.y + 1, 11, context.fillStyle, 'center', 'bold');
      context.textBaseline = 'alphabetic';

      if (player.index === state.controlled) {
        context.strokeStyle = PALETTE.yellow;
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 5, 0, Math.PI * 2);
        context.stroke();
        const stamina = player.stamina / PLAYER.staminaMax;
        const barX = player.x - 19;
        const barY = player.y + PLAYER.radius + 8;
        context.fillStyle = PALETTE.staminaBg;
        context.fillRect(barX - 1, barY - 1, 40, 7);
        context.fillStyle = stamina > 0.5 ? PALETTE.staminaHigh : stamina > 0.22 ? PALETTE.staminaMid : PALETTE.staminaLow;
        context.fillRect(barX, barY, 38 * stamina, 5);
        if (state.charge > 0) {
          const power = state.charge / MATCH.maxCharge;
          context.strokeStyle = PALETTE.yellow;
          context.lineWidth = 3;
          context.beginPath();
          context.arc(player.x, player.y, PLAYER.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power);
          context.stroke();
        }
      }
    }
  }

  function clockText(state) {
    const minute = Math.min(90, Math.floor(state.matchTime));
    return `${String(minute).padStart(2, '0')}:00`;
  }

  function drawScoreboard(state) {
    context.fillStyle = PALETTE.board;
    context.fillRect(0, 0, FIELD.width, 76);
    context.strokeStyle = PALETTE.boardEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(0, 75);
    context.lineTo(FIELD.width, 75);
    context.stroke();

    context.fillStyle = TEAMS[TEAM_KANCIL].color;
    context.fillRect(46, 21, 17, 17);
    text(TEAMS[TEAM_KANCIL].name, 72, 38, 23, PALETTE.text, 'left', 'bold');

    context.fillStyle = TEAMS[TEAM_KOMODO].color;
    context.fillRect(1217, 21, 17, 17);
    text(TEAMS[TEAM_KOMODO].name, 1208, 38, 23, PALETTE.text, 'right', 'bold');

    text(`${state.score[TEAM_KANCIL]} - ${state.score[TEAM_KOMODO]}`, FIELD.width / 2, 42, 36, PALETTE.text, 'center', 'bold');

    const half = state.fullTime ? 'FULL TIME' : state.matchTime >= MATCH.half ? '2ND HALF' : '1ST HALF';
    text(`${clockText(state)}    ${half}`, FIELD.width / 2, 66, 17, PALETTE.muted, 'center', 'bold');
  }

  function drawConfetti(state) {
    const elapsed = MATCH.goalBanner - state.goalTimer;
    if (elapsed <= 0) return;
    for (let index = 0; index < confetti.length; index += 1) {
      const dot = confetti[index];
      const y = dot.y + elapsed * dot.speed;
      if (y > 720) continue;
      const x = dot.x + Math.sin(elapsed * 3 + dot.phase) * 16;
      context.fillStyle = dot.colour;
      context.fillRect(x, y, dot.size, dot.size);
    }
  }

  function drawGoalBanner(state) {
    if (state.goalTimer <= 0) return;
    context.fillStyle = PALETTE.overlay;
    context.fillRect(0, 76, FIELD.width, FIELD.height - 76);
    const goal = state.lastGoal;
    const name = goal ? TEAMS[goal.team].name : '';
    const pulse = 1 + Math.sin((MATCH.goalBanner - state.goalTimer) * 10) * 0.04;
    context.save();
    context.translate(FIELD.width / 2, 292);
    context.scale(pulse, pulse);
    context.font = `bold 104px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 12;
    context.strokeStyle = PALETTE.bannerStroke;
    context.strokeText('GOAL!', 0, 0);
    context.fillStyle = PALETTE.yellow;
    context.fillText('GOAL!', 0, 0);
    context.restore();
    text(`${name}   #${goal ? goal.number : ''}`, FIELD.width / 2, 346, 28, PALETTE.white, 'center', 'bold');
    drawConfetti(state);
  }

  function resultLine(score) {
    if (score[TEAM_KANCIL] > score[TEAM_KOMODO]) return `${TEAMS[TEAM_KANCIL].name} WIN`;
    if (score[TEAM_KOMODO] > score[TEAM_KANCIL]) return `${TEAMS[TEAM_KOMODO].name} WIN`;
    return 'DRAW';
  }

  function drawTitle() {
    context.fillStyle = PALETTE.overlayStrong;
    context.fillRect(0, 76, FIELD.width, FIELD.height - 76);
    panel(190, 136, 900, 448);
    text(`${TEAMS[TEAM_KANCIL].name}   v   ${TEAMS[TEAM_KOMODO].name}`, FIELD.width / 2, 202, 40, PALETTE.text, 'center', 'bold');
    text('5-A-SIDE  •  90 SECONDS', FIELD.width / 2, 238, 17, PALETTE.muted, 'center', 'bold');
    text('PRESS SPACE TO KICK OFF', FIELD.width / 2, 304, 34, PALETTE.yellow, 'center', 'bold');
    text('WASD / ARROWS   move', FIELD.width / 2 - 210, 374, 19, PALETTE.text, 'left');
    text('SHIFT   sprint', FIELD.width / 2 + 210, 374, 19, PALETTE.text, 'right');
    text('SPACE   shoot (hold to charge)', FIELD.width / 2 - 210, 410, 19, PALETTE.text, 'left');
    text('X / K   pass', FIELD.width / 2 + 210, 410, 19, PALETTE.text, 'right');
    text('CLICK PITCH   pass to the spot', FIELD.width / 2 - 210, 446, 19, PALETTE.text, 'left');
    text('CLICK PLAYER   switch control', FIELD.width / 2 + 210, 446, 19, PALETTE.text, 'right');
    text('P / ESC   pause', FIELD.width / 2, 494, 19, PALETTE.muted, 'center');
  }

  function drawPause() {
    context.fillStyle = PALETTE.overlaySoft;
    context.fillRect(0, 76, FIELD.width, FIELD.height - 76);
    text('PAUSED', FIELD.width / 2, 330, 68, PALETTE.text, 'center', 'bold');
    text('P or Esc to resume', FIELD.width / 2, 386, 24, PALETTE.muted, 'center');
  }

  function drawFullTime(state) {
    context.fillStyle = PALETTE.overlayDeep;
    context.fillRect(0, 76, FIELD.width, FIELD.height - 76);
    panel(250, 150, 780, 400);
    text('FULL TIME', FIELD.width / 2, 222, 60, PALETTE.yellow, 'center', 'bold');
    text(TEAMS[TEAM_KANCIL].name, FIELD.width / 2 - 230, 288, 25, TEAMS[TEAM_KANCIL].color, 'center', 'bold');
    text(TEAMS[TEAM_KOMODO].name, FIELD.width / 2 + 230, 288, 25, TEAMS[TEAM_KOMODO].color, 'center', 'bold');
    text(`${state.score[TEAM_KANCIL]} - ${state.score[TEAM_KOMODO]}`, FIELD.width / 2, 330, 74, PALETTE.text, 'center', 'bold');
    text(resultLine(state.score), FIELD.width / 2, 400, 32, PALETTE.white, 'center', 'bold');
    text('PRESS SPACE TO PLAY AGAIN', FIELD.width / 2, 486, 24, PALETTE.yellow, 'center', 'bold');
  }

  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const cheer = state.goalTimer > 0 || screen === SCREEN_GOAL;
    drawCrowd(state, cheer);
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    drawScoreboard(state);

    if (screen === SCREEN_TITLE) drawTitle();
    else if (screen === SCREEN_PAUSED) drawPause();
    else if (screen === SCREEN_FULLTIME) drawFullTime(state);

    drawGoalBanner(state);
  }

  return { draw, toLogical, resize };
}
