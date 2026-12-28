// ui-game.mjs - this game's own UI checks in Node: the two looks of a card, the sentences and hints, the table model
// (places and beats), the pictures-only secrets, the Quit button, the reckoning, How to play and the setup field.
// The page, package.json, art plumbing, rng, the setup page, pass-and-play hiding, the markup contract, the board walk
// and the overlays are the kit's: tests/kit/ui-node.mjs.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/ui-game.mjs

import fs from 'node:fs';
import { suite, position, play } from './lib.mjs';
import { createController } from '../src/kit/controller.js';
import { makeVm } from '../src/kit/viewmodel.js';
import { boardFromState, reduceBoard, buildFrames, sameBoard, FILL_ORDER } from '../src/ui/board.js';
import { previewCard } from '../src/ui/preview.js';
import { previewText, idleText, lineLabel, tiebreakText, handEndText } from '../src/ui/text.js';
import { faceHtml, bigHtml, cardLabel, gives, symbolsText } from '../src/ui/cards.js';
import { tableHtml, handBoxHtml, sideHtml, dealEndPanel, statusText } from '../src/ui/components.js';
import { howToPlayHtml, extraFieldsHtml, readExtras, syncExtras } from '../src/ui/landing.js';
import { currentLook, setLook } from '../src/ui/look.js';
import { builtInIds, SIGN_SLUGS, slug } from '../src/ui/assets.js';
import {
  startGame, applyAction, getValidActions, describeEvent, makeRng, rngPick, fullDeck, cardFace, cardName, scorePile, cloneState,
  signOf, seasonOf, objectOf, omenOf, SIGNS, SEASONS, OBJECTS, OMENS, SCRIBE, DRAW_PILE_SIZE,
} from '../src/engine/index.js';

const { check, done } = suite('ui-game');
const BAD = /undefined|NaN|\[object/;
/** Any season, object or omen named in markup: a word, an icon id or a strip class. No card title holds one. */
const NAMES_A_SYMBOL = /\b(spring|summer|autumn|winter|lantern|skull|key|hourglass|comet|southern cross|hare|raven)s?\b|icon-(sign|season|object|omen)-|icons\/(sign|season|object|omen)-|zc__strip|zc--symbols|can-take|match-tick|you can take it|it has a match/i;

// ---------- art ----------
{
  const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8'));
  const ids = new Set(manifest.assets.map((a) => a.id));
  check('art: all 48 cards have a small and a large picture', fullDeck().every((c) => ids.has(cardFace(c)) && ids.has(cardFace(c).replace('card-', 'large-'))));
  const icons = [...SIGN_SLUGS.map((s) => `sign-${s}`), ...SEASONS.map((s) => `season-${slug(s)}`), ...OBJECTS.map((s) => `object-${slug(s)}`), ...OMENS.map((s) => `omen-${slug(s)}`)];
  check('art: every star sign, season, object and omen has its icon', icons.length === 24 && icons.every((i) => ids.has(`icon-${i}`) && builtInIds().includes(`icon-${i}`)));
  const fonts = ['cinzel-latin.woff2', 'eb-garamond-latin.woff2', 'eb-garamond-italic-latin.woff2', 'licence.txt'];
  check('fonts: held in the game with their licence, and nothing asks Google for them', fonts.every((f) => fs.existsSync(new URL(`../assets/fonts/${f}`, import.meta.url)))
    && !/fonts\.(googleapis|gstatic)/.test(fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8') + fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')));
}

