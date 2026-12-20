import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, realpathSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import test from 'node:test';

import { parse } from 'yaml';

import { gateRunners, SYSTEMS, selectCore, TESTS_PER_LEG, WINDOWS_DEV_STORE } from './core-select.mjs';
import { devStoreProblem } from './dev-store.mjs';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'core-select-')));
test.after(() => {
  assert.equal(realpathSync(dirname(root)), realpathSync(tmpdir()));
  assert.equal(lstatSync(root).isSymbolicLink(), false);
  rmSync(root, { recursive: true, force: true });
});

function file(path, text) {
  const full = join(root, path);
  assert.ok(!relative(root, full).startsWith('..'));
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, text);
}
const tests = (n) => Array.from({ length: n }, (_, i) => `#[test]\nfn t${i}() {}\n`).join('');
const crate = (name, deps = []) => ({
  name,
  manifest_path: join(root, 'native/core/crates', name, 'Cargo.toml'),
  dependencies: deps.map((dep) => ({ name: dep })),
  targets: name === 'cactuscode-relay' ? [{ kind: ['test'], 'required-features': ['test-support'] }] : [],
});
const metadata = {
  packages: [
    crate('alpha'),
    crate('beta', ['alpha']),
    crate('gamma', ['beta', 'serde']),
    crate('delta'),
    crate('cactuscode-workspace-hack'),
  ],
};
file('native/core/crates/alpha/src/lib.rs', tests(3));
file('native/core/crates/alpha/tests/it.rs', tests(2));
file('native/core/crates/beta/src/lib.rs', tests(1));
file('native/core/crates/beta/tests/wire.rs', 'let p = root.join("benchmarks").join("recorded").join("wire.json");\n');
file(
  'native/core/crates/gamma/src/lib.rs',
  'const RULES: &str = include_str!("../../../../../src/defaults/rules.json");\n'
);
file('native/core/crates/delta/src/lib.rs', '#[tokio::test]\nasync fn d() {}\n');
file(
  'native/core/crates/delta/src/fixtures_tests.rs',
  'let dir = base.join("fixtures/delta-set");\n#[test]\nfn f() {}\n'
);
file('native/core/crates/cactuscode-workspace-hack/src/lib.rs', '');

const select = (changed, extra = {}) => selectCore({ root, changed, metadata, ...extra });
const packages = (result) => result.core_packages.split(' ').filter(Boolean);

test('a changed library selects its crate and every crate that depends on it, through the chain', () => {
  const result = select(['native/core/crates/alpha/src/lib.rs']);
  assert.equal(result.core_scope, 'packages');
  assert.deepEqual(packages(result), ['alpha', 'beta', 'gamma']);
  assert.equal(result.core_archive_args, '-p alpha -p beta -p gamma');
  assert.equal(result.core_filter, 'package(=alpha) | package(=beta) | package(=gamma)');
});

test('a changed leaf crate selects only itself', () => {
  assert.deepEqual(packages(select(['native/core/crates/gamma/src/lib.rs'])), ['gamma']);
});

test('test changes propagate because a tests path is not exclusive ownership proof', () => {
  assert.deepEqual(packages(select(['native/core/crates/alpha/tests/it.rs'])), ['alpha', 'beta', 'gamma']);
  assert.deepEqual(packages(select(['native/core/crates/delta/src/fixtures_tests.rs'])), ['delta']);
});

test("a crate's manifest is not a test-only file: it reaches the crates above", () => {
  assert.deepEqual(packages(select(['native/core/crates/beta/Cargo.toml'])), ['beta', 'gamma']);
});

test('shared fixtures and product inputs select all even when a literal reader is known', () => {
  for (const path of [
    `native/core/${'fixtures'}/delta-set/golden.json`,
    'benchmarks/token-lang/suite.json',
    'src/defaults/rules.json',
  ])
    assert.equal(select([path]).core_scope, 'all');
});

test('a fixture or product file no crate names selects the whole workspace, never nothing', () => {
  for (const path of [
    `native/core/${'fixtures'}/orphan/x.json`,
    'src/unread/file.mjs',
    'packages/protocol/src/index.ts',
    'apps/relay/deploy/coturn/turnserver.conf',
    'apps/desktop/src/shared/native-ui-catalogs.json',
    'apps/desktop/src/main/browser/fixtures/approval-classification.json',
  ]) {
    const result = select([path]);
    assert.equal(result.core_scope, 'all', path);
    assert.equal(result.core_archive_args, '--workspace');
    assert.equal(result.core_filter, 'all()');
    assert.equal(result.core_packages, '');
  }
});

test("the build's own inputs and the gate itself reach every crate", () => {
  for (const path of [
    'native/core/Cargo.lock',
    'native/core/Cargo.toml',
    'native/core/.config/nextest.toml',
    'native/core/.cargo/config.toml',
    'native/core/build-support/dev_only.rs',
    'native/core/crates/cactuscode-workspace-hack/Cargo.toml',
    'rust-toolchain.toml',
    '.github/workflows/release-gate.yml',
    '.github/actions/install-nextest/action.yml',
    'scripts/ci/core-select.mjs',
  ]) {
    assert.equal(select([path]).core_scope, 'all', path);
  }
});

test('a Node or benchmark test file outside the crates selects no archive build', () => {
  for (const path of [
    'scripts/ci/core-select.test.mjs',
    'scripts/rust-core/tree-helper.test.mjs',
    'src/runtime/x.test.mjs',
    'benchmarks/token-lang/measure-exec.test.mjs',
    'benchmarks/terminal-bench-2.1/harness/tests/test_x.py',
  ])
    assert.equal(select([path]).core_build, false, path);
  assert.equal(select(['benchmarks/token-lang/fixture.json']).core_scope, 'all');
});

test('the standalone nextest config does not select workspace builds or tests', () => {
  const config = 'native/.config/nextest-standalone.toml';
  assert.equal(select([config]).core_build, false);
  assert.deepEqual(packages(select([config, 'native/core/crates/delta/src/lib.rs'])), ['delta']);
});

