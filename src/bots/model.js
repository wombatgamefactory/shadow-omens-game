// model.js - the bots' compact copy of one hand, for speed: card numbers 0 to 47 and typed arrays in place of the
// engine's arrays of id strings. The search plays thousands of hands to their end per move, so it cannot clone
// engine states. tests/bots.mjs plays the same moves through this and the engine and demands the same result.
//
// A card number is its id minus 1. SCRIBE_N (48) is a Shadow Scribe in the draw pile. Every card fact comes from the
// engine's card functions and every number from its CONSTANTS, so there is one source for both.

import {
  CONSTANTS, CARD_COUNT, OBJECTS, SEASONS, OMENS, SCRIBE, DRAW_PILE_SIZE, signOf, seasonOf, objectOf, omenOf,
} from '../engine/index.js';

export const SCRIBE_N = CARD_COUNT;

// The four ways a pile is counted, side by side in one array: objects, seasons, season-and-object trios, omens.
const G_OBJ = 0;
const G_SEA = 4;
const G_TRIO = 8;
const G_OMEN = 24;
export const GROUPS = 28;

export const SIGN = new Int8Array(CARD_COUNT);
export const OBJ = new Int8Array(CARD_COUNT); // group index of the card's object
export const SEA = new Int8Array(CARD_COUNT); // of its season
export const TRIO = new Int8Array(CARD_COUNT); // of its season-and-object trio
export const OMEN = new Int8Array(CARD_COUNT); // of its omen, or -1
for (let c = 0; c < CARD_COUNT; c++) {
  const id = String(c + 1);
  const o = OBJECTS.indexOf(objectOf(id));
  const s = SEASONS.indexOf(seasonOf(id));
  const h = omenOf(id) === null ? -1 : OMENS.indexOf(omenOf(id));
  SIGN[c] = signOf(id);
  OBJ[c] = G_OBJ + o;
  SEA[c] = G_SEA + s;
  TRIO[c] = G_TRIO + o * 4 + s;
  OMEN[c] = h < 0 ? -1 : G_OMEN + h;
}

export const num = (id) => (id === SCRIBE ? SCRIBE_N : Number(id) - 1);
export const idOf = (c) => (c === SCRIBE_N ? SCRIBE : String(c + 1));

/** Points of a pile from its group counts (the same total as the engine's scorePile). */
export function scoreCounts(n) {
  let best = 0;
  for (let g = 0; g < G_TRIO; g++) if (n[g] > best) best = n[g];
  let v = best >= CONSTANTS.SAME_FROM ? best - CONSTANTS.SAME_FROM + 1 : 0;
  for (let g = G_TRIO; g < G_OMEN; g++) if (n[g] === 3) v += CONSTANTS.TRIO;
  for (let g = G_OMEN; g < GROUPS; g++) {
    if (n[g] === 2) v += CONSTANTS.OMEN_PAIR;
    else if (n[g] > 2) v += CONSTANTS.OMEN_ALL;
  }
  return v;
}

/** Adds one card to (by = 1) or takes it from (by = -1) a pile's group counts. */
export function count(n, c, by) {
  n[OBJ[c]] += by;
  n[SEA[c]] += by;
  n[TRIO[c]] += by;
  if (OMEN[c] >= 0) n[OMEN[c]] += by;
}

/**
 * One hand in progress. Make one and reuse it: load() and copyFrom() allocate nothing that lasts.
 * Hands are kept in card order, lowest first: the order in which the card chooser looks at them.
 */
export class World {
  constructor() {
    this.hand = [new Int8Array(6), new Int8Array(6)];
    this.handLen = [0, 0];
    this.table = new Int8Array(12); // the card of each star sign on the table, or -1
    this.tableN = 0;
    this.pile = [new Uint8Array(GROUPS), new Uint8Array(GROUPS)];
    this.pileN = [0, 0];
    this.pileSign = new Uint8Array(12); // caught cards of each sign, both piles
    this.sc = [0, 0]; // what each pile is worth
    this.clear = [0, 0]; // Clear Sky cards won this hand
    this.out = [-1, -1]; // the points a player left with (or the drawer's 0); -1 while still playing
    this.draw = new Int8Array(DRAW_PILE_SIZE); // next card at `pos`
    this.pos = 0;
    this.len = 0;
    this.zs = 0; // where the part holding the Scribes starts
    this.scribes = 0;
    this.toAct = 0;
    this.over = false;
  }

