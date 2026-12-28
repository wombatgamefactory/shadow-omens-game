// components.js - HTML string builders for the game screen: the status bar and table, the two players' panels
// with what they have caught, the hand and the Quit button, the score pad, the log and the hand-end reckoning.
// Pure functions of the view-model; no rules here, and every point comes from scorePile().
//
// What may be named: a caught card may be named and counted in both looks. A card on the table or in a hand is
// drawn by faceHtml() in the look that is on, and nothing else about it is ever written.

import { scorePile, cardName, seasonOf, objectOf, omenOf, describeEvent, SEASONS, OBJECTS, OMENS, DRAW_PILE_SIZE } from '../engine/index.js';
import { esc, img, icon, slug, cardBackImg } from './assets.js';
import { faceHtml, cardLabel, gives } from './cards.js';
import { currentLook } from './look.js';
import { lineLabel, plural, points, owner, verbs } from './text.js';
import { FILL_ORDER, PLACES } from './board.js';

export function avatar(s, cls = 'seat__avatar') {
  return img(`avatar-${s + 1}`, { cls, alt: '', label: '', fallback: `<span class="${esc(cls)} avatar-chip" aria-hidden="true">${s + 1}</span>` });
}

const LOUPE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M14.6 14.6 21 21" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';

const isBot = (vm, s) => vm.types[s] !== 'human';

// ---------- the status bar: the hand number, the Scribes, the deck, what is happening, the deck bar ----------

function scribesHtml(b) {
  const stage = b.stage && b.stage.kind === 'scribe' ? b.stage.count : 0;
  const spot = (n) => {
    const out = b.scribes >= n;
    const inner = out ? img('card-scribe', { cls: 'scribe__art', alt: '', label: 'Scribe' }) : (n === 3 ? icon('closed-book', { cls: 'scribe__book' }) : '');
    return `<span class="scribe${out ? ' is-out' : ''}${n === 3 ? ' scribe--last' : ''}${stage === n ? ' is-new' : ''}">${inner}</span>`;
  };
  return `<div class="scribes" role="img" aria-label="Shadow Scribes drawn: ${b.scribes} of 3. The third ends the hand.">
      <span class="scribes__spots">${spot(1)}${spot(2)}${spot(3)}</span>
      <span class="scribes__words"><b>${b.scribes} of 3</b> Scribes<small>the third ends the hand</small></span>
    </div>`;
}

/** What is going on, in words: the beat on show, else whose turn it is. */
export function statusText(vm) {
  const b = vm.board;
  const st = b.stage;
  if (st) {
    if (st.kind === 'play') return `${vm.names[st.seat]} ${verbs(vm.names[st.seat], 'plays', 'play')} ${cardName(st.card)}.`;
    if (st.kind === 'handStart') return `Hand ${st.handNo + 1} of 4. ${vm.names[st.seat]} ${verbs(vm.names[st.seat], 'starts', 'start')}.`;
    return describeEvent({ ...st, type: st.kind }, vm.names) || '';
  }
  if (b.phase === 'over') return 'The game is over.';
  const s = b.toAct;
  const name = vm.names[s];
  const alone = b.quit[1 - s] ? ` ${vm.names[1 - s]} ${verbs(vm.names[1 - s], 'has', 'have')} quit with ${points(scorePile(b.piles[1 - s]).total)}.` : '';
  if (vm.myTurn) {
    const turn = name === 'You' ? 'Your turn' : `${name} to play`;
    return alone ? `${turn}.${alone}` : `${turn}: play a card, or quit.`;
  }
  if (isBot(vm, s)) {
    const me = vm.humanSeats.length === 1 ? vm.humanSeats[0] : null;
    return me !== null && b.quit[me] ? `${vm.names[me] === 'You' ? 'You have' : `${vm.names[me]} has`} quit. ${name} plays on.` : `${name} is thinking.`;
  }
  return `${name} to play.`;
}

/**
 * The deck as a bar, one cell a card: drawn cards go dark from the left, and a Scribe is set where he was drawn.
 * The red cells are the part of the deck the Scribes were shuffled into: a rule, not a secret.
 */