// ---------- one builder, two looks ----------
{
  const bare = fullDeck().filter((c) => NAMES_A_SYMBOL.test(faceHtml(c, { look: 'pictures' }) + bigHtml(c, 'pictures') + cardLabel(c, 'pictures')));
  check('pictures: no face, large view or label of any of the 48 cards names a season, object or omen', bare.length === 0, bare.join(','));
  check('pictures: the face still carries the card\'s title', fullDeck().every((c) => faceHtml(c, { look: 'pictures' }).includes(cardName(c))));
  const full = fullDeck().every((c) => {
    const h = faceHtml(c, { look: 'symbols' });
    return h.includes(`icon-sign-${SIGN_SLUGS[signOf(c)]}`) && h.includes(`icon-season-${slug(seasonOf(c))}`) && h.includes(`icon-object-${slug(objectOf(c))}`)
      && h.includes(`s-${slug(seasonOf(c))}`) && (omenOf(c) ? h.includes(`icon-omen-${slug(omenOf(c))}`) : !h.includes('icon-omen-'));
  });
  check('symbols: every face has the strip (sign, season, object, and an omen only where there is one)', full);
  check('symbols: the label and the large view name them', fullDeck().every((c) => cardLabel(c, 'symbols') === `${cardName(c)}: ${symbolsText(c)}` && bigHtml(c, 'symbols').includes('big__syms')));
  check('words: a card gives what the rule book would say', gives('19') === 'an autumn key with a hare' && gives('1') === 'a spring hourglass', `${gives('19')} / ${gives('1')}`);
}

// ---------- sentences ----------
{
  const lines = scorePile(['4', '20', '36', '8', '12', '28', '10', '2', '6', '34', '19', '25']).lines.map(lineLabel);
  check('lines: the rule book\'s example reads in its words', JSON.stringify(lines) === JSON.stringify(['6 winter cards', 'All 3 winter skulls', '2 Southern Crosses', '2 ravens']), JSON.stringify(lines));
  const set = (name) => lineLabel({ kind: 'set', name, cards: ['1', '2', '3', '4', '5'], points: 1 });
  check('lines: object sets and trios are spelt as plurals', set('Lantern') === '5 lanterns' && set('Hourglass') === '5 hourglasses' && lineLabel({ kind: 'trio', name: 'Autumn Hourglass', cards: ['1', '2', '3'], points: 5 }) === 'All 3 autumn hourglasses' && set('Winter') === '5 winter cards');
  check('tie: a shared win is said, a win is not', /shared/.test(tiebreakText({ winners: [0, 1], winningScore: 9 })) && tiebreakText({ winners: [1], winningScore: 9 }) === '');
  check('hand end: every score, and who was caught', handEndText({ handNo: 1, scores: [0, 4], seats: [{ caught: true }, { caught: false }] }, ['Charles', 'Loretta']) === 'Hand 2 scores: Charles 0 (caught), Loretta 4.');
}

// ---------- hints ----------
// Jean (seat 0) holds cards 1, 6, 10, 14, 18; card 2 (Aries) is on the table, so card 1 takes it.
const staged = () => position({ hands: [['1', '6', '10', '14', '18'], ['3', '7', '11', '15', '19']], table: ['2', '5', '9', '13', '17', '21', '25', '29'], draw: ['33', '34', '37'] });
{
  const g = staged();
  const before = JSON.stringify(g);
  const hint = previewCard(cloneState(g), '1');
  check('hint: the take and the points come from the engine, and the live state is untouched', hint.taken === '2' && hint.adds === scorePile(['1', '2']).total - scorePile([]).total && JSON.stringify(g) === before, JSON.stringify(hint));
  setLook('symbols');
  const s = previewText(hint);
  check('hint, symbols: says which card it takes and what it adds', /^Takes The False Alarm\. You gain a spring hourglass and a summer lantern: no new points yet\.$/.test(s), s);
  const lone = previewText({ card: '10', taken: null, adds: 0, clearSky: false });
  check('hint, symbols: a character goes by its star sign', lone.startsWith('No Gemini on the table:') && symbolsText('10').startsWith('Gemini, '), lone);
  setLook('pictures');
  const p = previewText(hint);
  check('hint, pictures: only the card\'s own name, never the card it takes or a symbol', p.startsWith('The Sleeping Sentry.') && !p.includes(cardName('2')) && !NAMES_A_SYMBOL.test(p) && !/takes/i.test(p), p);
  setLook('symbols');
}

