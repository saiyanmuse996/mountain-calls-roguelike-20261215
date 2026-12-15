// Ordinary encounters are the game: every beast beside you offers four
// priced choices, and terrain + gear change which one is right.
export const BEASTS = {
  wolf:   { ch: 'w', name: 'wolf',   hp: 7,  dmg: [1, 3], speed: 1, note: 'pack hunter: +1 dmg per adjacent wolf' },
  ram:    { ch: 'R', name: 'ram',    hp: 10, dmg: [2, 4], speed: 1, note: 'telegraphs a charge in a straight line' },
  crow:   { ch: 'c', name: 'crow',   hp: 4,  dmg: [0, 1], speed: 2, note: 'steals food, then flees' },
  wraith: { ch: 'W', name: 'wraith', hp: 8,  dmg: [2, 3], speed: 1, note: 'only LANTERN flare / SALT BELL hurt it much' },
  bear:   { ch: 'B', name: 'Summit Beast', hp: 22, dmg: [3, 5], speed: 1, note: 'the quest beast: shoves you toward hazards' },
};

const HAZARD_DMG = { '~': 4, '=': 4, ':': 3, ';': 3, 'w': 2, '%': 2, 'r': 4 };

// The four tactical choices against one adjacent beast, with honest odds.
// ctx: { gear:Set, stamina, tileBehindBeast, adjacentBeasts, braced }
export function tacticalOptions(beast, ctx) {
  const axe = ctx.gear.has('axe');
  const behind = ctx.tileBehindBeast;
  const hazard = HAZARD_DMG[behind];
  const opts = [];
  opts.push({
    key: '1', name: axe ? 'CLEAVE' : 'STRIKE',
    odds: beast.kind === 'wraith' && !ctx.gear.has('lantern') ? '40%, 1 dmg (it is half mist)' : '85%',
    detail: axe
      ? `hit ALL ${ctx.adjacentBeasts} adjacent, 3-5 dmg; beasts still counter`
      : `3-5 dmg to the ${beast.name}; it counters if it lives`,
    cost: '1 stamina',
  });
  opts.push({
    key: '2', name: ctx.gear.has('rope') ? 'SHOVE / TRIP' : 'SHOVE',
    odds: hazard ? '75%' : '65%',
    detail: hazard
      ? `knock it onto ${behind === '~' ? 'deep water' : behind === '=' ? 'black ice' : 'bad ground'}: ${hazard} dmg + prone, NO counter`
      : ctx.gear.has('rope')
        ? 'rope-trip: prone for 2 turns, no counter, no dmg'
        : 'push it 1 tile away: space to breathe, no dmg',
    cost: '2 stamina',
  });
  const special = ctx.gear.has('lantern') && (beast.kind === 'wraith' || beast.kind === 'wolf')
    ? { name: 'FLARE LANTERN', detail: 'blind it 2 turns: it cannot counter or track you', odds: '90%' }
    : ctx.gear.has('bell') && beast.kind === 'wraith'
      ? { name: 'TOLL SALT BELL', detail: 'wraith flees 3 tiles, 3 dmg', odds: '90%' }
      : { name: 'THROW STONE', detail: 'safe 1-2 dmg from here; noise may wake the pack', odds: '80%' };
  opts.push({ key: '3', ...special, cost: '1 stone / 0 stamina' });
  opts.push({
    key: '4', name: 'BRACE + STEP',
    odds: 'sure',
    detail: 'halve the next hit, regain 3 stamina, step to safest tile',
    cost: ctx.gear.has('cloak') ? 'free (cloak)' : '0 stamina',
  });
  return opts;
}

export function beastTurn(beast, player, world, rng, log) {
  if (beast.hp <= 0 || beast.prone > 0 || beast.blind > 0) {
    beast.prone = Math.max(0, beast.prone - 1);
    beast.blind = Math.max(0, beast.blind - 1);
    return 0;
  }
  const dx = Math.sign(player.x - beast.x);
  const dy = Math.sign(player.y - beast.y);
  const dist = Math.abs(player.x - beast.x) + Math.abs(player.y - beast.y);
  if (dist > 9) return 0; // asleep / unaware until you are close
  if (dist === 1) {
    let dmg = rng.int(...BEASTS[beast.kind].dmg);
    if (beast.kind === 'wolf') dmg += Math.min(2, beast.packBonus || 0);
    if (player.braced) dmg = Math.ceil(dmg / 2);
    if (dmg > 0) log(`The ${beast.name} hits you for ${dmg}.`);
    return dmg;
  }
  // Rams charge in a straight line once aligned; others close in, crows dart.
  const steps = beast.kind === 'crow' ? 2 : 1;
  for (let s = 0; s < steps; s++) {
    const moves = Math.abs(player.x - beast.x) > Math.abs(player.y - beast.y)
      ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [mx, my] of moves) {
      const nx = beast.x + mx, ny = beast.y + my;
      const ch = world.grid[ny]?.[nx];
      if (ch && !'#^T'.includes(ch) && !(nx === player.x && ny === player.y)) {
        beast.x = nx; beast.y = ny; break;
      }
    }
  }
  return 0;
}
