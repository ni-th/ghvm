/** Switches the GitHub CLI account when possible. Returns a short message; never fails. */
export function switchGhAccount(ctx, username) {
  const status = ctx.run('gh', ['auth', 'status', '--hostname', 'github.com']);
  if (status.missing) return 'GitHub CLI (gh) is not installed, so its account was not switched.';
  // The output is only searched for account names, never shown.
  const accounts = [...`${status.stdout}\n${status.stderr}`.matchAll(/(?:account|as) ([A-Za-z0-9][A-Za-z0-9_-]*)/g)]
    .map((match) => match[1].toLowerCase());
  if (!accounts.includes(username.toLowerCase())) {
    return `GitHub CLI is not logged in as ${username}, so its account was not switched. To add it: gh auth login`;
  }
  const result = ctx.run('gh', ['auth', 'switch', '--hostname', 'github.com', '--user', username]);
  if (result.status === 0) return `GitHub CLI switched to ${username}.`;
  if (ctx.env.GH_TOKEN || ctx.env.GITHUB_TOKEN) {
    return 'GitHub CLI was not switched, because GH_TOKEN or GITHUB_TOKEN is set in your environment.';
  }
  return 'GitHub CLI could not switch accounts. It may be older than 2.40; try: gh auth switch';
}

/** The username in GitHub's SSH greeting, or null. */
export function parseGreeting(text) {
  return /^Hi ([^!\r\n]+)! You've successfully authenticated/m.exec(text)?.[1] ?? null;
}

/** Hides a username or token inside a URL, so it is safe to show. */
export function redactUrl(url) {
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, '$1***@');
}

/** Converts https://github.com/owner/repo to its SSH form, or returns null. */
export function httpsToSsh(url) {
  const match = /^https?:\/\/(?:[^/@]*@)?(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9_-]*)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/i.exec(url);
  if (!match || match[2] === '.' || match[2] === '..') return null;
  return `git@github.com:${match[1]}/${match[2]}.git`;
}

export function isGithubSsh(url) {
  return /^(ssh:\/\/)?[^/@]+@(ssh\.)?github\.com[:/]/i.test(url);
}
