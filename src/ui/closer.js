// closer.js - everything the game does with its own listeners: looking closely at a card (a large view beside the
// screen on hover or keyboard focus; a full-window view on a click, tap or the magnifier). Nothing here runs until installCloser() is called in a browser.
//
// Elements say what they are with data attributes:
//   data-look="<card>" data-lookkey="<where:card>"   show the large view while pointed at or focused
//   data-zoom="<card>"                              a click opens the full-window view (but see `tapTable`)
// On a touch screen a tap on a table card the hand can take is a move, not a look; holding any card looks closer.
// What a card can do comes from screen.js, through installCloser().

import { bigHtml } from './cards.js';
import { currentLook } from './look.js';
import { cardName } from '../engine/index.js';
import { esc } from './assets.js';

const HOLD_MS = 450; // a finger held this long on a card opens the large view
const HOLD_SLIP = 10; // px a held finger may move
const REST_MS = 250; // the large view waits for the pointer (or the keyboard) to rest on a card

let installed = false;
let finger = false; // the last pointer press was a finger
let lens = null; // the hover / focus view
let lensKey = null;
let timer = 0;
let modal = null; // the full-window view
let opener = null; // data-lookkey of what opened it
let table = { offersFor: () => [], playCard: () => {}, tapTable: () => false }; // screen.js's half
let hold = null; // a finger resting on a card: { timer, x, y }
let held = false; // the press now ending opened the view: its click means nothing more

const closest = (t, sel) => (t && t.closest ? t.closest(sel) : null);

/** A touch screen, or a screen last touched with a finger: say "tap", not "click". */
export function isTouch() {
  if (finger) return true;
  return typeof matchMedia === 'function' && matchMedia('(hover: none), (pointer: coarse)').matches;
}

/** The page's own test for "the first tap chooses, the second plays" (kit app.js). */
const tapsTwice = () => finger || (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches);

function endHold() {
  if (hold) clearTimeout(hold.timer);
  hold = null;
}

function lensSource() {
  return lensKey ? document.querySelector(`#app [data-lookkey="${lensKey}"]`) : null;
}

/** Takes the view down; a card still being rested on may yet open it. */
function dropLens() {
  lensKey = null;
  if (lens) lens.hidden = true;
}

export function hideLens() {
  clearTimeout(timer);
  dropLens();
}

/**
 * With the symbols on, the strip already says what a card is: the view of a table or hand card is small and lies over
 * the rival's panel only, so your own panel (what you are collecting) stays in sight. Answers false where it cannot.
 */
function overRival(el) {
  if (currentLook() !== 'symbols' || window.innerWidth < 1100 || closest(el, '.side, .overlay')) return false;
  const panel = document.querySelector('#app .player--rival');
  if (!panel) return false;
  const r = panel.getBoundingClientRect();
  const top = Math.max(0, r.top);
  const height = Math.min(r.bottom, window.innerHeight) - top;
  if (height < 160) return false; // scrolled out of the window
  Object.assign(lens.style, { left: `${r.left}px`, width: `${r.width}px`, top: `${top}px`, height: `${height}px` });
  lens.style.setProperty('--bigh', `${height - 20}px`);
  return true;
}

function showLens(el) {
  if (modal) return;
  const card = el.dataset.look;
  if (!lens) {
    lens = document.createElement('div');
    lens.className = 'lens';
    lens.setAttribute('aria-hidden', 'true'); // the card's own label already names it
    document.body.appendChild(lens);
  }
  lensKey = el.dataset.lookkey;
  const r = el.getBoundingClientRect();
  // over the players' panels for the table and hand, over the table for a caught card: never on what is pointed at
  const inSide = !!closest(el, '.side, .overlay');
  const wide = window.innerWidth >= 1100; // the players stand beside the table from here up
  const left = wide ? inSide : r.left + r.width / 2 > window.innerWidth / 2;
  lens.removeAttribute('style');
  lens.classList.toggle('lens--left', left);
  lens.classList.toggle('lens--rival', overRival(el));
  lens.dataset.cards = currentLook();
  lens.innerHTML = bigHtml(card, currentLook());
  lens.hidden = false;
}

/** Opens the view once the pointer or keyboard focus has rested on the card; leaving closes it at once. */
function schedule(el) {
  const key = el.dataset.lookkey;
  if (key === lensKey && lens && !lens.hidden) return;
  hideLens();
  timer = setTimeout(() => {
    // the page may have redrawn or scrolled meanwhile: open it only for the same card, if it is still pointed at
    const now = el.isConnected ? el : document.querySelector(`#app [data-lookkey="${key}"]`);
    if (now && now.matches(':hover, :focus-visible')) showLens(now);
  }, REST_MS);
}

