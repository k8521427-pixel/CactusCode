---
name: reverse-engineering
description: Reverse-engineer binaries, formats, protocols, APIs, repos and games, then rebuild cleanly.
when_to_use: 'Reverse-engineer a program, binary, format, protocol, API, repo or game; not ordinary bug fixes.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Reverse engineering

Take an unfamiliar artefact apart until its architecture, data and logic are
understood well enough to explain, interoperate with, or rebuild it as an
original implementation. The product is evidence: a written map of what the
thing is, how it behaves, and which parts were observed, inferred or guessed —
never a pile of decompiler output.

## Boundary and legality

- Work only on artefacts the user owns, may inspect, or that are openly
  licensed or publicly documented. Record the licence and what it permits
  (study, fork, redistribute, commercial use) before reusing anything.
- Rebuilding means a clean-room implementation of observed behaviour and
  interfaces. Do not copy proprietary code, assets, text, art, music or
  level data into the rebuild; reimplement logic, redraw assets, rewrite
  text. Open-source parts may be reused only under their licence, with
  notices preserved.
- Out of scope: bypassing DRM, licence checks, paywalls or anti-cheat;
  extracting credentials, keys or other people's data; building malware,
  cheats for live multiplayer, or tools to attack third parties. If a task
  needs one of these, stop and say so plainly.
- Unknown binaries are hostile until proven otherwise: analyse statically
  first, run only in an isolated VM/sandbox with no credentials and no
  network unless the task explicitly requires observing traffic the user
  owns.

## Prerequisites

- The artefact itself plus its provenance: where it came from, version,
  platform, licence. Hash it (SHA-256) before touching it and keep an
  untouched original; work on copies.
- Tools as needed, preferring what is already installed: `file`, `strings`,
  `xxd`, `objdump`/`readelf`/`nm`, Ghidra or IDA, radare2/rizin, jadx,
  ILSpy/dnSpy, Il2CppDumper, `7z`/`unzip`, Wireshark/tshark, mitmproxy,
  Kaitai Struct, ImHex, Python with construct/scapy. Never install from
  untrusted sources; a missing tool is reported, not fetched silently.

## Procedure

1. **Frame the question.** Write down what the user actually needs: how it
   works, a compatible reader/writer, a port, a fork, a clone. That decides
   depth — behaviour and interfaces usually matter, instruction-level detail
   rarely. Result: a one-paragraph goal and a list of unknowns.
2. **Triage without running it.** Identify type and container (`file`, magic
   bytes, archive listing), size, architecture, compiler/runtime fingerprints,
   embedded resources, strings, imports/exports, symbols, sections. For a
   repo: languages, entry points, build system, dependency graph, licence
   files. Result: an inventory table — component, format, size, role guess.
3. **Map the architecture.** From the inventory, sketch layers: UI, core
   logic, data/storage, network, plugins, update mechanism. Follow entry
   points and cross-references outward; name modules by what they do, not by
   decompiled symbol names. Result: a diagram or nested list a newcomer
   could navigate by.
4. **Recover data formats.** For each file format, save format, asset pack or
   wire protocol: collect several samples, diff them, find magic, header,
   lengths, offsets, checksums, compression and encryption, then write a
   parser and a round-trip test (parse → re-emit → byte-compare). Read
   `references/formats-and-protocols.md` for the method. Result: a format
   spec plus a working parser, with unknown fields marked unknown.
5. **Recover behaviour.** Static reading first: decompile/disassemble the
   functions on the path of the question, rename as understanding grows,
   trace data flow. Dynamic observation second, in the sandbox: run, log
   file/registry/network activity, breakpoint the interesting boundary,
   fuzz inputs at parsers. Read `references/binaries-and-games.md` for
   native, .NET/Java, Electron and Unity specifics. Result: each claimed
   behaviour tied to evidence — address, trace, capture or sample.
6. **Separate fact from inference.** Keep three columns in the notes:
   observed, inferred, guessed. A guess that later work depends on gets
   verified or stays labelled. Result: no silent certainty.
7. **Rebuild cleanly.** Implement from the spec and behaviour notes, not
   from decompiled code: own architecture, own names, own assets. Match
   interfaces and formats where compatibility is the goal; diverge where it
   is not. Read `references/rebuild-checklist.md` before writing the
   replacement. Result: an original implementation with licence notices for
   any legitimately reused open-source parts.
8. **Verify against the original.** Golden samples: same inputs into both,
   compare outputs, files, protocol bytes and edge cases (empty, huge,
   corrupt, boundary values). Result: a pass/fail table; failures become
   new unknowns, not shrugs.

## Pitfalls

- Decompiler output is a hypothesis. Optimised, obfuscated or packed code
  misleads; confirm with strings, xrefs, samples or a debugger before
  building on it.
- Packed/protected binaries: identify the packer and unpack in the sandbox
  only for artefacts the user may inspect; never defeat licence or DRM
  protection to do it.
- Version drift: formats and protocols change between releases. Pin every
  finding to the exact version and hash analysed.
- Timestamps, randomised IDs and checksums make naive byte-diffs noisy;
  normalise before concluding two outputs differ.
- A repo's README describes intent, not behaviour; trust code and tests,
  and check the licence file, not the badge.

## Verification

Done means: the goal from step 1 is answered in writing; architecture,
formats and behaviour are documented with evidence and confidence levels;
any parser round-trips its samples; any rebuild passes the golden-sample
comparison or the gaps are listed; licences and notices are respected and
recorded. Report partial work as partial, naming what remains unknown.

## Resources

- `references/binaries-and-games.md` — read for native binaries, .NET/Java,
  Electron apps and Unity/Minecraft games.
- `references/formats-and-protocols.md` — read for file formats, save data,
  asset packs and network protocols/APIs.
- `references/rebuild-checklist.md` — read before building a replacement,
  port, fork or compatible implementation.
