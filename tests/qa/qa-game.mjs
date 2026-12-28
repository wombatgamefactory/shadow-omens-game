// qa-game.mjs - this game's own browser QA scenarios, on the sub-path site: both kinds of card, switching in
// mid-game, looking closer by mouse, keyboard and touch, quitting, playing alone, being caught, Clear Sky, a shared
// win, pass-and-play, reduced motion and the pictures themselves. The shell QA (paths, landing, consent, widths,
// every level, stats, the report button, dialogs, keyboard, the checklist, accessibility, console) is the kit's:
// tests/kit/qa/qa-run.mjs, which runs this file when it has finished (tests/game-support.mjs GAME_BROWSER_SUITES).
// Where a scenario needs a particular moment, the same game is played in Node (same seed, same moves) to find it.
// Run: node tests/qa/qa-game.mjs [--only=<scenario substring>]

import { createQa } from '../kit/qa/qa-lib.mjs';
import { createController } from '../../src/kit/controller.js';
import { signOf, seasonOf, objectOf, scorePile, cardFace, fullDeck } from '../../src/engine/index.js';

const qa = await createQa('game');
const { check, scenario, newPage, open, configure, shot } = qa;

/** Any season, object or omen named in markup: a word, an icon or a strip class. No card title holds one. */
const NAMES_A_SYMBOL = /\b(spring|summer|autumn|winter|lantern|skull|key|hourglass|comet|southern cross|hare|raven)s?\b|icon-(sign|season|object|omen)-|icons\/(sign|season|object|omen)-|zc__strip|zc--symbols/i;

const TOUCH = { hasTouch: true, isMobile: true };
const PEOPLE = ['human', 'human'];
const NAMES = ['Charles', 'Loretta'];

async function start(page, { seed, look = 'symbols', types = ['human', 'easy'], names = NAMES } = {}) {
  await open(page, `seed=${seed}&botdelay=0`);
  await page.check(`input[name=cards][value=${look}]`, { force: true });
  await configure(page, { players: 2, types, names });
  await page.click('#start');
  await page.waitForSelector('.hand .card, .cover');
}

/** The same game in Node: same seed and seats, so the same deals and the same Easy bot. */
function mirrorOf(seed, types = ['human', 'easy']) {
  const ctl = createController({ seats: types.map((type) => ({ type, name: '' })), seed, autoPlayForced: false });
  ctl.runBots();
  return ctl;
}

async function uncover(page) {
  await page.waitForSelector('.cover, .hand .card.is-legal, #continue, .end--game', { timeout: 30000 });
  if (await page.locator('.cover').count()) await page.locator('.cover .btn--primary').click();
}

/** One move on the page and in the mirror. */
async function move(page, ctl, action) {
  await uncover(page);
  await page.waitForSelector('.hand .card.is-legal');
  if (action.type === 'quit') await page.click('.quit');
  else await page.click(`.hand .card[data-card="${action.card}"]`);
  ctl.play(action);
  ctl.runBots();
}

const first = (st) => ({ type: 'play', card: st.hands[st.toAct][0] });
/** A card that empties the table if there is one, else a match, else the first card. */
function greedy(st) {
  const hand = st.hands[st.toAct];
  const match = hand.find((c) => st.table.some((t) => signOf(t) === signOf(c)));
  return { type: 'play', card: match || hand[0] };
}

const appHtml = (page) => page.evaluate(() => {
  const app = document.getElementById('app').cloneNode(true);
  for (const e of app.querySelectorAll('.side .player, .side .pad, .reck, .end .pad, .ranking')) e.remove();
  return app.outerHTML + [...document.querySelectorAll('.lens:not([hidden]), .closer')].map((e) => e.outerHTML).join('');
});

