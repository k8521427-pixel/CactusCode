import { DESKTOP_OFFLINE_CLOSE } from '../../../relay/lib/relay-close-codes.mjs';

type RemoteConnectionState = 'connecting' | 'syncing' | 'connected' | 'reconnecting';

/** Dispatched on window once the remote shim (re)connects and has synced. */
export const REMOTE_CONNECTION_READY_EVENT = 'cactuscode:remote-connection-ready';
const REMOTE_CONNECTION_STATE_EVENT = 'cactuscode:remote-connection-state';
const REMOTE_CONNECTION_INTERRUPTED_CODE = 'CACTUSCODE_REMOTE_CONNECTION_INTERRUPTED';

/** Manual retry from the connection chip. The shim reconnects on it exactly as
 *  it does on a foreground wake, so a user never has to wait out the backoff. */
export const REMOTE_WAKE_EVENT = 'cactuscode:remote-wake';

/** The relay's close for a paired browser whose PC has no live leg — at
 *  connect, or after a parked browser outlived the PC's absence. Transient:
 *  it never touches the stored pairing (remote-pairing-recovery.ts). */
export const REMOTE_DESKTOP_OFFLINE_CLOSE = DESKTOP_OFFLINE_CLOSE;

type RemoteConnectionPhase =
  | 'approval'
  | 'registration'
  | 'websocket'
  | 'encryption'
  | 'sync'
  | 'connected'
  | 'background';
export type RemoteConnectionIssue =
  | 'registration-failed'
  | 'websocket-timeout'
  | 'websocket-error'
  | 'websocket-closed'
  | 'encryption-timeout'
  | 'frame-failed'
  | 'sync-failed'
  | 'state-gap'
  | 'sessions-gap'
  | 'agents-gap'
  | 'transcript-gap'
  | 'heartbeat-timeout';

// Connection diagnostics recorded on <html> data attributes for inspection;
// never shown on screen. Never copy arbitrary error messages, URLs, close
// reasons, credentials, or transcript data into them.
const DIAGNOSTIC_ERROR_NAMES = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'OperationError',
  'InvalidStateError',
  'NotSupportedError',
  'DataError',
  'AbortError',
  'TimeoutError',
  'NetworkError',
  'RemoteConnectionInterruptedError',
]);
const DIAGNOSTIC_ERROR_MESSAGES = new Set([
  'View synchronization request is invalid.',
  'View synchronization is unavailable.',
  'Remote view was replaced during synchronization.',
  'Invalid view baseline.',
  'Invalid view baseline key.',
  'Invalid view baseline frame.',
  'View baseline is no longer available.',
  'Unexpected view baseline event.',
  'Relay encryption handshake was not established.',
  'Relay sent data before encryption was ready.',
  'Duplicate relay encryption challenge.',
  'Expected an encrypted relay frame.',
  'Rejected replayed relay frame.',
  'Invalid relay frame nonce.',
]);

// What one wait (a cold boot or a foreground wake) spent its time on, reported
// once to the desktop log when that wait ends in a transcript frame. Marks are
// fixed tokens only: phase, state and issue names, never error text.
const TIMELINE_MARK_LIMIT = 48;
let timeline: { cause: string; startedAt: number; marks: string[] } | null = null;

export function beginRemoteConnectionTimeline(cause: 'boot' | 'wake'): void {
  // A boot counts from navigation start, so bundle load is part of the wait.
  timeline = { cause, startedAt: cause === 'boot' ? 0 : performance.now(), marks: [] };
}

function markRemoteConnectionTimeline(label: string): void {
  if (!timeline || timeline.marks.length >= TIMELINE_MARK_LIMIT) return;
  timeline.marks.push(`${label}@${Math.round(performance.now() - timeline.startedAt)}`);
}

/** The pending wait's marks ending in `transcript@ms` (a transcript frame
 * ended it) or `resumed@ms` (a resumed sync left nothing to resend), or ''
 * when none. */
export function takeRemoteConnectionTimeline(end: 'transcript' | 'resumed' = 'transcript'): string {
  if (!timeline) return '';
  const { cause, startedAt, marks } = timeline;
  timeline = null;
  return [`cause=${cause}`, ...marks, `${end}@${Math.round(performance.now() - startedAt)}`].join(' ');
}

export function setRemoteConnectionPhase(phase: RemoteConnectionPhase): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const data = document.documentElement.dataset;
  if (data.cactuscodeRemotePhase === phase) return;
  markRemoteConnectionTimeline(`phase=${phase}`);
  data.cactuscodeRemotePhase = phase;
  // Synchronizing with the PC is proof it answered.
  if (phase === 'sync' || phase === 'connected') delete data.cactuscodeRemoteDesktop;
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

function diagnosticDetail(error: unknown): string {
  if (error === undefined) return '';
  const failure = error as { name?: unknown; message?: unknown } | null;
  const message = failure?.message;
  if (typeof message === 'string' && DIAGNOSTIC_ERROR_MESSAGES.has(message)) return message;
  const name = failure?.name;
  if (typeof name === 'string' && DIAGNOSTIC_ERROR_NAMES.has(name)) return name;
  return 'Error';
}

