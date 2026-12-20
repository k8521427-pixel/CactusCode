# Rebuilding from a teardown, cleanly

Build the replacement from the spec and behaviour notes — not from
decompiled code or extracted assets. The teardown tells you *what* and
*how it behaves*; the implementation is yours.

## Before writing code

- [ ] Licence of the original recorded: what may be reused (open-source
      parts, with notices), what must be original (proprietary code,
      assets, text, art, music, levels, branding).
- [ ] Goal pinned: compatible tool, port, fork, clone of mechanics, or
      study notes only. Compatibility targets (formats, protocol, API)
      listed explicitly; everything else is free to diverge.
- [ ] Architecture sketched from the teardown map, in own module names.
- [ ] Golden samples saved: inputs, outputs, files, captures, screenshots
      of behaviour — the test oracle for the rebuild.
- [ ] Name and branding chosen that do not reuse the original's marks.

## While building

- [ ] Implement interfaces/formats to spec first; stub internals, then
      fill behaviour module by module.
- [ ] Own assets: redrawn art, rewritten text, own sounds/levels. Open-
      source dependencies keep their licence files and attribution.
- [ ] Unknowns from the teardown stay visible as TODOs with the evidence
      pointer, not filled by guessing.
- [ ] Parser/writer pairs round-trip; protocol code replays captures
      against a test double before touching a real server the user owns.
- [ ] Edge cases from samples (empty, huge, corrupt, boundary) covered by
      tests as each module lands.

## Verification

- [ ] Golden-sample comparison table: same input → both outputs, diffs
      explained or fixed.
- [ ] Files written by the rebuild load in the original (when
      compatibility is the goal), and vice versa.
- [ ] Performance and resource use sanity-checked against the original.
- [ ] README states what it is, what it was inspired by, licences of reused
      parts, and known gaps. No claim of affiliation with the original.
- [ ] Remaining unknowns listed honestly; partial is reported as partial.

## Forking an open-source project instead

When the licence allows a fork, that beats a clean-room rebuild: keep
LICENSE/NOTICE and copyright headers, mark changes, rename the product and
branding, redirect update/publish endpoints to your own, and keep upstream
attribution visible. Verify the licence file itself, not the README badge,
and check for copyleft or non-commercial components bundled inside.
