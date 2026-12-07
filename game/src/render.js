// render.js — everything the eye sees: the stadium bowl, the crowd, the
// marked pitch, the goals, the kits, the ball, the particles and the HUD.
// All drawing is plain canvas 2D, no images, so every screenshot is a real
// render of this code.
import { CANVAS_W, CANVAS_H, PITCH, GOAL_W, GOAL_H, GOAL_Y, TEAMS, TACTICS, PLAYER_R, BALL_R } from './config.js';
import { PHASES } from './match.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  draw(match) {
    const ctx = this.ctx;
    this.time += 1 / 60;
    this.drawStands(ctx, match);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawPlayers(ctx, match);
    this.drawBall(ctx, match);
    this.drawParticles(ctx, match);
    this.drawHud(ctx, match);
    if (match.phase === PHASES.TITLE) this.drawTitle(ctx, match);
    if (match.phase === PHASES.GOAL) this.drawGoalBanner(ctx, match);
    if (match.phase === PHASES.FOUL) this.drawFoulBanner(ctx, match);
    if (match.phase === PHASES.FULLTIME) this.drawFulltime(ctx, match);
  }

  drawStands(ctx, match) {
    // Stadium bowl: dark stands, floodlight glow, ad boards with the cup name.
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, '#0b1e33');
    g.addColorStop(0.5, '#102a44');
    g.addColorStop(1, '#0b1e33');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Floodlight glow in the corners.
    const glow = ctx.createRadialGradient(60, 30, 10, 60, 30, 320);
    glow.addColorStop(0, 'rgba(255,255,220,0.20)');
    glow.addColorStop(1, 'rgba(255,255,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 420, 300);
    const glow2 = ctx.createRadialGradient(CANVAS_W - 60, 30, 10, CANVAS_W - 60, 30, 320);
    glow2.addColorStop(0, 'rgba(255,255,220,0.20)');
    glow2.addColorStop(1, 'rgba(255,255,220,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(CANVAS_W - 420, 0, 420, 300);
    // The crowd: coloured dots that bounce when the energy is up.
    const jump = match.crowdEnergy * 7 + match.crowdJump * 9;
    for (const c of match.crowd) {
      const bob = Math.abs(Math.sin(this.time * c.speed + c.phase)) * jump;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y - bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ad boards naming the cup.
    const boards = ['VOLT CUP', 'STRIKER ENERGY', 'MAKE.FUN ARENA', 'TOP BIN COLA', 'NOODLE FC'];
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let bx = 90;
    for (const b of boards) {
      const w = ctx.measureText(b).width + 26;
      ctx.fillStyle = '#f8f9fa';
      roundRect(ctx, bx, 636, w, 24, 4);
      ctx.fill();
      ctx.fillStyle = '#0b1e33';
      ctx.fillText(b, bx + w / 2, 649);
      bx += w + 14;
    }
  }

  drawPitch(ctx) {
    const { x, y, w, h } = PITCH;
    // Mow stripes.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
      ctx.fillRect(x + (w / 10) * i, y, w / 10, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle with spot.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
    for (const side of [0, 1]) {
      const bx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(bx, bx + dir * 150), y + (h - 300) / 2, 150, 300);
      ctx.strokeRect(Math.min(bx, bx + dir * 62), y + (h - 190) / 2, 62, 190);
      ctx.beginPath();
      ctx.arc(bx + dir * 108, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx + dir * 150, y + h / 2, 58, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
      // Corner arcs.
      ctx.beginPath();
      ctx.arc(bx, side === 0 ? y : y, 12, 0, Math.PI / 2);
      ctx.stroke();
    }
  }

  drawGoals(ctx) {
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL_W : PITCH.x + PITCH.w;
      // Net: white mesh on a dark frame.
      ctx.fillStyle = 'rgba(10,20,35,0.55)';
      ctx.fillRect(gx, GOAL_Y, GOAL_W, GOAL_H);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL_Y + (GOAL_H / 5) * i);
        ctx.lineTo(gx + GOAL_W, GOAL_Y + (GOAL_H / 5) * i);
        ctx.stroke();
      }
      for (let i = 0; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + (GOAL_W / 2) * i, GOAL_Y);
        ctx.lineTo(gx + (GOAL_W / 2) * i, GOAL_Y + GOAL_H);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx + (side === 0 ? GOAL_W : 0), GOAL_Y);
      ctx.lineTo(gx + (side === 0 ? GOAL_W : 0), GOAL_Y + GOAL_H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_Y);
      ctx.lineTo(gx + GOAL_W, GOAL_Y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx, GOAL_Y + GOAL_H);
      ctx.lineTo(gx + GOAL_W, GOAL_Y + GOAL_H);
      ctx.stroke();
    }
  }

  drawPlayers(ctx, match) {
    for (const p of match.players) {
      const team = p.team;
      const isControlled = p === match.controlled && match.phase === PHASES.PLAY;
      // Selection ring + facing tick for the human's player.
      if (isControlled) {
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.faceX * 26, p.y + p.faceY * 26);
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      // Shadow, body, trim ring and shirt number.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x + 3, p.y + PLAYER_R * 0.8, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.kit;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R - 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      // Role tag above keepers and the controlled player.
      if (p.role === 'GK' || isControlled) {
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.fillStyle = isControlled ? '#ffd60a' : 'rgba(255,255,255,0.85)';
        ctx.fillText(isControlled ? 'YOU' : 'GK', p.x, p.y - PLAYER_R - 10);
      }
      // Dive flash for the keeper.
      if (p.dive > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER_R + 10 + (0.35 - p.dive) * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawBall(ctx, match) {
    const b = match.ball;
    // The ball's shadow stays on the grass while the ball itself rises.
    const scale = 1 - Math.min(0.45, b.z / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 6, BALL_R * scale, BALL_R * 0.45 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - b.z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
    ctx.stroke();
    // Classic pentagon patches so the ball reads at speed.
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath();
    ctx.arc(b.x, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + this.time * 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 6.2, by + Math.sin(a) * 6.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Motion streak when the ball flies.
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / speed) * 26, by - (b.vy / speed) * 26);
      ctx.lineTo(b.x - (b.vx / speed) * 6, by - (b.vy / speed) * 6);
      ctx.stroke();
    }
  }

  drawParticles(ctx, match) {
    for (const pt of match.particles) {
      const a = 1 - pt.t / pt.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  formatClock(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  drawHud(ctx, match) {
    // Scoreboard: big, centred, readable when the sheet is shrunk.
    const cx = CANVAS_W / 2;
    ctx.fillStyle = 'rgba(8,18,32,0.88)';
    roundRect(ctx, cx - 250, 8, 500, 62, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - 250, 8, 500, 62, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.volt.kit;
    ctx.fillText('VOLT', cx - 168, 32);
    ctx.fillStyle = TEAMS.storm.kit;
    ctx.fillText('STORM', cx + 168, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`${match.score.volt}  :  ${match.score.storm}`, cx, 34);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = match.clock <= 10 && match.phase === PHASES.PLAY ? '#ff5a5a' : '#ffd60a';
    ctx.fillText(this.formatClock(match.clock), cx, 58);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('VOLT CUP FINAL · 90 SECONDS', cx, 82);

    // Tactic chip, top left, with the current tactic's name.
    const tactic = TACTICS[match.tacticIndex];
    ctx.fillStyle = 'rgba(8,18,32,0.85)';
    roundRect(ctx, 12, 8, 218, 46, 8);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(`TACTIC [T]: ${tactic.label}`, 24, 26);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(tactic.hint, 24, 44);

    // Match stats chip, top right.
    ctx.fillStyle = 'rgba(8,18,32,0.85)';
    roundRect(ctx, CANVAS_W - 230, 8, 218, 46, 8);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`Shots  ${match.shots.volt} - ${match.shots.storm}`, CANVAS_W - 218, 25);
    ctx.fillText(`Passes ${match.passes.volt} - ${match.passes.storm}   Fouls ${match.fouls.volt} - ${match.fouls.storm}`, CANVAS_W - 218, 43);

    // Stamina bar + shot power bar, bottom left, over the controlled player.
    const p = match.controlled;
    if (p && match.phase === PHASES.PLAY) {
      ctx.fillStyle = 'rgba(8,18,32,0.85)';
      roundRect(ctx, 12, CANVAS_H - 56, 250, 44, 8);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`STAMINA #${p.num}`, 22, CANVAS_H - 42);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      roundRect(ctx, 110, CANVAS_H - 48, 140, 10, 5);
      ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#80ed99' : '#ff5a5a';
      roundRect(ctx, 110, CANVAS_H - 48, 140 * (p.stamina / 100), 10, 5);
      ctx.fill();
      if (match.charging) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText('SHOT POWER', 22, CANVAS_H - 22);
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        roundRect(ctx, 110, CANVAS_H - 28, 140, 10, 5);
        ctx.fill();
        ctx.fillStyle = match.shotCharge > 0.66 ? '#ff5a5a' : '#ffd60a';
        roundRect(ctx, 110, CANVAS_H - 28, 140 * match.shotCharge, 10, 5);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillText('Hold SPACE to charge a shot', 22, CANVAS_H - 22);
      }
    }

    // Event feed, bottom right.
    ctx.textAlign = 'right';
    ctx.font = '12px system-ui, sans-serif';
    let ly = CANVAS_H - 18;
    for (const line of match.log) {
      ctx.fillStyle = 'rgba(8,18,32,0.7)';
      const w = ctx.measureText(line).width + 16;
      roundRect(ctx, CANVAS_W - 12 - w, ly - 10, w, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, CANVAS_W - 20, ly);
      ly -= 22;
    }

    // Controls hint, bottom centre.
    ctx.textAlign = 'center';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('WASD / Arrows move · SHIFT sprint · X pass · SPACE shoot · C tackle · Q switch · T tactic · M mute · Click: pass / shoot', CANVAS_W / 2, CANVAS_H - 8);
  }

  drawTitle(ctx, match) {
    ctx.fillStyle = 'rgba(6,14,26,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('— VOLT CUP FINAL —', CANVAS_W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('VOLT STRIKERS', CANVAS_W / 2, 225);
    ctx.fillStyle = '#80ed99';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('5v5 arcade soccer · 90-second matches · 3 tactics · charged shots · stamina', CANVAS_W / 2, 285);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('You are VOLT (red) vs STORM (blue). First to the final whistle wins the cup.', CANVAS_W / 2, 330);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('WASD move · SHIFT sprint · X pass · SPACE hold to shoot · C tackle · Click to pass or shoot', CANVAS_W / 2, 375);
    const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', CANVAS_W / 2, 455);
    ctx.globalAlpha = 1;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('10 players · 2 goals · 1 ball · 90 seconds · no draws in the cup — win it in normal time', CANVAS_W / 2, 505);
    ctx.fillText('T switches tactic · M mutes the crowd · R restarts after full time', CANVAS_W / 2, 530);
  }

  drawGoalBanner(ctx, match) {
    const team = TEAMS[match.goalTeam || 'volt'];
    const scale = 1 + Math.sin(Math.min(1, match.phaseT * 3) * Math.PI) * 0.08;
    ctx.save();
    ctx.translate(CANVAS_W / 2, 300);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = team.kit;
    ctx.fillText('GOAL!', 0, 0);
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${team.fullName} — ${match.score.volt} : ${match.score.storm}`, 0, 78);
    ctx.restore();
  }

  drawFoulBanner(ctx, match) {
    ctx.fillStyle = 'rgba(8,18,32,0.85)';
    roundRect(ctx, CANVAS_W / 2 - 300, 250, 600, 64, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(match.foulText, CANVAS_W / 2, 282);
  }

  drawFulltime(ctx, match) {
    ctx.fillStyle = 'rgba(6,14,26,0.78)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const winner = match.score.volt > match.score.storm ? 'volt' : match.score.storm > match.score.volt ? 'storm' : null;
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('FULL TIME', CANVAS_W / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(`${match.score.volt}  —  ${match.score.storm}`, CANVAS_W / 2, 225);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = winner ? TEAMS[winner].kit : '#ffffff';
    ctx.fillText(
      winner ? `${TEAMS[winner].fullName.toUpperCase()} WIN THE VOLT CUP!` : 'A DRAW — THE CUP IS SHARED!',
      CANVAS_W / 2, 285,
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText(`Shots ${match.shots.volt} - ${match.shots.storm}   ·   Passes ${match.passes.volt} - ${match.passes.storm}   ·   Fouls ${match.fouls.volt} - ${match.fouls.storm}`, CANVAS_W / 2, 340);
    const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText('PRESS R OR ENTER TO PLAY AGAIN', CANVAS_W / 2, 420);
    ctx.globalAlpha = 1;
  }
}
