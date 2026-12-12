// Lumen Labyrinth — boot, main loop and screen flow.
// Twelve seeded maze floors: gather lumen shards from the dead ends to
// unseal the exit, fill the map as you go, and beat par while guardians
// hunt the corridors. Keyboard and mouse, offline, no assets but code.

import { VIEW_H, VIEW_W } from './config.js';
import { createInput } from './input.js';
import { menuButtons, renderGame, screenToCell } from './render.js';
import { stageShot } from './shots.js';
import { createRun, setPathTo, startFloor, updateWorld, useBreaker, usePulse } from './world.js';
import { initAudio, isMuted, setMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'lumen-observatory';
const run = createRun(seed);

// Saved progress (unlocked floors + best times) survives between visits.
try {
  const saved = JSON.parse(localStorage.getItem('lumen-labyrinth') || 'null');
  if (saved) {
    run.unlocked = Math.max(1, Math.min(12, saved.unlocked || 1));
    run.best = saved.best || {};
  }
} catch { /* storage unavailable: play without it */ }

function saveProgress() {
  try {
    localStorage.setItem('lumen-labyrinth', JSON.stringify({ unlocked: run.unlocked, best: run.best }));
  } catch { /* ignore */ }
}

let scale = 1, offsetX = 0, offsetY = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  offsetX = (canvas.width - VIEW_W * scale) / 2;
  offsetY = (canvas.height - VIEW_H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas, (clientX, clientY) => {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
});

function announce() {
  if (!run.floor) return;
  const f = run.floor;
  statusEl.textContent =
    `Floor ${f.spec.number} ${f.spec.name}. ${f.shardsCarried} of ${f.spec.shardsNeeded} shards. ` +
    `${f.exitOpen ? 'Exit unsealed.' : 'Exit sealed.'} ${run.hearts} hearts.`;
}

function beginRun(floorIndex) {
  run.score = floorIndex === 0 ? 0 : run.score;
  run.hearts = 3;
  startFloor(run, floorIndex);
  announce();
}

function handleClick(point) {
  if (run.mode === 'menu') {
    for (const b of menuButtons(run)) {
      if (point.x < b.x || point.x > b.x + b.w || point.y < b.y || point.y > b.y + b.h) continue;
      if (b.id === 'start') { sfx.click(); beginRun(run.floorIndex); }
      else if (!b.locked) {
        const i = Number(b.id.split(':')[1]);
        run.floorIndex = i;
        sfx.click();
        beginRun(i);
      }
      return;
    }
    return;
  }
  if (run.mode === 'clear' || run.mode === 'victory' || run.mode === 'over') {
    if (point.x >= 470 && point.x <= 810 && point.y >= 576 && point.y <= 640) advance();
    return;
  }
  if (run.mode === 'play') {
    const cell = screenToCell(run, point.x, point.y);
    if (cell) setPathTo(run, cell.x, cell.y);
  }
}

function advance() {
  if (run.mode === 'clear') {
    startFloor(run, run.floorIndex + 1);
  } else if (run.mode === 'victory') {
    run.score = 0;
    run.hearts = 3;
    startFloor(run, 0);
  } else if (run.mode === 'over') {
    run.hearts = 3;
    startFloor(run, run.floorIndex);
  }
  saveProgress();
  announce();
}

function handleKeys() {
  if (input.anyKey) initAudio();
  if (input.wasPressed('m')) setMuted(!isMuted());
  if (input.wasPressed('f')) {
    if (document.fullscreenElement) document.exitFullscreen();
    else canvas.requestFullscreen?.();
  }
  if (run.mode === 'menu') {
    if (input.wasPressed('enter') || input.wasPressed('space')) beginRun(run.floorIndex);
  } else if (run.mode === 'play') {
    if (input.wasPressed('space') || input.pulseClicked) usePulse(run);
    if (input.wasPressed('e')) useBreaker(run);
    if (input.wasPressed('p') || input.wasPressed('escape')) run.mode = 'pause';
    if (input.wasPressed('r')) { run.hearts = 3; startFloor(run, run.floorIndex); }
  } else if (run.mode === 'pause') {
    if (input.wasPressed('p') || input.wasPressed('enter') || input.wasPressed('escape')) run.mode = 'play';
    if (input.wasPressed('r')) { run.hearts = 3; startFloor(run, run.floorIndex); }
  } else if (run.mode === 'clear' || run.mode === 'victory' || run.mode === 'over') {
    if (input.wasPressed('enter') || input.wasPressed('space')) advance();
  }
  if (input.clickPoint) {
    handleClick(input.clickPoint);
    input.clickPoint = null;
  }
}

let last = performance.now();
let announcedMode = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A staged screenshot holds its moment; advanceTime still steps it.
  step(params.get('shot') ? 0 : dt);
  draw();
  requestAnimationFrame(frame);
}

function step(dt) {
  handleKeys();
  const before = run.mode;
  updateWorld(run, input, dt);
  if (run.mode !== before && (run.mode === 'clear' || run.mode === 'victory')) saveProgress();
  if (run.mode !== announcedMode) { announcedMode = run.mode; announce(); }
  input.endFrame();
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0a0e1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  renderGame(ctx, run);
}

// Boot: a staged screenshot, or the menu over floor 1's maze.
const shot = params.get('shot');
if (!shot || !stageShot(run, shot)) {
  startFloor(run, 0);
  run.mode = 'menu';
}
announce();
requestAnimationFrame(frame);

// Test hooks: deterministic stepping and a text view of the state.
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) step(1 / 60);
  draw();
};
window.render_game_to_text = () => {
  const f = run.floor;
  return JSON.stringify({
    game: 'Lumen Labyrinth',
    mode: run.mode,
    floor: f ? f.spec.number : null,
    floorName: f ? f.spec.name : null,
    player: f ? { x: +f.player.x.toFixed(2), y: +f.player.y.toFixed(2), cell: [f.player.cellX, f.player.cellY] } : null,
    exit: f ? { cell: [f.exit.x, f.exit.y], open: f.exitOpen } : null,
    shards: f ? `${f.shardsCarried}/${f.spec.shardsNeeded}` : null,
    pulses: f?.pulses, breakers: f?.breakers,
    guardians: f ? f.guardians.map((g) => ({ cell: [g.cellX, g.cellY], frozen: +g.frozen.toFixed(1) })) : [],
    time: f ? +(f.elapsed + f.penalty).toFixed(1) : 0,
    steps: f?.steps, score: run.score, hearts: run.hearts,
    mappedCells: f ? f.explored.size : 0,
    message: run.message,
  });
};
window.__lumenRun = run;
