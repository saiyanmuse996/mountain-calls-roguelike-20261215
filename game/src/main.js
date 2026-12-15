// When the Mountain Calls: state, turns and input. The world, gear,
// combat odds and rendering live in their own files; this file runs a run.
import { makeRng, hashSeed } from './rng.js';
import { W, H, REGIONS, buildWorld, changeThePass, regionAt, centreOf, isSolid, HAZARDS } from './world.js';
import { GEAR, QUESTS, questForSeed } from './gear.js';
import { BEASTS, beastTurn } from './combat.js';
import { draw, cameraFor, VIEW_W, VIEW_H } from './render.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let muted = false;
let audio = null;
function beep(freq, dur = 0.07, type = 'square', gain = 0.04) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration */ }
}

class Game {
  constructor(seed) {
    this.seed = String(seed);
    this.seedNum = /^\d+$/.test(this.seed) ? parseInt(this.seed, 10) : hashSeed(this.seed);
    this.rng = makeRng(this.seed);
    this.world = buildWorld(this.rng);
    this.quest = questForSeed(this.seedNum);
    const q = QUESTS[this.quest];
    this.questTitle = q.title;
    this.questGoal = q.goal;
    this.clue = q.clue;
    this.questDone = false;
    this.night = false;
    this.banner = '';
    this.mode = 'title';
    this.outcome = null;
    this.turn = 0;
    this.kills = 0;
    this.maxRegion = 1;
    this.gear = new Set();
    this.log = [`Seed ${this.seed}: ${q.title}.`, q.clue];
    this.visible = new Set();
    this.explored = new Set();
    this.choiceRects = [];
    const start = centreOf(REGIONS[0]);
    this.home = { x: start.x - 5, y: start.y };
    this.player = {
      x: this.home.x, y: this.home.y, hp: 24, maxHp: 24,
      stamina: 10, stones: 3, food: 2, potions: 1, braced: false,
    };
    const summit = centreOf(REGIONS[8]);
    this.questSite = { x: summit.x + 3, y: summit.y };
    this.items = [];
    this.placeGearAndSupplies();
    this.beasts = [];
    this.placeBeasts();
    this.updateSight();
  }

  placeGearAndSupplies() {
    for (const [id, g] of Object.entries(GEAR)) {
      const c = centreOf(REGIONS[g.region - 1]);
      this.items.push({
        x: c.x + 3, y: c.y - 1, ch: g.ch, color: '#7ee8c8',
        kind: 'gear', id, name: g.name,
      });
    }
    const supplies = [
      ['%', '#e8b86e', 'food', 'trail food', 2], ['%', '#e8b86e', 'food', 'trail food', 4],
      ['%', '#e8b86e', 'food', 'trail food', 7], ['!', '#ff8ab0', 'potion', 'red potion', 5],
      ['!', '#ff8ab0', 'potion', 'red potion', 8], ['*', '#c8c8c8', 'stones', 'throwing stones', 3],
      ['*', '#c8c8c8', 'stones', 'throwing stones', 6],
    ];
    for (const [ch, color, kind, name, region] of supplies) {
      const c = centreOf(REGIONS[region - 1]);
      this.items.push({ x: c.x - 3, y: c.y + 1, ch, color, kind, name });
    }
    const sign = centreOf(REGIONS[0]);
    this.items.push({ x: sign.x - 2, y: sign.y, ch: '?', color: '#ffd76e', kind: 'sign', name: 'signpost' });
  }

  placeBeasts() {
    const plan = [
      [2, 'wolf'], [2, 'wolf'], [3, 'crow'], [4, 'ram'], [5, 'wraith'], [5, 'wolf'],
      [6, 'ram'], [6, 'wolf'], [7, 'crow'], [7, 'ram'], [8, 'wraith'], [8, 'wolf'],
      [9, 'wolf'], [9, this.quest === 'beast' ? 'bear' : 'wraith'],
    ];
    for (const [region, kind] of plan) {
      const c = centreOf(REGIONS[region - 1]);
      const b = BEASTS[kind];
      this.beasts.push({
        kind, ch: b.ch, name: b.name, hp: b.hp, maxHp: b.hp,
        x: c.x + this.rng.int(-5, 5), y: c.y + this.rng.int(-2, 2),
        prone: 0, blind: 0, packBonus: 0,
      });
    }
    const summit = centreOf(REGIONS[8]);
    const boss = this.beasts[this.beasts.length - 1];
    boss.x = summit.x + 3; boss.y = summit.y;
    for (const b of this.beasts) {
      if (isSolid(this.world.grid[b.y][b.x])) this.world.grid[b.y][b.x] = '.';
    }
  }

