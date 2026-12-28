// assets.js - the game's half of the art plumbing: its id table and typed image helpers. The generic half
// (esc, loadManifest, img, chip ...) is the kit's. Keep the table in step with assets/manifest.json.

import { cardFace, fullDeck, OBJECTS, SEASONS, OMENS } from '../engine/index.js';
import { img } from '../kit/assets.js';

export { esc, loadManifest, useManifest, assetUrl, builtInIds, chip, img, installImageFallback, resetAssets } from '../kit/assets.js';

/** Star signs in the engine's order, as the art files name them. */
export const SIGN_SLUGS = ['ram', 'bull', 'twins', 'crab', 'lion', 'maiden', 'scales', 'scorpion', 'archer', 'goat', 'water-bearer', 'fish'];
export const slug = (name) => String(name).toLowerCase().replace(/\s+/g, '-');

const BUILT_IN = {
  'card-back': 'cards/card-back.webp',
  'card-back-clear-sky': 'cards/card-back-clear-sky.webp',
  'card-scribe': 'cards/card-scribe.webp',
  'large-scribe': 'cards/large-scribe.webp',
  'card-clear-sky': 'cards/card-clear-sky.webp',
  'large-clear-sky': 'cards/large-clear-sky.webp',
  favicon: 'favicon.png',
  'hero-wide': 'hero-wide.webp',
  'key-art-main': 'key-art-main.webp',
  'avatar-1': 'avatar-1.webp',
  'avatar-2': 'avatar-2.webp',
  'icon-scribe': 'icons/scribe.webp',
  'icon-closed-book': 'icons/closed-book.webp',
  'icon-clear-sky': 'icons/clear-sky.webp',
  'icon-quit': 'icons/quit.webp',
};
for (const c of fullDeck()) {
  BUILT_IN[cardFace(c)] = `cards/${cardFace(c)}.webp`;
  BUILT_IN[cardFace(c).replace('card-', 'large-')] = `cards/${cardFace(c).replace('card-', 'large-')}.webp`;
}
for (const s of SIGN_SLUGS) BUILT_IN[`icon-sign-${s}`] = `icons/sign-${s}.webp`;
for (const s of SEASONS) BUILT_IN[`icon-season-${slug(s)}`] = `icons/season-${slug(s)}.webp`;
for (const s of OBJECTS) BUILT_IN[`icon-object-${slug(s)}`] = `icons/object-${slug(s)}.webp`;
for (const s of OMENS) BUILT_IN[`icon-omen-${slug(s)}`] = `icons/omen-${slug(s)}.webp`;

/** The id -> file table, as a fresh object (the port's art.builtIn). */
export function builtInTable() {
  return { ...BUILT_IN };
}

/** An icon image; `alt` empty when the words beside it already say what it is. */
export function icon(id, { alt = '', cls = 'icon' } = {}) {
  return img(`icon-${id}`, { cls, alt, label: alt || id.replace(/^(sign|season|object|omen)-/, '') });
}

export function cardBackImg(cls = 'back') {
  return img('card-back', { cls, alt: '', label: 'Card back' });
}
