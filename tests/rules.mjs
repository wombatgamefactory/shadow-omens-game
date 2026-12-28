// rules.mjs - one check or more per numbered rule (R1 to R10, the variant RV1, the player view PV, T-a to T-j).
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/rules.mjs

import { suite, position, play, makeDeal, conservation, roundTrip, same, throws } from './lib.mjs';
import {
  startGame, applyAction, getValidActions, getPlayBlockReason, getActionBlockReason, scorePile, viewFor, unknownCards,
  determinise, legalActionsFromView, describeEvent, cloneState, makeRng, rngPick, shuffle, fullDeck, cardInfo, signOf, signName,
  SIGNS, SEASONS, OBJECTS, OMENS, rulesCode, resolveVariants, DRAW_PILE_SIZE,
} from '../src/engine/index.js';

const { check, done } = suite('rules');
const J = JSON.stringify;
const S = (ids) => ids.map(String); // card ids are strings

// ---------- R1 ----------
{
  const all = fullDeck().map(cardInfo);
  check('R1.1 48 cards, 12 star signs x 4 seasons', all.length === 48 && SIGNS.length === 12);
  check('R1.4 sign = floor((id-1)/4), season = (id-1) % 4', all.every((c) => typeof c.id === 'string' && c.signIndex === Math.floor((c.id - 1) / 4) && c.season === SEASONS[(c.id - 1) % 4]));
  check('R1.9 12 cards of each season and object', SEASONS.every((s) => all.filter((c) => c.season === s).length === 12) && OBJECTS.every((o) => all.filter((c) => c.object === o).length === 12));
  check('R1.9 3 of every season-and-object pairing and of each omen', SEASONS.every((s) => OBJECTS.every((o) => all.filter((c) => c.season === s && c.object === o).length === 3)) && OMENS.every((m) => all.filter((c) => c.omen === m).length === 3));
  check('R1.9 each star sign has every season once, every object once and one omen', SIGNS.every((n) => {
    const g = all.filter((c) => c.sign === n);
    return new Set(g.map((c) => c.season)).size === 4 && new Set(g.map((c) => c.object)).size === 4 && g.filter((c) => c.omen).length === 1;
  }));
  check('R1.7 card names', signName(25) === 'Libra' && signName(9) === 'Gemini' && signName(48) === 'Pisces' && cardInfo(12).title === 'The Sign in the Sky' && cardInfo(12).omen === 'Southern Cross');
}

// ---------- R2 set up, RV1 ----------
for (const value of ['half', 'third']) {
  const top = value === 'half' ? 15 : 20;
  let ok = true; let repeatsOk = true; let withRepeats = 0; let why = '';
  for (let seed = 0; seed < 300; seed++) {
    const { state: s } = startGame({ seed, players: 2, rules: { SCRIBES: value }, firstDealer: 0 });
    const good = s.hands.every((h) => h.length === 5) && s.table.length === 8 && new Set(s.table.map(signOf)).size === 8
      && s.draw.length === DRAW_PILE_SIZE && s.draw.filter((c) => c === '0').length === 3 && s.draw.slice(0, top).every((c) => c !== '0') && conservation(s).ok;
    if (!good) { ok = false; why = `seed ${seed}`; }
    // the repeats, worked out again from the same shuffle, must all be in the part that holds the Scribes
    const deck = shuffle(makeRng(seed), fullDeck());
    const signs = new Set(); const under = [];
    for (let i = 10; signs.size < 8; i++) { if (signs.has(signOf(deck[i]))) under.push(deck[i]); else signs.add(signOf(deck[i])); }
    if (under.length) withRepeats++;
    if (!under.every((c) => s.draw.indexOf(c) >= top)) repeatsOk = false;
  }
  check(`R2.2-R2.5/RV1 ${value}: 5 each, 8 signs on the table, 33 in the pile, the top ${top} free of Scribes (300 deals)`, ok, why);
  check(`R2.3-R2.4 ${value} (T-g): a repeated star sign goes to the bottom part`, repeatsOk && withRepeats > 200, `${withRepeats}`);
  check(`RV1 ${value}: some deal has a Scribe at entry ${top}`, Array.from({ length: 300 }, (_, i) => startGame({ seed: i, players: 2, rules: { SCRIBES: value } }).state.draw[top]).includes('0'));
}
check('RV1 rules code and resolving', rulesCode(resolveVariants({})) === 'std' && rulesCode(resolveVariants({ SCRIBES: 'third' })) === 'scr-third' && throws(() => resolveVariants({ SCRIBES: 'all' })) && throws(() => resolveVariants({ NOPE: 'x' })));
check('R1.5 two players only', throws(() => startGame({ seed: 1, players: 3 })) && throws(() => startGame({ seed: 1, players: 1 })));
check('R10.1 the engine never reads extras', (() => {
  const a = startGame({ seed: 5, players: 2 }).state;
  const b = startGame({ seed: 5, players: 2, extras: { cards: 'pictures' } }).state;
  return b.extras.cards === 'pictures' && J({ ...a, extras: null }) === J({ ...b, extras: null });
})());

