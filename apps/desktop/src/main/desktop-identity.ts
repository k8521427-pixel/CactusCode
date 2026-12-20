/** Windows resolves notification branding through the shortcut's AUMID.
 * Sharing the installed ID with electron.exe lets a probe replace CactusCode's
 * sender name/icon in the shell cache, even with an isolated userData path. */
const IDENTITIES = {
  installed: { appId: 'io.cactuscode.desktop', name: 'CactusCode' },
  development: { appId: 'io.cactuscode.desktop.dev', name: 'CactusCode Dev' },
  probe: { appId: 'io.cactuscode.desktop.notification-probe', name: 'CactusCode Notification Test' },
} as const;

export function desktopIdentity(edition: keyof typeof IDENTITIES) {
  return IDENTITIES[edition];
}
