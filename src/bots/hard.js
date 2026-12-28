// hard.js - Hard bot: deals the cards it cannot see at random, many times over, tries every card in hand and
// quitting, plays each hand out with Medium on both sides, and keeps Medium's own choice unless another one does
// better by a clear margin (HARD_SURE standard errors on the same deals).
//
// It reads only its view, so nothing hidden can sway it. The deals come from the engine's determinise(); the play-outs
// run on the compact World of model.js. What is compared is the chance of winning the game, not the hand's points.

import { CONSTANTS, determinise, legalActionsFromView, forkRng, rngInt } from '../engine/index.js';
import { World, num, idOf } from './model.js';
import { chooseCard, quits, quitTable, gameLead, isLastHand } from './medium.js';
import { HAND_MARGINS } from './quit-table.js';

/** Deals looked at per decision: half of this for every option, this many more for the best three, twice this for the best two. */
export const HARD_ROLLS = 400;
/** Medium's choice is left only for one that beats it by more than this many standard errors. */
export const HARD_SURE = 1.5;
/** With a time budget, never answer on fewer deals than this. */
export const HARD_MIN_WORLDS = 30;

const QUIT = -1;
const LEAD_SPAN = 200; // the win table covers leads from -200 to 200

// ---------- the chance of winning the game, by the lead after a hand ----------

const winTables = new Map();

/**
 * table[h][lead + 200]: the chance that the game's starter wins (a shared win is half) if he leads by `lead` after
 * hand h and the rest is even play. Worked out from how far apart one hand usually leaves two Medium players.
 */
export function winTable(scribes, hands) {
  const margins = HAND_MARGINS[scribes] || HAND_MARGINS.half;
  const key = `${scribes}:${hands}`;
  if (winTables.has(key)) return winTables.get(key);
  const total = margins.reduce((s, m) => s + m[1], 0);
  const size = 2 * LEAD_SPAN + 1;
  const out = Array.from({ length: hands }, () => new Float64Array(size));
  for (let i = 0; i < size; i++) out[hands - 1][i] = finalValue(i - LEAD_SPAN);
  for (let h = hands - 2; h >= 0; h--) {
    const sign = (h + 1) % 2 === 0 ? 1 : -1; // who starts the next hand
    for (let i = 0; i < size; i++) {
      let v = 0;
      for (const [d, n] of margins) v += (n / total) * out[h + 1][Math.max(0, Math.min(size - 1, i + sign * d))];
      out[h][i] = v;
    }
  }
  winTables.set(key, out);
  return out;
}

/** After the last hand: won, shared or lost, with a tiny pull towards points so a settled game is still played sensibly. */
const finalValue = (lead) => (lead > 0 ? 1 : lead === 0 ? 0.5 : 0) + lead * 1e-6;

/** The chance seat `me` wins, leading by `lead` once the hand in `view` is over. */
function winChance(view, me, lead) {
  if (isLastHand(view)) return finalValue(lead);
  const row = winTable(view.rules.SCRIBES, view.params.hands)[view.handNo];
  const at = (x) => row[Math.max(0, Math.min(row.length - 1, x + LEAD_SPAN))];
  return me === view.firstDealer ? at(lead) : 1 - at(-lead);
}

// ---------- the search ----------

/** Plays a world to the end of its hand with Medium in both seats. lead0[p]: p's game lead without this hand's Clear Sky. */
function playOut(w, lead0, last, table, noise) {
  while (!w.over) {
    const p = w.toAct;
    const lead = lead0[p] + CONSTANTS.CLEAR_SKY * (w.clear[p] - w.clear[1 - p]);
    if (quits(w, p, lead, last, table)) w.quit();
    else w.play(chooseCard(w, p, noise));
  }
}

const apply = (w, option) => { if (option === QUIT) w.quit(); else w.play(option); };

/**
 * @param {object} view  viewFor() of the seat to act
 * @param {{s:number}} rng  the bot's stream; advanced once, whatever the search does
 * @param {{rolls?: number, expired?: () => boolean}} [opts]
 * @returns {{ action: object, options: {action:object, mean:number, se:number, deals:number}[], deals:number, playOuts:number }}
 *   options[0] is Medium's choice; mean and se are of the gain in winning chance over it.
 */