test('a path outside the core inputs selects no core job, on a pull request and on a push', () => {
  for (const path of [
    'docs/internal/plan.md',
    'apps/desktop/src/renderer/app.tsx',
    'apps/relay/server.mjs',
    '.github/workflows/mobile-ios.yml',
    'CHANGELOG.md',
    'removed-shared-input.json',
  ]) {
    const result = select([path]);
    assert.equal(result.core_scope, 'none', path);
    assert.equal(result.core_build, false);
    assert.deepEqual(JSON.parse(result.core_systems), []);
  }
});

test('outside the full gate the core runs on Linux: the crates a change can affect, every crate for an input outside them', () => {
  for (const [path, scope] of [
    ['native/core/crates/delta/src/lib.rs', 'packages'],
    ['src/defaults/rules.json', 'all'],
    ['rust-toolchain.toml', 'all'],
  ]) {
    const result = select([path]);
    assert.equal(result.core_scope, scope, path);
    assert.deepEqual(JSON.parse(result.core_systems), ['linux']);
    assert.deepEqual([result.core_macos, result.core_windows], [false, false]);
    assert.deepEqual(JSON.parse(result.build_matrix_linux).include, [{ os: 'linux', runner: 'ubuntu-22.04' }]);
    assert.deepEqual(
      JSON.parse(result.core_real_matrix).include.map((entry) => entry.os),
      ['linux']
    );
  }
  assert.deepEqual(packages(select(['native/core/crates/delta/src/lib.rs'])), ['delta']);
});

test('clippy and the plain compile run where the archive is built; doctests only for the doctest packages the selection holds', () => {
  file('native/core/crates/cactuscode-core-api/src/lib.rs', '/// ```\n/// assert!(true);\n/// ```\npub fn f() {}\n');
  const withDoc = { packages: [...metadata.packages, crate('cactuscode-core-api', ['alpha'])] };
  const lint = (result) => JSON.parse(result.lint_matrix).include.map((entry) => entry.os);
  assert.deepEqual(lint(select(['native/core/crates/delta/src/lib.rs'], { metadata: withDoc })), ['linux']);
  assert.deepEqual(lint(select([], { all: true, metadata: withDoc })), ['linux', 'macos', 'windows']);
  assert.deepEqual(lint(select(['docs/notes.md'], { metadata: withDoc })), []);
  assert.deepEqual(
    JSON.parse(select(['native/core/crates/delta/src/lib.rs'], { metadata: withDoc }).core_doctests),
    []
  );
  assert.deepEqual(JSON.parse(select(['native/core/crates/alpha/src/lib.rs'], { metadata: withDoc }).core_doctests), [
    'cactuscode-core-api',
  ]);
  assert.deepEqual(JSON.parse(select([], { all: true, metadata: withDoc }).core_doctests), ['cactuscode-core-api']);
  rmSync(join(root, 'native/core/crates/cactuscode-core-api'), { recursive: true });
});

test("a stored program's key moves with the inputs its build compiles, and with no other crate", () => {
  const where = realpathSync(mkdtempSync(join(tmpdir(), 'core-store-')));
  try {
    const member = (name, deps = []) => ({
      name,
      manifest_path: join(where, 'native/core/crates', name, 'Cargo.toml'),
      dependencies: deps.map(([dep, kind = null]) => ({ name: dep, kind })),
    });
    const meta = {
      packages: [
        member('cactuscode-cli', [['alpha'], ['codegen', 'build'], ['probe', 'dev']]),
        member('cactuscode-relay'),
        member('alpha'),
        member('codegen'),
        member('probe'),
        member('named'),
        member('zeta'),
      ],
    };
    for (const crate of meta.packages) {
      const dir = join(where, 'native/core/crates', crate.name, 'src');
      mkdirSync(dir, { recursive: true });
      // a real reach into `named`; `zeta` only named in a comment and a string
      const cli =
        '// like native/core/crates/zeta\nconst PAGE: &str = include_str!("../../named/page.html");\nconst NAME: &str = "crates/zeta";\n' +
        'const MANIFEST: &str = include_str!("../../../../../src/runtime/manifest.json");\n';
      writeFileSync(join(dir, 'lib.rs'), crate.name === 'cactuscode-cli' ? cli : '');
    }
    // a reach from a test file the program's build does not compile
    mkdirSync(join(where, 'native/core/crates/alpha/tests'), { recursive: true });
    writeFileSync(join(where, 'native/core/crates/alpha/tests/it.rs'), '#[path = "../../zeta/src/lib.rs"] mod zeta;\n');
    // a crate outside the workspace (not in `cargo metadata`), built from a standalone tool's sources
    const write = (path, text) => {
      mkdirSync(join(where, path, '..'), { recursive: true });
      writeFileSync(join(where, path), text);
    };
    write('native/core/Cargo.toml', '[workspace.dependencies]\nshim = { path = "crates/shim" }\n');
    write('native/core/crates/cactuscode-cli/Cargo.toml', '[dependencies]\nshim.workspace = true\n');
    write('native/core/crates/shim/Cargo.toml', '[lib]\npath = "../../../cactuscode-tool/src/lib.rs"\n');
    write('native/core/crates/shim/build.rs', '');
    write('native/cactuscode-tool/src/lib.rs', 'mod inner;\n');
    write('native/cactuscode-tool/src/inner.rs', '');
    write('native/core/crates/alpha/src/exec/tests.rs', '#[test] fn local() {}');
    const files = [
      'native/core/Cargo.toml',
      'native/core/crates/cactuscode-cli/Cargo.toml',
      'native/core/crates/shim/Cargo.toml',
      'native/core/crates/shim/build.rs',
      'native/cactuscode-tool/src/lib.rs',
      'native/cactuscode-tool/src/inner.rs',
      ...meta.packages.map((crate) => `native/core/crates/${crate.name}/src/lib.rs`),
      'native/core/crates/alpha/tests/it.rs',
      'native/core/crates/alpha/src/exec/tests.rs',
      'native/core/Cargo.lock',
      'src/runtime/manifest.json',
      'src/runtime/unread.json',
      'scripts/ci/gate.mjs',
      'docs/notes.md',
    ];
    const stage = (changed = '') =>
      files.map((path, i) => `100644 ${(path === changed ? 'f' : String(i % 10)).repeat(40)} 0\t${path}`);
    const keys = (changed) => selectCore({ root: where, changed: [], metadata: meta, stage: stage(changed) });
    const base = keys();
    assert.notEqual(base.store_key_cactusd, base.store_key_cactusd_dev);
    for (const path of ['native/core/crates/alpha/tests/it.rs', 'native/core/crates/alpha/src/exec/tests.rs']) {
      const edited = keys(path);
      assert.equal(edited.store_key_cactusd_dev, base.store_key_cactusd_dev, `dev controls rebuild for ${path}`);
      assert.equal(edited.store_key_cactusd_nonshipping, base.store_key_cactusd_nonshipping);
      assert.notEqual(edited.store_key_cactusd, base.store_key_cactusd, 'the shipping key still covers every file');
    }
    const production = keys('native/core/crates/alpha/src/lib.rs');
    assert.notEqual(production.store_key_cactusd_dev, base.store_key_cactusd_dev);
    assert.notEqual(production.store_key_cactusd_nonshipping, base.store_key_cactusd_nonshipping);
    for (const path of [
      'native/core/crates/alpha/src/lib.rs',
      'native/core/crates/codegen/src/lib.rs',
      'native/core/crates/named/src/lib.rs',
      'native/core/Cargo.lock',
      'src/runtime/manifest.json',
      'native/core/crates/shim/build.rs',
      'native/cactuscode-tool/src/lib.rs',
      'native/cactuscode-tool/src/inner.rs',
    ])
      assert.notEqual(keys(path).store_key_cactusd, base.store_key_cactusd, path);
    assert.equal(keys('native/cactuscode-tool/src/inner.rs').store_key_relay, base.store_key_relay);
    // a dev-dependency, a crate the build does not reach, a core input no compiled source reads, this gate's scripts
    for (const path of [
      'native/core/crates/probe/src/lib.rs',
      'native/core/crates/zeta/src/lib.rs',
      'src/runtime/unread.json',
      'scripts/ci/gate.mjs',
      'docs/notes.md',
    ])
      assert.equal(keys(path).store_key_cactusd, base.store_key_cactusd, path);
    assert.equal(
      keys('src/runtime/manifest.json').store_key_relay,
      base.store_key_relay,
      'the relay reads no manifest'
    );
    assert.equal(keys('native/core/crates/alpha/src/lib.rs').store_key_relay, base.store_key_relay);
    assert.equal(select([]).store_key_cactusd, undefined, 'no key without the tracked files');
  } finally {
    rmSync(where, { recursive: true, force: true });
  }
});

