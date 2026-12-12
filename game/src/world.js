// The run itself: floor setup, the keeper, guardians, tools and scoring.
// A floor is a seeded maze; the exit sits at the far end of the longest
// walk, lumen shards hide in dead ends, and the exit stays sealed until
// enough shards are carried to it — so the shortest route is never the
// whole game. Wrong turns cost: thorn traps add seconds, guardians add
// more, and the clock and step counter never stop.

import { CELL, SCORE, TOTAL_FLOORS, floorSpec } from './config.js';
import { FLOOR, WALL, deadEnds, distanceField, farthestCell, findPath, generateMaze, isFloor } from './maze.js';
import { makeRng } from './random.js';
import { sfx } from './audio.js';

export function createRun(seedText) {
  return {
    seedText,
    mode: 'menu', // menu | play | pause | clear | over | victory
    floorIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    hearts: 3,
    unlocked: 1,
    best: {},
    floor: null,
    message: '',
    messageUntil: 0,
    shake: 0,
    time: 0,
  };
}

export function startFloor(run, index) {
  const spec = floorSpec(index);
  const rng = makeRng(`${run.seedText}:floor:${index}`);
  const grid = generateMaze(spec.cols, spec.rows, rng, spec.braid);
  const start = [1, 1];
  const { cell: exit, dist } = farthestCell(grid, start[0], start[1]);

  // Shards and tools live in dead ends, far ones first: detours with a price.
  const ends = deadEnds(grid, spec.cols, spec.rows)
    .filter(([x, y]) => !(x === exit[0] && y === exit[1]) && dist[y][x] > 6)
    .sort((a, b) => dist[b[1]][b[0]] - dist[a[1]][a[0]]);
  const shuffledEnds = rng.shuffle(ends.slice());
  // Fallback pool for small floors whose dead ends run out: far corridors.
  const farCells = [];
  for (let y = 1; y < spec.rows - 1; y++) {
    for (let x = 1; x < spec.cols - 1; x++) {
      if (grid[y][x] === FLOOR && dist[y][x] > 10 && !(x === exit[0] && y === exit[1])) farCells.push([x, y]);
    }
  }
  rng.shuffle(farCells);
  const usedCells = new Set();
  const pickCells = (n) => {
    const out = [];
    while (out.length < n && (shuffledEnds.length || farCells.length)) {
      const cell = shuffledEnds.length ? shuffledEnds.shift() : farCells.shift();
      const key = `${cell[0]},${cell[1]}`;
      if (usedCells.has(key)) continue;
      usedCells.add(key);
      out.push({ x: cell[0], y: cell[1], taken: false });
    }
    return out;
  };

  const shards = pickCells(spec.shardsPlaced);
  const tools = [
    ...pickCells(2).map((c) => ({ ...c, kind: 'pulse' })),
    ...pickCells(2).map((c) => ({ ...c, kind: 'breaker' })),
    ...pickCells(1).map((c) => ({ ...c, kind: 'hourglass' })),
    ...pickCells(1).map((c) => ({ ...c, kind: 'heart' })),
  ];

  // Thorn traps on ordinary corridors, away from the start.
  const trapCells = [];
  let guard = 0;
  while (trapCells.length < spec.traps && guard++ < 400) {
    const x = rng.int(1, spec.cols - 2), y = rng.int(1, spec.rows - 2);
    if (grid[y][x] !== FLOOR || dist[y][x] < 8) continue;
    if ((x === exit[0] && y === exit[1]) || shards.some((s) => s.x === x && s.y === y)) continue;
    if (trapCells.some((t) => t.x === x && t.y === y)) continue;
    trapCells.push({ x, y, sprung: false });
  }

  // Guardians wake far from the start and patrol the deep corridors.
  const guardians = [];
  guard = 0;
  while (guardians.length < spec.guardians && guard++ < 600) {
    const x = rng.int(1, spec.cols - 2), y = rng.int(1, spec.rows - 2);
    if (grid[y][x] !== FLOOR || dist[y][x] < 16) continue;
    if (guardians.some((g) => Math.abs(g.cellX - x) + Math.abs(g.cellY - y) < 8)) continue;
    guardians.push({
      x: x + 0.5, y: y + 0.5, cellX: x, cellY: y,
      path: [], repath: rng.range(0, 0.6), frozen: 0, alert: 0, wobble: rng.range(0, 6),
    });
  }

  run.floorIndex = index;
  run.floor = {
    spec, grid, rng,
    start, exit: { x: exit[0], y: exit[1] },
    shards, tools, traps: trapCells, guardians,
    explored: new Set(),
    trail: [],
    particles: [],
    floaters: [],
    player: {
      x: start[0] + 0.5, y: start[1] + 0.5,
      vx: 0, vy: 0, facing: { x: 1, y: 0 },
      cellX: start[0], cellY: start[1],
      stamina: 1, invuln: 0, walkPhase: 0, moving: false,
    },
    path: [], pathGoal: null,
    shardsCarried: 0,
    pulses: 2, breakers: 1,
    elapsed: 0, steps: 0, penalty: 0,
    pulseFx: null, guide: null,
    exitOpen: false, announced: false,
    deadEndVisits: 0,
  };
  revealAround(run, start[0], start[1], 3);
  run.mode = 'play';
  say(run, `Floor ${spec.number} — ${spec.name}. Gather ${spec.shardsNeeded} lumen shards.`);
  return run.floor;
}