await scenario('Both kinds of card, and switching in mid-game', async () => {
  for (const [w, h, opts] of [[1280, 800, {}], [390, 844, TOUCH]]) {
    const page = await newPage(w, h, opts);
    await start(page, { seed: 31, look: 'pictures' });
    await uncover(page);
    await page.waitForSelector('.hand .card.is-legal');
    check(`${w}px pictures: no strip, and no season, object or omen named for an uncaught card`, (await page.locator('.felt .zc__strip, .hand .zc__strip').count()) === 0 && !NAMES_A_SYMBOL.test(await appHtml(page)));
    await shot(page, `pictures-${w}`);
    const at = () => page.evaluate(() => [...document.querySelectorAll('.tcard')].map((e) => e.dataset.table).concat([...document.querySelectorAll('.hand .card')].map((e) => e.dataset.card)).join());
    const before = await at();
    await page.click('[data-look-switch=symbols]');
    const strips = await page.locator('.felt .zc__strip, .hand .zc__strip').count();
    check(`${w}px: switching to symbols gives every card on the table and in hand its strip, and moves nothing`, strips === (await page.locator('.tcard, .hand .card').count()) && (await at()) === before, `${strips} strips`);
    await shot(page, `symbols-${w}`);
    await page.click('[data-look-switch=pictures]');
    check(`${w}px: and back to pictures, nothing named`, !NAMES_A_SYMBOL.test(await appHtml(page)) && (await at()) === before);
    await page.close();
  }
});

await scenario('Looking closer: mouse, keyboard and touch', async () => {
  const page = await newPage(1280, 800);
  await start(page, { seed: 31, look: 'pictures' });
  await page.waitForSelector('.hand .card.is-legal');
  await page.locator('.tcard').first().hover();
  await page.waitForSelector('.lens:not([hidden]) .big__art', { timeout: 3000 });
  check('mouse: pointing at a table card shows it large', (await page.locator('.lens:not([hidden])').count()) === 1);
  await page.mouse.move(1, 1);
  await page.locator('.tcard').first().focus();
  await page.keyboard.press('Enter');
  check('keyboard: Enter on a table card fills the window with it', (await page.locator('.closer .big__art').count()) === 1);
  await page.keyboard.press('Escape');
  check('keyboard: Escape closes it and the focus returns to the card', (await page.locator('.closer').count()) === 0 && await page.evaluate(() => document.activeElement.classList.contains('tcard')));
  await page.locator('.hand .card').first().focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.lens:not([hidden]) .big__art', { timeout: 3000 });
  check('keyboard: a focused hand card is shown large without being played', (await page.locator('.hand .card').count()) === 5);
  await page.close();

  const phone = await newPage(390, 844, TOUCH);
  await start(phone, { seed: 31, look: 'pictures' });
  await phone.waitForSelector('.hand .card.is-legal');
  await phone.locator('.tcard').first().tap();
  check('touch: a tap on a table card opens it large', (await phone.locator('.closer .big__art').count()) === 1);
  await shot(phone, 'closer-390');
  await phone.locator('.closer__close').tap();
  await phone.locator('.loupe').nth(2).tap();
  check('touch: the magnifier opens a hand card large without choosing or playing it', (await phone.locator('.closer .big__art').count()) === 1 && (await phone.locator('.hand .card.is-selected').count()) === 0 && (await phone.locator('.hand .card').count()) === 5);
  await phone.locator('.closer__close').tap();
  await phone.locator('.hand .card').first().tap();
  check('touch: one tap chooses a card but does not play it', (await phone.locator('.hand .card.is-selected').count()) === 1 && (await phone.locator('.hand .card').count()) === 5);
  await phone.close();
});

await scenario('Every picture decodes at its two sizes', async () => {
  const page = await newPage();
  await open(page);
  const ids = fullDeck().map(cardFace);
  const bad = await page.evaluate(async (list) => {
    const out = [];
    for (const id of list) {
      for (const [file, height] of [[id, 300], [id.replace('card-', 'large-'), 1200]]) {
        const im = new Image();
        im.src = `assets/cards/${file}.webp`;
        try { await im.decode(); } catch { out.push(`${file}: no picture`); continue; }
        if (im.naturalHeight < height) out.push(`${file}: ${im.naturalWidth} x ${im.naturalHeight}`);
      }
    }
    return out;
  }, ids);
  check('48 cards, each with a small and a 1200 px picture that decodes', ids.length === 48 && bad.length === 0, bad.slice(0, 4).join(', '));
  await page.close();
});

