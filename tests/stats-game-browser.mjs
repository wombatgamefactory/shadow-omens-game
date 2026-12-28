// stats-game-browser.mjs - this game's own stats checks in the real page: the fields of its stored record, its CSV
// columns, its section of the stats screen, its analytics parameters and its bug-report action log. The kit's checks are
// tests/kit/stats-browser.mjs, which runs this file when it has finished.
// Run: node tests/stats-game-browser.mjs [--require] [--part=bots,human]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib.mjs';
import { requireChromium, serveRepo, partFilter } from './kit/browser-lib.mjs';
import { pageKit } from './kit/page-kit.mjs';
import { STORED_NAMES } from './game-support.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { check, done } = suite('stats-game-browser');
const part = partFilter();

const chromium = await requireChromium('stats-game-browser');
const { base: BASE, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const pageErrors = [];
const K = pageKit({ browser, base: BASE, problems: [] });
const { setup, finishBots, humanStep, newStats, events, storedGames } = K;

async function newPage(width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  await ctx.route(/cdn-cookieyes\.com|googletagmanager\.com|google-analytics\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  return page;
}
/** Opens the setup page, picks the cards, and starts. */
async function startWith(page, cards, types, seed) {
  await page.goto(`${BASE}?botdelay=0&seed=${seed}`);
  await page.waitForSelector('#setup-form');
  await page.check(`input[name=cards][value=${cards}]`, { force: true });
  await setup(page, { players: 2, types, delay: 0, reload: false });
}
const download = async (page, selector) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  return fs.readFileSync(await dl.path(), 'utf8');
};

// ---------- an all-bot game in pictures: the record, the CSV, the screen and the events ----------
if (part('bots')) {
  const page = await newPage();
  await startWith(page, 'pictures', ['easy', 'easy'], 31);
  await finishBots(page);
  const [g] = await storedGames(page, STORED_NAMES.storeKey);
  check('store: the record says pictures, with quits, catches, Clear Sky and points by kind', !!g && g.cards === 'pictures'
    && ['quit_hands', 'caught_hands', 'clear_sky', 'set_points', 'trio_points', 'omen_points', 'lost_points'].every((k) => Array.isArray(g[k]) && g[k].length === 2 && g[k].every(Number.isInteger)));
  check('store: the points by kind and Clear Sky add up to the totals', !!g && g.totals.every((t, s) => t === g.set_points[s] + g.trio_points[s] + g.omen_points[s] + 2 * g.clear_sky[s]));
  await page.click('.end [data-action=open-stats]');
  await page.waitForSelector('.dialog .st');
  const text = await page.textContent('.dialog');
  check('stats: the section is there and, with no person, says there is nothing to compare', /Pictures, Scribes and points/.test(text) && /nothing to compare/.test(text) && /Easy bot/.test(text));
  const csv = (await download(page, '[data-action=export-csv]')).trim().split('\n');
  const head = csv[0].split(',');
  check('export: the csv carries the game\'s columns equal to the store', !!g && csv[1].split(',')[head.indexOf('cards')] === 'pictures' && csv[1].split(',')[head.indexOf('quit_hands')] === g.quit_hands.join(' '));
  const ev = await events(page);
  const start = ev.find((c) => c[1] === 'game_start')[2];
  const end = ev.find((c) => c[1] === 'game_end')[2];
  check('analytics: card_look on game_start and game_end, no quit or caught count without a person', start.card_look === 'pictures' && end.card_look === 'pictures' && !('hands_quit' in end) && !('hands_caught' in end), JSON.stringify(end));
  await page.close();
}

// ---------- a person starts in pictures, switches in mid-game, reports a bug, and finishes ----------
if (part('human')) {
  const page = await newPage(1440);
  await startWith(page, 'pictures', ['human', 'easy'], 41);
  const s = newStats();
  for (let guard = 0; guard < 900 && s.plays < 4; guard++) await humanStep(page, s);
  await page.click('[data-look-switch="symbols"]');
  await page.keyboard.press('Control+Shift+B');
  await page.waitForSelector('#bug-form');
  const rep = JSON.parse(await download(page, '#bug-form button[type=submit]'));
  check('bug: a one-person report is the seat\'s view: no rival hand, deck or seed', rep.gameMode === 'seat-view' && !('hands' in rep.game) && !('draw' in rep.game) && rep.controller.seed === null && !/[?&]seed=/.test(rep.environment.url));
  check('bug: the action log has plays', rep.actionLog.some((a) => a.kind === 'play'));
  await page.keyboard.press('Escape');
  for (let guard = 0; guard < 3000; guard++) if ((await humanStep(page, s)) === 'end') break;
  const [g] = await storedGames(page, STORED_NAMES.storeKey);
  check('store: the record holds the look switched to', !!g && g.cards === 'symbols' && g.seats[0].type === 'human');
  const ev = await events(page);
  const start = ev.find((c) => c[1] === 'game_start')[2];
  const end = ev.find((c) => c[1] === 'game_end')[2];
  check('analytics: game_start says pictures, game_end says symbols and counts the person\'s quits and catches', !!g && start.card_look === 'pictures' && end.card_look === 'symbols' && end.hands_quit === g.quit_hands[0] && end.hands_caught === g.caught_hands[0], JSON.stringify(end));
  await page.setViewportSize({ width: 390, height: 2400 });
  await page.click('.end [data-action=open-stats]');
  await page.waitForSelector('.dialog .st');
  check('stats: a person\'s game shows under "With symbols"', /With symbols/.test(await page.textContent('.dialog .st')));
  const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - document.documentElement.clientWidth, dialog: document.querySelector('.dialog').scrollWidth - document.querySelector('.dialog').clientWidth }));
  check('390px: the section does not widen the page or the dialog', wide.page <= 0 && wide.dialog <= 0, JSON.stringify(wide));
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'stats-section-390.png') });
  await page.close();
}

check('no uncaught page errors', pageErrors.length === 0, pageErrors.join(' | '));
await browser.close();
close();
done();