function deckBarHtml(b) {
  const drawn = DRAW_PILE_SIZE - b.drawCount;
  const cells = Array.from({ length: DRAW_PILE_SIZE }, (_, i) => {
    const n = b.scribeAt.indexOf(i + 1) + 1;
    const cls = [i < drawn ? 'is-drawn' : '', i >= b.safeDraws ? 'is-risky' : '', n ? 'is-scribe' : '', n && n === b.scribes && b.stage && b.stage.kind === 'scribe' ? 'is-new' : ''].filter(Boolean).join(' ');
    return `<i${cls ? ` class="${cls}"` : ''}>${n ? icon('scribe', { cls: 'deckbar__scribe' }) : ''}</i>`;
  }).join('');
  const label = `${b.drawCount} of ${DRAW_PILE_SIZE} cards left in the deck. ${b.scribes} of 3 Scribes drawn.${drawn < b.safeDraws ? ` None can come in the next ${b.safeDraws - drawn}.` : ''}`;
  const words = drawn <= b.safeDraws ? `<span class="deckbar__words" style="left:${(100 * b.safeDraws) / DRAW_PILE_SIZE}%">Scribes hide here</span>` : '';
  return `<div class="deckbar" role="img" aria-label="${label}" title="${label}"><span class="deckbar__cells">${cells}</span>${words}</div>`;
}

/** Both scores in one line, for a narrow screen where the players' panels are below the hand. */
function scorelineHtml(vm) {
  const b = vm.board;
  const one = (s) => `<span class="${b.quit[s] ? 'is-quit' : ''}">${esc(vm.names[s])} <b>${scorePile(b.piles[s]).total}</b>${b.quit[s] ? ' <i>quit</i>' : ''}</span>`;
  return `<p class="scoreline">This hand: ${one(vm.me)} ${one(1 - vm.me)}</p>`;
}

// ---------- the table ----------

const TICK = '<span class="match-tick" aria-hidden="true"></span>';

/** The table cards the hand on show could take this turn, from the engine's own hints. Never with the pictures only. */
function takeable(vm, look) {
  return new Set(look === 'symbols' && vm.myTurn ? [...vm.hints.values()].map((h) => h && h.taken).filter(Boolean) : []);
}

function tableCard(card, look, { cls = '', can = false } = {}) {
  return `<button type="button" class="tcard${cls ? ` ${cls}` : ''}${can ? ' can-take' : ''}" data-table="${card}" data-look="${card}" data-lookkey="table:${card}" data-zoom="${card}" aria-label="${esc(cardLabel(card, look))}.${can ? ' You can take it.' : ''} Look closer">${faceHtml(card, { look })}${can ? TICK : ''}</button>`;
}

function placeHtml(vm, i, look, tail, can) {
  const b = vm.board;
  const card = b.slots[i];
  const st = b.stage && b.stage.slot === i ? b.stage : null;
  let inner = card ? tableCard(card, look, { cls: st && st.kind === 'lay' ? 'is-new' : '', can: can.has(card) }) : '';
  let cls = card ? '' : ' is-empty';
  if (st) {
    const who = `<span class="chip-who">${esc(vm.names[st.seat])} ${verbs(vm.names[st.seat], st.kind === 'take' ? 'takes' : 'plays', st.kind === 'take' ? 'take' : 'play')}</span>`;
    if (st.kind === 'play') {
      inner += `<span class="laid${st.match ? ' laid--on' : ''}">${faceHtml(st.card, { look })}</span>${who}`;
      cls = ' is-stage';
    } else if (st.kind === 'take') {
      const toward = st.seat === vm.me ? 'me' : 'rival';
      inner = `<span class="leaving leaving--${toward}"><span class="leaving__under">${faceHtml(st.taken, { look })}</span><span class="leaving__over">${faceHtml(st.card, { look })}</span></span>${who}`;
      cls = ' is-stage';
    }
  }
  return `<div class="place${cls}${tail ? ' is-tail' : ''}" data-slot="${i}">${inner}</div>`;
}

