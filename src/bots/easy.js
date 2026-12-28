// easy.js - Easy bot: a beginner. It takes a match whenever it holds one, any of them, without looking at what the
// cards score. It never lays a card as bait, and it only thinks of leaving once two Scribes are out.
//
// Bot interface: chooseAction(view, rng) -> action. `view` is viewFor() output only; `rng` is the bot's own stream.

import { legalActionsFromView, rngInt, rngPick, scorePile, signOf } from '../engine/index.js';

/** With this many Scribes out, and points to lose, it quits on a 1 in EASY_QUIT_ONE_IN chance each turn. */
export const EASY_NERVOUS_AT = 2;
export const EASY_QUIT_ONE_IN = 2;

export const easyBot = {
  id: 'easy',
  label: 'Easy',
  chooseAction(view, rng) {
    if (view.scribes >= EASY_NERVOUS_AT && scorePile(view.piles[view.seat]).total > 0 && rngInt(rng, EASY_QUIT_ONE_IN) === 0) {
      return { type: 'quit' };
    }
    const plays = legalActionsFromView(view).filter((a) => a.type === 'play');
    const signs = new Set(view.table.map(signOf));
    const takes = plays.filter((a) => signs.has(signOf(a.card)));
    return rngPick(rng, takes.length ? takes : plays);
  },
};
