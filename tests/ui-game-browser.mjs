// ui-game-browser.mjs - this game's own browser checks: the pictures-only secrets (and that the check fails on a
// planted leak), the rival's hand and drawn cards, the two looks, the hints, looking closer,
// that nothing lies on a card picture, that your own panel stays in sight while you point at your hand,
// the one-window fit with a full table, and the Quit button. The shell checks are the kit's (tests/kit/ui-browser.mjs),
// which runs this file when it has finished (tests/game-support.mjs GAME_BROWSER_SUITES).
// The page's game is mirrored in Node with the same seed (the Easy bot is deterministic), so the test knows what is
// hidden from the player at every decision.
// Needs Playwright (see tests/kit/browser-lib.mjs); prints SKIPPED without it, or exits 1 with --require.
// Run: node tests/ui-game-browser.mjs [--require] [--part=secrets,plant,switch,closer,cover,fit,quit]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib.mjs';
import { requireChromium, serveRepo, partFilter, copyTree } from './kit/browser-lib.mjs';
import { createController } from '../src/kit/controller.js';
import { getValidActions, signOf, cardFace, cardName, scorePile, SCRIBE } from '../src/engine/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = fs.mkdtempSync(path.join(os.tmpdir(), 'shadow-omens-ui-shots-'));
const { check, done } = suite('ui-game-browser');
const part = partFilter();

/** Any season, object or omen named in markup: a word, an icon or a strip class. No card title holds one. */
const NAMES_A_SYMBOL = /\b(spring|summer|autumn|winter|lantern|skull|key|hourglass|comet|southern cross|hare|raven)s?\b|icon-(sign|season|object|omen)-|icons\/(sign|season|object|omen)-|zc__strip|zc--symbols|data-cards="symbols"|can-take|match-tick|you can take it|it has a match/i;

const chromium = await requireChromium('ui-game-browser');
const { base: BASE, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const problems = [];

/** Records every card picture that is ever put into the page, however briefly. */
const WATCH = () => {
  window.__seen = new Set();
  const note = (el) => {
    for (const x of [el, ...el.querySelectorAll('[data-face], [data-asset], img[src]')]) {
      for (const v of [x.dataset && x.dataset.face, x.dataset && x.dataset.asset, x.getAttribute && x.getAttribute('src')]) {
        const m = v && /(?:card|large)-(\d\d)/.exec(v);
        if (m) window.__seen.add(`card-${m[1]}`);
      }
    }
  };
  new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (n.nodeType === 1) note(n); })
    .observe(document, { childList: true, subtree: true });
};

async function newPage(w = 1280, h = 800, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...opts });
  await ctx.addInitScript(WATCH);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${w}] ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`[${w}] HTTP ${r.status()} ${r.url()}`); });
  return page;
}

async function start(page, { base = BASE, seed = 5, look = 'symbols', types = ['human', 'easy'], delay = 0 } = {}) {
  await page.goto(`${base}?seed=${seed}&botdelay=${delay}`);
  await page.waitForSelector('#setup-form');
  await page.check(`input[name=cards][value=${look}]`, { force: true });
  for (let i = 0; i < types.length; i++) await page.selectOption(`select[name=type${i}]`, types[i]);
  await page.evaluate(() => window.__seen.clear()); // the setup page shows a sample card before anything is dealt
  await page.click('#start');
  await page.waitForSelector('.hand .card, .cover');
}

/** The same game in Node: same seed, same seats, so the same deals and the same Easy bot. */
function mirrorOf(seed, types = ['human', 'easy']) {
  const ctl = createController({ seats: types.map((type) => ({ type, name: '' })), seed, autoPlayForced: false });
  ctl.runBots();
  return ctl;
}

/** Everything in the page that is not a filed caught card: the table, hand, hints, log and both large views. */
const openMarkup = (page) => page.evaluate(() => {
  const app = document.getElementById('app').cloneNode(true);
  for (const e of app.querySelectorAll('.side .player, .side .pad, .reck, .end .pad, .ranking')) e.remove();
  const views = [...document.querySelectorAll('.lens:not([hidden]), .closer')].map((e) => e.outerHTML).join('');
  return app.outerHTML + views;
});