function bannerHtml(vm) {
  const b = vm.board;
  const st = b.stage;
  if (!st) return '';
  const name = (s) => esc(vm.names[s]);
  if (st.kind === 'scribe') {
    const sub = st.count === 1 ? `${name(st.seat)} drew him. Two more end the hand.`
      : st.count === 2 ? 'The next one ends the hand.'
        : `${name(st.seat)} ${verbs(vm.names[st.seat], 'drew', 'drew')} him, and ${verbs(vm.names[st.seat], 'scores', 'score')} nothing for this hand.`;
    const title = st.count === 1 ? 'A Shadow Scribe' : st.count === 2 ? 'Two Scribes are out' : 'The third Scribe';
    return `<div class="banner banner--scribe banner--scribe${st.count}">${img('card-scribe', { cls: 'banner__art', alt: '', label: 'Scribe' })}<div><p class="banner__title">${title}</p><p class="banner__sub">${sub}</p></div></div>`;
  }
  if (st.kind === 'clearSky') {
    return `<div class="banner banner--sky">${img('card-clear-sky', { cls: 'banner__art', alt: '', label: 'Clear Sky' })}<div><p class="banner__title">Clear Sky</p><p class="banner__sub">${name(st.seat)} took the last card: 2 points at the end of the game.</p></div></div>`;
  }
  if (st.kind === 'quit') {
    return `<div class="banner banner--quit">${icon('quit', { cls: 'banner__icon' })}<div><p class="banner__title">${name(st.seat)} ${verbs(vm.names[st.seat], 'quits', 'quit')}</p><p class="banner__sub">${verbs(vm.names[st.seat], 'Keeps', 'You keep')} ${points(st.total)} this hand.</p></div></div>`;
  }
  if (st.kind === 'handStart') {
    return `<div class="banner banner--hand"><div><p class="banner__title">Hand ${st.handNo + 1} of 4</p><p class="banner__sub">${name(st.seat)} ${verbs(vm.names[st.seat], 'starts', 'start')}.</p></div></div>`;
  }
  return '';
}

/** Where each place sits in the fill order (a narrow screen lays the places out in that order). */
const RANK = Array.from({ length: PLACES }, (_, i) => FILL_ORDER.indexOf(i));

export function tableHtml(vm) {
  const b = vm.board;
  const look = currentLook();
  const last = Math.max(-1, ...b.slots.map((c, i) => (c || (b.stage && b.stage.slot === i) ? RANK[i] : -1)));
  const can = takeable(vm, look);
  const places = b.slots.map((_, i) => placeHtml(vm, i, look, RANK[i] > last, can)).join('');
  const drawing = b.stage && b.stage.kind === 'draw' ? `<span class="deck__fly deck__fly--${b.stage.seat === vm.me ? 'me' : 'rival'}">${cardBackImg('deck__card')}</span>` : '';
  const hand = Math.min(b.handNo + 1, 4);
  const danger = b.scribes >= 2 && b.phase !== 'over';
  return `<section class="table${danger ? ' is-danger' : ''}" data-cards="${look}" data-scribes="${b.scribes}" aria-label="The table">
    <div class="statusbar">
      <p class="statusbar__hand">Hand <b>${hand}</b> of 4</p>
      ${scribesHtml(b)}
      <div class="deck"><span class="deck__pile">${cardBackImg('deck__card')}${drawing}</span><span class="deck__words"><b>${b.drawCount}</b> in the deck</span></div>
      <div class="statusbar__msg"><p class="statusbar__now">${esc(statusText(vm))}</p>${b.scribes === 2 && b.phase !== 'over' ? '<p class="statusbar__warn">Two Scribes are out. The next one ends the hand.</p>' : ''}</div>
      ${deckBarHtml(b)}
      ${scorelineHtml(vm)}
    </div>
    <div class="area-centre">
      <div class="felt">${places}</div>
      ${bannerHtml(vm)}
    </div>
  </section>`;
}

// ---------- the hand and Quit ----------