await scenario('Quitting, playing alone and a shared win (two people)', async () => {
  const page = await newPage();
  await start(page, { seed: 8, types: PEOPLE });
  const ctl = mirrorOf(8, PEOPLE);
  // hand 1: one quits at once, the other plays three turns alone and then quits
  await move(page, ctl, { type: 'quit' });
  const alone = ctl.state.toAct;
  for (let i = 0; i < 3; i++) await move(page, ctl, first(ctl.state));
  check('playing alone: the same person keeps the turn', ctl.state.toAct === alone && ctl.state.handNo === 0);
  await uncover(page);
  check('playing alone: the page says the other has quit', /has quit/.test(await page.textContent('.statusbar__now')), await page.textContent('.statusbar__now'));
  const keep = scorePile(ctl.state.piles[alone]).total;
  check('quit: the button says what is kept', (await page.textContent('.quit')).trim() === `Quit and keep ${keep}`);
  await shot(page, 'alone');
  await move(page, ctl, { type: 'quit' });
  await page.waitForSelector('#continue', { timeout: 30000 });
  check('both quit: the hand ends and says so', /Both players have quit/.test(await page.textContent('.end--hand')));
  await page.click('#continue');
  // hands 2 to 4: nobody takes a card, so the game is level at whatever hand 1 gave
  for (let h = 1; h < 4; h++) {
    await move(page, ctl, { type: 'quit' });
    await move(page, ctl, { type: 'quit' });
    await page.waitForSelector('#continue', { timeout: 30000 });
    await page.click('#continue');
  }
  await page.waitForSelector('.end--game', { timeout: 30000 });
  const end = await page.textContent('.end--game');
  check('shared win: a level game is shared, with both marked as winners', ctl.state.result.shared === true && /the win is shared/.test(end) && (await page.locator('.rank.is-winner').count()) === 2, end.slice(0, 200));
  await shot(page, 'shared-win');
  await page.close();
});

await scenario('Being caught by the third Scribe', async () => {
  const page = await newPage();
  await start(page, { seed: 8, types: PEOPLE, look: 'pictures' });
  const ctl = mirrorOf(8, PEOPLE);
  while (ctl.state.handNo === 0) await move(page, ctl, greedy(ctl.state));
  await page.waitForSelector('#continue', { timeout: 30000 });
  const hand = ctl.state.handLog[0];
  const text = await page.textContent('.end--hand');
  check('caught: the reckoning names who drew the third Scribe and marks only that player', hand.reason === 'third-scribe' && /drew the third Shadow Scribe/.test(text) && (await page.locator('.reck__seat.is-caught').count()) === 1 && /Drew the third Scribe/.test(text), text.slice(0, 200));
  check('caught: that player scores nothing this hand, the other scores their cards', (await page.locator('.reck__seat.is-caught .reck__score b').textContent()) === '0' && hand.scores[1 - hand.drawer] === scorePile(hand.piles[1 - hand.drawer]).total);
  await shot(page, 'caught');
  await page.close();
});