test('a dev key may omit test edits only when every cached program excludes those sources', () => {
  const rule = (...files) =>
    `program: ${files.map((file) => join(root, 'native/core/crates', file).replaceAll(' ', '\\ ')).join(' ')}`;
  const check = (extra) =>
    devStoreProblem(root, ['cactusd', 'cactuscode'], (name) =>
      name === 'cactusd' ? rule('cactuscode-cli/src/main.rs') : rule('cactuscode-entry/src/main.rs', extra)
    );
  assert.equal(check('cactuscode-core-session/src/session/tests.rs'), null);
  assert.match(check('alpha/src/exec/tests.rs'), /cactuscode reads native\/core\/crates\/alpha\/src\/exec\/tests\.rs/);
  assert.match(devStoreProblem(root, ['cactusd'], () => ''), /missing main source/);
});

test('a push does not queue on busy Mac build runners; a release keeps the warm machines', () => {
  const runners = [
    { name: 'cactuscode-m4-build', status: 'online', busy: true },
    { name: 'cactuscode-m4-build2', status: 'online', busy: false },
    { name: 'cactuscode-m4-gate', status: 'offline', busy: false },
    { name: 'cactuscode-pc', status: 'online', busy: true },
  ];
  const push = select([], { all: true, ownMachines: gateRunners(runners, 'push') });
  assert.equal(push.macos_build, 'macos-15');
  assert.equal(push.macos_side, 'cactuscode-m4-build2', 'side jobs stay on the own Mac rather than wait for a hosted one');
  assert.equal(JSON.parse(push.lint_matrix).include.find(({ os }) => os === 'macos').runner, 'cactuscode-m4-build2');
  assert.equal(push.windows_build, 'cactuscode-pc');
  const release = select([], { all: true, release: true, ownMachines: gateRunners(runners, 'workflow_dispatch') });
  assert.equal(release.macos_build, 'cactuscode-m4-build');
  assert.equal(release.macos_side, 'cactuscode-m4-build2');
  assert.ok(!gateRunners(runners, 'push').includes('cactuscode-m4-gate'));
});