const pageHand = (page) => page.$$eval('.hand .card', (els) => els.map((e) => e.dataset.card));
const waitTurn = (page) => page.waitForSelector('.hand .card.is-legal, #continue, .end--game', { timeout: 20000 });
const overBy = (page) => page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth, document.documentElement.scrollHeight - window.innerHeight]);
/** The turn's parts that do not lie wholly inside the window. */
const outside = (page) => page.evaluate(() => ['.statusbar', '.deckbar', '.felt', '.handbox', '.quitbox', '.player--rival', '.player--me', '.guide'].filter((s) => {
  const e = document.querySelector(s);
  if (!e) return true;
  const r = e.getBoundingClientRect();
  return r.left < -0.5 || r.top < -0.5 || r.right > window.innerWidth + 0.5 || r.bottom > window.innerHeight + 0.5;
}));

/**
 * Plays up to `limit` decisions, scanning at each. `scan.symbols` looks for named symbols (pictures only),
 * `scan.points` hovers cards as well. Returns what was found.
 */
async function sweep(page, ctl, { limit = 200, symbols = true, hover = 4 } = {}) {
  const found = { decisions: 0, named: '', hidden: '', desync: '', scroll: 0, out: '' };
  while (found.decisions < limit) {
    await waitTurn(page);
    if (await page.locator('.end--game').count()) break;
    if (await page.locator('#continue').count()) {
      await page.evaluate(() => window.__seen.clear()); // the old hand's cards go back into the deck: they are hidden again
      await page.click('#continue');
      continue;
    }
    const st = ctl.state;
    found.decisions++;
    const mine = await pageHand(page);
    if (JSON.stringify(mine) !== JSON.stringify(st.hands[0]) && !found.desync) found.desync = `${mine} v ${st.hands[0]}`;
    const secret = [...st.hands[1], ...st.draw.filter((c) => c !== SCRIBE)].map(cardFace);
    const scan = async () => {
      const html = await openMarkup(page);
      if (symbols) { const m = html.match(NAMES_A_SYMBOL); if (m && !found.named) found.named = `"${m[0]}" in …${html.slice(Math.max(0, m.index - 80), m.index + 40)}…`; }
      const seen = await page.evaluate(() => [...window.__seen]);
      const leak = secret.filter((id) => seen.includes(id) || html.includes(id));
      if (leak.length && !found.hidden) found.hidden = `${leak[0]} at decision ${found.decisions}`;
    };
    await scan();
    if (hover && found.decisions % hover === 1) {
      const cards = page.locator('.hand .card');
      await cards.nth(found.decisions % 5).hover();
      await page.waitForSelector('.lens:not([hidden])', { timeout: 3000 }).catch(() => {});
      await scan();
      await page.locator('.tcard').first().hover();
      await page.waitForSelector('.lens:not([hidden])', { timeout: 3000 }).catch(() => {});
      await scan();
      await page.locator('.tcard').first().click();
      await scan();
      await page.keyboard.press('Escape');
      await page.mouse.move(1, 1);
    }
    const [x, y] = await overBy(page);
    found.scroll = Math.max(found.scroll, x, y);
    const out = await outside(page);
    if (out.length && !found.out) {
      const tall = await page.evaluate(() => ['.statusbar', '.felt', '.handbox', '.hslot', '.quitbox', '.preview'].map((s) => `${s} ${Math.round(document.querySelector(s).getBoundingClientRect().height)}`));
      found.out = `${out.join(' ')} at decision ${found.decisions}: ${tall.join(', ')}`;
    }
    // what has appeared so far is public or our own; start afresh for the rival's turn
    await page.evaluate(() => window.__seen.clear());
    const card = st.hands[0][0];
    await page.locator(`.hand .card[data-card="${card}"]`).click();
    ctl.play({ type: 'play', card });
    ctl.runBots();
  }
  return found;
}

// ---------- pictures only: a whole game ----------
if (part('secrets')) {
  const page = await newPage();
  await start(page, { seed: 5, look: 'pictures' });
  const found = await sweep(page, mirrorOf(5));
  check('mirror: the page\'s game and the Node game stayed the same', !found.desync && found.decisions > 30, `${found.decisions} decisions; ${found.desync}`);
  check('pictures only: the table, hand, hints, large views and log name no season, object or omen of an uncaught card, at any decision of a whole game', !found.named, found.named);
  check('secrets: the rival\'s hand, the deck and the cards they draw are never put in the page', !found.hidden, found.hidden);
  check('1280 x 800: through a whole game the page never scrolls, and the table, hand, Quit and both players are inside the window', found.scroll <= 0 && !found.out, `${found.scroll}px; ${found.out}`);
  check('the game reached its end', (await page.locator('.end--game').count()) === 1);
  await page.context().close();
}

