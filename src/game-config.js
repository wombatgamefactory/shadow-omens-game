// game-config.js - the one place a game's name, slug and public address live in code.

/** Display name. */
export const GAME_NAME = 'Shadow Omens';
/** kebab-case: repo name, storage keys, export file names, the analytics game_name. */
export const GAME_SLUG = 'shadow-omens';
/** One short strap line for the landing page hero. */
export const GAME_TAGLINE = 'Read the stars. Leave before the last page.';
/** Where the finished game is published (trailing slash). */
export const PUBLISH_URL = 'https://www.wombatgamefactory.com/shadow-omens-game/';
/** The rule book the landing page and the How to play dialog link to (a file under rules/). */
export const RULEBOOK_URL = 'rules/shadow-omens-rule-book-v4.pdf';
/** Footer line under the setup form (the bug report's build.version too). */
export const FOOTER_VERSION = '© 2026 Dean Morris. All rights reserved.';

/** The public contact address for bug reports (never a personal address). */
export const CONTACT_EMAIL = 'info@wombatgamefactory.com';

export const PLAYER_COUNTS = [2];
export const MAX_SEATS = 2;

/** The At-a-glance strip. */
export const AT_A_GLANCE = { players: '2', minutes: 'About 25', age: '10+' };

/** Prefix for localStorage keys and export file names. */
export const STORE_PREFIX = GAME_SLUG;
