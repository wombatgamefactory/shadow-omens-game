// medium.js - Medium bot: a rule-of-thumb player that builds its own sets, blocks, lays baits and knows when to leave.
//
// It is a decision-for-decision port of the design simulator's heuristic player: the same card values, the same
// weights, the same quitting table (quit-table.js) and the same order of looking at the cards. tests/bots.mjs
// replays recorded decisions and demands the same choice, so change nothing here without new recordings.
//
// The same code plays both seats inside the Hard bot's search. It only ever reads the hand of the player deciding,
// the table, the piles and the counts that everyone can see, even when the world it is given holds everything.

import { CONSTANTS, CARD_COUNT, legalActionsFromView, rngInt } from '../engine/index.js';
import { World, SIGN, OBJ, SEA, TRIO, OMEN, GROUPS, count, scoreCounts, idOf } from './model.js';
import { QUIT_BITS } from './quit-table.js';

/** The card chooser's weights, as fitted in the design simulator. */
export const WEIGHTS = Object.freeze({
  now: 1.0634, // points scored at once
  t1: 0.2223, // the first card of a season-and-object trio
  t2: 0.3605, // the second
  h1: 0.6758, // the next step up in an omen, from none
  h2: 0.3702, // from one
  ob: 0.9578, // the season and object counts
  blk: 6.5424, // weight on what the rival would gain
  lv: 0.5647, // dislike of leaving a useful card
  kp: 0.5971, // baiting, by the chance of getting it back
  clr: 1.3043, // a Clear Sky
  one: 6.5992, // dislike of leaving one card on the table
  hor: 4.645, // turns left at which hopes start to fade
  rk: 1, // 1 to weigh a risk by the chance the rival holds that sign
  same: 1, // interest in season and object counts
  trio: 1, // in trios
  omen: 1, // in omens
});

const W = WEIGHTS;
const SAME_PT = 1; // a season or object scores one point for each card from the fifth
const NOISE = 1e-6; // ties between cards are broken by this times a whole number from 0 to 999

const omenValue = (k) => (k < 2 ? 0 : k === 2 ? CONSTANTS.OMEN_PAIR : CONSTANTS.OMEN_ALL);

/**
 * How much a player with pile `own` gains by adding card a (and b, a higher card of the same sign, or -1).
 * f: 0 to 1, how much of the hand is left. Cards of one sign never share a season, object or omen.
 */
function gain(a, b, own, riv, f) {
  let now = 0;
  let pot = 0;
  const same = W.same > 0;
  let best = 0;
  let nb = 0;
  if (same) {
    for (let g = 0; g < 8; g++) if (own[g] > best) best = own[g];
    nb = best;
  }
  for (let c = a; c >= 0; c = c === a ? b : -1) {
    if (same) {
      const x = own[OBJ[c]];
      const y = own[SEA[c]];
      nb = Math.max(nb, x + 1, y + 1);
      pot += W.same * W.ob * SAME_PT * (2 * x + 2 * y + 2) * 0.1;
    }
    if (W.trio > 0) {
      const t = TRIO[c];
      const k = own[t];
      if (k === 2) now += CONSTANTS.TRIO * W.trio;
      else if (riv[t] === 0) pot += CONSTANTS.TRIO * W.trio * (k === 0 ? W.t1 : W.t2);
    }
    const h = OMEN[c];
    if (h >= 0 && W.omen > 0) {
      const k = own[h];
      const s1 = k >= 1 ? omenValue(k + 1) : 0;
      now += (s1 - omenValue(k)) * W.omen;
      if (k + 1 < 3 - riv[h]) pot += W.omen * (k === 0 ? W.h1 : W.h2) * (omenValue(k + 2) - s1);
    }
  }
  if (same) now += W.same * SAME_PT * (Math.max(0, nb - CONSTANTS.SAME_FROM + 1) - Math.max(0, best - CONSTANTS.SAME_FROM + 1));
  return now * W.now + pot * f;
}

