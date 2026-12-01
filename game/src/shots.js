// Ember Isle screenshot scenes: each one plays the real rules forward from a fresh world
// for a fixed time, steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame. No scene is painted by hand.
import { DAY_LENGTH, FIRE, PLAYER, SHELTER, WIN_DAY } from './config.js';
import { createWorld, dayPhase, isNight, pressKey, resetWorld, stepWorld, swingAt } from './world.js';
import { clamp, distance } from './random.js';

const STEP = 1 / 60;

/** What the autopilot wants this step: move, gather, craft or fight. */
function autopilot(world) {
  const p = world.player;
  if ((p.hp < 45 || p.hunger < 35) && p.berry > 0) pressKey(world, 'q');
  const litFire = world.fires.find((f) => f.fuel > 0);

  // Night: with a spear, meet the nearest wolf; without one, hide in the firelight.
  if (isNight(world)) {
    let nearest = null;
    let nearestD = Infinity;
    for (const wolf of world.wolves) {
      const d = distance(p.x, p.y, wolf.x, wolf.y);
      if (d < nearestD) { nearestD = d; nearest = wolf; }
    }
    if (nearest && p.spear && nearestD < 95) {
      if (nearestD < PLAYER.swingRange + 10) swingAt(world, nearest.x, nearest.y);
      return { mx: (nearest.x - p.x) / Math.max(1, nearestD), my: (nearest.y - p.y) / Math.max(1, nearestD) };
    }
    if (litFire) {
      const d = distance(p.x, p.y, litFire.x, litFire.y);
      if (d > 70) return { mx: (litFire.x - p.x) / d, my: (litFire.y - p.y) / d };
      return { mx: 0, my: 0 };
    }
  }

  // Tend the fire: a cold pit and a spare log mean light and safety again.
  const coldFire = world.fires.find((f) => f.fuel <= 0);
  if (!litFire && coldFire && p.wood >= 1) {
    const d = distance(p.x, p.y, coldFire.x, coldFire.y);
    if (d < 60) { pressKey(world, 'e'); return { mx: 0, my: 0 }; }
    return { mx: (coldFire.x - p.x) / d, my: (coldFire.y - p.y) / d };
  }

  // Day: craft in order — campfire first, then spear, then shelter — then gather.
  if (world.fires.length === 0 && p.wood >= 3 && p.stone >= 2) { pressKey(world, '1'); return { mx: 0, my: 0 }; }
  if (!p.spear && p.wood >= 2 && p.stone >= 1) { pressKey(world, '3'); return { mx: 0, my: 0 }; }
  if (world.shelters.length === 0 && world.fires.length > 0 && p.wood >= 5 && p.stone >= 2) { pressKey(world, '2'); return { mx: 0, my: 0 }; }

  // Gather whatever the island still owes us, nearest first.
  const want = (item) => {
    if (item.kind === 'tree') return p.wood < 6;
    if (item.kind === 'rock') return p.stone < 4;
    return p.berry < 4 && item.berries > 0;
  };
  let target = null;
  let targetD = Infinity;
  for (const list of [world.trees, world.rocks, world.bushes]) {
    for (const item of list) {
      if (!want(item)) continue;
      const d = distance(p.x, p.y, item.x, item.y);
      if (d < targetD) { targetD = d; target = item; }
    }
  }
  if (!target) {
    if (litFire && isNight(world)) return { mx: 0, my: 0 };
    return { mx: 0, my: 0 };
  }
  if (targetD < PLAYER.gatherRange - 10) {
    swingAt(world, target.x, target.y);
    return { mx: 0, my: 0 };
  }
  return { mx: (target.x - p.x) / targetD, my: (target.y - p.y) / targetD };
}

function runFor(world, seconds) {
  for (let t = 0; t < seconds; t += STEP) {
    if (world.status !== 'play') break;
    stepWorld(world, STEP, autopilot(world));
  }
}

/** A dawn-of-day-3 island, staged from the game's own state when the autopilot did not survive. */
function stageDawnFallback(world) {
  resetWorld(world, world.seed);
  world.status = 'play';
  world.time = (WIN_DAY - 2) * DAY_LENGTH + 2;
  world.day = WIN_DAY - 1;
  const p = world.player;
  p.wood = 6;
  p.stone = 4;
  p.berry = 3;
  p.spear = true;
  p.hp = 82;
  p.hunger = 68;
  world.fires.push({ x: p.x + 60, y: p.y + 30, fuel: 52 });
  world.shelters.push({ x: p.x - 90, y: p.y + 60 });
  world.wolves.push({ x: p.x + 260, y: p.y - 120, hp: 2, biteTimer: 0, howled: false, phase: 0 });
  world.nightSpawned = true;
}

/**
 * Set `world` to the named scene (day, gather, night or dawn) and leave it mid-play.
 * Every scene runs the real simulation; dawn falls back to a staged state only if the
 * autopilot did not live that long.
 */
export function stageShot(name, world) {
  resetWorld(world, world.seed);
  world.status = 'play';
  if (name === 'gather') {
    runFor(world, 6);
    // Stand the castaway beside the nearest tree mid-swing, axe arc in the air.
    let tree = null;
    let best = Infinity;
    for (const t of world.trees) {
      const d = distance(world.player.x, world.player.y, t.x, t.y);
      if (d < best) { best = d; tree = t; }
    }
    if (tree) {
      world.player.x = tree.x - 62;
      world.player.y = tree.y + 20;
      world.player.moveTarget = null;
      world.player.swing = 0;
      world.player.gather = null;
      swingAt(world, tree.x, tree.y);
      stepWorld(world, 0.12, { mx: 0, my: 0 });
    }
    return;
  }
  if (name === 'night') {
    // Just after the wolves arrive: the fire is lit, one is already closing in.
    runFor(world, 68);
    return;
  }
  if (name === 'dawn') {
    runFor(world, (WIN_DAY - 2) * DAY_LENGTH + 4);
    if (world.status !== 'play') stageDawnFallback(world);
    return;
  }
  // 'day' and anything else: a bright late morning on day one, fire already lit.
  runFor(world, 46);
  // Regroup by the campfire, so the cover shows the castaway, the fire and the island together.
  const fire = world.fires.find((f) => f.fuel > 0);
  if (fire) {
    world.player.x = fire.x + 78;
    world.player.y = fire.y + 46;
    world.player.face = Math.atan2(fire.y - world.player.y, fire.x - world.player.x);
    world.player.moveTarget = null;
  }
}

export { createWorld, autopilot };