  say(line) { this.log.push(line); if (this.log.length > 40) this.log.shift(); }

  sightRadius() {
    if (this.night) return this.gear.has('lantern') ? 10 : 6;
    return this.gear.has('lantern') ? 11 : 9;
  }

  updateSight() {
    this.visible.clear();
    const r = this.sightRadius();
    for (let y = Math.max(0, this.player.y - r); y <= Math.min(H - 1, this.player.y + r); y++) {
      for (let x = Math.max(0, this.player.x - r); x <= Math.min(W - 1, this.player.x + r); x++) {
        if (Math.hypot(x - this.player.x, y - this.player.y) <= r) {
          this.visible.add(`${x},${y}`);
          this.explored.add(`${x},${y}`);
        }
      }
    }
    const region = regionAt(this.player.x, this.player.y);
    this.maxRegion = Math.max(this.maxRegion, region.n);
  }

  beastAt(x, y) { return this.beasts.find((b) => b.hp > 0 && b.x === x && b.y === y); }

  adjacentFoe() {
    const foes = this.beasts.filter((b) => b.hp > 0
      && Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y) === 1);
    foes.sort((a, b) => a.hp - b.hp);
    return foes[0] || null;
  }

  tacticContext(foe) {
    const dx = Math.sign(foe.x - this.player.x), dy = Math.sign(foe.y - this.player.y);
    return {
      gear: this.gear,
      stamina: this.player.stamina,
      tileBehindBeast: this.world.grid[foe.y + dy]?.[foe.x + dx] || '#',
      adjacentBeasts: this.beasts.filter((b) => b.hp > 0
        && Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y) === 1).length,
    };
  }

  spendStamina(n) { this.player.stamina = Math.max(0, this.player.stamina - n); }

  hurt(n, why) {
    this.player.hp -= n;
    if (n > 0) beep(140, 0.1, 'sawtooth', 0.05);
    if (this.player.hp <= 0 && this.mode === 'play') {
      this.mode = 'end'; this.outcome = 'death';
      this.say(`Death ends the run: ${why}.`);
      beep(80, 0.5, 'sawtooth', 0.06);
    }
  }

  damageBeast(beast, dmg, how) {
    beast.hp -= dmg;
    this.say(`${how}: ${dmg} dmg to the ${beast.name}.`);
    beep(320, 0.06);
    if (beast.hp <= 0) {
      this.kills++;
      this.say(`The ${beast.name} is driven off!`);
      beep(660, 0.12);
      if (beast.kind === 'bear' && this.quest === 'beast' && !this.questDone) this.completeQuest();
    }
  }

  completeQuest() {
    this.questDone = true;
    this.night = true;
    const changes = changeThePass(this.world, this.rng);
    this.banner = 'THE PASS HAS CHANGED — avalanche · river risen · night · storm';
    this.say(QUESTS[this.quest].done);
    for (const c of changes) this.say(`Changed: ${c}.`);
    // The storm wakes what is left of the pass.
    for (const b of this.beasts) if (b.hp > 0 && b.kind === 'wolf') b.hp = Math.min(b.maxHp, b.hp + 2);
    beep(520, 0.2, 'triangle', 0.06);
  }

  tryQuestSite() {
    if (this.questDone) return;
    if (this.player.x !== this.questSite.x || this.player.y !== this.questSite.y) return;
    if (this.quest === 'relic') {
      this.say('You lift the Sun Relic (*) from the cairn.');
      this.completeQuest();
    } else if (this.quest === 'curse') {
      if (this.gear.has('bell')) {
        this.say('You toll the SALT BELL at the shrine (&).');
        this.completeQuest();
      } else {
        this.say('The curse bites back: bring the SALT BELL (region 7). -3 HP.');
        this.hurt(3, 'the curse');
      }
    }
  }

  pickup() {
    const i = this.items.findIndex((it) => it.x === this.player.x && it.y === this.player.y);
    if (i < 0) return;
    const item = this.items[i];
    if (item.kind === 'sign') { this.say(this.clue); return; }
    this.items.splice(i, 1);
    if (item.kind === 'gear') {
      this.gear.add(item.id);
      const g = GEAR[item.id];
      this.say(`Got ${g.name} (${g.ch}): opens ${g.opens}. Tactic: ${g.tactic}.`);
      beep(880, 0.12, 'triangle', 0.05);
    } else if (item.kind === 'food') { this.player.food++; this.say('Picked up trail food (E to eat, +6 HP).'); }
    else if (item.kind === 'potion') { this.player.potions++; this.say('Picked up a red potion (P, +12 HP).'); }
    else if (item.kind === 'stones') { this.player.stones += 3; this.say('Picked up 3 throwing stones (F).'); }
  }

  move(dx, dy) {
    if (this.mode !== 'play') return;
    const nx = this.player.x + dx, ny = this.player.y + dy;
    const foe = this.beastAt(nx, ny);
    if (foe) { this.tactic('1', foe); return; }
    const ch = this.world.grid[ny]?.[nx];
    if (!ch || isSolid(ch)) { this.say(ch === 'T' ? 'Pines block you.' : 'Rock blocks you.'); return; }
    const hazard = HAZARDS[ch];
    if (hazard && !this.gear.has(hazard.gear)) {
      if (hazard.hard) {
        this.say(`${hazard.name}: ${hazard.cost}. The gear gates this danger.`);
        beep(180, 0.08);
        return;
      }
      if (ch === '~') { this.say('You swim the deep river: -3 HP, -2 stamina. A ROPE would cross dry.'); this.hurt(3, 'the river'); this.spendStamina(2); }
      if (ch === ';') { this.say('Thorns tear you: -2 HP. An ICE AXE would cut through.'); this.hurt(2, 'the thorns'); }
      if (ch === 'w' && this.rng.chance(0.6)) {
        this.say('Howling wind shoves you back! A WIND CLOAK would walk through.');
        this.endTurn(); return;
      }
    }
    if (ch === ':' && !this.gear.has('crampons')) {
      this.spendStamina(1);
      if (this.player.stamina === 0) this.say('Scree drains you. CRAMPONS stop the slip; BRACE (4) recovers stamina.');
    }
    this.player.x = nx; this.player.y = ny;
    this.player.braced = false;
    this.pickup();
    this.tryQuestSite();
    if (this.questDone && nx === this.home.x && ny === this.home.y) {
      this.mode = 'end'; this.outcome = 'win';
      this.say('Home. The mountain lets you go.');
      beep(784, 0.3, 'triangle', 0.06);
      this.updateSight(); return;
    }
    this.endTurn();
  }

  tactic(key, foe = this.adjacentFoe()) {
    if (this.mode !== 'play' || !foe) return;
    const p = this.player;
    if (key === '1') {
      this.spendStamina(1);
      const targets = this.gear.has('axe')
        ? this.beasts.filter((b) => b.hp > 0 && Math.abs(b.x - p.x) + Math.abs(b.y - p.y) === 1)
        : [foe];
      for (const t of targets) {
        const misty = t.kind === 'wraith' && !this.gear.has('lantern') && !this.gear.has('bell');
        if (this.rng.chance(misty ? 0.4 : 0.85)) {
          let dmg = misty ? 1 : this.rng.int(3, 5);
          if (this.gear.has('crampons')) dmg += 1;
          this.damageBeast(t, dmg, this.gear.has('axe') ? 'CLEAVE' : 'STRIKE');
        } else this.say(`Your strike misses the ${t.name}.`);
      }
    } else if (key === '2') {
      this.spendStamina(2);
      const dx = Math.sign(foe.x - p.x), dy = Math.sign(foe.y - p.y);
      const bx = foe.x + dx, by = foe.y + dy;
      const behind = this.world.grid[by]?.[bx];
      const hazardDmg = { '~': 4, '=': 4, ':': 3, ';': 3, 'w': 2, '%': 2, 'r': 4 }[behind];
      if (this.rng.chance(hazardDmg ? 0.75 : 0.65)) {
        if (behind && !isSolid(behind) && !this.beastAt(bx, by)) { foe.x = bx; foe.y = by; }
        foe.prone = 2;
        if (hazardDmg) this.damageBeast(foe, hazardDmg, `SHOVE onto bad ground (${behind})`);
        else this.say(this.gear.has('rope')
          ? `TRIP: the ${foe.name} falls prone for 2 turns. No counter.`
          : `SHOVE: the ${foe.name} staggers back, prone. No counter.`);
      } else this.say(`The ${foe.name} keeps its footing.`);
    } else if (key === '3') {
      if (this.gear.has('lantern') && (foe.kind === 'wraith' || foe.kind === 'wolf')) {
        if (this.rng.chance(0.9)) {
          foe.blind = 2;
          this.say(`FLARE: the ${foe.name} is blinded for 2 turns.`);
          if (foe.kind === 'wraith') this.damageBeast(foe, 3, 'Lantern light');
        } else this.say('The lantern gutters in the wind.');
      } else if (this.gear.has('bell') && foe.kind === 'wraith') {
        this.damageBeast(foe, 3, 'TOLL: the salt bell');
        foe.x += Math.sign(foe.x - p.x) * 2; foe.y += Math.sign(foe.y - p.y) * 2;
        foe.prone = 1;
      } else {
        this.throwStone(foe);
        return; // throwStone ends the turn
      }
    } else if (key === '4') {
      p.braced = true;
      p.stamina = Math.min(10, p.stamina + 3);
      // Step to the safest neighbouring tile: away from beasts, off hazards.
      let best = null, bestScore = -1e9;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) {
        const nx = p.x + dx, ny = p.y + dy;
        const ch = this.world.grid[ny]?.[nx];
        if (!ch || isSolid(ch) || this.beastAt(nx, ny)) continue;
        let score = -Math.abs(dx) - Math.abs(dy);
        for (const b of this.beasts) if (b.hp > 0) score += Math.abs(b.x - nx) + Math.abs(b.y - ny);
        if (HAZARDS[ch]) score -= 8;
        if (score > bestScore) { bestScore = score; best = { x: nx, y: ny }; }
      }
      if (best) { p.x = best.x; p.y = best.y; }
      this.say('BRACE + STEP: next hit halved, +3 stamina, safer ground.');
      this.pickup();
    }
    this.endTurn();
  }

  throwStone(foe) {
    if (this.player.stones <= 0) { this.say('No stones left.'); return; }
    this.player.stones--;
    if (this.rng.chance(0.8)) this.damageBeast(foe, this.rng.int(1, 2), 'THROW STONE');
    else this.say('The stone clatters past.');
    this.say('Noise rolls over the pass...');
    this.endTurn();
  }

  endTurn() {
    if (this.mode !== 'play') { this.updateSight(); return; }
    this.turn++;
    if (this.turn % 6 === 0) this.player.stamina = Math.min(10, this.player.stamina + 1);
    const wolves = this.beasts.filter((b) => b.hp > 0 && b.kind === 'wolf');
    for (const b of this.beasts) {
      b.packBonus = wolves.filter((w) => w !== b
        && Math.abs(w.x - this.player.x) + Math.abs(w.y - this.player.y) === 1).length;
    }
    for (const b of this.beasts) {
      if (b.hp <= 0) continue;
      const before = { x: b.x, y: b.y };
      const dmg = beastTurn(b, this.player, this.world, this.rng, (l) => this.say(l));
      if (dmg > 0) this.hurt(dmg, `the ${b.name}`);
      if (b.kind === 'crow' && Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y) === 1
          && this.player.food > 0 && this.rng.chance(0.5)) {
        this.player.food--;
        this.say('The crow steals your trail food and flaps off!');
        b.x = before.x; b.y = before.y;
      }
      if (this.mode !== 'play') break;
    }
    this.player.braced = false;
    this.updateSight();
  }

  act(key) {
    const k = key.toLowerCase();
    if (this.mode === 'title') {
      if (key === 'Enter' || key === ' ') { this.mode = 'play'; this.say('You climb. Follow the worn path through regions 1 to 9.'); }
      if (k === 'h') this.mode = 'help';
      return;
    }
    if (this.mode === 'help') { if (k === 'h' || key === 'Enter' || key === 'Escape') this.mode = this.questDone || this.turn ? 'play' : 'title'; return; }
    if (this.mode !== 'play') return;
    const dirs = {
      arrowup: [0, -1], w: [0, -1], k: [0, -1], arrowdown: [0, 1], s: [0, 1], j: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], h: [-1, 0], arrowright: [1, 0], d: [1, 0], l: [1, 0],
      y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
    };
    if (k === '?' ) { this.mode = 'help'; return; }
    if (['1', '2', '3', '4'].includes(k) && this.adjacentFoe()) { this.tactic(k); return; }
    if (k === 'f') {
      const foes = this.beasts.filter((b) => b.hp > 0
        && Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y) <= 5);
      if (foes.length) this.throwStone(foes[0]); else this.say('No beast in stone range.');
      return;
    }
    if (k === 'e') {
      if (this.player.food > 0) { this.player.food--; this.player.hp = Math.min(this.player.maxHp, this.player.hp + 6); this.say('You eat. +6 HP.'); this.endTurn(); }
      else this.say('No food left.');
      return;
    }
    if (k === 'p') {
      if (this.player.potions > 0) { this.player.potions--; this.player.hp = Math.min(this.player.maxHp, this.player.hp + 12); this.say('Red potion. +12 HP.'); this.endTurn(); }
      else this.say('No potion left.');
      return;
    }
    if (k === '.' || key === ' ') { this.say('You wait, breathing thin air.'); this.endTurn(); return; }
    if (k === 'm') { muted = !muted; this.say(muted ? 'Sound off.' : 'Sound on.'); return; }
    const dir = dirs[k];
    if (dir) this.move(dir[0], dir[1]);
  }
}