// ---------- R10.2 fixed deals ----------
const TABLE = [1, 5, 9, 13, 17, 21, 25, 29]; // Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio
const H0 = [2, 6, 33, 37, 41];
const H1 = [10, 14, 34, 38, 42];
{
  const d = makeDeal({ hands: [H0, H1], table: TABLE });
  check('R10.2 a fixed deal is used as it stands', (() => { const s = position({ hands: [H0, H1], table: TABLE }); return same(s.draw, d.draw) && same(s.table, S(TABLE)) && same(s.hands[1], S(H1)); })());
  const bad = (deal) => throws(() => startGame({ seed: 1, players: 2, deals: [deal] }));
  check('R10.2 a bad deal is refused', bad({ ...d, table: S([1, 2, 9, 13, 17, 21, 25, 29]) }) && bad({ ...d, draw: d.draw.slice(1) }) && bad({ ...d, draw: d.draw.map((c) => (c === '0' ? '3' : c)) }) && bad({ ...d, hands: [S(H0), S([2, 14, 34, 38, 42])] }));
}

// ---------- R3 the turn ----------
{
  const s = position({ hands: [H0, H1], table: TABLE, draw: [47] });
  const acts = getValidActions(s);
  check('R3.2 every card in hand, and quit, is legal', acts.length === 6 && same(acts.map((a) => a.card ?? 'q'), [...S(H0), 'q']));
  check('R3.2 quit is legal with nothing to keep, on the first turn', getActionBlockReason(s, { type: 'quit' }) === null);
  check('R3.1 refusals: not your turn, a card not held, an unknown action', getPlayBlockReason(s, 1, 10) === 'It is not your turn.' && getPlayBlockReason(s, 0, 10) !== null && getActionBlockReason(s, { type: 'pass' }) !== null && throws(() => applyAction(s, { type: 'play', card: 10 })));
  check('R3.2 a card id may arrive as a string (the page), never as anything else', getPlayBlockReason(s, 0, '2') === null && getPlayBlockReason(s, 0, '2x') !== null && getPlayBlockReason(s, 0, true) !== null);
  const before = J(s);
  check('R3.1 a refused action changes nothing', throws(() => applyAction(s, { type: 'play', card: '99' })) && J(s) === before);
}
{
  // T-j, rule book example 1: a played Leo takes the Leo on the table.
  const s = position({ hands: [[2, 6, 18, 37, 41], H1], table: TABLE, draw: [47] });
  const ev = play(s, 18);
  check('R3.3/T-j a played Leo takes the Leo on the table', same(ev.map((e) => e.type), ['play', 'take', 'draw']) && ev[1].card === '18' && ev[1].taken === '17' && same(s.piles[0], S([18, 17])) && !s.table.includes('17') && s.table.length === 7);
  check('R3.5/R3.6/R3.7 draw one, then the other player', s.hands[0].length === 5 && s.hands[0].includes('47') && s.toAct === 1);
  const ev2 = play(s, 42); // Aquarius: not on the table
  check('R3.3 no match: the card stays on the table', same(ev2.map((e) => e.type), ['play', 'lay', 'draw']) && s.table.includes('42') && s.piles[1].length === 0 && s.toAct === 0);
}

