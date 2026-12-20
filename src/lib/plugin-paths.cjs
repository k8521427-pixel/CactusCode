'use strict';

/**
 * Canonical resolver for the CactusCode data dir.
 *
 * Resolution order:
 *   1. CACTUSCODE_DATA_DIR
 *   2. <CACTUSCODE_HOME|~/.cactuscode>/data
 */

const path = require('node:path');
const os = require('node:os');

function cactuscodeHome() {
  return process.env.CACTUSCODE_HOME || path.join(os.homedir(), '.cactuscode');
}

function resolvePluginData() {
  return process.env.CACTUSCODE_DATA_DIR || path.join(cactuscodeHome(), 'data');
}

module.exports = { resolvePluginData };
