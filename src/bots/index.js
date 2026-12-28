// index.js - the bot registry, by level name.
//
// A bot is { id, label, chooseAction(view, rng, ctx) -> action, offered?, fallback? }.
//   - `ctx` is { expired() }: true once a wall-clock budget is spent (only the Worker sets one).
//     `fallback` names the level the main thread uses instead of this bot when no Worker is available.
//   - `view` is viewFor(state, seat): never the full state.
//   - `rng` is the bot's own RNG object. A bot may keep no memory between calls except caches that do not
//     change its answers.
//   - It must return one of legalActionsFromView(view).

import { easyBot } from './easy.js';
import { mediumBot } from './medium.js';
import { hardBot } from './hard.js';

const REGISTRY = new Map();

export function registerBot(bot) {
  if (!bot || typeof bot.id !== 'string' || typeof bot.chooseAction !== 'function') {
    throw new Error('A bot needs an id and a chooseAction(view, rng) function');
  }
  REGISTRY.set(bot.id, bot);
}

export function getBot(level) {
  const bot = REGISTRY.get(level);
  if (!bot) throw new Error(`Unknown bot level "${level}". Known: ${[...REGISTRY.keys()].join(', ')}`);
  return bot;
}

export function botLevels() {
  return [...REGISTRY.values()].map((b) => ({ id: b.id, label: b.label, offered: b.offered !== false }));
}

registerBot(easyBot);
registerBot(mediumBot);
registerBot(hardBot);
