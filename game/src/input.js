// Keyboard + mouse, normalised into one state the world update reads.
// WASD/arrows move, SHIFT dashes, SPACE pulses, E breaks, P pauses,
// R restarts the floor, M mutes, F fullscreens, ENTER confirms,
// left-click sets a wayfinder path, right-click pulses.

export function createInput(canvas, toWorld) {
  const keys = new Set();
  const pressed = new Set();
  const input = {
    keys,
    mouse: { x: 0, y: 0, down: false },
    clickCell: null,     // {x, y} maze cell from a left click, consumed by world
    pulseClicked: false, // right click
    anyKey: false,
    axis() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    dashing: () => keys.has('shift'),
    wasPressed: (key) => pressed.has(key),
    endFrame: () => { pressed.clear(); input.clickCell = null; input.pulseClicked = false; },
  };

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    if (!keys.has(key)) pressed.add(key === ' ' ? 'space' : key);
    keys.add(key);
    input.anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e.clientX, e.clientY);
    input.mouse.x = p.x; input.mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toWorld(e.clientX, e.clientY);
    input.mouse.x = p.x; input.mouse.y = p.y;
    input.mouse.down = true;
    input.anyKey = true;
    if (e.button === 2) input.pulseClicked = true;
    else input.clickPoint = p;
  });
  window.addEventListener('pointerup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
