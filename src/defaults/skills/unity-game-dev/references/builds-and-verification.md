# Unity builds and verification

## Editor and licence

- Pin the editor version from `ProjectSettings/ProjectVersion.txt`; opening a
  project in a newer editor upgrades assets irreversibly — copy first.
- Personal licence activation needs the user's Unity account sign-in (often
  via browser/Google). Hub sessions may not survive machine restarts: if a
  build waits on sign-in, tell the user immediately, with the exact account
  and step. Never ask for the password in chat.
- Headless builds: `-batchmode -nographics -quit -executeMethod <Build.Method>`
  with a build script that sets target, scenes and output path explicitly and
  exits non-zero on failure. Log to a file and read the tail on failure.

## Windows

- Target StandaloneWindows64; include the whole player folder (`*.exe`,
  `*_Data/`, `UnityPlayer.dll`, Mono/IL2CPP runtime) in the zip.
- State honestly if the exe was not run (built on Linux/CI): verify the same
  code via the Linux player and screenshots.

## Linux

- Target StandaloneLinux64; ensure the player binary keeps its executable
  bit inside the archive.
- GUI smoke test headlessly with Xvfb; missing D-Bus/session services must
  not crash the player.

## Android

- Package id is forever: changing it makes a different app that will not
  update over the old one. Keep `com.<owner>.<game>` stable.
- Bump `versionCode` every distributed build and `versionName` per release.
- Adaptive icon (foreground/background layers), minSdk stated, arm64.
- Signing: debug-signed APKs install for testing but cannot go to Play;
  release keystore must be backed up — losing it ends updates.
- If Gradle cannot run in the environment (network/TCP restrictions), a
  manual packaging path must still pass zipalign, signature verification
  and badging (`aapt dump badging`) checks, and be labelled as such.

## CI

- GameCI or equivalent needs `UNITY_EMAIL`, `UNITY_PASSWORD`,
  `UNITY_LICENSE` (or serial) secrets added by the user in repo settings.
- Until secrets exist, keep the workflow `workflow_dispatch`-only.
- Cache `Library/` keyed by editor version and package manifest hash.

## Screenshot verification

- Capture from the running player at a fixed resolution; include one
  overview, one first-person/gameplay, one UI/menu shot per iteration.
- Level layout: top-down with roof hidden. Lighting: the darkest room and
  a plain wall lit by the flashlight (banding check). Mobile UI: portrait
  and landscape with touch controls visible.
