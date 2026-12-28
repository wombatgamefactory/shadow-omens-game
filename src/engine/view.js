// view.js - what one seat may know (PV1 to PV6), and the helpers a search bot builds worlds from.
//
// viewFor(state, seat) is all a bot receives: its own hand and everything public. Never the other hand, the order
// of the draw pile, where the unseen Scribes are, the seed or the rng.

import { getValidActions, legalActionsFor } from './legality.js';
import { SCRIBE, fullDeck, sortCards } from './cards.js';
import { forkRng, shuffle } from './rng.js';

const clone = (x) => JSON.parse(JSON.stringify(x));

/** Entries in the draw pile at the start of a hand: 30 cards and 3 Scribes. */
export const DRAW_PILE_SIZE = 33;

export function viewFor(state, seat) {
  if (seat !== 0 && seat !== 1) throw new Error(`viewFor needs seat 0 or 1, got ${seat}`);
  return {
    kind: 'view',
    seat,
    n: state.n,
    rules: { ...state.rules },
    params: { ...state.params },
    rulesCode: state.rulesCode,
    phase: state.phase,
    toAct: state.toAct,
    starter: state.starter,
    firstDealer: state.firstDealer,
    handNo: state.handNo,
    trickNo: state.trickNo,
    hand: [...state.hands[seat]],
    handCounts: state.hands.map((h) => h.length),
    table: [...state.table],
    piles: state.piles.map((p) => [...p]),
    drawCount: state.draw.length, // Scribes included (PV2)
    scribes: state.scribes,
    scribeAt: [...state.scribeAt],
    quit: [...state.quit],
    clearSky: [...state.clearSky],
    handClearSky: [...state.handClearSky],
    totals: [...state.totals],
    takes: clone(state.takes),
    handLog: clone(state.handLog),
    measures: clone(state.measures),
    result: state.result ? clone(state.result) : null,
  };
}

/** The legal actions of the viewing seat, from the view alone (empty if not its turn). PV6. */
export function legalActionsFromView(view) {
  if (view.toAct !== view.seat) return [];
  return legalActionsFor(view.phase, view.hand);
}

/** The cards the viewer cannot place: the rival's hand and the draw pile's cards. Sorted (PV4). */
export function unknownCards(view) {
  const known = new Set([...view.hand, ...view.table, ...view.piles[0], ...view.piles[1]]);
  return sortCards(fullDeck().filter((c) => !known.has(c)));
}

/**
 * A full state consistent with the view (PV5): the unknown cards are shuffled, the rival gets as many as they hold,
 * the rest are the draw pile, and the Scribes still to come are only in the part that can hold them: the first
 * `clean` entries are cards, where clean = max(0, params.topCards - entries already drawn).
 */
export function determinise(view, rng) {
  const rival = 1 - view.seat;
  const unknown = shuffle(rng, unknownCards(view));
  const rn = view.handCounts[rival];
  const hand = sortCards(unknown.slice(0, rn));
  const rest = unknown.slice(rn);
  const drawn = DRAW_PILE_SIZE - view.drawCount;
  const clean = Math.max(0, view.params.topCards - drawn);
  const mixed = rest.slice(clean);
  for (let s = view.scribes; s < view.params.scribes; s++) mixed.push(SCRIBE);
  shuffle(rng, mixed);
  const hands = [null, null];
  hands[view.seat] = [...view.hand];
  hands[rival] = hand;
  return {
    kind: 'game',
    schema: 1,
    seed: 'determinised',
    n: view.n,
    rules: { ...view.rules },
    params: { ...view.params },
    rulesCode: view.rulesCode,
    rng: forkRng(rng),
    deals: null,
    manualSeats: [],
    extras: null,
    firstDealer: view.firstDealer,
    starter: view.starter,
    handNo: view.handNo,
    trickNo: view.trickNo,
    trick: null,
    phase: view.phase,
    toAct: view.toAct,
    hands,
    table: [...view.table],
    piles: view.piles.map((p) => [...p]),
    draw: [...rest.slice(0, clean), ...mixed],
    scribes: view.scribes,
    scribeAt: [...view.scribeAt],
    quit: [...view.quit],
    clearSky: [...view.clearSky],
    handClearSky: [...view.handClearSky],
    totals: [...view.totals],
    takes: clone(view.takes),
    handLog: clone(view.handLog),
    measures: clone(view.measures),
    result: view.result ? clone(view.result) : null,
  };
}

export { getValidActions };
