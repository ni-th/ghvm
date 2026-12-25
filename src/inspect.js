import { GhvmError } from './errors.js';
import { sshCommand } from './gitconfig.js';
import { isInside, pathKey, realPath, toSlashes } from './paths.js';

const KEYS = { name: 'user.name', email: 'user.email', ssh: 'core.sshCommand' };

/** The values Git uses in a folder: { name, email, ssh }, each { scope, file, value } or missing. */
export function inspectConfig(ctx, cwd = ctx.cwd) {
  const pattern = '^(user\\.name|user\\.email|core\\.sshcommand)$';
  const result = ctx.run('git', ['config', '--show-scope', '--show-origin', '-z', '--get-regexp', pattern], { cwd });
  if (result.missing) throw new GhvmError('Git is not installed or not on PATH.');
  if (result.status === 1) return {};
  if (result.status !== 0) throw new GhvmError(`Git could not read its config: ${result.stderr.trim()}`);
  const config = {};
  const fields = result.stdout.split('\0');
  // Records are: scope, origin, "key\nvalue". Later records replace earlier ones, as in Git.
  for (let i = 0; i + 2 < fields.length; i += 3) {
    const [scope, origin, entry] = fields.slice(i, i + 3);
    const split = entry.indexOf('\n');
    const key = split < 0 ? entry : entry.slice(0, split);
    const id = Object.keys(KEYS).find((name) => KEYS[name].toLowerCase() === key);
    config[id] = {
      scope,
      file: origin.startsWith('file:') ? origin.slice(5) : null,
      value: split < 0 ? '' : entry.slice(split + 1),
    };
  }
  return config;
}

/** The .git folder of the repo at cwd, or null when not in a repo. */
export function findGitDir(ctx, cwd = ctx.cwd) {
  const result = ctx.run('git', ['rev-parse', '--absolute-git-dir'], { cwd });
  return !result.missing && result.status === 0 ? toSlashes(realPath(result.stdout.trim())) : null;
}

/** The most specific link that contains the path. */
export function linkFor(state, target) {
  return state.links
    .filter((link) => isInside(target, link.folder))
    .sort((a, b) => b.folder.length - a.folder.length)[0] ?? null;
}

export function matchProfile(state, values) {
  return Object.keys(state.profiles).find((name) => {
    const profile = state.profiles[name];
    return values.name === profile.gitName
      && values.email === profile.email
      && values.ssh === sshCommand(profile.key);
  }) ?? null;
}

export function isProfileFile(ctx, value, name) {
  return Boolean(value?.file && name) && pathKey(value.file) === pathKey(ctx.paths.profileConfig(name));
}

/** Messages about settings that win over the profile. */
export function findOverrides(ctx, config) {
  const messages = [];
  if (ctx.env.GIT_SSH_COMMAND) {
    messages.push('GIT_SSH_COMMAND is set in your environment and overrides the SSH key of the profile.');
  }
  for (const name of ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL']) {
    if (ctx.env[name]) messages.push(`${name} is set in your environment and overrides the profile in commits.`);
  }
  for (const [id, key] of Object.entries(KEYS)) {
    const scope = config[id]?.scope;
    if (scope === 'local' || scope === 'worktree') {
      messages.push(`This repo sets its own ${key}, which overrides the profile. To remove it: git config --${scope} --unset-all ${key}`);
    } else if (scope === 'command') {
      messages.push(`${key} is set through GIT_CONFIG_* environment variables, which override the profile.`);
    }
  }
  return messages;
}

/** Best effort: changing a profile must still work when Git cannot be asked. */
export function warnAboutOverrides(ctx, cwd = ctx.cwd) {
  let config = {};
  try {
    config = inspectConfig(ctx, cwd);
  } catch (error) {
    ctx.warn(`Could not check for overrides. ${error.message}`);
  }
  for (const message of findOverrides(ctx, config)) ctx.warn(message);
}
