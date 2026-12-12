// Rendering: the maze, the keeper, the filling map and every screen.
// The cover screenshot has to read at a glance, so the layout is fixed and
// legible: a timed, counted HUD across the top, the maze large on the
// left with a glowing exit, and the explored map filling in on the right.

import { CELL, TOOLS, TOTAL_FLOORS, VIEW_H, VIEW_W } from './config.js';
import { FLOOR, WALL } from './maze.js';
import { formatTime } from './world.js';

export const LAYOUT = {
  hud: { x: 0, y: 0, w: VIEW_W, h: 66 },
  maze: { x: 16, y: 78, w: 876, h: 638 },
  side: { x: 908, y: 78, w: 356, h: 638 },
  foot: { x: 16, y: 728, w: 1248, h: 56 },
};

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function panel(ctx, x, y, w, h, fill = 'rgba(13,18,32,0.92)', stroke = 'rgba(255,209,102,0.35)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#f4f1e6', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function cameraFor(run) {
  const f = run.floor;
  const view = LAYOUT.maze;
  const worldW = f.spec.cols * CELL, worldH = f.spec.rows * CELL;
  // Small early floors zoom to fill the viewport; deep floors scroll at 1x.
  const zoom = Math.max(1, Math.min(1.45, view.w / worldW, view.h / worldH));
  const viewW = view.w / zoom, viewH = view.h / zoom;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    zoom, viewW, viewH,
    x: worldW <= viewW ? (worldW - viewW) / 2 : clamp(f.player.x * CELL - viewW / 2, 0, worldW - viewW),
    y: worldH <= viewH ? (worldH - viewH) / 2 : clamp(f.player.y * CELL - viewH / 2, 0, worldH - viewH),
  };
}

// Screen point -> maze cell, or null outside the maze viewport.
export function screenToCell(run, sx, sy) {
  const view = LAYOUT.maze;
  if (sx < view.x || sy < view.y || sx > view.x + view.w || sy > view.y + view.h) return null;
  const cam = cameraFor(run);
  return {
    x: Math.floor(((sx - view.x) / cam.zoom + cam.x) / CELL),
    y: Math.floor(((sy - view.y) / cam.zoom + cam.y) / CELL),
  };
}

function drawShard(ctx, px, py, t, scale = 1) {
  const bob = Math.sin(t * 3 + px * 0.05) * 3;
  const r = 11 * scale;
  const glow = ctx.createRadialGradient(px, py + bob, 2, px, py + bob, 30 * scale);
  glow.addColorStop(0, 'rgba(255,209,102,0.75)');
  glow.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py + bob, 30 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px, py + bob - r * 1.35);
  ctx.lineTo(px + r * 0.75, py + bob);
  ctx.lineTo(px, py + bob + r * 1.35);
  ctx.lineTo(px - r * 0.75, py + bob);
  ctx.closePath();
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px, py + bob - r * 1.35);
  ctx.lineTo(px, py + bob + r * 1.35);
  ctx.strokeStyle = 'rgba(146,90,0,0.55)';
  ctx.stroke();
}

function drawToolIcon(ctx, kind, px, py, t) {
  const bob = Math.sin(t * 2.6 + px * 0.04) * 2.5;
  ctx.save();
  ctx.translate(px, py + bob);
  if (kind === 'pulse') {
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#2f7fd0'; ctx.fill();
    ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 16 + Math.sin(t * 4) * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(138,216,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'P', 0, 1, 13, '#ffffff', 'center', 900);
  } else if (kind === 'breaker') {
    ctx.rotate(-0.6);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-2.5, -2, 5, 17);
    ctx.fillStyle = '#c9d4e3';
    ctx.beginPath(); ctx.roundRect(-12, -13, 24, 11, 3); ctx.fill();
    ctx.strokeStyle = '#5a6a80'; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (kind === 'hourglass') {
    ctx.strokeStyle = '#d3a6ff'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, -12); ctx.lineTo(8, -12); ctx.lineTo(-8, 12); ctx.lineTo(8, 12); ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#d3a6ff';
    ctx.beginPath(); ctx.moveTo(-5, 9); ctx.lineTo(5, 9); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
  } else if (kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.bezierCurveTo(-16, -2, -9, -14, 0, -6);
    ctx.bezierCurveTo(9, -14, 16, -2, 0, 11);
    ctx.fillStyle = '#ff5d7a'; ctx.fill();
    ctx.strokeStyle = '#ffd3dc'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}

