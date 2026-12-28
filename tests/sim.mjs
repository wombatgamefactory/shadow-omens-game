// sim.mjs - plays whole games between two bot levels in Node and prints a short summary.
//
//   node tests/sim.mjs --seats=medium,easy --games=400 --seed=1 [--rules=SCRIBES:third]
//
// Seats swap every other game, so neither level always starts.

import { pathToFileURL } from 'node:url';
import { startGame, applyAction, viewFor, getActionBlockReason, makeRng, deriveSeed } from '../src/engine/index.js';
import { getBot } from '../src/bots/index.js';

export function parseArgs(argv) {
  const out = { seats: ['easy', 'easy'], games: 100, seed: 1, rules: {} };
  for (const a of argv) {
    const [k, v] = a.replace(/^--/, '').split('=');
    if (k === 'seats') out.seats = v.split(',');
    else if (k === 'games') out.games = Number(v);
    else if (k === 'seed') out.seed = Number(v);
    else if (k === 'rules') out.rules = Object.fromEntries(v.split(',').map((p) => p.split(':')));
    else throw new Error(`Unknown argument ${a}`);
  }
  if (out.seats.length !== 2 || !Number.isInteger(out.games) || out.games < 1) throw new Error('Give --seats=a,b and --games=n');
  out.seats.forEach((s) => getBot(s));
  return out;
}

export function runSim(opts) {
  const sum = { games: 0, wins: [0, 0], shared: 0, points: [0, 0], quits: [0, 0], caught: [0, 0], turns: 0, refusals: 0 };
  for (let g = 0; g < opts.games; g++) {
    const swap = g % 2; // level i sits in seat i ^ swap
    const seed = deriveSeed(opts.seed, 'game', g);
    const s = startGame({ seed, players: 2, rules: opts.rules, firstDealer: 0 }).state;
    const rngs = [0, 1].map((x) => makeRng(deriveSeed(seed, 'bot', x)));
    while (s.phase !== 'over') {
      const seat = s.toAct;
      const action = getBot(opts.seats[seat ^ swap]).chooseAction(viewFor(s, seat), rngs[seat], { expired: () => false });
      if (getActionBlockReason(s, action) !== null) { sum.refusals++; throw new Error('a bot proposed an illegal action'); }
      applyAction(s, action, { silent: true });
      sum.turns++;
    }
    sum.games++;
    const r = s.result;
    if (r.shared) sum.shared++; else sum.wins[r.winners[0] ^ swap]++;
    for (let seat = 0; seat < 2; seat++) {
      const i = seat ^ swap;
      sum.points[i] += r.finals[seat]; sum.quits[i] += s.measures.quits[seat]; sum.caught[i] += s.measures.caught[seat];
    }
  }
  return sum;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const opts = parseArgs(process.argv.slice(2));
  const r = runSim(opts);
  opts.seats.forEach((level, i) => console.log(`${level}: wins ${((100 * r.wins[i]) / r.games).toFixed(1)}%, points ${(r.points[i] / r.games).toFixed(2)}, quits ${r.quits[i]}, caught ${r.caught[i]}`));
  console.log(`${r.games} games, ${r.shared} shared, ${(r.turns / r.games).toFixed(1)} turns a game`);
}