export function handHtml(vm) {
  if (!vm.hand) return '';
  const look = currentLook();
  const st = vm.board.stage;
  const items = vm.hand.map((card) => {
    const reason = vm.reasons.get(card) || null;
    const legal = vm.myTurn && !reason;
    const hint = look === 'symbols' && legal ? vm.hints.get(card) : null;
    const match = !!(hint && hint.taken); // it takes a card on the table: ticked, like that card
    const cls = ['card'];
    if (match) cls.push('can-take');
    if (!vm.myTurn) cls.push('is-wait'); else cls.push(legal ? 'is-legal' : 'is-blocked');
    if (vm.ui.selected === card) cls.push('is-selected');
    if (st && st.kind === 'draw' && st.card === card && st.seat === vm.shown) cls.push('is-fresh');
    return `<div class="hslot"><button type="button" class="${cls.join(' ')}" data-action="play" data-card="${card}" data-look="${card}" data-lookkey="hand:${card}"${reason ? ` title="${esc(reason)}"` : ''} aria-label="${esc(cardLabel(card, look))}${match ? '. It has a match' : ''}"${legal ? '' : ' aria-disabled="true"'}>${faceHtml(card, { look })}${match ? TICK : ''}</button><button type="button" class="loupe" tabindex="-1" data-zoom="${card}" aria-label="Look closer at ${esc(cardName(card))}">${LOUPE}</button></div>`;
  }).join('');
  return `<div class="hand" role="group" aria-label="${esc(vm.humanSeats.length > 1 ? `${vm.names[vm.shown]}'s hand` : 'Your hand')}">${items}</div>`;
}

const pips = (scribes) => [1, 2, 3].map((n) => `<i class="${scribes >= n ? 'is-out' : ''}"></i>`).join('');

/** Quit: what you would keep, how close the Scribe is, and the button. Facts only. */
function quitHtml(vm) {
  const b = vm.board;
  const s = vm.shown;
  const keep = scorePile(b.piles[s]).total;
  const danger = b.scribes >= 2;
  let action;
  if (b.quit[s]) action = `<p class="quitbox__done">${vm.names[s] === 'You' ? 'You have' : `${esc(vm.names[s])} has`} quit and ${vm.names[s] === 'You' ? 'keep' : 'keeps'} ${points(keep)}.${vm.humanSeats.length === 1 && !b.quit[1 - s] ? ' <span class="quitbox__hurry">To hurry your rival, change Speed at the top.</span>' : ''}</p>`;
  else if (vm.myTurn) action = `<button type="button" class="btn quit" data-action="decide" data-decision='{"type":"quit"}'>${icon('quit', { cls: 'quit__icon' })}<span>Quit and keep ${keep}</span></button>`;
  else action = `<p class="quitbox__wait">You can quit at the start of your turn.</p>`;
  return `<div class="decision quitbox${danger ? ' is-danger' : ''}${vm.myTurn ? ' is-turn' : ''}">
      <p class="quitbox__stake"><b>${keep}</b><span>${keep === 1 ? 'point' : 'points'} this hand</span></p>
      <p class="quitbox__scribes"><span class="pips" aria-hidden="true">${pips(b.scribes)}</span><span>${b.scribes} of 3 Scribes out</span></p>
      ${action}
      ${b.scribes === 2 && !b.quit[s] ? '<p class="quitbox__warn">The next Scribe ends the hand.</p>' : ''}
    </div>`;
}

export function handBoxHtml(vm) {
  const look = currentLook();
  if (vm.hand === null) {
    const n = vm.board.handCounts[vm.me] || 5;
    const why = vm.humanSeats.length ? 'Hands are hidden' : 'Watching the bots: their hands stay hidden';
    return `<div class="handbox handbox--hidden" data-cards="${look}"><p class="handbox__title">${why}</p><div class="backs">${Array.from({ length: n }, () => cardBackImg('back')).join('')}</div></div>`;
  }
  const who = vm.humanSeats.length > 1 ? `${vm.names[vm.shown]}'s hand` : 'Your hand';
  return `<div class="handbox${vm.myTurn ? ' is-turn' : ''}" data-cards="${look}">
    <h2 class="handbox__title">${esc(who)}</h2>
    <div class="handbox__row">
      <div class="hand-wrap">${handHtml(vm)}</div>
      ${quitHtml(vm)}
    </div>
    <p class="preview" id="preview" aria-live="polite"></p>
    <p class="note" id="note" role="status">${esc(vm.ui.note || '')}</p>
  </div>`;
}

