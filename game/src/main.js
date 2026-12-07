// main.js — the entry point of the game: boot, the fixed-step loop, the
// title / play / full-time flow, and the staged-scene hooks the screenshots
// and the headless playtest drive. Everything else lives in its own file.
import { mulberry32 } from './physics.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Match, PHASES } from './match.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
const debugEl = document.getElementById('debug-state');
const sounds = new SoundBank();
const input = new Input(canvas);
const match = new Match(sounds);
const renderer = new Renderer(canvas);

let last = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let fps = 0;

// A staged scene (?scene=title|kickoff|goal|fulltime) renders a fixed,
// deterministic moment of the match — used for the entry's screenshots.
// ?demo=1 lets the AI play both sides so a headless playtest can watch
// goals happen with no human input.
// The debug readout is hidden unless ?debug=1: screenshots must show only
// the game itself, never a test overlay.
const params = new URLSearchParams(location.search);
const showDebug = params.get('debug') === '1';
if (!showDebug) debugEl.style.display = 'none';
const scene = params.get('scene');
const demo = params.get('demo') === '1';
// ?seed=N re-seeds the match so a headless playtest can sample different
// matches; the staged screenshots always use the fixed DEMO_SEED.
const seedParam = Number(params.get('seed'));
if (Number.isFinite(seedParam) && seedParam !== 0) match.random = mulberry32(seedParam);
if (scene) {
  match.setScene(scene);
} else if (demo) {
  match.startMatch();
  match.demoMode = true;
}

function updateDebugState() {
  if (!debugEl || !showDebug) return;
  debugEl.textContent = JSON.stringify({
    phase: match.phase,
    score: match.score,
    clock: Math.round(match.clock * 10) / 10,
    shots: match.shots,
    passes: match.passes,
    fouls: match.fouls,
    ball: { x: Math.round(match.ball.x), y: Math.round(match.ball.y), z: Math.round(match.ball.z) },
    controlled: match.controlled ? match.controlled.num : null,
    fps,
  });
}

// Exposed for the headless playtest: read the match, or drive it.
window.__soccer = {
  match,
  start: () => match.startMatch(),
  scene: (name) => match.setScene(name),
  demo: () => {
    match.demoMode = true;
    match.startMatch();
  },
};

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    fps = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0;
    fpsFrames = 0;
  }

  if (match.phase === PHASES.TITLE) {
    if (input.wasPressed('Enter') || input.consumeClick()) {
      sounds.ensure();
      sounds.blip(880);
      match.startMatch();
    }
  } else if (match.phase === PHASES.FULLTIME) {
    if (input.wasPressed('r') || input.wasPressed('R') || input.wasPressed('Enter') || input.consumeClick()) {
      sounds.blip(880);
      match.startMatch();
    }
  } else if (match.phase === PHASES.PLAY) {
    if (demo || match.demoMode) {
      // In demo mode the human's player is AI-driven too.
      match.controlled = null;
    } else {
      match.updateHuman(input, dt);
    }
    if (input.wasPressed('m')) sounds.toggleMute();
  }

  // In demo mode the controlled slot stays empty so aiDecide drives all 10.
  match.update(dt);
  renderer.draw(match);
  updateDebugState();
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
