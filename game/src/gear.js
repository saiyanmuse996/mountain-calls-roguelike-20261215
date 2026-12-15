// Gear is the decision engine: every piece opens a hazard, changes a
// tactical option, or both. Where it lies is fixed by region so a run is
// always solvable; which quest it serves is set by the seed.
export const GEAR = {
  rope:     { ch: ')', name: 'ROPE',     region: 1, opens: 'deep river + ledges',
              tactic: 'TRIP: rope a beast prone (no counter)' },
  lantern:  { ch: '(', name: 'LANTERN',  region: 2, opens: 'dark tunnel + night',
              tactic: 'FLARE: blind a beast for 2 turns' },
  crampons: { ch: '[', name: 'CRAMPONS', region: 3, opens: 'black ice',
              tactic: 'KICK: +2 dmg, never slip on ice/scree' },
  cloak:    { ch: ']', name: 'WIND CLOAK', region: 5, opens: 'howling wind + storm',
              tactic: 'BRACE costs no stamina in wind' },
  axe:      { ch: '/', name: 'ICE AXE',  region: 6, opens: 'thorn wall + rockfall',
              tactic: 'CLEAVE: strike hits every adjacent beast' },
  bell:     { ch: '!', name: 'SALT BELL', region: 7, opens: 'curse + wraiths',
              tactic: 'TOLL: wraiths flee, curse-bearers stagger' },
};

export const QUESTS = {
  relic: {
    title: 'RECOVER THE RELIC',
    goal: 'Take the Sun Relic (*) from Summit Cairn (region 9), then return to the Trailhead.',
    clue: 'The true clue: the Relic rests in region 9, past black ice. CRAMPONS (region 3) open the ice; the ROPE (region 1) crosses the river.',
    done: 'Relic in your pack. The pass is changing -- get back to the Trailhead!',
  },
  curse: {
    title: 'BREAK THE CURSE',
    goal: 'Ring the SALT BELL at the cursed shrine (&) in Summit Cairn (region 9), then return to the Trailhead.',
    clue: 'The true clue: the shrine stands in region 9. The SALT BELL waits in region 7; without it the curse bites back.',
    done: 'The curse breaks like thin ice. The pass is changing -- get back to the Trailhead!',
  },
  beast: {
    title: 'DRIVE OUT THE BEAST',
    goal: 'Drive the Summit Beast (B) from region 9, then return to the Trailhead.',
    clue: 'The true clue: the Beast dens in region 9. The ICE AXE (region 6) cleaves; shove it onto ice or scree and it falls hard.',
    done: 'The Beast flees over the ridge. The pass is changing -- get back to the Trailhead!',
  },
};

export const questForSeed = (seedNum) => ['relic', 'curse', 'beast'][Math.abs(seedNum) % 3];
