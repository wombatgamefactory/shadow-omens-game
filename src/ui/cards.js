// cards.js - the ONE card builder, with its two looks, and the large view's contents.
//
// 'pictures': the picture in a slim frame, with the card's name.
// 'symbols':  the same picture with the strip of the printed small cards on its left: the star sign on cream, then
//             the season, the object and any omen on the season's colour.
// With the symbols off nothing about a card's season, object or omen is written into the markup at all (no strip,
// class, label or alt text), so it is hidden from screen readers and tooltips as well as from sight.

import { cardName, cardFace, signName, signOf, seasonOf, objectOf, omenOf } from '../engine/index.js';
import { esc, img, icon, slug, SIGN_SLUGS } from './assets.js';

const PLAIN_OMEN = { Comet: 'comet', 'Southern Cross': 'Southern Cross', Hare: 'hare', Raven: 'raven' };

/** "a summer lantern", "an autumn key with a hare": the rule book's way of saying what a card gives. */
export function gives(card) {
  const season = seasonOf(card).toLowerCase();
  const omen = omenOf(card);
  const article = /^[aeiou]/.test(season) ? 'an' : 'a';
  return `${article} ${season} ${objectOf(card).toLowerCase()}${omen ? ` with a ${PLAIN_OMEN[omen]}` : ''}`;
}

/** "Lion, autumn, key, hare". */
export function symbolsText(card) {
  const omen = omenOf(card);
  return [signName(card), seasonOf(card).toLowerCase(), objectOf(card).toLowerCase(), ...(omen ? [PLAIN_OMEN[omen]] : [])].join(', ');
}

/** The accessible name of a card: its title, and its symbols only when they are on show. */
export function cardLabel(card, look) {
  return look === 'symbols' ? `${cardName(card)}: ${symbolsText(card)}` : cardName(card);
}

function stripHtml(card) {
  const omen = omenOf(card);
  return `<span class="zc__strip" aria-hidden="true"><span class="zc__sign">${icon(`sign-${SIGN_SLUGS[signOf(card)]}`)}</span><span class="zc__col s-${slug(seasonOf(card))}">${icon(`season-${slug(seasonOf(card))}`)}${icon(`object-${slug(objectOf(card))}`)}${omen ? icon(`omen-${slug(omen)}`, { cls: 'icon icon--omen' }) : ''}</span></span>`;
}

/**
 * One card face.
 * @param {string} card
 * @param {object} o  look: 'pictures' | 'symbols'; name: show the title under the picture; alt: the picture's
 *                    alt text (left empty when the button around it already carries the label); cls: extra class
 */
export function faceHtml(card, { look, name = true, alt = '', cls = '' } = {}) {
  const art = img(cardFace(card), { cls: 'zc__art', alt, label: cardName(card) });
  return `<span class="zc zc--${look}${cls ? ` ${cls}` : ''}" data-face="${cardFace(card)}"><span class="zc__body">${look === 'symbols' ? stripHtml(card) : ''}<span class="zc__pic">${art}</span></span>${name ? `<span class="zc__name" aria-hidden="true">${esc(cardName(card))}</span>` : ''}</span>`;
}

/** The large view of a card: the big picture, its name and, with symbols on, its symbols in words. */
export function bigHtml(card, look) {
  const omen = omenOf(card);
  const item = (id, word) => `<li>${icon(id)}<span>${esc(word)}</span></li>`;
  const legend = look === 'symbols'
    ? `<ul class="big__syms">${item(`sign-${SIGN_SLUGS[signOf(card)]}`, signName(card))}${item(`season-${slug(seasonOf(card))}`, seasonOf(card))}${item(`object-${slug(objectOf(card))}`, objectOf(card))}${omen ? item(`omen-${slug(omen)}`, omen) : ''}</ul>`
    : '';
  return `<figure class="big" data-face="${cardFace(card)}">
    <div class="big__pic">${img(cardFace(card).replace('card-', 'large-'), { cls: 'big__art', alt: cardName(card), label: cardName(card) })}</div>
    <figcaption><b class="big__name">${esc(cardName(card))}</b>${legend}</figcaption>
  </figure>`;
}