function drawExit(ctx, run, px, py, t, labelMinX = -Infinity, labelMaxX = Infinity) {
  const f = run.floor;
  const open = f.exitOpen;
  const beam = ctx.createLinearGradient(px, py - 150, px, py + 18);
  beam.addColorStop(0, open ? 'rgba(110,255,170,0)' : 'rgba(255,120,120,0)');
  beam.addColorStop(1, open ? 'rgba(110,255,170,0.5)' : 'rgba(255,120,120,0.32)');
  ctx.fillStyle = beam;
  ctx.fillRect(px - 15, py - 150, 30, 168);
  // Stone arch
  ctx.fillStyle = '#39445c';
  ctx.beginPath(); ctx.roundRect(px - 17, py - 20, 34, 38, 15); ctx.fill();
  ctx.strokeStyle = open ? '#6effaa' : '#ff8fa3';
  ctx.lineWidth = 3;
  ctx.stroke();
  const inner = ctx.createRadialGradient(px, py, 2, px, py, 17);
  inner.addColorStop(0, open ? '#eafff2' : '#5a2432');
  inner.addColorStop(1, open ? '#1f9d63' : '#2a1218');
  ctx.fillStyle = inner;
  ctx.beginPath(); ctx.roundRect(px - 12, py - 15, 24, 30, 11); ctx.fill();
  if (!open) {
    // Seal chains
    ctx.strokeStyle = '#d8dee9'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px - 13, py - 8); ctx.lineTo(px + 13, py + 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 13, py - 8); ctx.lineTo(px - 13, py + 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166'; ctx.fill();
  } else {
    const pulse = 1 + Math.sin(t * 5) * 0.12;
    ctx.beginPath(); ctx.arc(px, py, 20 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(110,255,170,0.75)'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Label pill — the exit must be findable in a thumbnail.
  const label = open ? 'EXIT OPEN' : `EXIT · ${f.shardsCarried}/${f.spec.shardsNeeded} SHARDS`;
  ctx.font = `900 15px ${FONT}`;
  const w = ctx.measureText(label).width + 20;
  const labelX = Math.max(labelMinX + w / 2, Math.min(labelMaxX - w / 2, px));
  ctx.beginPath(); ctx.roundRect(labelX - w / 2, py - 52, w, 26, 13);
  ctx.fillStyle = open ? '#0d5c36' : '#5c1424';
  ctx.fill();
  ctx.strokeStyle = open ? '#6effaa' : '#ff8fa3'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, labelX, py - 38, 15, '#ffffff', 'center', 900);
}

function drawKeeper(ctx, run, px, py, t) {
  const p = run.floor.player;
  if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(t * 2.4) * 1.2;
  // Lantern glow
  const glow = ctx.createRadialGradient(px, py - 6, 4, px, py - 6, 92);
  glow.addColorStop(0, 'rgba(255,220,140,0.5)');
  glow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py - 6, 92, 0, Math.PI * 2); ctx.fill();
  // Shadow + cloak
  ctx.beginPath(); ctx.ellipse(px, py + 15, 14, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px, py - 24 - bob);
  ctx.bezierCurveTo(px + 15, py - 18 - bob, px + 16, py + 8, px + 12, py + 15);
  ctx.lineTo(px - 12, py + 15);
  ctx.bezierCurveTo(px - 16, py + 8, px - 15, py - 18 - bob, px, py - 24 - bob);
  ctx.fillStyle = '#ffb703';
  ctx.fill();
  ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2; ctx.stroke();
  // Hood + face
  ctx.beginPath(); ctx.arc(px, py - 13 - bob, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe3b3'; ctx.fill();
  ctx.strokeStyle = '#8a5a00'; ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py - 16 - bob, 10.5, Math.PI * 1.05, Math.PI * 1.95);
  ctx.lineWidth = 6; ctx.strokeStyle = '#e07b1f'; ctx.stroke();
  const ex = p.facing.x * 3, ey = p.facing.y * 2;
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.arc(px - 3.6 + ex, py - 12 - bob + ey, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 3.6 + ex, py - 12 - bob + ey, 1.9, 0, Math.PI * 2); ctx.fill();
  // Lantern in hand
  const lx = px + 17, ly = py + 2 - bob;
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 9, py - 4 - bob); ctx.lineTo(lx, ly - 8); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(lx - 6, ly - 8, 12, 15, 3);
  ctx.fillStyle = '#ffe9a8'; ctx.fill();
  ctx.strokeStyle = '#8a5a00'; ctx.stroke();
  // Stamina ring
  ctx.beginPath(); ctx.arc(px, py - 2, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.stamina);
  ctx.strokeStyle = p.stamina > 0.25 ? 'rgba(123,241,211,0.9)' : 'rgba(255,143,163,0.9)';
  ctx.lineWidth = 3.5; ctx.stroke();
  ctx.globalAlpha = 1;
  text(ctx, 'YOU', px, py - 38 - bob, 12, '#ffe9a8', 'center', 900);
}

