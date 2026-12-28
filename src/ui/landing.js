// landing.js - this game's content for the kit's setup page: the hero art, the sub-line, the at-a-glance strip,
// the choice of how the cards are shown, and How to play. Pure string builders (the kit owns the form).

import { GAME_NAME, RULEBOOK_URL, AT_A_GLANCE } from '../game-config.js';
import { SIGNS, OBJECTS, SEASONS, OMENS, fullDeck, omenOf } from '../engine/index.js';
import { assetUrl, img, icon, esc, slug, SIGN_SLUGS } from './assets.js';
import { faceHtml } from './cards.js';
import { currentLook, setLook, LOOKS } from './look.js';
import { cardsInView } from './screen.js';

/**
 * The card shown as the sample of both looks: the first with no omen (so it gives nothing hidden away) that is not
 * lying in front of the player, so that How to play, opened in mid-game, never names what is on a card in play.
 */
export function sampleCard() {
  const inView = cardsInView();
  return fullDeck().find((c) => !omenOf(c) && !inView.includes(c));
}

const ICON_PLAYERS = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="13" cy="12" r="6" fill="#1d3431"/><path d="M3 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#1d3431"/><circle cx="28" cy="12" r="6" fill="#c9a24b"/><path d="M18 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#c9a24b"/></svg>';
const ICON_TIME = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="#1d3431" stroke-width="3"/><path d="M20 10v10l7 4" stroke="#c9a24b" stroke-width="3.4" stroke-linecap="round" fill="none"/></svg>';
const ICON_AGE = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="5" width="20" height="30" rx="3" fill="#c9a24b" transform="rotate(-10 17 20)"/><rect x="14" y="7" width="20" height="30" rx="3" fill="#1d3431" stroke="#c9a24b" stroke-width="1.5" transform="rotate(8 24 22)"/></svg>';

/** The .hero__sub sentence (plain text: the kit escapes it). */
export const SUB_LINE = 'A card game for two. Catch the pictures that match, and slip away before the Shadow Scribe closes his book. Play a bot, or a friend on the same screen.';

/** The at-a-glance strip: an inline SVG icon, a value and a label per item. */
export const STRIP = [
  { icon: ICON_PLAYERS, value: AT_A_GLANCE.players, label: 'Players' },
  { icon: ICON_TIME, value: AT_A_GLANCE.minutes, label: 'Minutes' },
  { icon: ICON_AGE, value: AT_A_GLANCE.age, label: 'Ages' },
];

// ---------- the hero ----------

export function heroHtml() {
  const wide = assetUrl('hero-wide');
  if (!wide) return `<div class="hero__art hero__art--plain"><p class="hero__title">${esc(GAME_NAME)}</p></div>`;
  const source = `<source media="(min-width: 700px)" srcset="${wide}">`;
  const fallback = img('key-art-main', { alt: GAME_NAME, cls: 'hero__img', label: GAME_NAME });
  return `<div class="hero__art"><picture>${source}${fallback}</picture></div>`;
}

// ---------- how the cards are shown ----------

const CHOICES = [
  { value: 'pictures', title: 'Pictures only', text: 'The full experience. Read each picture yourself: its season, its object and any hidden omen. No hints before you play.' },
  { value: 'symbols', title: 'With symbols', text: 'A strip down each card names its star sign, season, object and omen, and ticks mark the matches you can make. Easier to learn.' },
];

export function extraFieldsHtml() {
  const now = currentLook();
  return `<fieldset class="cardlooks"><legend>Cards</legend>
          <div class="cardlooks__choices">${CHOICES.map((c) => `<label class="lookopt">
            <input type="radio" name="cards" value="${c.value}"${c.value === now ? ' checked' : ''}>
            <span class="lookopt__box"><span class="lookopt__sample" aria-hidden="true">${faceHtml(sampleCard(), { look: c.value, name: false })}</span><span class="lookopt__text"><b>${c.title}</b><small>${c.text}</small></span></span>
          </label>`).join('')}</div>
          <p class="cardlooks__note">You choose this at the start of each game.</p>
        </fieldset>`;
}

const chosen = (form) => {
  const field = form && form.elements ? form.elements.cards : null;
  return field && LOOKS.includes(field.value) ? field.value : null;
};

export function readExtras(form) {
  return { cards: chosen(form) || currentLook() };
}

export function syncExtras(form) {
  const v = chosen(form);
  if (v) setLook(v);
}

// ---------- How to play (rule book v3, in its order) ----------

/** The 12 star signs in order: the icon's name and the word for it. */
const SIGN_FIGURES = ['the ram', 'the bull', 'the twins', 'the crab', 'the lion', 'the maiden', 'the scales', 'the scorpion', 'the archer', 'the sea-goat', 'the water-bearer', 'the fish'];