export function say(run, text, seconds = 3.4) {
  run.message = text;
  run.messageUntil = run.time + seconds;
}

export function revealAround(run, cx, cy, radius) {
  const f = run.floor;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= f.spec.cols || y >= f.spec.rows) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius + 1) f.explored.add(`${x},${y}`);
    }
  }
}

function burst(run, x, y, colour, n = 16, speed = 2.4) {
  const f = run.floor;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    f.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.7 + Math.random() * 0.5, age: 0, colour, size: 0.05 + Math.random() * 0.07,
    });
  }
}

function floater(run, x, y, text, colour = '#ffe9a8') {
  run.floor.floaters.push({ x, y, text, colour, age: 0 });
}

// Circle-vs-grid collision, axis separated so the keeper slides along walls.
function moveActor(grid, actor, dx, dy, radius) {
  const tryAxis = (nx, ny) => {
    const minX = Math.floor(nx - radius), maxX = Math.floor(nx + radius);
    const minY = Math.floor(ny - radius), maxY = Math.floor(ny + radius);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (isFloor(grid, x, y)) continue;
        const closestX = Math.max(x, Math.min(nx, x + 1));
        const closestY = Math.max(y, Math.min(ny, y + 1));
        if ((nx - closestX) ** 2 + (ny - closestY) ** 2 < radius * radius) return false;
      }
    }
    return true;
  };
  if (tryAxis(actor.x + dx, actor.y)) actor.x += dx; else actor.bumped = true;
  if (tryAxis(actor.x, actor.y + dy)) actor.y += dy; else actor.bumped = true;
}

export function usePulse(run) {
  const f = run.floor;
  if (!f || f.pulses <= 0) { if (f) say(run, 'No pulse charges left — find a blue orb.'); return; }
  f.pulses--;
  const p = f.player;
  revealAround(run, Math.floor(p.x), Math.floor(p.y), 7);
  f.pulseFx = { x: p.x, y: p.y, age: 0 };
  // Point at the nearest unclaimed shard, or the exit once unsealed.
  const targets = f.exitOpen
    ? [f.exit]
    : f.shards.filter((s) => !s.taken);
  let best = null, bestD = Infinity;
  for (const t of targets) {
    const d = (t.x + 0.5 - p.x) ** 2 + (t.y + 0.5 - p.y) ** 2;
    if (d < bestD) { bestD = d; best = t; }
  }
  if (best) {
    f.guide = { tx: best.x, ty: best.y, until: run.time + 3.2, toExit: f.exitOpen };
    revealAround(run, best.x, best.y, 1);
  }
  sfx.pulse();
  say(run, f.exitOpen ? 'The pulse points to the exit.' : 'The pulse points to the nearest shard.');
}

