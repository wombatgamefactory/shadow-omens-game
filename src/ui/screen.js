// screen.js - the page's hooks on the drawn game screen: the hint's mark on the table and the line under the hand.

import { idleText } from './text.js';
import { currentLook } from './look.js';
import { installCloser } from './closer.js';

let drawn = null; // the view-model of the last render
let shownHint = null;

/** The line under the hand and, with symbols on, the table card the pointed-at card would take. */
function showHint(root) {
  for (const el of root.querySelectorAll('.tcard.is-target')) el.classList.remove('is-target');
  for (const el of root.querySelectorAll('.gain')) el.remove();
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

/** ui.onFrame */
export function onFrame(root, vm) {
  drawn = vm;
  installCloser();
}
