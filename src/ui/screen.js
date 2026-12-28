// screen.js - the page's hooks on the drawn game screen: the hint's mark on the table, the line under the hand,
// and redrawing the game's own parts when the cards are switched between pictures and symbols in mid-game.
// The kit has no way to ask for a redraw, so the switch rebuilds the three regions the game drew, from the same
// view-model: the turn, the selected card and the open panels are all left as they were.

import { tableHtml, handBoxHtml, sideHtml } from './components.js';
import { idleText, previewText } from './text.js';
import { currentLook } from './look.js';
import { installCloser } from './closer.js';

let drawn = null; // { root, vm } of the last render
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

function redraw() {
  if (!drawn) return;
  const { root, vm } = drawn;
  const swap = (selector, html) => { const el = root.querySelector(selector); if (el) el.outerHTML = html; };
  swap('.game .table', tableHtml(vm));
  swap('.game .handbox', handBoxHtml(vm));
  swap('.game .side', sideHtml(vm));
  const line = root.querySelector('#preview');
  if (line) {
    const card = root.querySelector('.hand .card:hover, .hand .card:focus-visible, .hand .card.is-selected');
    const hint = card ? vm.hints.get(card.dataset.card) : null;
    shownHint = hint || null;
    line.textContent = hint ? previewText(hint) : '';
    line.classList.toggle('preview--on', !!hint);
    showHint(root);
  }
  const on = root.querySelector(`[data-look-switch="${currentLook()}"]`);
  if (on) on.focus({ preventScroll: true });
}

/** The cards lying in front of the player just now (the table and the hand on show); empty before a game. */
export function cardsInView() {
  if (!drawn) return [];
  return [...drawn.vm.board.slots.filter(Boolean), ...(drawn.vm.hand || [])];
}

/** ui.onFrame */
export function onFrame(root, vm) {
  drawn = { root, vm };
  installCloser(redraw);
}