export function searchAction(view, rng, { rolls = HARD_ROLLS, expired = () => false } = {}) {
  const legal = legalActionsFromView(view);
  if (!legal.length) throw new Error('It is not this seat\'s turn');
  const me = view.seat;
  const search = forkRng(rng);
  const table = quitTable(view.rules.SCRIBES);
  const last = isLastHand(view);
  const lead = gameLead(view, me);
  const root = new World().loadView(view);

  // Medium's choice goes first. Quitting with nothing caught is never looked at.
  const options = [...view.hand].map(num).sort((a, b) => a - b);
  if (root.sc[me] > 0) options.push(QUIT);
  const usual = quits(root, me, lead, last, table) ? QUIT : chooseCard(root, me, () => rngInt(search, 1000));
  const at = options.indexOf(usual);
  [options[at], options[0]] = [options[0], options[at]];

  const n = options.length;
  const total = new Float64Array(n); // sum over deals of (value of the option - value of Medium's choice)
  const squares = new Float64Array(n);
  const deals = new Array(n).fill(0);
  let worlds = 0;
  let playOuts = 0;

  if (n > 1) {
    // what determinise needs, without the history it would only copy
    const slim = { ...view, takes: [], handLog: [], result: null };
    const lead0 = [0, 0];
    for (const p of [0, 1]) lead0[p] = gameLead(view, p) - CONSTANTS.CLEAR_SKY * (view.handClearSky[p] - view.handClearSky[1 - p]);
    const dealt = new World();
    const trial = new World();
    const noiseRng = { s: 0 };
    const noise = () => rngInt(noiseRng, 1000);

    /** Deals `count` more worlds and plays each of the options in `list` out in every one. */
    const look = (list, count) => {
      for (let k = 0; k < count; k++) {
        if (worlds >= HARD_MIN_WORLDS && expired()) return false;
        dealt.loadState(determinise(slim, search));
        worlds++;
        const noiseSeed = (rngInt(search, 0x7fffffff)) | 0;
        let base = 0;
        for (const i of list) {
          trial.copyFrom(dealt);
          noiseRng.s = noiseSeed; // the same luck in ties for every option
          apply(trial, options[i]);
          playOut(trial, lead0, last, table, noise);
          playOuts++;
          const mine = trial.out[me] + CONSTANTS.CLEAR_SKY * trial.clear[me];
          const theirs = trial.out[1 - me] + CONSTANTS.CLEAR_SKY * trial.clear[1 - me];
          const value = winChance(view, me, lead0[me] + mine - theirs);
          if (i === 0) base = value;
          total[i] += value - base;
          squares[i] += (value - base) ** 2;
          deals[i]++;
        }
      }
      return true;
    };

    /** Medium's choice and the best (keep - 1) of the others still in the running. */
    const best = (keep) => {
      const list = [0];
      while (list.length < Math.min(keep, n)) {
        let b = -1;
        for (let i = 0; i < n; i++) {
          if (!list.includes(i) && deals[i] === deals[0] && (b < 0 || total[i] > total[b])) b = i;
        }
        if (b < 0) break;
        list.push(b);
      }
      return list;
    };

    if (look(options.map((_, i) => i), Math.max(1, Math.floor(rolls / 2)))) {
      if (look(best(3), rolls)) look(best(2), 2 * rolls);
    }
  }

  let choice = 0;
  let margin = 0;
  const report = options.map((option, i) => {
    const mean = deals[i] ? total[i] / deals[i] : 0;
    const se = deals[i] ? Math.sqrt(Math.max(0, squares[i] / deals[i] - mean * mean) / deals[i]) : 0;
    if (i > 0 && deals[i] === deals[0] && mean - HARD_SURE * se > margin) { choice = i; margin = mean - HARD_SURE * se; }
    return { action: option === QUIT ? { type: 'quit' } : { type: 'play', card: idOf(option) }, mean, se, deals: deals[i] };
  });
  return { action: { ...report[choice].action }, options: report, deals: worlds, playOuts };
}

export const hardBot = {
  id: 'hard',
  label: 'Hard',
  fallback: 'medium', // the main thread answers with this level when the Worker is unavailable
  chooseAction(view, rng, ctx) {
    return searchAction(view, rng, ctx && ctx.expired ? { expired: ctx.expired } : {}).action;
  },
};