export function useBreaker(run) {
  const f = run.floor;
  if (!f) return;
  if (f.breakers <= 0) { say(run, 'No breaker charges left — find a hammer sigil.'); return; }
  const p = f.player;
  const tx = Math.floor(p.x + p.facing.x * 0.9);
  const ty = Math.floor(p.y + p.facing.y * 0.9);
  if (tx <= 0 || ty <= 0 || tx >= f.spec.cols - 1 || ty >= f.spec.rows - 1 || f.grid[ty][tx] !== WALL) {
    say(run, 'Face a wall to break it.');
    return;
  }
  f.grid[ty][tx] = FLOOR;
  f.breakers--;
  f.explored.add(`${tx},${ty}`);
  run.shake = Math.max(run.shake, 0.35);
  burst(run, tx + 0.5, ty + 0.5, '#cbb59a', 26, 3);
  floater(run, tx + 0.5, ty + 0.2, 'ROUTE OPEN', '#ffd166');
  sfx.breaker();
  say(run, 'Wall broken — a new route.');
}

function collectAt(run, cx, cy) {
  const f = run.floor;
  for (const shard of f.shards) {
    if (!shard.taken && shard.x === cx && shard.y === cy) {
      shard.taken = true;
      f.shardsCarried++;
      run.score += SCORE.shard;
      burst(run, cx + 0.5, cy + 0.5, '#ffd166', 20, 2.6);
      floater(run, cx + 0.5, cy, `+${SCORE.shard} shard ${f.shardsCarried}/${f.spec.shardsNeeded}`);
      sfx.shard(f.shardsCarried);
      if (!f.exitOpen && f.shardsCarried >= f.spec.shardsNeeded) {
        f.exitOpen = true;
        revealAround(run, f.exit.x, f.exit.y, 2);
        say(run, 'The exit is unsealed — follow the green beacon!', 4.5);
        sfx.unseal();
      } else if (!f.exitOpen) {
        say(run, `Shard ${f.shardsCarried} of ${f.spec.shardsNeeded}.`);
      }
    }
  }
  for (const tool of f.tools) {
    if (tool.taken || tool.x !== cx || tool.y !== cy) continue;
    tool.taken = true;
    run.score += SCORE.tool;
    if (tool.kind === 'pulse') { f.pulses += 2; floater(run, cx + 0.5, cy, '+2 pulses', '#8ad8ff'); }
    if (tool.kind === 'breaker') { f.breakers += 1; floater(run, cx + 0.5, cy, '+1 breaker', '#ffb38a'); }
    if (tool.kind === 'hourglass') {
      for (const g of f.guardians) g.frozen = Math.max(g.frozen, 6);
      floater(run, cx + 0.5, cy, 'guardians frozen 6s', '#d3a6ff');
      say(run, 'Hourglass: every guardian freezes for 6 seconds.');
    }
    if (tool.kind === 'heart') {
      run.hearts = Math.min(5, run.hearts + 1);
      run.score += SCORE.heart - SCORE.tool;
      floater(run, cx + 0.5, cy, '+1 heart', '#ff8fa3');
    }
    burst(run, cx + 0.5, cy + 0.5, '#ffffff', 14, 2);
    sfx.tool();
  }
  for (const trap of f.traps) {
    if (!trap.sprung && trap.x === cx && trap.y === cy) {
      trap.sprung = true;
      f.penalty += SCORE.trapPenaltySeconds;
      run.shake = Math.max(run.shake, 0.22);
      burst(run, cx + 0.5, cy + 0.5, '#ff6b6b', 14, 2.2);
      floater(run, cx + 0.5, cy, `thorns +${SCORE.trapPenaltySeconds}s`, '#ff8fa3');
      say(run, 'Thorn trap — a wrong turn costs time.');
      sfx.trap();
    }
  }
}

