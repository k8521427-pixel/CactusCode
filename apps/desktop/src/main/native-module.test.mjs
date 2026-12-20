import assert from 'node:assert/strict';
import test from 'node:test';

import { cargoLibraryFile, loadNativeModule, loadWindowModule, nativeModulePath } from './native-module.ts';

test('cactuscode_window.node is opened once per file and shared; a file that fails to open is tried again at the next call', (t) => {
  const opened = [];
  const dlopen = process.dlopen;
  t.after(() => {
    process.dlopen = dlopen;
  });
  process.dlopen = (module, library) => {
    opened.push(library);
    if (library.includes('missing')) throw new Error(`cannot open ${library}`);
    module.exports = { library };
  };
  const first = loadWindowModule('C:/shared/cactuscode_window.node');
  assert.equal(loadWindowModule('C:/shared/cactuscode_window.node'), first);
  assert.deepEqual(first, { library: 'C:/shared/cactuscode_window.node' });
  assert.notEqual(loadWindowModule('C:/other/cactuscode_window.node'), first);
  assert.throws(() => loadWindowModule('C:/missing/cactuscode_window.node'), /cannot open/);
  assert.throws(() => loadWindowModule('C:/missing/cactuscode_window.node'), /cannot open/);
  assert.deepEqual(opened, [
    'C:/shared/cactuscode_window.node',
    'C:/other/cactuscode_window.node',
    'C:/missing/cactuscode_window.node',
    'C:/missing/cactuscode_window.node',
  ]);
});

test('cargo names the library of a crate by the platform', () => {
  assert.equal(cargoLibraryFile('cactuscode_main_native', 'win32'), 'cactuscode_main_native.dll');
  assert.equal(cargoLibraryFile('cactuscode_main_native', 'darwin'), 'libcactuscode_main_native.dylib');
  assert.equal(cargoLibraryFile('cactuscode_main_native', 'linux'), 'libcactuscode_main_native.so');
});

test('a module that is not built is a fatal error naming the file, raised at the first call and not before', () => {
  const spec = {
    crate: 'cactuscode-no-such-crate',
    packagedFile: 'cactuscode_no_such.node',
    builtFile: (platform) => cargoLibraryFile('cactuscode_no_such', platform),
    check() {},
  };
  assert.match(nativeModulePath(spec), /cactuscode_no_such/);
  assert.throws(() => loadNativeModule(spec), /cactuscode_no_such\.node could not be loaded from .*cactuscode_no_such/);
});
