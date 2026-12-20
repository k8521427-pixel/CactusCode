import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolved on first use, not at load: the desktop service bundle (CJS) carries
// this module through the model catalog, and import.meta is empty there, so
// computing it at load crashed the whole bundle before any caller needed it.
let defaultRoot = null;
function packagedRoot() {
  defaultRoot ??= join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  return defaultRoot;
}

// The defaults are joins over values that almost never change; they are hot
// (every session path resolves the data dir), so each default join is reused
// while its input string is unchanged. Env overrides are read on every call.
let homeBase = null;
let homePath = null;
let dataBase = null;
let dataPath = null;

export function cactuscodeHome() {
  const configured = process.env.CACTUSCODE_HOME;
  if (configured) return configured;
  const home = homedir();
  if (home !== homeBase) {
    homeBase = home;
    homePath = join(home, '.cactuscode');
  }
  return homePath;
}

export function cactuscodeRoot() {
  return process.env.CACTUSCODE_ROOT || packagedRoot();
}

/** The data dir: CACTUSCODE_DATA_DIR, else `<CACTUSCODE_HOME|~/.cactuscode>/data`. */
export function resolvePluginData() {
  const configured = process.env.CACTUSCODE_DATA_DIR;
  if (configured) return configured;
  const home = cactuscodeHome();
  if (home !== dataBase) {
    dataBase = home;
    dataPath = join(home, 'data');
  }
  return dataPath;
}