export function closeCloser() {
  if (!modal) return;
  modal.remove();
  modal = null;
  const app = document.getElementById('app');
  if (app) app.inert = false;
  const back = opener ? document.querySelector(`#app [data-lookkey="${opener}"]`) : null;
  opener = null;
  if (back && back.matches('button')) back.focus({ preventScroll: true });
}

function openCloser(card, from) {
  hideLens();
  closeCloser();
  const slot = from.closest('.hslot');
  const source = from.dataset.lookkey ? from : (slot && slot.querySelector('[data-lookkey]'));
  opener = source ? source.dataset.lookkey : null;
  modal = document.createElement('div');
  modal.className = 'closer';
  modal.dataset.cards = currentLook();
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', cardName(card));
  modal.innerHTML = `<div class="closer__box">${bigHtml(card, currentLook())}<div class="closer__acts">${table.offersFor(card).map((o) => `<button type="button" class="btn btn--primary closer__play" data-play="${o.card}">${esc(o.label)}</button>`).join('')}<button type="button" class="btn closer__close">Close</button></div></div>`;
  document.body.appendChild(modal);
  const app = document.getElementById('app');
  if (app) app.inert = true;
  modal.querySelector('.closer__close').focus({ preventScroll: true });
}

/** Installs the listeners once. `half`: what screen.js knows about the table (offersFor, playCard, tapTable). */
export function installCloser(half) {
  if (half) table = half;
  if (installed || typeof document === 'undefined' || !document.addEventListener) return;
  installed = true;

  // A mouse left lying on a card (a touch laptop) must not outrank a finger. The kit ranks a hovered card above a
  // tapped one and has no call to clear it: a finger press tells it the mouse has left the hand, and the hovers the
  // browser then reports for a mouse that has not moved (as cards shift under it) are stopped before they reach it.
  document.addEventListener('pointerdown', (e) => {
    finger = e.pointerType === 'touch';
    held = false;
    endHold();
    const on = finger && !modal && closest(e.target, '#app [data-look]');
    if (on) hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { hold = null; held = true; openCloser(on.dataset.look, on); }, HOLD_MS) };
    const card = finger && document.querySelector('#app .hand .card');
    if (card) card.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
  }, true);
  document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > HOLD_SLIP) endHold(); }, true);
  document.addEventListener('pointerup', () => { endHold(); if (held) setTimeout(() => { held = false; }, 400); }, true); // not every browser sends a click after a hold
  document.addEventListener('pointercancel', endHold, true);
  document.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // the browser's own press-and-hold menu for a picture
  document.addEventListener('contextmenu', (e) => { if (finger && closest(e.target, '[data-look], .closer')) e.preventDefault(); });
  document.addEventListener('pointerover', (e) => { if (finger && e.pointerType === 'mouse') e.stopPropagation(); }, true);
  // it opens when the pointer moves onto a card and rests there, not when the page redraws under a still pointer:
  // after a card is played the view stays out of the way of what the rival does next
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    finger = false; // the mouse has really moved: it is in charge again
    const el = closest(e.target, '#app [data-look]');
    if (el) schedule(el);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const from = closest(e.target, '[data-look]');
    if (from && !from.contains(e.relatedTarget)) hideLens();
  });
  document.addEventListener('focusin', (e) => {
    const el = closest(e.target, '#app [data-look]');
    if (el && el.matches(':focus-visible')) schedule(el);
  });
  document.addEventListener('focusout', (e) => {
    if (closest(e.target, '[data-look]')) hideLens();
  });
  document.addEventListener('click', (e) => {
    if (modal) {
      const play = closest(e.target, '[data-play]');
      if (play) { closeCloser(); table.playCard(play.dataset.play); } else if (e.target === modal || closest(e.target, '.closer__close')) closeCloser();
      return;
    }
    hideLens(); // a card was played, or something else was chosen
    const zoom = closest(e.target, '[data-zoom]');
    if (!zoom) return;
    if (zoom.dataset.table && tapsTwice() && table.tapTable(zoom.dataset.table)) return;
    openCloser(zoom.dataset.zoom, zoom);
  });
  document.addEventListener('keydown', (e) => {
    if (modal) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCloser(); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const all = [...modal.querySelectorAll('button')];
        all[(all.indexOf(document.activeElement) + (e.shiftKey ? all.length - 1 : 1)) % all.length].focus();
      }
      return;
    }
    if (e.key === 'Escape') hideLens();
  }, true);
  // not hideLens: pointing at or focusing a card can itself scroll it into view, and that must not stop it opening
  window.addEventListener('scroll', dropLens, { passive: true });

  // The page redraws itself after every action: keep the large view only while its card is still there.
  const app = document.getElementById('app');
  if (app && typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      if (!lensKey) return;
      if (!lensSource()) hideLens();
    }).observe(app, { childList: true });
  }
}
