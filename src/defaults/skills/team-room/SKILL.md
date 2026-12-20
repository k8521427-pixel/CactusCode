---
name: team-room
description: Run a shared room of several models (duplicates allowed) on one project without collisions, cheaply.
when_to_use: 'User wants several models/agents in one shared chat working on one project together, a model team, parallel workers, or asks how to split work between models to save tokens.'
dependencies:
  tools:
    - type: tool
      value: read
    - type: tool
      value: shell
---

# Team room: several models, one project

A team room is one shared chat where 2–6 members — each member is a bot with
its own model route — work on the same project. The same model may appear
twice or more (DeepSeek + DeepSeek, DeepSeek + Qwen): members are distinct
bots with distinct names, contexts and zones, even on one model.

In CactusCode: Agents pane → "+" → "New model team". Pick a model per member
(duplicates allowed), name the team, optionally give the project folder.
That creates one bot per member plus a group room with shared tool results
and raised turn limits. `@Name` / `/ask Name …` addresses one member directly.

## Two modes (chosen when the team is created)

- **Parallel (default)** — the room is the shared brief/report board and the
  work itself runs at the same time: after posting the split, the lead
  launches EVERY worker in one burst as a background agent (agent tool,
  action `spawn`, role `worker`), pinning `model` + `provider` to exactly
  the model the user picked for that member — duplicates included — with
  `isolation: "worktree"` on git projects and a per-member tag
  `team-<slug>`. Workers truly run simultaneously, each in its own zone.
  The lead collects reports as they land, integrates one at a time
  (`integrate` / merge), serializing only merges and heavy builds/tests.
  If a spawn fails, the lead says so in the room and falls back for that
  worker only to addressing it by `@name`; it never silently swaps models.
- **Sequential** — members speak and work in turns in the room under the
  supervisor. The lead addresses one worker at a time by `@name`, waits for
  its structured report, then addresses the next. Slower, but every step is
  visible in the chat and easy to steer.

The mode is baked into each member's standing instructions at creation;
to switch, create a new team with the other mode (bots/rooms are cheap).

## Roles: spend tokens where they pay

- **Lead (first member)** — the strongest model the user can afford. It only
  plans, splits, sets contracts, reviews and integrates. It does not do bulk
  searching, reading or routine edits itself.
- **Workers** — cheap/fast models (DeepSeek, Qwen, local). They search, read,
  implement their zone, run checks and report short. Duplicates of one cheap
  model are fine: two DeepSeeks on two zones beat one expensive model on both.
- **Reviewer** (optional, may be the lead) — reads diffs, not whole trees.

Never put every member on the expensive model "for quality": quality comes
from the lead's plan + review, volume comes from cheap workers.

## Isolation: members must not collide

Before any member edits code, the lead assigns zones and says them in the
room. Exactly one of these per project:

1. **Git worktree per member** (preferred when the project is a git repo):
   `git worktree add ../<project>-<member> -b team/<member>` from the project
   folder. A member edits only inside its own worktree and branch. The lead
   merges `team/<member>` branches one at a time, running checks after each.
2. **Disjoint file zones** (no git, or one shared tree): each member owns a
   named set of folders/files (e.g. "DeepSeek-1: src/ui/**, DeepSeek-2:
   src/api/**"). Nobody edits outside their zone; a needed change outside the
   zone is requested in the room, not made silently.

Shared contracts (interfaces, file formats, API shapes) are settled by the
lead **before** workers start, in one short room message. Workers code
against the contract, not against each other's unfinished work.

Serialize only: merges, heavy builds/tests (one at a time — machine and
tokens), and edits to the same file. Everything else runs in parallel zones.

## Token discipline inside the room

- Each member keeps its own context: it reads only its zone. Do not paste
  whole files or long logs into the room; post paths, line ranges, diffs
  summaries and verdicts.
- Worker reports are short and structured: **Done / Files / Checks / Open**.
  No narration, no re-quoting the task.
- The lead reads reports and diffs, not the workers' full transcripts.
- If a worker is stuck twice on the same point, the lead re-briefs with the
  missing fact or takes that slice itself — do not let a cheap model burn
  rounds guessing.
- Address one member with `@Name` for a narrow question instead of waking
  the whole room.

## Flow

1. User states the goal in the room (project folder, what "done" means).
2. Lead replies with the split: zones/worktrees, contracts, who does what,
   in which order merges happen.
3. Parallel mode: lead spawns all workers at once (pinned models, worktree
   isolation) and they implement simultaneously. Sequential mode: lead
   briefs one worker at a time in the room. Either way workers run their
   checks and report structured.
4. Lead reviews each branch/zone, merges one at a time, runs the full check,
   reports to the user: what landed, what is open, what it cost in effort.
5. Worktrees/branches are cleaned up only after the user accepts the result.

See `references/protocol.md` for the exact brief/report templates and the
worktree commands.
