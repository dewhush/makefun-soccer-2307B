// Every tuning number and colour in one place. The game is drawn in a fixed 1280x720
// logical field and scaled to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds. */
export const STEP = 1 / 60;

/** The pitch rectangle: 1100x544, leaving room for goals, crowd and the scoreboard. */
export const PITCH = {
  x: 90,
  y: 118,
  w: 1100,
  h: 544,
  centerX: 640,
  centerY: 390,
  goalDepth: 28,
  goalMouth: 152,
  crossbar: 82,
  penaltyDepth: 170,
  penaltyWidth: 320,
  sixDepth: 64,
  sixWidth: 150,
  penaltySpot: 112,
  circle: 78,
  corner: 18,
};

/** Real seconds of play, shown as a 90:00 match clock (one real second is one match minute). */
export const MATCH = {
  seconds: 90,
  half: 45,
  goalBanner: 2.4,
  maxCharge: 0.9,
};

export const PLAYER = {
  radius: 11,
  speed: 196,
  sprintSpeed: 268,
  staminaMax: 100,
  staminaDrain: 24,
  staminaRegen: 16,
  controlRadius: 26,
  tackleRadius: 22,
  tackleChance: 0.5,
  tackleCooldown: 0.9,
  tackleRetry: 0.35,
  dribbleOffset: 14,
};

export const BALL = {
  radius: 8,
  friction: 0.9,
  airDrag: 0.05,
  gravity: 980,
  bounce: 0.55,
  pickupSpeed: 660,
  pickupHeight: 44,
  kickLock: 0.22,
};

export const SHOT = {
  minSpeed: 520,
  maxSpeed: 980,
  minVz: 90,
  maxVz: 330,
  spread: 0.34,
  range: 340,
};

export const PASS = {
  minSpeed: 300,
  maxSpeed: 620,
  lead: 0.85,
};

export const AI = {
  shootRange: 300,
  passPressure: 58,
  runPush: 0.1,
  supportPush: 0.05,
  pressDistance: 360,
  goalY: 0.34,
};

/** Team 0 is the left-hand side and attacks the right goal; team 1 attacks the left goal. */
export const TEAMS = [
  {
    name: 'Kancil FC',
    short: 'KAN',
    color: '#e23b3b',
    dark: '#801c1c',
    gk: '#f2c94c',
    numbers: [1, 4, 7, 9, 11],
  },
  {
    name: 'Komodo United',
    short: 'KOM',
    color: '#2f6bff',
    dark: '#173a99',
    gk: '#3fd6ae',
    numbers: [1, 3, 6, 8, 10],
  },
];

/** Formation slots, as fractions from a team's own goal to the opponent's. */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.5 },
  { role: 'MF', x: 0.42, y: 0.34 },
  { role: 'FW', x: 0.62, y: 0.62 },
  { role: 'FW', x: 0.8, y: 0.34 },
];

export const PALETTE = {
  backdrop: '#10141a',
  grass: '#2f7d3a',
  grassDark: '#2a7134',
  grassLight: '#34883f',
  line: '#eaf3ea',
  net: 'rgba(223, 236, 223, 0.45)',
  board: '#0b1014',
  boardEdge: '#26303a',
  text: '#f4f7f2',
  muted: '#98a3ad',
  yellow: '#ffe14d',
  red: '#ef5350',
  white: '#ffffff',
  black: '#101010',
  panel: 'rgba(8, 13, 18, 0.9)',
  panelEdge: 'rgba(244, 247, 242, 0.22)',
  goalFill: 'rgba(8, 13, 18, 0.55)',
  ballEdge: '#2b3038',
  playerShadow: 'rgba(0, 0, 0, 0.25)',
  gkText: '#17221a',
  staminaBg: 'rgba(6, 10, 14, 0.8)',
  staminaHigh: '#66d36e',
  staminaMid: '#f2c94c',
  staminaLow: '#ef5350',
  overlay: 'rgba(8, 13, 18, 0.16)',
  overlaySoft: 'rgba(8, 13, 18, 0.6)',
  overlayStrong: 'rgba(8, 13, 18, 0.62)',
  overlayDeep: 'rgba(8, 13, 18, 0.66)',
  bannerStroke: '#101418',
};

export const CROWD_COLOURS = ['#d94a4a', '#3c6ee8', '#e8c94a', '#e6e6e6', '#8b93a3', '#ef7d4a'];
export const CONFETTI_COLOURS = ['#ffe14d', '#ef5350', '#4fc3f7', '#7bf59a', '#ffffff', '#c792ea'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
