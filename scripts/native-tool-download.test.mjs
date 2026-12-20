import assert from 'node:assert/strict';
import test from 'node:test';

import {
  NATIVE_TOOL_KINDS,
  NATIVE_TOOL_PLATFORM_KEYS,
  nativeToolAssetName,
  nativeToolAssetUrl,
  nativeToolInstalledName,
  nativeToolPlatformAssets,
} from './native-tool-download.mjs';

// Independent literals: the published asset names for the complete kind x platform matrix.
const GRAPH_FILES = {
  'darwin-arm64': 'cactuscode-graph-darwin-arm64',
  'darwin-x64': 'cactuscode-graph-darwin-x64',
  'linux-arm64': 'cactuscode-graph-linux-arm64',
  'linux-x64': 'cactuscode-graph-linux-x64',
  'win32-x64': 'cactuscode-graph-win32-x64.exe',
};
const PATCH_FILES = {
  'darwin-arm64': 'cactuscode-patch-darwin-arm64',
  'darwin-x64': 'cactuscode-patch-darwin-x64',
  'linux-arm64': 'cactuscode-patch-linux-arm64',
  'linux-x64': 'cactuscode-patch-linux-x64',
  'win32-x64': 'cactuscode-patch-win32-x64.exe',
};
const SPAWN_FILES = {
  'darwin-arm64': 'cactuscode-spawn-darwin-arm64',
  'darwin-x64': 'cactuscode-spawn-darwin-x64',
  'linux-arm64': 'cactuscode-spawn-linux-arm64',
  'linux-x64': 'cactuscode-spawn-linux-x64',
  'win32-x64': 'cactuscode-spawn-win32-x64.exe',
};
const PUBLISHED = { graph: GRAPH_FILES, patch: PATCH_FILES, spawn: SPAWN_FILES };

test('native tool asset names match the published matrix for every kind and platform', () => {
  assert.deepEqual([...NATIVE_TOOL_KINDS], ['graph', 'patch', 'spawn']);
  assert.deepEqual([...NATIVE_TOOL_PLATFORM_KEYS], Object.keys(PATCH_FILES));
  for (const kind of NATIVE_TOOL_KINDS) {
    assert.deepEqual(nativeToolPlatformAssets(kind), PUBLISHED[kind], kind);
    for (const [key, file] of Object.entries(PUBLISHED[kind])) {
      const [platform, arch] = key.split('-');
      assert.equal(nativeToolAssetName(kind, { platform, arch }), file, `${kind} ${key}`);
    }
  }
});

test('native tool install names, asset names and URLs follow the release layout', () => {
  assert.equal(nativeToolAssetName('patch', { platform: 'win32', arch: 'x64' }), 'cactuscode-patch-win32-x64.exe');
  assert.equal(nativeToolAssetName('graph', { platform: 'darwin', arch: 'arm64' }), 'cactuscode-graph-darwin-arm64');
  assert.equal(nativeToolInstalledName('spawn', { platform: 'linux', arch: 'x64' }), 'cactuscode-spawn');
  assert.equal(nativeToolInstalledName('spawn', { platform: 'win32', arch: 'x64' }), 'cactuscode-spawn.exe');
  assert.equal(
    nativeToolAssetUrl('patch', '1.2.3', { platform: 'linux', arch: 'arm64' }),
    'https://github.com/k8521427-pixel/CactusCode/releases/download/patch-v1.2.3/cactuscode-patch-linux-arm64'
  );
});
