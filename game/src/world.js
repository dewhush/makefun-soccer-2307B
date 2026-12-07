// The rules and state: five a side, no drawing and no browser in it. step() advances one fixed
// 1/60 second and returns event bit flags. Kancil FC (red, left half) attacks the right goal;
// Komodo United (blue, right half) attacks the left. The clock is 90 real seconds shown as 90
// match minutes, and a goal freezes play for the banner before the conceding team kicks off.
import { BALL, FORMATION, MATCH, PASS, PITCH, PLAYER, SHOT, TEAMS } from './config.js';
import { ACTION_PASS, ACTION_SHOOT, planTeam } from './ai.js';

export const TEAM_KANCIL = 0;
export const TEAM_KOMODO = 1;

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_SHOT = 16;
export const EVENT_TACKLE = 32;
export const EVENT_SAVE = 64;

const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
const distance = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function formationPoint(player) {
  const slot = FORMATION[player.slot];
  const x = player.team === TEAM_KANCIL ? PITCH.x + slot.x * PITCH.w : PITCH.x + (1 - slot.x) * PITCH.w;
  return { x, y: PITCH.y + slot.y * PITCH.h };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) {
      players.push({
        index: players.length,
        team,
        slot,
        role: FORMATION[slot].role,
        number: TEAMS[team].numbers[slot],
        x: 0,
        y: 0,
        fx: team === TEAM_KANCIL ? 1 : -1,
        fy: 0,
        vx: 0,
        vy: 0,
        stamina: PLAYER.staminaMax,
        tackleCooldown: 0,
        dive: 0,
      });
    }
  }

  const state = {
    players,
    ball: { x: PITCH.centerX, y: PITCH.centerY, z: 0, vx: 0, vy: 0, vz: 0, friction: BALL.friction },
    carrier: -1,
    controlled: 0,
    score: [0, 0],
    matchTime: 0,
    fullTime: false,
    goalTimer: 0,
    kickoffTeam: 0,
    lastGoal: null,
    goals: [],
    charge: 0,
    kickLock: 0,
    lockKicker: -1,
    lastTouch: -1,
    lastTouchTeam: -1,
  };

  function nearestOutfield(team, x, y, maxDistance) {
    let best = -1;
    let bestDistance = maxDistance;
    for (const player of players) {
      if (player.team !== team || player.role === 'GK') continue;
      const d = distance(player.x, player.y, x, y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player.index;
      }
    }
    return best;
  }

  function setControlled(index) {
    if (index < 0 || index >= players.length || players[index].team !== TEAM_KANCIL) return false;
    state.controlled = index;
    state.charge = 0;
    return true;
  }

  function pickControlled(x, y) {
    let best = -1;
    let bestDistance = PLAYER.radius + 11;
    for (const player of players) {
      if (player.team !== TEAM_KANCIL) continue;
      const d = distance(player.x, player.y, x, y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player.index;
      }
    }
    if (best === -1) return false;
    return setControlled(best);
  }

  function kickoff(team) {
    state.kickoffTeam = team;
    state.carrier = -1;
    state.charge = 0;
    state.kickLock = 0;
    state.lockKicker = -1;
    const ball = state.ball;
    ball.x = PITCH.centerX;
    ball.y = PITCH.centerY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;

    for (const player of players) {
      const spot = formationPoint(player);
      let x = spot.x;
      const y = spot.y;
      // At kickoff every player is in its own half.
      if (player.team === TEAM_KANCIL) x = Math.min(x, PITCH.centerX - 14);
      else x = Math.max(x, PITCH.centerX + 14);
      player.x = clamp(x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.w - PLAYER.radius);
      player.y = clamp(y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
      player.fx = player.team === TEAM_KANCIL ? 1 : -1;
      player.fy = 0;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.tackleCooldown = 0;
      player.dive = 0;
    }

    const kicker = players[team * FORMATION.length + 2];
    kicker.x = PITCH.centerX + (team === TEAM_KANCIL ? -18 : 18);
    kicker.y = PITCH.centerY;
    state.carrier = kicker.index;
    state.lastTouch = kicker.index;
    state.lastTouchTeam = team;
    if (team === TEAM_KANCIL) state.controlled = kicker.index;
    else {
      const nearest = nearestOutfield(TEAM_KANCIL, ball.x, ball.y, Infinity);
      state.controlled = nearest === -1 ? 3 : nearest;
    }
  }

  function reset() {
    state.score[0] = 0;
    state.score[1] = 0;
    state.matchTime = 0;
    state.fullTime = false;
    state.goalTimer = 0;
    state.lastGoal = null;
    state.goals.length = 0;
    kickoff(TEAM_KANCIL);
  }

  function bestPassTarget(player) {
    const sign = player.team === TEAM_KANCIL ? 1 : -1;
    let best = -1;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate.index === player.index || mate.role === 'GK') continue;
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 26) continue;
      const forward = ((dx * sign) / d) * 1.5;
      const facing = ((dx / d) * player.fx + (dy / d) * player.fy) * 1.1;
      const score = forward + facing - (d / PITCH.w) * 0.55 + (mate.role === 'FW' ? 0.18 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = mate.index;
      }
    }
    return best;
  }

  function pass(player, targetIndex, aimX, aimY) {
    const ball = state.ball;
    let targetX;
    let targetY;
    let aimed = Number.isFinite(aimX) && Number.isFinite(aimY);
    if (aimed) {
      targetX = clamp(aimX, PITCH.x + BALL.radius, PITCH.x + PITCH.w - BALL.radius);
      targetY = clamp(aimY, PITCH.y + BALL.radius, PITCH.y + PITCH.h - BALL.radius);
    } else {
      let target = targetIndex;
      if (target < 0 || target >= players.length || players[target].team !== player.team) target = bestPassTarget(player);
      if (target < 0) return false;
      const mate = players[target];
      const link = distance(mate.x, mate.y, player.x, player.y);
      const speed = clamp(PASS.minSpeed + link * 1.3, PASS.minSpeed, PASS.maxSpeed);
      const flight = link / speed;
      targetX = clamp(mate.x + mate.vx * flight * PASS.lead, PITCH.x + BALL.radius, PITCH.x + PITCH.w - BALL.radius);
      targetY = clamp(mate.y + mate.vy * flight * PASS.lead, PITCH.y + BALL.radius, PITCH.y + PITCH.h - BALL.radius);
    }
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) return false;
    const speed = clamp(aimed ? 260 + length * 0.95 : 300 + length * 1.45, PASS.minSpeed, PASS.maxSpeed);
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = 0;
    ball.z = 0;
    state.carrier = -1;
    state.charge = 0;
    state.lastTouch = player.index;
    state.lastTouchTeam = player.team;
    state.kickLock = BALL.kickLock;
    state.lockKicker = player.index;
    return true;
  }

  function shoot(player, power, aimY) {
    const ball = state.ball;
    const sign = player.team === TEAM_KANCIL ? 1 : -1;
    const goalX = sign > 0 ? PITCH.x + PITCH.w : PITCH.x;
    const top = PITCH.centerY - PITCH.goalMouth / 2;
    const bottom = PITCH.centerY + PITCH.goalMouth / 2;
    let targetY;
    if (Number.isFinite(aimY)) targetY = clamp(aimY, top + 14, bottom - 14);
    else {
      const side = random() < 0.5 ? -1 : 1;
      targetY = clamp(PITCH.centerY + side * (18 + random() * 52), top + 14, bottom - 14);
    }
    const dx = goalX - ball.x;
    const dy = targetY - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    const p = clamp(power, 0, 1);
    const speed = SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * p;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = SHOT.minVz + (SHOT.maxVz - SHOT.minVz) * p;
    state.carrier = -1;
    state.charge = 0;
    state.lastTouch = player.index;
    state.lastTouchTeam = player.team;
    state.kickLock = BALL.kickLock;
    state.lockKicker = player.index;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    const scorer = state.lastTouch;
    state.lastGoal = {
      team,
      scorer,
      number: scorer >= 0 ? players[scorer].number : 0,
      time: state.matchTime,
    };
    state.goals.push(state.lastGoal);
    state.goalTimer = MATCH.goalBanner;
    state.kickoffTeam = 1 - team;
    state.carrier = -1;
    state.charge = 0;
    const ball = state.ball;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.x = team === TEAM_KANCIL ? PITCH.x + PITCH.w + PITCH.goalDepth * 0.45 : PITCH.x - PITCH.goalDepth * 0.45;
    ball.y = clamp(ball.y, PITCH.centerY - PITCH.goalMouth / 2 + 8, PITCH.centerY + PITCH.goalMouth / 2 - 8);
  }

  /** Moves a free ball and returns the team that scored, or -1. */
  function moveBall(dt) {
    const ball = state.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= BALL.gravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
      const drag = Math.exp(-BALL.airDrag * dt);
      ball.vx *= drag;
      ball.vy *= drag;
    } else {
      const drag = Math.exp(-BALL.friction * dt);
      ball.vx *= drag;
      ball.vy *= drag;
    }

    const top = PITCH.centerY - PITCH.goalMouth / 2;
    const bottom = PITCH.centerY + PITCH.goalMouth / 2;
    if (ball.x <= PITCH.x + 1) {
      if (ball.y > top && ball.y < bottom && ball.z <= PITCH.crossbar) return TEAM_KOMODO;
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
    } else if (ball.x >= PITCH.x + PITCH.w - 1) {
      if (ball.y > top && ball.y < bottom && ball.z <= PITCH.crossbar) return TEAM_KANCIL;
      ball.x = PITCH.x + PITCH.w - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    }
    if (ball.y <= PITCH.y + 1) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * BALL.bounce;
    } else if (ball.y >= PITCH.y + PITCH.h - 1) {
      ball.y = PITCH.y + PITCH.h - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * BALL.bounce;
    }
    if (ball.z < 0.2 && Math.hypot(ball.vx, ball.vy) < 2) {
      ball.vx = 0;
      ball.vy = 0;
    }
    return -1;
  }

  function tryTackles(events) {
    const carrier = players[state.carrier];
    const ball = state.ball;
    for (const other of players) {
      if (other.team === carrier.team) continue;
      if (other.tackleCooldown > 0) continue;
      if (distance(other.x, other.y, ball.x, ball.y) > PLAYER.tackleRadius + 6) continue;
      if (random() < PLAYER.tackleChance) {
        state.carrier = other.index;
        state.charge = 0;
        state.lastTouch = other.index;
        state.lastTouchTeam = other.team;
        other.tackleCooldown = PLAYER.tackleCooldown;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        return events | EVENT_TACKLE;
      }
      other.tackleCooldown = PLAYER.tackleRetry;
    }
    return events;
  }

  function tryPickup(events) {
    const ball = state.ball;
    if (ball.z > BALL.pickupHeight) return events;
    const speed = Math.hypot(ball.vx, ball.vy);
    const top = PITCH.centerY - PITCH.goalMouth / 2;
    const bottom = PITCH.centerY + PITCH.goalMouth / 2;

    // A goalkeeper can catch a shot even though it is too fast to trap in midfield.
    for (const player of players) {
      if (player.role !== 'GK') continue;
      const ownGoalX = player.team === TEAM_KANCIL ? PITCH.x : PITCH.x + PITCH.w;
      const towardOwn = player.team === TEAM_KANCIL ? ball.vx < -80 : ball.vx > 80;
      if (!towardOwn || ball.z > 60) continue;
      if (Math.abs(ball.x - ownGoalX) > PITCH.penaltyDepth) continue;
      if (distance(player.x, player.y, ball.x, ball.y) > PLAYER.controlRadius + 8) continue;
      if (ball.y < top || ball.y > bottom) continue;
      state.carrier = player.index;
      state.lastTouch = player.index;
      state.lastTouchTeam = player.team;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      state.kickLock = 0;
      state.lockKicker = -1;
      return events | EVENT_SAVE;
    }

    if (speed > BALL.pickupSpeed) return events;
    let best = -1;
    let bestDistance = PLAYER.controlRadius;
    for (const player of players) {
      if (player.index === state.lockKicker && state.kickLock > 0) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player.index;
      }
    }
    if (best === -1) return events;
    const player = players[best];
    state.carrier = best;
    state.lastTouch = best;
    state.lastTouchTeam = player.team;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return events;
  }

  /**
   * One fixed step. `input` is { dx, dy, sprint, shoot, pass, passX, passY } for the controlled
   * Kancil player, or null. With `autopilot` set the AI also steers the controlled player.
   */
  function step(dt, input, autopilot) {
    let events = 0;
    if (state.fullTime) return events;

    if (state.goalTimer > 0) {
      state.goalTimer -= dt;
      if (state.goalTimer <= 0) {
        state.goalTimer = 0;
        kickoff(state.kickoffTeam);
        events |= EVENT_KICK;
      }
      return events;
    }

    state.matchTime = Math.min(MATCH.seconds, state.matchTime + dt);
    if (state.matchTime >= MATCH.seconds) {
      state.fullTime = true;
      return events | EVENT_FULLTIME;
    }
    if (state.kickLock > 0) state.kickLock = Math.max(0, state.kickLock - dt);

    const plans0 = planTeam(state, TEAM_KANCIL);
    const plans1 = planTeam(state, TEAM_KOMODO);

    for (const player of state.players) {
      let dx = 0;
      let dy = 0;
      let sprint = false;
      if (player.index === state.controlled && !autopilot) {
        if (input) {
          dx = input.dx || 0;
          dy = input.dy || 0;
          sprint = Boolean(input.sprint);
        }
      } else {
        const plan = player.team === TEAM_KANCIL ? plans0[player.index] : plans1[player.index];
        if (plan) {
          dx = plan.dx;
          dy = plan.dy;
          sprint = plan.sprint;
          if (plan.dive) player.dive = Math.max(player.dive, 0.12);
        }
      }
      const magnitude = Math.hypot(dx, dy);
      if (magnitude > 1) {
        dx /= magnitude;
        dy /= magnitude;
      }
      const moving = magnitude > 0.05;
      if (moving) {
        const face = Math.hypot(dx, dy) || 1;
        player.fx = dx / face;
        player.fy = dy / face;
      }
      const canSprint = sprint && moving && player.stamina > 0;
      if (canSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
      else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      const speed = canSprint ? PLAYER.sprintSpeed : PLAYER.speed;
      player.vx = dx * speed;
      player.vy = dy * speed;
      player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.w - PLAYER.radius);
      player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
      player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
      player.dive = Math.max(0, player.dive - dt);
    }

    if (state.carrier >= 0) {
      const carrier = state.players[state.carrier];
      const ball = state.ball;
      ball.x = clamp(carrier.x + carrier.fx * PLAYER.dribbleOffset, PITCH.x + BALL.radius, PITCH.x + PITCH.w - BALL.radius);
      ball.y = clamp(carrier.y + carrier.fy * PLAYER.dribbleOffset, PITCH.y + BALL.radius, PITCH.y + PITCH.h - BALL.radius);
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;

      const before = state.carrier;
      events = tryTackles(events);
      if (state.carrier === before) {
        if (carrier.index === state.controlled && !autopilot) {
          const wantsPass = Boolean(input && input.pass);
          if (wantsPass) {
            if (pass(carrier, -1, input.passX, input.passY)) events |= EVENT_PASS;
          } else if (input && input.shoot) {
            state.charge = Math.min(MATCH.maxCharge, state.charge + dt);
          } else if (state.charge > 0) {
            const power = 0.35 + 0.65 * (state.charge / MATCH.maxCharge);
            shoot(carrier, power);
            events |= EVENT_SHOT;
          }
        } else {
          const plan = (carrier.team === TEAM_KANCIL ? plans0 : plans1)[carrier.index];
          if (plan && plan.action === ACTION_SHOOT) {
            shoot(carrier, 0.8);
            events |= EVENT_SHOT;
          } else if (plan && plan.action === ACTION_PASS) {
            if (pass(carrier, plan.passTo)) events |= EVENT_PASS;
          }
        }
      }
    }

    if (state.carrier < 0) {
      const scored = moveBall(dt);
      if (scored >= 0) {
        scoreGoal(scored);
        events |= EVENT_GOAL;
      }
    }

    if (state.carrier < 0) events = tryPickup(events);
    if (state.controlled >= 0 && state.carrier !== state.controlled) state.charge = 0;
    return events;
  }

  reset();
  return { state, reset, step, setControlled, pickControlled };
}
