---
name: connect-accounts
description: Connect GitHub, Gmail and a Google account, then verify each connection works.
when_to_use: 'Connect GitHub, email, Gmail, Calendar or Drive; not using an already linked account.'
dependencies:
  tools:
    - type: tool
      value: setup
---

# Connect accounts: GitHub, mail, Google

Guide the user through linking their accounts one at a time, in their
language, one clear step per message. The user always presses the card and
types passwords themselves — credentials, app passwords, tokens and codes
never pass through chat or tool arguments.

Read `references/connect-steps-ru.md` for the exact per-service steps,
troubleshooting and the honest limits (what needs the user's own OAuth app
registration in a redistributed fork).

## What already exists in this app

- **GitHub** is not a connector: it is the signed-in GitHub CLI under
  Git & GitHub. Repos, issues, PRs, workflows, runs, releases and
  notifications work through it once the user signs in (`gh auth login`
  device flow or the Desktop Git & GitHub surface). No own OAuth app needed.
- **Gmail** is a catalog connector using a Google **app password**, which
  requires 2-Step Verification on the Google account. The connect window
  opens the app-password page; the user pastes the password into the dialog,
  never into chat.
- **Google Calendar and Google Drive** are catalog connectors using Google
  sign-in. Every requested access checkbox must be ticked, or no token is
  stored and the connect must be repeated.
- Multiple Google accounts are supported: each extra account is another
  connect card on the same connector, not another server.
- Anything that sends or posts (mail, comments, releases) asks first through
  an approval card. Payments and permanent deletes always ask.

## Procedure

1. Ask which account first, or follow the user's order. Explain in one
   sentence what linking gives them and that sends ask for approval.
2. GitHub: open the Git & GitHub surface (or guide `gh auth login`), user
   completes the device-code sign-in in their browser, confirms the exact
   account name shown. Verify by listing their repositories; report the
   account login back so old/new account mix-ups are caught immediately.
3. Gmail: `connect_connector` for Gmail leaves a connect card — tell the
   user to press it. If 2-Step Verification is off, walk them to enable it
   first, then create an app password, then paste it in the dialog.
4. Calendar/Drive: `connect_connector` card, Google sign-in, tick every
   access box. A second Google account repeats the same card.
5. After each press, verify with `status mcp` (connectors) or a harmless
   read (repo list, latest mail subject count, next calendar event) and
   report exactly which account is linked. Nothing is "connected" until
   verified.
6. Offer the next account; stop when the user says enough. Summarise linked
   accounts and how to disconnect each.

## Boundaries and honesty

- Never ask for or accept passwords, app passwords, tokens or one-time codes
  in chat. If the user pastes one, tell them to revoke/rotate it and use the
  dialog instead.
- Non-Gmail mail (Yandex, Mail.ru, Outlook, own domain) has no catalog
  connector yet: offer the IMAP/SMTP MCP route from the reference file,
  with credentials referenced by environment variable, or browser access.
  Do not claim it is built in.
- Redistributing this fork under a new brand: Google Calendar/Drive sign-in
  may require registering your own Google Cloud OAuth client and consent
  screen (and Google verification for sensitive scopes) instead of reusing
  upstream's; Gmail app passwords and GitHub CLI sign-in need no such
  registration. Say this before promising a public release with Google
  sign-in.
- Disconnecting is the user's action in Settings/connectors; guide, verify,
  and confirm tokens are gone.
