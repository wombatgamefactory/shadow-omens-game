// sim-check.mjs - the simulator is deterministic and its totals are consistent. Semantics: PERMANENTLY GREEN.

import { parseArgs, runSim } from './sim.mjs';
import { suite, throws } from './lib.mjs';

const { check, done } = suite('sim-check');
const run = (argv) => runSim(parseArgs(argv));

const a = run(['--games=60', '--seed=4']);
check('same seed, same summary', JSON.stringify(a) === JSON.stringify(run(['--games=60', '--seed=4'])));
check('every game is won or shared, four hands each', a.wins[0] + a.wins[1] + a.shared === 60 && a.quits.every((q, i) => q + a.caught[i] <= 240));
check('the variant plays', run(['--games=20', '--rules=SCRIBES:third']).games === 20);
check('bad arguments are refused', throws(() => parseArgs(['--seats=easy'])) && throws(() => parseArgs(['--seats=easy,nobody'])) && throws(() => parseArgs(['--nope=1'])));

done();