function hurtKeeper(run, guardian) {
  const f = run.floor;
  const p = f.player;
  run.hearts--;
  f.penalty += SCORE.guardianPenaltySeconds;
  p.invuln = 1.6;
  run.shake = Math.max(run.shake, 0.45);
  const dx = p.x - guardian.x, dy = p.y - guardian.y;
  const len = Math.hypot(dx, dy) || 1;
  moveActor(f.grid, p, (dx / len) * 1.1, (dy / len) * 1.1, 0.3);
  f.path = [];
  burst(run, p.x, p.y, '#ff6b6b', 24, 3);
  floater(run, p.x, p.y - 0.5, `caught! +${SCORE.guardianPenaltySeconds}s`, '#ff8fa3');
  sfx.hurt();
  if (run.hearts <= 0) {
    run.mode = 'over';
    sfx.gameOver();
  } else {
    say(run, `A guardian caught you — ${run.hearts} heart${run.hearts === 1 ? '' : 's'} left.`);
  }
}

function clearFloor(run) {
  const f = run.floor;
  const total = f.elapsed + f.penalty;
  const parBonus = Math.max(0, Math.round((f.spec.par - total) * SCORE.parBonusPerSecond));
  const gained = SCORE.floorClear + parBonus;
  run.score += gained;
  run.totalTime += total;
  run.totalSteps += f.steps;
  run.unlocked = Math.max(run.unlocked, Math.min(TOTAL_FLOORS, run.floorIndex + 2));
  const prevBest = run.best[run.floorIndex];
  if (!prevBest || total < prevBest) run.best[run.floorIndex] = total;
  f.result = { total, parBonus, gained, steps: f.steps, shards: f.shardsCarried };
  burst(run, f.exit.x + 0.5, f.exit.y + 0.5, '#8fe3a8', 46, 3.6);
  burst(run, f.exit.x + 0.5, f.exit.y + 0.5, '#ffd166', 30, 2.6);
  run.mode = run.floorIndex + 1 >= TOTAL_FLOORS ? 'victory' : 'clear';
  sfx.clear();
}

export function setPathTo(run, cellX, cellY) {
  const f = run.floor;
  if (!f || !isFloor(f.grid, cellX, cellY)) return false;
  if (!f.explored.has(`${cellX},${cellY}`)) {
    say(run, 'The wayfinder only routes through mapped floor — explore or pulse first.');
    return false;
  }
  const path = findPath(f.grid, Math.floor(f.player.x), Math.floor(f.player.y), cellX, cellY);
  if (!path) return false;
  f.path = path;
  f.pathGoal = { x: cellX, y: cellY };
  sfx.click();
  return true;
}