const namedIcons = (kind, names) => `<ul class="how__icons">${names.map((n) => `<li>${icon(`${kind}-${slug(n)}`)}<span>${n}</span></li>`).join('')}</ul>`;

export function howToPlayHtml(rules) {
  const third = !!rules && rules.SCRIBES === 'third';
  const sample = sampleCard();
  return `<div class="how">
    <p class="how__lead">Take cards by matching their star signs. Score them for their seasons, objects and omens. Quit to keep your points safe. Play four hands, and the most points wins.</p>

    <h3>Reading a card</h3>
    <div class="how__looks">
      <figure>${faceHtml(sample, { look: 'pictures' })}<figcaption><b>Pictures only.</b> Everything is in the picture.</figcaption></figure>
      <figure>${faceHtml(sample, { look: 'symbols' })}<figcaption><b>With symbols.</b> Star sign at the top, then season, object and any omen.</figcaption></figure>
    </div>
    <p>There are 48 cards: 12 star signs, with 4 cards each. The star sign is who is in the picture, the season is in the scenery, and the object is large, near the bottom right.</p>
    <p><b>Who's who.</b> Each star sign wears similar clothes on all four cards. Virgo is in green, Libra wears a blindfold and carries scales, and Aquarius has silver hair and lilac robes. Capricorn has a fish's tail, and Pisces is always two fish.</p>
    <ul class="how__icons how__icons--signs">${SIGNS.map((name, i) => `<li>${icon(`sign-${SIGN_SLUGS[i]}`)}<span>${name}<small>${SIGN_FIGURES[i]}</small></span></li>`).join('')}</ul>
    ${namedIcons('season', SEASONS)}
    ${namedIcons('object', OBJECTS)}
    <p>Only 12 of the cards have an omen. The comet and the Southern Cross are in the sky; the hares and ravens are hidden, woven, painted or carved into something.</p>
    ${namedIcons('omen', OMENS)}

    <h3>Set up a hand</h3>
    <p>5 cards each and 8 face up on the table, never two of the same star sign there. 3 Shadow Scribes are shuffled into the bottom ${third ? 'third' : 'half'} of the deck. The starter swaps each hand.</p>
    <p>The bar above the table shows how much of the deck is left. The Scribes are somewhere in the red part, and each one you draw is marked on it.</p>

    <h3>Your turn</h3>
    <p>Either <b>play</b> or <b>quit</b>.</p>
    <ol class="how__steps">
      <li><h4>Play a card</h4><p>If its star sign is on the table, take both cards. If not, your card stays on the table.</p></li>
      <li><h4>Draw a card</h4><p>If it is a Shadow Scribe, he goes beside the deck and you draw again.</p></li>
    </ol>
    <p>On a touch screen, tap a card to choose it and tap again to play it. Hold any card to see it large.</p>
    <p><b>Or quit</b>, at the start of your turn instead of playing. You keep the points you have, but take no more turns in this hand. Your rival may carry on alone. When both have quit, the hand ends.</p>

    <h3>The third Scribe</h3>
    <p class="how__warn">When the third Scribe is drawn, the hand ends at once. <b>Whoever drew him loses this hand's card points, and only those:</b> points from earlier hands and Clear Sky cards are kept. The other player still scores, even if they had not quit.</p>

    <h3>Clear Sky</h3>
    <p>Take the last card on the table and you win a Clear Sky: <b>2 points at the end of the game</b>. You keep it even if you draw the third Scribe.</p>

    <h3>Scoring</h3>
    <p>One card can count in several matches.</p>
    <table class="how__table">
      <thead><tr><th scope="col">Match</th><th scope="col">Points</th></tr></thead>
      <tbody>
        <tr><th scope="row">5 cards of one season, or of one object <small>(your largest set only)</small></th><td>1</td></tr>
        <tr><th scope="row">Each extra card in that set <small>(6 score 2, 7 score 3, and so on)</small></th><td>+1</td></tr>
        <tr><th scope="row">All 3 cards of one season and object</th><td>5</td></tr>
        <tr><th scope="row">2 cards with the same omen</th><td>1</td></tr>
        <tr><th scope="row">All 3 cards with the same omen</th><td>5</td></tr>
        <tr><th scope="row">Each Clear Sky, at the end of the game</th><td>2</td></tr>
      </tbody>
    </table>

    <h3>End of the game</h3>
    <p>After four hands, add the Clear Sky points. The most points wins. If you are tied, share the win.</p>
    <p class="how__link"><a href="${RULEBOOK_URL}" target="_blank" rel="noopener" data-action="rulebook">Read the full rule book</a></p>
  </div>`;
}
