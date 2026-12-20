# Team room protocol

## Parallel launch (parallel mode, lead → agent tool, all at once)

One spawn per worker, issued together in a single burst — never serially:

```json
{"action":"spawn","agent":"worker","tag":"team-<slug>",
 "model":"<worker's exact model>","provider":"<worker's provider>",
 "isolation":"worktree","cwd":"<project folder>",
 "prompt":"Zone: <files>\nTask: <one deliverable>\nContract: <...>\nDo not touch: <outside zone>\nChecks: <commands>\nReport: Done / Files / Checks / Open, short."}
```

`model`/`provider` pin the member's chosen model (duplicates are separate
spawns with separate tags). Drop `isolation` when the project is not git and
give disjoint file zones instead. Integrate finished work one worker at a
time (`{"action":"integrate","tag":"team-<slug>"}` or merge `team/<slug>`),
checks after each; heavy builds/tests stay serialized.

## Member brief (lead → worker, in the room; sequential mode)

```
@<Name> Zone: <folder/files or worktree path + branch team/<slug>>
Task: <one deliverable>
Contract: <interfaces/formats to code against, or "none">
Do not touch: <everything outside the zone>
Checks: <exact commands>
Report: Done / Files / Checks / Open, short.
```

## Worker report

```
Done: <one line>
Files: <paths changed>
Checks: <command → result>
Open: <decisions taken, risks, requests outside the zone; or "none">
```

## Worktree isolation (git project)

From the project folder, once per member (lead runs or assigns):

```sh
git worktree add ../<project>-<member> -b team/<member>
```

Member works only in `../<project>-<member>`. Lead integrates:

```sh
git merge team/<member>   # one branch at a time, checks after each
git worktree remove ../<project>-<member>
git branch -d team/<member>
```

Cleanup only after the user accepts the merged result. If a merge conflicts,
the member who owns the zone resolves it in their worktree; the lead does
not hand-merge two workers' code blind.

## No-git isolation

Zones are disjoint folder/file sets named in the room before work starts.
Shared files (entry point, config, lockfile) belong to the lead alone;
workers request changes to them in the room.

## Duplicate models

Two members on one model are two bots: give them distinct names
(`DeepSeek-1`, `DeepSeek-2`), distinct zones and distinct briefs. Never
address "DeepSeek" ambiguously — always the full member name, so the room
supervisor and `@mentions` stay unambiguous.

## Cost shape

Lead: few, expensive turns (plan, contracts, review, merge).
Workers: many, cheap turns (search, read, edit, check) inside small zones.
Reviewer: diffs only. If the split is right, most tokens are cheap-model
tokens and the expensive model never reads the whole tree.