function drawGuardian(ctx, g, px, py, t) {
  const frozen = g.frozen > 0;
  const sway = Math.sin(g.wobble) * 3;
  const glow = ctx.createRadialGradient(px, py, 2, px, py, 46);
  glow.addColorStop(0, frozen ? 'rgba(150,210,255,0.4)' : 'rgba(255,70,90,0.42)');
  glow.addColorStop(1, 'rgba(255,70,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, 46, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px, py - 22 + sway * 0.3);
  ctx.bezierCurveTo(px + 16, py - 14, px + 15, py + 10, px + 10, py + 17 + sway);
  ctx.lineTo(px + 4, py + 11);
  ctx.lineTo(px - 2, py + 18 - sway);
  ctx.lineTo(px - 8, py + 11);
  ctx.lineTo(px - 13, py + 16 + sway);
  ctx.bezierCurveTo(px - 16, py + 6, px - 15, py - 14, px, py - 22 + sway * 0.3);
  ctx.fillStyle = frozen ? '#7fb6d9' : '#2b2140';
  ctx.fill();
  ctx.strokeStyle = frozen ? '#dff3ff' : '#8f6fd8';
  ctx.lineWidth = 2.5; ctx.stroke();
  // Thorn crown — a guardian of the Observatory, not a wandering ghost.
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    const bx = px + i * 7;
    ctx.moveTo(bx - 3.5, py - 17 + Math.abs(i) * 2.5);
    ctx.lineTo(bx, py - 29 + Math.abs(i) * 3.5);
    ctx.lineTo(bx + 3.5, py - 17 + Math.abs(i) * 2.5);
  }
  ctx.fillStyle = frozen ? '#dff3ff' : '#c9a6ff';
  ctx.fill();
  ctx.fillStyle = frozen ? '#eaf7ff' : '#ff4757';
  ctx.beginPath(); ctx.arc(px - 5, py - 8, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 5, py - 8, 3, 0, Math.PI * 2); ctx.fill();
  if (g.alert > 0 && !frozen) text(ctx, '!', px, py - 34, 24, '#ff4757', 'center', 900);
  if (frozen) text(ctx, 'FROZEN', px, py - 32, 11, '#bfe6ff', 'center', 900);
}

