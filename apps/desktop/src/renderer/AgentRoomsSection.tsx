// The Agents pane's group rooms: their rows under the contacts (same row look:
// a tiled face, name, last speaker and line, time, unread), the pane's "+"
// menu (new agent / new room) and the new-room dialog.
import { Check, Plus, Users } from 'lucide-react';
import { type FormEvent, useId, useMemo, useRef, useState } from 'react';
import {
  ROOM_MAX_MEMBERS,
  ROOM_MIN_MEMBERS,
} from '../shared/core-src/runtime/agent/orchestrator/session/agent-room.mjs';
import type { DesktopModelSelection, DesktopSessionSummary } from '../shared/contract';
import { BOT_AGENT_KIND } from '../shared/core-src/runtime/shared/agent-route-config.mjs';
import { NEW_AGENT_AVATAR } from './agent-avatar';
import { ModelRouteEditor } from './ModelRouteEditor';
import { customProviderDisplayNames, filterConfiguredModels } from './model-catalog';
import { normalizeModelOptions } from './provider-display';
import { useSidebarCapabilityRunner } from './use-sidebar-capability-runner';
import { useSidebarReferences, WORKFLOW_REFERENCE_KEYS } from './sidebar-reference-cache';
import { agentChatTimeLabel } from './agent-chat-summary';
import { RoomAvatar, RoomMemberFace, type RoomMemberLabel, useRoomContacts } from './agent-room-parts';
import { type AgentRoomRowModel, agentRoomRows, roomRowLabel } from './agent-rooms-model';
import { showDesktopToast } from './desktop-toasts';
import { ErrorNotice, errorMessageText } from './ErrorNotice';
import { t } from './i18n';
import { ProgressSpinner } from './ProgressSpinner';
import { agentRoomMenuItems } from './agent-profile-actions';
import { ScmContextMenu, type ScmContextMenuState, contextMenuRowProps } from './ScmContextMenu';
import { SidebarDialogLayer } from './sidebar-dialog';
import { DialogCloseGlyphs } from './ui/primitives';

type OpenSession = (sessionId: string, title: string, ownerSessionId: string) => void;