// ---------- R4 Clear Sky ----------
{
  const s = position({ hands: [H0, H1], table: TABLE, draw: [47] });
  s.table = ['1']; // one Aries on the table
  const ev = play(s, 2);
  check('R4.1/T-e a take that empties the table gives a Clear Sky', ev.some((e) => e.type === 'clearSky' && e.seat === 0) && s.clearSky[0] === 1 && s.handClearSky[0] === 1 && s.table.length === 0);
  const ev2 = play(s, 10);
  check('R3.4/R4.1 laying on an empty table gives no Clear Sky', !ev2.some((e) => e.type === 'clearSky') && same(s.table, ['10']) && s.clearSky[1] === 0);
}
{
  // R4.2: the Clear Sky is kept when the same turn's draw is the third Scribe.
  const s = position({ hands: [H0, H1], table: TABLE, draw: [0] });
  s.table = ['1']; s.scribes = 2; s.draw = S([0, 47]);
  const ev = play(s, 2);
  const end = ev.find((e) => e.type === 'handEnd');
  check('R4.2/R6.3/T-e a Clear Sky won on the turn that draws the third Scribe is kept', !!end && end.seats[0].caught && end.seats[0].clearSky === 1 && s.clearSky[0] === 1 && end.scores[0] === 0);
}

// ---------- R5 Scribes ----------
{
  const s = position({ hands: [H0, H1], table: TABLE, draw: [0, 47, 3] });
  const ev = play(s, 33);
  check('R5.2 a Scribe is set aside and you draw again', same(ev.map((e) => e.type), ['play', 'lay', 'scribe', 'draw']) && ev[2].count === 1 && ev[3].card === '47' && s.scribes === 1 && s.hands[0].length === 5);
}
{
  const s = position({ hands: [H0, H1], table: TABLE, draw: [0, 0, 47] });
  const ev = play(s, 33);
  check('R5.3/T-a two Scribes in one draw: both counted, one card drawn', same(ev.map((e) => e.type), ['play', 'lay', 'scribe', 'scribe', 'draw']) && same(ev.filter((e) => e.type === 'scribe').map((e) => e.count), [1, 2]) && s.scribes === 2 && s.phase === 'play' && s.draw.length === 30);
}
{
  const s = position({ hands: [H0, H1], table: TABLE, draw: [0, 0, 0, 47] });
  const ev = play(s, 33);
  check('R5.3/R5.4 three in one draw: the third ends the hand and no card is drawn', same(ev.map((e) => e.type), ['play', 'lay', 'scribe', 'scribe', 'scribe', 'handEnd', 'handStart']) && s.handLog[0].reason === 'third-scribe' && s.handLog[0].drawer === 0);
}

