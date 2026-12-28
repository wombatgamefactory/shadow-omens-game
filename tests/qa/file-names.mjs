// file-names.mjs - no file that would be published has a banned word in its NAME. The shared publication sweep
// reads what is inside text files; this holds the file names (and folders, and pictures) to the same word lists
// (tests/game-support.mjs SWEEP). It also plants bad names and checks that they are caught.
// Run: node tests/qa/file-names.mjs

import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from '../lib.mjs';
import { SWEEP } from '../game-support.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { check, done } = suite('file-names');

const PATTERNS = [
  ...SWEEP.retiredWords.map((r) => r.word),
  ...SWEEP.internalDocs,
  ...SWEEP.personalNames,
  ...SWEEP.fileWords,
].map((source) => new RegExp(source, 'i'));

// a name is tried as it is, and with its hyphens and underscores read as spaces
const banned = (files) => files.filter((f) => PATTERNS.some((re) => re.test(f) || re.test(f.replace(/[-_]/g, ' '))));

/** What would be published: tracked and untracked-unignored files, or every file where there is no checkout. */
function published() {
  try {
    const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
    if (path.resolve(git('rev-parse', '--show-toplevel')[0]).toLowerCase() !== ROOT.toLowerCase()) throw new Error('not the top of a checkout');
    return [...new Set([...git('ls-files'), ...git('ls-files', '-o', '--exclude-standard')])];
  } catch {
    return readdirSync(ROOT, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.relative(ROOT, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
      .filter((f) => !/^(\.git|node_modules|tests\/tmp)\//.test(f));
  }
}

const files = published();
const bad = banned(files);
check(`no banned word in the name of any published file (${files.length} files)`, files.length > 100 && bad.length === 0, bad.join(', '));

const PLANTED = ['assets/hana' + 'fuda-back.webp', 'assets/koi_koi.png', 'docs/crib' + 'bage.md', 'assets/tarot-deck.jpg', 'tools/zodiac' + '-sim.js', 'web-game-' + 'docs/a.png', 'rules/bot-' + 'notes.pdf'];
const caught = banned(PLANTED);
check('planted: every bad file name is caught', caught.length === PLANTED.length, PLANTED.filter((f) => !caught.includes(f)).join(', '));
check('control: ordinary names pass', banned(['src/kit/bug-report.js', 'assets/cards/card-07.webp', 'assets/icons/omen-hare.webp', 'tests/sim.mjs']).length === 0);

done();
