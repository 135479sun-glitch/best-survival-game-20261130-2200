// Ember Isle world: the island, its resources, the castaway, the wolves, the day-night
// clock and the weather. It owns every rule and no drawing: render.js paints this state.
import { COUNTS, CRAFT, DAY_LENGTH, FIRE, GATHER, HUNGER, PLAYER, SHELTER, WIN_DAY, WOLF, WORLD } from './config.js';
import { clamp, distance, lerp, makeRng, range } from './random.js';

export const STATUS_TITLE = 'title';
export const STATUS_PLAY = 'play';
export const STATUS_WON = 'won';
export const STATUS_OVER = 'over';

/** Is a point on dry land (inside the island ellipse, past the beach)? */
export function onLand(x, y) {
  const dx = (x - WORLD.islandX) / WORLD.islandRX;
  const dy = (y - WORLD.islandY) / WORLD.islandRY;
  return dx * dx + dy * dy < 1;
}

export function onGrass(x, y) {
  const dx = (x - WORLD.islandX) / (WORLD.islandRX - WORLD.beach);
  const dy = (y - WORLD.islandY) / (WORLD.islandRY - WORLD.beach);
  return dx * dx + dy * dy < 1;
}

function scatterOnGrass(rng, count, margin) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard += 1;
    const x = range(rng, margin, WORLD.width - margin);
    const y = range(rng, margin, WORLD.height - margin);
    if (!onGrass(x, y)) continue;
    if (distance(x, y, WORLD.islandX, WORLD.islandY) < 150) continue; // keep the landing clearing open
    if (spots.some((s) => distance(x, y, s.x, s.y) < 90)) continue;
    spots.push({ x, y });
  }
  return spots;
}

/** Build a fresh island from a seed: trees, rocks, berry bushes and a pond. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed,
    rng,
    time: 0,
    day: 1,
    status: STATUS_TITLE,
    player: {
      x: WORLD.islandX, y: WORLD.islandY + 40, face: -Math.PI / 2, moving: false,
      hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
      wood: 0, stone: 0, berry: 2, spear: false,
      swing: 0, swingTarget: null, invuln: 0, moveTarget: null, gather: null,
    },
    trees: scatterOnGrass(rng, COUNTS.trees, 120).map((s) => ({ ...s, kind: 'tree', wood: GATHER.treeWood, shake: 0, sway: rng() * Math.PI * 2 })),
    rocks: scatterOnGrass(rng, COUNTS.rocks, 120).map((s) => ({ ...s, kind: 'rock', stone: GATHER.rockStone, shake: 0, size: range(rng, 16, 26) })),
    bushes: scatterOnGrass(rng, COUNTS.bushes, 120).map((s) => ({ ...s, kind: 'bush', berries: GATHER.bushBerries, regrow: 0 })),
    pond: { x: WORLD.islandX - 420, y: WORLD.islandY - 260, rx: 190, ry: 120 },
    fires: [],
    shelters: [],
    wolves: [],
    particles: [],
    floats: [],
    rain: [],
    stats: { gathered: 0, crafted: 0, wolvesSlain: 0, swings: 0 },
    message: '',
    messageTimer: 0,
    nightSpawned: false,
    rainToday: false,
    won: false,
  };
  return world;
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

/** 0..1 fraction through the current day, and the light level 0 (deep night) to 1 (noon). */
export function dayPhase(world) {
  return (world.time % DAY_LENGTH) / DAY_LENGTH;
}

export function isNight(world) {
  const p = dayPhase(world);
  return p >= 0.62 && p < 0.96;
}

export function lightLevel(world) {
  const p = dayPhase(world);
  if (p < 0.5) return lerp(0.85, 1, p / 0.5); // morning to noon
  if (p < 0.62) return lerp(1, 0.22, (p - 0.5) / 0.12); // dusk
  if (p < 0.96) return 0.18; // night
  return lerp(0.18, 0.85, (p - 0.96) / 0.04); // dawn
}

export function isRaining(world) {
  if (world.day === 1) return false;
  const p = dayPhase(world);
  // Day 2: a squall mid-afternoon. Day 3: rain at dawn, clearing by noon.
  if (world.day === 2) return p > 0.3 && p < 0.55;
  if (world.day === 3) return p > 0.05 && p < 0.35;
  return false;
}

function say(world, text) {
  world.message = text;
  world.messageTimer = 3.2;
}

function addFloat(world, x, y, text, color) {
  world.floats.push({ x, y, text, color, life: 1.1 });
}

function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const v = range(world.rng, speed * 0.4, speed);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: range(world.rng, 0.3, 0.7), color, size: range(world.rng, 2, 4) });
  }
}