// ---------- the check above fails on a planted leak ----------
if (part('plant')) {
  const PLANTS = [
    ['a label that names the symbols', 'return look === \'symbols\' ? `${cardName(card)}: ${symbolsText(card)}` : cardName(card);', 'return `${cardName(card)}: ${symbolsText(card)}`;'],
    ['a strip drawn but hidden from sight', '${look === \'symbols\' ? stripHtml(card) : \'\'}', '${stripHtml(card)}'],
    ['the table ticks shown with the pictures only', 'look === \'symbols\' && vm.myTurn', 'vm.myTurn', 'src/ui/components.js'],
    ['the hand ticks shown with the pictures only', 'look === \'symbols\' && legal', 'legal', 'src/ui/components.js'],
  ];
  for (const [what, from, to, where = 'src/ui/cards.js'] of PLANTS) {
    const site = fs.mkdtempSync(path.join(os.tmpdir(), 'shadow-omens-plant-'));
    copyTree(ROOT, site);
    const file = path.join(site, where);
    const source = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, source.replace(from, to));
    const srv = await serveRepo(site);
    const page = await newPage();
    await start(page, { base: srv.base, seed: 5, look: 'pictures' });
    const found = await sweep(page, mirrorOf(5), { limit: 4, hover: 0 });
    check(`planted leak (${what}): the pictures-only check catches it`, source.includes(from) && !!found.named, found.named.slice(0, 80) || 'nothing found');
    await page.context().close();
    srv.close();
    fs.rmSync(site, { recursive: true, force: true });
  }
}

