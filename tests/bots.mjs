// bots.mjs - the three bots.
//
// 1. Registry.  2. Medium makes the recorded choice of the design simulator at every recorded turn.
// 3. The bots' compact copy of the rules (src/bots/model.js) against the engine on random positions.
// 4. Hard: nothing hidden can sway it, it repeats itself from the same rng, it keeps to a time budget.
// 5. Whole games: every move legal, no view changed.  6. The levels are in order.  7. Time per move.
//
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. About a minute; `--full` plays much longer matches.
// Every game is seeded, so the match results are the same on every run of the same code.

import { readFileSync } from 'node:fs';
import { suite } from './lib.mjs';
import {
  startGame, applyAction, viewFor, legalActionsFromView, getActionBlockReason, scorePile, determinise,
  cloneState, makeRng, deriveSeed, shuffle, rngInt, fullDeck, SCRIBE, CONSTANTS,
} from '../src/engine/index.js';
import { getBot, botLevels } from '../src/bots/index.js';
import { World, GROUPS, num, idOf, count, scoreCounts } from '../src/bots/model.js';
import { WEIGHTS, mediumAction, turnNumbers, cardValue, chooseCard, quitKey, quits, quitTable, gameLead, isLastHand } from '../src/bots/medium.js';
import { searchAction, winTable, HARD_ROLLS, HARD_MIN_WORLDS } from '../src/bots/hard.js';

const { check, done } = suite('bots');
const FULL = process.argv.includes('--full');
const J = JSON.stringify;
const VARIANT_RULES = [{}, { SCRIBES: 'third' }];

// ---------- 1. registry ----------
{
  const offered = botLevels().filter((l) => l.offered).map((l) => l.id);
  check('registry: easy, medium and hard are offered', J(offered) === J(['easy', 'medium', 'hard']), J(offered));
  check('registry: hard falls back to medium when there is no Worker', getBot('hard').fallback === 'medium');
}

// ---------- 2. Medium against the recorded decisions of the design simulator ----------
{
  const data = JSON.parse(readFileSync(new URL('fixtures/bot-decisions.json', import.meta.url), 'utf8'));
  check('medium: its weights are the ones the decisions were recorded with', Object.entries(data.weights)
    .every(([k, v]) => WEIGHTS[{ k_same: 'same', k_trio: 'trio', k_omen: 'omen' }[k] || k] === v));

  for (const set of data.sets) {
    const rules = set.rules === 'third' ? { SCRIBES: 'third' } : {};
    const bad = { values: 0, key: 0, quit: 0, card: 0, action: 0, finals: 0 };
    const seen = { decisions: 0, quit: 0, quitLastHand: 0, rivalGone: 0, lay: 0, take: 0, emptyTable: 0, bait: 0 };
    set.games.forEach((game, gi) => {
      const deals = game.hands.map((h) => ({ table: h.table.map(String), hands: h.hands.map((x) => x.map(String)), draw: h.draw.map(String) }));
      const state = startGame({ seed: gi, players: 2, rules, firstDealer: game.hands[0].starter, deals }).state;
      for (const hand of game.hands) {
        for (const [action, quit, card, key, noise, values] of hand.turns) {
          const p = state.toAct;
          const view = viewFor(state, p);
          view.hand.reverse(); // the order the cards arrived in must not matter
          const w = new World().loadView(view);
          const { f, nun } = turnNumbers(w, p);
          for (let i = 0; i < values.length; i++) if (cardValue(w, p, w.hand[p][i], f, nun) !== values[i]) bad.values++;
          if (quitKey(w, p) !== key) bad.key++;
          const leaves = quits(w, p, gameLead(view, p), isLastHand(view), quitTable(view.rules.SCRIBES));
          if (leaves !== (quit === 1)) bad.quit++;
          let k = 0;
          if (chooseCard(w, p, () => noise[k++]) !== card - 1) bad.card++;
          k = 0;
          const got = mediumAction(view, () => noise[k++]);
          if (J(got) !== J(quit ? { type: 'quit' } : { type: 'play', card: String(card) })) bad.action++;

          seen.decisions++;
          if (quit) seen.quit++;
          if (quit && isLastHand(view)) seen.quitLastHand++;
          if (view.quit[1 - p]) seen.rivalGone++;
          if (!view.table.length) seen.emptyTable++;
          const c = card - 1;
          const match = w.table.some((t) => t >= 0 && Math.floor(t / 4) === Math.floor(c / 4));
          if (match) seen.take++; else {
            seen.lay++;
            if (view.hand.some((id) => Number(id) !== card && Math.floor((id - 1) / 4) === Math.floor(c / 4))) seen.bait++;
          }
          applyAction(state, action === 'q' ? { type: 'quit' } : { type: 'play', card: String(action) }, { silent: true });
        }
      }
      if (J(state.result && state.result.finals) !== J(game.finals)) bad.finals++;
    });
    const n = seen.decisions;
    check(`medium (${set.rules}): the value of every card is the simulator's, to the last bit (${n} turns)`, bad.values === 0, `${bad.values} differ`);
    check(`medium (${set.rules}): the same quitting situation and the same quit or play`, bad.key === 0 && bad.quit === 0, `${bad.key} keys, ${bad.quit} quits differ`);
    check(`medium (${set.rules}): the same card`, bad.card === 0 && bad.action === 0, `${bad.card} cards, ${bad.action} actions differ`);
    check(`medium (${set.rules}): the recorded games replay to the same totals`, bad.finals === 0, `${bad.finals} games`);
    check(`medium (${set.rules}): the recordings reach quits, last-hand quits, lone turns, takes, lays, bare tables and pairs`,
      Object.values(seen).every((v) => v >= 10), J(seen));

    const table = winTable(set.rules === 'third' ? 'third' : 'half', 4);
    const off = set.winTable.some((row, h) => row.some((v, i) => Math.abs(table[h][-40 + 4 * i + 200] - v) > 1e-9));
    check(`hard (${set.rules}): its chance of winning by lead is the simulator's`, !off);
  }

  const state = startGame({ seed: 'm', players: 2 }).state;
  const view = viewFor(state, state.toAct);
  const a = { s: 11 };
  const b = { s: 11 };
  check('medium: the bot is mediumAction() with noise from its rng',
    J(getBot('medium').chooseAction(view, a)) === J(mediumAction(view, () => rngInt(b, 1000))) && a.s === b.s);
}

