// rules.js - constants, the VARIANTS table (one switch), resolveVariants(), rulesCode() and deriveParams().
// Rule numbers (R1.1 ..., RV1) are those of the game's numbered rules.

/** Tunable numbers. Mutable on purpose so a probe can change a value and every new game picks it up. */
export const CONSTANTS = {
  PLAYERS: 2,
  HANDS: 4, // R9.3
  HAND_SIZE: 5, // R2.2
  TABLE_SIZE: 8, // R2.2
  SCRIBES: 3, // R1.2
  SAME_FROM: 5, // R8.1: the largest group of one season or object scores count - 4 from 5 cards
  TRIO: 5, // R8.3
  OMEN_PAIR: 1, // R8.4
  OMEN_ALL: 5, // R8.4
  CLEAR_SKY: 2, // R4.3: points at the end of the game
  TOP_CARDS: { half: 15, third: 20 }, // RV1: cards of the 30-card draw pile left above the part with the Scribes
};

/** The one Playtest switch (RV1). */
export const VARIANTS = [
  { id: 'V1', name: 'SCRIBES', code: 'scr', values: ['half', 'third'], implemented: ['half', 'third'],
    default: 'half', rule: 'RV1', label: 'Shadow Scribes go in',
    valueLabels: { half: 'Bottom half of the deck', third: 'Bottom third of the deck' },
    description: 'The three Shadow Scribes are shuffled into the bottom half (15 cards) or the bottom third (10 cards) of the deck.' },
];

export const DEFAULT_RULES = Object.fromEntries(VARIANTS.map((v) => [v.name, v.default]));

/** Merges overrides onto the defaults and validates. Throws on an unknown name or value. */
export function resolveVariants(overrides = {}) {
  const byName = new Map(VARIANTS.map((v) => [v.name, v]));
  for (const key of Object.keys(overrides || {})) {
    if (!byName.has(key)) throw new Error(`Unknown rule "${key}". Known rules: ${VARIANTS.map((v) => v.name).join(', ')}`);
  }
  const rules = {};
  for (const def of VARIANTS) {
    const value = overrides && Object.prototype.hasOwnProperty.call(overrides, def.name) ? overrides[def.name] : DEFAULT_RULES[def.name];
    if (!def.values.includes(value)) throw new Error(`${def.name} must be one of ${def.values.join(', ')}, got ${JSON.stringify(value)}`);
    rules[def.name] = value;
  }
  return rules;
}

/** 'std' for the standard rules, else 'scr-third'. */
export function rulesCode(rules) {
  const parts = VARIANTS.filter((d) => rules[d.name] !== d.default).map((d) => `${d.code}-${rules[d.name]}`);
  return parts.length ? parts.join('+') : 'std';
}

/** The numbers a rules object implies (stored at state.params). */
export function deriveParams(rules, n) {
  if (n !== CONSTANTS.PLAYERS) throw new Error(`This game needs ${CONSTANTS.PLAYERS} players, got ${n}`);
  return {
    n,
    hands: CONSTANTS.HANDS,
    handSize: CONSTANTS.HAND_SIZE,
    tableSize: CONSTANTS.TABLE_SIZE,
    scribes: CONSTANTS.SCRIBES,
    topCards: CONSTANTS.TOP_CARDS[rules.SCRIBES], // cards above the part that holds the Scribes (R2.5, RV1)
  };
}