// ---------- the hints in each look, the deck bar, and no switch between the looks in the game ----------
if (part('switch')) {
  const page = await newPage();
  await start(page, { seed: 9, look: 'symbols' });
  await waitTurn(page); // the bot may start the hand
  const ctl = mirrorOf(9);
  const places = () => page.$$eval('.place', (els) => els.map((e) => `${e.dataset.slot}:${e.querySelector('.tcard') ? e.querySelector('.tcard').dataset.table : ''}`).join(' '));
  const st = ctl.state;
  // a card of the hand that would take one on the table
  let tries = 0;
  const played = [];
  const taker = () => st.hands[0].find((c) => st.table.some((t) => signOf(t) === signOf(c)));
  while (!taker() && tries++ < 6) {
    const c = st.hands[0][0];
    played.push(c);
    await page.locator(`.hand .card[data-card="${c}"]`).click();
    ctl.play({ type: 'play', card: c });
    ctl.runBots();
    await waitTurn(page);
  }
  const card = taker();
  const takes = st.table.find((t) => signOf(t) === signOf(card));
  const canTake = st.table.filter((t) => st.hands[0].some((c) => signOf(c) === signOf(t))).sort().join();
  const ticked = () => page.$$eval('.tcard.can-take', (els) => els.filter((e) => e.querySelector('.match-tick').getBoundingClientRect().width > 15).map((e) => e.dataset.table).sort().join());
  const atRest = await ticked();
  check('ticks, symbols: every card you can take is ticked before you point at anything', atRest === canTake && canTake !== '', `${atRest} v ${canTake}`);
  await page.locator(`.hand .card[data-card="${card}"]`).hover();
  const hands = st.hands[0].filter((c) => st.table.some((t) => signOf(t) === signOf(c))).join();
  const inHand = await page.$$eval('.hand .card.can-take', (els) => els.filter((e) => e.querySelector('.match-tick').getBoundingClientRect().width > 15).map((e) => e.dataset.card).join());
  check('ticks, symbols: every hand card with a match is ticked too', inHand === hands && hands !== '', `${inHand} v ${hands}`);
  check('ticks, symbols: they stay while you point at a card', (await ticked()) === canTake);
  const symbols = await page.evaluate(() => ({ target: [...document.querySelectorAll('.tcard.is-target')].map((e) => e.dataset.table), line: document.querySelector('#preview').textContent }));
  check('hint, symbols: pointing at a hand card marks the table card it takes and says what it adds', symbols.target.join() === takes && symbols.line.startsWith(`Takes ${cardName(takes)}.`) && /points?|no new points/.test(symbols.line), JSON.stringify(symbols));
  const before = { places: await places(), hand: (await pageHand(page)).join(), status: await page.textContent('.statusbar__now') };
  const drawn = await page.evaluate(() => [document.querySelectorAll('.deckbar i').length, document.querySelectorAll('.deckbar i.is-drawn').length, document.querySelector('.deck__words').textContent]);
  check('deck bar: 33 cells, the drawn ones dark, beside the count', drawn[0] === 33 && drawn[1] === 33 - st.draw.length && drawn[2] === `${st.draw.length} in the deck`, JSON.stringify(drawn));
  check('looks: there is no switch in the game', (await page.locator('[data-look-switch], .lookswitch').count()) === 0);
  // the same game again with the pictures only: chosen on the setup page
  await start(page, { seed: 9, look: 'pictures' });
  await waitTurn(page);
  for (const c of played) {
    await page.locator(`.hand .card[data-card="${c}"]`).click();
    await waitTurn(page);
  }
  const after = { places: await places(), hand: (await pageHand(page)).join(), status: await page.textContent('.statusbar__now') };
  check('looks: the same turn, the same hand and every card in the same place in both', JSON.stringify(before) === JSON.stringify(after), JSON.stringify([before, after]));
  check('looks: with pictures only no strip and no symbol is in the page, for eyes or screen readers', (await page.locator('.zc__strip:not(.thumb .zc__strip)').count()) === 0 && !NAMES_A_SYMBOL.test(await openMarkup(page)));
  await page.locator(`.hand .card[data-card="${card}"]`).hover();
  const pictures = await page.evaluate(() => ({ marks: document.querySelectorAll('.tcard.is-target, .gain, .can-take, .match-tick').length, line: document.querySelector('#preview').textContent }));
  check('hint, pictures: nothing is marked and only the card pointed at is named', pictures.marks === 0 && pictures.line === `${cardName(card)}. Click to play it.`, JSON.stringify(pictures));
  check('looks: the choice is remembered in the browser', (await page.evaluate(() => localStorage.getItem('shadow-omens-cards'))) === 'pictures');
  await page.locator(`.hand .card[data-card="${card}"]`).click();
  await waitTurn(page);
  check('looks: it stays after the next card is played', (await page.getAttribute('.table', 'data-cards')) === 'pictures');
  await page.reload();
  await page.waitForSelector('#setup-form');
  check('looks: the setup page then starts on the last choice', await page.isChecked('input[name=cards][value=pictures]'));
  await page.context().close();
}

