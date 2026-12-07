// match.js — the match itself: phases, kickoff, goals, fouls, stamina,
// tactics, the clock, and the final whistle. It owns all mutable state.
import {
  PITCH, MATCH_SECONDS, TEAM_SIZE, PLAYER_R, BALL_R, TEAMS, TACTICS,
  FORMATION, PHYSICS, CROWD_COUNT, DEMO_SEED,
} from './config.js';
import { stepBall, collidePlayerBall, separatePlayers, kickBall, clampToPitch, dist, mulberry32 } from './physics.js';
import { aiDecide, nearestTeammate, bestPassTarget, goalTarget, clampPlayer } from './ai.js';

export const PHASES = {
  TITLE: 'title',
  PLAY: 'play',
  GOAL: 'goal',
  FOUL: 'foul',
  FULLTIME: 'fulltime',
};

export class Match {
  constructor(sounds) {
    this.sounds = sounds;
    this.random = mulberry32(DEMO_SEED);
    this.phase = PHASES.TITLE;
    this.phaseT = 0;
    this.score = { volt: 0, storm: 0 };
    this.clock = MATCH_SECONDS;
    this.tacticIndex = 1; // BALANCED by default
    this.controlled = null; // the Volt player the human drives
    this.shotCharge = 0;
    this.charging = false;
    this.foulText = '';
    this.goalScorer = null;
    this.goalTeam = null;
    this.shots = { volt: 0, storm: 0 };
    this.passes = { volt: 0, storm: 0 };
    this.fouls = { volt: 0, storm: 0 };
    this.crowdEnergy = 0; // 0 calm .. 1 roaring, decays over time
    this.crowdJump = 0; // crowd bounce phase after a goal
    this.demoMode = false; // AI drives all 10 players (headless playtest)
    this.particles = [];
    this.log = []; // short event feed shown under the scoreboard
    this.teams = {
      volt: { ...TEAMS.volt, tactic: TACTICS[this.tacticIndex].id, key: 'volt' },
      storm: { ...TEAMS.storm, tactic: 'balanced', key: 'storm' },
    };
    this.players = [];
    this.ball = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null };
    this.buildCrowd();
    this.resetPositions('volt');
  }

  buildCrowd() {
    const rnd = mulberry32(DEMO_SEED + 7);
    this.crowd = [];
    for (let i = 0; i < CROWD_COUNT; i++) {
      const side = i % 4; // 0 top, 1 bottom, 2 left, 3 right
      let x;
      let y;
      if (side === 0) { x = 40 + rnd() * 1200; y = 26 + rnd() * 52; }
      else if (side === 1) { x = 40 + rnd() * 1200; y = 636 + rnd() * 52; }
      else if (side === 2) { x = 18 + rnd() * 34; y = 90 + rnd() * 540; }
      else { x = 1228 + rnd() * 34; y = 90 + rnd() * 540; }
      const palette = ['#ff5a5a', '#ffd60a', '#4cc9f0', '#f72585', '#80ed99', '#ffffff', '#ff9f1c', '#b5179e'];
      this.crowd.push({ x, y, color: palette[Math.floor(rnd() * palette.length)], phase: rnd() * Math.PI * 2, speed: 1.5 + rnd() * 2.5 });
    }
  }

  resetPositions(kickoffTeam) {
    this.players = [];
    for (const [key, team] of Object.entries(this.teams)) {
      for (let i = 0; i < TEAM_SIZE; i++) {
        const f = FORMATION[i];
        const mirror = team.home === 'right';
        const fx = mirror ? 1 - f.x : f.x;
        const x = PITCH.x + fx * PITCH.w;
        const y = PITCH.y + f.y * PITCH.h;
        this.players.push({
          index: i, role: f.role, team, x, y, vx: 0, vy: 0,
          faceX: team.home === 'left' ? 1 : -1, faceY: 0,
          stamina: 100, tackleCd: 0, think: 0, dive: 0, num: i + 1,
        });
      }
    }
    const kick = this.players.find((p) => p.team.key === kickoffTeam && p.role === 'FW');
    this.ball.x = PITCH.x + PITCH.w / 2;
    this.ball.y = PITCH.y + PITCH.h / 2;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.owner = kick;
    this.ball.lastTouch = kickoffTeam;
    if (kick) {
      kick.x = this.ball.x - (kick.team.home === 'left' ? 22 : -22);
      kick.y = this.ball.y - 6;
    }
    this.pickControlled();
  }

  pickControlled() {
    const volt = this.players.filter((p) => p.team.key === 'volt' && p.role !== 'GK');
    const nearest = nearestTeammate(this.teams.volt, this.players, this.ball) || volt[0];
    this.controlled = nearest;
  }

  startMatch() {
    this.score = { volt: 0, storm: 0 };
    this.clock = MATCH_SECONDS;
    this.shots = { volt: 0, storm: 0 };
    this.passes = { volt: 0, storm: 0 };
    this.fouls = { volt: 0, storm: 0 };
    this.log = [];
    this.particles = [];
    this.phase = PHASES.PLAY;
    this.phaseT = 0;
    this.resetPositions('volt');
    this.sounds.ensure();
    this.sounds.whistle(false);
    this.addLog('Kickoff — Volt Strikers attack left to right');
  }

  addLog(text) {
    this.log.unshift(text);
    if (this.log.length > 4) this.log.pop();
  }

  cycleTactic() {
    this.tacticIndex = (this.tacticIndex + 1) % TACTICS.length;
    const t = TACTICS[this.tacticIndex];
    this.teams.volt.tactic = t.id;
    this.addLog(`Tactic: ${t.label} — ${t.hint}`);
    this.sounds.blip(880);
  }

  pass(from, target) {
    if (!target) return;
    kickBall(from, this.ball, target.x, target.y, 0.32, 0);
    this.passes[from.team.key]++;
    this.sounds.kick(0.35);
    this.pickControlled();
  }

  shoot(from, tx, ty, power) {
    kickBall(from, this.ball, tx, ty, power, 1);
    this.shots[from.team.key]++;
    this.sounds.kick(power);
    this.pickControlled();
  }

  tackle(p) {
    if (p.tackleCd > 0 || !this.ball.owner || this.ball.owner.team === p.team) return;
    p.tackleCd = PHYSICS.tackleCooldown;
    const owner = this.ball.owner;
    const d = dist(p.x, p.y, owner.x, owner.y);
    if (d < PHYSICS.tackleRange + 12) {
      // A late tackle from behind is a foul: the tackler is behind the
      // ball-carrier relative to the direction its team attacks.
      const behind = p.team.home === 'left' ? p.x < owner.x : p.x > owner.x;
      if (behind && this.random() < PHYSICS.foulChanceOnLateTackle) {
        this.fouls[p.team.key]++;
        this.phase = PHASES.FOUL;
        this.phaseT = 0;
        this.foulText = `${p.team.name} foul — late tackle! Free kick ${owner.team.name}.`;
        this.addLog(this.foulText);
        this.sounds.whistle(false);
        this.ball.x = owner.x;
        this.ball.y = owner.y;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.owner = null;
        return;
      }
      this.ball.owner = p;
      this.ball.vx = p.vx * 0.6;
      this.ball.vy = p.vy * 0.6;
      this.sounds.kick(0.3);
    }
  }

  onGoal(teamKey) {
    this.score[teamKey]++;
    this.goalTeam = teamKey;
    this.goalScorer = this.ball.lastTouch;
    this.phase = PHASES.GOAL;
    this.phaseT = 0;
    this.crowdEnergy = 1;
    this.crowdJump = 1;
    this.spawnConfetti(teamKey);
    this.sounds.goalCheer();
    this.sounds.crowdSwell(0.14, 2.4);
    this.sounds.whistle(false);
    this.addLog(`GOAL! ${TEAMS[teamKey].fullName} score — ${this.score.volt} : ${this.score.storm}`);
  }

  spawnConfetti(teamKey) {
    const gx = teamKey === 'volt' ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2;
    const colors = teamKey === 'volt' ? ['#ff3b30', '#ffd60a', '#ffffff'] : ['#0a84ff', '#ffffff', '#80ed99'];
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        x: gx, y: gy,
        vx: (this.random() - 0.5) * 520,
        vy: -80 - this.random() * 420,
        life: 1.2 + this.random() * 0.9,
        t: 0,
        color: colors[i % colors.length],
        size: 3 + this.random() * 4,
      });
    }
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 480 * dt;
      pt.vx *= 0.98;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life);
  }

  // The human's frame: move, sprint, pass, charge a shot, tackle, tactic.
  updateHuman(input, dt) {
    const p = this.controlled;
    if (!p || this.phase !== PHASES.PLAY) return;
    input.poll();
    let speed = PHYSICS.playerSpeed;
    const wantsSprint = input.sprint && p.stamina > 1 && (input.moveX !== 0 || input.moveY !== 0);
    if (wantsSprint) {
      speed = PHYSICS.sprintSpeed;
      p.stamina = Math.max(0, p.stamina - PHYSICS.sprintStaminaDrain * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + PHYSICS.staminaRegen * dt);
    }
    // Touch drag steers the player towards the finger.
    if (input.touchDrag) {
      const dx = input.touchDrag.x - p.x;
      const dy = input.touchDrag.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        p.vx = (dx / d) * speed;
        p.vy = (dy / d) * speed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.faceX = dx / d;
        p.faceY = dy / d;
      }
    } else if (input.moveX !== 0 || input.moveY !== 0) {
      p.vx = input.moveX * speed;
      p.vy = input.moveY * speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.faceX = input.moveX;
      p.faceY = input.moveY;
    } else {
      p.vx *= 0.82;
      p.vy *= 0.82;
    }
    clampPlayer(p);

    // Mouse click: pass towards the click, or shoot if the click is near a goal.
    if (input.consumeClick()) {
      this.sounds.ensure();
      if (this.ball.owner === p) {
        const nearGoal = Math.abs(input.pointer.x - PITCH.x) < 190 || Math.abs(input.pointer.x - (PITCH.x + PITCH.w)) < 190;
        if (nearGoal) {
          const goalX = p.team.home === 'left' ? PITCH.x + PITCH.w : PITCH.x;
          this.shoot(p, goalX, PITCH.y + PITCH.h / 2 + (this.random() - 0.5) * 90, 0.85);
        } else {
          const target = bestPassTarget(p.team, p, this.players, this.ball);
          if (target) this.pass(p, target);
        }
      }
    }

    if (this.ball.owner === p) {
      // X: quick pass to the most open teammate. C: slide tackle (defence).
      if (input.wasPressed('x')) {
        const target = bestPassTarget(p.team, p, this.players, this.ball);
        if (target) this.pass(p, target);
      }
      // Space: hold to charge a shot, release to fire. The ball rises.
      if (input.shootHeld) {
        this.charging = true;
        this.shotCharge = Math.min(1, this.shotCharge + dt / PHYSICS.shotChargeTime);
      } else if (this.charging) {
        this.charging = false;
        const t = goalTarget(p, this.random);
        this.shoot(p, t.x, t.y, 0.25 + this.shotCharge * 0.75);
        this.shotCharge = 0;
      }
    } else {
      this.charging = false;
      this.shotCharge = 0;
      if (input.wasPressed('c')) this.tackle(p);
      // Switch control to the Volt player nearest the ball.
      if (input.wasPressed('q') || input.wasPressed('Tab')) this.pickControlled();
    }
    if (input.wasPressed('t')) this.cycleTactic();
    if (input.wasPressed('m')) this.sounds.toggleMute();
  }

  update(dt) {
    this.phaseT += dt;
    this.crowdEnergy = Math.max(0, this.crowdEnergy - dt * 0.25);
    this.crowdJump = Math.max(0, this.crowdJump - dt * 0.4);
    this.updateParticles(dt);
    for (const p of this.players) {
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.dive > 0) p.dive -= dt;
    }

    if (this.phase === PHASES.GOAL && this.phaseT > 2.6) {
      // After the celebration, kick off again with the conceding team.
      const conceded = this.goalTeam === 'volt' ? 'storm' : 'volt';
      this.resetPositions(conceded);
      this.phase = PHASES.PLAY;
      this.phaseT = 0;
      this.sounds.whistle(false);
      return;
    }
    if (this.phase === PHASES.FOUL && this.phaseT > 2.2) {
      this.phase = PHASES.PLAY;
      this.phaseT = 0;
      return;
    }
    if (this.phase !== PHASES.PLAY) return;

    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.phase = PHASES.FULLTIME;
      this.phaseT = 0;
      this.sounds.whistle(true);
      this.sounds.crowdSwell(0.1, 2);
      const winner = this.score.volt > this.score.storm ? 'volt' : this.score.storm > this.score.volt ? 'storm' : null;
      this.addLog(winner ? `Full time — ${TEAMS[winner].fullName} win ${this.score.volt}:${this.score.storm}` : `Full time — draw ${this.score.volt}:${this.score.storm}`);
      return;
    }

    // Ball ownership: a loose ball is trapped by the first player it touches.
    const goalTeam = stepBall(this.ball, dt);
    if (goalTeam) {
      this.onGoal(goalTeam);
      return;
    }
    for (const p of this.players) {
      if (this.ball.owner === p) {
        // The ball rides at the owner's feet.
        this.ball.x = p.x + p.faceX * (PLAYER_R + 4);
        this.ball.y = p.y + p.faceY * (PLAYER_R + 4);
        this.ball.z = 0;
        this.ball.vx = 0;
        this.ball.vy = 0;
      } else if (collidePlayerBall(p, this.ball)) {
        const speed = Math.hypot(this.ball.vx, this.ball.vy);
        if (speed < 420) {
          this.ball.owner = p;
          this.ball.lastTouch = p.team.key;
          if (p.team.key === 'volt') this.pickControlled();
        }
      }
    }

    // AI drives everyone except the human-controlled Volt player.
    // In demo mode there is no human: the AI drives all ten.
    const ctx = {
      ball: this.ball,
      players: this.players,
      random: this.random,
      pass: (from, target) => this.pass(from, target),
      shoot: (from, tx, ty, power) => this.shoot(from, tx, ty, power),
      tackle: (p) => this.tackle(p),
    };
    for (const p of this.players) {
      if (p === this.controlled && !this.demoMode) continue;
      aiDecide(p, ctx, dt);
      clampPlayer(p);
    }
    // Keep bodies apart.
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        separatePlayers(this.players[i], this.players[j]);
      }
    }
    // The human's team auto-switches control to whoever is nearest the ball.
    // Not in demo mode: nobody is controlled there.
    if (!this.demoMode && (!this.ball.owner || this.ball.owner.team.key === 'volt')) {
      const nearest = nearestTeammate(this.teams.volt, this.players, this.ball);
      if (nearest && nearest !== this.controlled) this.controlled = nearest;
    }
  }

  // Build a staged scene for screenshots: deterministic, no input needed.
  setScene(scene) {
    this.random = mulberry32(DEMO_SEED);
    this.score = { volt: 2, storm: 1 };
    this.shots = { volt: 7, storm: 5 };
    this.passes = { volt: 18, storm: 14 };
    this.fouls = { volt: 1, storm: 2 };
    this.clock = 34;
    this.phase = PHASES.PLAY;
    this.phaseT = 0;
    this.crowdEnergy = 0.25;
    this.particles = [];
    if (scene === 'title') {
      this.phase = PHASES.TITLE;
      this.score = { volt: 0, storm: 0 };
      this.shots = { volt: 0, storm: 0 };
      this.passes = { volt: 0, storm: 0 };
      this.fouls = { volt: 0, storm: 0 };
      this.log = [];
      this.clock = MATCH_SECONDS;
      this.resetPositions('volt');
      return;
    }
    if (scene === 'goal') {
      this.resetPositions('storm');
      this.goalTeam = 'volt';
      this.phase = PHASES.GOAL;
      this.phaseT = 1.1;
      this.crowdEnergy = 1;
      this.crowdJump = 1;
      this.spawnConfetti('volt');
      this.ball.x = PITCH.x + PITCH.w - 8;
      this.ball.y = PITCH.y + PITCH.h / 2 + 10;
      this.ball.z = 0;
      this.ball.owner = null;
      return;
    }
    if (scene === 'fulltime') {
      this.score = { volt: 3, storm: 2 };
      this.clock = 0;
      this.phase = PHASES.FULLTIME;
      this.phaseT = 0.4;
      this.resetPositions('volt');
      return;
    }
    // Default scene: a live mid-match moment, Volt pressing the Storm box.
    this.resetPositions('volt');
    const fw = this.players.find((p) => p.team.key === 'volt' && p.role === 'FW' && p.index === 3);
    const df = this.players.find((p) => p.team.key === 'storm' && p.role === 'DF');
    if (fw) {
      fw.x = PITCH.x + PITCH.w * 0.78;
      fw.y = PITCH.y + PITCH.h * 0.42;
      fw.faceX = 1;
      fw.faceY = 0.1;
    }
    if (df) {
      df.x = PITCH.x + PITCH.w * 0.86;
      df.y = PITCH.y + PITCH.h * 0.5;
    }
    this.ball.owner = fw;
    this.ball.x = fw.x + 20;
    this.ball.y = fw.y + 4;
    this.controlled = fw;
    this.clock = 34;
  }
}
