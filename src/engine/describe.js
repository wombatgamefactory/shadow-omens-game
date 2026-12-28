// describe.js - plain-English lines for actions and events (R10.4). A card is named by its title only: never
// its season, object or omen, and a drawn card is never named. `names` are the seat labels; a seat called "You"
// gets second-person verbs.

import { cardName, toCard } from './cards.js';

export function seatName(seat, names) {
  return names && names[seat] ? names[seat] : `Seat ${seat + 1}`;
}

const verb = (who, third) => (/^You\b/.test(who) ? third.replace(/s$/, '') : third);
const points = (k) => `${k} point${k === 1 ? '' : 's'}`;

export function describeAction(action) {
  if (!action) return '';
  if (action.type === 'quit') return 'Quit the hand';
  return `Play ${cardName(toCard(action.card))}`;
}

export function describeEvent(ev, names) {
  const who = (s) => seatName(s, names);
  const say = (s, third, rest) => `${who(s)} ${verb(who(s), third)} ${rest}`;
  switch (ev.type) {
    case 'handStart': return `Hand ${ev.handNo + 1} of 4: ${say(ev.starter, 'starts', '').trim()}.`;
    case 'lay': return `${say(ev.seat, 'lays', cardName(ev.card))} on the table.`;
    case 'take': return `${say(ev.seat, 'takes', cardName(ev.taken))} with ${cardName(ev.card)}.`;
    case 'clearSky': return `${say(ev.seat, 'clears', 'the table')} and ${verb(who(ev.seat), 'wins')} a Clear Sky.`;
    case 'scribe': return ev.count >= 3
      ? `${say(ev.seat, 'draws', 'the third Scribe')}. The hand ends.`
      : `${say(ev.seat, 'draws', 'a Shadow Scribe')} (${ev.count} of 3).`;
    case 'draw': return `${say(ev.seat, 'draws', 'a card')}.`;
    case 'quit': return `${say(ev.seat, 'quits', 'and')} ${verb(who(ev.seat), 'keeps')} ${points(ev.total)}.`;
    case 'handEnd': {
      const scores = ev.seats.map((x, s) => `${who(s)} ${x.total}${x.caught ? ' (caught)' : ''}`).join(', ');
      return `Hand ${ev.handNo + 1} is over. Scores: ${scores}.`;
    }
    case 'gameEnd':
      if (ev.winners.length > 1) return `A shared win: ${ev.winners.map(who).join(' and ')} on ${points(ev.winningScore)}.`;
      return `${say(ev.winners[0], 'wins', `with ${points(ev.winningScore)}`)}, ${ev.margin} ahead.`;
    default:
      return null; // 'play': the take or lay line says it
  }
}