// ---------- R6 and R7 ----------
const WINTER_PILE = [4, 3, 20, 18, 36, 23]; // worth 5: the Winter Skull trio and nothing else
{
  // T-b: the third Scribe is the drawer's draw while the rival still plays.
  const s = position({ hands: [H0, H1], table: TABLE, draw: [0] });
  s.scribes = 2; s.piles = [S(WINTER_PILE), S([8, 7, 12, 11, 16, 15])];
  const rival = scorePile(s.piles[1]).total;
  s.totals = [3, 1];
  const ev = play(s, 33);
  const end = ev.find((e) => e.type === 'handEnd');
  check('R6.1/T-b only the drawer scores nothing; what was lost is reported', end.seats[0].total === 0 && end.seats[0].lostTotal === 5 && end.seats[0].caught && end.seats[0].lines.length === 1);
  check('R6.2 the rival, who has not quit, scores as normal', end.seats[1].total === rival && !end.seats[1].caught && !end.seats[1].quit && end.seats[1].lostTotal === 0);
  check('R6.3 earlier hands are kept', s.totals[0] === 3 && s.totals[1] === 1 + rival);
  check('R6.5 the last take stays in the pile but counts for nothing', s.handLog[0].piles[0].length === 6 && s.handLog[0].scores[0] === 0);
  check('R5.4 the drawer takes no card', ev.filter((e) => e.type === 'draw').length === 0);
}
{
  // T-j example 2 and T-c, T-f: a pile worth 6 quits and keeps 6; the rival then plays alone and is caught.
  const s = position({ hands: [H0, H1], table: TABLE, draw: [47, 0, 0, 46, 0] });
  s.piles[0] = S([16, 32, 48, 4, 8, 22]); // Winter x5 = 1, Winter Key = 5
  s.draw = s.draw.filter((c) => !s.piles[0].includes(c)); s.draw.unshift('44');
  check('R7.2 T-j: this pile is worth 6', scorePile(s.piles[0]).total === 6, J(scorePile(s.piles[0])));
  const ev = play(s, 'q');
  check('R7.1/R7.2 quitting plays and draws nothing and keeps the score', same(ev.map((e) => e.type), ['quit']) && ev[0].total === 6 && s.quit[0] && s.hands[0].length === 5 && s.toAct === 1);
  play(s, 10);
  check('R3.6/R7.3/T-f after one quits the other takes every turn', s.toAct === 1 && s.phase === 'play');
  check('R7.3/R7.5 the quitter cannot act', getPlayBlockReason(s, 0, 2) === 'It is not your turn.' && legalActionsFromView(viewFor(s, 0)).length === 0);
  s.scribes = 2; s.draw = ['0', ...s.draw.filter((c) => c !== '0')];
  s.piles[1] = S([12, 11, 24, 23]); const mine = s.piles[1];
  const ev2 = play(s, 34);
  const end = ev2.find((e) => e.type === 'handEnd');
  check('R6.4/T-c a lone player who draws the third Scribe scores nothing; the quitter keeps theirs', end.drawer === 1 && end.scores[0] === 6 && end.scores[1] === 0 && end.seats[0].quit && !end.seats[0].caught && mine.length === 4);
}
{
  // T-d
  const s = position({ hands: [H0, H1], table: TABLE });
  s.piles = [S(WINTER_PILE), S([16, 15, 32, 31, 48, 47, 40, 39])];
  s.draw = s.draw.filter((c) => !s.piles.flat().includes(c));
  const ev = play(s, 'q', 'q');
  const end = ev.find((e) => e.type === 'handEnd');
  check('R7.4/T-d both quit: the hand ends and both score', end.reason === 'both-quit' && end.drawer === null && end.scores[0] === scorePile(s.handLog[0].piles[0]).total && end.scores[0] === 5 && end.scores[1] === scorePile(s.handLog[0].piles[1]).total && s.handNo === 1);
  check('R2.1/R9.4 the next hand: everything gathered, the other player starts', s.piles.every((p) => !p.length) && !s.quit[0] && !s.quit[1] && s.scribes === 0 && s.starter === 1 && s.toAct === 1 && s.totals[0] === 5 && conservation(s).ok);
  check('R10.3 the hand-end events are in order', same(ev.map((e) => e.type), ['quit', 'quit', 'handEnd', 'handStart']));
}

// ---------- R8 scoring ----------
{
  const rows = [
    ['rule book example 3 (T-i)', [19, 20, 30, 32, 34, 36, 10, 12, 6, 8, 1, 4], 9, ['set Winter 2', 'trio Winter Skull 5', 'omen Southern Cross 1', 'omen Raven 1']],
    ['trio only', [4, 20, 36], 5, ['trio Winter Skull 5']],
    ['pair of omens', [4, 30], 1, ['omen Raven 1']],
    ['all three of an omen', [19, 24, 45], 5, ['omen Hare 5']],
    ['season set of 6', [1, 5, 9, 13, 17, 21], 2, ['set Spring 2']],
    ['object set of 5', [13, 18, 28, 45, 2], 1, ['set Lantern 1']],
    ['set and trio share cards', [16, 32, 48, 4, 8], 6, ['set Winter 1', 'trio Winter Key 5']],
    ['four of a kind', [4, 8, 12, 16], 0, []],
    ['empty pile', [], 0, []],
  ];
  for (const [name, ids, total, lines] of rows) {
    const got = scorePile(S(ids));
    check(`R8.8 ${name}`, got.total === total && same(got.lines.map((l) => `${l.kind} ${l.name} ${l.points}`), lines), J(got));
  }
  const ex = scorePile(S([19, 20, 30, 32, 34, 36, 10, 12, 6, 8, 1, 4]));
  check('R8.7 each line lists the cards that make it', same(ex.lines[1].cards, S([4, 20, 36])) && same(ex.lines[2].cards, S([6, 12])) && same(ex.lines[3].cards, S([4, 30])));
  check('R8.1 sets score count - 4, up to 12 cards 8', scorePile(fullDeck().filter((c) => c % 4 === 1 && c)).lines[0].points === 8);
  check('R8.2 a tie for the largest names objects before seasons', (() => { const l = scorePile(S([4, 20, 36, 8, 12, 5, 10])).lines[0]; return l.name === 'Skull' && l.points === 1; })(), J(scorePile(S([4, 20, 36, 8, 12, 5, 10]))));
  const tie = S([8, 17, 1, 11, 27]); // five Hourglass cards: 1 8 11 17 27 (object) and only two of any season
  check('R8.2 the set line is a single one', scorePile(tie).lines.filter((l) => l.kind === 'set').length === 1 && scorePile(tie).lines[0].name === 'Hourglass');
  check('R8.5 scoring never depends on the order of the cards', scorePile([...ex.lines[0].cards].reverse()).total === scorePile(ex.lines[0].cards).total);
}