// ---------- 3. the compact copy of the rules against the engine ----------
{
  // any list of cards scores the same
  const rng = makeRng('score');
  let bad = 0;
  const tally = new Uint8Array(GROUPS);
  for (let i = 0; i < 20000; i++) {
    const cards = shuffle(rng, fullDeck()).slice(0, rngInt(rng, 33));
    tally.fill(0);
    for (const id of cards) count(tally, num(id), 1);
    if (scoreCounts(tally) !== scorePile(cards).total) bad++;
  }
  check('model: 20,000 random piles score what the engine scores', bad === 0, `${bad}`);

  const ids = (arr) => [...arr].map(idOf).sort();
  const sameWorld = (w, state, handLive) => {
    const sorted = (x) => J([...x].sort());
    for (const p of [0, 1]) {
      if (handLive && sorted(ids(w.hand[p].slice(0, w.handLen[p]))) !== sorted(state.hands[p])) return `hand ${p}`;
      if (w.pileN[p] !== state.piles[p].length) return `pile ${p} size`;
      if (w.sc[p] !== scorePile(state.piles[p]).total) return `score ${p}`;
      if (w.clear[p] !== state.handClearSky[p]) return `clear sky ${p}`;
      if ((w.out[p] >= 0) !== state.quit[p]) return `quit ${p}`;
    }
    if (sorted(ids([...w.table].filter((c) => c >= 0))) !== sorted(state.table)) return 'table';
    if (w.scribes !== state.scribes) return 'Scribes';
    if (w.toAct !== state.toAct) return 'to act';
    if (J([...w.draw.slice(w.pos, w.len)].map(idOf)) !== J(state.draw)) return 'draw pile';
    return '';
  };

  let turns = 0;
  let hands = 0;
  let drawn = 0;
  let problem = '';
  const w = new World();
  for (let g = 0; g < 1500 && !problem; g++) {
    const rules = VARIANT_RULES[g % 2];
    const state = startGame({ seed: deriveSeed('model', g), players: 2, rules }).state;
    const moves = makeRng(deriveSeed('model-moves', g));
    w.loadState(state);
    while (state.phase !== 'over' && !problem) {
      const legal = getBot('easy').chooseAction(viewFor(state, state.toAct), moves);
      // quit less often than Easy does, so hands run long
      const action = legal.type === 'quit' && rngInt(moves, 3) ? { type: 'play', card: state.hands[state.toAct][0] } : legal;
      const hand = state.handNo;
      if (action.type === 'quit') w.quit(); else w.play(num(action.card));
      applyAction(state, action, { silent: true });
      turns++;
      if (state.handNo !== hand) {
        const log = state.handLog[state.handLog.length - 1];
        if (!w.over) problem = `game ${g}: the engine ended the hand and the model did not`;
        else if (J(w.out) !== J(log.scores)) problem = `game ${g}: scores ${J(w.out)} for ${J(log.scores)}`;
        else if (J(w.clear) !== J(log.seats.map((s) => s.clearSky))) problem = `game ${g}: Clear Sky`;
        hands++;
        if (log.drawer !== null) drawn++;
        if (state.phase !== 'over') w.loadState(state);
      } else if (w.over) problem = `game ${g}: the model ended the hand and the engine did not`;
      else {
        const at = sameWorld(w, state, true);
        if (at) problem = `game ${g} hand ${hand}: ${at}`;
      }
    }
  }
  check(`model: ${turns} random turns, ${hands} hands (${drawn} ended by the third Scribe), both variants, as the engine`, problem === '' && drawn > 1000 && hands - drawn > 500, problem);

  // loading a view and loading a dealt world agree on everything public, and on where the Scribes can be
  let diff = 0;
  let n = 0;
  for (let g = 0; g < 200; g++) {
    const state = startGame({ seed: deriveSeed('load', g), players: 2, rules: VARIANT_RULES[g % 2] }).state;
    const moves = makeRng(deriveSeed('load-moves', g));
    for (let t = 0; t < g % 25 && state.phase !== 'over'; t++) applyAction(state, { type: 'play', card: state.hands[state.toAct][rngInt(moves, 5)] }, { silent: true });
    if (state.phase === 'over') continue;
    const view = viewFor(state, state.toAct);
    const a = new World().loadView(view);
    const b = new World().loadState(determinise(view, moves));
    n++;
    for (const k of ['tableN', 'len', 'zs', 'scribes', 'toAct']) if (a[k] !== b[k]) diff++;
    for (const k of ['pileN', 'sc', 'clear', 'out', 'handLen']) if (J(a[k]) !== J(b[k])) diff++;
    for (let i = a.zs; i < b.zs; i++) diff++;
    for (let i = 0; i < b.zs; i++) if (b.draw[i] === num(SCRIBE)) diff++;
  }
  check(`model: a view and the worlds dealt from it agree, and no Scribe is dealt where it cannot be (${n} positions)`, diff === 0 && n > 100, `${diff}`);
}

