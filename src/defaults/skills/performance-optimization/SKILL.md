---
name: performance-optimization
description: Find and fix lag and frame drops by profiling before optimizing, without breakage.
when_to_use: 'Lag, FPS drops, slow builds or memory growth; not new features or visual redesign.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Performance optimization

Measure first, change second, measure again. "It lags" is a symptom, not a
diagnosis: the fix that matters is the one the profile points at, and every
optimisation must prove it did not break behaviour.

## Procedure

1. **Reproduce and quantify.** Exact scene/action that lags, device, build
   type (debug/release), FPS or frame time, memory. A number before the fix
   is mandatory; without it there is no "faster".
2. **Profile, do not guess.** Unity Profiler/Frame Debugger, browser
   performance panel, `perf`, flame graphs, allocation tracking — whatever
   fits the stack. Separate CPU, GPU, GC/allocations, physics, I/O and
   network waits. Read `references/profiling-checklist.md` for per-stack
   hotspots.
3. **Rank by impact.** Fix the top cost first; micro-optimising cold code
   while a per-frame full-scene scan runs is wasted work. State the expected
   gain before changing anything.
4. **Change one thing at a time.** Algorithmic fixes before constants:
   spatial partitioning and locality (only simulate/search near the action),
   caching (materials, styles, lookups), pooling (debris, particles, UI
   rows), caps with graceful degradation (max rigidbodies/debris), fewer
   colliders, merged geometry, batched draw calls, lighter shadows.
5. **Verify behaviour is unchanged.** Same scenario, same result: gameplay,
   visuals (screenshot), physics outcomes, saved data. Run the test suite.
   An optimisation that changes feel or breaks interaction with fallen
   debris/old saves is a regression, not a win.
6. **Re-measure on the same scenario** and report before/after numbers,
   what was changed, and what remains slow.

## Common culprits

- Per-frame allocations and string building; LINQ/closures in hot loops;
  `FindObjectOfType`/scene scans per frame; uncached `GetComponent`.
- Physics: thousands of active rigidbodies/colliders, sleeping bodies never
  removed from simulation, one collider per voxel/tile instead of merged.
- Rendering: too many pixel lights, shadow casters, transparent overdraw,
  unbatched materials, full-screen post effects on mobile.
- UI: rebuilding layouts/styles every frame, huge lists without recycling.
- Builds/CI: cold caches, excessive parallelism thrashing limited RAM,
  unneeded platforms or symbols; parallelism is capped by memory, not cores.
- Hidden caps masquerading as lag: VSync, targetFrameRate, quality presets,
  battery savers — check settings before rewriting code.

## Rules

- Never trade correctness or the user's requested feel for FPS without
  asking; present the trade-off with numbers.
- Keep optimisations local and reversible; no rewrite-the-engine detours.
- Report partial results as partial: "60→95 FPS in the warehouse scene,
  explosion spikes remain" beats "lag fixed".
