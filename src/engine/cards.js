// cards.js - the 48 zodiac cards. A card id is the card's number as a string, '1' to '48' (R1.4; strings because the
// page and the kit's tests hold card ids as strings): star sign = floor((n-1)/4), season = (n-1) % 4. A Shadow Scribe
// in the draw pile is written '0' (SCRIBE). Scribes and Clear Sky cards are counters, never cards in a hand.
//
// Art: cardFace(id) is the manifest id of the picture, 'card-01' to 'card-48'.

export const SCRIBE = '0';
export const CARD_COUNT = 48;

/** Star signs in order (R1.7). */
export const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const OBJECTS = ['Lantern', 'Skull', 'Key', 'Hourglass'];
export const OMENS = ['Comet', 'Southern Cross', 'Hare', 'Raven'];

// [title, object, omen] in id order (R1.8).
const ROWS = [
  ['The Sleeping Sentry', 'Hourglass', null],
  ['The False Alarm', 'Lantern', null],
  ['The Open Gate', 'Key', null],
  ['The Fallen Comrade', 'Skull', 'Raven'],
  ['The Buried Secret', 'Skull', null],
  ['The Wrong Turning', 'Key', 'Southern Cross'],
  ['The Lost Calf', 'Lantern', null],
  ['The Empty Chair', 'Hourglass', null],
  ['The Shared Secret', 'Key', null],
  ['The Missing Shadow', 'Skull', null],
  ['The Parting', 'Hourglass', null],
  ['The Sign in the Sky', 'Lantern', 'Southern Cross'],
  ['The Warning Light', 'Lantern', null],
  ['The Rising Tide', 'Hourglass', null],
  ['The Faces Below', 'Skull', 'Southern Cross'],
  ['The Locked Door', 'Key', null],
  ['The Long Sleep', 'Hourglass', null],
  ['The Dying Flame', 'Lantern', null],
  ['The Uninvited Guest', 'Key', 'Hare'],
  ['The Fallen Rival', 'Skull', null],
  ['The Cold Proposal', 'Skull', null],
  ['The Forbidden Garden', 'Key', null],
  ['The Thing in the Corn', 'Lantern', null],
  ['The Long Wait', 'Hourglass', 'Hare'],
  ['The Thumb on the Scale', 'Key', 'Raven'],
  ['The Verdict', 'Skull', null],
  ['The Broken Balance', 'Hourglass', null],
  ['The Lifted Blindfold', 'Lantern', null],
  ['The Listener', 'Lantern', null],
  ['The Poisoned Cup', 'Hourglass', 'Raven'],
  ['The Unquiet Grave', 'Skull', null],
  ['The Burning Letter', 'Key', null],
  ['The Loosed Arrow', 'Hourglass', null],
  ['The Stayed Hand', 'Lantern', 'Comet'],
  ['The Vanished Trail', 'Key', null],
  ['The Wild Hunt', 'Skull', null],
  ['The Prophecy', 'Skull', 'Comet'],
  ['The Missed Star', 'Key', null],
  ['The Secret Dance', 'Lantern', null],
  ['The Scattered Pages', 'Hourglass', null],
  ['The Voice in the Well', 'Key', null],
  ['The Last Drop', 'Skull', null],
  ['The Overflowing Cup', 'Hourglass', 'Comet'],
  ['The Frozen Fountain', 'Lantern', null],
  ['The Stolen Glance', 'Lantern', 'Hare'],
  ['The Midnight Waltz', 'Hourglass', null],
  ['The Bitter Quarrel', 'Skull', null],
  ['The Thin Ice', 'Key', null],
];

const ID = /^([1-9]|[1-3][0-9]|4[0-8])$/;

/** True if `card` is a card id (a string '1' to '48'; a Scribe is not a card). */
export const isCard = (card) => typeof card === 'string' && ID.test(card);

/** A card id from a string or a number, else null. */
export const toCard = (card) => {
  const id = typeof card === 'number' ? String(card) : card;
  return isCard(id) ? id : null;
};

/** Star sign index 0 to 11. */
export const signOf = (card) => Math.floor((card - 1) / 4);
export const signName = (card) => SIGNS[signOf(card)];
export const seasonOf = (card) => SEASONS[(card - 1) % 4];
export const objectOf = (card) => ROWS[card - 1][1];
export const omenOf = (card) => ROWS[card - 1][2];

/** The title printed on the card: the only name an event line or a refusal may use (R10.4). */
export const cardName = (card) => ROWS[card - 1][0];

/** Everything about one card, as plain data. */
export const cardInfo = (card) => ({
  id: String(card), title: cardName(card), sign: signName(card), signIndex: signOf(card),
  season: seasonOf(card), object: objectOf(card), omen: omenOf(card),
});

export const cardFace = (card) => `card-${String(card).padStart(2, '0')}`;

export const fullDeck = () => Array.from({ length: CARD_COUNT }, (_, i) => String(i + 1));

export const sortCards = (cards) => [...cards].sort((a, b) => a - b);
