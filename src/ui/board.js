// board.js - the table model and the beats of one action.
//
// The table has twelve places (it never shows a star sign twice, so it can never need more). A card keeps its
// place until it is taken and leaves a gap; a new card goes into the first free place. Places follow only the
// order the cards arrived in: nothing is ever sorted or grouped by what is on a card.
//
// The model holds a hand only for human seats, never the draw pile, and never a card a rival has drawn.

import { signOf, DRAW_PILE_SIZE } from '../engine/index.js';

export const PLACES = 12;
/** The order the places fill in: the middle four of each row of six first, then the ends. */
export const FILL_ORDER = [1, 2, 3, 4, 7, 8, 9, 10, 0, 6, 5, 11];

const memory = new WeakMap(); // state -> { deal, slots }: where each card on the table is lying

export const freeSlot = (slots) => FILL_ORDER.find((i) => !slots[i]);

/** The places with `table`'s cards: those already down stay where they are, new ones fill the gaps. */
export function placeCards(slots, table) {
  const out = Array.from({ length: PLACES }, (_, i) => (slots && slots[i] && table.includes(slots[i]) ? slots[i] : null));
  for (const c of table) if (!out.includes(c)) out[freeSlot(out)] = c;
  return out;
}

/** @param {object} state  @param {number[]} humanSeats  seats whose hand the page may need */
export function boardFromState(state, humanSeats = []) {
  const was = memory.get(state);
  const deal = state.phase === 'over' && was ? was.deal : state.handNo; // the last hand's cards stay put
  const slots = placeCards(was && was.deal === deal ? was.slots : null, state.table);
  memory.set(state, { deal, slots });
  return {
    n: state.n,
    phase: state.phase,
    handNo: state.handNo,
    starter: state.starter,
    toAct: state.toAct,
    slots: [...slots],
    drawCount: state.draw.length,
    scribes: state.scribes,
    scribeAt: [...state.scribeAt], // which draw of the hand each Scribe was
    safeDraws: state.params.topCards, // no Scribe can be among the first this many
    quit: [...state.quit],
    piles: state.piles.map((p) => [...p]),
    handCounts: state.hands.map((h) => h.length),
    hands: state.hands.map((h, s) => (humanSeats.includes(s) ? [...h] : null)),
    clearSky: [...state.clearSky],
    handClearSky: [...state.handClearSky],
    totals: [...state.totals],
    stage: null, // what is happening in this beat; null on the live table
  };
}

const copy = (b) => ({
  ...b,
  slots: [...b.slots], quit: [...b.quit], piles: b.piles.map((p) => [...p]), handCounts: [...b.handCounts],
  hands: b.hands.map((h) => (h ? [...h] : null)), clearSky: [...b.clearSky], handClearSky: [...b.handClearSky],
  totals: [...b.totals], scribeAt: [...b.scribeAt], stage: null,
});

/** The board after one event, with `stage` saying what to show. handStart, handEnd and gameEnd are the caller's. */
export function reduceBoard(board, ev) {
  const b = copy(board);
  const seat = ev.seat;
  if (seat !== undefined) b.toAct = seat;
  switch (ev.type) {
    case 'play': {
      if (b.hands[seat]) b.hands[seat] = b.hands[seat].filter((c) => c !== ev.card);
      b.handCounts[seat] -= 1;
      const match = b.slots.findIndex((c) => c && signOf(c) === signOf(ev.card));
      b.stage = { kind: 'play', seat, card: ev.card, slot: match >= 0 ? match : freeSlot(b.slots), match: match >= 0 };
      break;
    }
    case 'lay': {
      const slot = freeSlot(b.slots);
      b.slots[slot] = ev.card;
      b.stage = { kind: 'lay', seat, card: ev.card, slot };
      break;
    }
    case 'take': {
      const slot = b.slots.indexOf(ev.taken);
      if (slot >= 0) b.slots[slot] = null;
      b.piles[seat].push(ev.card, ev.taken);
      b.stage = { kind: 'take', seat, card: ev.card, taken: ev.taken, slot };
      break;
    }
    case 'clearSky':
      b.clearSky[seat] += 1;
      b.handClearSky[seat] += 1;
      b.stage = { kind: 'clearSky', seat };
      break;
    case 'scribe':
      b.scribes = ev.count;
      b.drawCount -= 1;
      b.scribeAt.push(DRAW_PILE_SIZE - b.drawCount);
      b.stage = { kind: 'scribe', seat, count: ev.count };
      break;
    case 'draw':
      b.drawCount -= 1;
      b.handCounts[seat] += 1;
      if (b.hands[seat]) b.hands[seat].push(ev.card);
      // the card is named only where this board already holds that seat's hand (a human's own draw)
      b.stage = { kind: 'draw', seat, card: b.hands[seat] ? ev.card : null };
      break;
    case 'quit':
      b.quit[seat] = true;
      b.stage = { kind: 'quit', seat, total: ev.total };
      break;
    default:
      break;
  }
  return b;
}

/** Ignores the beat's own staging: two boards are the same table. */
export const sameBoard = (a, b) => {
  const bare = (x) => JSON.stringify({ ...x, stage: null });
  return bare(a) === bare(b);
};

const HOLDS = { play: 700, take: 1300, lay: 650, clearSky: 1600, draw: 450, quit: 1600 };
const SCRIBE_HOLDS = [0, 1600, 2100, 2900];
/** A lone human's own moves go by faster: they know what they did. */
const OWN_HOLDS = { play: 300, take: 850, lay: 350, draw: 350 };

/** How long a beat is held at Normal speed. */
export function holdOf(ev, own) {
  if (ev.type === 'scribe') return SCRIBE_HOLDS[ev.count];
  return (own && OWN_HOLDS[ev.type]) || HOLDS[ev.type] || 0;
}

/** ctx: { names, humans: number[], describe(ev, names), live() -> the board after the action }. */
export function buildFrames(board, events, ctx) {
  const frames = [];
  const lone = ctx.humans && ctx.humans.length === 1 ? ctx.humans[0] : null;
  let b = board;
  for (const ev of events) {
    const log = ctx.describe(ev, ctx.names);
    if (ev.type === 'handEnd') {
      const modal = { kind: 'hand', handNo: ev.handNo, event: JSON.parse(JSON.stringify(ev)) };
      frames.push({ board: b, kind: 'hand-end', hold: Infinity, modal }); // its log line is ui.dealEndLog's
    } else if (ev.type === 'handStart') {
      b = ctx.live(); // the new deal is the last thing an action does
      frames.push({ board: { ...b, stage: { kind: 'handStart', handNo: ev.handNo, seat: ev.starter } }, kind: ev.type, hold: 1100, log });
    } else if (ev.type === 'gameEnd') {
      frames.push({ board: b, kind: ev.type, hold: 0, log });
    } else {
      b = reduceBoard(b, ev);
      frames.push({ board: b, kind: ev.type, hold: holdOf(ev, ev.seat === lone), log });
    }
  }
  frames.push({ board: ctx.live(), kind: 'after', hold: 0 });
  return frames;
}
