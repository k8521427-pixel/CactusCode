// A crate's own test features, for a crate whose tests take them from the invocation instead of a dev-dependency on
// itself: `test-features = [...]` under [package.metadata.cactuscode] of native/core/crates/<crate>/Cargo.toml
// (scripts/rust-core/unify-test-features.py writes it; cargo-gate.ps1 reads the same line).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The features listed by `test-features` in the [package.metadata.cactuscode] table of a manifest's text. */
export function ownTestFeaturesOf(manifestText) {
  let inTable = false;
  for (const line of manifestText.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) {
      inTable = line.trim() === '[package.metadata.cactuscode]';
      continue;
    }
    const match = inTable && /^test-features\s*=\s*\[([^\]]*)\]/.exec(line);
    if (match) return [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  }
  return [];
}

/** `['--features', '<pkg>/<f>,...']` for a cargo command that builds `pkg`'s tests, or `[]` when it lists none. */
export function ownTestFeatureArgs(core, pkg) {
  const manifest = join(core, 'crates', pkg, 'Cargo.toml');
  const features = existsSync(manifest) ? ownTestFeaturesOf(readFileSync(manifest, 'utf8')) : [];
  return features.length ? ['--features', features.map((feature) => `${pkg}/${feature}`).join(',')] : [];
}
