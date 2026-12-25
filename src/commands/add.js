import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GhvmError } from '../errors.js';
import { applyState } from '../gitconfig.js';
import { resolveUserPath, toSlashes } from '../paths.js';
import { findProfileName, loadState } from '../store.js';
import {
  validateEmail, validateGitName, validateKeyPathText, validateProfileName, validateUsername,
} from '../validate.js';

/** Uses the flag if given, otherwise asks until the answer is valid. */
async function getValue(ctx, flag, question, validate, fallback) {
  if (flag !== undefined) return validate(flag);
  for (;;) {
    const answer = await ctx.prompt.ask(fallback ? `${question} [${fallback}]: ` : `${question}: `);
    try {
      return validate(answer || fallback || '');
    } catch (error) {
      if (!(error instanceof GhvmError)) throw error;
      ctx.out(error.message);
    }
  }
}

function keyExists(key) {
  if (!fs.existsSync(key)) return false;
  if (!fs.statSync(key).isFile()) throw new GhvmError(`${key} is not a file.`);
  return true;
}

function generateKey(ctx, key, email) {
  if (fs.existsSync(key) || fs.existsSync(`${key}.pub`)) {
    throw new GhvmError(`${key} or its .pub file already exists. ghvm never overwrites a key.`);
  }
  fs.mkdirSync(path.dirname(key), { recursive: true, mode: 0o700 });
  // ssh-keygen gets the terminal, so it asks for the passphrase and ghvm never sees it.
  const result = ctx.run('ssh-keygen', ['-t', 'ed25519', '-C', email, '-f', key], { stdio: 'inherit' });
  if (result.missing) throw new GhvmError('ssh-keygen is not installed or not on PATH.');
  if (result.status !== 0 || !fs.existsSync(key)) throw new GhvmError('ssh-keygen did not create a key.');
}

function showPublicKey(ctx, key) {
  const file = `${key}.pub`;
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '';
  // Check the format, so a wrongly named private key can never be printed.
  if (/^(ssh|ecdsa|sk-ssh|sk-ecdsa)-[^\r\n]+$/.test(text)) {
    ctx.out('\nPublic key:\n');
    ctx.out(text);
    ctx.out('\nIf it is not on GitHub yet, add it at https://github.com/settings/keys');
  } else {
    ctx.out(`\nNo public key found at ${file}. To print it: ssh-keygen -y -f "${key}"`);
    ctx.out('Then add it at https://github.com/settings/keys');
  }
}

export async function add(ctx, [name], flags) {
  validateProfileName(name);
  const existing = findProfileName(loadState(ctx), name);
  if (existing) throw new GhvmError(`Profile "${existing}" already exists. Remove it first with: ghvm remove ${existing}`);

  const gitName = await getValue(ctx, flags['git-name'], 'Git name (shown in commits)', validateGitName);
  const email = await getValue(ctx, flags.email, 'Git email', validateEmail);
  const username = await getValue(ctx, flags.username, 'GitHub username', validateUsername);
  const key = await getValue(
    ctx,
    flags.key,
    'SSH private key path (a new key can be created there)',
    // Checked twice, because the full path can contain characters the input does not.
    (value) => toSlashes(validateKeyPathText(resolveUserPath(validateKeyPathText(value), ctx.cwd))),
    path.join(os.homedir(), '.ssh', `id_ed25519_${name}`),
  );

  if (!keyExists(key)) {
    if (!ctx.prompt.interactive) {
      throw new GhvmError(`There is no SSH key at ${key}. Create one with ssh-keygen, or run ghvm add in an interactive terminal.`);
    }
    if (!(await ctx.prompt.confirm(`There is no key at ${key}. Generate a new ed25519 key there?`, true))) {
      throw new GhvmError('Cancelled. A profile needs an existing SSH key.');
    }
    generateKey(ctx, key, email);
  }

  const state = loadState(ctx);
  state.profiles[name] = { gitName, email, username, key };
  applyState(ctx, state);
  ctx.out(`Added profile "${name}".`);
  showPublicKey(ctx, key);
  ctx.out(`\nNext: ghvm test ${name}, then ghvm use ${name} or ghvm link ${name} <folder>`);
}
