import assert from 'node:assert/strict';
import test from 'node:test';

import { daemonBeside, pairProblem } from './check-program-pair.mjs';

const HELP = 'The search helper ...\n\nUsage: cactusd search-worker\n\nOptions:\n  -h, --help  Print help\n';
const answered = { status: 0, stdout: HELP, stderr: '' };
const refused = (line) => ({ status: 1, stdout: '', stderr: `cactuscode: ${line}\n` });

// What cactuscode answers beside the cactusd of its version, beside another version's (run 46204864593) or none, as cactusd answers
// the same line itself.
test("the pair passes only when cactuscode's answer is the cactusd's, whatever either says on stderr", () => {
  assert.equal(pairProblem({ cactuscode: answered, cactusd: answered }), null);
  // a container under emulation: the lines it adds are not the signal
  const warned = { ...answered, stderr: 'WARNING: The requested image\'s platform (linux/arm64) does not match the detected host platform\n' };
  assert.equal(pairProblem({ cactuscode: warned, cactusd: { ...answered, stderr: '[cactuscode-spawn] the warden ended before its owner\n' } }), null);
  assert.match(
    pairProblem({ cactuscode: refused('D:\\npm\\cactusd.exe reports "cactusd 1.5.0", not cactusd 1.5.1: it is not the cactusd of this program\'s version'), cactusd: answered }),
    /did not hand search-worker --help .*\(exit 1\): cactuscode: .*reports "cactusd 1\.5\.0", not cactusd 1\.5\.1/
  );
  // reworded, cactuscode's refusal is still not the cactusd's answer
  assert.match(pairProblem({ cactuscode: refused('the core beside this program is of another release'), cactusd: answered }), /did not hand/);
  assert.match(pairProblem({ cactuscode: { ...answered, stdout: `${HELP}more` }, cactusd: answered }), /did not hand/);
  assert.match(pairProblem({ cactuscode: refused('x'), cactusd: { status: null, error: Object.assign(new Error('spawnSync ENOENT'), { code: 'ENOENT' }) } }), /cactusd beside cactuscode did not end: ENOENT/);
  assert.match(pairProblem({ cactuscode: answered, cactusd: { status: 2, stdout: '', stderr: "error: unrecognized subcommand 'search-worker'\n" } }), /cannot be told/);
  assert.match(pairProblem({ cactuscode: { status: null, error: Object.assign(new Error('spawnSync ETIMEDOUT'), { code: 'ETIMEDOUT' }) }, cactusd: answered }), /cactuscode did not end: ETIMEDOUT/);
});

test('the cactusd checked is the one beside the cactuscode given, in the form its path is given', () => {
  assert.equal(daemonBeside('out/cactuscode'), 'out/cactusd');
  assert.equal(daemonBeside('out/cactuscode.exe'), 'out/cactusd.exe');
  assert.equal(daemonBeside('D:\\a\\out\\cactuscode.exe'), 'D:\\a\\out\\cactusd.exe');
  assert.throws(() => daemonBeside('out/cactusd'), /not a cactuscode program/);
});
