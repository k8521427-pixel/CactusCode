# Binaries and games: where to look first

Static first, sandbox second. Hash the original, work on copies, pin every
finding to version + hash.

## Native binaries (PE / ELF / Mach-O)

- Triage: `file`, `readelf -h/-S/-l` or PE headers, sections and entropy
  (high entropy ≈ packed/compressed), imports/exports, TLS callbacks,
  resources, debug info (PDB path, DWARF, build-id), compiler fingerprints.
- Strings with offsets (`strings -t x`), then xref the interesting ones in
  Ghidra/IDA/rizin: error messages, URLs, file paths, format strings reveal
  subsystems faster than reading code linearly.
- Rename functions/variables as understanding grows; keep a symbol map file
  so a second session resumes instead of restarting.
- Dynamic (sandbox only): debugger breakpoints on API boundaries (file,
  network, crypto), API tracing, snapshot diffs of filesystem/registry.
  Never run an unknown binary on a machine with credentials.

## .NET, Java, Python, Electron, web

- .NET: ILSpy/dnSpyEx decompile to readable C#; check for obfuscators
  (renamed symbols, control-flow flattening) and embedded resources.
- Java/Kotlin: jar/apk is a zip; jadx or CFR for source, `javap` for
  bytecode truth. Minecraft mods: check loader (Fabric/Forge/NeoForge),
  mappings (Mojang/Yarn) and mixin targets before reading logic.
- Python: `.pyc` decompilers or PyInstaller archive extraction; version of
  the bytecode must match the decompiler.
- Electron: `app.asar` unpacks to JS/HTML; look for source maps, then the
  main/preload/renderer split and IPC channels — that is the architecture.
- Web apps: read the shipped JS bundles and source maps, observe the API
  the client calls; the server contract is the protocol (see
  formats-and-protocols.md).

## Unity games

- Mono builds: `Managed/*.dll` decompile like any .NET assembly;
  `Assembly-CSharp.dll` usually holds the game logic.
- IL2CPP builds: `GameAssembly.dll` + `global-metadata.dat` →
  Il2CppDumper recovers class/method names and offsets; then Ghidra with
  the generated script. Logic reading is slower; lean on names, strings
  and behaviour observation.
- Assets: AssetStudio/UABEA extract scenes, prefabs, textures, audio and
  TextAssets from `.assets`/bundles — for study and format recovery, not
  for copying into a rebuild.
- PlayerPrefs, save files and `StreamingAssets` often hold the data model
  in plain sight; check them before deep code reading.
- Rebuilding a Unity game cleanly: recreate mechanics, level layout ideas
  and feel with own code and assets; do not ship extracted scenes, models,
  textures or audio.

## Other engines and retro

- Godot: `.pck` extraction, GDScript bytecode decompile.
- Unreal: `.pak` listing, Blueprint bytecode is hard; prefer behaviour
  observation and data tables.
- ROMs/retro: emulator debugger, memory watchpoints, tile/sprite viewers;
  document memory maps as you go.

## Evidence discipline

Every claim gets a pointer: file + offset/address, sample name, capture, or
screenshot. "Probably does X" without a pointer stays in the guessed column
of the notes.
