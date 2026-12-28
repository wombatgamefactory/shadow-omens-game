// actions.js - applyAction (returns events). Mutates `state`; nothing is logged into it.
//
// One action is one turn: play (take or lay, maybe a Clear Sky, then draw with any Scribes) or quit. Nothing is
// ever applied automatically. When a hand ends, the next is dealt (or the game ends) inside the same call (R9.7).
//
// Events, in order (R10.3; `handNo` is the hand, counted from 0):
//   handStart {handNo, starter, table}
//   play {seat, card}; then take {seat, card, taken} or lay {seat, card}
//   clearSky {seat}
//   scribe {seat, count}       one per Scribe drawn
//   draw {seat, card}          the card is for that seat's eyes only
//   quit {seat, total, lines}
//   handEnd {handNo, reason: 'third-scribe'|'both-quit', drawer, seats, scores, totals}
//   gameEnd {...result: totals, finals, handTotals, clearSky, winners, shared, ranking, winningScore, margin ...}

import { CONSTANTS } from './rules.js';
import { SCRIBE, signOf, toCard } from './cards.js';
import { getActionBlockReason } from './legality.js';
import { dealHand } from './state.js';
import { DRAW_PILE_SIZE } from './view.js';
import { scorePile, gameResult } from './scoring.js';

const emit = (events, ev) => { if (events) events.push(ev); };

/**
 * @param {object} state
 * @param {object} action
 * @param {{silent?: boolean}} [opts]  silent: build no events (search and simulation)
 * @returns {object[]} events
 */
export function applyAction(state, action, opts = {}) {
  const reason = getActionBlockReason(state, action);
  if (reason !== null) throw new Error(reason);
  const events = opts.silent ? null : [];
  state.trickNo++;
  if (action.type === 'quit') quit(state, events);
  else play(state, toCard(action.card), events);
  return events || [];
}

/** The seat after `seat`: the other one, unless they have quit (R3.6, R7.3). */
function passTurn(state, seat) {
  const other = 1 - seat;
  state.toAct = state.quit[other] ? seat : other;
}

function play(state, card, events) {
  const seat = state.toAct;
  state.hands[seat] = state.hands[seat].filter((c) => c !== card);
  emit(events, { type: 'play', seat, card });
  const at = state.table.findIndex((c) => signOf(c) === signOf(card));
  if (at < 0) {
    state.table.push(card); // R3.3
    emit(events, { type: 'lay', seat, card });
  } else {
    const taken = state.table.splice(at, 1)[0];
    state.piles[seat].push(card, taken);
    state.takes.push({ seat, card, taken });
    state.measures.tricks++;
    emit(events, { type: 'take', seat, card, taken });
    if (state.table.length === 0) { // R4.1, R4.2
      state.clearSky[seat]++;
      state.handClearSky[seat]++;
      state.measures.clearSkies++;
      emit(events, { type: 'clearSky', seat });
    }
  }
  // R5: draw, setting Scribes aside; the third ends the hand at once.
  for (;;) {
    if (!state.draw.length) throw new Error('The draw pile ran out before the third Scribe'); // R3.8
    const next = state.draw.shift();
    if (next !== SCRIBE) {
      state.hands[seat].push(next); // a hand stays in the order its cards arrive: sorting would set two of a sign side by side
      emit(events, { type: 'draw', seat, card: next });
      break;
    }
    state.scribes++;
    state.scribeAt.push(DRAW_PILE_SIZE - state.draw.length);
    state.measures.scribes++;
    emit(events, { type: 'scribe', seat, count: state.scribes });
    if (state.scribes >= CONSTANTS.SCRIBES) { endHand(state, 'third-scribe', seat, events); return; }
  }
  passTurn(state, seat);
}

function quit(state, events) {
  const seat = state.toAct;
  state.quit[seat] = true;
  state.measures.quits[seat]++;
  const s = scorePile(state.piles[seat]);
  emit(events, { type: 'quit', seat, total: s.total, lines: s.lines });
  if (state.quit[1 - seat]) endHand(state, 'both-quit', null, events); // R7.4
  else state.toAct = 1 - seat;
}

function endHand(state, reason, drawer, events) {
  const seats = [0, 1].map((seat) => {
    const s = scorePile(state.piles[seat]);
    const caught = drawer === seat; // R6.1: only the player who drew him
    return {
      caught, quit: state.quit[seat], lines: s.lines,
      total: caught ? 0 : s.total, lostTotal: caught ? s.total : 0,
      clearSky: state.handClearSky[seat],
    };
  });
  const scores = seats.map((x) => x.total);
  scores.forEach((x, s) => { state.totals[s] += x; });
  if (drawer !== null) state.measures.caught[drawer]++;
  state.measures.hands++;
  state.handLog.push({
    handNo: state.handNo, starter: state.starter, reason, drawer, seats, scores, totals: [...state.totals],
    piles: state.piles.map((p) => [...p]), // public; no hand is ever kept here
    tricks: state.takes, // this hand's takes (the kit counts them)
  });
  emit(events, { type: 'handEnd', handNo: state.handNo, reason, drawer, seats: JSON.parse(JSON.stringify(seats)), scores: [...scores], totals: [...state.totals] });
  state.takes = [];

  if (state.handNo + 1 >= state.params.hands) { // R9.3; the last hand's cards stay in place (CN4)
    state.handNo++;
    state.phase = 'over';
    state.toAct = null;
    state.result = gameResult(state);
    const r = state.result;
    emit(events, { type: 'gameEnd', ...JSON.parse(JSON.stringify(r)) }); // the whole result: the kit's analytics reads it from here
    return;
  }
  state.handNo++;
  dealHand(state, events);
}
