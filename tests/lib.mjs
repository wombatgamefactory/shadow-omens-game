// lib.mjs - this game's test helpers. The check harness (suite, roundTrip, same, throws) is the kit's.

import { startGame, applyAction, fullDeck, signOf, isCard, SCRIBE } from '../src/engine/index.js';

export { suite, roundTrip, same, throws } from './kit/lib.mjs';

/**
 * A fixed deal. `hands` are the two hands by seat (5 each), `table` 8 cards of 8 signs, `draw` the first entries
 * of the draw pile (0 = a Scribe); numbers or ids. The rest of the pile is the unused cards, with any missing Scribes at the bottom.
 */
export function makeDeal(deal) {
  // numbers are accepted here, so a test can write a deal as plain numbers
  const [hands, table, draw] = [deal.hands.map((h) => h.map(String)), deal.table.map(String), (deal.draw || []).map(String)];
  const used = new Set([...hands.flat(), ...table, ...draw.filter((c) => c !== SCRIBE)]);
  const rest = fullDeck().filter((c) => !used.has(c));
  const scribes = 3 - draw.filter((c) => c === SCRIBE).length;
  return { hands, table, draw: [...draw, ...rest, ...Array(Math.max(0, scribes)).fill(SCRIBE)] };
}

/** A new game whose first hand is that deal, seat `starter` to act. */
export function position({ hands, table, draw = [], starter = 0, rules = {} }) {
  return startGame({ seed: 1, players: 2, rules, firstDealer: starter, deals: [makeDeal({ hands, table, draw })] }).state;
}

/** Plays actions in order: a number is a card, 'q' quits, an object is passed as it is. Returns all events. */
export function play(state, ...moves) {
  const events = [];
  for (const m of moves) {
    const action = m === 'q' ? { type: 'quit' } : typeof m === 'number' ? { type: 'play', card: String(m) } : m;
    events.push(...applyAction(state, action));
  }
  return events;
}

/** Each card '1' to '48' is in exactly one of the hands, the table, the piles and the draw pile; 3 Scribes in all (CN1). */
export function conservation(state) {
  const places = [];
  state.hands.forEach((h, s) => h.forEach((c) => places.push([c, `hand ${s}`])));
  state.table.forEach((c) => places.push([c, 'table']));
  state.piles.forEach((p, s) => p.forEach((c) => places.push([c, `pile ${s}`])));
  state.draw.forEach((c) => { if (c !== SCRIBE) places.push([c, 'draw']); });
  const seen = new Map();
  for (const [c, w] of places) {
    if (!isCard(c)) return { ok: false, problem: `${c} in ${w} is not a card` };
    if (seen.has(c)) return { ok: false, problem: `${c} in ${seen.get(c)} and ${w}` };
    seen.set(c, w);
  }
  if (seen.size !== 48) return { ok: false, problem: `${seen.size} cards placed, the deck has 48` };
  const scribes = state.draw.filter((c) => c === SCRIBE).length + state.scribes;
  if (scribes !== 3) return { ok: false, problem: `${scribes} Scribes in all` };
  return { ok: true, problem: '' };
}

export { signOf };
