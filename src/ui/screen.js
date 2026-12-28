// screen.js - the page's hooks on the drawn game screen: the hint's mark on the table and the line under the hand.

import { idleText, offerText } from './text.js';
import { cardName } from '../engine/index.js';
import { currentLook } from './look.js';
import { installCloser } from './closer.js';

let drawn = null; // the view-model of the last render
let shownHint = null;

/** The line under the hand and, with symbols on, the table card the pointed-at card would take. */
function showHint(root) {
  for (const el of root.querySelectorAll('.tcard.is-target')) el.classList.remove('is-target');
  for (const el of root.querySelectorAll('.gain')) el.remove();
  for (const el of root.querySelectorAll('.card.is-offer')) el.classList.remove('is-offer');
  const line = root.querySelector('#preview');
  if (!line) return;
  if (!shownHint) {
    if (!line.classList.contains('preview--on')) line.textContent = idleText(!!root.querySelector('.handbox.is-turn'), !!root.querySelector('.tcard.can-take'));
    return;
  }
  if (currentLook() !== 'symbols' || !shownHint.taken) return;
  const target = root.querySelector(`.tcard[data-table="${shownHint.taken}"]`);
  if (!target) return;
  target.classList.add('is-target');
  target.insertAdjacentHTML('beforeend', `<span class="gain" aria-hidden="true">${shownHint.adds ? `Take +${shownHint.adds}` : 'Take'}</span>`);
}

/** ui.onPreview */
export function onPreview(hint, root) {
  shownHint = hint;
  showHint(root);
}

/** The cards lying in front of the player just now (the table and the hand on show); empty before a game. */
export function cardsInView() {
  if (!drawn) return [];
  return [...drawn.board.slots.filter(Boolean), ...(drawn.hand || [])];
}

const handCard = (card) => document.querySelector(`#app .hand .card[data-card="${card}"]`);

/** The hand cards that would take this table card now, from the engine's hints. Nobody is told with the pictures only. */
function takersOf(card) {
  if (!drawn || !drawn.myTurn || currentLook() !== 'symbols') return [];
  return (drawn.hand || []).filter((c) => { const h = drawn.hints.get(c); return !!h && h.taken === card; });
}

/**
 * What the large view of a card offers: play it (a hand card), or take it (a table card). With the pictures only a
 * table card offers the hand card already chosen, whichever table card it is, so it never says whether the two match.
 */
function offersFor(card) {
  if (!drawn || !drawn.myTurn) return [];
  if ((drawn.hand || []).includes(card)) return [{ card, label: 'Play this card' }];
  if (!drawn.board.slots.includes(card)) return [];
  if (currentLook() === 'symbols') return takersOf(card).map((c) => ({ card: c, label: `Take it with ${cardName(c)}` }));
  const chosen = document.querySelector('#app .hand .card.is-selected');
  return chosen ? [{ card: chosen.dataset.card, label: `Play ${cardName(chosen.dataset.card)}` }] : [];
}

/** Plays a hand card through the page's own click: on a touch screen the first click only chooses it. */
function playCard(card) {
  const el = handCard(card);
  if (!el) return;
  if (!el.classList.contains('is-selected')) el.click();
  if (el.isConnected && el.classList.contains('is-selected')) el.click();
}

/**
 * A finger on a table card the hand can take: chooses the hand card that takes it, and a second tap plays it. Where
 * several could, they are lit and the player picks. Answers false when the tap means nothing here (then it looks closer).
 */
function tapTable(card) {
  const takers = takersOf(card);
  if (!takers.length) return false;
  const chosen = takers.find((c) => handCard(c) && handCard(c).classList.contains('is-selected'));
  if (chosen || takers.length === 1) { handCard(chosen || takers[0]).click(); return true; }
  for (const c of takers) handCard(c).classList.add('is-offer');
  const line = document.querySelector('#app #preview');
  if (line) { line.textContent = offerText(takers); line.classList.add('preview--on'); }
  return true;
}

/** ui.onFrame */
export function onFrame(root, vm) {
  drawn = vm;
  installCloser({ offersFor, playCard, tapTable });
}
