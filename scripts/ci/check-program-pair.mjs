#!/usr/bin/env node
// That a cactuscode and the cactusd beside it are one release's pair, told by cactuscode itself. cactuscode hands a line that names a helper
// subcommand to the cactusd beside it only when that one's `--version` is cactuscode's own (cactuscode-entry main.rs and handoff.rs
// `daemon_beside`); the run is then cactusd's, with cactuscode's streams and exit status, and anything else is cactuscode's refusal: exit 1,
// a line on stderr, nothing on stdout. `search-worker --help` is answered by cactusd's argument parser, which prints the
// subcommand's help on stdout and exits 0 before anything starts.
//
// The signal is cactuscode's answer equal to the answer of the cactusd beside it to the same line, run directly: exit 0 both, the same
// stdout, not empty. It holds whatever either program's words are, and stderr is not read (a container under emulation adds its
// own lines there); a cactusd of another version, or none, leaves cactuscode's refusal, which has neither the status nor the stdout.
//
// Usage: node scripts/ci/check-program-pair.mjs -- <cactuscode> | <wrapper...> <cactuscode>   (the wrapper: a container that runs both)
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** The line run on both programs: a helper subcommand's help. */
export const PAIR_CHECK_ARGS = ['search-worker', '--help'];

/** The cactusd beside the cactuscode at `path`, in the form the path is given (a container's path stays one). */
export function daemonBeside(path) {
  if (!/(?:^|[\\/])cactuscode(?:\.exe)?$/.test(path)) throw new Error(`${path} is not a cactuscode program`);
  return path.replace(/cactuscode(\.exe)?$/, 'cactusd$1');
}

/**
 * The problem with the pair, from what `cactuscode` and `cactusd` (spawnSync results of PAIR_CHECK_ARGS) ended with, or null when
 * cactuscode's answer is the cactusd's.
 */
export function pairProblem({ cactuscode, cactusd }) {
  if (cactusd.error) return `the cactusd beside cactuscode did not end: ${cactusd.error.code ?? cactusd.error.message}`;
  if (cactusd.status !== 0 || !String(cactusd.stdout ?? '').trim())
    return `the cactusd beside cactuscode answers ${PAIR_CHECK_ARGS.join(' ')} with exit ${cactusd.status} and no help, so cactuscode's hand-off cannot be told: ${String(cactusd.stderr ?? '').trim() || 'nothing on stderr'}`;
  if (cactuscode.error) return `cactuscode did not end: ${cactuscode.error.code ?? cactuscode.error.message}`;
  if (cactuscode.status === 0 && cactuscode.stdout === cactusd.stdout) return null;
  return `cactuscode did not hand ${PAIR_CHECK_ARGS.join(' ')} to the cactusd beside it (exit ${cactuscode.status}): ${String(cactuscode.stderr ?? '').trim() || 'nothing on stderr'}`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const command = process.argv.slice(process.argv.indexOf('--') + 1);
  if (!process.argv.includes('--') || !command.length) throw new Error('usage: check-program-pair.mjs -- [<wrapper...>] <cactuscode>');
  const wrapper = command.slice(0, -1);
  const ran = (program) =>
    spawnSync(wrapper[0] ?? program, [...wrapper.slice(1), ...(wrapper.length ? [program] : []), ...PAIR_CHECK_ARGS], {
      encoding: 'utf8',
      timeout: 120_000,
      windowsHide: true,
    });
  const problem = pairProblem({ cactusd: ran(daemonBeside(command.at(-1))), cactuscode: ran(command.at(-1)) });
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  console.log(`${command.at(-1)} handed ${PAIR_CHECK_ARGS.join(' ')} to the cactusd of its own version`);
}
