// Lumen Labyrinth — floors, themes and tuning.
// Twelve floors in four wings of the Sunken Observatory. Each wing repaints
// the stone, and every floor grows, braids fewer loops, and wakes more
// guardians, so the route — not just the size — gets harder.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const CELL = 36; // world pixels per maze cell

export const THEMES = [
  {
    wing: 'Verdant Gate',
    floor: '#1d2b22', floorAlt: '#22352a', wall: '#3f6b4a', wallTop: '#5d9a6c',
    wallEdge: '#16241a', accent: '#ffd166', glow: '#ffe9a8', fog: 'rgba(6,14,9,0.55)',
    banner: '#8fe3a8',
  },
  {
    wing: 'Ember Vaults',
    floor: '#2b1d1a', floorAlt: '#35231f', wall: '#7a4632', wallTop: '#b06a44',
    wallEdge: '#211310', accent: '#ffb703', glow: '#ffe3a3', fog: 'rgba(16,7,5,0.55)',
    banner: '#ffb38a',
  },
  {
    wing: 'Tidal Archive',
    floor: '#16242e', floorAlt: '#1b2d39', wall: '#2f5d73', wallTop: '#4a8dab',
    wallEdge: '#0d1820', accent: '#7bf1d3', glow: '#d8fff2', fog: 'rgba(4,12,18,0.55)',
    banner: '#8ad8ff',
  },
  {
    wing: 'Violet Observatory',
    floor: '#221a33', floorAlt: '#2a2040', wall: '#563d7a', wallTop: '#7f5cae',
    wallEdge: '#150f22', accent: '#ffd166', glow: '#fff3c4', fog: 'rgba(10,6,20,0.55)',
    banner: '#d3a6ff',
  },
];

const FLOOR_NAMES = [
  'Gatehouse', 'Moss Stair', 'Root Cellar',
  'Kiln Passage', 'Cinder Gallery', 'Magma Seal',
  'Flooded Stacks', 'Pearl Corridor', 'Deep Reading Room',
  'Star Chart Hall', 'Orrery Ring', 'The Sunken Dome',
];

// floorSpec(i) -> everything startFloor needs for floor i (0-based).
export function floorSpec(i) {
  const tier = Math.floor(i / 3);
  const cols = 17 + i * 2;              // 17 .. 39 cells wide
  const rows = 13 + Math.floor(i * 1.4); // 13 .. 28 cells tall
  return {
    index: i,
    number: i + 1,
    name: FLOOR_NAMES[i],
    theme: THEMES[tier],
    cols: cols % 2 ? cols : cols + 1,
    rows: rows % 2 ? rows : rows + 1,
    braid: Math.max(0.04, 0.22 - i * 0.016), // loops removed: fewer escapes later
    shardsNeeded: 3 + Math.floor(i / 2),     // 3 .. 8 lumen shards unseal the exit
    shardsPlaced: 5 + Math.floor(i / 2),
    guardians: Math.min(5, Math.floor(i / 2) + (i > 0 ? 1 : 0)),
    guardianSpeed: 2.05 + i * 0.14,          // cells per second
    traps: 3 + i * 2,
    par: 55 + i * 22,                        // seconds; beating par pays a bonus
  };
}

export const TOTAL_FLOORS = 12;

export const TOOLS = [
  { id: 'pulse', key: 'SPACE / right-click', name: 'Lumen Pulse', blurb: 'reveals the map around you and points to the nearest shard' },
  { id: 'breaker', key: 'E', name: 'Wall Breaker', blurb: 'smashes the wall you face — one charge, one new route' },
  { id: 'dash', key: 'SHIFT', name: 'Lantern Dash', blurb: 'a burst of speed that drains and refills the stamina ring' },
  { id: 'path', key: 'click a tile', name: 'Wayfinder Path', blurb: 'click any seen floor and your keeper walks the route' },
  { id: 'crumbs', key: 'automatic', name: 'Chalk Trail', blurb: 'your explored map fills in and your trail fades behind you' },
];

export const SCORE = {
  shard: 250,
  tool: 120,
  heart: 150,
  floorClear: 1000,
  parBonusPerSecond: 15,
  trapPenaltySeconds: 2,
  guardianPenaltySeconds: 3,
};
