// index.js - the engine's public API. Import from here, not from the files behind it.

export { CONSTANTS, VARIANTS, DEFAULT_RULES, resolveVariants, rulesCode, deriveParams } from './rules.js';
export { makeRng, deriveSeed, hashSeed, cloneRng, rngNext, rngInt, rngPick, shuffle, forkRng } from './rng.js';
export {
  SCRIBE, CARD_COUNT, SIGNS, SEASONS, OBJECTS, OMENS, isCard, toCard, signOf, signName, seasonOf, objectOf, omenOf,
  cardName, cardInfo, cardFace, fullDeck, sortCards,
} from './cards.js';
export { startGame, createGame, dealHand, emptyMeasures, cloneState } from './state.js';
export { playableCards, legalCards, getValidActions, getPlayBlockReason, getActionBlockReason } from './legality.js';
export { applyAction } from './actions.js';
export { scorePile, gameResult } from './scoring.js';
export { viewFor, legalActionsFromView, unknownCards, determinise, DRAW_PILE_SIZE } from './view.js';
export { seatName, describeAction, describeEvent } from './describe.js';
