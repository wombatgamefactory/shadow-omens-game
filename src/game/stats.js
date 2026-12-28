// stats.js - this game's stats spec (the port's `stats`): the stored record's own fields, the CSV columns, the
// summary sums and its own section of the stats screen. It works nothing out about points: every figure comes from
// the scoring lines the engine keeps in state.handLog. The port adds the kind of cards to recordFields().
//
// Once the game is public the record's key order and the CSV header stay as they are: a changed one would split every
// player's saved results.

import { resultFields, RESULT_COLUMNS, seatKind, scoresCell, joinCell } from '../kit/stats-fields.js';
import { CONSTANTS } from '../engine/index.js';

const KIND_NAMES = ['human', 'easy', 'medium', 'hard'];
const KIND_LABELS = { human: 'People', easy: 'Easy bot', medium: 'Medium bot', hard: 'Hard bot' };
const LOOK_LABELS = { pictures: 'Pictures only', symbols: 'With symbols' };

/** One hand's breakdown from a state.handLog entry. */
export function handRecord(h) {
  return {
    reason: h.reason,
    drawer: h.drawer,
    starter: h.starter,
    scores: [...h.scores],
    quit: h.seats.map((s) => s.quit),
    lost: h.seats.map((s) => s.lostTotal),
    clear_sky: h.seats.map((s) => s.clearSky),
  };
}

/** Points banked over the game by seat, from one kind of scoring line ('set', 'trio' or 'omen'). */
function pointsOf(handLog, kind) {
  return [0, 1].map((seat) => handLog.reduce((sum, h) => {
    const s = h.seats[seat];
    if (s.caught) return sum; // a caught player's lines are what was lost, not scored
    return sum + s.lines.filter((l) => l.kind === kind).reduce((t, l) => t + l.points, 0);
  }, 0));
}

const perSeat = (handLog, f) => [0, 1].map((seat) => handLog.reduce((sum, h) => sum + f(h.seats[seat]), 0));

export function recordFields(state, result) {
  const log = state.handLog;
  return {
    hand_scores: log.map((h) => [...h.scores]),
    hand_log: log.map(handRecord),
    totals: [...result.totals],
    ...resultFields(result, 'clearSky'),
    hands: log.length,
    tricks: state.measures.tricks,
    quit_hands: [...state.measures.quits],
    caught_hands: [...state.measures.caught],
    clear_sky: [...result.clearSky],
    set_points: pointsOf(log, 'set'),
    trio_points: pointsOf(log, 'trio'),
    omen_points: pointsOf(log, 'omen'),
    lost_points: perSeat(log, (s) => s.lostTotal),
  };
}

/** One record as flat counts, added up by the kit over the games on show. */
function sums(g) {
  const out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + (v || 0); };
  const at = (list, i) => (list || [])[i] || 0;
  const look = LOOK_LABELS[g.cards] ? g.cards : null;
  let people = 0;
  g.seats.forEach((seat, i) => {
    const kind = seatKind(seat);
    add(`${kind}_games`, 1);
    add(`${kind}_hands`, g.hands);
    add(`${kind}_quit`, at(g.quit_hands, i));
    add(`${kind}_caught`, at(g.caught_hands, i));
    add(`${kind}_set`, at(g.set_points, i));
    add(`${kind}_trio`, at(g.trio_points, i));
    add(`${kind}_omen`, at(g.omen_points, i));
    add(`${kind}_sky`, CONSTANTS.CLEAR_SKY * at(g.clear_sky, i));
    add(`${kind}_lost`, at(g.lost_points, i));
    add('skies', at(g.clear_sky, i));
    // pictures against symbols counts people only: a bot plays the same whichever is showing
    if (kind !== 'human' || !look) return;
    people += 1;
    add(`${look}_seats`, 1);
    add(`${look}_hands`, g.hands);
    add(`${look}_score`, at(g.totals, i));
    add(`${look}_wins`, (g.winners || []).includes(i) ? 1 : 0);
    add(`${look}_quit`, at(g.quit_hands, i));
    add(`${look}_caught`, at(g.caught_hands, i));
  });
  if (people) add(`${look}_games`, 1);
  add('hands_all', g.hands);
  add('takes', g.tricks);
  return out;
}