// ---------- looking closer ----------
/** The large view and your own panel: is it up, how big is its picture, and what does it lie over? */
const lensState = (page) => page.evaluate(() => {
  const lens = document.querySelector('.lens');
  const up = !!lens && !lens.hidden;
  const box = up ? lens.querySelector('.big').getBoundingClientRect() : null;
  const art = up ? lens.querySelector('.big__art') : null;
  const hits = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return !!box && box.right > r.left + 0.5 && box.left < r.right - 0.5 && box.bottom > r.top + 0.5 && box.top < r.bottom - 0.5; };
  const rival = document.querySelector('.player--rival').getBoundingClientRect();
  return {
    up, natural: art ? art.naturalHeight : 0, height: art ? Math.round(art.getBoundingClientRect().height) : 0, syms: up ? lens.querySelectorAll('.big__syms li').length : 0,
    inWindow: !!box && box.top >= -0.5 && box.bottom <= window.innerHeight + 0.5 && box.left >= -0.5 && box.right <= window.innerWidth + 0.5,
    onTable: up && hits('.felt'), onHand: up && hits('.hand'), onMine: up && hits('.player--me'),
    inRival: !!box && box.left >= rival.left - 0.5 && box.right <= rival.right + 0.5 && box.top >= rival.top - 0.5 && box.bottom <= rival.bottom + 0.5,
    handPic: Math.round(document.querySelector('.hand .zc__pic').getBoundingClientRect().height),
  };
});
const lensUp = async (page) => {
  await page.waitForSelector('.lens:not([hidden]) .big__art', { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('.lens .big__art').complete);
  return lensState(page);
};
const isUp = (page) => page.evaluate(() => !!document.querySelector('.lens:not([hidden])'));

if (part('closer')) {
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    for (const look of ['pictures', 'symbols']) {
      const page = await newPage(w, h);
      await start(page, { seed: 5, look });
      await page.waitForSelector('.hand .card.is-legal');
      const card = page.locator('.tcard').first();
      await card.hover();
      const soon = await isUp(page);
      const lens = await lensUp(page);
      await page.mouse.move(1, 1);
      const gone = !(await isUp(page));
      check(`${w}px ${look}: the large view opens only after a short rest and closes at once on leaving`, !soon && lens.up && gone, JSON.stringify({ soon, gone }));
      if (look === 'pictures') {
        check(`${w}px pictures: pointing at a table card shows the large picture (at least 600 px tall), not over the table or hand, names the card only`, lens.natural === 1200 && lens.height >= 600 && lens.inWindow && !lens.onTable && !lens.onHand && lens.syms === 0, JSON.stringify(lens));
        // sweeping the pointer across the hand never flashes the view up
        let flashed = 0;
        for (let i = 0; i < 5; i++) {
          await page.locator('.hand .card').nth(i).hover();
          await page.waitForTimeout(60);
          if (await isUp(page)) flashed++;
        }
        check(`${w}px pictures: moving across the hand does not flash the view over the players' panels`, flashed === 0, `${flashed}`);
        await page.mouse.move(1, 1);
      } else {
        const seen = [];
        for (let i = 0; i < 5; i++) {
          await page.locator('.hand .card').nth(i).hover();
          const at = await page.evaluate(() => document.querySelector('#preview').textContent);
          const x = await lensUp(page);
          seen.push({ ...x, hint: /^(Takes |No .* on the table)/.test(at) });
        }
        check(`${w}px symbols: with a hand card pointed at, your own panel is not covered (the view lies inside the rival's panel)`, seen.every((x) => x.up && !x.onMine && x.inRival && x.inWindow && !x.onHand && !x.onTable), JSON.stringify(seen.find((x) => x.onMine || !x.inRival) || seen[0]));
        check(`${w}px symbols: that view names the symbols and is bigger than the card`, seen.every((x) => x.syms >= 3 && x.natural === 1200 && x.height >= x.handPic * 1.4), JSON.stringify(seen[0]));
        check(`${w}px symbols: the hint line is there at once, before the view opens`, seen.every((x) => x.hint));
        await page.mouse.move(1, 1);
      }
      // the keyboard follows the same rule
      await page.locator('.hand .card').first().focus();
      await page.keyboard.press('ArrowRight');
      const early = await isUp(page);
      const focused = await lensUp(page);
      await page.keyboard.press('Shift+Tab');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      check(`${w}px ${look}: keyboard focus opens the view after the same rest and closes it on leaving`, !early && focused.up && !focused.onHand && !(look === 'symbols' && focused.onMine) && !(await isUp(page)), JSON.stringify({ early, focused }));
      await card.click();
      const zoom = await page.evaluate(() => ({ h: Math.round(document.querySelector('.closer .big__art').getBoundingClientRect().height), inert: document.getElementById('app').inert }));
      await page.keyboard.press('Escape');
      check(`${w}px ${look}: clicking a table card fills the window with it; Escape closes and goes back to the card`, zoom.h >= 600 && zoom.inert && (await page.locator('.closer').count()) === 0 && await page.evaluate(() => !!document.activeElement && document.activeElement.classList.contains('tcard')), JSON.stringify(zoom));
      await page.context().close();
    }
  }
  const page = await newPage(390, 844, { hasTouch: true, isMobile: true });
  await start(page, { seed: 5, look: 'symbols' });
  const hand = (await pageHand(page)).join();
  await page.locator('.loupe').first().tap();
  check('touch: the magnifier on a hand card opens it large without playing it', (await page.locator('.closer .big__art').count()) === 1 && (await pageHand(page)).join() === hand && (await page.locator('.hand .card.is-selected').count()) === 0);
  await page.locator('.closer__close').tap();
  await page.locator('.hand .card').first().tap();
  check('touch: a card tapped once is chosen, not played', (await page.locator('.hand .card.is-selected').count()) === 1 && (await pageHand(page)).join() === hand);
  await page.locator('.tcard').first().tap();
  check('touch: tapping a table card opens it large, and no hover view is left behind', (await page.locator('.closer').count()) === 1 && (await page.locator('.lens:not([hidden])').count()) === 0);
  await page.locator('.closer__close').tap();
  await page.context().close();
}

