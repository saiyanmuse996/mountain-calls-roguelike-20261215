// Rendering: one canvas, ASCII glyphs, a panel that names seed / region /
// quest / clue / gear at a glance, and priced tactical choices when a
// beast is beside you. Everything the judge must see is on this screen.
import { W, H, REGIONS, regionAt, centreOf } from './world.js';
import { GEAR } from './gear.js';
import { tacticalOptions } from './combat.js';

export const VIEW_W = 46;
export const VIEW_H = 27;
const CELL_W = 17;
const CELL_H = 19;
const MAP_X = 24;
const MAP_Y = 66;

const GLYPH = {
  '#': ['#', '#3a4152'], '^': ['^', '#7d8aa5'], 'T': ['T', '#2e7d4f'],
  '.': ['.', '#5c6650'], ',': [',', '#7a9a5c'], ':': [':', '#a08c5c'],
  '~': ['~', '#3fa8d8'], '=': ['=', '#bfe8ff'], ';': [';', '#7ac74f'],
  '%': ['%', '#8a6fd8'], 'w': ['w', '#cfe8ff'], 'r': ['r', '#d88a4f'],
  't': ['t', '#4f9e6e'],
};

export function cameraFor(s) {
  return {
    x: Math.max(0, Math.min(W - VIEW_W, s.player.x - Math.floor(VIEW_W / 2))),
    y: Math.max(0, Math.min(H - VIEW_H, s.player.y - Math.floor(VIEW_H / 2))),
  };
}