export function updateWorld(run, input, dt) {
  run.time += dt;
  const f = run.floor;
  if (!f) return;
  // Particles and floaters live in every mode so clear screens sparkle.
  for (const p of f.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
  f.particles = f.particles.filter((p) => p.age < p.life);
  for (const fl of f.floaters) fl.age += dt;
  f.floaters = f.floaters.filter((fl) => fl.age < 1.6);
  if (f.pulseFx) { f.pulseFx.age += dt; if (f.pulseFx.age > 0.9) f.pulseFx = null; }
  run.shake = Math.max(0, run.shake - dt * 1.6);
  if (run.mode !== 'play') return;

  f.elapsed += dt;
  const p = f.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.bumped = false;

  const axis = input.axis();
  let vx = axis.x, vy = axis.y;
  if (vx || vy) f.path = []; // hands on the keys cancel the wayfinder
  if (!vx && !vy && f.path.length) {
    const [gx, gy] = f.path[0];
    const dx = gx + 0.5 - p.x, dy = gy + 0.5 - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.09) f.path.shift();
    else { vx = dx / len; vy = dy / len; }
  }

  const dashing = input.dashing() && p.stamina > 0.02 && (vx || vy);
  if (dashing) p.stamina = Math.max(0, p.stamina - dt * 0.55);
  else p.stamina = Math.min(1, p.stamina + dt * 0.3);
  const speed = dashing ? 7.4 : 4.6; // cells per second
  p.moving = !!(vx || vy);
  if (p.moving) {
    p.facing = Math.abs(vx) > Math.abs(vy) ? { x: Math.sign(vx), y: 0 } : { x: 0, y: Math.sign(vy) };
    p.walkPhase += dt * (dashing ? 15 : 10);
    moveActor(f.grid, p, vx * speed * dt, vy * speed * dt, 0.3);
    if (p.bumped && Math.random() < 0.1) sfx.bump();
  }
  p.vx = vx * speed; p.vy = vy * speed;

  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  if (cx !== p.cellX || cy !== p.cellY) {
    p.cellX = cx; p.cellY = cy;
    f.steps++;
    revealAround(run, cx, cy, 3);
    f.trail.push({ x: cx, y: cy, age: 0 });
    if (f.trail.length > 90) f.trail.shift();
    if (f.steps % 2 === 0) sfx.step();
    collectAt(run, cx, cy);
  }
  for (const t of f.trail) t.age += dt;

  // Guardians: chase inside earshot, otherwise patrol toward far corners.
  const distFromPlayer = distanceField(f.grid, cx, cy);
  for (const g of f.guardians) {
    g.wobble += dt * 6;
    g.frozen = Math.max(0, g.frozen - dt);
    g.alert = Math.max(0, g.alert - dt);
    if (g.frozen > 0) continue;
    g.repath -= dt;
    const gcx = Math.floor(g.x), gcy = Math.floor(g.y);
    const walkDist = distFromPlayer[gcy]?.[gcx] ?? -1;
    const hunting = walkDist >= 0 && walkDist <= 9;
    if (hunting && g.alert <= 0) { g.alert = 2.5; sfx.guardianNear(); }
    if (g.repath <= 0 || !g.path.length) {
      g.repath = hunting ? 0.35 : 1.4;
      let goal;
      if (hunting) goal = [cx, cy];
      else {
        const ends = deadEnds(f.grid, f.spec.cols, f.spec.rows);
        goal = ends.length ? ends[Math.floor(Math.random() * ends.length)] : [gcx, gcy];
      }
      g.path = findPath(f.grid, gcx, gcy, goal[0], goal[1]) || [];
    }
    if (g.path.length) {
      const [gx, gy] = g.path[0];
      const dx = gx + 0.5 - g.x, dy = gy + 0.5 - g.y;
      const len = Math.hypot(dx, dy);
      const gSpeed = f.spec.guardianSpeed * (hunting ? 1.18 : 0.72);
      if (len < 0.08) g.path.shift();
      else moveActor(f.grid, g, (dx / len) * gSpeed * dt, (dy / len) * gSpeed * dt, 0.32);
    }
    g.cellX = Math.floor(g.x); g.cellY = Math.floor(g.y);
    if (p.invuln <= 0 && Math.hypot(g.x - p.x, g.y - p.y) < 0.62) hurtKeeper(run, g);
    if (run.mode !== 'play') return;
  }

  // The exit: sealed until the shards are in, then a beacon to reach.
  if (cx === f.exit.x && cy === f.exit.y) {
    if (f.exitOpen) { clearFloor(run); return; }
    if (!f.announced) {
      f.announced = true;
      say(run, `Sealed. ${f.spec.shardsNeeded - f.shardsCarried} more shard${f.spec.shardsNeeded - f.shardsCarried === 1 ? '' : 's'} to unseal the exit.`);
    }
  } else {
    f.announced = false;
  }
}

export function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}

export { CELL };
