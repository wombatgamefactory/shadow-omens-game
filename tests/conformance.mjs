// conformance.mjs - replays whole games recorded from the original Python simulator (tests/fixtures/) and requires
// the same captures, Clear Skies, Scribes, drawn cards, scoring lines and totals.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/conformance.mjs

import { readFileSync, existsSync } from 'node:fs';
import { suite, conservation } from './lib.mjs';
import { startGame, applyAction, scorePile } from '../src/engine/index.js';

const { check, done } = suite('conformance');
const J = JSON.stringify;

/** Our lines summed into the simulator's five buckets: season set, object set, trios, omen pairs, whole omens. */
function buckets(pile) {
  const out = [0, 0, 0, 0, 0];
  const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
  for (const l of scorePile(pile).lines) {
    if (l.kind === 'set') out[seasons.includes(l.name) ? 0 : 1] += l.points;
    else if (l.kind === 'trio') out[2] += l.points;
    else out[l.cards.length === 2 ? 3 : 4] += l.points;
  }
  return out;
}

for (const [file, rules] of [['conformance-std.json', {}], ['conformance-third.json', { SCRIBES: 'third' }]]) {
  const url = new URL(`fixtures/${file}`, import.meta.url);
  check(`${file}: the fixture file exists`, existsSync(url));
  if (!existsSync(url)) continue;
  const data = JSON.parse(readFileSync(url, 'utf8'));
  let turns = 0; let hands = 0; let bad = '';
  const seen = { take: 0, clearSky: 0, scribe: 0, lines: 0, caught: 0, quitBoth: 0, lone: 0 };
  data.games.forEach((game, gi) => {
    if (bad) return;
    // the fixtures hold numbers (0 for a Scribe); the engine's ids are the same numbers as strings
    const deals = game.hands.map((h) => ({ table: h.table.map(String), hands: h.hands.map((x) => x.map(String)), draw: h.draw.map(String) }));
    const s = startGame({ seed: gi, players: 2, rules, firstDealer: game.hands[0].starter, deals }).state;
    game.hands.forEach((h, hi) => {
      if (bad) return;
      const where = `game ${gi} hand ${hi}`;
      if (s.starter !== h.starter) { bad = `${where}: starter`; return; }
      let ended = null;
      h.steps.forEach((step, ti) => {
        if (bad) return;
        const [action, taken, clear, scribes, drawn] = step;
        const seat = s.toAct;
        if (s.quit[1 - seat]) seen.lone++;
        const ev = applyAction(s, action === 'q' ? { type: 'quit' } : { type: 'play', card: String(action) });
        turns++;
        const take = ev.find((e) => e.type === 'take');
        const d = ev.find((e) => e.type === 'draw');
        ended = ev.find((e) => e.type === 'handEnd') || ended;
        const count = ev.filter((e) => e.type === 'scribe').length;
        const got = [action, take ? Number(take.taken) : 0, ev.some((e) => e.type === 'clearSky') ? 1 : 0, count, d ? Number(d.card) : 0];
        if (J(got) !== J([action, taken, clear, scribes, drawn])) bad = `${where} turn ${ti}: ${J(got)} against ${J(step)}`;
        seen.take += take ? 1 : 0; seen.clearSky += got[2]; seen.scribe += count;
        const c = conservation(ended ? { ...s } : s);
        if (!c.ok) bad = `${where}: ${c.problem}`;
      });
      if (bad) return;
      if (!ended) { bad = `${where}: the hand did not end`; return; }
      hands++;
      const rec = s.handLog[hi];
      const want = h.end;
      const got = {
        drawer: rec.drawer,
        pts: rec.scores,
        clear: rec.seats.map((x) => x.clearSky),
        piles: rec.piles.map((p) => p.map(Number).sort((a, b) => a - b)),
        buckets: rec.piles.map(buckets),
      };
      if (J(got) !== J({ drawer: want.drawer, pts: want.pts, clear: want.clear, piles: want.piles, buckets: want.buckets })) bad = `${where} end: ${J(got)} against ${J(want)}`;
      // the lines themselves add up to the total (or the lost total)
      rec.seats.forEach((x) => { if (x.lines.reduce((a, l) => a + l.points, 0) !== x.total + x.lostTotal) bad = `${where}: lines against total`; seen.lines += x.lines.length; });
      if (rec.drawer === null) seen.quitBoth++; else seen.caught++;
    });
    if (!bad && !(s.phase === 'over' && J(s.result.finals) === J(game.finals))) bad = `game ${gi}: finals ${J(s.result && s.result.finals)} against ${J(game.finals)}`;
  });
  check(`${file}: every turn, hand and total agrees (${data.games.length} games, ${hands} hands, ${turns} turns)`, !bad && data.games.length >= 100, bad);
  check(`${file}: the games cover takes, Clear Skies, Scribes, scoring lines, catches, both quitting and lone play`, Object.values(seen).every((n) => n > 0), J(seen));
}

done();