let game = new Game(params.get('seed') || '9');

// Screenshot staging (?shot=...): real states of this same game, set up so
// each required thing is readable in one frame. Not a separate demo mode.
function stage(shot) {
  const g = game;
  if (shot === 'cover') return;
  g.mode = 'play';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.explored.add(`${x},${y}`);
  if (shot === 'encounter') {
    for (const id of ['rope', 'lantern', 'crampons']) g.gear.add(id);
    const c = centreOf(REGIONS[7]); // Frozen Tarn
    g.player.x = c.x; g.player.y = c.y;
    g.player.hp = 17; g.player.stamina = 7; g.turn = 84; g.maxRegion = 8;
    const wolf = g.beasts.find((b) => b.kind === 'wolf' && b.hp > 0);
    wolf.x = c.x + 1; wolf.y = c.y; wolf.hp = 6;
    const wraith = g.beasts.find((b) => b.kind === 'wraith');
    wraith.x = c.x - 3; wraith.y = c.y - 2;
    g.world.grid[c.y][c.x + 2] = '='; // black ice right behind the wolf
    g.world.grid[c.y][c.x + 3] = '=';
    g.say('A wolf cuts you off on the Frozen Tarn, black ice at its back.');
    g.say('Strike it, shove it onto the ice, flare the lantern, or brace?');
  } else if (shot === 'return') {
    for (const id of Object.keys(GEAR)) g.gear.add(id);
    g.questDone = true; g.night = true; g.turn = 196; g.kills = 5; g.maxRegion = 9;
    g.banner = 'THE PASS HAS CHANGED — avalanche · river risen · night · storm';
    changeThePass(g.world, g.rng);
    const c = centreOf(REGIONS[3]); // Scree Slope, west of the avalanche
    g.player.x = c.x; g.player.y = c.y;
    g.player.hp = 13; g.player.stamina = 6;
    const ram = g.beasts.find((b) => b.kind === 'ram');
    ram.x = c.x - 4; ram.y = c.y + 2;
    g.say('Quest done. Coming back, the pass has changed behind you:');
    g.say('AVALANCHE sealed Scree Slope (r) — ICE AXE clears it, or detour.');
    g.say('Night fell, the river rose, storm gusts wait in Wind Gap. Get home to >.');
  } else if (shot === 'end') {
    for (const id of Object.keys(GEAR)) g.gear.add(id);
    g.questDone = true; g.night = true; g.turn = 231; g.kills = 7; g.maxRegion = 9;
    g.player.x = g.home.x; g.player.y = g.home.y; g.player.hp = 11;
    g.mode = 'end'; g.outcome = 'win';
    g.banner = 'THE PASS HAS CHANGED — and you crossed it back';
    g.say('Home. The mountain lets you go.');
  }
  g.updateSight();
}
if (params.get('shot')) stage(params.get('shot'));