// ---------- 4. Hard ----------

/** A copy of the state with everything the seat to act cannot see dealt differently. */
function swapHidden(state, rng) {
  const out = cloneState(state);
  const rival = 1 - state.toAct;
  const hidden = shuffle(rng, [...state.hands[rival], ...state.draw.filter((c) => c !== SCRIBE)]);
  const draw = shuffle(rng, [...hidden.splice(state.hands[rival].length), ...state.draw.filter((c) => c === SCRIBE)]);
  out.hands[rival] = hidden;
  out.draw = draw; // the Scribes anywhere at all: a view cannot tell
  out.rng = { s: 12345 };
  out.seed = 'another';
  return out;
}

/** Positions from games between Mediums, one every `every` turns. */
function positions(wanted, every, tag) {
  const out = [];
  for (let g = 0; out.length < wanted; g++) {
    const state = startGame({ seed: deriveSeed(tag, g), players: 2, rules: VARIANT_RULES[g % 2] }).state;
    const rng = makeRng(deriveSeed(tag, 'bot', g));
    for (let t = 0; state.phase !== 'over' && out.length < wanted; t++) {
      if (t % every === g % every) out.push(cloneState(state));
      applyAction(state, getBot('medium').chooseAction(viewFor(state, state.toAct), rng), { silent: true });
    }
  }
  return out;
}

