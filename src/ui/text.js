// text.js - the sentences the screens show. Pure functions of data.

import { cardName, signName } from '../engine/index.js';
import { gives } from './cards.js';
import { currentLook } from './look.js';
import { isTouch } from './closer.js';

export const plural = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
export const points = (k) => plural(k, 'point');

const OMEN_WORDS = { Comet: ['comet', 'comets'], 'Southern Cross': ['Southern Cross', 'Southern Crosses'], Hare: ['hare', 'hares'], Raven: ['raven', 'ravens'] };

const OBJECT_PLURALS = { Lantern: 'lanterns', Skull: 'skulls', Key: 'keys', Hourglass: 'hourglasses' };

/**
 * A scoring line from scorePile() in the rule book's words. Lines name caught cards only.
 * @returns {string} "6 winter cards", "5 lanterns", "All 3 winter skulls", "2 Southern Crosses"
 */
export function lineLabel(line) {
  const k = line.cards.length;
  if (line.kind === 'omen') return `${k} ${OMEN_WORDS[line.name][k === 1 ? 0 : 1]}`;
  if (line.kind === 'trio') {
    const [season, object] = line.name.split(' ');
    return `All 3 ${season.toLowerCase()} ${OBJECT_PLURALS[object]}`;
  }
  return OBJECT_PLURALS[line.name] ? `${k} ${OBJECT_PLURALS[line.name]}` : `${k} ${line.name.toLowerCase()} cards`;
}

/**
 * The line under the hand for the card pointed at. With the pictures only it says nothing but the card's name:
 * not the card it takes, nor whether it takes one.
 */
export function previewText(hint) {
  if (!hint) return '';
  const name = cardName(hint.card);
  if (currentLook() !== 'symbols') return `${name}. ${isTouch() ? 'Tap it again to play it.' : 'Click to play it.'}`;
  if (hint.taken === null) return `No ${signName(hint.card)} on the table: ${name} stays there.`;
  const gain = hint.adds > 0 ? `+${points(hint.adds)}` : 'no new points yet';
  const sky = hint.clearSky ? ' It clears the table: a Clear Sky.' : '';
  return `Takes ${cardName(hint.taken)}. You gain ${gives(hint.card)} and ${gives(hint.taken)}: ${gain}.${sky}`;
}

/** The line under the hand when a table card is tapped that more than one hand card could take. */
export function offerText(cards) {
  const names = cards.map(cardName);
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]} would take it. Tap the one you want to play.`;
}

/** The line under the hand when no card is pointed at. `ticks`: is any table card ticked as one the hand can take? */
export function idleText(myTurn, ticks = false) {
  if (!myTurn) return '';
  if (currentLook() === 'symbols') {
    const table = ticks ? 'A tick marks a match.' : 'You can\'t take anything this turn.';
    return `${table} ${isTouch() ? 'Tap a card to see what it does, and again to play it.' : 'Point at a card in your hand to see what it does.'}`;
  }
  return isTouch() ? 'Tap a card, then tap it again to play it.' : 'Read the pictures, then play a card.';
}

/** The end-screen line for a shared win; '' when somebody won outright. */
export function tiebreakText(result) {
  return result.winners.length > 1 ? `Level on ${result.winningScore}: the win is shared.` : '';
}

/** One line for the log when a hand ends. */
export function handEndText(ev, names) {
  return `Hand ${ev.handNo + 1} scores: ${ev.scores.map((x, s) => `${names[s]} ${x}${ev.seats[s].caught ? ' (caught)' : ''}`).join(', ')}.`;
}

/** "Your" / "Bo's", and verbs that agree with a seat called "You". */
export const owner = (name) => (name === 'You' ? 'Your' : `${name}'s`);
export const verbs = (name, third, you) => (name === 'You' ? you : third);