test('the full gate (a call, a manual full run) selects every crate on the three systems whatever changed', () => {
  const result = select([], { all: true });
  assert.equal(result.core_scope, 'all');
  assert.equal(result.core_tests, 3 + 2 + 1 + 1 + 1 + 0);
  assert.deepEqual(JSON.parse(result.core_systems), ['linux', 'macos', 'windows']);
  assert.deepEqual([result.core_macos, result.core_windows], [true, true]);
  // Linux's archive is one build on one runner; macOS and Windows each build in the job that tests
  assert.deepEqual(
    JSON.parse(result.build_matrix_linux).include.map((entry) => entry.os),
    ['linux']
  );
  assert.equal(result.macos_build, 'macos-15');
  assert.equal(result.windows_build, 'windows-2022');
  // a system whose own build runner is online builds there, and cactuscode-m4-gate never builds core-tests
  const buildRunners = (ownMachines) => {
    const run = select([], { all: true, ownMachines });
    return [JSON.parse(run.build_matrix_linux).include[0].runner, run.macos_build, run.windows_build];
  };
  assert.deepEqual(buildRunners([]), ['ubuntu-22.04', 'macos-15', 'windows-2022']);
  assert.deepEqual(buildRunners(['cactuscode-m4-gate']), ['ubuntu-22.04', 'macos-15', 'windows-2022']);
  assert.deepEqual(buildRunners(['cactuscode-m4-build']), ['ubuntu-22.04', 'cactuscode-m4-build', 'windows-2022']);
  assert.deepEqual(buildRunners(['cactuscode-pc', 'cactuscode-m4-build', 'another']), [
    'ubuntu-22.04',
    'cactuscode-m4-build',
    'cactuscode-pc',
  ]);
  assert.deepEqual(buildRunners(['cactuscode-pc2']), ['ubuntu-22.04', 'macos-15', 'windows-2022']);
  assert.deepEqual(buildRunners(['cactuscode-pc-linux']), ['cactuscode-pc-linux', 'macos-15', 'windows-2022']);
  // macOS gate jobs split across cactuscode-m4-build (core-tests), cactuscode-m4-build2 (lint, side),
  // and cactuscode-m4-gate (core-real on non-release runs, kept free on release calls for signing/packaging)
  const macRunners = (ownMachines) => {
    const run = select([], { all: true, ownMachines });
    const of = (matrix) => JSON.parse(run[matrix]).include.find((entry) => entry.os === 'macos').runner;
    return [run.macos_build, run.macos_side, of('lint_matrix'), of('core_real_matrix')];
  };
  assert.deepEqual(macRunners([]), ['macos-15', 'macos-15', 'macos-15', 'macos-15']);
  assert.deepEqual(macRunners(['cactuscode-m4-gate']), ['macos-15', 'macos-15', 'macos-15', 'cactuscode-m4-gate']);
  assert.deepEqual(macRunners(['cactuscode-m4-gate', 'cactuscode-m4-build', 'cactuscode-m4-build2', 'cactuscode-pc']), [
    'cactuscode-m4-build',
    'cactuscode-m4-build2',
    'cactuscode-m4-build2',
    'cactuscode-m4-gate',
  ]);
  assert.deepEqual(macRunners(['cactuscode-m4-build']), ['cactuscode-m4-build', 'macos-15', 'macos-15', 'macos-15']);
  assert.deepEqual(macRunners(['cactuscode-m4-build2']), ['macos-15', 'cactuscode-m4-build2', 'cactuscode-m4-build2', 'macos-15']);
  // a release commit whose base passed the full gate: no crate, and the shipped cactusd of every system
  const shipped = select([], { shipped: true });
  assert.deepEqual(
    [shipped.core, shipped.core_build, shipped.cactusd_linux, shipped.cactusd_windows],
    [false, false, false, false]
  );
  assert.deepEqual(
    JSON.parse(shipped.core_real_matrix).include.map((entry) => entry.os),
    ['linux', 'macos', 'windows']
  );
  // macOS and Windows each build and test in one job, on their own machine while it is on
  const onOwn = select([], { all: true, ownMachines: ['cactuscode-pc', 'cactuscode-m4-build'] });
  assert.equal(onOwn.macos_build, 'cactuscode-m4-build');
  assert.equal(onOwn.windows_build, 'cactuscode-pc');
  assert.equal(select([], { all: true, ownMachines: ['cactuscode-m4-build'] }).windows_build, 'windows-2022');
  assert.deepEqual(
    [...new Set(JSON.parse(onOwn.test_matrix_linux).include.map((leg) => leg.runner))],
    ['ubuntu-22.04']
  );
  // Full gate with both cactuscode-pc and cactuscode-pc-linux online keeps Linux tests on hosted ubuntu-22.04 so WSL goes
  // idle after core-build-linux instead of competing with Windows builds for RAM/CPU; Linux-only runs and runs
  // without cactuscode-pc still run Linux tests on cactuscode-pc-linux.
  const pcAndLinuxFull = select([], { all: true, ownMachines: ['cactuscode-pc', 'cactuscode-pc-linux'] });
  assert.deepEqual(JSON.parse(pcAndLinuxFull.build_matrix_linux).include, [{ os: 'linux', runner: 'cactuscode-pc-linux' }]);
  assert.deepEqual(
    [...new Set(JSON.parse(pcAndLinuxFull.test_matrix_linux).include.map((leg) => leg.runner))],
    ['ubuntu-22.04']
  );
  const pcAndLinuxPr = select(['native/core/crates/delta/src/lib.rs'], {
    ownMachines: ['cactuscode-pc', 'cactuscode-pc-linux'],
  });
  assert.deepEqual(
    JSON.parse(pcAndLinuxPr.test_matrix_linux).include.map((leg) => [leg.runner, leg.part, leg.of]),
    [['cactuscode-pc-linux', 1, 1]]
  );
  const linuxOnlyOwnFull = select([], { all: true, ownMachines: ['cactuscode-pc-linux'] });
  assert.deepEqual(
    JSON.parse(linuxOnlyOwnFull.test_matrix_linux).include.map((leg) => [leg.runner, leg.part, leg.of]),
    [['cactuscode-pc-linux', 1, 1]]
  );
  assert.deepEqual(
    JSON.parse(result.core_real_matrix).include.map((entry) => `${entry.os}:${entry.target}`),
    ['linux:x86_64-unknown-linux-gnu', 'macos:aarch64-apple-darwin', 'windows:x86_64-pc-windows-msvc']
  );
  // A manual shipping build has a persistent Linux target separate from the test archive.
  const realAndLint = (ownMachines, opts = {}) => {
    const run = select([], { all: true, ownMachines, ...opts });
    const of = (matrix, os) => JSON.parse(run[matrix]).include.find((entry) => entry.os === os).runner;
    return [of('core_real_matrix', 'linux'), of('lint_matrix', 'linux'), of('lint_matrix', 'windows')];
  };
  assert.deepEqual(realAndLint([]), ['ubuntu-22.04', 'ubuntu-22.04', 'windows-2022']);
  assert.deepEqual(realAndLint(['cactuscode-pc-linux']), ['ubuntu-22.04', 'ubuntu-22.04', 'windows-2022']);
  assert.deepEqual(realAndLint(['cactuscode-pc-linux2', 'cactuscode-pc2']), ['ubuntu-22.04', 'cactuscode-pc-linux2', 'cactuscode-pc2']);
  const manual = { shippingDispatch: true };
  assert.deepEqual(realAndLint(['cactuscode-pc-linux'], manual), ['ubuntu-22.04', 'ubuntu-22.04', 'windows-2022']);
  assert.deepEqual(realAndLint(['cactuscode-pc-linux2', 'cactuscode-pc2'], manual), ['cactuscode-pc-linux2', 'ubuntu-22.04', 'cactuscode-pc2']);
  assert.deepEqual(realAndLint(['cactuscode-pc-linux2'], { ...manual, release: true, gate: 'release' }), [
    'ubuntu-22.04',
    'ubuntu-22.04',
    'windows-2022',
  ]);
  assert.deepEqual(realAndLint(['cactuscode-pc-linux2', 'cactuscode-pc2'], { release: true }), [
    'ubuntu-22.04',
    'ubuntu-22.04',
    'windows-2022',
  ]);
  // A push/PR Linux-only change also routes core-lint (linux) to cactuscode-pc-linux2 when online
  assert.deepEqual(
    JSON.parse(select(['native/core/crates/delta/src/lib.rs'], { ownMachines: ['cactuscode-pc-linux', 'cactuscode-pc-linux2'] }).lint_matrix).include,
    [{ os: 'linux', runner: 'cactuscode-pc-linux2' }]
  );
  assert.deepEqual(
    JSON.parse(select(['native/core/crates/delta/src/lib.rs'], { ownMachines: ['cactuscode-pc-linux'] }).lint_matrix).include,
    [{ os: 'linux', runner: 'ubuntu-22.04' }]
  );
  const releaseLinuxOwn = select([], {
    all: true,
    release: true,
    gate: 'release',
    cactusdDev: true,
    cactusdWindows: true,
    ownMachines: ['cactuscode-pc', 'cactuscode-pc2', 'cactuscode-pc-linux', 'cactuscode-pc-linux2', 'cactuscode-m4-build', 'cactuscode-m4-build2', 'cactuscode-m4-gate'],
  });
  assert.deepEqual(JSON.parse(releaseLinuxOwn.build_matrix_linux).include, [
    { os: 'linux', runner: 'cactuscode-pc-linux' },
  ]);
  const releaseArchive = (gate, ownMachines) =>
    JSON.parse(select([], { all: true, release: true, gate, ownMachines }).build_matrix_linux).include[0].runner;
  assert.equal(releaseArchive('release', ['cactuscode-pc-linux2']), 'ubuntu-22.04');
  assert.equal(releaseArchive('', ['cactuscode-pc-linux']), 'ubuntu-22.04');
  assert.deepEqual(
    [...new Set(JSON.parse(releaseLinuxOwn.test_matrix_linux).include.map((leg) => leg.runner))],
    ['ubuntu-22.04']
  );
  assert.deepEqual(JSON.parse(releaseLinuxOwn.cactusd_matrix_linux).include, [
    { os: 'linux', runner: 'ubuntu-22.04', exe: '' },
  ]);
  assert.deepEqual(JSON.parse(releaseLinuxOwn.cactusd_matrix_windows).include, [
    { os: 'windows', runner: 'windows-2022', exe: '.exe' },
  ]);
  // A release keeps macOS build/lint/side on the M4 build runners and frees cactuscode-m4-gate for signing/packaging.
  assert.equal(releaseLinuxOwn.macos_side, 'cactuscode-m4-build2');
  assert.equal(releaseLinuxOwn.macos_build, 'cactuscode-m4-build');
  assert.equal(
    JSON.parse(releaseLinuxOwn.core_real_matrix).include.find((entry) => entry.os === 'macos').runner,
    'macos-15'
  );
  assert.equal(
    JSON.parse(releaseLinuxOwn.lint_matrix).include.find((entry) => entry.os === 'linux').runner,
    'ubuntu-22.04'
  );
  assert.equal(
    JSON.parse(releaseLinuxOwn.lint_matrix).include.find((entry) => entry.os === 'macos').runner,
    'cactuscode-m4-build2'
  );
  assert.equal(
    JSON.parse(releaseLinuxOwn.lint_matrix).include.find((entry) => entry.os === 'windows').runner,
    'windows-2022'
  );
  // Non-release workflow_call gates (runtime-refresh, mirror) never run cactusd-build.yml and keep all own runners.
  for (const gateName of ['runtime-refresh', 'mirror']) {
    const nonReleaseCall = select([], {
      all: true,
      release: true,
      gate: gateName,
      cactusdDev: true,
      cactusdWindows: true,
      ownMachines: [
        'cactuscode-pc',
        'cactuscode-pc2',
        'cactuscode-pc-linux',
        'cactuscode-pc-linux2',
        'cactuscode-m4-build',
        'cactuscode-m4-build2',
        'cactuscode-m4-gate',
      ],
    });
    assert.deepEqual(
      JSON.parse(nonReleaseCall.build_matrix_linux).include,
      [{ os: 'linux', runner: 'cactuscode-pc-linux' }],
      gateName
    );
    assert.equal(
      JSON.parse(nonReleaseCall.core_real_matrix).include.find((entry) => entry.os === 'linux').runner,
      'ubuntu-22.04',
      gateName
    );
    assert.equal(
      JSON.parse(nonReleaseCall.core_real_matrix).include.find((entry) => entry.os === 'macos').runner,
      'cactuscode-m4-gate',
      gateName
    );
    assert.deepEqual(
      JSON.parse(nonReleaseCall.cactusd_matrix_windows).include,
      [{ os: 'windows', runner: 'cactuscode-pc2', exe: '.exe' }],
      gateName
    );
    assert.equal(nonReleaseCall.macos_side, 'cactuscode-m4-build2', gateName);
    assert.equal(
      JSON.parse(nonReleaseCall.lint_matrix).include.find((entry) => entry.os === 'linux').runner,
      'cactuscode-pc-linux2',
      gateName
    );
    assert.equal(
      JSON.parse(nonReleaseCall.lint_matrix).include.find((entry) => entry.os === 'macos').runner,
      'cactuscode-m4-build2',
      gateName
    );
    // the dev daemon builds on cactuscode-pc2 here, so core-lint does not queue behind it there
    assert.equal(
      JSON.parse(nonReleaseCall.lint_matrix).include.find((entry) => entry.os === 'windows').runner,
      'windows-2022',
      gateName
    );
  }
  const shippedOnOwn = select([], {
    shipped: true,
    ownMachines: ['cactuscode-pc-linux2', 'cactuscode-pc2', 'cactuscode-m4-gate'],
  });
  assert.deepEqual(
    JSON.parse(shippedOnOwn.core_real_matrix).include.map((entry) => [entry.os, entry.runner]),
    [
      ['linux', 'ubuntu-22.04'],
      ['macos', 'macos-15'],
      ['windows', 'windows-2022'],
    ]
  );
  assert.deepEqual(JSON.parse(result.core_pg_macos_profiles), [], 'the fixture holds no Postgres crate');
});

