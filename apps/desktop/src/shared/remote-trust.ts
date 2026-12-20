/** The `browser` a second PC's CactusCode desktop window reports in its pairing
 *  claim. It only labels the approval prompt. */
export const CACTUSCODE_DESKTOP_CLIENT_BROWSER = 'CactusCode Desktop';

/** The `browser` the CactusCode phone app (native shell) reports in its claim. */
export const CACTUSCODE_APP_CLIENT_BROWSER = 'CactusCode App';

export type RemoteClientKind = 'app' | 'pc' | 'browser';

/** What kind of device a paired client is, from the label it reported. */
export function remoteClientKind(browser: string): RemoteClientKind {
  if (browser === CACTUSCODE_DESKTOP_CLIENT_BROWSER) return 'pc';
  if (browser === CACTUSCODE_APP_CLIENT_BROWSER) return 'app';
  return 'browser';
}
