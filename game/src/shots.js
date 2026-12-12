// Screenshot staging (?shot=cover|menu|deep|clear&seed=1).
// Each shot is a real run of the game's own code, walked to a telling
// moment: the keeper mid-maze with the map half-filled and a guardian
// closing in, the menu over the first floor, a deep violet floor with
// the exit unsealed, and a floor-clear tally. Nothing is composited.

import { findPath } from './maze.js';
import { revealAround, startFloor } from './world.js';

function exploreRoute(run, gx, gy, radius = 2) {
  const f = run.floor;
  const path = findPath(f.grid, f.start[0], f.start[1], gx, gy) || [];
  for (const [x, y] of path) revealAround(run, x, y, radius);
  return path;
}

function placeKeeper(run, cell) {
  const p = run.floor.player;
  p.x = cell[0] + 0.5;
  p.y = cell[1] + 0.5;
  p.cellX = cell[0];
  p.cellY = cell[1];
  p.facing = { x: 1, y: 0 };
  p.stamina = 0.72;
  revealAround(run, cell[0], cell[1], 3);
}

function stageCover(run) {
  // Floor 4, Ember Vaults: three shards in, one to go, guardian hunting.
  startFloor(run, 3);
  const f = run.floor;
  run.score = 2840;
  run.hearts = 3;
  for (const shard of f.shards.slice(0, 3)) exploreRoute(run, shard.x, shard.y, 1);
  const exitPath = exploreRoute(run, f.exit.x, f.exit.y, 1);
  f.shards.forEach((shard, i) => { shard.taken = i < 3; });
  f.shardsCarried = 3;
  f.elapsed = 72.4;
  f.penalty = 2;
  f.steps = 214;
  f.pulses = 3;
  f.breakers = 2;
  // Stand partway back from the exit so keeper, exit beacon, a remaining
  // shard and the hunting guardian share the frame.
  const stand = exitPath[Math.max(0, exitPath.length - 9)] || f.start;
  placeKeeper(run, stand);
  const nearShard = f.shards.find((s) => !s.taken);
  if (nearShard) revealAround(run, nearShard.x, nearShard.y, 2);
  if (f.guardians[0]) {
    const g = f.guardians[0];
    const gp = exitPath[Math.max(0, exitPath.length - 15)] || stand;
    g.x = gp[0] + 0.5; g.y = gp[1] + 0.5; g.cellX = gp[0]; g.cellY = gp[1];
    g.alert = 2.5;
    revealAround(run, gp[0], gp[1], 2);
  }
  f.trail = exitPath.slice(-40).map(([x, y], i) => ({ x, y, age: i * 0.12 }));
  f.pulseFx = { x: f.player.x, y: f.player.y, age: 0.42 };
  run.message = 'One more shard unseals the exit!';
  run.messageUntil = run.time + 99;
  run.mode = 'play';
}

function stageMenu(run) {
  startFloor(run, 0);
  const f = run.floor;
  for (const shard of f.shards) exploreRoute(run, shard.x, shard.y);
  exploreRoute(run, f.exit.x, f.exit.y);
  run.unlocked = 5;
  run.best = { 0: 48.2, 1: 71.6, 2: 96.4 };
  run.mode = 'menu';
}

function stageDeep(run) {
  // Floor 9, Tidal Archive deep end: exit unsealed, hourglass spent.
  startFloor(run, 8);
  const f = run.floor;
  run.score = 12480;
  run.hearts = 4;
  for (const shard of f.shards) exploreRoute(run, shard.x, shard.y, 1);
  const exitPath = exploreRoute(run, f.exit.x, f.exit.y, 1);
  f.shards.forEach((shard) => { shard.taken = true; });
  f.shardsCarried = f.spec.shardsNeeded;
  f.exitOpen = true;
  f.elapsed = 168.7;
  f.penalty = 5;
  f.steps = 486;
  f.pulses = 1;
  f.breakers = 1;
  const stand = exitPath[Math.max(0, exitPath.length - 8)] || f.start;
  placeKeeper(run, stand);
  f.path = exitPath.slice(-7);
  f.guide = { tx: f.exit.x, ty: f.exit.y, until: run.time + 99, toExit: true };
  f.guardians.forEach((g, i) => {
    const gp = exitPath[Math.max(0, exitPath.length - 14 - i * 5)] || stand;
    g.x = gp[0] + 0.5; g.y = gp[1] + 0.5; g.cellX = gp[0]; g.cellY = gp[1];
    g.frozen = i === 0 ? 4.2 : 0;
    g.alert = i === 1 ? 2 : 0;
    revealAround(run, gp[0], gp[1], 2);
  });
  f.trail = exitPath.slice(-50).map(([x, y], i) => ({ x, y, age: i * 0.1 }));
  run.message = 'Exit unsealed — follow the green beacon!';
  run.messageUntil = run.time + 99;
  run.mode = 'play';
}

function stageClear(run) {
  startFloor(run, 2);
  const f = run.floor;
  for (const shard of f.shards) exploreRoute(run, shard.x, shard.y);
  exploreRoute(run, f.exit.x, f.exit.y);
  f.shards.forEach((shard, i) => { shard.taken = i < f.spec.shardsNeeded; });
  f.shardsCarried = f.spec.shardsNeeded;
  f.exitOpen = true;
  f.elapsed = 83.5;
  f.steps = 231;
  placeKeeper(run, [f.exit.x, f.exit.y]);
  run.score = 5120;
  run.hearts = 3;
  f.result = { total: 85.5, parBonus: 270, gained: 1270, steps: 231, shards: f.spec.shardsNeeded };
  run.mode = 'clear';
}

export function stageShot(run, name) {
  if (name === 'cover') stageCover(run);
  else if (name === 'menu') stageMenu(run);
  else if (name === 'deep') stageDeep(run);
  else if (name === 'clear') stageClear(run);
  else return false;
  return true;
}
