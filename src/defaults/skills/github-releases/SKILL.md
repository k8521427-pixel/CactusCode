---
name: github-releases
description: Publish GitHub releases with workflows, tags, notes, assets and auto-update.
when_to_use: 'GitHub release, workflow, tag, changelog or downloads; not ordinary commits or PRs.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# GitHub releases

A release is a promise: a tag, notes a user can understand, and assets that
download and run. Prepare everything locally first, then publish once,
cleanly — never iterate in public with broken assets.

## Before publishing

- Confirm the exact repository and account. Similar names and old/new
  accounts are easy to confuse; pushing to the wrong one is the classic
  failure. Never push where the user lost access.
- Version bump everywhere it lives: code constants, installer metadata,
  README, changelog, package manifests. Grep for the old version string.
- Changelog/notes in the user's language: what is new, what is fixed, what
  users must do (e.g. "update manually once"), known issues. No marketing
  fog, no invented features.
- Assets per platform with predictable names and sizes; checksums when the
  project uses them. Test-download at least one asset after publishing.

## Workflows (GitHub Actions)

- Separate build jobs per platform from the publish job; publish only when
  every build and test passed.
- Test fixtures belong in git: watch `.gitignore` patterns (`*.zip`) silently
  excluding fixtures CI needs. Run tests headlessly before tagging.
- Pin actions and tool versions; cache dependencies; keep parallelism within
  runner memory. Secrets (signing, Unity licence, tokens) are added by the
  user in repo settings — name them exactly, never ask for values in chat.
- A workflow that cannot succeed yet (missing secrets) must be manual-only
  (`workflow_dispatch`), not failing on every push and spamming mail.
- Workflow files often need broader token permissions than ordinary content;
  if the integration cannot write `.github/workflows/*`, prepare the file
  and guide the user to upload it, or use an authorised browser session.

## Publishing

- Tag `vX.Y.Z` on the exact commit that was built; release title matches the
  product and version; mark Latest/prerelease deliberately.
- Attach every platform asset; verify names, sizes and download counts on
  the release page afterwards.
- Auto-update clients must see the new release: correct repo in the updater
  config, asset naming the updater expects, version comparison greater than
  the previous release. Simulate an old install updating when possible.

## After publishing

- Report the release URL, asset list with sizes, and download count baseline
  for the user's goal tracking. Note honestly what was not verified (e.g.
  Windows installer not run, first real auto-update untested).
- Promotion material (forum post, announcement) is prepared as copy-ready
  text with screenshots; posting under the user's account is the user's
  action unless they explicitly delegate it.
- Watch the first CI run and issue reports; a broken release gets a fixed
  patch release, not a silently replaced asset.

## Pitfalls

- Snapshot/API pushes may rewrite commit SHAs and drop binaries, deletions,
  tags and file modes — know the limits of the tool you push with.
- Release assets are not part of a git clone; back them up separately when
  migrating accounts.
- Two-factor deadlines and token expiry lock accounts; surface them early
  with the exact date.
