// Ember Isle tuning: every number the world, the player and the wolves play by.
// One place to balance the game; nothing here draws or listens, it only says how big,
// how fast and how costly things are.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1800, islandX: 1300, islandY: 900, islandRX: 1150, islandRY: 780, beach: 90 };
export const DAY_LENGTH = 100; // seconds per full day; win at the start of day 4
export const WIN_DAY = 4;
export const PLAYER = {
  speed: 185,
  radius: 16,
  maxHp: 100,
  maxHunger: 100,
  gatherRange: 110,
  swingRange: 78,
  swingTime: 0.32,
  eatBerryHunger: 26,
};
export const HUNGER = {
  drainPerSecond: 0.42, // about 4 minutes of hunger from full
  nightMultiplier: 1.5,
  rainMultiplier: 1.2,
  shelterMultiplier: 0.5,
  starvingDamagePerSecond: 2.2,
  regenNearWarmthPerSecond: 1.6,
};
export const GATHER = {
  treeWood: 3, // swings a tree survives, one wood each
  rockStone: 3,
  bushBerries: 3,
  bushRegrowSeconds: 45,
  swingSeconds: 0.34,
};
export const CRAFT = {
  campfire: { wood: 3, stone: 2, label: 'Campfire', key: '1' },
  shelter: { wood: 5, stone: 2, label: 'Shelter', key: '2' },
  spear: { wood: 2, stone: 1, label: 'Spear', key: '3' },
};
export const FIRE = { fuelSeconds: 70, refuelSeconds: 35, lightRadius: 200, wolfKeepOut: 215 };
export const SHELTER = { healRadius: 130 };
export const WOLF = {
  speed: 138,
  radius: 15,
  hp: 2,
  biteDamage: 11,
  biteCooldown: 1.1,
  spawnPerNight: (day) => Math.min(3, day),
};
export const COUNTS = { trees: 26, rocks: 14, bushes: 12 };