await scenario('Clear Sky', async () => {
  const skyIn = (seed) => {
    const ctl = mirrorOf(seed, PEOPLE);
    for (let i = 0; i < 40 && ctl.state.handNo === 0; i++) {
      ctl.play(greedy(ctl.state));
      if (ctl.state.handNo === 0 && ctl.state.clearSky.some((k) => k > 0)) return i + 1;
    }
    return 0;
  };
  let seed = 1;
  while (!skyIn(seed) && seed < 3000) seed++;
  const moves = skyIn(seed);
  const page = await newPage();
  await start(page, { seed, types: PEOPLE });
  const ctl = mirrorOf(seed, PEOPLE);
  for (let i = 0; i < moves; i++) await move(page, ctl, greedy(ctl.state));
  await uncover(page);
  await page.waitForSelector('.hand .card.is-legal');
  check('Clear Sky: taking the last card shows one beside the taker', moves > 0 && (await page.locator('.skies').count()) === 1, `seed ${seed}, ${moves} moves`);
  check('Clear Sky: the table is empty or has only what was laid since', (await page.locator('.tcard').count()) === ctl.state.table.length);
  await shot(page, 'clear-sky');
  await page.close();
});

await scenario('Pass-and-play: no hand on show until it is asked for', async () => {
  for (const [w, h, opts] of [[1280, 800, {}], [390, 844, TOUCH]]) {
    const page = await newPage(w, h, opts);
    await start(page, { seed: 17, types: PEOPLE });
    const ctl = mirrorOf(17, PEOPLE);
    let covers = 0; let shown = 0; let wrong = '';
    for (let i = 0; i < 6; i++) {
      await page.waitForSelector('.cover', { timeout: 30000 });
      covers++;
      if (await page.locator('#app [data-card], #app [data-table], #app .zc').count()) shown++;
      await page.locator('.cover .btn--primary').click();
      await page.waitForSelector('.hand .card.is-legal');
      const hand = await page.$$eval('.hand .card', (els) => els.map((e) => e.dataset.card));
      if (JSON.stringify(hand) !== JSON.stringify(ctl.state.hands[ctl.state.toAct])) wrong = `turn ${i + 1}`;
      const card = hand[0];
      await page.locator(`.hand .card[data-card="${card}"]`).click();
      if (opts.hasTouch) await page.locator(`.hand .card[data-card="${card}"]`).click();
      ctl.play({ type: 'play', card });
    }
    check(`${w}px: a cover before every turn, with no card behind it`, covers === 6 && shown === 0, `${covers} covers, ${shown} with cards`);
    check(`${w}px: after the cover, the hand is that of the player to act`, !wrong, wrong);
    await page.close();
  }
});

await scenario('Reduced motion: nothing animates', async () => {
  const page = await newPage(1280, 900, { reducedMotion: 'reduce' });
  await start(page, { seed: 8, types: PEOPLE });
  const ctl = mirrorOf(8, PEOPLE);
  let moving = 0; let seen = 0;
  while (ctl.state.handNo === 0) {
    await move(page, ctl, greedy(ctl.state));
    seen++;
    moving += await page.evaluate(() => [...document.querySelectorAll('#app *')].filter((e) => getComputedStyle(e).animationName !== 'none').length);
  }
  check('a whole hand, third Scribe and all, with no animation on any element', seen > 10 && moving === 0, `${moving} over ${seen} moves`);
  await page.close();
});

await scenario('A card is named for a screen reader, and only as far as its look allows', async () => {
  for (const look of ['pictures', 'symbols']) {
    const page = await newPage();
    await start(page, { seed: 31, look });
    await page.waitForSelector('.hand .card.is-legal');
    const labels = await page.$$eval('.hand .card', (els) => els.map((e) => [e.dataset.card, e.getAttribute('aria-label')]));
    const ok = labels.every(([card, label]) => (look === 'pictures' ? !NAMES_A_SYMBOL.test(label) : label.includes(seasonOf(card).toLowerCase()) && label.includes(objectOf(card).toLowerCase())));
    check(`${look}: every hand card has a label ${look === 'pictures' ? 'of its title only' : 'naming its symbols'}`, labels.length === 5 && ok, JSON.stringify(labels[0]));
    await page.close();
  }
});

await scenario('Console and server log', async () => {
  check('no console errors or warnings, no failed requests, no HTTP 4xx across the whole run', qa.problems.length === 0, qa.problems.slice(0, 4).join(' || '));
});

await qa.report('qa-game');
