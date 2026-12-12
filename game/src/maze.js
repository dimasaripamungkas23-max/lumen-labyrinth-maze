// Maze generation and route-finding.
// A recursive-backtracker carves the perfect maze, braiding knocks out a
// few extra walls so a chased keeper can loop instead of dying in a dead
// end, and breadth-first search answers every "how far / which way"
// question the game asks (exit placement, click-to-walk, guardian brains).

export const WALL = 1;
export const FLOOR = 0;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateMaze(cols, rows, rng, braid) {
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(WALL));
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL) {
        options.push([nx, ny, dx, dy]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = rng.pick(options);
    grid[cy + dy][cx + dx] = FLOOR;
    grid[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  // Braid: open some dead ends into loops.
  for (const [x, y] of deadEnds(grid, cols, rows)) {
    if (!rng.chance(braid)) continue;
    const walls = DIRS
      .map(([dx, dy]) => [x + dx, y + dy])
      .filter(([wx, wy]) => wx > 0 && wy > 0 && wx < cols - 1 && wy < rows - 1 && grid[wy][wx] === WALL);
    if (walls.length) {
      const [wx, wy] = rng.pick(walls);
      grid[wy][wx] = FLOOR;
    }
  }
  return grid;
}

export function isFloor(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length && grid[y][x] === FLOOR;
}

export function neighbours(grid, x, y) {
  const out = [];
  for (const [dx, dy] of DIRS) if (isFloor(grid, x + dx, y + dy)) out.push([x + dx, y + dy]);
  return out;
}

export function deadEnds(grid, cols, rows) {
  const out = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] === FLOOR && neighbours(grid, x, y).length === 1) out.push([x, y]);
    }
  }
  return out;
}

// BFS distance field from one cell; -1 where unreachable.
export function distanceField(grid, sx, sy) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  const queue = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [nx, ny] of neighbours(grid, x, y)) {
      if (dist[ny][nx] === -1) {
        dist[ny][nx] = dist[y][x] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

// Shortest route as a list of cells, start excluded, goal included.
export function findPath(grid, sx, sy, gx, gy) {
  if (!isFloor(grid, gx, gy)) return null;
  const rows = grid.length, cols = grid[0].length;
  const prev = Array.from({ length: rows }, () => new Array(cols).fill(null));
  const queue = [[sx, sy]];
  prev[sy][sx] = [sx, sy];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === gx && y === gy) break;
    for (const [nx, ny] of neighbours(grid, x, y)) {
      if (!prev[ny][nx]) {
        prev[ny][nx] = [x, y];
        queue.push([nx, ny]);
      }
    }
  }
  if (!prev[gy][gx]) return null;
  const path = [];
  let cur = [gx, gy];
  while (!(cur[0] === sx && cur[1] === sy)) {
    path.push(cur);
    cur = prev[cur[1]][cur[0]];
  }
  return path.reverse();
}

// The floor cell farthest (by walking) from a point — where the exit goes.
export function farthestCell(grid, sx, sy) {
  const dist = distanceField(grid, sx, sy);
  let best = [sx, sy], bestD = -1;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (dist[y][x] > bestD) { bestD = dist[y][x]; best = [x, y]; }
    }
  }
  return { cell: best, distance: bestD, dist };
}