// ---------- nothing lies on a card picture ----------
/** Every element whose box crosses a picture's box on the table or in the hand (its own card's wrappers aside). */
// Below 1100 px there is no column beside the table, so the large view a mouse asks for (by resting on a card) has to
// lie over something: there, and only there, the view itself is left out.
const onPictures = (page) => page.evaluate(() => {
  const found = [];
  const pictures = [...document.querySelectorAll('.felt .tcard .zc__pic, .hand .zc__pic')];
  const all = [...document.body.querySelectorAll('*')].filter((e) => {
    const st = getComputedStyle(e);
    return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0' && !e.closest('.sr-only, [hidden]')
      && !(window.innerWidth < 1100 && e.closest('.lens'));
  });
  for (const pic of pictures) {
    const p = pic.getBoundingClientRect();
    for (const e of all) {
      if (e === pic || pic.contains(e) || e.contains(pic)) continue;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.right > p.left + 0.5 && r.left < p.right - 0.5 && r.bottom > p.top + 0.5 && r.top < p.bottom - 0.5) {
        found.push(`${e.tagName.toLowerCase()}.${String(e.getAttribute('class')).split(' ')[0]} on ${pic.closest('.zc').dataset.face}`);
      }
    }
  }
  return { pictures: pictures.length, found: [...new Set(found)] };
});

if (part('cover')) {
  const seed = 9; // a few cards in, some card of the hand takes one on the table
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    for (const touch of [false, true]) {
      for (const look of ['pictures', 'symbols']) {
        const page = await newPage(w, h, touch ? { hasTouch: true, isMobile: true } : {});
        await start(page, { seed, look });
        await page.waitForSelector('.hand .card.is-legal');
        const tag = `${w}px ${touch ? 'touch' : 'mouse'} ${look}`;
        const st = mirrorOf(seed).state;
        const taker = st.hands[0].find((c) => st.table.some((t) => signOf(t) === signOf(c)));
        const clear = async (when) => {
          const r = await onPictures(page);
          check(`${tag}: nothing lies on a picture in the hand or on the table (${when})`, r.pictures === st.table.length + st.hands[0].length && r.found.length === 0, `${r.pictures} pictures; ${r.found.slice(0, 4).join(', ')}`);
        };
        await clear('at rest');
        const idle = await page.evaluate(() => { const e = document.querySelector('#preview'); return { over: e.scrollHeight - e.clientHeight, text: e.textContent }; });
        check(`${tag}: the line under the hand is not cut off`, idle.over <= 1 && idle.text !== '', JSON.stringify(idle));
        const card = page.locator(`.hand .card[data-card="${taker}"]`);
        if (touch) await card.tap();
        else await card.hover();
        const mark = await page.locator('.tcard .gain').count(); // read at once: the mark does not wait for the large view
        if (!touch) await page.waitForSelector('.lens:not([hidden])', { timeout: 3000 });
        check(`${tag}: ${look === 'symbols' ? 'the Take mark is up at once' : 'no Take mark'}`, mark === (look === 'symbols' ? 1 : 0), `${mark}`);
        await clear(touch ? 'a card tapped once' : 'a card pointed at and shown large');
        const bars = await page.$$eval('.loupe', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }));
        if (touch) check(`${tag}: each hand card has a magnifier at least 40 px to tap, under the card`, bars.length === 5 && Math.min(...bars) >= 40, bars.join(','));
        else check(`${tag}: no magnifier with a mouse (pointing does its job)`, bars.every((x) => x === 0), bars.join(','));
        if (w >= 1100) {
          const [x, y] = await overBy(page);
          const out = await outside(page);
          check(`${tag}: the turn still fits one window`, x <= 0 && y <= 0 && out.length === 0, `${x},${y} ${out.join(' ')}`);
        }
        if (w === 1280 && !touch && look === 'pictures') {
          await page.evaluate(() => {
            const p = document.querySelector('.hand .zc__pic').getBoundingClientRect();
            const d = document.createElement('div');
            d.className = 'planted';
            d.style.cssText = `position:fixed;left:${p.right - 10}px;top:${p.top}px;width:10px;height:10px`;
            document.body.appendChild(d);
          });
          check('planted cover: the check catches an element laid on a picture', (await onPictures(page)).found.some((x) => x.startsWith('div.planted')));
        }
        await page.context().close();
      }
    }
  }
}