test('cactuscode-pc2 never takes both the Windows dev daemon and core-lint: a stored daemon hands off on a hosted runner', () => {
  const stage = [`100644 ${'a'.repeat(40)} 0\tnative/core/crates/alpha/src/lib.rs`];
  const routed = (storedKeys) => {
    const run = select([], {
      all: true,
      cactusdWindows: true,
      ownMachines: ['cactuscode-pc', 'cactuscode-pc2', 'cactuscode-pc-linux'],
      stage,
      storedKeys,
    });
    return {
      key: run.store_key_cactusd_dev,
      runners: [
        JSON.parse(run.cactusd_matrix_windows).include[0].runner,
        JSON.parse(run.lint_matrix).include.find((entry) => entry.os === 'windows').runner,
      ],
    };
  };
  const build = routed(new Set());
  // a build keeps the PC's warm folder, and core-lint runs beside it on a hosted runner instead of queueing behind it
  assert.deepEqual(build.runners, ['cactuscode-pc2', 'windows-2022']);
  // the store holds this key's programs: a 21 s hand-off on a hosted runner, and core-lint takes the PC
  assert.deepEqual(routed(new Set([`${WINDOWS_DEV_STORE}${build.key}`])).runners, ['windows-2022', 'cactuscode-pc2']);
  // an entry of other inputs is no hit
  assert.deepEqual(routed(new Set([`${WINDOWS_DEV_STORE}${'0'.repeat(40)}`])).runners, ['cactuscode-pc2', 'windows-2022']);
  for (const prefix of ['cactusd-dev-windows-X64-gzip-dev-controls-', 'cactusd-dev-windows-X64-dev-controls-']) {
    assert.deepEqual(routed(new Set([`${prefix}${build.key}`])).runners, ['cactuscode-pc2', 'windows-2022']);
  }
});