const row = (label, cells) => `<tr><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;

function looksHtml(a, h) {
  const n = (k) => a.sums[k] || 0;
  const rows = Object.entries(LOOK_LABELS).filter(([k]) => n(`${k}_games`)).map(([k, label]) => row(label, [
    n(`${k}_games`),
    h.per(n(`${k}_score`), n(`${k}_seats`)),
    h.pct(n(`${k}_wins`), n(`${k}_seats`)),
    h.pct(n(`${k}_quit`), n(`${k}_hands`)),
    `${h.pct(n(`${k}_caught`), n(`${k}_hands`))}${h.small(n(`${k}_games`))}`,
  ]));
  if (!rows.length) return '<p class="st__muted">No person has finished a game yet, so there is nothing to compare between pictures only and symbols.</p>';
  return `<p class="st__muted">People only, as a bot plays the same whichever is showing. A game counts under the cards showing when it ended.</p>
    ${h.table(['Cards', 'Games', 'Average final score', 'Wins', 'Hands quit in time', 'Hands caught'], rows)}`;
}

function sectionHtml(s, h) {
  const a = s.all;
  const n = (k) => a.sums[k] || 0;
  const kinds = KIND_NAMES.filter((k) => n(`${k}_games`));
  const risk = kinds.map((k) => row(KIND_LABELS[k], [
    n(`${k}_hands`),
    h.pct(n(`${k}_quit`), n(`${k}_hands`)),
    h.pct(n(`${k}_caught`), n(`${k}_hands`)),
    `${h.pct(n(`${k}_hands`) - n(`${k}_quit`) - n(`${k}_caught`), n(`${k}_hands`))}${h.small(n(`${k}_games`))}`,
  ]));
  const points = kinds.map((k) => row(KIND_LABELS[k], [
    ...['set', 'trio', 'omen', 'sky', 'lost'].map((p) => h.per(n(`${k}_${p}`), n(`${k}_games`))),
  ]));
  const skies = n('skies');
  return `<h4>Pictures only against symbols</h4>
    ${looksHtml(a, h)}
    <h4>Quitting and getting caught</h4>
    <p class="st__muted">Share of hands. "Stayed, not caught" means playing on until the other player drew the third Scribe.</p>
    ${h.table(['Player', 'Hands', 'Quit in time', 'Caught', 'Stayed, not caught'], risk)}
    <h4>Where points come from</h4>
    <p class="st__muted">Average points per player per game. "Season or object" is five or more alike; "season and object" is all three of a kind. The last column is what the third Scribe took away.</p>
    ${h.table(['Player', 'Season or object', 'Season and object', 'Omens', 'Clear Sky', 'Lost to the Scribe'], points)}
    <p class="st__muted">Clear Sky: <b>${skies}</b> in ${h.plural(n('hands_all'), 'hand', 'hands')}${skies ? `, one every ${h.per(n('hands_all'), skies)} hands` : ''}. Pairs taken: <b>${n('takes')}</b>.</p>`;
}

export const stats = {
  keys: { scores: 'hand_scores', deals: 'hands' },

  recordFields,

  csvColumns: [
    ['hands', (r) => r.hands],
    ['hand_scores', (r) => scoresCell(r.hand_scores)],
    ['totals', (r) => joinCell(r.totals)],
    ...RESULT_COLUMNS,
    ['takes', (r) => r.tricks],
    ['cards', (r) => r.cards || ''],
    ['quit_hands', (r) => joinCell(r.quit_hands)],
    ['caught_hands', (r) => joinCell(r.caught_hands)],
    ['clear_sky', (r) => joinCell(r.clear_sky)],
    ['set_points', (r) => joinCell(r.set_points)],
    ['trio_points', (r) => joinCell(r.trio_points)],
    ['omen_points', (r) => joinCell(r.omen_points)],
    ['lost_points', (r) => joinCell(r.lost_points)],
  ],

  // the kit's "By rules" columns without "Tiebreak decided": this game has none
  columns: {
    rules: [['Rules', (r, h) => h.esc(h.codeLabel(r.code))], ['Games', (r) => r.games], ['Avg score per hand', (r, h) => h.per(r.scoreSum, r.seatDeals)],
      ['Avg margin', (r, h) => h.per(r.marginSum, r.games)], ['Level on top', (r, h) => h.pct(r.tied, r.games)],
      ['Shared win', (r, h) => h.pct(r.shared, r.games)]],
  },

  rulesNote: '"scr-third" means the Shadow Scribes went into the bottom third of the deck.',

  tiebreak: { rule: 'There is no tiebreak: equal scores are a shared win.', decided: 'Settled by a tiebreak' },

  sums,

  section: { title: 'Pictures, Scribes and points', html: sectionHtml },
};
