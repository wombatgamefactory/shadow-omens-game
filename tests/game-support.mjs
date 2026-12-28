// game-support.mjs - what the kit's tests (tests/kit/*.mjs) need to know about this game. Game-owned;
// imported only by kit tests, never by anything under src/.

import { CONSTANTS, SCRIBE, cardFace } from '../src/engine/index.js';
import { conservation as gameConservation } from './lib.mjs';

/** Node suites of this game's own, run after the kit's (names under tests/). */
export const NODE_SUITES = ['rules.mjs', 'conformance.mjs', 'bots.mjs', 'sim-check.mjs', 'stats-game.mjs', 'ui-game.mjs', 'qa/file-names.mjs'];
/** The subset that needs only the engine and bots (run-all --engine). */
export const ENGINE_SUITES = ['rules.mjs', 'conformance.mjs', 'bots.mjs'];

export const GAME_BROWSER_SUITES = { ui: ['ui-game-browser.mjs'], stats: ['stats-game-browser.mjs'], qa: ['qa/qa-game.mjs'] };

export const conservation = gameConservation;

/** Checked after every action of the smoke games. */
export function invariants(state, events, previous) {
  if (state.totals.some((t) => t < 0)) return `a negative total ${JSON.stringify(state.totals)}`;
  if (state.piles.some((p) => p.length % 2)) return 'a pile of an odd size';
  const signs = state.table.map((c) => Math.floor((c - 1) / 4));
  if (new Set(signs).size !== signs.length) return `a star sign twice on the table: ${state.table.join(' ')}`;
  if (state.phase !== 'over') {
    if (state.hands.some((h) => h.length !== 5)) return `a hand not of five: ${state.hands.map((h) => h.length).join(',')}`;
    if (state.scribes > 2) return `${state.scribes} Scribes inside a hand`;
    if (state.quit[state.toAct]) return 'a player who has quit is to act';
  }
  if (previous && state.totals.some((t, s) => t < previous.totals[s])) return 'a total went down';
  return null;
}

/**
 * Cards the viewer at `seat` must never see: the other hand(s) and the draw pile. Given as art ids ('card-07'),
 * because the engine's card ids are bare digits, which would match every count on the page.
 */
export function hiddenCards(state, seat) {
  return [...state.hands.flatMap((h, s) => (s === seat ? [] : h)), ...state.draw.filter((c) => c !== SCRIBE)].map(cardFace);
}

export { sameBoard } from '../src/ui/board.js';

export const VM_IS_PUBLIC = false;

export const handSize = () => CONSTANTS.HAND_SIZE;
export const dealsPerGame = () => CONSTANTS.HANDS;

export const SMOKE = { games: 600, maxActions: 500, combos: [] };

export const SWITCH = { name: 'SCRIBES', value: 'third' };

export const YOU_PATTERN = /^You (start|take|lay|clear|draw|quit|win)/;

/** A card id outside the deck. */
export const NEVER_LEGAL = '99';

export const humanStepNode = null;
export const humanStep = null;

/** The stored names, as literals. Once the game is live they never change. */
export const STORED_NAMES = {
  storeKey: 'shadow-omens-stats-v1',
  archiveKey: 'shadow-omens-bugreports-v1',
  exportPrefix: 'shadow-omens',
  reportIdPrefix: 'shadow-omens',
  analyticsName: 'shadow-omens',
};

// ---------- the publication sweep (tests/kit/qa/sweep.mjs) ----------
// The game's own banned words. tests/qa/file-names.mjs holds the published file names to the same lists, plus
// `fileWords`. Words the shared sweep already knows are written in pieces, so this file passes it.

const j = (...parts) => parts.join('');
const leak = (name, rule, text, file = 'src/ui/text.js') => ({ name, rule, file, apply: (t) => `${t}\n// ${text}\n` });

export const SWEEP = {
  /** Other games this one must never be linked to in public. */
  retiredWords: [
    { word: 'hanafuda' },
    { word: 'koi[ -]?koi' },
    { word: 'cribbage' },
    { word: 'tarot deck' },
  ],
  /** Design papers and tools that stay out of the repo. */
  internalDocs: [
    'zodiac-(concept|sim|scoring|deck)', 'scoring-report', 'bot-' + 'notes', 'hidden-things', 'card-(stories|names)-v',
    'make-web-assets', 'make-python', 'make-site-images', 'contact-sheet', 'small_layout',
  ],
  /** Names other than the one credit line (the shared sweep already guards the designer's). */
  personalNames: ['Juan', 'Hern[aá]ndez', 'S[aá]nchez'],
  /** For file names only. */
  fileWords: [
    j('rules-', 'spec'), j('engine-', 'api'), j('art-', 'audit'), j('qa-', 'report'), j('analytics-', 'events'), j('web-', 'game-', 'docs'),
    'concept', j('led', 'ger'), 'brief', j('hand', 'off'),
  ],
  plants: [
    leak('the game it was built on', 'retired-word', j('hana', 'fuda')),
    leak('the game it was built on (two words)', 'retired-word', j('Koi', '-Koi')),
    leak('the older card game', 'retired-word', j('crib', 'bage')),
    leak('a design paper', 'internal-doc', j('zodiac', '-concept')),
    leak('the simulator', 'internal-doc', j('zodiac', '-sim')),
    leak('another person\'s name', 'personal-name', j('Ju', 'an')),
  ],
};
