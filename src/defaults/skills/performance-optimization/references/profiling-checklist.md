# Profiling checklist by stack

## Unity / games

- Profiler: CPU main thread vs render thread, GC Alloc per frame, physics
  step, scripts sorted by self time. Frame Debugger for draw calls and
  overdraw. Memory Profiler for textures/meshes/leaked objects.
- Hotspots: per-frame scene scans, `GetComponent`/`Find*` in loops,
  Instantiate/Destroy churn (pool instead), thousands of rigidbodies or
  colliders (merge, sleep, cap, remove settled bodies from simulation),
  pixel lights and shadow casters, transparent overdraw, post effects.
- Destruction/voxel scenes: only recompute collapse/support near the edit,
  one merged ground collider, debris caps, frozen chunks leave physics but
  stay interactable.

## Web / Electron / desktop UI

- Performance panel: long tasks, layout thrash, paint area; React profiler
  for re-render storms; bundle size and startup path.
- Virtualise long lists, memoise rows, move heavy work off the UI thread,
  cache styles/themes instead of rebuilding per frame.

## Native / Rust / C++

- `perf record`/flame graph, allocation profiling, lock contention,
  syscall counts. Algorithmic complexity before micro-optimisation.

## Builds and CI

- Time each stage; check cache hit rate, parallelism vs available RAM
  (oversubscription swaps and slows everything), unneeded targets/symbols,
  network fetches that should be cached or vendored.

## Memory

- Growth over time beats absolute size: leak vs cache vs fragmentation.
  Measure after repeated cycles of the same action; a stable plateau is a
  cache, a staircase is a leak.

## Reporting template

Scenario, device, build type; before (FPS/frame ms, memory); top 3 costs
from the profile; changes made; after numbers on the identical scenario;
behaviour checks passed; what remains slow.
