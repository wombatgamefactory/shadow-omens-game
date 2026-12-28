// state.js - startGame, dealing a hand (R2) and cloneState.
//
// The state is plain JSON. Seats are 0 and 1. Per-seat things are arrays indexed by seat. The draw pile
// `draw` is listed top first; a Shadow Scribe in it is '0' (SCRIBE). Card ids are strings.

import { CONSTANTS, resolveVariants, rulesCode, deriveParams } from './rules.js';
import { makeRng, rngInt, shuffle } from './rng.js';
import { SCRIBE, fullDeck, isCard, signOf } from './cards.js';

const two = (f) => [f(0), f(1)];
const copy = (x) => JSON.parse(JSON.stringify(x));

export function emptyMeasures() {
  return {
    hands: 0, // completed hands
    tricks: 0, // pairs taken (the kit calls a take a trick)
    clearSkies: 0,
    scribes: 0, // Scribes drawn
    quits: [0, 0], // hands each seat quit in
    caught: [0, 0], // hands each seat drew the third Scribe in
  };
}

/** Deals a shuffled pack into { hands, table, draw } (R2.2 to R2.5). hands[0] is for the starter. */
function layOut(state) {
  const { params, rng } = state;
  const deck = shuffle(rng, fullDeck());
  const k = params.handSize;
  const mine = deck.slice(0, k);
  const theirs = deck.slice(k, 2 * k);
  const table = [];
  const signs = new Set();
  const under = []; // R2.3: repeats go under the deck
  let i = 2 * k;
  while (table.length < params.tableSize) {
    const c = deck[i++];
    if (signs.has(signOf(c))) under.push(c);
    else { signs.add(signOf(c)); table.push(c); }
  }
  const pile = [...deck.slice(i), ...under]; // R2.4: the repeats are at the bottom before the split
  const bottom = pile.slice(params.topCards);
  for (let s = 0; s < params.scribes; s++) bottom.push(SCRIBE);
  shuffle(rng, bottom); // R2.5
  return { first: mine, second: theirs, table, draw: [...pile.slice(0, params.topCards), ...bottom] };
}

/** A fixed deal for tests and replays: { table: [8], hands: [[5], [5]], draw: [33, '0' = Scribe] } (R10.2). */
function checkDeal(deal, params) {
  const size = CONSTANTS.HAND_SIZE;
  const ok = deal && Array.isArray(deal.table) && deal.table.length === params.tableSize
    && Array.isArray(deal.hands) && deal.hands.length === 2 && deal.hands.every((h) => Array.isArray(h) && h.length === size)
    && Array.isArray(deal.draw) && deal.draw.length === 48 - params.tableSize - 2 * size + params.scribes;
  if (!ok) throw new Error(`A fixed deal needs a table of ${params.tableSize}, two hands of ${size} and the draw pile with its ${params.scribes} Scribes`);
  if (deal.draw.filter((c) => c === SCRIBE).length !== params.scribes) throw new Error(`A fixed deal needs ${params.scribes} Scribes ('0') in the draw pile`);
  const cards = [...deal.table, ...deal.hands[0], ...deal.hands[1], ...deal.draw.filter((c) => c !== SCRIBE)];
  if (cards.some((c) => !isCard(c)) || new Set(cards).size !== 48) throw new Error('A fixed deal must hold each card 1 to 48 once');
  if (new Set(deal.table.map(signOf)).size !== params.tableSize) throw new Error('A fixed deal table must show 8 different star signs');
}

/** Deals hand `state.handNo`, sets the starter and pushes the handStart event. */
export function dealHand(state, events) {
  const h = state.handNo;
  state.starter = (state.firstDealer + h) % 2; // R9.4
  const fixed = state.deals && state.deals[h] ? state.deals[h] : null;
  let hands;
  let table;
  let draw;
  if (fixed) {
    checkDeal(fixed, state.params);
    hands = fixed.hands.map((x) => [...x]);
    table = [...fixed.table];
    draw = [...fixed.draw];
  } else {
    const d = layOut(state);
    hands = state.starter === 0 ? [d.first, d.second] : [d.second, d.first];
    table = d.table;
    draw = d.draw;
  }
  state.hands = hands; // in the order dealt: sorting would set two of a sign side by side
  state.table = table;
  state.piles = [[], []];
  state.draw = draw;
  state.scribes = 0;
  state.scribeAt = [];
  state.quit = [false, false];
  state.handClearSky = [0, 0];
  state.takes = [];
  state.trick = null;
  state.trickNo = 0;
  state.phase = 'play';
  state.toAct = state.starter;
  if (events) events.push({ type: 'handStart', handNo: h, starter: state.starter, table: [...table] });
}

/**
 * A new game, dealt and ready for the first decision.
 * @param {object} opts { seed, players: 2, rules?, firstDealer? (starter of hand 1), deals?, manualSeats?, extras? }
 *   extras ({ cards: 'pictures' | 'symbols' }) is stored for display and statistics; the engine never reads it.
 * @returns {{ state: object, events: object[] }}
 */
export function startGame(opts = {}) {
  const { seed, players: n, firstDealer = null, deals = null, extras = null } = opts;
  if (seed === undefined || seed === null) throw new Error('startGame needs a seed');
  const rules = resolveVariants(opts.rules || {});
  const params = deriveParams(rules, n);
  const rng = makeRng(seed);
  let first;
  if (firstDealer === null || firstDealer === undefined) first = rngInt(rng, n);
  else if (firstDealer === 0 || firstDealer === 1) first = firstDealer;
  else throw new Error(`firstDealer must be seat 0, seat 1 or null, got ${firstDealer}`);
  const manualSeats = Array.isArray(opts.manualSeats) ? [...new Set(opts.manualSeats)].sort((a, b) => a - b) : [];
  if (manualSeats.some((s) => s !== 0 && s !== 1)) throw new Error('manualSeats must be seats 0 or 1');

  const state = {
    kind: 'game',
    schema: 1,
    seed: String(seed),
    n,
    rules,
    params,
    rulesCode: rulesCode(rules),
    rng,
    deals: deals ? copy(deals) : null,
    manualSeats,
    extras: extras ? copy(extras) : null,
    firstDealer: first, // the starter of hand 1
    starter: first, // the starter of this hand
    handNo: 0,
    trickNo: 0, // actions taken in this hand (the kit uses it to recognise a late bot answer)
    trick: null, // unused: the kit reads it
    phase: 'play',
    toAct: null,
    hands: two(() => []),
    table: [],
    piles: two(() => []),
    draw: [],
    scribes: 0, // Scribes drawn this hand
    scribeAt: [], // which draw of the hand each of them was, counted from 1 (public: everyone saw it)
    quit: [false, false],
    clearSky: [0, 0], // over the game, this hand included
    handClearSky: [0, 0], // this hand
    totals: [0, 0], // hand points banked, Clear Sky not included
    takes: [], // this hand's takes: { seat, card, taken }
    handLog: [],
    measures: emptyMeasures(),
    result: null,
  };
  const events = [];
  dealHand(state, events);
  return { state, events };
}

export const createGame = (opts = {}) => startGame(opts).state;

/** A deep copy that applyAction can mutate. */
export function cloneState(x) {
  if (Array.isArray(x)) {
    const out = new Array(x.length);
    for (let i = 0; i < x.length; i++) out[i] = cloneState(x[i]);
    return out;
  }
  if (x && typeof x === 'object') {
    const out = {};
    for (const k of Object.keys(x)) out[k] = cloneState(x[k]);
    return out;
  }
  return x;
}