test('the stored key core-select looks for is the one cactusd-windows keeps', () => {
  const gate = parse(readFileSync(new URL('../../.github/workflows/release-gate.yml', import.meta.url), 'utf8'));
  const steps = gate.jobs['cactusd-windows'].steps;
  const compression = steps.find((step) => step.id === 'store-compression');
  const store = steps.find((step) => step.id === 'store');
  assert.ok(compression && steps.indexOf(compression) < steps.indexOf(store));
  const key = store.with.key
    .replace('${{ matrix.os }}', 'windows')
    .replace('${{ runner.arch }}', 'X64')
    .replace('${{ steps.store-compression.outputs.flavor }}', 'zstd')
    .replace('${{ needs.changes.outputs.store_key_cactusd_dev }}', '');
  assert.equal(key, WINDOWS_DEV_STORE);
  assert.match(
    gate.jobs.changes.steps.find((step) => step.id === 'core').run,
    new RegExp(`caches\\?key=${WINDOWS_DEV_STORE}&`)
  );
});

test("the standalone native tools are the core's crates of the same name", () => {
  const withSpawn = {
    packages: [...metadata.packages, crate('cactuscode-spawn'), crate('user', ['cactuscode-spawn'])],
  };
  file('native/core/crates/cactuscode-spawn/src/lib.rs', '');
  file('native/core/crates/user/src/lib.rs', '');
  const result = selectCore({ root, changed: ['native/cactuscode-spawn/src/lib.rs'], metadata: withSpawn });
  assert.deepEqual(packages(result), ['cactuscode-spawn', 'user']);
  assert.equal(
    selectCore({ root, changed: ['native/cactuscode-spawn/tests/atomic_job.rs'], metadata: withSpawn }).core_scope,
    'all'
  );
});

test("the relay's test-support feature is named only when the relay is built", () => {
  const withRelay = { packages: [...metadata.packages, crate('cactuscode-relay')] };
  file('native/core/crates/cactuscode-relay/src/lib.rs', '');
  assert.equal(
    selectCore({ root, changed: ['native/core/crates/cactuscode-relay/src/lib.rs'], metadata: withRelay }).core_features,
    'cactuscode-relay/test-support'
  );
  assert.equal(
    selectCore({ root, changed: ['native/core/crates/delta/src/lib.rs'], metadata: withRelay }).core_features,
    ''
  );
  assert.equal(
    selectCore({ root, changed: [], all: true, metadata: withRelay }).core_features,
    'cactuscode-relay/test-support'
  );
});

