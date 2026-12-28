// stats-game.mjs - what is this game's own in the stats, analytics and bug report: its record fields, its CSV cells,
// its summary sums, its section of the stats screen, its analytics parameters and its bug-report action entries.
// Every figure is checked against the engine's own events. The kit's frame is tests/kit/stats-node.mjs.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/stats-game.mjs

import { suite, roundTrip, same } from './lib.mjs';
import { game } from '../src/kit/adapter.js';
import { createController } from '../src/kit/controller.js';
import { createStatsStore, createRecorder, toCsv, csvColumnNames, gameToRow, summarise } from '../src/kit/stats-store.js';
import { statsHtml } from '../src/kit/stats-view.js';
import * as analytics from '../src/kit/analytics.js';
import { logActionEvent, _resetLogs, buildReport } from '../src/kit/bug-report.js';
import { handRecord } from '../src/game/stats.js';
import { scorePile } from '../src/engine/index.js';
import { setLook } from '../src/ui/look.js';

const { check, done } = suite('stats-game');
const { stats, bugReport } = game();

const memory = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
};

/** A finished game played by bots, recorded the way the page records it. `people` seats are described as human. */
function finished(seed, { people = [], look = 'symbols', rules = {}, levels = ['easy', 'medium'] } = {}) {
  setLook(look);
  const ctl = createController({ seats: levels.map((type) => ({ type })), seed, rules });
  const events = [...ctl.startEvents];
  ctl.subscribe(() => events.push(...ctl.lastEvents));
  ctl.runBots();
  const seats = levels.map((type, i) => ({ type: people.includes(i) ? 'human' : type, name: '' }));
  const rec = createRecorder(createStatsStore(memory)).gameEnd({ state: ctl.state, seats, seed });
  return { ctl, state: ctl.state, seats, seed, rec, events };
}

// ---------- the record against the engine's events, over many seeded games ----------
const games = Array.from({ length: 24 }, (_, i) => finished(100 + i, { people: i % 3 === 2 ? [] : [0], look: i % 2 ? 'pictures' : 'symbols' }));
{
  const bad = [];
  const seen = { set: 0, trio: 0, omen: 0, sky: 0, quit: 0, caught: 0 };
  for (const { rec, state, events } of games) {
    const count = (type) => [0, 1].map((s) => events.filter((e) => e.type === type && e.seat === s).length);
    const ends = events.filter((e) => e.type === 'handEnd');
    const sum = (seat, f) => ends.reduce((t, e) => t + f(e.seats[seat], e), 0);
    const byKind = (kind) => [0, 1].map((s) => sum(s, (x) => (x.caught ? 0 : x.lines.filter((l) => l.kind === kind).reduce((t, l) => t + l.points, 0))));
    const fail = (what) => bad.push(`${state.seed}: ${what}`);
    if (rec.hands !== 4 || ends.length !== 4 || rec.hand_log.length !== 4 || !same(rec.hand_scores, ends.map((e) => e.scores))) fail('hands');
    if (!same(rec.quit_hands, count('quit'))) fail('quit_hands');
    if (!same(rec.caught_hands, [0, 1].map((s) => ends.filter((e) => e.drawer === s).length))) fail('caught_hands');
    if (!same(rec.clear_sky, count('clearSky'))) fail('clear_sky');
    for (const k of ['set', 'trio', 'omen']) if (!same(rec[`${k}_points`], byKind(k))) fail(k);
    if (!same(rec.lost_points, [0, 1].map((s) => sum(s, (x) => x.lostTotal)))) fail('lost');
    // the pile of every hand scored again must give the same points
    for (const h of state.handLog) h.piles.forEach((p, s) => { if (scorePile(p).total !== h.seats[s].total + h.seats[s].lostTotal) fail('pile'); });
    if (!rec.totals.every((t, s) => t === rec.set_points[s] + rec.trio_points[s] + rec.omen_points[s] + 2 * rec.clear_sky[s])) fail('points do not add up to the totals');
    if (rec.tricks !== events.filter((e) => e.type === 'take').length) fail('takes');
    if (!same(rec.totals, state.result.totals)) fail('totals');
    for (const k of ['set', 'trio', 'omen']) seen[k] += rec[`${k}_points`][0] + rec[`${k}_points`][1];
    seen.sky += rec.clear_sky[0] + rec.clear_sky[1];
    seen.quit += rec.quit_hands[0] + rec.quit_hands[1];
    seen.caught += rec.caught_hands[0] + rec.caught_hands[1];
  }
  check('record: hands, quits, catches, Clear Sky, points by kind and lost points agree with the engine\'s events (24 games)', bad.length === 0, bad.slice(0, 5).join('; '));
  check('record: the seeded games hold some of every kind of thing counted', Object.values(seen).every((v) => v > 0), JSON.stringify(seen));
  check('record: the kind of cards is the look at the end', games.every((g, i) => g.rec.cards === (i % 2 ? 'pictures' : 'symbols')));
  const g = games[0];
  check('record: the hand breakdown is a pure function of the log entry', same(handRecord(g.state.handLog[0]), g.rec.hand_log[0]));
  check('record: is plain JSON', same(roundTrip(g.rec), g.rec));
}
{
  // switched after the start: the record holds the look at the end
  setLook('pictures');
  const ctl = createController({ seats: [{ type: 'easy' }, { type: 'easy' }], seed: 3 });
  ctl.runBots();
  setLook('symbols');
  const rec = createRecorder(createStatsStore(memory)).gameEnd({ state: ctl.state, seats: ctl.seats, seed: 3 });
  check('record: a switch in mid-game counts as the look switched to', rec.cards === 'symbols');
}