// ---------- R9 hands, game, ties; R10.3; CN ----------
{
  const starters = []; let finished = 0; let ok = true; let shared = 0; let why = '';
  for (let g = 0; g < 400; g++) {
    const started = startGame({ seed: `r9-${g}`, players: 2, firstDealer: g % 2 });
    const s = started.state;
    const rng = makeRng(`a-${g}`);
    const events = [...started.events];
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 500) {
      const acts = getValidActions(s);
      events.push(...applyAction(s, rng && rngPick(rng, [...acts, ...acts.filter((a) => a.type === 'play'), ...acts.filter((a) => a.type === 'play')])));
      const c = conservation(s);
      if (!c.ok) { ok = false; why = c.problem; }
    }
    finished += s.phase === 'over' ? 1 : 0;
    const starts = events.filter((e) => e.type === 'handStart').map((e) => e.starter);
    starters.push(same(starts, [g % 2, 1 - (g % 2), g % 2, 1 - (g % 2)]));
    const r = s.result;
    const sum = [0, 1].map((x) => s.handLog.reduce((t, h) => t + h.scores[x], 0) + 2 * s.clearSky[x]);
    const end = events[events.length - 1];
    if (!(same(r.finals, sum) && same(r.totals, sum) && end.type === 'gameEnd' && same(end.finals, sum) && s.handLog.length === 4)) { ok = false; why = `finals ${g}`; }
    const top = Math.max(...sum);
    if (!same(r.winners, [0, 1].filter((x) => sum[x] === top))) { ok = false; why = `winners ${g}`; }
    if (r.winners.length === 2) shared++;
  }
  check('R9.3/R9.7 400 games of exactly four hands finish', finished === 400);
  check('R9.4 the starter alternates each hand', starters.every(Boolean));
  check('R9.5/R9.6 finals = hand points + 2 x Clear Sky; the higher wins, equal is shared (T-h)', ok && shared > 0, `${why} shared ${shared}`);
}
{
  // T-h: a shared win made on purpose
  const s = startGame({ seed: 9, players: 2 }).state;
  while (s.phase !== 'over') play(s, 'q');
  check('R9.6/T-h all quitting at once is a shared win on 0', s.result.shared && same(s.result.winners, [0, 1]) && s.result.margin === 0 && s.handLog.every((h) => h.reason === 'both-quit'));
  check('CN4 the last hand\'s cards stay in place', s.table.length === 8 && s.hands.every((h) => h.length === 5));
  check('R3.1 nothing is legal once the game is over', getValidActions(s).length === 0 && getActionBlockReason(s, { type: 'quit' }) === 'The game is over.');
  check('R9.4 firstDealer is drawn from the seed when not given', new Set(Array.from({ length: 40 }, (_, i) => startGame({ seed: i, players: 2 }).state.starter)).size === 2);
}

