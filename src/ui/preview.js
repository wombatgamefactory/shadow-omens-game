// preview.js - "what would this card do?", by clone-and-apply on the copy the kit hands in.
// The copy also draws the next card for real: only the take and the Clear Sky may be read from its events,
// never the draw or the Scribes, and the points come from scorePile on the caught cards plus the pair.

import { applyAction, getActionBlockReason, cloneState, scorePile } from '../engine/index.js';

/** @returns {null | { card:string, taken:string|null, clearSky:boolean, adds:number }} */
export function previewCard(state, card) {
  const action = { type: 'play', card };
  if (getActionBlockReason(state, action) !== null) return null;
  const pile = state.piles[state.toAct];
  const events = applyAction(cloneState(state), action);
  const take = events.find((e) => e.type === 'take');
  return {
    card: String(card),
    taken: take ? take.taken : null,
    clearSky: events.some((e) => e.type === 'clearSky'),
    adds: take ? scorePile([...pile, take.card, take.taken]).total - scorePile(pile).total : 0,
  };
}
