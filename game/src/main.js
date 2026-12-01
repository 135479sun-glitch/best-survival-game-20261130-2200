// Ember Isle boot: the frame loop, the screens, and turning clicks into walks, gathers
// and craft presses. In shot mode (?shot=day|gather|night|dawn&seed=1) it stages one scene
// and paints it, so the screenshots are the live game at a fixed moment.
import { VIEW } from './config.js';
import { Input } from './input.js';
import { createWorld, pressKey, resetWorld, stepWorld, swingAt } from './world.js';
import { STATUS_OVER, STATUS_PLAY, STATUS_TITLE, STATUS_WON } from './world.js';
import { cameraFor, drawGame, hudLayout } from './render.js';
import { stageShot } from './shots.js';
import { SoundFX } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const sfx = new SoundFX();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7') || 7;
const world = createWorld(seed);

let paused = false;
let lastGathered = 0;
let lastCrafted = 0;
let lastSlain = 0;

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

/** Turn a screen-space click into a game action: HUD buttons, screens, then the world. */
function handleClick(click) {
  sfx.unlock();
  if (world.status === STATUS_TITLE) {
    world.status = STATUS_PLAY;
    announce('Day 1 — gather wood, stone and berries before dark.');
    return;
  }
  if (world.status === STATUS_WON || world.status === STATUS_OVER) {
    resetWorld(world, (Math.random() * 1e9) | 0);
    world.status = STATUS_PLAY;
    announce('Day 1 — gather wood, stone and berries before dark.');
    return;
  }
  // HUD craft buttons.
  const layout = hudLayout();
  for (const c of layout.crafts) {
    if (click.x >= c.x && click.x <= c.x + c.w && click.y >= layout.barY && click.y <= layout.barY + layout.barH) {
      pressKey(world, c.key);
      return;
    }
  }
  // The world: click a resource to gather it, click ground to walk there.
  const cam = cameraFor(world);
  const wx = click.x + cam.x;
  const wy = click.y + cam.y;
  const p = world.player;
  const dx = wx - p.x;
  const dy = wy - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 110) {
    swingAt(world, wx, wy);
  } else {
    p.moveTarget = { x: wx, y: wy };
    p.gather = null;
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - frame.last) / 1000 || 0.016);
  frame.last = now;
  for (const key of input.takePressed()) {
    if (key === 'p') {
      paused = !paused;
      continue;
    }
    if (key === 'm') {
      sfx.muted = !sfx.muted;
      continue;
    }
    if (!paused) pressKey(world, key);
  }
  for (const click of input.takeClicks()) handleClick(click);
  if (!paused && world.status === STATUS_PLAY) {
    const mv = input.moveVector();
    stepWorld(world, dt, mv);
    if (world.stats.gathered > lastGathered) { sfx.pickup(); lastGathered = world.stats.gathered; }
    if (world.stats.crafted > lastCrafted) { sfx.craft(); lastCrafted = world.stats.crafted; }
    if (world.stats.wolvesSlain > lastSlain) { sfx.howl(); lastSlain = world.stats.wolvesSlain; }
    if (world.player.hp < 30 && world.player.hp > 0) announce('Low health — get to your fire or shelter!');
  }
  drawGame(ctx, world);
  if (paused && world.status === STATUS_PLAY) {
    ctx.fillStyle = 'rgba(10, 16, 30, 0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Press P to carry on', VIEW.width / 2, VIEW.height / 2 + 36);
    ctx.textAlign = 'left';
  }
  requestAnimationFrame(frame);
}
frame.last = 0;

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', resize);

if (shotName) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  stageShot(shotName, world);
  drawGame(ctx, world);
  document.title = `Ember Isle — ${shotName}`;
} else {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  resize();
  announce('Ember Isle — a castaway survival game. Click to begin.');
  requestAnimationFrame(frame);
}