// ---------- the players' panels and what they have caught ----------

function thumb(card, look, fresh) {
  const omen = omenOf(card);
  return `<button type="button" class="thumb${fresh ? ' is-new' : ''}" data-look="${card}" data-lookkey="pile:${card}" data-zoom="${card}" aria-label="Caught: ${esc(cardName(card))}, ${esc(gives(card))}">${faceHtml(card, { look: 'pictures', name: false })}${omen ? icon(`omen-${slug(omen)}`, { cls: 'thumb__omen' }) : ''}</button>`;
}

/** "You have 2", "Easy bot 2 has 1": how many of these the other player has caught. */
const goneText = (k, who) => `${who} ${verbs(who, 'has', 'have')} ${k}`;

/**
 * The cabinet: every caught card filed by its season (row) and object (column). There are three of each pairing,
 * so three places a cell: a full cell is a trio, and a place is crossed out for each one the other player has caught
 * (`gone`: their cards; `who`: their name). Only caught cards are ever in it, so it is the same in both looks.
 */
function cabinetHtml(cards, sc, fresh, gone, who) {
  const set = sc.lines.find((l) => l.kind === 'set');
  const setName = set ? set.name : '';
  const cell = (season, object) => {
    const mine = cards.filter((c) => seasonOf(c) === season && objectOf(c) === object);
    const lost = gone.filter((c) => seasonOf(c) === season && objectOf(c) === object).length;
    const cross = lost ? `<i class="is-gone" title="${esc(goneText(lost, who))}"></i>`.repeat(lost) + `<span class="sr-only">${esc(goneText(lost, who))}</span>` : '';
    const cls = mine.length === 3 ? ' is-trio' : mine.length === 2 ? ' is-two' : '';
    const count = setName === season || setName === object ? ' is-set' : '';
    return `<td class="cab__cell${cls}${count}"><span class="cab__three">${mine.map((c) => thumb(c, 'pictures', fresh.includes(c))).join('')}${'<i></i>'.repeat(3 - mine.length - lost)}${cross}</span></td>`;
  };
  const total = (name, test) => {
    const k = cards.filter(test).length;
    return `<span class="cab__total${setName === name ? ' is-set' : ''}${k ? '' : ' is-none'}" title="${esc(`${name}: ${k} caught`)}">${k}</span>`;
  };
  return `<table class="cab">
      <caption class="sr-only">Caught cards by season and object</caption>
      <thead><tr><td></td>${OBJECTS.map((o) => `<th scope="col">${icon(`object-${slug(o)}`, { alt: o })}${total(o, (c) => objectOf(c) === o)}</th>`).join('')}</tr></thead>
      <tbody>${SEASONS.map((s) => `<tr class="s-${slug(s)}"><th scope="row">${icon(`season-${slug(s)}`, { alt: s })}${total(s, (c) => seasonOf(c) === s)}</th>${OBJECTS.map((o) => cell(s, o)).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

function omensHtml(cards, gone, who) {
  return `<ul class="omens" aria-label="Omens caught">${OMENS.map((o) => {
    const k = cards.filter((c) => omenOf(c) === o).length;
    const lost = gone.filter((c) => omenOf(c) === o).length;
    return `<li class="${k >= 2 ? 'is-scoring' : k ? 'is-one' : ''}">${icon(`omen-${slug(o)}`, { alt: `${o}: ${k} of 3${lost ? `. ${goneText(lost, who)}` : ''}` })}<span class="pips" aria-hidden="true">${[1, 2, 3].map((n) => `<i class="${k >= n ? 'is-out' : n > 3 - lost ? 'is-gone' : ''}"></i>`).join('')}</span></li>`;
  }).join('')}</ul>`;
}

function panelHtml(vm, seat) {
  const b = vm.board;
  const cards = b.piles[seat];
  const sc = scorePile(cards);
  const st = b.stage;
  const fresh = st && st.kind === 'take' && st.seat === seat ? [st.card, st.taken] : [];
  const turn = b.phase !== 'over' && b.toAct === seat;
  const tags = [];
  if (b.quit[seat]) tags.push('<span class="tag tag--quit">Has quit</span>');
  else if (turn) tags.push(`<span class="tag tag--turn">${isBot(vm, seat) ? 'Thinking' : 'To play'}</span>`);
  const sky = b.clearSky[seat];
  const name = vm.names[seat];
  const lines = sc.lines.map((l) => `<li class="line line--${l.kind}"><span>${esc(lineLabel(l))}</span><b>+${l.points}</b></li>`).join('');
  return `<article class="seat player${seat === vm.me ? ' player--me' : ' player--rival'}${turn ? ' is-turn' : ''}${b.quit[seat] ? ' has-quit' : ''}" data-seat="${seat}">
    <header class="player__head">
      ${avatar(seat)}
      <div class="player__id">
        <h3 class="seat__name">${esc(name)}</h3>
        <p class="player__meta">${tags.join('')}<span>${plural(cards.length, 'card')} caught</span>${sky ? `<span class="skies" title="Clear Sky: 2 points each at the end of the game">${icon('clear-sky', { alt: 'Clear Sky' })}&times;${sky}</span>` : ''}</p>
      </div>
      <p class="player__score"><b>${sc.total}</b><small>this hand</small></p>
      <p class="player__bank"><b>${b.totals[seat]}</b><small>earlier</small></p>
    </header>
    ${lines ? `<ul class="lines" aria-label="${esc(owner(name))} points this hand">${lines}</ul>` : '<p class="lines lines--none">Nothing scoring yet.</p>'}
    ${cabinetHtml(cards, sc, fresh, b.piles[1 - seat], vm.names[1 - seat])}
    ${omensHtml(cards, b.piles[1 - seat], vm.names[1 - seat])}
  </article>`;
}

/** The scoring in short, always in sight under the players. The exact wording is in How to play. */
const GUIDE = [
  ['5 of one season or one object*', '1', 'Each extra', '+1'],
  ['3 of one season <em>and</em> object', '5', 'Clear Sky', '2'],
  ['2 of one omen', '1', 'All 3', '5'],
];
function guideHtml() {
  return `<section class="guide" aria-label="How to score">
      <h3>How to score <small>* your largest set only</small></h3>
      <dl>${GUIDE.map(([what, k, more, k2]) => `<div><dt>${what}</dt><dd>${k}</dd></div><div><dt>${more}</dt><dd>${k2}</dd></div>`).join('')}</dl>
    </section>`;
}

export function sideHtml(vm) {
  const open = (k) => (vm.ui.panels[k] ? ' open' : '');
  const items = vm.log.slice().reverse().slice(0, 80).map((l) => `<li class="log__item log__item--${esc(l.kind)}">${esc(l.text)}</li>`).join('');
  return `<aside class="side" data-cards="${currentLook()}">
    ${panelHtml(vm, 1 - vm.me)}
    ${panelHtml(vm, vm.me)}
    ${guideHtml()}
    <div class="side__more">
      <details class="panel" data-panel="pad"${open('pad')}><summary>Score pad</summary>${padHtml(vm)}</details>
      <details class="panel" data-panel="log"${open('log')}><summary>What happened</summary><ol class="log__list" id="log">${items || '<li class="log__item">Nothing yet.</li>'}</ol></details>
    </div>
  </aside>`;
}

// ---------- the score pad ----------

export function padHtml(vm) {
  const names = vm.names;
  const log = vm.state.handLog;
  const sum = (s) => log.reduce((t, h) => t + h.scores[s], 0);
  const skies = vm.board.clearSky;
  const rows = [0, 1, 2, 3].map((h) => {
    const x = log[h];
    return `<tr><th scope="row">Hand ${h + 1}</th>${names.map((_, s) => `<td>${x ? `${x.seats[s].total}${x.seats[s].caught ? ' <small>caught</small>' : ''}` : '<span class="muted">-</span>'}</td>`).join('')}</tr>`;
  }).join('');
  return `<table class="pad"><thead><tr><th scope="col"><span class="sr-only">Hand</span></th>${names.map((n) => `<th scope="col">${esc(n)}</th>`).join('')}</tr></thead>
    <tbody>${rows}<tr><th scope="row">Clear Sky</th>${skies.map((k) => `<td>${k ? `${k * 2} <small>(${k})</small>` : '0'}</td>`).join('')}</tr></tbody>
    <tfoot><tr><th scope="row">Total</th>${names.map((_, s) => `<td>${sum(s) + 2 * skies[s]}</td>`).join('')}</tr></tfoot></table>`;
}

// ---------- the end of a hand ----------

function reckSeat(vm, ev, s) {
  const x = ev.seats[s];
  const b = vm.board;
  const piles = (vm.state.handLog[ev.handNo] || { piles: b.piles }).piles[s];
  const lines = x.caught ? scorePile(piles).lines : x.lines;
  const rows = lines.map((l) => `<li class="reck__line"><span class="reck__thumbs">${l.cards.map((c) => thumb(c, 'pictures', false)).join('')}</span><span class="reck__what">${esc(lineLabel(l))}</span><b>+${l.points}</b></li>`).join('');
  const so = vm.state.handLog.slice(0, ev.handNo + 1);
  const hands = so.reduce((t, h) => t + h.scores[s], 0);
  const skies = so.reduce((t, h) => t + h.seats[s].clearSky, 0);
  const tag = x.caught ? '<span class="tag tag--caught">Drew the third Scribe</span>' : x.quit ? '<span class="tag tag--quit">Quit in time</span>' : '<span class="tag">Not caught</span>';
  return `<section class="reck__seat${x.caught ? ' is-caught' : ''}">
    <header>${avatar(s, 'reck__avatar')}<h3>${esc(vm.names[s])}</h3>${tag}</header>
    ${rows ? `<ul class="reck__lines">${rows}</ul>` : '<p class="reck__none">No matches to score.</p>'}
    ${x.caught && x.lostTotal ? `<p class="reck__lost">${points(x.lostTotal)} lost with this hand.</p>` : ''}
    <p class="reck__score"><b>${x.total}</b> <span>this hand</span></p>
    <p class="reck__total">So far: <b>${hands + 2 * skies}</b>${skies ? ` <small>(${hands} from hands, ${2 * skies} from ${plural(skies, 'Clear Sky', 'Clear Skies')})</small>` : ''}</p>
  </section>`;
}

/** The body of the deal-end frame. */
export function dealEndPanel(vm, modal) {
  if (!modal) return null;
  const ev = modal.event;
  const third = ev.reason === 'third-scribe';
  const who = third ? vm.names[ev.drawer] : '';
  const head = third
    ? `<div class="reck__scribe">${img('card-scribe', { cls: 'reck__art', alt: 'The Shadow Scribe', label: 'The Shadow Scribe' })}<p><b>${esc(who)} drew the third Shadow Scribe.</b> ${esc(who)} ${verbs(who, 'loses', 'lose')} this hand's card points. Earlier hands and Clear Sky cards are safe.</p></div>`
    : '';
  return {
    kicker: third ? 'He closes his book' : 'Both players have quit',
    title: `Hand ${modal.handNo + 1} of 4 is over`,
    last: vm.state.phase === 'over' && modal.handNo === vm.state.handLog.length - 1,
    html: `${head}<div class="reck">${reckSeat(vm, ev, vm.me)}${reckSeat(vm, ev, 1 - vm.me)}</div>`,
  };
}

export function rankTotalHtml(vm, entry) {
  return `<span><b>${entry.total}</b> ${entry.total === 1 ? 'point' : 'points'}</span><small>${entry.hands} from hands${entry.clearSky ? `, ${2 * entry.clearSky} from Clear&nbsp;Sky` : ''}</small>`;
}

export function scorePadHtml(vm) {
  return `<details class="panel pad--end" open><summary>Score pad</summary>${padHtml(vm)}</details>`;
}