// ---------- one window, with twelve cards on the table ----------
if (part('fit')) {
  const two = ['human', 'human'];
  const layable = (st) => st.hands[st.toAct].find((c) => !st.table.some((t) => signOf(t) === signOf(c)));
  // a seed whose table can be built to twelve by two players who never take when they can avoid it
  const fills = (seed) => {
    const ctl = mirrorOf(seed, two);
    for (let i = 0; i < 12 && ctl.state.handNo === 0; i++) {
      if (ctl.state.table.length === 12) return i;
      const card = layable(ctl.state);
      if (!card) return 0;
      ctl.play({ type: 'play', card });
    }
    return 0;
  };
  let seed = 1;
  while (!fills(seed) && seed < 3000) seed++;
  for (const [w, h, look] of [[1280, 800], [1440, 900], [1366, 768], [390, 844]].flatMap(([a, b]) => [[a, b, 'symbols'], [a, b, 'pictures']])) {
    const touch = w < 700;
    const page = await newPage(w, h, touch ? { hasTouch: true, isMobile: true } : {});
    await start(page, { seed, look, types: two });
    const ctl = mirrorOf(seed, two);
    for (let i = 0; i < fills(seed); i++) {
      await page.locator('.cover .btn--primary').click();
      const card = layable(ctl.state);
      await page.locator(`.hand .card[data-card="${card}"]`).click();
      if (touch) await page.locator(`.hand .card[data-card="${card}"]`).click();
      ctl.play({ type: 'play', card });
      await page.waitForSelector('.cover');
    }
    await page.locator('.cover .btn--primary').click();
    await page.waitForSelector('.hand .card.is-legal');
    const tag = `${w} x ${h}`;
    check(`${tag}: twelve cards on the table`, (await page.locator('.tcard').count()) === 12, `seed ${seed}`);
    for (const l of [look]) {
      const [x, y] = await overBy(page);
      if (touch) check(`${tag} ${l}: no sideways scroll`, x <= 0, `${x}px`);
      else {
        const out = await outside(page);
        check(`${tag} ${l}: everything for a turn is inside one window (no scrolling)`, x <= 0 && y <= 0 && out.length === 0, `${x},${y} ${out.join(' ')}`);
      }
      if (l === 'symbols') {
        const small = await page.$$eval('.felt .zc__strip .icon, .hand .zc__strip .icon', (els) => Math.min(...els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height))));
        check(`${tag}: the strip icons are at least 26 px`, small >= 26, `${small.toFixed(1)} px`);
      }
      await page.screenshot({ path: path.join(SHOTS, `full-table-${w}-${l}.png`), fullPage: touch });
    }
    await page.context().close();
  }
}

// ---------- quit, and the end of the hand ----------
if (part('quit')) {
  const page = await newPage();
  await start(page, { seed: 12, look: 'pictures' });
  await waitTurn(page);
  const ctl = mirrorOf(12);
  for (let i = 0; i < 6; i++) {
    const card = ctl.state.hands[0][0];
    await page.locator(`.hand .card[data-card="${card}"]`).click();
    ctl.play({ type: 'play', card });
    ctl.runBots();
    await waitTurn(page);
    if (ctl.state.handNo > 0) break;
  }
  const keep = scorePile(ctl.state.piles[0]).total;
  check('quit: the button says what you keep, as the engine counts it', (await page.textContent('.quit')).trim() === `Quit and keep ${keep}` && (await page.textContent('.player--me .player__score b')) === String(keep), await page.textContent('.quit'));
  await page.click('.quit');
  await page.waitForSelector('#continue', { timeout: 30000 });
  const reck = await page.textContent('.end--hand');
  check('quit: the hand ends for you as "Quit in time" or with you already out, and the reckoning shows both players', /Quit in time/.test(reck) && (await page.locator('.reck__seat').count()) === 2 && /Hand \d of 4 is over/.test(reck), reck.slice(0, 160));
  await page.context().close();
}

check('console is clean (no errors, warnings or failed requests)', problems.length === 0, problems.slice(0, 5).join(' || '));
await browser.close();
close();
console.log(`screenshots: ${SHOTS}`);
done();
