---
name: minecraft-dev
description: Make Minecraft mods, launchers and servers for Fabric, Forge and NeoForge.
when_to_use: 'Minecraft mod, launcher, server, skin or modpack; not playing or general Java help.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Minecraft development

Cover the whole stack the user actually ships: mods, a launcher, and servers.
Pin every artefact to an exact Minecraft version and loader — "latest" is not
a version, and mappings, APIs and metadata formats change between releases.

## Mods (Fabric / Forge / NeoForge)

- Choose the loader by the user's audience and existing projects; state the
  choice and its cost (Fabric: light, Yarn/Mojang mappings, Fabric API;
  Forge/NeoForge: heavier, different event/registry model). Never mix loader
  APIs in one codebase.
- Structure: mod metadata (`fabric.mod.json` / `mods.toml` /
  `neoforge.mods.toml`) with id, version, dependencies and entrypoints;
  registries for items/blocks/entities; data generation or hand-written
  JSON for models, blockstates, recipes, loot and lang files (ru + en).
- Assets follow vanilla conventions exactly: texture paths, model parents,
  item model types per version. A wrong path is a purple-black cube, not an
  error — verify by launching or by checking every referenced path exists.
- Build with the project's Gradle wrapper; if the sandbox blocks Gradle's
  daemon/network, say so and use a documented fallback (manual remap/jar
  assembly) while labelling the result untested in-game.
- Deliver the jar with name, version, loader, Minecraft version and install
  path (`mods/` folder), plus what was and was not run.

## Launchers

- A launcher is accounts + instances + downloads + launch: offline and
  Microsoft accounts, instance creation (Vanilla/Fabric/Forge/NeoForge/
  Quilt), modpack import (Modrinth/CurseForge/ATLauncher/FTB/TLauncher),
  Java runtime management, skins, server list with ping, auto-update.
- Auto-update is a contract: update source repo, asset naming per platform
  (`-setup.exe`, `-portable.zip`, `-portable.tar.gz`), version comparison,
  preserving user data, cleaning stale files, executable bits on Linux.
  Test the update path with a simulated old install, not just a fresh one.
- UI: follow the user's mockup literally (card size, art bleed, name plate,
  blur, buttons); no overlapping controls at any window size; original
  branding, not stock mascots, unless asked.
- Respect upstream licences (e.g. GPL for Prism Launcher forks): keep
  licence, notices and source availability; rename clearly so users do not
  confuse the fork with upstream.

## Servers

- Paper/Purpur/Fabric server jar pinned by version, `server.properties`
  explained in plain words, whitelist/op handling, backups before changes,
  plugins/mods matched to the exact server build.
- Hosting honesty: a home PC or cloud VM without a public address needs a
  tunnel (playit.gg, Porthole-style port forwarding) or a rented host; state
  uptime, RAM and restart caveats before promising "always online".
- Offline-mode servers and session workarounds are for the user's own
  friends/private use; do not help evade bans or abuse public servers.

## Verification

- Mod: game launches with the mod, item/block appears, recipe crafts, lang
  shows; or an explicit "compiled and jar-checked, not run in game".
- Launcher: fresh install creates an instance and launches; update from the
  previous release preserves instances and accounts.
- Server: a client connects, world loads, restart keeps data.
- Report versions, files, sizes and test level every time.