function nearestResource(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const list of [world.trees, world.rocks, world.bushes]) {
    for (const item of list) {
      // A bush picked bare is still standing while it regrows: it yields nothing.
      if (item.kind === 'bush' && item.berries <= 0) continue;
      if (item.kind === 'tree' && item.wood <= 0) continue;
      if (item.kind === 'rock' && item.stone <= 0) continue;
      const d = distance(x, y, item.x, item.y);
      if (d < bestD) { bestD = d; best = item; }
    }
  }
  return best;
}

/** The player swings at whatever is in front: a resource, a wolf, or thin air. */
export function swingAt(world, wx, wy) {
  const p = world.player;
  if (p.swing > 0 || world.status !== STATUS_PLAY) return;
  p.swing = PLAYER.swingTime;
  p.face = Math.atan2(wy - p.y, wx - p.x);
  world.stats.swings += 1;
  const target = nearestResource(world, p.x, p.y, PLAYER.gatherRange);
  const inFront = target && distance(p.x, p.y, target.x, target.y) < PLAYER.gatherRange;
  if (inFront) {
    // Keep working the same resource: re-swinging must not restart its progress.
    if (!p.gather || p.gather.item !== target) p.gather = { item: target, progress: 0 };
    return;
  }
  // No resource: a spear swing can still catch a wolf.
  if (p.spear) {
    for (const wolf of world.wolves) {
      if (distance(p.x, p.y, wolf.x, wolf.y) < PLAYER.swingRange + WOLF.radius) {
        hurtWolf(world, wolf, 1, p.x, p.y);
      }
    }
  }
}

function hurtWolf(world, wolf, damage, fromX, fromY) {
  wolf.hp -= damage;
  const d = Math.max(1, distance(fromX, fromY, wolf.x, wolf.y));
  wolf.x += ((wolf.x - fromX) / d) * 26;
  wolf.y += ((wolf.y - fromY) / d) * 26;
  burst(world, wolf.x, wolf.y, '#e8e0c8', 8, 90);
  if (wolf.hp <= 0) {
    wolf.dead = true;
    world.stats.wolvesSlain += 1;
    addFloat(world, wolf.x, wolf.y, 'Wolf driven off!', '#ffd97a');
    say(world, 'Wolf driven off — the night is yours, for now.');
  }
}

function finishGather(world, item) {
  const p = world.player;
  if (item.kind === 'tree') {
    item.wood -= 1;
    p.wood += 1;
    world.stats.gathered += 1;
    addFloat(world, item.x, item.y - 30, '+1 wood', '#d9a05b');
    burst(world, item.x, item.y, '#8a5a2b', 6, 60);
    if (item.wood <= 0) world.trees = world.trees.filter((t) => t !== item);
  } else if (item.kind === 'rock') {
    item.stone -= 1;
    p.stone += 1;
    world.stats.gathered += 1;
    addFloat(world, item.x, item.y - 24, '+1 stone', '#b8bcc4');
    burst(world, item.x, item.y, '#9aa0aa', 6, 60);
    if (item.stone <= 0) world.rocks = world.rocks.filter((r) => r !== item);
  } else {
    item.berries -= 1;
    p.berry += 1;
    world.stats.gathered += 1;
    addFloat(world, item.x, item.y - 20, '+1 berry', '#e26d7a');
    if (item.berries <= 0) item.regrow = GATHER.bushRegrowSeconds;
  }
}

function tryCraft(world, kind) {
  const p = world.player;
  const recipe = CRAFT[kind];
  if (p.wood < recipe.wood || p.stone < recipe.stone) {
    say(world, `Need ${recipe.wood} wood and ${recipe.stone} stone for a ${recipe.label.toLowerCase()}.`);
    return false;
  }
  if (kind === 'spear' && p.spear) {
    say(world, 'You already carry a spear.');
    return false;
  }
  if (kind !== 'spear' && !onGrass(p.x, p.y)) {
    say(world, 'Build on the grass, not the sand.');
    return false;
  }
  p.wood -= recipe.wood;
  p.stone -= recipe.stone;
  world.stats.crafted += 1;
  if (kind === 'campfire') {
    world.fires.push({ x: p.x + Math.cos(p.face) * 34, y: p.y + Math.sin(p.face) * 34, fuel: FIRE.fuelSeconds });
    say(world, 'Campfire lit — its light keeps the wolves back.');
  } else if (kind === 'shelter') {
    world.shelters.push({ x: p.x + Math.cos(p.face) * 44, y: p.y + Math.sin(p.face) * 44 });
    say(world, 'Shelter raised — rest near it to mend and slow your hunger.');
  } else {
    p.spear = true;
    say(world, 'Spear crafted — click or press Space to strike.');
  }
  burst(world, p.x, p.y, '#ffd97a', 12, 110);
  return true;
}

