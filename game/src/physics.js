// physics.js — the ball and the players: movement, friction, collisions,
// goalmouths, posts and the rising shot. Pure functions over plain state.
import { PITCH, GOAL_W, GOAL_H, GOAL_Y, PHYSICS, BALL_R, PLAYER_R } from './config.js';

export function clampToPitch(p, margin = 0) {
  p.x = Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.w - margin, p.x));
  p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.h - margin, p.y));
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Seeded PRNG (mulberry32) so staged scenes render identically every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Step the ball one frame: friction, wall bounces, goal detection, posts.
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height is a separate axis: a shot rises, then falls back to the grass.
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 520 * dt; // gravity pulls the ball back down
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const drag = Math.pow(PHYSICS.ballFriction, dt * 60);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Goal mouths: the ball may cross the line only between the posts.
  // Volt defends the left goal, Storm the right — crossing a line scores
  // for the team attacking that end.
  const inMouth = ball.y > GOAL_Y && ball.y < GOAL_Y + GOAL_H;
  if (ball.x - BALL_R <= PITCH.x - GOAL_W) {
    if (inMouth && ball.z < 46) return 'storm'; // into Volt's goal: Storm scores
    ball.x = PITCH.x - GOAL_W + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.55;
    return bouncePost(ball);
  }
  if (ball.x + BALL_R >= PITCH.x + PITCH.w + GOAL_W) {
    if (inMouth && ball.z < 46) return 'volt'; // into Storm's goal: Volt scores
    ball.x = PITCH.x + PITCH.w + GOAL_W - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    return bouncePost(ball);
  }
  if (ball.x - BALL_R < PITCH.x) {
    if (!inMouth) {
      ball.x = PITCH.x + BALL_R;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.x + BALL_R > PITCH.x + PITCH.w) {
    if (!inMouth) {
      ball.x = PITCH.x + PITCH.w - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.y - BALL_R < PITCH.y) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL_R > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

// A ball hitting a goalpost pings off at a sharp angle.
function bouncePost(ball) {
  const postTop = { x: ball.x < PITCH.x + PITCH.w / 2 ? PITCH.x : PITCH.x + PITCH.w, y: GOAL_Y };
  const postBot = { x: postTop.x, y: GOAL_Y + GOAL_H };
  for (const post of [postTop, postBot]) {
    const d = dist(ball.x, ball.y, post.x, post.y);
    if (d < BALL_R + 5 && d > 0.01) {
      const nx = (ball.x - post.x) / d;
      const ny = (ball.y - post.y) / d;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      ball.vx *= 0.7;
      ball.vy *= 0.7;
    }
  }
  return null;
}

// A player body-checks the ball: soft trap when slow, hard knock when fast.
export function collidePlayerBall(player, ball) {
  const d = dist(player.x, player.y, ball.x, ball.y);
  const reach = PLAYER_R + BALL_R + 2;
  if (d >= reach || ball.z > 26) return false;
  const nx = d > 0.01 ? (ball.x - player.x) / d : 1;
  const ny = d > 0.01 ? (ball.y - player.y) / d : 0;
  const speed = Math.hypot(ball.vx, ball.vy);
  const push = Math.max(60, speed * 0.35);
  ball.vx = nx * push + player.vx * 0.5;
  ball.vy = ny * push + player.vy * 0.5;
  ball.x = player.x + nx * reach;
  ball.y = player.y + ny * reach;
  return true;
}

// Keep two players from overlapping.
export function separatePlayers(a, b) {
  const d = dist(a.x, a.y, b.x, b.y);
  const min = PLAYER_R * 2 - 2;
  if (d >= min || d < 0.01) return;
  const nx = (b.x - a.x) / d;
  const ny = (b.y - a.y) / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

// Kick the ball from a player towards a target point with a given power.
// A charged shot also gives the ball height so it rises over defenders.
export function kickBall(from, ball, tx, ty, power, lift = 0) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = 260 + power * (PHYSICS.shotSpeed - 260);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift * (60 + power * 190);
  ball.x = from.x + (dx / d) * (PLAYER_R + BALL_R + 2);
  ball.y = from.y + (dy / d) * (PLAYER_R + BALL_R + 2);
  ball.owner = null;
  ball.lastTouch = from.team;
}
