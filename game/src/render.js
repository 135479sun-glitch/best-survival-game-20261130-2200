// Ember Isle rendering: everything the eye sees, painted on one canvas — the island, its
// creatures, the day-night light and the HUD in the same hand-drawn art. No images: every
// shape is drawn from the world state, so screenshots are always the live game.
import { CRAFT, DAY_LENGTH, FIRE, PLAYER, SHELTER, VIEW, WIN_DAY, WORLD } from './config.js';
import { dayPhase as phaseOf, isNight, isRaining, lightLevel } from './world.js';
import { clamp } from './random.js';

const INK = '#2b2118';
const PANEL = 'rgba(24, 18, 12, 0.72)';

export function cameraFor(world) {
  const p = world.player;
  const x = clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
  const y = clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  return { x, y };
}

function ellipsePath(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function drawSeaAndSand(ctx, cam, world) {
  const t = world.time;
  // Deep water with slow drifting swell lines.
  const sea = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sea.addColorStop(0, '#1d6f8e');
  sea.addColorStop(1, '#155a78');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const wy = ((i * 173 + t * 12) % (VIEW.height + 80)) - 40;
    ctx.beginPath();
    ctx.moveTo(-cam.x * 0.2 + (i % 2) * 60 - cam.x * 0.05, wy);
    ctx.quadraticCurveTo(VIEW.width * 0.5, wy + 14, VIEW.width, wy - 6);
    ctx.stroke();
  }
  // The island: sand ring, then grass.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = '#e8d39a';
  ellipsePath(ctx, WORLD.islandX, WORLD.islandY, WORLD.islandRX, WORLD.islandRY);
  ctx.fill();
  ctx.fillStyle = '#7fae5a';
  ellipsePath(ctx, WORLD.islandX, WORLD.islandY, WORLD.islandRX - WORLD.beach, WORLD.islandRY - WORLD.beach);
  ctx.fill();
  // Grass mottling.
  ctx.fillStyle = 'rgba(90, 140, 60, 0.35)';
  for (let i = 0; i < 40; i += 1) {
    const gx = WORLD.islandX + Math.sin(i * 12.9898) * (WORLD.islandRX - 220);
    const gy = WORLD.islandY + Math.cos(i * 7.233) * (WORLD.islandRY - 180);
    ellipsePath(ctx, gx, gy, 60 + (i % 5) * 18, 34 + (i % 3) * 12);
    ctx.fill();
  }
  // The pond.
  ctx.fillStyle = '#4d9bb8';
  ellipsePath(ctx, world.pond.x, world.pond.y, world.pond.rx, world.pond.ry);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ellipsePath(ctx, world.pond.x - 30, world.pond.y - 18, 70, 26);
  ctx.fill();
  ctx.restore();
}

function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 0.9 + tree.sway) * 0.05;
  const shake = tree.shake > 0 ? Math.sin(tree.shake * 40) * 3 : 0;
  ctx.save();
  ctx.translate(tree.x + shake, tree.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipsePath(ctx, 0, 4, 26, 9);
  ctx.fill();
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(-5, -26, 10, 30);
  ctx.rotate(sway);
  ctx.fillStyle = '#3f7d33';
  ellipsePath(ctx, 0, -44, 30, 24);
  ctx.fill();
  ctx.fillStyle = '#4c9440';
  ellipsePath(ctx, -14, -34, 20, 15);
  ctx.fill();
  ellipsePath(ctx, 14, -34, 20, 15);
  ctx.fill();
  ctx.fillStyle = '#5da84d';
  ellipsePath(ctx, 0, -56, 18, 13);
  ctx.fill();
  ctx.restore();
}