// ---------- the table model ----------
{
  let actions = 0; let drift = ''; let moved = ''; let leak = '';
  const rng = makeRng(77);
  for (let g = 0; g < 60; g++) {
    const { state } = startGame({ seed: 900 + g, players: 2 });
    let board = boardFromState(state, [0]);
    while (state.phase !== 'over') {
      const all = getValidActions(state);
      const action = all.length > 1 && rngPick(rng, [1, 2, 3, 4, 5, 6, 7, 8]) > 1 ? rngPick(rng, all.slice(0, -1)) : all[all.length - 1];
      const events = applyAction(state, action);
      actions++;
      const frames = buildFrames(board, events, { names: ['A', 'B'], humans: [0], describe: describeEvent, live: () => boardFromState(state, [0]) });
      const live = frames[frames.length - 1].board;
      if (!events.some((e) => e.type === 'handEnd')) {
        let b = board;
        for (const e of events) b = reduceBoard(b, e);
        if (!sameBoard({ ...b, toAct: live.toAct }, live) && !drift) drift = `${JSON.stringify(b)} v ${JSON.stringify(live)}`;
        for (const c of board.slots) if (c && live.slots.includes(c) && live.slots.indexOf(c) !== board.slots.indexOf(c) && !moved) moved = `${c} moved`;
      }
      for (const f of frames) {
        if (f.board.hands[1] !== null && !leak) leak = 'the board holds the rival\'s hand';
        if (f.board.stage && f.board.stage.kind === 'draw' && f.board.stage.seat === 1 && f.board.stage.card !== null && !leak) leak = 'the beat names the rival\'s drawn card';
      }
      board = live;
    }
  }
  check('table: walking the events one by one lands on the live table', actions > 1500 && !drift, `${actions} actions; ${drift.slice(0, 300)}`);
  check('table: a card keeps its place until it is taken', !moved, moved);
  check('table: no beat or board holds the rival\'s hand or a card they drew', !leak, leak);
  const g = staged();
  const b = boardFromState(g, [0]);
  check('places: eight cards start in the middle of two rows of six', b.slots.map((c, i) => (c ? i : -1)).filter((i) => i >= 0).join(',') === '1,2,3,4,7,8,9,10');
  play(g, 1); // takes card 2, which lay in the first place: the gap stays
  const c = boardFromState(g, [0]);
  check('places: a taken card leaves a gap', c.slots[1] === null && c.slots[2] === '5');
  play(g, 3); // no Aries left: laid in the first free place
  check('places: a new card goes to the first free place', boardFromState(g, [0]).slots[FILL_ORDER[0]] === '3');
}

