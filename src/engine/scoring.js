// scoring.js - the ONE scoring function (R8) and the game result (R9.5, R9.6).
// The UI, the statistics and the bots all use scorePile(); nobody works out points a second time.

import { CONSTANTS } from './rules.js';
import { OBJECTS, SEASONS, OMENS, objectOf, seasonOf, omenOf, sortCards } from './cards.js';

/**
 * Scores any list of card ids (a pile, or a pile plus cards it might take).
 * @param {number[]} cards
 * @returns {{ lines: {kind:'set'|'trio'|'omen', name:string, cards:number[], points:number}[], total:number }}
 *   Line order: the set line, trio lines (season, then object order), omen lines (omen order). 0-point lines are left out.
 */
export function scorePile(cards) {
  const lines = [];
  const add = (kind, name, ids, points) => { if (points > 0) lines.push({ kind, name, cards: sortCards(ids), points }); };

  // R8.1, R8.2: only the single largest group; a tie takes the first of objects then seasons.
  const groups = [
    ...OBJECTS.map((name) => ({ name, ids: cards.filter((c) => objectOf(c) === name) })),
    ...SEASONS.map((name) => ({ name, ids: cards.filter((c) => seasonOf(c) === name) })),
  ];
  let best = groups[0];
  for (const g of groups) if (g.ids.length > best.ids.length) best = g;
  add('set', best.name, best.ids, best.ids.length - (CONSTANTS.SAME_FROM - 1));

  // R8.3: every complete season-and-object trio.
  for (const season of SEASONS) {
    for (const object of OBJECTS) {
      const ids = cards.filter((c) => seasonOf(c) === season && objectOf(c) === object);
      if (ids.length === 3) add('trio', `${season} ${object}`, ids, CONSTANTS.TRIO);
    }
  }

  // R8.4: omens.
  for (const omen of OMENS) {
    const ids = cards.filter((c) => omenOf(c) === omen);
    if (ids.length === 2) add('omen', omen, ids, CONSTANTS.OMEN_PAIR);
    else if (ids.length === 3) add('omen', omen, ids, CONSTANTS.OMEN_ALL);
  }
  return { lines, total: lines.reduce((s, l) => s + l.points, 0) };
}

/**
 * The result of a game (also a standing mid-game). Final score = hand points + 2 x Clear Sky (R9.5); a tie is shared (R9.6).
 * @param {{ totals:number[], clearSky:number[], handLog:object[], measures:object }} state
 */
export function gameResult(state) {
  const handTotals = [...state.totals];
  const clearSky = [...state.clearSky];
  const finals = handTotals.map((t, s) => t + CONSTANTS.CLEAR_SKY * clearSky[s]);
  const top = Math.max(...finals);
  const winners = finals.map((t, s) => (t === top ? s : -1)).filter((s) => s >= 0);
  const ranking = finals
    .map((t, s) => ({ seat: s, total: t, hands: handTotals[s], clearSky: clearSky[s], rank: 1 + finals.filter((o) => o > t).length }))
    .sort((a, b) => b.total - a.total || a.seat - b.seat);
  const sorted = [...finals].sort((a, b) => b - a);
  return {
    totals: finals, // final scores, Clear Sky included
    finals: [...finals],
    handTotals,
    clearSky,
    handScores: state.handLog.map((h) => [...h.scores]),
    winners,
    shared: winners.length > 1,
    tiebreakUsed: false,
    tiedOnTotal: [...winners],
    ranking,
    winningScore: top,
    margin: sorted[0] - sorted[1],
    hands: state.handLog.length,
    tricks: state.measures.tricks,
  };
}
