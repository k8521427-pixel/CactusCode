import { homedir } from 'node:os';
import { join } from 'node:path';

/** Where the host publishes its script, its discovery file, and run history. */
export function cactuscodeDataDirectory(): string {
  return process.env.CACTUSCODE_DATA_DIR || join(process.env.CACTUSCODE_HOME || join(homedir(), '.cactuscode'), 'data');
}