function eatBerry(world) {
  const p = world.player;
  if (p.berry <= 0) {
    say(world, 'No berries — pick some from the bushes.');
    return;
  }
  if (p.hunger >= PLAYER.maxHunger) {
    say(world, 'Already full.');
    return;
  }
  p.berry -= 1;
  p.hunger = clamp(p.hunger + PLAYER.eatBerryHunger, 0, PLAYER.maxHunger);
  addFloat(world, p.x, p.y - 26, '+hunger', '#ff9fb0');
}

function refuelFire(world) {
  const p = world.player;
  const fire = world.fires.find((f) => distance(p.x, p.y, f.x, f.y) < 70);
  if (!fire) return false;
  if (p.wood <= 0) {
    say(world, 'No wood to feed the fire.');
    return false;
  }
  p.wood -= 1;
  fire.fuel = Math.min(FIRE.fuelSeconds, fire.fuel + FIRE.refuelSeconds);
  addFloat(world, fire.x, fire.y - 26, 'Fire fed', '#ffb347');
  return true;
}

/** One key press from the player: crafting keys, eating, refuelling. */
export function pressKey(world, key) {
  if (world.status !== STATUS_PLAY) return;
  if (key === '1') tryCraft(world, 'campfire');
  else if (key === '2') tryCraft(world, 'shelter');
  else if (key === '3') tryCraft(world, 'spear');
  else if (key === 'q') eatBerry(world);
  else if (key === 'e') {
    const target = nearestResource(world, world.player.x, world.player.y, PLAYER.gatherRange);
    if (target) swingAt(world, target.x, target.y);
    else refuelFire(world);
  } else if (key === ' ') {
    swingAt(world, world.player.x + Math.cos(world.player.face) * 60, world.player.y + Math.sin(world.player.face) * 60);
  }
}

function spawnWolves(world) {
  const count = WOLF.spawnPerNight(world.day);
  for (let i = 0; i < count; i += 1) {
    const angle = world.rng() * Math.PI * 2;
    const x = clamp(WORLD.islandX + Math.cos(angle) * (WORLD.islandRX - 60), 80, WORLD.width - 80);
    const y = clamp(WORLD.islandY + Math.sin(angle) * (WORLD.islandRY - 60), 80, WORLD.height - 80);
    world.wolves.push({ x, y, hp: WOLF.hp, biteTimer: 0, howled: false, phase: world.rng() * Math.PI * 2 });
  }
  say(world, `Night ${world.day} — something moves in the dark. Stay near the fire!`);
}

function stepWolves(world, dt) {
  const p = world.player;
  for (const wolf of world.wolves) {
    if (wolf.dead) continue;
    wolf.biteTimer -= dt;
    const d = distance(wolf.x, wolf.y, p.x, p.y);
    // A lit campfire holds wolves at its edge; a dead fire does not.
    const litFire = world.fires.find((f) => f.fuel > 0);
    const fireDist = litFire ? distance(wolf.x, wolf.y, litFire.x, litFire.y) : Infinity;
    const playerNearFire = litFire && distance(p.x, p.y, litFire.x, litFire.y) < FIRE.wolfKeepOut;
    let tx = p.x;
    let ty = p.y;
    if (litFire && fireDist < FIRE.wolfKeepOut && playerNearFire) {
      // Circle the firelight, looking for an opening.
      const a = Math.atan2(wolf.y - litFire.y, wolf.x - litFire.x) + dt * 0.55;
      tx = litFire.x + Math.cos(a) * (FIRE.wolfKeepOut + 6);
      ty = litFire.y + Math.sin(a) * (FIRE.wolfKeepOut + 6);
    }
    const dx = tx - wolf.x;
    const dy = ty - wolf.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = d < 320 ? WOLF.speed : WOLF.speed * 0.8;
    wolf.x += (dx / len) * speed * dt;
    wolf.y += (dy / len) * speed * dt;
    if (d < 30 && wolf.biteTimer <= 0 && p.invuln <= 0) {
      wolf.biteTimer = WOLF.biteCooldown;
      p.hp -= WOLF.biteDamage;
      p.invuln = 0.7;
      burst(world, p.x, p.y, '#e04848', 10, 120);
      addFloat(world, p.x, p.y - 28, `-${WOLF.biteDamage} hp`, '#ff6b6b');
      say(world, 'A wolf bites you!');
    }
  }
  world.wolves = world.wolves.filter((w) => !w.dead);
}