// ---------- the CSV cells ----------
{
  const rec = games[0].rec;
  const header = csvColumnNames();
  const row = gameToRow(rec);
  const cell = (name) => row[header.indexOf(name)];
  const own = ['cards', 'quit_hands', 'caught_hands', 'clear_sky', 'set_points', 'trio_points', 'omen_points', 'lost_points'];
  check('csv: the game\'s columns are there and duration_seconds is last', own.every((c) => header.includes(c)) && header.includes('takes') && header.at(-1) === 'duration_seconds');
  check('csv: the cells are the record\'s figures', cell('cards') === rec.cards && cell('takes') === rec.tricks && own.slice(1).every((c) => cell(c) === rec[c].join(' ')));
  check('csv: one row per game, as many cells as columns', (() => {
    const lines = toCsv(games.map((g) => g.rec)).trim().split('\n');
    return lines.length === games.length + 1 && lines.every((l) => l.split(',').length === header.length);
  })());
}

// ---------- the summary sums and the section ----------
{
  const recs = games.map((g) => g.rec);
  const a = summarise(recs).all.sums;
  const humanSeat0 = recs.filter((r) => r.seats[0].type === 'human');
  const by = (look) => humanSeat0.filter((r) => r.cards === look);
  const tot = (list, f) => list.reduce((t, r) => t + f(r), 0);
  check('summary: pictures and symbols count people only', ['pictures', 'symbols'].every((l) => by(l).length > 0
    && a[`${l}_games`] === by(l).length && a[`${l}_seats`] === by(l).length && a[`${l}_hands`] === 4 * by(l).length
    && a[`${l}_score`] === tot(by(l), (r) => r.totals[0]) && a[`${l}_quit`] === tot(by(l), (r) => r.quit_hands[0])
    && a[`${l}_caught`] === tot(by(l), (r) => r.caught_hands[0]) && a[`${l}_wins`] === tot(by(l), (r) => (r.winners.includes(0) ? 1 : 0))));
  check('summary: quits and Clear Sky add up over every seat', a.human_quit + (a.easy_quit || 0) + (a.medium_quit || 0) === tot(recs, (r) => r.quit_hands[0] + r.quit_hands[1])
    && a.skies === tot(recs, (r) => r.clear_sky[0] + r.clear_sky[1]) && a.hands_all === 4 * recs.length);

  const html = statsHtml({ games: recs }, 'all');
  const at = html.indexOf(`<h3>${stats.section.title}</h3>`);
  check('stats screen: the section follows "Scores by player count"', at > html.indexOf('<h3>Scores by player count</h3>') && at < html.indexOf('<h3>Ties and the tiebreak</h3>'));
  check('stats screen: it compares the two looks and says where points come from', ['Pictures only', 'With symbols', 'Quit in time', 'Where points come from', 'Lost to the Scribe'].every((t) => html.includes(t)));
  const avg = (a.pictures_score / a.pictures_seats).toFixed(1);
  check('stats screen: the pictures-only row shows its games and average score', html.includes(`<th scope="row">Pictures only</th><td>${a.pictures_games}</td><td>${avg}</td>`), avg);
  check('stats screen: no raw values, and no tiebreak column', !/undefined|NaN|\[object|Tiebreak decided/.test(html));
  const bots = statsHtml({ games: recs.filter((r) => r.seats[0].type !== 'human') }, 'all');
  check('stats screen: with no person it says there is nothing to compare', /nothing to compare/.test(bots) && !/undefined|NaN/.test(bots));
  const third = finished(9, { rules: { SCRIBES: 'third' }, people: [0] }).rec;
  check('stats screen: the other rules code is split out and explained', /scr-third/.test(statsHtml({ games: [recs[0], third] }, 'all')));
}

// ---------- the analytics parameters ----------
{
  const calls = [];
  globalThis.window = { gtag: (...a) => calls.push(a), addEventListener() {} };
  const run = (g, startLook, endLook) => {
    calls.length = 0;
    analytics._reset();
    const info = { seed: g.seed, players: 2, seats: g.seats, rulesCode: g.state.rulesCode, state: g.state };
    setLook(startLook);
    analytics.trackGameStart(info);
    setLook(endLook);
    analytics.trackGameEnd({ ...info, result: g.state.result });
    return { start: calls[0][2], end: calls[1][2] };
  };
  try {
    const g = games.find((x) => x.seats[0].type === 'human' && x.rec.quit_hands[0] > 0);
    const { start, end } = run(g, 'pictures', 'symbols');
    check('analytics: card_look is the look at the start on game_start and at the end on game_end', start.card_look === 'pictures' && end.card_look === 'symbols');
    check('analytics: hands_quit and hands_caught are the people\'s only', end.hands_quit === g.rec.quit_hands[0] && end.hands_caught === g.rec.caught_hands[0], JSON.stringify(end));
    check('analytics: game_start carries no result', !('hands_quit' in start) && !('hands_caught' in start));
    const two = finished(55, { people: [0, 1] });
    const both = run(two, 'symbols', 'symbols').end;
    check('analytics: two people are added together', both.hands_quit === two.rec.quit_hands[0] + two.rec.quit_hands[1] && both.hands_caught === two.rec.caught_hands[0] + two.rec.caught_hands[1]);
    const none = run(finished(56), 'symbols', 'symbols').end;
    check('analytics: an all-bot game sends neither count', !('hands_quit' in none) && !('hands_caught' in none) && none.card_look === 'symbols');
    check('analytics: every parameter sent is on the whitelist', calls.every((c) => Object.keys(c[2]).every((k) => analytics.allowedParams().includes(k))));
    check('analytics: three parameters of the game\'s own', same(game().analytics.params, ['card_look', 'hands_quit', 'hands_caught']));
  } finally {
    delete globalThis.window;
    analytics._reset();
  }
}

// ---------- the bug report ----------
{
  const g = games.find((x) => x.events.some((e) => e.type === 'quit'));
  const seatType = (s) => (g.ctl.seats[s] ? g.ctl.seats[s].type : null);
  const logged = ['play', 'take', 'scribe', 'quit', 'handEnd'];
  const entries = g.events.map((ev) => ({ ev, entry: bugReport.actionEntry(ev, seatType) }));
  check('bug report: a play, a take, a Scribe, a quit and a hand end are logged', logged.every((t) => entries.some((e) => e.ev.type === t && e.entry && typeof e.entry.kind === 'string')));
  check('bug report: a drawn card and every other event is left out', entries.filter((e) => !logged.includes(e.ev.type)).every((e) => e.entry === null) && g.events.some((e) => e.type === 'draw'));
  check('bug report: an entry is plain JSON with no name', entries.filter((e) => e.entry).every((e) => same(roundTrip(e.entry), e.entry) && !('name' in e.entry)));
  _resetLogs();
  const ctl = createController({ seats: [{ type: 'human' }, { type: 'easy' }], seed: 12 });
  for (const ev of g.events) logActionEvent(ev, seatType);
  const rep = buildReport({ ctl, screen: 'game' }, {});
  check('bug report: seat view only: no rival hand, no deck, no seed', bugReport.seatView === true && rep.gameMode === 'seat-view' && !('hands' in rep.game) && !('draw' in rep.game) && !('rng' in rep.game) && rep.controller.seed === null);
  check('bug report: the report\'s action log holds the game\'s entries', rep.actionLog.length > 0 && rep.actionLog.every((x) => typeof x.kind === 'string'));
  _resetLogs();
}

done();