/** Chance that the rival, holding rn of the nun cards p can't see, has at least one of star sign s. */
function held(w, p, s, rn, nun) {
  let seen = w.pileSign[s] + (w.table[s] >= 0 ? 1 : 0);
  const hand = w.hand[p];
  for (let i = 0; i < w.handLen[p]; i++) if (SIGN[hand[i]] === s) seen++;
  const u = 4 - seen;
  if (u <= 0 || rn <= 0) return 0;
  let q = 1;
  for (let i = 0; i < u; i++) q *= Math.max(0, nun - rn - i) / Math.max(1, nun - i);
  return 1 - q;
}

/** About how many more turns each player still in will get, if nobody quits. */
export function turnsAhead(w) {
  const n = w.len - Math.max(w.pos, w.zs);
  const s = CONSTANTS.SCRIBES - w.scribes;
  const cards = Math.max(0, w.zs - w.pos) + (s * (n + 1)) / (s + 1) - s;
  const both = w.out[0] < 0 && w.out[1] < 0;
  return 1 + (both ? cards / 2 : cards);
}

/** What card c is worth to player p, who holds it. */
export function cardValue(w, p, c, f, nun) {
  const q = 1 - p;
  const hand = w.hand[p];
  const own = w.pile[p];
  const riv = w.pile[q];
  const alone = w.out[q] >= 0;
  const rn = w.handLen[q];
  const s = SIGN[c];
  const take = w.table[s];
  const rk = W.rk;
  const risk = alone ? 0 : 1 - rk + rk * held(w, p, s, rn, nun);
  const blk = alone ? 0 : W.blk;
  const one = alone ? 0 : W.one;
  const clearPts = CONSTANTS.CLEAR_SKY * W.now;
  if (take < 0) {
    let v = -W.lv * risk * (gain(c, -1, own, riv, f) + blk * gain(c, -1, riv, own, f));
    let mate = -1; // the lowest other card of this sign in hand
    for (let i = 0; i < w.handLen[p]; i++) {
      if (hand[i] !== c && SIGN[hand[i]] === s) { mate = hand[i]; break; }
    }
    if (mate >= 0 && W.kp > 0) v += W.kp * (1 - risk) * gain(Math.min(c, mate), Math.max(c, mate), own, riv, f);
    if (w.tableN === 0) v -= one * clearPts * risk;
    return v;
  }
  let v = gain(Math.min(c, take), Math.max(c, take), own, riv, f);
  if (blk > 0) v += blk * risk * gain(take, -1, riv, own, f);
  const rest = w.tableN - 1;
  if (rest === 0) v += W.clr * clearPts;
  else if (rest === 1 && one > 0) {
    let last = 0;
    while (last === s || w.table[last] < 0) last++;
    v -= one * clearPts * held(w, p, last, rn, nun);
  }
  return v;
}

/** The numbers cardValue needs that are the same for every card of a turn. */
export function turnNumbers(w, p) {
  return {
    f: Math.min(1, turnsAhead(w) / W.hor),
    nun: CARD_COUNT - (w.handLen[p] + w.tableN + w.pileN[0] + w.pileN[1]),
  };
}

/** The card p plays. `noise()` gives a whole number from 0 to 999, once for each card, lowest card first. */
export function chooseCard(w, p, noise) {
  const { f, nun } = turnNumbers(w, p);
  let bv = -1e18;
  let bc = -1;
  const hand = w.hand[p];
  for (let i = 0; i < w.handLen[p]; i++) {
    const c = hand[i];
    const v = cardValue(w, p, c, f, nun) + noise() * NOISE;
    if (v > bv) { bv = v; bc = c; }
  }
  return bc;
}

// ---------- quitting ----------

/** 0 to 2: how much this pile could gain from one more card that is still free. */
function near(own, riv) {
  let v = 0;
  let best = 0;
  for (let g = 0; g < 8; g++) if (own[g] > best) best = own[g];
  if (best >= CONSTANTS.SAME_FROM - 1) v += SAME_PT;
  for (let g = 8; g < 24; g++) if (riv[g] === 0 && own[g] === 2) v += CONSTANTS.TRIO;
  for (let g = 24; g < GROUPS; g++) {
    const k = own[g];
    if (k && k + riv[g] < 3) v += omenValue(k + 1) - omenValue(k);
  }
  return v <= 2 ? 0 : v <= 7 ? 1 : 2;
}