function render() {
  draw(ctx, game);
  const region = regionAt(game.player.x, game.player.y);
  document.getElementById('status').textContent =
    `Seed ${game.seed}, region ${region.n} of 9, ${region.name}. HP ${game.player.hp}. Quest: ${game.questTitle}.`;
}
render();

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'n' && game.mode !== 'play') {
    game = new Game(String(game.seedNum + 1));
    game.mode = 'play';
  } else if (k === 'r' && game.mode !== 'title') {
    const seed = game.seed;
    game = new Game(seed);
    game.mode = 'play';
  } else if (k === 'h' && game.mode === 'play') {
    game.mode = 'help';
  } else {
    game.act(e.key);
  }
  render();
});

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (1280 / rect.width);
  const y = (e.clientY - rect.top) * (720 / rect.height);
  const choice = game.choiceRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  if (choice) { game.tactic(choice.key); render(); return; }
  if (game.mode === 'title') { game.act('Enter'); render(); return; }
  const cam = cameraFor(game);
  const tx = cam.x + Math.floor((x - 24) / 17);
  const ty = cam.y + Math.floor((y - 66) / 19);
  const dx = Math.sign(tx - game.player.x), dy = Math.sign(ty - game.player.y);
  if (dx || dy) { game.move(dx, dy); render(); }
});
