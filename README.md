# Shadow Omens

A card game for two, played in the browser. About 25 minutes a game, ages 10 and up.

*Read the stars. Leave before the last page.* Every night the stars tell a story, and the **Shadow Scribe** writes it down. You read over his shoulder: take cards by matching their star signs, score them for what is in the pictures, and slip away before he closes his book.

**Play it online: <https://www.wombatgamefactory.com/shadow-omens-game/>**

## The cards

There are 48 picture cards: 12 star signs with 4 cards each. Every card has a season and an object, and some have an omen (a comet, the Southern Cross, a hare or a raven).

You choose how to see them, and you can change your mind in the middle of a game:

| Look | What you get |
| --- | --- |
| **Pictures only** | The bare picture. You read its season, object and any omen yourself, and nothing is pointed out before you play. |
| **With symbols** | A strip down the side of each card names its star sign, season, object and omen, ticks mark every match between your hand and the table, and a hint says what a card in your hand would do. |

Three more cards are Shadow Scribes, shuffled into the bottom of the deck.

## How a game goes

- Each player gets 5 cards, and 8 lie face up on the table, never two of one star sign.
- On your turn, **play** a card: if its star sign is on the table you take both, otherwise it stays there. Then draw.
- Or **quit** instead: you keep the points you have but take no more turns in that hand.
- A Shadow Scribe you draw goes beside the deck and you draw again. Whoever draws the third loses that hand's card points.
- Taking the last card on the table wins a **Clear Sky**, worth 2 points at the end of the game.
- Cards you have taken score for sets of one season or object, for all three of one season and object, and for matching omens.
- After four hands, the most points wins. A tie is shared.

The printed rule book is in [`rules/`](rules/shadow-omens-rule-book-v6.pdf), and the page has a short how-to-play.

## What is in the game

- Two seats. Each can be a human or an Easy, Medium or Hard bot. Set both to bots to watch a game.
- Pass and play: with two people on one device, a cover hides each hand between turns.
- Point at or focus a card to see it large. On a touch screen, hold it; a tap chooses a card and a second tap plays it.
- A Playtest switch on the setup screen: Shadow Scribes in the bottom half of the deck (standard) or the bottom third.
- A local stats screen with CSV and JSON export. Results stay in your browser.
- A built-in "report a problem" button (also Ctrl+Shift+B) that saves a JSON snapshot of what you can see, for bug reports. It never holds the other player's hand. Nothing is sent automatically; it prepares an email to info@wombatgamefactory.com.
- The live site uses Google Analytics behind a cookie-consent banner. It counts games started, finished and left, and for each sends a short anonymous summary: the number of people and bots, the bot levels, the rules switch, which way the cards were shown, how long it took, and for a finished game the kind of seat that won, the winning score and margin, and how often the people quit or were caught. No names, cards or free text are sent. Neither the banner nor Analytics loads on localhost.

## The bots

- **Easy** takes a match whenever it holds one.
- **Medium** weighs what each card is worth to it and to you, and decides when to quit.
- **Hard** searches: it deals the cards it cannot see at random many times, plays each choice out, and picks the best. It runs in a Web Worker so the page never freezes.

No bot looks at your hand or at the deck.

## Run it locally

There is no build step and nothing to install. The game is plain JavaScript modules, HTML and CSS.

```sh
npm run dev
```

This serves the folder on <http://localhost:8080> (it uses `npx http-server`, so it needs Node.js and an internet connection the first time). Any other static file server works too: serve the repository root and open `index.html` through it. Opening the file directly from disk will not work in most browsers, because modules need a server.

Two URL options are handy while testing: `?seed=7` makes the deals repeatable, and `?botdelay=50` sets the pause (in milliseconds) before each bot move.

## Tests

```sh
npm test
```

Runs every Node test suite: the shared shell's checks and then this game's own (rules, recorded reference games, the bots, the simulator, the interface, the stored records and the published file names). It needs only Node.js. `npm run test:engine` runs the subset that needs only the engine and bots.

```sh
npm run test:browser
```

Drives the real page in headless Chromium. This one needs [Playwright](https://playwright.dev) (`npm install -g playwright`, then `npx playwright install chromium`); the tests look for it in the global npm folder, or in the folder named by the `PLAYWRIGHT_PATH` environment variable.

Three more scripts are for preparing a release:

```sh
npm run qa           # a longer browser run from a sub-path, with screenshots in your temp folder
npm run sweep        # checks that nothing private or oversized is in the files that would be published
npm run sweep:plant  # proves the sweep fails when a leak is planted in a scratch copy
```

`npm run sim -- --seats=medium,easy --games=400 --seed=1` plays bot-versus-bot games without a browser.

## Project layout

```text
index.html                 the page
kit.css, style.css         the shared shell's styles, then this game's theme and table
src/engine/                the rules: pure functions on a plain-JSON game state (no DOM, no clock)
src/bots/                  Easy, Medium and Hard bots
src/game/                  port.js (what the shell needs from the game) and stats.js
src/ui/                    this game's own parts of the page: table, cards, large view, setup-page content
src/kit/                   the shared page shell; its one module script, app.js, is the page's entry
assets/                    runtime art (manifest.json lists every image) and the two typefaces (fonts/)
rules/                     the printed rule book (PDF)
tests/                     this game's test suites and the simulator
tests/kit/                 the shared test suites
kit-lock.json              the shared files' fingerprints
```

The files under `src/kit/`, `tests/kit/` and `kit.css` are shared between games and are never edited here.

## Credits

Game design: Dean Morris, Wombat Game Factory.

The typefaces are Cinzel and EB Garamond, under the SIL Open Font License (`assets/fonts/licence.txt`).

## Copyright

© 2026 Dean Morris. All rights reserved. See [LICENSE](LICENSE.md).