// ---------- R10.4 event lines ----------
{
  const banned = /\b(Spring|Summer|Autumn|Winter|Lantern|Skull|Key|Hourglass|Comet|Southern Cross|Hare|Raven)\b/;
  let lines = 0; let bad = ''; let named = 0;
  for (let g = 0; g < 60; g++) {
    const started = startGame({ seed: `d-${g}`, players: 2 });
    const s = started.state;
    const rng = makeRng(g);
    let events = started.events;
    for (;;) {
      for (const e of events) {
        const t = describeEvent(e, ['You', 'Bot']);
        if (t === null) continue;
        lines++;
        if (banned.test(t) || /undefined|NaN/.test(t)) bad = t;
        if (e.type === 'draw') { if (cardInfo(e.card).title && t.includes(cardInfo(e.card).title)) named++; }
      }
      if (s.phase === 'over') break;
      events = applyAction(s, rngPick(rng, getValidActions(s)));
    }
  }
  check('R10.4 no event line names a season, object or omen', !bad && lines > 500, bad);
  check('R10.4 a drawn card is never named', named === 0);
  check('R10.4 a shared win names both', describeEvent({ type: 'gameEnd', winners: [0, 1], winningScore: 3 }, ['Charles', 'Loretta']) === 'A shared win: Charles and Loretta on 3 points.');
}

// ---------- player view (PV1 to PV6) ----------
{
  let states = 0; let viewLeak = ''; let detOk = true; let detWhy = ''; let cleanOk = true; let rivalVaries = false; let played = 0;
  for (let g = 0; g < 80; g++) {
    const s = startGame({ seed: `v-${g}`, players: 2, rules: g % 2 ? { SCRIBES: 'third' } : {} }).state;
    const rng = makeRng(`vv-${g}`);
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 500) {
      const seat = s.toAct;
      if (guard % 3 === 0) {
        states++;
        const v = viewFor(s, seat);
        const text = J(v);
        if (['draw', 'rng', 'seed', 'hands', 'deals'].some((k) => k in v)) viewLeak = `key in view ${g}`;
        // PV3: rearranging everything hidden must not change the view.
        const t = cloneState(s);
        const hidden = shuffle(makeRng(`h-${g}-${guard}`), [...t.hands[1 - seat], ...t.draw.filter((c) => c !== '0')]);
        t.hands[1 - seat] = hidden.slice(0, t.hands[1 - seat].length).sort((a, b) => a - b);
        let k = t.hands[1 - seat].length;
        t.draw = shuffle(makeRng(`z-${g}-${guard}`), t.draw.map((c) => (c === '0' ? '0' : hidden[k++])));
        if (J(viewFor(t, seat)) !== text) viewLeak = `hidden cards change the view ${g}`;
        if (unknownCards(v).length !== s.hands[1 - seat].length + s.draw.filter((c) => c !== '0').length) viewLeak = 'PV4 unknown count';
        if (!same(legalActionsFromView(v), getValidActions(s))) viewLeak = 'PV6';
        // PV5
        const before = J(v);
        const drng = makeRng(`det-${g}-${guard}`);
        const worlds = [determinise(v, drng), determinise(v, drng), determinise(v, drng)];
        if (J(v) !== before) { detOk = false; detWhy = 'the view was changed'; }
        for (const w of worlds) {
          const c = conservation(w);
          const clean = Math.max(0, v.params.topCards - (DRAW_PILE_SIZE - v.drawCount));
          if (!c.ok) { detOk = false; detWhy = c.problem; }
          if (w.draw.slice(0, clean).includes('0')) cleanOk = false;
          if (J(viewFor(w, seat)) !== text) { detOk = false; detWhy = 'the world shows another view'; }
          if (J(w.hands[1 - seat]) !== J(worlds[0].hands[1 - seat])) rivalVaries = true;
          const x = cloneState(w);
          let n = 0;
          while (x.phase !== 'over' && x.handNo === w.handNo && n++ < 100) applyAction(x, getValidActions(x)[0], { silent: true });
          played += x.handNo > w.handNo ? 1 : 0;
        }
      }
      applyAction(s, rngPick(rng, [...getValidActions(s).filter((a) => a.type === 'play'), ...getValidActions(s).filter((a) => a.type === 'play'), ...getValidActions(s)]));
    }
  }
  check(`PV1-PV3 the view holds nothing hidden (${states} states)`, !viewLeak && states > 500, viewLeak);
  check('PV5 a determinised world is complete, legal and shows the same view', detOk, detWhy);
  check('PV5 no Scribe in the part of the pile that cannot hold one', cleanOk);
  check('PV5 the rival\'s hand is really dealt again, and worlds play on', rivalVaries && played > states, `${played}`);
}

// ---------- JSON ----------
{
  const s = startGame({ seed: 3, players: 2 }).state;
  check('the state is plain JSON', same(roundTrip(s), s));
}

done();
