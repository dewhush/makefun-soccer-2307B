// Team intelligence, with no drawing and no browser in it. planTeam() returns, for every
// player of one team, a desired move direction and an optional action. The nearest outfield
// player chases a loose ball, the nearest presser closes down an opponent carrier, one more
// defender marks, attackers hold their formation spots and run forward when their team has
// the ball, and the goalkeeper stays between the ball and the centre of its own goal.
import { AI, FORMATION, PITCH } from './config.js';

export const ACTION_NONE = 0;
export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;

const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
const distance = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

/** The x of a formation fraction measured from a team's own goal towards the opponent's. */
function spotX(team, fraction) {
  return team === 0 ? PITCH.x + fraction * PITCH.w : PITCH.x + (1 - fraction) * PITCH.w;
}

function setMove(plan, player, tx, ty, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 3) {
    plan.dx = 0;
    plan.dy = 0;
  } else {
    plan.dx = dx / length;
    plan.dy = dy / length;
  }
  plan.sprint = sprint;
}

function nearestIndex(state, predicate, x, y) {
  let best = -1;
  let bestDistance = Infinity;
  for (let index = 0; index < state.players.length; index += 1) {
    const player = state.players[index];
    if (!predicate(player)) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = index;
    }
  }
  return best;
}

/** A teammate in a useful forward position, or -1 when nobody is ahead. */
function pickPassTarget(state, player) {
  const sign = player.team === 0 ? 1 : -1;
  let best = -1;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate.index === player.index || mate.role === 'GK') continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const forward = (dx * sign) / d;
    const score = forward * 1.6 - (d / PITCH.w) * 0.45 + (mate.role === 'FW' ? 0.12 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate.index;
    }
  }
  if (best === -1) {
    best = nearestIndex(state, (mate) => mate.team === player.team && mate.index !== player.index && mate.role !== 'GK', player.x, player.y);
  }
  return best;
}

function holdSpot(player, state, attacking) {
  const slot = FORMATION[player.slot];
  let push = 0;
  if (attacking) push = player.role === 'FW' ? AI.runPush : player.role === 'MF' ? AI.supportPush : 0;
  else push = -0.04;
  const fraction = clamp(slot.x + push, 0.03, 0.95);
  let x = spotX(player.team, fraction);
  let y = PITCH.y + slot.y * PITCH.h;
  // Drift a little towards the ball so the shape breathes with play.
  x += (state.ball.x - x) * (player.role === 'DF' ? 0.1 : 0.06);
  y += (state.ball.y - y) * 0.16;
  return { x, y };
}

function goalkeeperPlan(plan, player, state) {
  const ownGoalX = player.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const intoPitch = player.team === 0 ? 1 : -1;
  const ball = state.ball;
  const towardOwnGoal = player.team === 0 ? ball.vx < -100 : ball.vx > 100;
  const mouthTop = PITCH.centerY - PITCH.goalMouth / 2;
  const mouthBottom = PITCH.centerY + PITCH.goalMouth / 2;
  let targetX = ownGoalX + intoPitch * 26;
  let targetY = PITCH.centerY + (ball.y - PITCH.centerY) * 0.35;
  let sprint = false;
  plan.dive = false;
  if (towardOwnGoal) {
    const time = (ownGoalX - ball.x) / ball.vx;
    if (time > 0 && time < 1.8) {
      targetY = clamp(ball.y + ball.vy * time, mouthTop + 12, mouthBottom - 12);
      targetX = ownGoalX + intoPitch * 8;
      sprint = true;
      plan.dive = time < 0.5;
    }
  } else {
    const goalDistance = Math.abs(ball.x - ownGoalX);
    targetX = ownGoalX + intoPitch * clamp(22 + goalDistance * 0.05, 22, 58);
    targetY = clamp(targetY, mouthTop + 14, mouthBottom - 14);
  }
  setMove(plan, player, targetX, targetY, sprint);
}

/**
 * One team's plans, one entry per player, indexed by the player's global index.
 * The returned entries are { dx, dy, sprint, action, passTo, dive }.
 */