export function reportRemoteConnectionIssue(issue: RemoteConnectionIssue, error?: unknown, code?: number): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const detail = diagnosticDetail(error);
  markRemoteConnectionTimeline(`issue=${issue}${Number.isInteger(code) ? `:${code}` : ''}`);
  const data = document.documentElement.dataset;
  // The latest failure is the one that names the cause: only the relay's own
  // "PC offline" close says the PC is unreachable, and any other failure after
  // it means that is no longer known.
  if (issue === 'websocket-closed' && code === REMOTE_DESKTOP_OFFLINE_CLOSE) data.cactuscodeRemoteDesktop = 'offline';
  else delete data.cactuscodeRemoteDesktop;
  // Held until the state moves on: the retries of a failing sync keep the
  // state at 'syncing', and a new connection or a completed sync clears it.
  if (issue === 'sync-failed') data.cactuscodeRemoteSync = 'failed';
  data.cactuscodeRemoteError = [
    data.cactuscodeRemotePhase || 'approval',
    issue,
    ...(Number.isInteger(code) ? [`code=${code}`] : []),
    ...(detail ? [detail] : []),
  ].join(' / ');
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

export function remoteConnectionInterruptedError(): Error & { code: string } {
  const error = new Error('') as Error & { code: string };
  error.name = 'RemoteConnectionInterruptedError';
  error.code = REMOTE_CONNECTION_INTERRUPTED_CODE;
  return error;
}

export function isRemoteConnectionInterruptedError(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === REMOTE_CONNECTION_INTERRUPTED_CODE;
}

export function shouldRunRemoteHeartbeat(visibilityState: DocumentVisibilityState): boolean {
  return visibilityState === 'visible';
}

function isRemoteConnectionState(value: unknown): value is RemoteConnectionState {
  return value === 'connecting' || value === 'syncing' || value === 'connected' || value === 'reconnecting';
}

export function currentRemoteConnectionState(): RemoteConnectionState | null {
  if (typeof document === 'undefined') return null;
  const value = document.documentElement.dataset.cactuscodeRemoteConnection;
  return isRemoteConnectionState(value) ? value : null;
}

export function setRemoteConnectionState(state: RemoteConnectionState): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (currentRemoteConnectionState() === state) return;
  markRemoteConnectionTimeline(`state=${state}`);
  document.documentElement.dataset.cactuscodeRemoteConnection = state;
  delete document.documentElement.dataset.cactuscodeRemoteSync;
  if (state === 'connected') delete document.documentElement.dataset.cactuscodeRemoteDesktop;
  if (state === 'connected' && document.documentElement.dataset.cactuscodeRemotePhase) {
    document.documentElement.dataset.cactuscodeRemotePhase = 'connected';
    delete document.documentElement.dataset.cactuscodeRemoteError;
  }
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

export function clearRemoteConnectionState(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (currentRemoteConnectionState() === null && !document.documentElement.dataset.cactuscodeRemotePhase) return;
  delete document.documentElement.dataset.cactuscodeRemoteConnection;
  delete document.documentElement.dataset.cactuscodeRemotePhase;
  delete document.documentElement.dataset.cactuscodeRemoteError;
  delete document.documentElement.dataset.cactuscodeRemoteDesktop;
  delete document.documentElement.dataset.cactuscodeRemoteSync;
  delete document.documentElement.dataset.cactuscodeRemoteRedialAt;
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

/** When the shim's next dial leaves (epoch ms) while it waits out a backoff, or null once a dial is under way; the
 *  connection line counts down to it. */
export function setRemoteRedialAt(at: number | null): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const data = document.documentElement.dataset;
  const next = at === null ? undefined : String(Math.round(at));
  if (data.cactuscodeRemoteRedialAt === next) return;
  if (next === undefined) delete data.cactuscodeRemoteRedialAt;
  else data.cactuscodeRemoteRedialAt = next;
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

export function remoteRedialAt(): number | null {
  if (typeof document === 'undefined') return null;
  const at = Number(document.documentElement.dataset.cactuscodeRemoteRedialAt);
  return at > 0 ? at : null;
}

/** Why a boot had to go through approval, recorded on the boot timeline:
 *  no stored credential, no stored E2EE key, or a surface that may not hold one. */
export function markRemoteApprovalReason(reason: 'no-token' | 'no-key' | 'not-installed'): void {
  markRemoteConnectionTimeline(`approval=${reason}`);
}

/** Whether the link to the PC is down — the only thing the calm "Connecting…"
 *  indicator counts toward. Every redial ('connecting', 'reconnecting') is;
 *  a view sync on a socket that is up is not — the transcript on screen stays
 *  readable — until that sync has failed. A cold boot has nothing on screen
 *  yet, so its sync counts too. */
export function isRemoteConnectionOutage(boot: boolean): boolean {
  const state = currentRemoteConnectionState();
  if (state === 'reconnecting' || state === 'connecting') return true;
  if (state === 'syncing') return boot || document.documentElement.dataset.cactuscodeRemoteSync === 'failed';
  return false;
}

/** The relay's latest answer was that the PC has no live leg (a parked notice or its 4002 close). */
export function isRemoteDesktopOffline(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.cactuscodeRemoteDesktop === 'offline';
}

/** The relay parked this phone because the PC currently has no live leg. */
export function markRemoteDesktopOffline(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (document.documentElement.dataset.cactuscodeRemoteDesktop === 'offline') return;
  markRemoteConnectionTimeline('desktop=offline');
  document.documentElement.dataset.cactuscodeRemoteDesktop = 'offline';
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

/** A manual retry: the PC's last reported absence stands only once the relay
 *  says so again. */
export function forgetRemoteDesktopOffline(): void {
  if (!isRemoteDesktopOffline()) return;
  delete document.documentElement.dataset.cactuscodeRemoteDesktop;
  window.dispatchEvent(new window.Event(REMOTE_CONNECTION_STATE_EVENT));
}

export function subscribeRemoteConnectionState(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  // Released from the window it was added to, even after a rebind.
  const target = window;
  target.addEventListener(REMOTE_CONNECTION_STATE_EVENT, listener);
  return () => target.removeEventListener(REMOTE_CONNECTION_STATE_EVENT, listener);
}
