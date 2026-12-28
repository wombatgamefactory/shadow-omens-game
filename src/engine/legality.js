// legality.js - legal actions and block reasons (R3).
//
// Actions (the acting seat is always state.toAct):
//   { type: 'play', card }   any card in hand (R3.2)
//   { type: 'quit' }         always legal on your turn (R3.2, R7.1)
// A card id is a string ('12'); a number is accepted too.

import { toCard } from './cards.js';

/** Every card of the hand is playable. */
export const playableCards = (hand) => [...hand];
export const legalCards = playableCards;

export function legalActionsFor(phase, hand) {
  if (phase !== 'play') return [];
  return [...hand.map((card) => ({ type: 'play', card })), { type: 'quit' }];
}

/** Every legal action for state.toAct; empty when nobody may act. */
export function getValidActions(state) {
  if (state.toAct === null || state.phase === 'over') return [];
  return legalActionsFor(state.phase, state.hands[state.toAct]);
}

/** Why `seat` may not play `card` now, or null. Names no season, object or omen. */
export function getPlayBlockReason(state, seat, card) {
  if (state.phase === 'over') return 'The game is over.';
  if (seat !== state.toAct) return 'It is not your turn.';
  if (!state.hands[seat].includes(toCard(card))) return 'You do not hold that card.';
  return null;
}

/** Why an action object is refused, or null. */
export function getActionBlockReason(state, action) {
  if (!action || (action.type !== 'play' && action.type !== 'quit') || (action.type === 'play' && action.card === undefined)) {
    return "Unknown action; actions are { type: 'play', card } and { type: 'quit' }.";
  }
  if (state.phase === 'over' || state.toAct === null) return 'The game is over.';
  return action.type === 'play' ? getPlayBlockReason(state, state.toAct, action.card) : null;
}
