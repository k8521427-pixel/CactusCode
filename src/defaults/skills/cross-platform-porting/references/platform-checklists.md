# Platform checklists

## Windows

- [ ] Installer (per-user, no admin) and portable zip both offered
- [ ] Exe icon, version metadata, product name correct
- [ ] Works from paths with spaces and non-ASCII usernames
- [ ] User data in `%APPDATA%`; portable mode keeps data beside the exe
- [ ] Auto-update replaces files without touching user data
- [ ] Antivirus/SmartScreen reality stated (unsigned builds warn)

## Linux

- [ ] Portable tar.gz or AppImage; executable bit preserved end to end
- [ ] Bundled `.so` files found via rpath/`$ORIGIN`, not system luck
- [ ] X11 and Wayland both start; no D-Bus session does not crash
- [ ] Desktop entry, icon, file associations where relevant
- [ ] Case-sensitive paths audited; line endings LF in scripts
- [ ] GUI smoke test under Xvfb in CI

## Android

- [ ] Package id stable; versionCode increased; versionName matches release
- [ ] Adaptive icon; splash; safe-area insets; portrait/landscape decided
- [ ] Signing key backed up; debug vs release stated honestly
- [ ] Permissions minimal and explained; scoped storage respected
- [ ] Touch targets large, semi-transparent over gameplay, no hover-only UI
- [ ] APK/AAB size and minSdk reported; installs over the previous version

## Shared

- [ ] Same version number and changelog on every target
- [ ] Settings/saves migrate forward; corrupt config does not wipe data
- [ ] Update channel picks the right asset per platform token
- [ ] Each target smoke-tested or explicitly labelled untested
- [ ] Release assets and signing keys backed up outside git
