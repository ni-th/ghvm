import fs from 'node:fs';
import { GhvmError } from '../errors.js';
import { parseGreeting } from '../github.js';
import { findGitDir, linkFor } from '../inspect.js';
import { normalizeFolder } from '../paths.js';
import { loadState, requireProfile } from '../store.js';

export function test(ctx, [nameArg]) {
  const state = loadState(ctx);
  const place = findGitDir(ctx) ?? normalizeFolder('.', ctx.cwd);
  const wanted = nameArg ?? linkFor(state, place)?.profile ?? state.active;
  if (!wanted) throw new GhvmError('No profile is active here. Name one: ghvm test <name>');
  const name = requireProfile(state, wanted);
  const { key, username } = state.profiles[name];
  if (!fs.existsSync(key)) throw new GhvmError(`The SSH key of "${name}" is missing: ${key}`);

  ctx.out(`Testing "${name}" with ${key} ...`);
  const args = ['-T', '-i', key, '-o', 'IdentitiesOnly=yes', '-o', 'ConnectTimeout=15'];
  // Without a terminal nobody can answer a passphrase question, so fail instead of waiting.
  if (!ctx.prompt.interactive) args.push('-o', 'BatchMode=yes');
  const result = ctx.run('ssh', [...args, 'git@github.com'], { stdio: ['inherit', 'pipe', 'pipe'] });
  if (result.missing) throw new GhvmError('ssh is not installed or not on PATH.');

  // GitHub exits with 1 even on success, so only the greeting counts.
  const output = `${result.stdout}\n${result.stderr}`.trim();
  const greeted = parseGreeting(output);
  if (!greeted && /Host key verification failed/i.test(output)) {
    throw new GhvmError(`ssh does not trust GitHub's host key, so the key of "${name}" was not tried.\n${output}\nIf ssh asked whether to continue, run this again, compare the fingerprint with https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints and type the full word yes.`);
  }
  if (!greeted) {
    throw new GhvmError(`GitHub did not accept the key of "${name}".\n${output || 'ssh gave no output.'}\nIs the public key added at https://github.com/settings/keys?`);
  }
  if (greeted.toLowerCase() !== username.toLowerCase()) {
    throw new GhvmError(`GitHub greeted "${greeted}", but profile "${name}" expects "${username}". The key belongs to another account, or ssh offered another key first.`);
  }
  ctx.out(`OK: GitHub recognizes this key as ${greeted}.`);
}