/** Advance the world by dt seconds. Input is {mx, my} movement -1..1 and a click target. */
export function stepWorld(world, dt, input) {
  if (world.status !== STATUS_PLAY) return;
  world.time += dt;
  const newDay = Math.floor(world.time / DAY_LENGTH) + 1;
  if (newDay !== world.day) {
    world.day = newDay;
    world.nightSpawned = false;
    if (world.day >= WIN_DAY) {
      world.status = STATUS_WON;
      world.won = true;
      return;
    }
    say(world, `Day ${world.day} — the sun rises over Ember Isle.`);
  }
  if (isNight(world) && !world.nightSpawned) {
    world.nightSpawned = true;
    spawnWolves(world);
  }
  if (!isNight(world) && world.wolves.length > 0) {
    world.wolves = [];
    say(world, 'Dawn breaks — the wolves melt back into the trees.');
  }

  const p = world.player;
  // Movement: keys win over click-to-move.
  let mx = input.mx;
  let my = input.my;
  if (mx === 0 && my === 0 && p.moveTarget) {
    const d = distance(p.x, p.y, p.moveTarget.x, p.moveTarget.y);
    if (d < 8) p.moveTarget = null;
    else {
      mx = (p.moveTarget.x - p.x) / d;
      my = (p.moveTarget.y - p.y) / d;
    }
  }
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my) || 1;
    const nx = p.x + (mx / len) * PLAYER.speed * dt;
    const ny = p.y + (my / len) * PLAYER.speed * dt;
    if (onLand(nx, p.y)) p.x = nx;
    if (onLand(p.x, ny)) p.y = ny;
    p.face = Math.atan2(my, mx);
    p.moving = true;
    p.moveTarget = null;
  } else {
    p.moving = false;
  }

  // Gathering: swings land one at a time on the targeted resource.
  if (p.gather) {
    const item = p.gather.item;
    const gone = item.kind === 'tree' ? !world.trees.includes(item) : item.kind === 'rock' ? !world.rocks.includes(item) : item.berries <= 0 && item.regrow > 0;
    if (gone || distance(p.x, p.y, item.x, item.y) > PLAYER.gatherRange + 20) {
      p.gather = null;
    } else {
      p.gather.progress += dt;
      if (p.gather.progress >= GATHER.swingSeconds) {
        p.gather.progress = 0;
        item.shake = 0.25;
        finishGather(world, item);
        if ((item.kind === 'tree' && item.wood <= 0) || (item.kind === 'rock' && item.stone <= 0) || (item.kind === 'bush' && item.berries <= 0)) {
          p.gather = null;
        }
      }
    }
  }
  if (p.swing > 0) p.swing -= dt;
  if (p.invuln > 0) p.invuln -= dt;

  // Hunger and health.
  let drain = HUNGER.drainPerSecond;
  if (isNight(world)) drain *= HUNGER.nightMultiplier;
  if (isRaining(world)) drain *= HUNGER.rainMultiplier;
  const nearShelter = world.shelters.some((s) => distance(p.x, p.y, s.x, s.y) < SHELTER.healRadius);
  if (nearShelter) drain *= HUNGER.shelterMultiplier;
  p.hunger = clamp(p.hunger - drain * dt, 0, PLAYER.maxHunger);
  const nearFire = world.fires.some((f) => f.fuel > 0 && distance(p.x, p.y, f.x, f.y) < FIRE.lightRadius + 40);
  if (p.hunger <= 0) {
    p.hp -= HUNGER.starvingDamagePerSecond * dt;
  } else if ((nearFire || nearShelter) && p.hp < PLAYER.maxHp) {
    p.hp = clamp(p.hp + HUNGER.regenNearWarmthPerSecond * dt, 0, PLAYER.maxHp);
  }
  if (p.hp <= 0) {
    p.hp = 0;
    world.status = STATUS_OVER;
    return;
  }

  // Fires burn down to cold pits (they stay on the ground, unlit); bushes regrow; rain falls.
  for (const fire of world.fires) fire.fuel = Math.max(0, fire.fuel - dt);
  for (const bush of world.bushes) {
    if (bush.berries <= 0 && bush.regrow > 0) {
      bush.regrow -= dt;
      if (bush.regrow <= 0) bush.berries = GATHER.bushBerries;
    }
  }
  for (const item of [...world.trees, ...world.rocks]) {
    if (item.shake > 0) item.shake -= dt;
  }
  if (isRaining(world)) {
    if (world.rng() < dt * 40) {
      world.rain.push({ x: range(world.rng, p.x - 700, p.x + 700), y: range(world.rng, p.y - 420, p.y + 420), v: range(world.rng, 520, 640) });
    }
  }
  for (const drop of world.rain) drop.y += drop.v * dt;
  world.rain = world.rain.filter((d) => d.y < p.y + 460);

  stepWolves(world, dt);

  // Particles and floating text fade.
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  for (const f of world.floats) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  world.floats = world.floats.filter((f) => f.life > 0);
  if (world.messageTimer > 0) world.messageTimer -= dt;
}