{
  const rng = makeRng('swap');
  const list = positions(120, 5, 'hard');
  let views = 0;
  let changed = 0;
  let moved = 0;
  let left = 0;
  let zeroQuit = 0;
  list.forEach((state, i) => {
    const other = swapHidden(state, rng);
    const view = viewFor(state, state.toAct);
    const swapped = viewFor(other, other.toAct);
    if (J(view) !== J(swapped)) views++;
    if (J(state.hands[1 - state.toAct]) !== J(other.hands[1 - state.toAct])) moved++;
    const opts = i < 3 ? {} : { rolls: 40 }; // a few at the full budget
    const a = searchAction(view, { s: i }, opts);
    const b = searchAction(swapped, { s: i }, opts);
    if (J(a) !== J(b)) changed++;
    if (J(a.action) !== J(a.options[0].action)) left++;
    if (scorePile(view.piles[view.seat]).total === 0 && a.options.some((o) => o.action.type === 'quit')) zeroQuit++;
  });
  check(`hard: swapping the rival's hand and the deck changes nothing it sees or does (${list.length} positions, ${moved} with another rival hand)`, views === 0 && changed === 0 && moved > 100, `${views} views, ${changed} searches changed`);
  check('hard: it sometimes leaves Medium\'s choice, and mostly keeps it', left > 0 && left < list.length / 2, `${left} of ${list.length}`);
  check('hard: quitting with nothing caught is never looked at', zeroQuit === 0, `${zeroQuit}`);

  const state = list[3];
  const view = viewFor(state, state.toAct);
  const before = J(view);
  const r1 = { s: 3 };
  const r2 = { s: 3 };
  const r3 = { s: 3 };
  const a = searchAction(view, r1);
  const b = searchAction(view, r2);
  searchAction(view, r3, { rolls: 10 });
  check('hard: the same view and rng give the same search, and the view is not changed', J(a) === J(b) && J(view) === before);
  check('hard: the rng moves on by the same step whatever the size of the search', r1.s !== 3 && r1.s === r2.s && r1.s === r3.s);
  check(`hard: a full search deals ${HARD_ROLLS / 2}, ${HARD_ROLLS} and ${2 * HARD_ROLLS} times for all, three and two options`,
    a.deals === 3.5 * HARD_ROLLS && a.options[0].deals === a.deals && Math.min(...a.options.map((o) => o.deals)) === HARD_ROLLS / 2, `${a.deals}`);
  const short = searchAction(view, { s: 3 }, { expired: () => true });
  check(`hard: with its time spent it answers from ${HARD_MIN_WORLDS} deals`, short.deals === HARD_MIN_WORLDS && legalActionsFromView(view).some((x) => J(x) === J(short.action)), `${short.deals}`);
  const viaBot = getBot('hard').chooseAction(view, { s: 3 }, { expired: () => true });
  check('hard: the bot passes the time budget on to the search', J(viaBot) === J(short.action));
}

// quitting on the last hand: take a win, never throw the game away
{
  // a real position: last hand, rival gone, a Scribe may come, I have points and can add at least two this turn
  let found = null;
  for (let g = 0; !found && g < 3000; g++) {
    const state = startGame({ seed: deriveSeed('late', g), players: 2 }).state;
    const rng = makeRng(deriveSeed('late-bot', g));
    while (state.phase !== 'over' && !found) {
      const p = state.toAct;
      const mine = scorePile(state.piles[p]).total;
      if (state.handNo === 3 && state.quit[1 - p] && mine > 0 && state.draw.length <= 18) {
        const adds = Math.max(...state.hands[p].map((id) => {
          const t = state.table.find((c) => Math.floor((c - 1) / 4) === Math.floor((id - 1) / 4));
          return t ? scorePile([...state.piles[p], id, t]).total - mine : 0;
        }));
        if (adds >= 2) found = { state: cloneState(state), p, mine };
      }
      applyAction(state, getBot('medium').chooseAction(viewFor(state, state.toAct), rng), { silent: true });
    }
  }
  const { state, p, mine } = found;
  const theirs = scorePile(state.piles[1 - p]).total;
  /** The same position with the banked totals set so that quitting now leaves me `by` points ahead. */
  const late = (by) => {
    const s = cloneState(state);
    s.clearSky = [...s.handClearSky];
    s.totals = [100, 100];
    s.totals[p] += by - (mine - theirs) - 2 * (s.clearSky[p] - s.clearSky[1 - p]);
    return viewFor(s, p);
  };
  const act = (id, view) => getBot(id).chooseAction(view, { s: 1 }).type;
  check('medium and hard: last hand, rival gone and ahead: quit and win', act('medium', late(1)) === 'quit' && act('hard', late(1)) === 'quit');
  check('medium and hard: last hand, behind: play on', act('medium', late(-1)) === 'play' && act('hard', late(-1)) === 'play');
}