function RoomRow({
  row,
  members,
  selected,
  onOpen,
  onOpenMenu,
}: {
  row: AgentRoomRowModel;
  members: RoomMemberLabel[];
  selected: boolean;
  onOpen(): void;
  onOpenMenu(menu: ScmContextMenuState): void;
}) {
  const describedBy = useId();
  const { indicator } = row;
  return (
    <li
      className={`agent-chat-row${selected ? ' selected' : ''}`}
      data-kind="contact"
      data-agent-room={row.room.id}
      {...contextMenuRowProps((point) =>
        onOpenMenu({
          label: t('Actions for {{title}}', { title: row.name }),
          ...point,
          items: agentRoomMenuItems(row.room),
        })
      )}
    >
      <button
        type="button"
        className="agent-chat-row-main"
        aria-current={selected ? 'page' : undefined}
        aria-haspopup="menu"
        aria-label={roomRowLabel(row.name, row.room.members.length)}
        aria-describedby={`${describedBy}-preview`}
        onClick={onOpen}
      >
        <span className="agent-chat-avatar">
          <RoomAvatar members={members} />
        </span>
        <span className="agent-chat-body agent-contact-body">
          <b className="agent-chat-title agent-room-title">
            <span className="agent-room-name">{row.name}</span>
            {/* The member count beside the name, as a messenger's group row; a long name ellipsizes before it. */}
            <span className="agent-room-member-count">
              <span aria-hidden="true">{row.room.members.length}</span>
            </span>
          </b>
          <span id={`${describedBy}-preview`} className="agent-chat-preview">
            {indicator?.kind === 'running' ? (
              t('Members are speaking')
            ) : (
              <>
                {row.speaker && <span className="agent-room-speaker">{row.speaker} </span>}
                {row.preview}
              </>
            )}
          </span>
          {(row.at > 0 || indicator) && (
            <span
              className="agent-contact-aside"
              data-has-status={indicator ? 'true' : undefined}
              data-unread={row.unread ? 'true' : undefined}
            >
              {row.at > 0 && <time className="agent-chat-time">{agentChatTimeLabel(row.at)}</time>}
              {indicator?.kind === 'running' && (
                <span className="agent-chat-status" data-kind="running">
                  <ProgressSpinner size={14} aria-hidden="true" />
                  <span className="sr-only">{t('Working')}</span>
                </span>
              )}
              {indicator?.kind === 'unread' && (
                <span className="agent-chat-status" data-kind="unread">
                  <span className="sr-only">{t('Unread')} </span>
                  {indicator.count > 99 ? '99+' : indicator.count}
                </span>
              )}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/** The room rows the pane shows (its search applied), and the member labeller.
 *  The pane reads them to know whether the section is empty. */
export function useAgentRoomRows(
  sessions: readonly DesktopSessionSummary[],
  needle = '',
  unreadSessionIds?: ReadonlySet<string>
) {
  const { label } = useRoomContacts();
  const rows = useMemo(
    () =>
      agentRoomRows(sessions, label, unreadSessionIds).filter(
        (row) => !needle || `${row.name}\n${row.preview}`.toLowerCase().includes(needle)
      ),
    [label, needle, sessions, unreadSessionIds]
  );
  return { rows, label };
}

/** The room rows, with a hairline above when the pane says something precedes
 *  them; nothing without rooms. */
export function AgentRoomsSection({
  rows,
  label,
  divider = true,
  selectedSessionId = '',
  onOpenSession,
}: {
  rows: ReturnType<typeof useAgentRoomRows>['rows'];
  label: ReturnType<typeof useAgentRoomRows>['label'];
  /** A hairline above (the pane decides: something visible precedes). */
  divider?: boolean;
  selectedSessionId?: string;
  onOpenSession?: OpenSession;
}) {
  const [menu, setMenu] = useState<ScmContextMenuState | null>(null);
  if (!rows.length) return null;
  return (
    <>
      {divider && <hr className="agent-chat-divider agent-room-section-divider" aria-label={t('Group rooms')} />}
      <ul className="agent-contact-list" aria-label={t('Group rooms')}>
        {rows.map((row) => (
          <RoomRow
            key={row.sessionId}
            row={row}
            members={row.room.members.map(label)}
            selected={row.sessionId === selectedSessionId}
            onOpen={() => onOpenSession?.(row.sessionId, row.name, row.sessionId)}
            onOpenMenu={setMenu}
          />
        ))}
      </ul>
      <ScmContextMenu state={menu} onClose={() => setMenu(null)} />
    </>
  );
}

/** "새 대화방": a name and two to six members from the contacts (Mixy too). */
function NewRoomDialog({ onClose, onCreated }: { onClose(): void; onCreated?: OpenSession }) {
  const titleId = useId();
  const { contacts, label } = useRoomContacts();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = name.trim().length > 0 && picked.length >= ROOM_MIN_MEMBERS && picked.length <= ROOM_MAX_MEMBERS;
  // A contact's line is its job description; the empty-thread placeholder says nothing here.
  const noMessages = t('No messages yet');
  const toggle = (id: string) =>
    setPicked((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const created = (await window.cactuscodeDesktop?.agentRoomAction?.('create', [
        { name: name.trim(), members: picked },
      ])) as { sessionId?: string } | undefined;
      onClose();
      if (created?.sessionId) onCreated?.(created.sessionId, name.trim(), created.sessionId);
    } catch (reason) {
      setError(errorMessageText(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SidebarDialogLayer onClose={onClose}>
      <section
        className="schedules-dialog agent-create-dialog agent-room-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header>
          <h2 id={titleId}>{t('New group room')}</h2>
          <div className="schedules-dialog-header-actions">
            <button type="button" aria-label={t('Close')} onClick={onClose}>
              <DialogCloseGlyphs />
            </button>
          </div>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <div className="agent-create-body">
            <div className="agent-room-dialog-hero">
              {picked.length >= ROOM_MIN_MEMBERS ? (
                <RoomAvatar members={picked.map(label)} />
              ) : (
                <span className="agent-room-tile-empty" aria-hidden="true" />
              )}
              <input
                className="agent-create-name"
                name="room-name"
                value={name}
                placeholder={t('Room name')}
                aria-label={t('Room name')}
                // biome-ignore lint/a11y/noAutofocus: the name is the dialog's first field
                autoFocus
                maxLength={80}
                disabled={busy}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </div>
            <section className="agent-create-section">
              <div className="agent-create-field agent-room-invite">
                <span>
                  {t('Invite bots')} · {t('{{count}} selected', { count: picked.length })}
                </span>
                <div className="agent-room-picks">
                  {contacts.map((contact) => {
                    const on = picked.includes(contact.agentId);
                    return (
                      <button
                        key={contact.agentId}
                        type="button"
                        className="agent-room-pick"
                        aria-pressed={on}
                        disabled={busy || (!on && picked.length >= ROOM_MAX_MEMBERS)}
                        onClick={() => toggle(contact.agentId)}
                      >
                        <span className="agent-room-check" aria-hidden="true">
                          {on && <Check size={12} strokeWidth={3} />}
                        </span>
                        <RoomMemberFace member={label(contact.agentId)} />
                        <span>
                          <b>{contact.name}</b>
                          {contact.preview && contact.preview !== noMessages && <small>{contact.preview}</small>}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <small className="agent-room-dialog-tip">
                  {t('{{min}} to {{max}} members; the room face shows the first four.', {
                    min: ROOM_MIN_MEMBERS,
                    max: ROOM_MAX_MEMBERS,
                  })}
                </small>
              </div>
            </section>
          </div>
          <footer>
            {error && <ErrorNotice error={error} />}
            <button type="button" className="secondary" disabled={busy} onClick={onClose}>
              {t('Cancel')}
            </button>
            <button type="submit" disabled={busy || !ready}>
              {t('Create')}
            </button>
          </footer>
        </form>
      </section>
    </SidebarDialogLayer>
  );
}

/** One team member being composed: a name and its own model route. The same
 *  model may be picked for several members — each becomes its own bot. */
type TeamMemberDraft = { name: string; route: DesktopModelSelection };

function teamMemberSlug(name: string, index: number): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `member-${index + 1}`;
}

/** How a team works: "parallel" — the lead launches every worker at once as
 *  a background agent pinned to that member's model; "sequential" — members
 *  take turns in the room under the supervisor, as plain rooms do. */
type TeamMode = 'parallel' | 'sequential';

/** The standing instructions every team member is created with: role, mode,
 *  zone isolation and the short-report protocol (the team-room skill). */
function teamMemberBody(
  name: string,
  index: number,
  teamName: string,
  project: string,
  mode: TeamMode,
  roster: TeamMemberDraft[]
): string {
  const lead = index === 0;
  const slug = teamMemberSlug(name, index);
  const workers = roster.slice(1);
  const rosterText = roster
    .map((member, i) => `- ${member.name.trim()} (${i === 0 ? 'lead' : 'worker'}): provider "${member.route.provider}", model "${member.route.model}"`)
    .join('\n');
  const parallelLead = [
    'MODE: PARALLEL. The room chat is the shared brief/report board; the actual work runs in parallel background agents, not in room turns.',
    'On a goal: post the split first (zones, contracts, merge order), then launch ALL workers AT ONCE in one burst with the agent tool — never one after another waiting for each. For every worker: action "spawn", agent "worker", tag "team-' + 'PLACEHOLDER' + '", model and provider pinned exactly as in the roster below (the user chose those models, duplicates included), isolation "worktree" when the project is a git repo, cwd the project folder otherwise, prompt = that worker\'s zone brief (goal, zone, contracts, done-when, report format Done / Files / Checks / Open).',
    'While workers run, do not duplicate their work and do not poll in a loop; collect their reports as they land, integrate one at a time (agent action "integrate" for worktree copies, or merge team/<member> branches), run checks after each integration, and post the summary in the room. Serialize only merges and heavy builds/tests.',
    'If a spawn fails (model unknown, no worktree), say so in the room and fall back for that worker only: address it by @name in the room. Never silently swap a worker\'s model.',
  ];
  return [
    `# ${name} — ${lead ? 'lead' : 'worker'} of team "${teamName}" (${mode} mode)`,
    '',
    project ? `Project folder: ${project}` : 'The user names the project folder in the room.',
    '',
    'Team roster (exact models the user picked):',
    rosterText,
    '',
    lead
      ? [
          'You are the lead: plan, split the work into disjoint zones, settle shared contracts first, review and integrate. Do not do bulk searching, reading or routine edits yourself — delegate them to the workers.',
          ...(mode === 'parallel'
            ? parallelLead.map((line) => line.replace('team-PLACEHOLDER', 'team-<member-slug>'))
            : [
                'MODE: SEQUENTIAL. Members speak and work in turns in this room under the supervisor. Address one worker at a time by @name with its zone brief, wait for its structured report, then address the next. Review and integrate after each worker reports.',
              ]),
          'Isolation: one git worktree per member when the project is a git repo, otherwise disjoint file zones named in the room. Merge one branch at a time, run checks after each merge, clean up only after the user accepts.',
          'Read worker reports and diffs, not their full transcripts. Keep your own turns few and decisive.',
        ].join('\n')
      : [
          `You are a worker. Work only inside your assigned zone: your worktree/branch team/${slug} when the project is a git repo, otherwise the files the lead named for you. Never edit outside your zone; request such changes in the room instead.`,
          mode === 'parallel'
            ? 'MODE: PARALLEL. Your zone work is normally launched by the lead as a background agent pinned to your model; in this room you confirm the brief, answer narrow questions and post your structured report. Do not redo work the lead already launched for your zone.'
            : 'MODE: SEQUENTIAL. You work when the lead addresses you by @name in this room; finish your zone and report before the next worker starts.',
          'Read only your zone. Code against the contracts the lead settled, not against other members\' unfinished work.',
          'Report short and structured: Done / Files / Checks / Open. No narration, no whole files or long logs in the room — paths, line ranges, verdicts.',
        ].join('\n'),
    '',
    'Address members by their full name (@Name); several members may share one model and are still distinct teammates. Serialize heavy builds/tests (one at a time). Answer in the user\'s language.',
  ].join('\n');
}

/** "Команда моделей": pick 2–6 models (duplicates allowed) and get one shared
 *  room where each model is its own bot with a team role and zone rules. */
function NewTeamDialog({ onClose, onCreated }: { onClose(): void; onCreated?: OpenSession }) {
  const titleId = useId();
  const api = window.cactuscodeDesktop;
  const { values, completeMutation } = useSidebarReferences(api, WORKFLOW_REFERENCE_KEYS, true);
  const models = useMemo(
    () => filterConfiguredModels(normalizeModelOptions(values.quickProviderModels), values.providerSetup),
    [values.quickProviderModels, values.providerSetup]
  );
  const providerNames = useMemo(() => customProviderDisplayNames(values.providerSetup), [values.providerSetup]);
  const { run } = useSidebarCapabilityRunner({ api, completeMutation, toastScope: 'workflow' });
  const [name, setName] = useState('');
  const [project, setProject] = useState('');
  const [mode, setMode] = useState<TeamMode>('parallel');
  const [members, setMembers] = useState<TeamMemberDraft[]>([
    { name: '', route: { provider: '', model: '' } },
    { name: '', route: { provider: '', model: '' } },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready =
    name.trim().length > 0 &&
    members.length >= ROOM_MIN_MEMBERS &&
    members.length <= ROOM_MAX_MEMBERS &&
    members.every((member) => member.name.trim() && member.route.provider && member.route.model) &&
    new Set(members.map((member) => member.name.trim().toLowerCase())).size === members.length;
  const patchMember = (index: number, patch: Partial<TeamMemberDraft>) =>
    setMembers((current) => current.map((member, i) => (i === index ? { ...member, ...patch } : member)));
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const ids: string[] = [];
      for (const [index, member] of members.entries()) {
        const saved = (await run('saveAgentDefinition', [
          {
            name: member.name.trim(),
            description:
              index === 0
                ? t('Team lead: plans, splits zones, reviews and merges.')
                : t('Team worker: implements its own zone and reports short.'),
            avatar: NEW_AGENT_AVATAR,
            route: member.route,
            kind: BOT_AGENT_KIND,
            body: teamMemberBody(member.name.trim(), index, name.trim(), project.trim(), mode, members),
          },
        ])) as { id?: string } | undefined;
        if (!saved?.id) throw new Error(t("Couldn't save the agent."));
        ids.push(saved.id);
      }
      const created = (await api?.agentRoomAction?.('create', [
        { name: name.trim(), members: ids, maxRounds: 10, maxMessages: 30, shareTools: true },
      ])) as { sessionId?: string } | undefined;
      onClose();
      if (created?.sessionId) onCreated?.(created.sessionId, name.trim(), created.sessionId);
    } catch (reason) {
      setError(errorMessageText(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SidebarDialogLayer onClose={onClose}>
      <section
        className="schedules-dialog agent-create-dialog agent-room-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header>
          <h2 id={titleId}>{t('New model team')}</h2>
          <div className="schedules-dialog-header-actions">
            <button type="button" aria-label={t('Close')} onClick={onClose}>
              <DialogCloseGlyphs />
            </button>
          </div>
        </header>
        <form onSubmit={(event) => void submit(event)}>
          <div className="agent-create-body">
            <div className="agent-room-dialog-hero">
              <span className="agent-room-tile-empty" aria-hidden="true" />
              <input
                className="agent-create-name"
                name="team-name"
                value={name}
                placeholder={t('Team name')}
                aria-label={t('Team name')}
                autoFocus
                maxLength={80}
                disabled={busy}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </div>
            <section className="agent-create-section">
              <label className="agent-create-field">
                <span>{t('Project folder (optional)')}</span>
                <input
                  name="team-project"
                  value={project}
                  placeholder={t('Path to the project folder')}
                  disabled={busy}
                  onChange={(event) => setProject(event.currentTarget.value)}
                />
              </label>
              <div className="agent-create-field">
                <span>{t('Team mode')}</span>
                <div className="agent-room-pick" role="radiogroup" aria-label={t('Team mode')}>
                  <label>
                    <input
                      type="radio"
                      name="team-mode"
                      value="parallel"
                      checked={mode === 'parallel'}
                      disabled={busy}
                      onChange={() => setMode('parallel')}
                    />{' '}
                    {t('Parallel — workers run at the same time')}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="team-mode"
                      value="sequential"
                      checked={mode === 'sequential'}
                      disabled={busy}
                      onChange={() => setMode('sequential')}
                    />{' '}
                    {t('Sequential — one at a time in the chat')}
                  </label>
                </div>
                <small className="agent-room-dialog-tip">
                  {mode === 'parallel'
                    ? t('The lead launches every worker at once on its own model and zone; this chat collects briefs and reports.')
                    : t('Members take turns in this chat under the supervisor; the lead addresses one worker at a time.')}
                </small>
              </div>
              <div className="agent-create-field agent-room-invite">
                <span>
                  {t('Members and their models')} · {t('{{count}} selected', { count: members.length })}
                </span>
                {members.map((member, index) => (
                  <div key={index} className="agent-room-pick">
                    <input
                      name={`team-member-${index}`}
                      value={member.name}
                      placeholder={index === 0 ? t('Lead name') : t('Member name')}
                      aria-label={index === 0 ? t('Lead name') : t('Member name')}
                      maxLength={80}
                      disabled={busy}
                      onChange={(event) => patchMember(index, { name: event.currentTarget.value })}
                    />
                    <ModelRouteEditor
                      ariaLabel={t('Model')}
                      models={models}
                      providerNames={providerNames}
                      value={member.route}
                      onChange={(route) => patchMember(index, { route })}
                    />
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || members.length <= ROOM_MIN_MEMBERS}
                      onClick={() => setMembers((current) => current.filter((_, i) => i !== index))}
                    >
                      {t('Remove')}
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || members.length >= ROOM_MAX_MEMBERS}
                  onClick={() =>
                    setMembers((current) => [...current, { name: '', route: { provider: '', model: '' } }])
                  }
                >
                  {t('Add member')}
                </button>
                <small className="agent-room-dialog-tip">
                  {t(
                    'The first member leads: plans, splits zones, reviews and merges. The same model may be picked twice — each member is its own bot with its own zone. Cheap models on routine work, a strong one only for the lead.'
                  )}
                </small>
              </div>
            </section>
          </div>
          <footer>
            {error && <ErrorNotice error={error} />}
            <button type="button" className="secondary" disabled={busy} onClick={onClose}>
              {t('Cancel')}
            </button>
            <button type="submit" disabled={busy || !ready}>
              {t('Create')}
            </button>
          </footer>
        </form>
      </section>
    </SidebarDialogLayer>
  );
}

/** The pane header's "+": a small menu, new agent or new group room. */
export function AgentPaneAddMenu({ onNewAgent, onOpenSession }: { onNewAgent(): void; onOpenSession?: OpenSession }) {
  const button = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<ScmContextMenuState | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const label = t('New bot or group room');
  return (
    <>
      <button
        ref={button}
        type="button"
        className="session-panel-action"
        aria-label={label}
        data-tooltip={label}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={() => {
          const rect = button.current?.getBoundingClientRect();
          setMenu({
            label,
            x: rect?.right ?? 0,
            y: rect?.bottom ?? 0,
            alignEnd: true,
            flipY: rect?.top,
            items: [
              { id: 'new-agent', label: t('New bot'), onSelect: onNewAgent },
              { id: 'new-room', label: t('New group room'), onSelect: () => setCreatingRoom(true) },
              { id: 'new-team', label: t('New model team'), onSelect: () => setCreatingTeam(true) },
            ],
          });
        }}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
      <ScmContextMenu state={menu} onClose={() => setMenu(null)} anchorRef={button} />
      {creatingRoom && (
        <NewRoomDialog
          onClose={() => setCreatingRoom(false)}
          onCreated={(sessionId, title, owner) => {
            showDesktopToast(t('Created the room "{{name}}".', { name: title }), 'success');
            onOpenSession?.(sessionId, title, owner);
          }}
        />
      )}
      {creatingTeam && (
        <NewTeamDialog
          onClose={() => setCreatingTeam(false)}
          onCreated={(sessionId, title, owner) => {
            showDesktopToast(t('Created the room "{{name}}".', { name: title }), 'success');
            onOpenSession?.(sessionId, title, owner);
          }}
        />
      )}
    </>
  );
}

/** Sessions panel entry point: a visible button that opens the same
 *  model-team dialog as the Agents pane "+" menu. */
export function SessionsTeamButton({ onOpenSession }: { onOpenSession?: OpenSession }) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <button type="button" className="sessions-team-create" onClick={() => setCreating(true)}>
        <Users size={16} aria-hidden="true" />
        <span>{t('Create agent team')}</span>
        <Plus size={14} aria-hidden="true" />
      </button>
      {creating && (
        <NewTeamDialog
          onClose={() => setCreating(false)}
          onCreated={(sessionId, title, owner) => {
            showDesktopToast(t('Created the room "{{name}}".', { name: title }), 'success');
            onOpenSession?.(sessionId, title, owner);
          }}
        />
      )}
    </>
  );
}