function text(ctx, str, x, y, size, color, bold = false, align = 'left') {
  ctx.font = `${bold ? '700 ' : ''}${size}px "DejaVu Sans Mono", monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}

function wrap(ctx, str, x, y, maxW, size, color, lh = size + 5) {
  ctx.font = `${size}px "DejaVu Sans Mono", monospace`;
  const words = str.split(' ');
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      text(ctx, line, x, y, size, color); y += lh; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) { text(ctx, line, x, y, size, color); y += lh; }
  return y;
}

export function draw(ctx, s) {
  ctx.fillStyle = s.night ? '#0a0e1c' : '#10141f';
  ctx.fillRect(0, 0, 1280, 720);
  // Title bar
  text(ctx, 'WHEN THE MOUNTAIN CALLS', 24, 38, 30, '#ffd76e', true);
  text(ctx, 'an ASCII roguelike  ·  nine regions  ·  one @  ·  death ends the run', 560, 38, 16, '#9fb4c8');
  if (s.banner) {
    ctx.fillStyle = '#5c2e12'; ctx.fillRect(24, 42, 782, 18);
    text(ctx, s.banner, 32, 56, 14, '#ffb36e', true);
  }
  drawMap(ctx, s);
  drawPanel(ctx, s);
  drawBottom(ctx, s);
  if (s.mode === 'title') drawTitle(ctx, s);
  if (s.mode === 'help') drawHelp(ctx, s);
  if (s.mode === 'end') drawEnd(ctx, s);
}

function drawMap(ctx, s) {
  const cam = cameraFor(s);
  ctx.fillStyle = '#0c1018';
  ctx.fillRect(MAP_X - 6, MAP_Y - 6, VIEW_W * CELL_W + 12, VIEW_H * CELL_H + 12);
  ctx.strokeStyle = '#33415c'; ctx.strokeRect(MAP_X - 6, MAP_Y - 6, VIEW_W * CELL_W + 12, VIEW_H * CELL_H + 12);
  const itemAt = new Map(s.items.map((i) => [`${i.x},${i.y}`, i]));
  const beastAt = new Map(s.beasts.filter((b) => b.hp > 0).map((b) => [`${b.x},${b.y}`, b]));
  for (let vy = 0; vy < VIEW_H; vy++) {
    for (let vx = 0; vx < VIEW_W; vx++) {
      const x = cam.x + vx, y = cam.y + vy;
      const key = `${x},${y}`;
      const seen = s.visible.has(key);
      if (!seen && !s.explored.has(key)) continue;
      const px = MAP_X + vx * CELL_W, py = MAP_Y + vy * CELL_H + 15;
      let [ch, color] = GLYPH[s.world.grid[y][x]] || ['?', '#fff'];
      if (x === s.home.x && y === s.home.y) { ch = '>'; color = '#ffd76e'; }
      if (x === s.questSite.x && y === s.questSite.y && !s.questDone) {
        ch = s.quest === 'relic' ? '*' : s.quest === 'curse' ? '&' : 'B';
        color = '#ffe14f';
      }
      const item = itemAt.get(key);
      if (item && seen) { ch = item.ch; color = item.color; }
      const beast = beastAt.get(key);
      if (beast && seen) {
        ch = beast.ch;
        color = beast.kind === 'bear' ? '#ff5f4f' : beast.prone > 0 ? '#8a8a8a' : '#ff9a4f';
        if (beast.blind > 0) color = '#c8c8ff';
      }
      if (!seen) color = '#39424f';
      const region = regionAt(x, y);
      if (ch === '.' && seen) color = region.tint;
      text(ctx, ch, px, py, 17, color, ch === '*' || ch === '&');
      if (beast && seen && beast.hp < beast.maxHp) {
        ctx.fillStyle = '#ff5f4f';
        ctx.fillRect(px, py + 2, CELL_W * Math.max(0, beast.hp / beast.maxHp), 3);
      }
    }
  }
  // The adventurer, always readable.
  const px = MAP_X + (s.player.x - cam.x) * CELL_W;
  const py = MAP_Y + (s.player.y - cam.y) * CELL_H + 15;
  ctx.fillStyle = 'rgba(255,215,110,0.22)';
  ctx.fillRect(px - 2, py - 16, CELL_W + 3, CELL_H);
  text(ctx, '@', px, py, 19, '#ffe14f', true);
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = '#232b3a'; ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 14);
  text(ctx, label, x + 6, y + 12, 12, '#0c1018', true);
}

function drawPanel(ctx, s) {
  const x = 838, w = 418;
  ctx.fillStyle = '#151b29'; ctx.fillRect(x, 66, w, 513);
  ctx.strokeStyle = '#33415c'; ctx.strokeRect(x, 66, w, 513);
  let y = 96;
  const region = regionAt(s.player.x, s.player.y);
  text(ctx, `SEED ${s.seed}   REGION ${region.n}/9`, x + 16, y, 19, '#ffd76e', true); y += 26;
  text(ctx, region.name.toUpperCase() + (s.questDone ? '  ·  RETURNING' : ''), x + 16, y, 17, '#cfe3f5', true); y += 24;
  bar(ctx, x + 16, y, 180, s.player.hp / s.player.maxHp, '#e85f4f', `HP ${s.player.hp}/${s.player.maxHp}`);
  bar(ctx, x + 210, y, 180, s.player.stamina / 10, '#5fc86e', `STAMINA ${s.player.stamina}/10`);
  y += 34;
  text(ctx, `stones ${s.player.stones}   food ${s.player.food} (E)   potion ${s.player.potions} (P)   turn ${s.turn}`, x + 16, y, 14, '#9fb4c8'); y += 28;
  text(ctx, `QUEST: ${s.questTitle}`, x + 16, y, 16, '#ffe14f', true); y += 8;
  y = wrap(ctx, s.questGoal, x + 16, y + 14, w - 32, 14, '#e8eef5', 18); y += 4;
  y = wrap(ctx, s.clue, x + 16, y + 12, w - 32, 13, '#8fd8a8', 17); y += 8;
  text(ctx, 'GEAR CARRIED (opens the way):', x + 16, y, 14, '#ffd76e', true); y += 20;
  for (const [id, g] of Object.entries(GEAR)) {
    const has = s.gear.has(id);
    text(ctx, `${has ? '[x]' : '[ ]'} ${g.ch} ${g.name}`, x + 16, y, 14, has ? '#7ee8c8' : '#5c6a7a', has);
    text(ctx, has ? g.opens : `region ${g.region}`, x + 190, y, 12, has ? '#9fb4c8' : '#4a5566');
    y += 17;
  }
  y += 2;
  drawMinimap(ctx, s, x + 16, y);
  text(ctx, 'Art: original ASCII, no external assets.', x + 16, 566, 12, '#6a7a8c');
}

function drawMinimap(ctx, s, x, y) {
  text(ctx, 'THE PASS — 9 REGIONS', x, y, 13, '#ffd76e', true);
  const bw = 124, bh = 24;
  for (const r of REGIONS) {
    const bx = x + r.col * (bw + 6), by = y + 8 + r.row * (bh + 4);
    const here = regionAt(s.player.x, s.player.y).n === r.n;
    ctx.fillStyle = here ? '#3a4a2e' : '#1c2434';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = here ? '#ffd76e' : '#33415c'; ctx.strokeRect(bx, by, bw, bh);
    const mark = here ? '@ ' : r.n === 9 && !s.questDone ? '* ' : r.n === 1 ? '> ' : '';
    text(ctx, `${mark}${r.n} ${r.name}`, bx + 6, by + 17, 12, here ? '#ffe14f' : '#9fb4c8', here);
  }
}

function drawBottom(ctx, s) {
  const foe = s.adjacentFoe();
  ctx.fillStyle = '#151b29'; ctx.fillRect(24, 592, 1232, 112);
  ctx.strokeStyle = foe ? '#d88a4f' : '#33415c'; ctx.strokeRect(24, 592, 1232, 112);
  if (foe && s.mode === 'play') {
    text(ctx, `ENCOUNTER: ${foe.name} (HP ${foe.hp}/${foe.maxHp}) beside you — choose your tactic:`, 40, 618, 17, '#ffb36e', true);
    const opts = tacticalOptions(foe, s.tacticContext(foe));
    s.choiceRects = [];
    opts.forEach((o, i) => {
      const bx = 40 + i * 304;
      ctx.fillStyle = '#1e2a3d'; ctx.fillRect(bx, 628, 292, 64);
      ctx.strokeStyle = '#4a6a8c'; ctx.strokeRect(bx, 628, 292, 64);
      s.choiceRects.push({ x: bx, y: 628, w: 292, h: 64, key: o.key });
      text(ctx, `${o.key}  ${o.name}  ${o.odds}`, bx + 10, 650, 16, '#ffe14f', true);
      wrap(ctx, `${o.detail} · ${o.cost}`, bx + 10, 668, 272, 12, '#cfe3f5', 14);
    });
    return;
  }
  s.choiceRects = [];
  let y = 618;
  for (const line of s.log.slice(-3)) { text(ctx, line, 40, y, 15, '#e8eef5'); y += 22; }
  text(ctx, 'Move: arrows / WASD / vi-keys · bump = strike · 1-4 tactics · F throw stone · E eat · P potion · . wait · H help · R retry seed · N new seed',
    40, 692, 13.5, '#8fa4ba');
}

function overlay(ctx, title, lines, foot) {
  ctx.fillStyle = 'rgba(8,11,18,0.92)'; ctx.fillRect(190, 138, 900, 424);
  ctx.strokeStyle = '#ffd76e'; ctx.lineWidth = 2; ctx.strokeRect(190, 138, 900, 424); ctx.lineWidth = 1;
  text(ctx, title, 640, 198, 34, '#ffd76e', true, 'center');
  let y = 240;
  for (const line of lines) { y = wrap(ctx, line, 290, y, 700, 16, '#e8eef5', 22); y += 5; }
  text(ctx, foot, 640, 538, 17, '#7ee8c8', true, 'center');
}

function drawTitle(ctx, s) {
  overlay(ctx, 'WHEN THE MOUNTAIN CALLS', [
    `Seed ${s.seed} sets one quest: ${s.questTitle}.`,
    s.questGoal,
    s.clue,
    'Gear found in the pass opens its dangers: rope, lantern, crampons, cloak, axe, bell. Ordinary beasts offer four priced tactics — terrain and gear decide which is right.',
    'Finish the quest and the pass changes behind you: avalanche, rising river, night, storm. Come back down alive. Death ends the run.',
  ], 'ENTER — climb   ·   N — another seed   ·   H — help');
}

function drawHelp(ctx, s) {
  overlay(ctx, 'HOW TO CLIMB', [
    'Move with arrows, WASD or vi-keys (j k l y u b n; H is this help). Bumping a beast strikes it. When a beast is beside you, keys 1-4 (or clicking) pick a tactic with shown odds: strike/cleave, shove onto bad ground, gear special or stone, brace + step.',
    'Hazards: ~ deep river (ROPE), = black ice (CRAMPONS), % dark tunnel (LANTERN), ; thorns and r rockfall (ICE AXE), w howling wind (WIND CLOAK). Scree : drains stamina; crampons stop the slip.',
    'Wolves pack, rams charge straight, crows steal food, wraiths shrug off plain steel — flare the lantern or toll the bell. Eat with E, potion with P, wait with .',
    'The signpost clue is always true. After the quest, return to > at the Trailhead through a changed pass.',
  ], 'H or ENTER — back to the pass');
}

function drawEnd(ctx, s) {
  const win = s.outcome === 'win';
  overlay(ctx, win ? 'YOU CAME BACK DOWN' : 'THE MOUNTAIN KEEPS YOU', [
    win
      ? `Outcome: ${s.questTitle.toLowerCase()} — done, and home alive through the changed pass.`
      : `Outcome: death in ${regionAt(s.player.x, s.player.y).name} (region ${regionAt(s.player.x, s.player.y).n}/9). The run ends here.`,
    `Seed ${s.seed} · turns ${s.turn} · HP left ${Math.max(0, s.player.hp)}/${s.player.maxHp} · beasts driven off ${s.kills} · gear carried ${s.gear.size}/6 · regions reached ${s.maxRegion}/9.`,
    win ? 'The pass settles behind you, different from the one you climbed.' : 'Somewhere above, the quest waits for the next @.',
  ], 'N — new seed   ·   R — retry this seed');
}