export function planTeam(state, team) {
  const plans = new Array(state.players.length);
  for (let index = 0; index < state.players.length; index += 1) {
    plans[index] = { dx: 0, dy: 0, sprint: false, action: ACTION_NONE, passTo: -1, dive: false };
  }
  const carrier = state.carrier >= 0 ? state.players[state.carrier] : null;
  const attacking = carrier !== null && carrier.team === team;
  const defending = carrier !== null && carrier.team !== team;
  const opponent = team === 0 ? 1 : 0;
  const ownGoalX = team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const oppGoalX = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const goalDir = team === 0 ? 1 : -1;

  // The nearest outfield player to the ball presses; the rest keep shape.
  let presser = -1;
  if (defending) {
    presser = nearestIndex(state, (player) => player.team === team && player.role !== 'GK', carrier.x, carrier.y);
  } else if (carrier === null) {
    presser = nearestIndex(state, (player) => player.team === team && player.role !== 'GK', state.ball.x, state.ball.y);
  }

  // One more defender marks the most advanced opponent who is not on the ball.
  let marker = -1;
  let marked = -1;
  if (defending) {
    let advance = -Infinity;
    for (const player of state.players) {
      if (player.team !== opponent || player.index === carrier.index) continue;
      const value = team === 0 ? -player.x : player.x;
      if (value > advance) {
        advance = value;
        marked = player.index;
      }
    }
    if (marked !== -1) {
      marker = nearestIndex(
        state,
        (player) => player.team === team && player.role !== 'GK' && player.index !== presser,
        ownGoalX,
        PITCH.centerY,
      );
    }
  }

  for (const player of state.players) {
    if (player.team !== team) continue;
    const plan = plans[player.index];
    if (player.role === 'GK') {
      goalkeeperPlan(plan, player, state);
      if (carrier !== null && carrier.index === player.index) {
        plan.action = ACTION_PASS;
        plan.passTo = pickPassTarget(state, player);
        plan.dx = 0;
        plan.dy = 0;
      }
      continue;
    }

    if (carrier !== null && carrier.index === player.index) {
      // Dribble towards the opponent goal, veering away from the nearest marker.
      let targetY = PITCH.centerY + (player.y - PITCH.centerY) * 0.35;
      const closest = nearestIndex(state, (other) => other.team === opponent, player.x, player.y);
      if (closest !== -1) {
        const other = state.players[closest];
        if (distance(other.x, other.y, player.x, player.y) < 70) {
          targetY = PITCH.centerY + (player.y >= other.y ? 1 : -1) * PITCH.goalMouth * 0.7;
        }
      }
      setMove(plan, player, oppGoalX, targetY, true);
      const goalDistance = distance(player.x, player.y, oppGoalX, PITCH.centerY);
      if (goalDistance < AI.shootRange) {
        plan.action = ACTION_SHOOT;
      } else {
        const pressure = closest === -1 ? Infinity : distance(state.players[closest].x, state.players[closest].y, player.x, player.y);
        if (pressure < AI.passPressure) {
          const target = pickPassTarget(state, player);
          if (target !== -1) {
            plan.action = ACTION_PASS;
            plan.passTo = target;
          }
        }
      }
      continue;
    }

    if (defending && player.index === presser) {
      setMove(plan, player, carrier.x, carrier.y, true);
      continue;
    }

    if (defending && player.index === marker && marked !== -1) {
      const target = state.players[marked];
      const towardOwn = team === 0 ? -1 : 1;
      setMove(plan, player, target.x + towardOwn * 26, target.y + (PITCH.centerY - target.y) * 0.2, true);
      continue;
    }

    if (carrier === null && player.index === presser) {
      const lead = 0.12;
      setMove(plan, player, state.ball.x + state.ball.vx * lead, state.ball.y + state.ball.vy * lead, true);
      continue;
    }

    const spot = holdSpot(player, state, attacking);
    const spotDistance = distance(player.x, player.y, spot.x, spot.y);
    const run = attacking && player.role !== 'DF' && state.ball.x * goalDir > player.x * goalDir;
    setMove(plan, player, spot.x, spot.y, spotDistance > 90 || run);
  }
  return plans;
}