function drawRock(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipsePath(ctx, 0, 4, rock.size, 8);
  ctx.fill();
  ctx.fillStyle = '#8d929c';
  ctx.beginPath();
  ctx.moveTo(-rock.size, 4);
  ctx.lineTo(-rock.size * 0.5, -rock.size * 0.9);
  ctx.lineTo(rock.size * 0.4, -rock.size);
  ctx.lineTo(rock.size, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9adb6';
  ctx.beginPath();
  ctx.moveTo(-rock.size * 0.5, -rock.size * 0.9);
  ctx.lineTo(rock.size * 0.4, -rock.size);
  ctx.lineTo(rock.size * 0.1, -rock.size * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBush(ctx, bush) {
  ctx.save();
  ctx.translate(bush.x, bush.y);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ellipsePath(ctx, 0, 4, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#2e6b2f';
  ellipsePath(ctx, 0, -8, 26, 16);
  ctx.fill();
  ctx.fillStyle = '#3c8a3d';
  ellipsePath(ctx, -10, -14, 14, 10);
  ctx.fill();
  ellipsePath(ctx, 12, -12, 13, 9);
  ctx.fill();
  if (bush.berries > 0) {
    ctx.fillStyle = '#e0485e';
    for (let i = 0; i < bush.berries; i += 1) {
      const bx = -14 + i * 12;
      ellipsePath(ctx, bx, -8 - (i % 2) * 6, 4, 4);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFire(ctx, fire, time) {
  const lit = fire.fuel > 0;
  const flick = lit ? 1 + Math.sin(time * 11 + fire.x) * 0.12 + Math.sin(time * 23) * 0.06 : 1;
  ctx.save();
  ctx.translate(fire.x, fire.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipsePath(ctx, 0, 4, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#7d7a72';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ellipsePath(ctx, Math.cos(a) * 15, Math.sin(a) * 7, 5, 4);
    ctx.fill();
  }
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-12, 2);
  ctx.lineTo(12, -2);
  ctx.moveTo(12, 2);
  ctx.lineTo(-12, -2);
  ctx.stroke();
  if (lit) {
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(0, -34 * flick);
    ctx.quadraticCurveTo(12 * flick, -12, 6, 0);
    ctx.quadraticCurveTo(0, 6, -6, 0);
    ctx.quadraticCurveTo(-12 * flick, -12, 0, -34 * flick);
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.moveTo(0, -20 * flick);
    ctx.quadraticCurveTo(7 * flick, -8, 3, 0);
    ctx.quadraticCurveTo(0, 4, -3, 0);
    ctx.quadraticCurveTo(-7 * flick, -8, 0, -20 * flick);
    ctx.fill();
  }
  ctx.restore();
}

function drawShelter(ctx, shelter) {
  ctx.save();
  ctx.translate(shelter.x, shelter.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ellipsePath(ctx, 0, 4, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#b98d54';
  ctx.beginPath();
  ctx.moveTo(-34, 4);
  ctx.lineTo(0, -38);
  ctx.lineTo(34, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a6a3d';
  ctx.beginPath();
  ctx.moveTo(-34, 4);
  ctx.lineTo(0, -38);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(0, -16);
  ctx.lineTo(10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWolf(ctx, wolf, time) {
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ellipsePath(ctx, 0, 6, 22, 8);
  ctx.fill();
  const run = Math.sin(time * 10 + wolf.phase) * 3;
  ctx.fillStyle = '#6f7680';
  ellipsePath(ctx, 0, 0, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#5b616b';
  ellipsePath(ctx, -20, -4 + run * 0.4, 12, 6);
  ctx.fill();
  // Head, ears, snout.
  ctx.fillStyle = '#7d838d';
  ellipsePath(ctx, 20, -6, 11, 9);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -13);
  ctx.lineTo(17, -20);
  ctx.lineTo(21, -13);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, -14);
  ctx.lineTo(26, -20);
  ctx.lineTo(29, -13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#565b64';
  ellipsePath(ctx, 30, -4, 7, 5);
  ctx.fill();
  // Eyes glow at night.
  ctx.fillStyle = '#ffd94d';
  ellipsePath(ctx, 22, -8, 2.4, 2.4);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, world) {
  const p = world.player;
  const blink = p.invuln > 0 && Math.floor(world.time * 14) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ellipsePath(ctx, 0, 12, 15, 6);
  ctx.fill();
  const bob = p.moving ? Math.sin(world.time * 12) * 2 : 0;
  ctx.translate(0, bob * 0.4);
  // Legs.
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(-8, 4, 6, 10 - bob);
  ctx.fillRect(2, 4, 6, 10 + bob);
  // Body: a sea-green tunic.
  ctx.fillStyle = '#2e7d6b';
  ellipsePath(ctx, 0, -2, 14, 15);
  ctx.fill();
  ctx.fillStyle = '#256b5c';
  ctx.fillRect(-14, -6, 28, 5);
  // Spear in hand, swinging when attacking.
  if (p.spear) {
    const swingAngle = p.swing > 0 ? (1 - p.swing / PLAYER.swingTime) * 1.6 - 0.8 : 0;
    ctx.save();
    ctx.rotate(p.face + swingAngle);
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(34, 0);
    ctx.lineTo(44, -4);
    ctx.lineTo(44, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Head and straw hat.
  ctx.fillStyle = '#e8b98a';
  ellipsePath(ctx, 0, -22, 10, 10);
  ctx.fill();
  ctx.fillStyle = '#d9b45b';
  ellipsePath(ctx, 0, -28, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#b98d3d';
  ellipsePath(ctx, 0, -31, 8, 5);
  ctx.fill();
  // Gather swing: a small axe arc flash.
  if (p.swing > 0 && !p.spear) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 30, p.face - 0.9, p.face + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, world, cam) {
  for (const pt of world.particles) {
    ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
    ctx.fillStyle = pt.color;
    ellipsePath(ctx, pt.x - cam.x, pt.y - cam.y, pt.size, pt.size);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, world, cam) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floats) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

function drawRain(ctx, world, cam) {
  if (!isRaining(world)) return;
  ctx.strokeStyle = 'rgba(180, 210, 235, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const drop of world.rain) {
    ctx.moveTo(drop.x - cam.x, drop.y - cam.y);
    ctx.lineTo(drop.x - cam.x - 6, drop.y - cam.y + 16);
  }
  ctx.stroke();
}

// A separate light canvas: darkness, then holes cut where fire and the player are.
let lightCanvas = null;
function drawLighting(ctx, world, cam) {
  const light = lightLevel(world);
  const darkness = clamp((1 - light) * 0.82, 0, 0.82);
  if (darkness < 0.03 && !isRaining(world)) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
  }
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW.width, VIEW.height);
  lc.fillStyle = `rgba(8, 10, 34, ${darkness})`;
  lc.fillRect(0, 0, VIEW.width, VIEW.height);
  lc.globalCompositeOperation = 'destination-out';
  const cut = (x, y, r, strength) => {
    const g = lc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(x, y, r, 0, Math.PI * 2);
    lc.fill();
  };
  for (const fire of world.fires) {
    if (fire.fuel > 0) cut(fire.x - cam.x, fire.y - cam.y, FIRE.lightRadius, 0.95);
  }
  cut(world.player.x - cam.x, world.player.y - cam.y, 110, 0.55);
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Rain and dusk tint.
  const p = phaseOf(world);
  if (p >= 0.5 && p < 0.62) {
    ctx.fillStyle = 'rgba(255, 120, 40, 0.07)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (isRaining(world)) {
    ctx.fillStyle = 'rgba(70, 90, 120, 0.08)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 4);
}

function drawIcon(ctx, kind, x, y) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-8, -4, 16, 8);
    ctx.fillStyle = '#d9a05b';
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-3, -6);
    ctx.lineTo(6, -5);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#e0485e';
    ctx.beginPath();
    ctx.arc(-4, 1, 5, 0, Math.PI * 2);
    ctx.arc(5, -1, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3c8a3d';
    ctx.fillRect(-1, -8, 3, 5);
  } else if (kind === 'spear') {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(6, -6);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(6, -6);
    ctx.lineTo(12, -8);
    ctx.lineTo(10, -2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The HUD's interactive rectangles, so clicks and drawing share one layout. */
export function hudLayout() {
  const slots = [
    { kind: 'wood', x: 430, w: 86 },
    { kind: 'stone', x: 522, w: 86 },
    { kind: 'berry', x: 614, w: 86 },
    { kind: 'spear', x: 706, w: 86 },
  ];
  const crafts = [
    { kind: 'campfire', key: '1', x: 812, w: 118 },
    { kind: 'shelter', key: '2', x: 936, w: 118 },
    { kind: 'spear', key: '3', x: 1060, w: 118 },
  ];
  return { slots, crafts, barY: 668, barH: 40 };
}

function drawHud(ctx, world) {
  const p = world.player;
  const layout = hudLayout();
  // Top-left: day and the sun/moon dial. Panel widened to 230 so the longest
  // subtitle ("Daylight — gather while you can", 197.8px at 13px system-ui,
  // drawn from x=26) ends ~20px inside the right edge instead of on it.
  ctx.fillStyle = PANEL;
  ctx.fillRect(14, 12, 230, 56);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${world.day} / ${WIN_DAY - 1}`, 26, 36);
  ctx.fillStyle = '#fff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(isNight(world) ? 'Night — wolves hunt' : isRaining(world) ? 'Rain — the fire burns low' : 'Daylight — gather while you can', 26, 56);
  // Dial: a small sun/moon travelling an arc. Centre raised (dialY 32) so the
  // dot's lowest point (32 + 6 = 38) stays clear of the subtitle below.
  const dialX = 196;
  const dialY = 32;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 16, Math.PI, 0);
  ctx.stroke();
  // Dial: a small sun/moon travelling the drawn upper arc (pa runs PI -> 0, so
  // the dot's y stays in [dialY - 16, dialY]; its lowest point, 32 + 6 = 38,
  // clears the subtitle below at every phase). The previous sign ran the dot
  // along the LOWER semicircle, detached from the arc and onto the subtitle.
  const pa = Math.PI - phaseOf(world) * Math.PI;
  const sx = dialX + Math.cos(pa) * 16;
  const sy = dialY - Math.sin(pa) * 16;
  ctx.fillStyle = isNight(world) ? '#e8ecff' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(sx, sy, 6, 0, Math.PI * 2);
  ctx.fill();

  // Top-right: health and hunger.
  ctx.fillStyle = PANEL;
  ctx.fillRect(1010, 12, 256, 56);
  bar(ctx, 1022, 20, 232, 16, p.hp / PLAYER.maxHp, '#e04848', `HEALTH ${Math.ceil(p.hp)}`);
  bar(ctx, 1022, 44, 232, 16, p.hunger / PLAYER.maxHunger, '#ff9f2e', `HUNGER ${Math.ceil(p.hunger)}`);

  // Bottom bar: inventory slots and craft buttons.
  ctx.fillStyle = PANEL;
  ctx.fillRect(418, layout.barY - 6, 772, layout.barH + 12);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('PACK', 428, layout.barY - 12);
  for (const slot of layout.slots) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(slot.x, layout.barY, slot.w, layout.barH);
    drawIcon(ctx, slot.kind, slot.x + 18, layout.barY + 20);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    const count = slot.kind === 'spear' ? (p.spear ? '✓' : '—') : p[slot.kind];
    ctx.fillText(String(count), slot.x + 36, layout.barY + 26);
  }
  for (const c of layout.crafts) {
    const recipe = CRAFT[c.kind];
    const afford = p.wood >= recipe.wood && p.stone >= recipe.stone && !(c.kind === 'spear' && p.spear);
    ctx.fillStyle = afford ? 'rgba(255, 217, 122, 0.28)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(c.x, layout.barY, c.w, layout.barH);
    ctx.strokeStyle = afford ? '#ffd97a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(c.x + 0.5, layout.barY + 0.5, c.w - 1, layout.barH - 1);
    ctx.fillStyle = afford ? '#ffe9a8' : '#cfc8bb';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`[${c.key}] ${recipe.label}`, c.x + 8, layout.barY + 17);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${recipe.wood} wood · ${recipe.stone} stone`, c.x + 8, layout.barY + 33);
  }
  ctx.fillStyle = '#cfc8bb';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('[Q] eat a berry   [E] gather / feed fire   [Space] swing spear', 14, 656);

  // Objective line under the day panel.
  const objective = world.fires.length === 0
    ? 'Objective: gather 3 wood + 2 stone, then press 1 to build a campfire before dark.'
    : world.shelters.length === 0
      ? 'Objective: build a shelter (2) and a spear (3) — night brings wolves.'
      : `Objective: survive until dawn of day ${WIN_DAY}. Rescue comes at first light.`;
  ctx.fillStyle = 'rgba(24, 18, 12, 0.6)';
  ctx.font = '13px system-ui, sans-serif';
  const ow = ctx.measureText(objective).width + 20;
  ctx.fillRect(14, 76, ow, 24);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(objective, 24, 92);

  // Toast message.
  if (world.messageTimer > 0) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    const mw = ctx.measureText(world.message).width + 28;
    ctx.fillStyle = PANEL;
    ctx.fillRect((VIEW.width - mw) / 2, 596, mw, 30);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, VIEW.width / 2, 616);
    ctx.textAlign = 'left';
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 16, 30, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.fillText('EMBER ISLE', VIEW.width / 2, 220);
  ctx.fillStyle = '#fff';
  ctx.font = '22px Georgia, serif';
  ctx.fillText('A castaway survival game — gather by day, hold the fire by night.', VIEW.width / 2, 264);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e8e0c8';
  const lines = [
    'WASD / arrows — walk      Click ground — walk there      Click a tree, rock or bush — gather it',
    '1 campfire · 2 shelter · 3 spear      Q eat a berry      E gather / feed the fire      Space swing your spear',
    '',
    'Wolves hunt after dark. A lit campfire holds them back; a shelter mends you.',
    `Survive ${WIN_DAY - 1} days — rescue comes at dawn of day ${WIN_DAY}.`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 330 + i * 30));
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('— Click to begin —', VIEW.width / 2, 560);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, world) {
  ctx.fillStyle = 'rgba(10, 16, 30, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  const won = world.status === 'won';
  ctx.fillStyle = won ? '#ffe9a8' : '#ff9a8a';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText(won ? 'RESCUED AT DAWN' : 'THE ISLE CLAIMS YOU', VIEW.width / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(
    won
      ? 'A boat threads the reef at first light. You made it home.'
      : 'Cold and hunger win this time — the island keeps its castaway.',
    VIEW.width / 2,
    296,
  );
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#e8e0c8';
  ctx.fillText(
    `Days survived: ${world.day - (won ? 1 : 0)}   ·   Gathered: ${world.stats.gathered}   ·   Built: ${world.stats.crafted}   ·   Wolves driven off: ${world.stats.wolvesSlain}`,
    VIEW.width / 2,
    350,
  );
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('— Click to play again —', VIEW.width / 2, 430);
  ctx.textAlign = 'left';
}

/** Paint one frame: the world, then its light, then the HUD and any screen. */
export function drawGame(ctx, world) {
  const cam = cameraFor(world);
  drawSeaAndSand(ctx, cam, world);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const drawables = [];
  for (const t of world.trees) drawables.push({ y: t.y, draw: () => drawTree(ctx, t, world.time) });
  for (const r of world.rocks) drawables.push({ y: r.y, draw: () => drawRock(ctx, r) });
  for (const b of world.bushes) drawables.push({ y: b.y, draw: () => drawBush(ctx, b) });
  for (const f of world.fires) drawables.push({ y: f.y, draw: () => drawFire(ctx, f, world.time) });
  for (const s of world.shelters) drawables.push({ y: s.y, draw: () => drawShelter(ctx, s) });
  for (const w of world.wolves) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, world.time) });
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  ctx.restore();
  drawParticles(ctx, world, cam);
  drawFloats(ctx, world, cam);
  drawRain(ctx, world, cam);
  drawLighting(ctx, world, cam);
  if (world.status === 'title') {
    drawHud(ctx, world);
    drawTitle(ctx, world);
  } else if (world.status === 'won' || world.status === 'over') {
    drawHud(ctx, world);
    drawEnd(ctx, world);
  } else {
    drawHud(ctx, world);
  }
}