// ---------- the screens: what may be named, the Quit button, the Scribes ----------
const vmOf = (ctl, extra = {}) => makeVm({ ctl, ui: { selected: null, preview: null, note: '', panels: {}, options: {}, frame: null, modal: null, endClosed: false }, board: boardFromState(ctl.state, ctl.humanSeats), log: ctl.log.map((l) => ({ text: l.text, kind: 'info' })), ...extra });
{
  let decisions = 0; let named = ''; let hidden = ''; let quit = ''; let strayCaught = ''; let crossed = 0; let badCross = ''; let ticks = 0; let bare = 0; let wrong = '';
  for (let g = 0; g < 8; g++) {
    const ctl = createController({ seats: [{ type: 'human', name: 'Charles' }, { type: 'easy', name: 'Loretta' }], seed: 40 + g, autoPlayForced: false });
    while (!ctl.isFinished()) {
      if (ctl.isBotTurn()) { ctl.stepBot(); continue; }
      const vm = vmOf(ctl);
      decisions++;
      setLook('pictures');
      const regions = tableHtml(vm) + handBoxHtml(vm);
      const log = sideHtml(vm).split('<ol class="log__list"')[1];
      const hit = (regions + log).match(NAMES_A_SYMBOL);
      if (hit && !named) named = `"${hit[0]}" at decision ${decisions}`;
      const all = regions + sideHtml(vm);
      const st = ctl.state;
      for (const c of [...st.hands[1], ...st.draw.filter((x) => x !== SCRIBE)]) if (all.includes(cardFace(c)) && !hidden) hidden = cardFace(c);
      const caught = new Set(st.piles.flat().map(cardFace));
      for (const m of sideHtml(vm).matchAll(/data-face="(card-\d\d)"/g)) if (!caught.has(m[1]) && !strayCaught) strayCaught = m[1];
      const panels = sideHtml(vm).split('<article ').slice(1, 3); // the rival's, then your own
      for (const [html, seat] of [[panels[0], 1], [panels[1], 0]]) {
        const cells = [...html.matchAll(/<td class="cab__cell[^"]*">(.*?)<\/td>/g)].map((m) => m[1]);
        SEASONS.forEach((s, y) => OBJECTS.forEach((o, x) => {
          const of = (p) => st.piles[p].filter((c) => seasonOf(c) === s && objectOf(c) === o).length;
          const cell = cells[y * 4 + x];
          const n = (re) => (cell.match(re) || []).length;
          crossed += n(/is-gone/g);
          if (!badCross && (n(/is-gone/g) !== of(1 - seat) || n(/class="thumb[" ]/g) !== of(seat) || n(/<i>/g) !== 3 - of(0) - of(1))) badCross = `seat ${seat}, ${s} ${o} at decision ${decisions}`;
        }));
        const omens = html.split('<ul class="omens"')[1].split('</ul>')[0].split('<li').slice(1);
        OMENS.forEach((o, i) => { if (!badCross && (omens[i].match(/is-gone/g) || []).length !== st.piles[1 - seat].filter((c) => omenOf(c) === o).length) badCross = `seat ${seat}, ${o} at decision ${decisions}`; });
      }
      const keep = scorePile(st.piles[0]).total;
      if (!st.quit[0] && !handBoxHtml(vm).includes(`<span>Quit and keep ${keep}</span>`) && !quit) quit = `keep ${keep}`;
      setLook('symbols');
      const ticked = (v) => [...tableHtml(v).matchAll(/class="tcard[^"]*can-take" data-table="(\d+)"[^>]*You can take it\./g)].map((m) => m[1]).sort().join();
      const could = st.table.filter((t) => st.hands[0].some((c) => signOf(c) === signOf(t))).sort().join();
      if (ticked(vm) !== could && !wrong) wrong = `decision ${decisions}: ticked ${ticked(vm)}, could take ${could}`;
      const mine = [...handBoxHtml(vm).matchAll(/class="card can-take[^"]*" data-action="play" data-card="(\d+)"[^>]*It has a match"/g)].map((m) => m[1]).join();
      const takers = st.hands[0].filter((c) => st.table.some((t) => signOf(t) === signOf(c))).join();
      if (mine !== takers && !wrong) wrong = `decision ${decisions}: hand ticked ${mine}, takers ${takers}`;
      if ((tableHtml({ ...vm, myTurn: false }) + handBoxHtml({ ...vm, myTurn: false })).includes('can-take') && !wrong) wrong = `decision ${decisions}: ticked out of turn`;
      if (could) ticks++; else bare++;
      ctl.play(getValidActions(st)[decisions % 3]);
    }
  }
  check('pictures: across 8 games the table, hand and log name no season, object or omen', decisions > 100 && !named, `${decisions} decisions; ${named}`);
  check('ticks, symbols: on your turn exactly the table cards your hand can take and the hand cards that take them are ticked, and none out of turn', ticks > 50 && bare > 0 && !wrong, `${ticks} turns with a take, ${bare} without; ${wrong}`);
  setLook('symbols');
  check('ticks, symbols: the line under the hand explains the ticks, or says nothing can be taken', /A tick marks a match/.test(idleText(true, true)) && /can't take anything/.test(idleText(true, false)) && idleText(false, true) === '');
  setLook('pictures');
  check('ticks, pictures: the line under the hand is the same whether or not a card can be taken', idleText(true, true) === idleText(true, false) && !/tick|take/i.test(idleText(true, true)));
  check('secrets: the rival\'s hand and the deck are never in the table, hand or panels', !hidden, hidden);
  check('panels: a place is crossed out for each card of that season and object, and each omen, the other player holds', crossed > 100 && !badCross, `${crossed} crosses; ${badCross}`);
  check('panels: only caught cards are filed in the players\' panels', !strayCaught, strayCaught);
  check('quit: the button says what you keep', !quit, quit);
  setLook('symbols');
}
{
  const g = position({ hands: [['1', '6', '10', '14', '18'], ['3', '7', '11', '15', '19']], table: ['2', '5', '9', '13', '17', '21', '25', '29'], draw: [SCRIBE, SCRIBE, '33', '34'] });
  const ctl = createController({ seats: [{ type: 'human', name: 'Charles' }, { type: 'easy', name: 'Loretta' }], seed: 3, autoPlayForced: false });
  Object.assign(ctl.state, g);
  const calm = handBoxHtml(vmOf(ctl)) + tableHtml(vmOf(ctl));
  check('Scribes: none out, three places (the third marked as the end) and no warning', /Shadow Scribes drawn: 0 of 3/.test(calm) && /scribe--last/.test(calm) && !/next one ends the hand|next Scribe ends the hand/i.test(calm) && !/is-danger/.test(calm));
  ctl.play({ type: 'play', card: '1' }); // Charles draws two Scribes and then card 33
  ctl.stepBot(); // Loretta may draw or quit: either way Charles is next, or the game has moved on
  if (ctl.state.scribes === 2 && ctl.isHumanTurn()) {
    const tense = tableHtml(vmOf(ctl)) + handBoxHtml(vmOf(ctl));
    check('Scribes: with two out the table and the Quit box say the next one ends the hand', /is-danger/.test(tense) && /Two Scribes are out\. The next one ends the hand\./.test(tense) && /The next Scribe ends the hand\./.test(tense));
    check('status: says whose turn it is', /^Your turn|^Charles to play/.test(statusText(vmOf(ctl))), statusText(vmOf(ctl)));
  } else check('Scribes: the staged hand reached two Scribes with Charles to play', false, `${ctl.state.scribes}`);
}
{
  // a third Scribe: the reckoning says the drawer loses this hand's card points only
  const g = position({ hands: [['4', '6', '10', '14', '18'], ['3', '7', '11', '15', '19']], table: ['2', '5', '9', '13', '17', '21', '25', '29'], draw: [SCRIBE, SCRIBE, SCRIBE] });
  const events = play(g, 4);
  const end = events.find((e) => e.type === 'handEnd');
  const vm = { names: ['Charles', 'Loretta'], me: 0, state: g, board: boardFromState(g, [0]), types: ['human', 'easy'] };
  const panel = dealEndPanel(vm, { handNo: 0, event: end });
  check('reckoning: names who drew the third Scribe and what is lost, and keeps the rest', /Charles drew the third Shadow Scribe\./.test(panel.html) && /this hand's card points\. Earlier hands and Clear Sky cards are safe\./.test(panel.html) && /Drew the third Scribe/.test(panel.html), panel.html.slice(0, 200));
  check('reckoning: not the last hand, so it deals the next', panel.last === false && panel.title === 'Hand 1 of 4 is over' && !BAD.test(panel.html));
}

// ---------- the deck bar and the scoring in short ----------
{
  let turns = 0; let wrong = ''; let masks = 0; let guide = '';
  for (let g = 0; g < 12; g++) {
    const ctl = createController({ seats: [{ type: 'human', name: 'Charles' }, { type: 'easy', name: 'Loretta' }], seed: 300 + g, rules: { SCRIBES: g % 2 ? 'third' : 'half' }, autoPlayForced: false });
    const at = [[], [], [], []]; // where the Scribes really lay in each hand's deck, read from the deck itself before it is drawn
    while (!ctl.isFinished()) {
      const st = ctl.state;
      if (!at[st.handNo].length && st.scribes === 0) at[st.handNo] = st.draw.map((c, i) => (c === SCRIBE ? DRAW_PILE_SIZE - st.draw.length + i + 1 : 0)).filter(Boolean);
      if (ctl.isBotTurn()) { ctl.stepBot(); continue; }
      turns++;
      const html = tableHtml(vmOf(ctl));
      const cells = [...html.split('<span class="deckbar__cells">')[1].split('</span>')[0].matchAll(/<i(?: class="([^"]*)")?>/g)].map((m) => m[1] || '');
      const drawn = DRAW_PILE_SIZE - st.draw.length;
      const safe = g % 2 ? 20 : 15;
      const want = at[st.handNo].slice(0, st.scribes);
      const got = cells.map((c, i) => (c.includes('is-scribe') ? i + 1 : 0)).filter(Boolean);
      masks += got.length;
      if (!wrong && (cells.length !== 33 || !cells.every((c, i) => c.includes('is-drawn') === i < drawn && c.includes('is-risky') === i >= safe))) wrong = `cells at turn ${turns}`;
      if (!wrong && got.join() !== want.join()) wrong = `Scribes at ${got}, not ${want}, turn ${turns}`;
      if (!wrong && (!html.includes(`<b>${st.draw.length}</b> in the deck`) || !html.includes(`aria-label="${st.draw.length} of 33 cards left in the deck. ${st.scribes} of 3 Scribes drawn.`))) wrong = `count at turn ${turns}`;
      if (!guide) guide = sideHtml(vmOf(ctl)).split('class="guide"')[1] || 'none';
      ctl.play(getValidActions(st)[0]);
    }
  }
  check('deck bar: one cell a card, dark once drawn, red where Scribes may be, and a mask exactly where each was drawn, never one still to come', turns > 200 && masks > 30 && !wrong, `${turns} turns, ${masks} masks; ${wrong}`);
  // what the engine gives for each match the guide lists
  const pts = (cards, kind) => scorePile(cards).lines.find((l) => l.kind === kind).points;
  const winter = fullDeck().filter((c) => seasonOf(c) === 'Winter');
  const trio = winter.filter((c) => objectOf(c) === 'Key');
  const hares = fullDeck().filter((c) => omenOf(c) === 'Hare');
  const row = (what, k) => guide.includes(`<dt>${what}</dt><dd>${k}</dd>`);
  check('scoring in short: under the players at all times, sets of 5 first, with the points the engine gives', row('5 of one season or one object*', pts(winter.slice(0, 5), 'set')) && row('Each extra', `+${pts(winter.slice(0, 6), 'set') - pts(winter.slice(0, 5), 'set')}`) && row('3 of one season <em>and</em> object', pts(trio, 'trio')) && row('2 of one omen', pts(hares.slice(0, 2), 'omen')) && row('All 3', pts(hares, 'omen')) && row('Clear Sky', '2') && /largest set only/.test(guide), guide.slice(0, 300));
}

// ---------- How to play and the setup field ----------
{
  const how = howToPlayHtml({ SCRIBES: 'half' });
  const order = ['Reading a card', 'Set up a hand', 'Your turn', 'The third Scribe', 'Clear Sky', 'Scoring', 'End of the game'].map((h) => how.indexOf(`<h3>${h}</h3>`));
  check('how to play: the rule book\'s order', order.every((at, i) => at > (i ? order[i - 1] : 0)), order.join(','));
  check('how to play: the star signs go by their names, and none of the old ones', SIGNS.every((n) => how.includes(`<span>${n}<small>`)) && !/Twins|Maiden|Lady with scales|Water-bearer|the Goat/.test(how));
  check('how to play: a caught player loses this hand\'s card points only', /loses this hand's card points, and only those:<\/b> points from earlier hands and Clear Sky cards are kept/.test(how));
  check('how to play: both kinds of card, the scoring table and the rule book', /zc--pictures/.test(how) && /zc--symbols/.test(how) && /how__table/.test(how) && /rules\/shadow-omens-rule-book-v6\.pdf/.test(how));
  const omenCards = fullDeck().filter((c) => omenOf(c));
  check('how to play: no card with an omen is named or shown', omenCards.every((c) => !how.includes(cardName(c)) && !how.includes(cardFace(c))));
  check('how to play: the third-of-the-deck switch is followed', /bottom third/.test(howToPlayHtml({ SCRIBES: 'third' })) && /bottom half/.test(how));
  setLook('symbols');
  const field = extraFieldsHtml();
  check('setup: Cards offers both looks, starting on With symbols', /value="pictures"/.test(field) && /value="symbols" checked/.test(field) && /Pictures only/.test(field) && /With symbols/.test(field));
  check('setup: a form without the field gives the look that is on', JSON.stringify(readExtras({ elements: {} })) === '{"cards":"symbols"}' && JSON.stringify(readExtras(undefined)) === '{"cards":"symbols"}');
  syncExtras({ elements: { cards: { value: 'pictures' } } });
  check('setup: choosing a look switches it, and it is remembered for the next setup page', currentLook() === 'pictures' && /value="pictures" checked/.test(extraFieldsHtml()));
  syncExtras({ elements: {} });
  setLook('nonsense');
  check('look: a missing field or an unknown value changes nothing', currentLook() === 'pictures');
}

done();