function drawMaze(ctx, run, t) {
  const f = run.floor;
  const view = LAYOUT.maze;
  const theme = f.spec.theme;
  const cam = cameraFor(run);
  const shakeX = run.shake ? (Math.random() - 0.5) * run.shake * 14 : 0;
  const shakeY = run.shake ? (Math.random() - 0.5) * run.shake * 14 : 0;

  ctx.save();
  ctx.beginPath(); ctx.roundRect(view.x, view.y, view.w, view.h, 14); ctx.clip();
  ctx.fillStyle = theme.floor;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  ctx.translate(view.x + shakeX, view.y + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1);
  const x1 = Math.min(f.spec.cols - 1, Math.ceil((cam.x + cam.viewW) / CELL) + 1);
  const y1 = Math.min(f.spec.rows - 1, Math.ceil((cam.y + cam.viewH) / CELL) + 1);

  // Floors
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (f.grid[y][x] !== FLOOR) continue;
      ctx.fillStyle = (x + y) % 2 ? theme.floorAlt : theme.floor;
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
    }
  }
  // Chalk trail
  for (const step of f.trail) {
    const a = Math.max(0, 0.5 - step.age * 0.03);
    if (a <= 0) continue;
    ctx.beginPath();
    ctx.arc(step.x * CELL + CELL / 2, step.y * CELL + CELL / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,243,196,${a})`;
    ctx.fill();
  }
  // Wayfinder path
  if (f.path.length) {
    ctx.beginPath();
    ctx.moveTo(f.player.x * CELL, f.player.y * CELL);
    for (const [gx, gy] of f.path) ctx.lineTo(gx * CELL + CELL / 2, gy * CELL + CELL / 2);
    ctx.strokeStyle = 'rgba(123,241,211,0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Thorn traps
  for (const trap of f.traps) {
    if (trap.x < x0 || trap.x > x1 || trap.y < y0 || trap.y > y1) continue;
    const px = trap.x * CELL + CELL / 2, py = trap.y * CELL + CELL / 2;
    ctx.strokeStyle = trap.sprung ? 'rgba(255,107,107,0.35)' : '#ff6b6b';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(px + i * 9 - 5, py + 9);
      ctx.lineTo(px + i * 9, py - 9);
      ctx.lineTo(px + i * 9 + 5, py + 9);
      ctx.stroke();
    }
  }
  // Pickups (only once mapped, so exploration matters)
  for (const shard of f.shards) {
    if (shard.taken || !f.explored.has(`${shard.x},${shard.y}`)) continue;
    drawShard(ctx, shard.x * CELL + CELL / 2, shard.y * CELL + CELL / 2, t);
  }
  for (const tool of f.tools) {
    if (tool.taken || !f.explored.has(`${tool.x},${tool.y}`)) continue;
    drawToolIcon(ctx, tool.kind, tool.x * CELL + CELL / 2, tool.y * CELL + CELL / 2, t);
  }
  // Walls with a lit top face
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (f.grid[y][x] !== WALL) continue;
      const px = x * CELL, py = y * CELL;
      ctx.fillStyle = theme.wallEdge;
      ctx.fillRect(px, py + 6, CELL, CELL - 6);
      ctx.fillStyle = theme.wall;
      ctx.fillRect(px, py, CELL, CELL - 7);
      ctx.fillStyle = theme.wallTop;
      ctx.fillRect(px, py, CELL, 7);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      if ((x * 7 + y * 13) % 11 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.13)';
        ctx.fillRect(px + 7, py + 13, 9, 4);
      }
    }
  }

  // Fog over unmapped cells — dim, never black: the maze stays visible,
  // the map is what fills in.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (f.explored.has(`${x},${y}`)) continue;
      ctx.fillStyle = theme.fog;
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }

  // The exit draws over walls and fog: its beacon and label must never hide.
  drawExit(ctx, run, f.exit.x * CELL + CELL / 2, f.exit.y * CELL + CELL / 2, t,
    cam.x + 8, cam.x + cam.viewW - 8);
  for (const g of f.guardians) drawGuardian(ctx, g, g.x * CELL, g.y * CELL, t);
  drawKeeper(ctx, run, f.player.x * CELL, f.player.y * CELL, t);

  // Pulse ring + guide arrow
  if (f.pulseFx) {
    const r = 30 + f.pulseFx.age * 330;
    ctx.beginPath(); ctx.arc(f.pulseFx.x * CELL, f.pulseFx.y * CELL, r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(138,216,255,${Math.max(0, 0.85 - f.pulseFx.age)})`;
    ctx.lineWidth = 5; ctx.stroke();
  }
  if (f.guide && run.time < f.guide.until) {
    const px = f.player.x * CELL, py = f.player.y * CELL;
    const angle = Math.atan2((f.guide.ty + 0.5) * CELL - py, (f.guide.tx + 0.5) * CELL - px);
    const gx = px + Math.cos(angle) * 58, gy = py + Math.sin(angle) * 58;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath();
    ctx.fillStyle = f.guide.toExit ? '#6effaa' : '#ffd166';
    ctx.fill();
    ctx.strokeStyle = '#20242e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  for (const p of f.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.beginPath(); ctx.arc(p.x * CELL, p.y * CELL, p.size * CELL, 0, Math.PI * 2);
    ctx.fillStyle = p.colour; ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const fl of f.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - fl.age / 1.6);
    text(ctx, fl.text, fl.x * CELL, fl.y * CELL - fl.age * 34, 17, fl.colour, 'center', 900);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  ctx.beginPath(); ctx.roundRect(view.x, view.y, view.w, view.h, 14);
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawMinimap(ctx, run, x, y, w, h) {
  const f = run.floor;
  const theme = f.spec.theme;
  const cell = Math.min(w / f.spec.cols, h / f.spec.rows);
  const ox = x + (w - cell * f.spec.cols) / 2;
  const oy = y + (h - cell * f.spec.rows) / 2;
  ctx.fillStyle = 'rgba(5,8,16,0.85)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  let mapped = 0;
  for (let cy = 0; cy < f.spec.rows; cy++) {
    for (let cx = 0; cx < f.spec.cols; cx++) {
      if (!f.explored.has(`${cx},${cy}`)) continue;
      mapped++;
      ctx.fillStyle = f.grid[cy][cx] === WALL ? theme.wallTop : '#e8e2cf';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  for (const shard of f.shards) {
    if (shard.taken || !f.explored.has(`${shard.x},${shard.y}`)) continue;
    ctx.beginPath();
    ctx.arc(ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(3, cell * 0.42), 0, Math.PI * 2);
    ctx.fillStyle = '#ffb703'; ctx.fill();
    ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 1; ctx.stroke();
  }
  if (f.explored.has(`${f.exit.x},${f.exit.y}`) || f.exitOpen) {
    const ex = ox + (f.exit.x + 0.5) * cell, ey = oy + (f.exit.y + 0.5) * cell;
    ctx.beginPath(); ctx.arc(ex, ey, Math.max(5, cell * 0.7), 0, Math.PI * 2);
    ctx.fillStyle = f.exitOpen ? '#2ee66b' : '#ff4757'; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();
    text(ctx, 'EXIT', ex, ey - Math.max(11, cell), 11, f.exitOpen ? '#6effaa' : '#ff8fa3', 'center', 900);
  }
  for (const g of f.guardians) {
    if (!f.explored.has(`${g.cellX},${g.cellY}`)) continue;
    ctx.beginPath();
    ctx.arc(ox + g.x * cell, oy + g.y * cell, Math.max(3.5, cell * 0.45), 0, Math.PI * 2);
    ctx.fillStyle = g.frozen > 0 ? '#8ad8ff' : '#ff4757'; ctx.fill();
  }
  const px = ox + f.player.x * cell, py = oy + f.player.y * cell;
  ctx.beginPath(); ctx.arc(px, py, Math.max(5, cell * 0.62), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 3; ctx.stroke();
  const pct = Math.round((mapped / (f.spec.cols * f.spec.rows)) * 100);
  return pct;
}

function drawSidebar(ctx, run, t) {
  const f = run.floor;
  const s = LAYOUT.side;
  panel(ctx, s.x, s.y, s.w, s.h);
  text(ctx, 'MAP FILLS AS YOU GO', s.x + 20, s.y + 28, 17, '#ffd166', 'left', 900);
  const pct = drawMinimap(ctx, run, s.x + 18, s.y + 48, s.w - 36, 288);
  text(ctx, `${pct}% mapped`, s.x + s.w - 20, s.y + 28, 17, '#8fe3a8', 'right', 900);
  // Legend
  const ly = s.y + 356;
  const legend = [
    ['#ffffff', 'you'], ['#ffb703', 'shard'], ['#2ee66b', 'exit'], ['#ff4757', 'guardian'],
  ];
  legend.forEach(([colour, label], i) => {
    const lx = s.x + 22 + i * 82;
    ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
    text(ctx, label, lx + 11, ly, 13.5, '#cfd6e4', 'left', 700);
  });
  // Shard pips
  const py = s.y + 396;
  text(ctx, f.exitOpen ? 'EXIT UNSEALED — GO!' : `SHARDS TO UNSEAL EXIT`, s.x + 20, py, 17,
    f.exitOpen ? '#6effaa' : '#f4f1e6', 'left', 900);
  for (let i = 0; i < f.spec.shardsNeeded; i++) {
    const px = s.x + 34 + i * 38;
    ctx.save();
    ctx.translate(px, py + 34);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i < f.shardsCarried ? '#ffd166' : 'rgba(255,209,102,0.16)';
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.restore();
  }
  text(ctx, `${f.shardsCarried}/${f.spec.shardsNeeded}`, s.x + s.w - 22, py + 34, 24, '#ffd166', 'right', 900);
  // Tools inventory
  const ty = s.y + 486;
  text(ctx, 'TOOLS', s.x + 20, ty, 17, '#f4f1e6', 'left', 900);
  const rows = [
    ['pulse', `Lumen Pulse ×${f.pulses}`, 'SPACE'],
    ['breaker', `Wall Breaker ×${f.breakers}`, 'E'],
  ];
  rows.forEach(([kind, label, key], i) => {
    const ry = ty + 36 + i * 44;
    drawToolIcon(ctx, kind, s.x + 36, ry, t);
    text(ctx, label, s.x + 62, ry, 18, '#f4f1e6', 'left', 800);
    ctx.beginPath(); ctx.roundRect(s.x + s.w - 108, ry - 15, 86, 30, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    text(ctx, key, s.x + s.w - 65, ry, 14, '#ffe9a8', 'center', 900);
  });
  const best = run.best[run.floorIndex];
  text(ctx, `Par ${formatTime(f.spec.par)}${best ? ` · best ${formatTime(best)}` : ''} · ${f.spec.theme.wing}`,
    s.x + 20, s.y + s.h - 24, 15.5, '#9fb0c9', 'left', 700);
}

function drawHud(ctx, run) {
  const f = run.floor;
  const total = f.elapsed + f.penalty;
  ctx.fillStyle = '#0d1220';
  ctx.fillRect(0, 0, VIEW_W, LAYOUT.hud.h);
  ctx.fillStyle = 'rgba(255,209,102,0.5)';
  ctx.fillRect(0, LAYOUT.hud.h - 2, VIEW_W, 2);
  text(ctx, 'LUMEN LABYRINTH', 20, 24, 21, '#ffd166', 'left', 900);
  text(ctx, `Floor ${f.spec.number}/${TOTAL_FLOORS} · ${f.spec.name}`, 20, 50, 16, '#cfd6e4', 'left', 700);
  const stat = (label, value, x, colour = '#ffffff') => {
    text(ctx, label, x, 20, 13, '#8fa0ba', 'center', 900);
    text(ctx, value, x, 46, 27, colour, 'center', 900);
  };
  stat('TIME', formatTime(total), 470, total > f.spec.par ? '#ff8fa3' : '#ffffff');
  stat('STEPS', String(f.steps), 610);
  stat('SHARDS', `${f.shardsCarried}/${f.spec.shardsNeeded}`, 745, '#ffd166');
  stat('SCORE', run.score.toLocaleString('en-US'), 905);
  // Hearts
  for (let i = 0; i < 5; i++) {
    const hx = 1030 + i * 34, hy = 34;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(0.95, 0.95);
    ctx.beginPath();
    ctx.moveTo(0, 11);
    ctx.bezierCurveTo(-16, -2, -9, -14, 0, -6);
    ctx.bezierCurveTo(9, -14, 16, -2, 0, 11);
    ctx.fillStyle = i < run.hearts ? '#ff5d7a' : 'rgba(255,93,122,0.16)';
    ctx.fill();
    ctx.restore();
  }
  if (f.penalty) text(ctx, `+${f.penalty}s penalties`, 610, 62, 11.5, '#ff8fa3', 'center', 700);
}

function drawFooter(ctx, run) {
  const foot = LAYOUT.foot;
  panel(ctx, foot.x, foot.y, foot.w, foot.h, 'rgba(13,18,32,0.92)');
  const raw = run.time < run.messageUntil ? run.message : 'Gather shards, unseal the exit, beat par.';
  const msg = raw.length > 54 ? `${raw.slice(0, 53)}…` : raw;
  text(ctx, msg, foot.x + 22, foot.y + 28, 18, '#ffe9a8', 'left', 800);
  text(ctx, 'WASD move · SHIFT dash · SPACE pulse · E break · click = path · P · R · M · F',
    foot.x + foot.w - 22, foot.y + 28, 15, '#9fb0c9', 'right', 700);
}

export function menuButtons(run) {
  const buttons = [];
  buttons.push({ id: 'start', x: 440, y: 556, w: 400, h: 62, label: `▶  ENTER FLOOR ${run.floorIndex + 1}` });
  for (let i = 0; i < TOTAL_FLOORS; i++) {
    buttons.push({
      id: `floor:${i}`,
      x: 256 + (i % 6) * 128, y: 640 + Math.floor(i / 6) * 52, w: 116, h: 42,
      label: `${i + 1}`, locked: i >= run.unlocked,
    });
  }
  return buttons;
}

function drawMenu(ctx, run, t) {
  ctx.fillStyle = 'rgba(6,9,18,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 210, 44, 860, 712, 'rgba(11,16,30,0.97)');
  drawShard(ctx, 640, 108, t, 1.5);
  text(ctx, 'LUMEN LABYRINTH', 640, 168, 54, '#ffd166', 'center', 900);
  text(ctx, '12 floors of the Sunken Observatory · 5 tools · 4 wings of guardians', 640, 208, 20, '#cfd6e4', 'center', 700);
  const rules = [
    ['◆', 'Gather lumen shards in the dead ends — they unseal the glowing EXIT.'],
    ['▦', 'Your map fills in as you explore; pulse to reveal more and get a bearing.'],
    ['◷', 'Every run is timed and counted: steps, penalties, par. Wrong turns cost.'],
    ['♥', 'Guardians hunt by corridor. Dash, break walls, freeze them — or lose hearts.'],
  ];
  rules.forEach(([icon, line], i) => {
    const y = 258 + i * 40;
    text(ctx, icon, 330, y, 24, '#7bf1d3', 'center', 900);
    text(ctx, line, 362, y, 19.5, '#f4f1e6', 'left', 700);
  });
  text(ctx, TOOLS.map((tool) => `${tool.name}`).join('  ·  '), 640, 438, 17, '#8ad8ff', 'center', 800);
  text(ctx, 'WASD / arrows move · SHIFT dash · SPACE pulse · E break · click a mapped tile to path there',
    640, 470, 16.5, '#9fb0c9', 'center', 700);
  text(ctx, 'Right-click pulses. Beat par for a bonus. Clear all 12 floors to light the Dome.',
    640, 498, 16.5, '#9fb0c9', 'center', 700);
  for (const b of menuButtons(run)) {
    if (b.id === 'start') {
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fillStyle = '#ffb703'; ctx.fill();
      ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 3; ctx.stroke();
      text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 26, '#3a2700', 'center', 900);
    } else {
      const i = Number(b.id.split(':')[1]);
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.fillStyle = b.locked ? 'rgba(255,255,255,0.05)' : i === run.floorIndex ? 'rgba(255,183,3,0.35)' : 'rgba(123,241,211,0.16)';
      ctx.fill();
      ctx.strokeStyle = b.locked ? 'rgba(255,255,255,0.15)' : 'rgba(255,209,102,0.6)';
      ctx.lineWidth = 1.5; ctx.stroke();
      const best = run.best[i];
      text(ctx, b.locked ? `🔒 ${b.label}` : `Floor ${b.label}${best ? ` · ${formatTime(best)}` : ''}`,
        b.x + b.w / 2, b.y + b.h / 2 + 1, 15, b.locked ? '#5f6d84' : '#f4f1e6', 'center', 800);
    }
  }
}

function drawEndPanel(ctx, run, t) {
  const f = run.floor;
  ctx.fillStyle = 'rgba(6,9,18,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 340, 150, 600, 500, 'rgba(11,16,30,0.97)');
  if (run.mode === 'clear' || run.mode === 'victory') {
    drawShard(ctx, 640, 222, t, 1.6);
    text(ctx, run.mode === 'victory' ? 'THE DOME IS LIT!' : `FLOOR ${f.spec.number} CLEAR!`,
      640, 292, 44, '#6effaa', 'center', 900);
    text(ctx, run.mode === 'victory'
      ? 'All 12 floors mapped. The Observatory glows again.'
      : `${f.spec.name} mapped — the stair down is open.`, 640, 332, 19, '#cfd6e4', 'center', 700);
    const r = f.result || { total: 0, parBonus: 0, gained: 0, steps: f.steps, shards: f.shardsCarried };
    const rows = [
      ['Time', `${formatTime(r.total)}  (par ${formatTime(f.spec.par)})`],
      ['Steps counted', String(r.steps)],
      ['Shards carried', `${r.shards} / ${f.spec.shardsNeeded}`],
      ['Par bonus', `+${r.parBonus}`],
      ['Floor reward', `+${r.gained}`],
      ['Total score', run.score.toLocaleString('en-US')],
    ];
    rows.forEach(([label, value], i) => {
      const y = 372 + i * 34;
      text(ctx, label, 450, y, 19, '#9fb0c9', 'left', 700);
      text(ctx, value, 830, y, 21, '#ffffff', 'right', 900);
    });
    ctx.beginPath(); ctx.roundRect(470, 584, 340, 52, 14);
    ctx.fillStyle = '#ffb703'; ctx.fill();
    text(ctx, run.mode === 'victory' ? '▶  PLAY AGAIN (ENTER)' : `▶  FLOOR ${f.spec.number + 1} (ENTER)`,
      640, 611, 22, '#3a2700', 'center', 900);
  } else if (run.mode === 'over') {
    text(ctx, 'THE LANTERN GOES OUT', 640, 250, 40, '#ff8fa3', 'center', 900);
    text(ctx, `The guardians of ${f.spec.name} keep their maze — this time.`, 640, 296, 19, '#cfd6e4', 'center', 700);
    const rows = [
      ['Floor reached', `${f.spec.number} / ${TOTAL_FLOORS}`],
      ['Time survived', formatTime(f.elapsed + f.penalty)],
      ['Steps counted', String(f.steps)],
      ['Shards carried', `${f.shardsCarried} / ${f.spec.shardsNeeded}`],
      ['Score', run.score.toLocaleString('en-US')],
    ];
    rows.forEach(([label, value], i) => {
      const y = 356 + i * 40;
      text(ctx, label, 450, y, 19, '#9fb0c9', 'left', 700);
      text(ctx, value, 830, y, 21, '#ffffff', 'right', 900);
    });
    ctx.beginPath(); ctx.roundRect(470, 576, 340, 56, 14);
    ctx.fillStyle = '#ffb703'; ctx.fill();
    text(ctx, '↻  TRY AGAIN (ENTER)', 640, 605, 22, '#3a2700', 'center', 900);
  } else if (run.mode === 'pause') {
    text(ctx, 'PAUSED', 640, 330, 48, '#ffd166', 'center', 900);
    text(ctx, 'P or ENTER to resume · R restarts the floor · M mutes', 640, 392, 19, '#cfd6e4', 'center', 700);
    text(ctx, `Floor ${f.spec.number} · ${formatTime(f.elapsed + f.penalty)} · ${f.steps} steps · ${f.shardsCarried}/${f.spec.shardsNeeded} shards`,
      640, 436, 19, '#ffffff', 'center', 800);
  }
}

export function renderGame(ctx, run) {
  const t = run.time;
  ctx.fillStyle = '#0a0e1a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!run.floor) return;
  drawHud(ctx, run);
  drawMaze(ctx, run, t);
  drawSidebar(ctx, run, t);
  drawFooter(ctx, run);
  if (run.mode === 'menu') drawMenu(ctx, run, t);
  else if (run.mode !== 'play') drawEndPanel(ctx, run, t);
}