test('a package-only archive gets the selected crate’s own test features on the first resolution', () => {
  const local = { ...crate('delta'), metadata: { cactuscode: { 'test-features': ['probe', 'test-support'] } } };
  const metadata = { packages: [local, crate('cactuscode-relay')] };
  const result = select(['native/core/crates/delta/tests/it.rs'], { metadata });
  assert.equal(result.core_archive_args, '-p delta');
  assert.equal(result.core_features, 'delta/probe,delta/test-support');
  assert.equal(select(['native/core/crates/cactuscode-relay/src/lib.rs'], { metadata }).core_features, 'cactuscode-relay/test-support');
});

// macOS and Windows have no legs: one job builds and tests on each.
const legsOf = (result) =>
  Object.fromEntries(
    SYSTEMS.filter((system) => system.maxLegs).map((system) => [
      system.os,
      JSON.parse(result[`test_matrix_${system.os}`]).include.map((leg) => `${leg.os}:${leg.part}/${leg.of}`),
    ])
  );

test('Linux gets a test matrix with as many legs as the tests need', () => {
  const small = select(['native/core/crates/delta/src/lib.rs']);
  assert.equal(small.core_build, true);
  assert.deepEqual(legsOf(small), { linux: ['linux:1/1'] });
  assert.deepEqual(legsOf(select([], { all: true })), { linux: ['linux:1/1'] });

  // Enough tests for three legs (Linux takes 3,000 a leg), and for more than the most a run has (Linux stops at six).
  file('native/core/crates/delta/src/many.rs', tests(TESTS_PER_LEG * 2 + 1));
  const three = legsOf(select([], { all: true }));
  assert.equal(three.linux.length, 3);
  file('native/core/crates/delta/src/more.rs', tests(TESTS_PER_LEG * 5));
  const big = legsOf(select([], { all: true }));
  assert.deepEqual(big.linux, ['linux:1/6', 'linux:2/6', 'linux:3/6', 'linux:4/6', 'linux:5/6', 'linux:6/6']);
  rmSync(join(root, 'native/core/crates/delta/src/many.rs'));
  rmSync(join(root, 'native/core/crates/delta/src/more.rs'));
});

const daemons = (result) => ['linux', 'windows'].filter((os) => result[`cactusd_${os}`]);

test('an empty diff still builds the Linux daemon needed by desktop replay, and no archive', () => {
  assert.deepEqual(JSON.parse(select([]).cactusd_matrix_linux).include, []);
  const result = select([], { cactusdDev: true });
  assert.equal(result.core, false);
  assert.equal(result.core_build, false);
  assert.deepEqual(daemons(result), ['linux']);
  assert.deepEqual(JSON.parse(result.cactusd_matrix_linux).include, [{ os: 'linux', runner: 'ubuntu-22.04', exe: '' }]);
  assert.deepEqual(
    JSON.parse(select([], { cactusdDev: true, ownMachines: ['cactuscode-pc'] }).cactusd_matrix_linux).include,
    [{ os: 'linux', runner: 'ubuntu-22.04', exe: '' }]
  );
  assert.deepEqual(
    JSON.parse(select([], { cactusdDev: true, ownMachines: ['cactuscode-pc-linux'] }).cactusd_matrix_linux).include,
    [{ os: 'linux', runner: 'cactuscode-pc-linux', exe: '' }]
  );
  // When core-build-linux already takes cactuscode-pc-linux, cactusd-linux stays on ubuntu-22.04 so neither queues
  const partialOnOwn = select(['native/core/crates/delta/src/lib.rs'], {
    cactusdDev: true,
    ownMachines: ['cactuscode-pc-linux'],
  });
  assert.deepEqual(JSON.parse(partialOnOwn.build_matrix_linux).include, [{ os: 'linux', runner: 'cactuscode-pc-linux' }]);
  assert.deepEqual(JSON.parse(partialOnOwn.cactusd_matrix_linux).include, [
    { os: 'linux', runner: 'ubuntu-22.04', exe: '' },
  ]);
  const fullOnOwn = select([], { all: true, cactusdDev: true, ownMachines: ['cactuscode-pc-linux'] });
  assert.deepEqual(JSON.parse(fullOnOwn.build_matrix_linux).include, [{ os: 'linux', runner: 'cactuscode-pc-linux' }]);
  assert.deepEqual(JSON.parse(fullOnOwn.cactusd_matrix_linux).include, [
    { os: 'linux', runner: 'ubuntu-22.04', exe: '' },
  ]);
  assert.deepEqual(legsOf(result), { linux: [] });
  assert.deepEqual(daemons(select([])), []);
});

test('the Windows boot asks for the Windows dev daemon alone, beside the archive when there is one', () => {
  assert.deepEqual(JSON.parse(select([]).cactusd_matrix_windows).include, []);
  const hosted = select([], { cactusdWindows: true });
  assert.deepEqual(daemons(hosted), ['windows']);
  assert.deepEqual(JSON.parse(hosted.cactusd_matrix_windows).include, [
    { os: 'windows', runner: 'windows-2022', exe: '.exe' },
  ]);
  assert.deepEqual(
    JSON.parse(select([], { cactusdWindows: true, ownMachines: ['cactuscode-pc-linux'] }).cactusd_matrix_windows).include,
    [{ os: 'windows', runner: 'windows-2022', exe: '.exe' }]
  );
  assert.deepEqual(
    JSON.parse(select([], { cactusdWindows: true, ownMachines: ['cactuscode-pc'] }).cactusd_matrix_windows).include,
    [{ os: 'windows', runner: 'windows-2022', exe: '.exe' }]
  );
  assert.deepEqual(
    JSON.parse(select([], { cactusdWindows: true, ownMachines: ['cactuscode-pc', 'cactuscode-pc2'] }).cactusd_matrix_windows)
      .include,
    [{ os: 'windows', runner: 'cactuscode-pc2', exe: '.exe' }]
  );
  // core-tests-windows builds on cactuscode-pc; the dev daemon uses cactuscode-pc2 when online on non-release runs,
  // and stays on windows-2022 during release calls so cactuscode-pc2 stays free for cactusd-build.yml
  const fullOnOwn = select([], { all: true, cactusdWindows: true, ownMachines: ['cactuscode-pc', 'cactuscode-pc2'] });
  assert.equal(fullOnOwn.windows_build, 'cactuscode-pc');
  assert.deepEqual(JSON.parse(fullOnOwn.cactusd_matrix_windows).include, [
    { os: 'windows', runner: 'cactuscode-pc2', exe: '.exe' },
  ]);
  const releaseOnOwn = select([], {
    all: true,
    release: true,
    cactusdWindows: true,
    ownMachines: ['cactuscode-pc', 'cactuscode-pc2'],
  });
  assert.equal(releaseOnOwn.windows_build, 'cactuscode-pc');
  assert.deepEqual(JSON.parse(releaseOnOwn.cactusd_matrix_windows).include, [
    { os: 'windows', runner: 'windows-2022', exe: '.exe' },
  ]);
  const both = select(['native/core/crates/delta/src/lib.rs'], { cactusdWindows: true });
  assert.equal(both.core_build, true);
  assert.deepEqual(daemons(both), ['windows']);
});