  /**
   * Loads what is public, plus both hands and the draw pile where they are given.
   * `v` is a view or a full state: {table, piles, quit, handClearSky, scribes, toAct, params}.
   */
  loadPublic(v) {
    this.table.fill(-1);
    this.tableN = v.table.length;
    for (const id of v.table) this.table[SIGN[num(id)]] = num(id);
    this.pileSign.fill(0);
    for (let p = 0; p < 2; p++) {
      this.pile[p].fill(0);
      this.pileN[p] = v.piles[p].length;
      for (const id of v.piles[p]) {
        const c = num(id);
        count(this.pile[p], c, 1);
        this.pileSign[SIGN[c]]++;
      }
      this.sc[p] = scoreCounts(this.pile[p]);
      this.clear[p] = v.handClearSky[p];
      this.out[p] = v.quit[p] ? this.sc[p] : -1;
    }
    this.scribes = v.scribes;
    this.toAct = v.toAct;
    this.over = false;
  }

  setHand(p, ids) {
    const h = this.hand[p];
    this.handLen[p] = 0;
    for (const id of ids) this.addCard(p, num(id));
    return h;
  }

  /** From a seat's view: its own hand only. The rival's cards and the draw pile are counts, their contents unset. */
  loadView(view) {
    this.loadPublic(view);
    const me = view.seat;
    this.setHand(me, view.hand);
    this.hand[1 - me].fill(-1);
    this.handLen[1 - me] = view.handCounts[1 - me];
    this.draw.fill(-1);
    this.pos = 0;
    this.len = view.drawCount;
    this.zs = Math.max(0, view.params.topCards - (DRAW_PILE_SIZE - view.drawCount));
    return this;
  }

  /** From a full state (a determinised world, or the engine's own in tests). */
  loadState(state) {
    this.loadPublic(state);
    this.setHand(0, state.hands[0]);
    this.setHand(1, state.hands[1]);
    this.pos = 0;
    this.len = state.draw.length;
    for (let i = 0; i < state.draw.length; i++) this.draw[i] = num(state.draw[i]);
    this.zs = Math.max(0, state.params.topCards - (DRAW_PILE_SIZE - state.draw.length));
    return this;
  }

  copyFrom(w) {
    for (let p = 0; p < 2; p++) {
      this.hand[p].set(w.hand[p]);
      this.handLen[p] = w.handLen[p];
      this.pile[p].set(w.pile[p]);
      this.pileN[p] = w.pileN[p];
      this.sc[p] = w.sc[p];
      this.clear[p] = w.clear[p];
      this.out[p] = w.out[p];
    }
    this.table.set(w.table);
    this.tableN = w.tableN;
    this.pileSign.set(w.pileSign);
    this.draw.set(w.draw);
    this.pos = w.pos;
    this.len = w.len;
    this.zs = w.zs;
    this.scribes = w.scribes;
    this.toAct = w.toAct;
    this.over = w.over;
    return this;
  }

  addCard(p, c) {
    const h = this.hand[p];
    let i = this.handLen[p]++;
    while (i > 0 && h[i - 1] > c) { h[i] = h[i - 1]; i--; }
    h[i] = c;
  }

  removeCard(p, c) {
    const h = this.hand[p];
    const n = this.handLen[p];
    let i = 0;
    while (i < n && h[i] !== c) i++;
    for (; i < n - 1; i++) h[i] = h[i + 1];
    this.handLen[p] = n - 1;
  }

  /** The player to act plays card c, takes its match if there is one, and draws. */
  play(c) {
    const p = this.toAct;
    this.removeCard(p, c);
    const s = SIGN[c];
    const t = this.table[s];
    if (t < 0) {
      this.table[s] = c;
      this.tableN++;
    } else {
      this.table[s] = -1;
      this.tableN--;
      count(this.pile[p], c, 1);
      count(this.pile[p], t, 1);
      this.pileN[p] += 2;
      this.pileSign[s] += 2;
      this.sc[p] = scoreCounts(this.pile[p]);
      if (this.tableN === 0) this.clear[p]++;
    }
    for (;;) {
      if (this.pos >= this.len) throw new Error('The draw pile ran out before the third Scribe');
      const d = this.draw[this.pos++];
      if (d !== SCRIBE_N) { this.addCard(p, d); break; }
      if (++this.scribes >= CONSTANTS.SCRIBES) {
        // the last Scribe: the drawer scores nothing, the other keeps what they have
        const q = 1 - p;
        this.out[p] = 0;
        if (this.out[q] < 0) this.out[q] = this.sc[q];
        this.over = true;
        return;
      }
    }
    if (this.out[1 - p] < 0) this.toAct = 1 - p;
  }

  /** The player to act quits with what their pile is worth. */
  quit() {
    const p = this.toAct;
    this.out[p] = this.sc[p];
    if (this.out[1 - p] >= 0) this.over = true;
    else this.toAct = 1 - p;
  }
}
