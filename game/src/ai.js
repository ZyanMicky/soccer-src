// ai.js — the brains of both teams: formation holding, pressing, support
// runs, passing choices and shooting. The human's teammates use the same
// steering as the opponents, so the AI can genuinely win or lose.
import { PITCH, FORMATION, TEAM_SIZE, PHYSICS } from './config.js';
import { dist, clampToPitch } from './physics.js';

function formationSpot(team, index, tactic, ball) {
  const f = FORMATION[index];
  const mirror = team.home === 'right';
  let fx = mirror ? 1 - f.x : f.x;
  // Tactics shift the whole shape: attacking pushes up, defensive drops back.
  const shift = tactic === 'attack' ? 0.07 : tactic === 'defend' ? -0.07 : 0;
  fx += mirror ? -shift : shift;
  const x = PITCH.x + fx * PITCH.w;
  const y = PITCH.y + f.y * PITCH.h;
  return { x, y };
}

// Where a player without the ball should stand: near its spot, but pulled
// towards the play so the shape stays compact around the ball.
export function supportPosition(team, index, tactic, ball) {
  const spot = formationSpot(team, index, tactic, ball);
  const pull = index === 0 ? 0 : 0.35; // the keeper never leaves its line
  return {
    x: spot.x + (ball.x - spot.x) * pull * 0.4,
    y: spot.y + (ball.y - spot.y) * pull * 0.4,
  };
}

// Steer a player towards a point at a capped speed, returning its velocity.
export function steerTowards(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.faceX = dx / d;
  p.faceY = dy / d;
}

// The keeper shuffles along its line, tracking the ball's angle.
export function keeperThink(keeper, ball, dt) {
  const gx = keeper.team.home === 'left' ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const targetY = PITCH.y + PITCH.h / 2 + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.32;
  const dx = gx - keeper.x;
  const dy = targetY - keeper.y;
  const d = Math.hypot(dx, dy);
  const speed = 200;
  if (d > 3) {
    keeper.vx = (dx / d) * speed;
    keeper.vy = (dy / d) * speed;
    keeper.x += keeper.vx * dt;
    keeper.y += keeper.vy * dt;
  }
  // A keeper dives at a close, fast ball heading for its goal.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballSpeed > 420 && dist(keeper.x, keeper.y, ball.x, ball.y) < PHYSICS.keeperReach + 14) {
    const towardGoal = keeper.team.home === 'left' ? ball.vx < 0 : ball.vx > 0;
    if (towardGoal) {
      const d2 = dist(keeper.x, keeper.y, ball.x, ball.y) || 1;
      ball.vx = ((ball.x - keeper.x) / d2) * 320;
      ball.vy = ((ball.y - keeper.y) / d2) * 320;
      ball.vz = 60;
      keeper.dive = 0.35;
    }
  }
}

// Pick the best pass target: the teammate most open towards the attack.
export function bestPassTarget(team, passer, players, ball) {
  const attackDir = team.home === 'left' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const p of players) {
    if (p.team !== team || p === passer) continue;
    const forward = (p.x - passer.x) * attackDir;
    const d = dist(passer.x, passer.y, p.x, p.y);
    if (d < 40) continue;
    // Openness: distance to the nearest opponent.
    let nearestOpp = Infinity;
    for (const q of players) {
      if (q.team === team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    const score = forward * 1.4 + nearestOpp * 0.9 - d * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// Should this player shoot? Close enough, roughly on target, and the lane
// is not blocked by a defender standing between ball and goal.
export function shouldShoot(p, ball, players) {
  const goalX = p.team.home === 'left' ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = PITCH.y + PITCH.h / 2;
  const d = dist(ball.x, ball.y, goalX, goalY);
  if (d > 340) return false;
  let blocked = 0;
  for (const q of players) {
    if (q.team === p.team) continue;
    const midX = (ball.x + goalX) / 2;
    const midY = (ball.y + goalY) / 2;
    if (dist(q.x, q.y, midX, midY) < 46) blocked++;
  }
  return blocked === 0 || d < 170;
}

export function goalTarget(p, random) {
  const goalX = p.team.home === 'left' ? PITCH.x + PITCH.w : PITCH.x;
  const top = PITCH.y + PITCH.h / 2 - 62;
  const bottom = PITCH.y + PITCH.h / 2 + 62;
  // Aim for a corner, not the keeper's chest.
  return { x: goalX, y: random() < 0.5 ? top + random() * 22 : bottom - random() * 22 };
}

// One AI decision tick for a single outfield player.
export function aiDecide(p, ctx, dt) {
  const { ball, players, random } = ctx;
  p.think -= dt;
  const attackDir = p.team.home === 'left' ? 1 : -1;
  const hasBall = ball.owner === p;
  const nearestToBall = nearestTeammate(p.team, players, ball);

  if (p.role === 'GK') {
    keeperThink(p, ball, dt);
    return;
  }

  if (hasBall) {
    // With the ball: dribble upfield, pass if pressed, shoot if it is on.
    const goalX = p.team.home === 'left' ? PITCH.x + PITCH.w : PITCH.x;
    const goalY = PITCH.y + PITCH.h / 2;
    let nearestOpp = Infinity;
    for (const q of players) {
      if (q.team !== p.team) nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    if (shouldShoot(p, ball, players)) {
      const t = goalTarget(p, random);
      ctx.shoot(p, t.x, t.y, 0.55 + random() * 0.45);
      return;
    }
    if (nearestOpp < 52 && p.think <= 0) {
      const target = bestPassTarget(p.team, p, players, ball);
      if (target) {
        ctx.pass(p, target);
        p.think = 0.6 + random() * 0.5;
        return;
      }
    }
    const laneY = p.y + (random() - 0.5) * 30;
    steerTowards(p, p.x + attackDir * 120, Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.h - 30, laneY)), PHYSICS.playerSpeed * 0.86, dt);
    return;
  }

  if (nearestToBall === p) {
    // Closest to the ball presses it; everyone else holds shape.
    const closing = dist(p.x, p.y, ball.x, ball.y);
    const speed = closing > 200 ? PHYSICS.sprintSpeed * 0.92 : PHYSICS.playerSpeed * 1.02;
    steerTowards(p, ball.x, ball.y, speed, dt);
    if (closing < 30 && ball.owner && ball.owner.team !== p.team && p.think <= 0) {
      // Tackle from the front or side: a clean steal. From directly behind
      // the carrier the AI holds off most of the time — a late tackle
      // from behind is a foul, and endless fouls stop the match.
      const behind = p.team.home === 'left' ? p.x < ball.owner.x : p.x > ball.owner.x;
      if (!behind || random() < 0.25) {
        ctx.tackle(p);
        p.think = 0.8 + random() * 0.4;
      }
    }
    return;
  }

  // Off the ball: hold a support spot, drifting with the play.
  const spot = supportPosition(p.team, p.index, p.team.tactic, ball);
  const d = dist(p.x, p.y, spot.x, spot.y);
  steerTowards(p, spot.x, spot.y, d > 120 ? PHYSICS.playerSpeed : PHYSICS.playerSpeed * 0.55, dt);
}

export function nearestTeammate(team, players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function clampPlayer(p) {
  clampToPitch(p, 12);
}