test('an archive with the entry tests selects core-entry and the Linux dev daemon without either slow Node lane', () => {
  file('native/core/crates/cactuscode-entry/tests/node_free.rs', '#[test]\n#[ignore]\nfn entry() {}\n');
  const withEntry = { packages: [...metadata.packages, crate('cactuscode-entry')] };
  const nextest = select(['.github/actions/install-nextest/action.yml', 'native/.config/nextest-standalone.toml'], {
    metadata: withEntry,
  });
  assert.deepEqual([nextest.core_entry, daemons(nextest)], [true, ['linux']]);
  // test legs alone need no daemon: the partitions depend on the archives only
  const other = select(['native/core/crates/delta/src/lib.rs'], { metadata: withEntry });
  assert.deepEqual([other.core, other.core_entry, daemons(other)], [true, false, []]);
});

test('a crate that includes another crate test module is selected without a Cargo dependency', () => {
  file('native/core/crates/delta/src/shared.rs', '#[path = "../../alpha/tests/it.rs"] mod shared;');
  assert.deepEqual(packages(select(['native/core/crates/alpha/tests/it.rs'])), ['alpha', 'beta', 'delta', 'gamma']);
  assert.deepEqual(packages(select(['native/core/crates/alpha/tests/deleted.rs'])), [
    'alpha',
    'beta',
    'delta',
    'gamma',
  ]);
});

test('a dev dependency, a test-only reader and a prose mention do not carry a change to further crates', () => {
  const dev = (name, deps, devDeps) => ({
    ...crate(name, deps),
    dependencies: [...deps.map((dep) => ({ name: dep })), ...devDeps.map((dep) => ({ name: dep, kind: 'dev' }))],
  });
  // base <- user (normal); base <- probe (dev only) <- above (normal); walker's tests walk base's folder; walker <- top
  const graph = {
    packages: [
      crate('base'),
      crate('user', ['base']),
      dev('probe', [], ['base']),
      crate('above', ['probe']),
      crate('walker'),
      crate('top', ['walker']),
      crate('prose'),
    ],
  };
  for (const name of ['base', 'user', 'probe', 'above', 'walker', 'top'])
    file(`native/core/crates/${name}/src/lib.rs`, '');
  file('native/core/crates/walker/tests/guard.rs', 'const LIBRARIES: &[&str] = &["base"];\n');
  file('native/core/crates/prose/src/lib.rs', '// see base/src/lib.rs\n/// (`base` owns it)\nfn f() {}\n');
  assert.deepEqual(packages(select(['native/core/crates/base/src/lib.rs'], { metadata: graph })), [
    'base',
    'probe',
    'user',
    'walker',
  ]);
});

test('gated target features and the real worker binary travel with the archive', () => {
  const worker = crate('cactuscode-exthost-worker');
  worker.targets = [{ kind: ['bin'], 'required-features': ['test-support'] }];
  file('native/core/crates/cactuscode-exthost-worker/src/lib.rs', '');
  const result = selectCore({
    root,
    changed: ['native/core/crates/gamma/src/lib.rs'],
    metadata: { packages: [...metadata.packages, worker] },
  });
  assert.ok(packages(result).includes('cactuscode-exthost-worker'));
  assert.match(result.core_features, /cactuscode-exthost-worker\/test-support/);
});

test('the Postgres-backed tests get a Linux leg per profile whose crate the archive holds, and macOS profiles outside a pull request', () => {
  const withPg = (...names) => {
    for (const name of names) file(`native/core/crates/${name}/src/lib.rs`, tests(1));
    return { packages: [...metadata.packages, ...names.map((name) => crate(name))] };
  };
  const legs = (result) => JSON.parse(result.core_pg_matrix).include.map((leg) => `${leg.os}:${leg.profile}`);
  const macos = (result) => JSON.parse(result.core_pg_macos_profiles);
  const both = withPg('cactuscode-services', 'cactuscode-app-server-daemon');
  const all = selectCore({ root, changed: [], all: true, metadata: both });
  assert.equal(all.core_pg, true);
  assert.deepEqual(legs(all), ['linux:services-pg', 'linux:pg']);
  assert.deepEqual(macos(all), ['services-pg', 'pg']);
  // a pull request that changes the services crate: its profile on Linux; the daemon is not in the archive; no macOS profiles
  const services = selectCore({ root, changed: ['native/core/crates/cactuscode-services/src/lib.rs'], metadata: both });
  assert.deepEqual(legs(services), ['linux:services-pg']);
  assert.deepEqual(macos(services), []);
  // a change elsewhere in the workspace selects neither crate: no Postgres job
  const other = select(['native/core/crates/delta/src/lib.rs']);
  assert.deepEqual([other.core_pg, other.core_pg_matrix], [false, '{"include":[]}']);
  assert.equal(selectCore({ root, changed: [], metadata: both }).core_pg, false);
});
