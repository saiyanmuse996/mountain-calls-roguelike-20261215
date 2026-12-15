// The pass: nine connected regions in a 3x3 snake, carved from one seed.
// Region 1 is the trailhead (bottom-left); region 9 is the summit (top-right).
// A worn path threads every region centre in order, so the pass is always
// walkable end to end -- the danger is what the gear has not yet opened.
export const W = 72;
export const H = 30;
export const RW = W / 3;
export const RH = H / 3;

// Snake order: 1 2 3 / 6 5 4 / 7 8 9 (bottom row first).
export const REGIONS = [
  { n: 1, name: 'Trailhead',      col: 0, row: 2, fill: '.', deco: ',,tt',  tint: '#8fae6b' },
  { n: 2, name: 'Pine Hollow',    col: 1, row: 2, fill: '.', deco: 'TTTt',  tint: '#5f9e6e' },
  { n: 3, name: 'River Ford',     col: 2, row: 2, fill: '.', deco: '~~,,',  tint: '#6ea8b8' },
  { n: 4, name: 'Scree Slope',    col: 2, row: 1, fill: ':', deco: '^^::',  tint: '#b8a06e' },
  { n: 5, name: 'Dark Pines',     col: 1, row: 1, fill: '.', deco: 'TTTT',  tint: '#3f7a5e' },
  { n: 6, name: 'Wind Gap',       col: 0, row: 1, fill: ':', deco: '^^,,',  tint: '#a8b8c8' },
  { n: 7, name: 'Goat Ledge',     col: 0, row: 0, fill: ':', deco: '^^::',  tint: '#c8b088' },
  { n: 8, name: 'Frozen Tarn',    col: 1, row: 0, fill: '.', deco: '==~~',  tint: '#9fd4e8' },
  { n: 9, name: 'Summit Cairn',   col: 2, row: 0, fill: ':', deco: '^^^^',  tint: '#e8d8a8' },
];

export const regionAt = (x, y) => {
  const col = Math.min(2, Math.max(0, Math.floor(x / RW)));
  const row = Math.min(2, Math.max(0, Math.floor(y / RH)));
  return REGIONS.find((r) => r.col === col && r.row === row);
};
export const centreOf = (r) => ({
  x: r.col * RW + Math.floor(RW / 2),
  y: r.row * RH + Math.floor(RH / 2),
});

const SOLID = new Set(['#', '^', 'T']);
export const isSolid = (ch) => SOLID.has(ch);

// Hazards sit on the path between regions. Gear opens them; without the
// gear some are hard walls and some are a price in blood and breath.
export const HAZARDS = {
  '~': { name: 'deep river',   gear: 'rope',     hard: false, cost: 'swim: -3 HP, -2 stamina' },
  '=': { name: 'black ice',    gear: 'crampons', hard: true,  cost: 'needs CRAMPONS' },
  ';': { name: 'thorn wall',   gear: 'axe',      hard: false, cost: 'push through: -2 HP' },
  '%': { name: 'dark tunnel',  gear: 'lantern',  hard: true,  cost: 'needs LANTERN' },
  'w': { name: 'howling wind', gear: 'cloak',    hard: false, cost: 'wind shoves you back' },
  'r': { name: 'rockfall',     gear: 'axe',      hard: true,  cost: 'needs ICE AXE to clear' },
};

export function buildWorld(rng) {
  const grid = Array.from({ length: H }, () => Array(W).fill('#'));
  // Fill each region with its ground and decoration, mountains at the rim.
  for (const r of REGIONS) {
    for (let y = r.row * RH; y < (r.row + 1) * RH; y++) {
      for (let x = r.col * RW; x < (r.col + 1) * RW; x++) {
        const rim = x === 0 || y === 0 || x === W - 1 || y === H - 1;
        if (rim) { grid[y][x] = '^'; continue; }
        grid[y][x] = rng.chance(0.30) ? r.deco[rng.int(0, r.deco.length - 1)] : r.fill;
      }
    }
  }
  // Carve the worn path through the nine centres, two tiles wide.
  const centres = REGIONS.map(centreOf);
  const path = [];
  for (let i = 0; i < centres.length - 1; i++) {
    let { x, y } = centres[i];
    const to = centres[i + 1];
    while (x !== to.x || y !== to.y) {
      path.push({ x, y });
      if (x !== to.x && (y === to.y || rng.chance(0.6))) x += Math.sign(to.x - x);
      else y += Math.sign(to.y - y);
    }
    path.push({ x: to.x, y: to.y });
  }
  const pathSet = new Set();
  for (const p of path) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
      const x = p.x + dx, y = p.y + dy;
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && !HAZARDS[grid[y][x]]) {
        grid[y][x] = '.';
        pathSet.add(`${x},${y}`);
      }
    }
  }
  // Mountain ridges divide the nine regions; the worn path is the only
  // crossing, so a hazard gate on the path really gates the way.
  for (let y = 1; y < H - 1; y++) {
    for (const x of [RW, RW * 2]) if (!pathSet.has(`${x},${y}`)) grid[y][x] = '^';
  }
  for (let x = 1; x < W - 1; x++) {
    for (const y of [RH, RH * 2]) if (!pathSet.has(`${x},${y}`)) grid[y][x] = '^';
  }
  // Region centres stay clearings: signposts, caches and quest sites live here.
  for (const c of centres) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = c.x + dx, y = c.y + dy;
      if (x > 0 && y > 0 && x < W - 1 && y < H - 1) grid[y][x] = '.';
    }
  }
  // Stamp one hazard gate on the path at each region border crossing.
  const gates = [';', '~', ':', '%', 'w', '=', 'w', '='];
  const gateTiles = [];
  for (let i = 0; i < centres.length - 1; i++) {
    const ch = gates[i];
    if (ch === ':') continue; // the scree itself is the price: stamina per step
    // Stamp the hazard on every path tile where the path crosses from
    // region i+1 into region i+2, so there is no walking around it.
    for (const key of pathSet) {
      const [x, y] = key.split(',').map(Number);
      const here = regionAt(x, y).n;
      const crosses = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const other = regionAt(x + dx, y + dy).n;
        return (here === i + 1 && other === i + 2) || (here === i + 2 && other === i + 1);
      });
      if (crosses) {
        grid[y][x] = ch;
        gateTiles.push({ x, y, ch, between: [i + 1, i + 2] });
      }
    }
  }
  return { grid, centres, path, gateTiles };
}

// The return journey: the pass changes behind you. An avalanche seals the
// scree shortcut, the river rises, night and storm close in.
export function changeThePass(world, rng) {
  const changes = [];
  const scree = centreOf(REGIONS[3]);
  for (let dy = -2; dy <= 2; dy++) {
    world.grid[scree.y + dy][scree.x + 4] = 'r';
    world.grid[scree.y + dy][scree.x + 5] = 'r';
  }
  changes.push('AVALANCHE sealed Scree Slope (clear it with the ICE AXE, or detour)');
  let flooded = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (world.grid[y][x] === ',' && regionAt(x, y).n === 3 && rng.chance(0.5)) {
      world.grid[y][x] = '~'; flooded++;
    }
  }
  changes.push(`the river ROSE at River Ford (${flooded} new deep tiles; ROPE still crosses)`);
  changes.push('NIGHT fell: sight shrinks unless your LANTERN burns');
  changes.push('STORM: Wind Gap gusts shove the uncloaked');
  return changes;
}
