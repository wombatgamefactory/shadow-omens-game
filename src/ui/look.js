// look.js - which way the cards are shown: 'pictures' (the bare card) or 'symbols' (with the strip down its side).
// It is a way of looking, not a rule: the engine never reads it. It is chosen on the setup page and stays for the game.
// The last choice is remembered in the browser. No DOM or storage at load (the bot Worker imports this file).

export const LOOKS = ['pictures', 'symbols'];
export const DEFAULT_LOOK = 'symbols';
const KEY = 'shadow-omens-cards';

let look = null;
const clean = (v) => (LOOKS.includes(v) ? v : null);

function stored() {
  if (typeof window === 'undefined') return null;
  try { return clean(window.localStorage.getItem(KEY)); } catch { return null; } // storage may be blocked
}

/** The look that is on now: 'pictures' or 'symbols'. The statistics read this at the end of a game. */
export function currentLook() {
  if (look === null) look = stored() || DEFAULT_LOOK;
  return look;
}

/** Switches the look and remembers it. An unknown value changes nothing. Returns the look now on. */
export function setLook(value) {
  const v = clean(value);
  if (!v) return currentLook();
  look = v;
  if (typeof window !== 'undefined') {
    try { window.localStorage.setItem(KEY, v); } catch { /* blocked: it lasts for this visit only */ }
  }
  return look;
}
