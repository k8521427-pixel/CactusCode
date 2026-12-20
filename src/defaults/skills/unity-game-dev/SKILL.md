---
name: unity-game-dev
description: Build and improve Unity games for Windows, Linux and Android, with screenshot checks.
when_to_use: 'Unity game, level, lighting, mobile UI or build; not other engines or plain C# apps.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Unity game development

Ship playable iterations, not code dumps: every change ends with a build the
user can run and a screenshot that proves the result. The user's exact words
about layout, lighting and controls are the spec — implement them literally,
then show, then adjust.

## Before touching anything

- Read the project as it is: Unity version (`ProjectSettings/ProjectVersion.txt`),
  render pipeline (Built-in/URP/HDRP), target platforms, package manifest,
  existing scenes and how geometry/UI are built (editor-placed vs code-built).
  Match the project's own patterns; do not import a new architecture.
- Check version control state and never overwrite uncommitted user work.
  Note which files are generated (`Library/`, `Temp/`, `obj/`) and keep them
  out of commits.
- Confirm the licence/editor actually runs before promising a build. If the
  editor needs a sign-in or licence activation, say so immediately with the
  exact step the user must do — never wait silently on a hung build.

## Building levels and gameplay

- Prefer data-driven, code-built geometry when the project already works that
  way: rooms, props and lights from primitives with shared materials are easy
  to iterate, diff and screenshot headlessly.
- Lighting is gameplay: set ambient, fog, per-light intensity/range/shadows
  deliberately, count pixel lights per platform, and check the darkest and
  brightest spots in screenshots. When the user says "darker" or "bigger",
  go noticeably further than your default — their taste is the target, and
  one strong step beats three timid ones.
- Post-processing (PS2/retro filters, colour quantisation, dither) interacts
  with flashlights and gradients: banding rings usually mean too few colour
  levels or too little dither, not a broken light. Tune levels, dither and
  spot angles together and verify with a screenshot of a plain wall.
- Physics and destruction: keep colliders cheap (one ground collider, pooled
  debris, caps on rigidbodies), let unsupported structures collapse as whole
  chunks when that is the requested feel, and make fallen debris stay
  interactable unless the user says otherwise.
- Mobile UI: large touch targets (assume ~125% of desktop size), semi-
  transparent buttons, safe-area insets, and an on-screen equivalent for
  every keyboard action (skip, pause, interact).

## Builds per platform

Read `references/builds-and-verification.md` before the first build of a
session. In short:

- Windows: StandaloneWindows64 player, zip the whole folder, name the exe.
- Linux: StandaloneLinux64, verify it launches (headless X if needed).
- Android: correct package id, versionCode bump every release, adaptive icon,
  debug vs release signing stated honestly, APK/AAB size reported.
- CI (GameCI/GitHub Actions) needs the user's Unity licence secrets; if they
  are missing, make the workflow manual-only so pushes do not spam failures,
  and tell the user exactly which secrets to add.

## Verification

- Screenshot every visual change from the running build, not the editor
  scene view alone; top-down without roof for level layout, first-person for
  mood and lighting.
- Run the build you ship at least once where possible; if a platform build
  cannot be run here (e.g. Windows exe on Linux), say so plainly and verify
  the same code on a runnable target.
- Report: what changed, commit, build file and size, screenshot, what was
  not verified. Partial is reported as partial.

## Pitfalls

- Removing a script whose component sits in a scene/prefab leaves Missing
  Script entries — grep scenes/prefabs for the GUID before deleting.
- VSync and `targetFrameRate` silently cap FPS; check quality presets and
  saved PlayerPrefs, not just code defaults.
- Checkmark/toggle sprites baked dark are invisible on dark themes: keep
  sprites white and tint via `Image.color`.
- Editor session/licence may not survive machine restarts; budget re-login
  time and warn early.
