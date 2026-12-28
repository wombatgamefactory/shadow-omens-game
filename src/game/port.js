// port.js - everything the browser game kit (src/kit/) needs from this game. It is the ONLY game file the kit
// imports (through src/kit/adapter.js). tests/kit/port-contract.mjs checks it field by field.
//
// It loads with NO DOM (in Node and in the bot Worker). Anything taken from a src/ui/ module sits inside a function.

import * as cfg from '../game-config.js';
import * as E from '../engine/index.js';
import { getBot, botLevels } from '../bots/index.js';
import { builtInTable } from '../ui/assets.js';
import { stats as baseStats } from './stats.js';
// the page shell's groups (ui and setup)
import { boardFromState, buildFrames } from '../ui/board.js';
import { tableHtml, handBoxHtml, sideHtml, dealEndPanel, rankTotalHtml, scorePadHtml, avatar } from '../ui/components.js';
import { previewText, tiebreakText, handEndText } from '../ui/text.js';
import { previewCard } from '../ui/preview.js';
import { onFrame, onPreview } from '../ui/screen.js';
import { heroHtml, howToPlayHtml, extraFieldsHtml, readExtras, syncExtras, SUB_LINE, STRIP } from '../ui/landing.js';
import { currentLook } from '../ui/look.js';

export const identity = {
  name: cfg.GAME_NAME,
  slug: cfg.GAME_SLUG,
  tagline: cfg.GAME_TAGLINE,
  publishUrl: cfg.PUBLISH_URL,
  rulebookUrl: cfg.RULEBOOK_URL,
  footer: cfg.FOOTER_VERSION,
  playerCounts: cfg.PLAYER_COUNTS,
  maxSeats: cfg.MAX_SEATS,
};

// Stored names: literals that must never change once the game is live, or players lose their saved results.
export const names = {
  storeKey: 'shadow-omens-stats-v1',
  archiveKey: 'shadow-omens-bugreports-v1',
  exportPrefix: 'shadow-omens',
  reportIdPrefix: 'shadow-omens',
  analyticsName: 'shadow-omens',
};

export const engine = {
  startGame: E.startGame,
  applyAction: E.applyAction,
  getValidActions: E.getValidActions,
  getPlayBlockReason: E.getPlayBlockReason,
  getActionBlockReason: E.getActionBlockReason,
  viewFor: E.viewFor,
  legalActionsFromView: E.legalActionsFromView,
  describeEvent: E.describeEvent,
  VARIANTS: E.VARIANTS,
  DEFAULT_RULES: E.DEFAULT_RULES,
  rulesCode: E.rulesCode,
  resolveVariants: E.resolveVariants,
  cloneState: E.cloneState,
  FREE_PLAY: true, // any card in hand may be played on any turn, and quitting is always the other choice
};

// A hand is the kit's deal. The engine goes straight on to the next hand (modal mode), so there is no
// endPhase / continueAction. The kit's "trick" event is a taken pair.
export const deal = {
  word: 'hand',
  counter: 'handNo',
  log: 'handLog',
  logKind: 'hand',
  events: { start: 'handStart', trick: 'take', end: 'handEnd', gameEnd: 'gameEnd' },
};

export const bots = {
  getBot,
  botLevels,
  hardTimeBudgetMs: 1200, // the search stops here in the Worker and plays the best it has found
};

// The built-in art table (id -> file under assets/), used until assets/manifest.json loads. It lives in
// src/ui/assets.js beside the typed image helpers; the port holds a function that returns it.
export const art = {
  builtIn: () => builtInTable(),
};

// The record's `cards` is the look showing when the game ended (either player may switch it in mid-game).
export const stats = {
  ...baseStats,
  recordFields: (state, result) => ({ ...baseStats.recordFields(state, result), cards: currentLook() }),
};

/** Hands the people at the table quit in and were caught in; {} when nobody is a person. */
function peopleHands(state, seats) {
  const people = (seats || []).map((s, i) => (s.type === 'human' ? i : -1)).filter((i) => i >= 0);
  if (!people.length) return {};
  const sum = (list) => people.reduce((t, i) => t + list[i], 0);
  return { hands_quit: sum(state.measures.quits), hands_caught: sum(state.measures.caught) };
}

export const analytics = {
  params: ['card_look', 'hands_quit', 'hands_caught'],
  // card_look travels on every event of a game: the look at the start, and on game_end the look at the end.
  startParams: () => ({ card_look: currentLook() }),
  gameEnd: ({ state, seats }) => ({ card_look: currentLook(), ...peopleHands(state, seats) }),
};

export const bugReport = {
  seatView: true, // a report holds what the player on screen sees: never the rival's hand, the deck or the seed
  /** One engine event -> one action-log entry, or null. Public events only: a drawn card is never logged. */
  actionEntry(ev, seatType) {
    switch (ev.type) {
      case 'play':
        return { kind: 'play', seat: ev.seat, seatType: seatType(ev.seat), card: ev.card };
      case 'take':
        return { kind: 'take', seat: ev.seat, card: ev.card, taken: ev.taken };
      case 'scribe':
        return { kind: 'scribe', seat: ev.seat, count: ev.count };
      case 'quit':
        return { kind: 'quit', seat: ev.seat, seatType: seatType(ev.seat), total: ev.total };
      case 'handEnd':
        return { kind: 'hand-ended', handNo: ev.handNo, reason: ev.reason, scores: ev.scores, totals: ev.totals };
      default:
        return null;
    }
  },
};

// ---- the page shell (kit 2.0) ----
export const ui = {
  boardFromState: (state, humanSeats) => boardFromState(state, humanSeats), // the live table
  buildFrames: (board, events, ctl) => buildFrames(board, events, {
    names: ctl.names, humans: ctl.humanSeats, describe: E.describeEvent, live: () => boardFromState(ctl.state, ctl.humanSeats),
  }),
  tableHtml: (vm) => tableHtml(vm), // the status bar and the table; holds the .area-centre a click skips a pause on
  handBoxHtml: (vm) => handBoxHtml(vm), // the hand, Quit, #preview and #note
  sideHtml: (vm) => sideHtml(vm),
  previewCard: (simState, card) => previewCard(simState, card), // called on an all-manual copy
  previewText: (hint, names) => previewText(hint, names),
  dealEndPanel: (vm, modal) => dealEndPanel(vm, modal),
  rankTotalHtml: (vm, entry) => rankTotalHtml(vm, entry),
  scorePadHtml: (vm) => scorePadHtml(vm),
  avatarHtml: (seat, cls) => avatar(seat, cls),
  tiebreakText: (result, names) => tiebreakText(result, names),
  dealEndLog: (event, names) => handEndText(event, names),
  onPreview: (hint, root) => onPreview(hint, root), // the hint's mark on the table (with symbols on only)
  onFrame: (root, vm) => onFrame(root, vm), // the large view and the in-game switch between pictures and symbols
  // Play again and Change setup keep the look that was last chosen, even if it was switched in mid-game.
  nextGame: () => ({ extras: { cards: currentLook() } }),
};

// The setup page's slots and How to play (on the page and in the dialog).
export const setup = {
  heroHtml: () => heroHtml(),
  subLine: () => SUB_LINE, // a function: the value lives in src/ui/
  strip: () => STRIP,
  howToPlayHtml: (rules) => howToPlayHtml(rules),
  extraFieldsHtml: (setup_) => extraFieldsHtml(setup_),
  readExtras: (form) => readExtras(form), // { cards: 'pictures' | 'symbols' }, kept by the engine for statistics
  syncExtras: (form) => syncExtras(form),
};
