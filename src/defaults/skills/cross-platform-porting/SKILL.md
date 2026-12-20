---
name: cross-platform-porting
description: Port one codebase to Windows, Linux and Android and verify each target build.
when_to_use: 'Port or build for Windows, Linux or Android; not single-platform feature work.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Cross-platform porting

One codebase, three targets, no silent breakage. A port is done when each
platform build installs, launches and passes the same smoke test — not when
it merely compiles.

## Audit before porting

- Inventory platform assumptions: paths and separators, case-sensitive
  filesystems, line endings, executable bits, registry vs config files,
  shell commands, native libraries, fonts, GPU/API differences
  (DirectX/OpenGL/Vulkan/Metal), input (mouse/keyboard vs touch), windowing
  and DPI scaling.
- Separate platform code behind a thin layer (paths, process launch,
  updater, notifications) instead of scattering `#ifdef`s through logic.
- Check licences of bundled components per platform; some SDKs and codecs
  differ by target.

## Per-target essentials

Read `references/platform-checklists.md` for the full lists. In short:

- **Windows:** installer plus portable zip, correct exe metadata/icon,
  data in `%APPDATA%` or beside the exe for portable, no admin rights
  required, paths with spaces and Cyrillic usernames work.
- **Linux:** portable tar.gz/AppImage, executable bit preserved through
  packaging and self-update, `.so` dependencies bundled or declared,
  X11/Wayland, D-Bus absence must not crash, desktop file and icon.
- **Android:** package id stable across releases, versionCode always
  increasing, adaptive icon, signing key kept safe and consistent (a new
  key means users cannot update), permissions minimal, touch UI sized for
  fingers, APK/AAB size reported.

## Auto-update and data

- Update asset selection by platform token; archive formats each target can
  unpack; user data (instances, saves, accounts) preserved across update;
  stale files from the old version cleaned without deleting user content;
  symlinks not followed during cleanup.
- Settings and saves migrate forward; a downgrade or corrupt config must not
  wipe user data.

## Verification

- Build every target from a clean checkout/CI, then smoke-test what can run
  here (Linux build on Linux, Android APK badging/signature checks) and
  state plainly what could not be run (e.g. Windows exe not executed).
- Screenshot the UI on each runnable target; check fonts, scaling, icon and
  first-run flow.
- Report per platform: file, size, version, verified how, known gaps.
  "Built" and "tested" are different words; use the right one.

## Pitfalls

- CI runners hide local assumptions: missing test fixtures, case-sensitive
  paths, no display for GUI tests (use headless/Xvfb), limited RAM for
  parallel builds.
- Secrets for signing/licences belong in CI settings added by the user;
  missing secrets mean manual-only workflows, not failing pushes.
- Account migration: release assets and signing keys do not move with a git
  clone — back them up explicitly.