// ---------- 5. whole games ----------

/** Seat-swapped pairs of games. Returns the share won by `a` (a shared win counts half), and what went wrong. */
function match(a, b, pairs, tag, rules = {}) {
  let won = 0;
  let illegal = 0;
  let mutated = 0;
  for (let i = 0; i < pairs; i++) {
    for (let seatA = 0; seatA < 2; seatA++) {
      const seed = deriveSeed(tag, i);
      const state = startGame({ seed, players: 2, rules, firstDealer: 0 }).state;
      const rngs = [0, 1].map((x) => makeRng(deriveSeed(seed, 'bot', x, seatA)));
      while (state.phase !== 'over') {
        const seat = state.toAct;
        const view = viewFor(state, seat);
        const before = i < 3 ? J(view) : null;
        const action = (seat === seatA ? a : b)(view, rngs[seat]);
        if (before !== null && J(view) !== before) mutated++;
        if (getActionBlockReason(state, action) !== null || !legalActionsFromView(view).some((x) => J(x) === J(action))) { illegal++; break; }
        applyAction(state, action, { silent: true });
      }
      const r = state.result;
      if (r) won += r.shared ? 0.5 : r.winners[0] === seatA ? 1 : 0;
    }
  }
  return { win: won / (2 * pairs), illegal, mutated };
}

const level = (id) => (view, rng) => getBot(id).chooseAction(view, rng, { expired: () => false });
const search = (rolls) => (view, rng) => searchAction(view, rng, { rolls }).action;
const pct = (x) => `${(100 * x).toFixed(1)}%`;

// ---------- 6. the levels are in order ----------
{
  const sizes = FULL ? { easy: 1000, medium: 500, rolls: HARD_ROLLS } : { easy: 100, medium: 100, rolls: 24 };
  const me = match(level('medium'), level('easy'), sizes.easy, 'order-me');
  check(`strength: Medium beats Easy (${2 * sizes.easy} games)`, me.win > 0.8, pct(me.win));
  const hm = match(search(sizes.rolls), level('medium'), sizes.medium, 'order-hm');
  check(`strength: Hard (${sizes.rolls} rolls here) beats Medium (${2 * sizes.medium} games)`, hm.win > 0.53, pct(hm.win));
  console.log(`  info: Medium won ${pct(me.win)} against Easy; Hard at ${sizes.rolls} rolls won ${pct(hm.win)} against Medium`);
  let illegal = me.illegal + hm.illegal;
  let mutated = me.mutated + hm.mutated;
  for (const rules of VARIANT_RULES) {
    for (const [a, b] of [[level('easy'), level('easy')], [level('medium'), level('medium')], [search(10), level('easy')]]) {
      const r = match(a, b, 10, 'legal', rules);
      illegal += r.illegal;
      mutated += r.mutated;
    }
  }
  check('games: every move of every level is legal in both variants, and no bot changes its view', illegal === 0 && mutated === 0, `${illegal} illegal, ${mutated} changed`);
}

// ---------- 7. time per move at the shipped budget ----------
{
  const times = [];
  const list = positions(FULL ? 300 : 30, 3, 'time');
  list.forEach((state, i) => {
    const view = viewFor(state, state.toAct);
    const t0 = process.hrtime.bigint();
    getBot('hard').chooseAction(view, { s: i }, { expired: () => false });
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  });
  times.sort((x, y) => x - y);
  const at = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
  const text = `median ${at(0.5).toFixed(0)} ms, p95 ${at(0.95).toFixed(0)} ms, worst ${at(1).toFixed(0)} ms over ${times.length} moves`;
  console.log(`  info: a Hard move takes ${text}`);
  check('time: a Hard move with no time budget never passes 2 seconds here', at(1) < 2000, text);
}

check('the constants were left as they were', CONSTANTS.SAME_FROM === 5 && CONSTANTS.TRIO === 5 && CONSTANTS.CLEAR_SKY === 2);
done();