/** The most points p can add this very turn. */
function hot(w, p) {
  let best = 0;
  const own = w.pile[p];
  for (let i = 0; i < w.handLen[p]; i++) {
    const c = w.hand[p][i];
    const t = w.table[SIGN[c]];
    if (t < 0) continue;
    count(own, c, 1);
    count(own, t, 1);
    best = Math.max(best, scoreCounts(own) - w.sc[p]);
    count(own, c, -1);
    count(own, t, -1);
  }
  return best;
}

/**
 * The situation as the quitting table sees it, as one index: how close the last Scribe is (13), my score (13), what I
 * could score this turn (3), my near misses (3), the rival (4: gone, on 0, behind, level or ahead).
 */
export function quitKey(w, p) {
  const q = 1 - p;
  const n = w.len - w.pos;
  const s = CONSTANTS.SCRIBES - w.scribes;
  let d;
  if (s === 1) d = n <= 5 ? n - 1 : n <= 7 ? 5 : n <= 10 ? 6 : 7;
  else if (s === 2) d = n <= 3 ? 8 : n <= 6 ? 9 : n <= 10 ? 10 : 11;
  else d = 12;
  const sc = w.sc[p];
  const h = hot(w, p);
  const r = w.out[q] >= 0 ? 0 : w.sc[q] === 0 ? 1 : w.sc[q] < sc ? 2 : 3;
  return (((d * 13 + Math.min(sc, 12)) * 3 + (h === 0 ? 0 : h < 3 ? 1 : 2)) * 3 + near(w.pile[p], w.pile[q])) * 4 + r;
}

const tables = {};
/** The quitting table for a Scribes setting: one byte for each situation, 1 = quit. */
export function quitTable(scribes) {
  const name = QUIT_BITS[scribes] ? scribes : 'half';
  if (!tables[name]) {
    const hex = QUIT_BITS[name];
    const t = new Uint8Array(hex.length * 4);
    for (let i = 0; i < hex.length; i++) {
      const v = parseInt(hex[i], 16);
      for (let b = 0; b < 4; b++) t[i * 4 + b] = (v >> (3 - b)) & 1;
    }
    tables[name] = t;
  }
  return tables[name];
}

/**
 * Does p quit at the start of this turn?
 * lead: how far p is ahead in the game before this hand's piles, Clear Sky cards included.
 * last: this is the last hand of the game. table: from quitTable().
 */
export function quits(w, p, lead, last, table) {
  const sc = w.sc[p];
  if (sc === 0) return false;
  if (w.pos < w.zs) return false; // no Scribe can come yet
  const q = 1 - p;
  const rsc = w.out[q] >= 0 ? w.out[q] : w.sc[q];
  if (last) {
    const now = lead + sc - rsc;
    if (now < 0) return false; // quitting would lose the game
    if (now > 0 && w.out[q] >= 0) return true; // quitting wins it
  }
  return table[quitKey(w, p)] === 1;
}

/** Seat p's lead in the game from the banked hands and Clear Sky cards of a view or state. */
export const gameLead = (v, p) => v.totals[p] - v.totals[1 - p] + CONSTANTS.CLEAR_SKY * (v.clearSky[p] - v.clearSky[1 - p]);

export const isLastHand = (v) => v.handNo === v.params.hands - 1;

const world = new World(); // reused; loaded afresh from the view for every decision

/** Medium's move from a view. `noise()` as for chooseCard(); it is not called when Medium quits. */
export function mediumAction(view, noise) {
  if (!legalActionsFromView(view).length) throw new Error('It is not this seat\'s turn');
  const p = view.seat;
  world.loadView(view);
  if (quits(world, p, gameLead(view, p), isLastHand(view), quitTable(view.rules.SCRIBES))) return { type: 'quit' };
  return { type: 'play', card: idOf(chooseCard(world, p, noise)) };
}

export const mediumBot = {
  id: 'medium',
  label: 'Medium',
  chooseAction(view, rng) {
    return mediumAction(view, () => rngInt(rng, 1000));
  },
};
