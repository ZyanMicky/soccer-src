// config.js — every tunable number of Volt Strikers lives here.
// One clear job: constants for the pitch, the teams, the match and the feel.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch sits inside a crowd ring so the crowd is visible in every shot.
export const PITCH = { x: 70, y: 96, w: 1140, h: 528 };
export const GOAL_W = 30; // goal mouth depth drawn outside the pitch
export const GOAL_H = 150; // goal mouth height
export const GOAL_Y = PITCH.y + (PITCH.h - GOAL_H) / 2;

export const MATCH_SECONDS = 90; // a full match lasts 90 seconds
export const TEAM_SIZE = 5; // 5v5: 1 keeper, 2 defenders, 2 attackers
export const PLAYER_R = 15;
export const BALL_R = 9;

export const TEAMS = {
  volt: {
    name: 'VOLT',
    fullName: 'Volt Strikers',
    kit: '#ff3b30',
    kitDark: '#b3120e',
    trim: '#ffd60a',
    home: 'left',
  },
  storm: {
    name: 'STORM',
    fullName: 'Storm Rovers',
    kit: '#0a84ff',
    kitDark: '#084a9e',
    trim: '#ffffff',
    home: 'right',
  },
};

export const TACTICS = [
  { id: 'attack', label: 'ATTACKING', hint: 'Push up, press high, shoot early' },
  { id: 'balanced', label: 'BALANCED', hint: 'Hold shape, pick the pass' },
  { id: 'defend', label: 'DEFENSIVE', hint: 'Sit deep, hit on the break' },
];

// Formation spots, in pitch fractions (x along the pitch, y across it).
// Keeper, two defenders, two attackers — mirrored for the right-hand team.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.24 },
  { role: 'DF', x: 0.26, y: 0.76 },
  { role: 'FW', x: 0.52, y: 0.3 },
  { role: 'FW', x: 0.52, y: 0.7 },
];

export const PHYSICS = {
  playerSpeed: 235, // px per second at a jog
  sprintSpeed: 330,
  sprintStaminaDrain: 34, // per second while sprinting
  staminaRegen: 16, // per second while not sprinting
  ballFriction: 0.92, // per second, exponential
  ballMaxSpeed: 980,
  passSpeed: 620,
  shotSpeed: 880,
  shotChargeTime: 0.9, // seconds to reach full power
  tackleRange: 34,
  tackleCooldown: 1.4,
  foulChanceOnLateTackle: 0.3,
  keeperReach: 46,
  aiReaction: 0.12,
};

export const CROWD_ROWS = 3;
export const CROWD_COUNT = 420;

// Deterministic demo seed so staged screenshots render the same every run.
export const DEMO_SEED = 20261207;
