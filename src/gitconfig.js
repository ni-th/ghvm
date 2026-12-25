import fs from 'node:fs';
import path from 'node:path';
import { GhvmError } from './errors.js';
import { ensureDir, updateLocked, writeAtomic } from './fsutil.js';
import { toSlashes } from './paths.js';
import { saveState } from './store.js';

export const BLOCK_START = '# >>> ghvm >>>';
export const BLOCK_END = '# <<< ghvm <<<';

/** Quotes a value (or subsection name) for a Git config file. */
export function quote(value) {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

export function sshCommand(key) {
  return `ssh -i "${toSlashes(key)}" -o IdentitiesOnly=yes`;
}

export function renderProfile(profile) {
  return [
    '# Managed by ghvm. Changes here are overwritten.',
    '[user]',
    `\tname = ${quote(profile.gitName)}`,
    `\temail = ${quote(profile.email)}`,
    '[core]',
    `\tsshCommand = ${quote(sshCommand(profile.key))}`,
    '',
  ].join('\n');
}

/** The includeIf condition for a folder. Wildcard characters in folder names are escaped. */
function gitdirCondition(folder) {
  const keyword = process.platform === 'win32' ? 'gitdir/i' : 'gitdir';
  const pattern = folder.replace(/[\\*?[]/g, '\\$&').replace(/\/$/, '');
  return `${keyword}:${pattern}/`;
}

export function renderBlock(ctx, state) {
  const include = (name) => `\tpath = ${quote(toSlashes(ctx.paths.profileConfig(name)))}`;
  const lines = [];
  if (state.active) lines.push('[include]', include(state.active));
  // A parent path is always shorter than its children, so this puts parents
  // first and lets the most specific link win.
  const links = [...state.links].sort(
    (a, b) => a.folder.length - b.folder.length || (a.folder < b.folder ? -1 : 1),
  );
  for (const link of links) {
    lines.push(`[includeIf ${quote(gitdirCondition(link.folder))}]`, include(link.profile));
  }
  if (lines.length === 0) return '';
  return [BLOCK_START, '# Managed by ghvm. Changes inside this block are overwritten.', ...lines, BLOCK_END, ''].join('\n');
}

/** Removes managed blocks from the text and leaves every other character as it was. */
export function stripBlock(text) {
  const kept = [];
  let inside = false;
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const trimmed = line.trim();
    if (trimmed === BLOCK_START) {
      if (inside) throw new Error('two start markers in a row');
      inside = true;
    } else if (trimmed === BLOCK_END) {
      if (!inside) throw new Error('an end marker without a start marker');
      inside = false;
    } else if (!inside) {
      kept.push(line);
    }
  }
  if (inside) throw new Error('a start marker without an end marker');
  return kept.join('');
}

export function replaceBlock(text, block) {
  let rest = stripBlock(text);
  if (!block) return rest;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  if (rest && !rest.endsWith('\n')) rest += eol;
  return rest + block.replaceAll('\n', eol);
}

function backUp(ctx, bytes) {
  ensureDir(ctx.paths.backup);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(ctx.paths.backup, `gitconfig-${stamp}.bak`);
  fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 });
  ctx.out(`Backed up your Git config to ${file}`);
}

function updateGlobalConfig(ctx, state) {
  let file = ctx.globalConfig;
  if (fs.existsSync(file)) {
    // Write through a symlink (common with dotfile managers) instead of replacing it.
    file = fs.realpathSync(file);
    if (!fs.statSync(file).isFile()) throw new GhvmError(`The global Git config ${file} is not a regular file.`);
  }
  const block = Buffer.from(renderBlock(ctx, state), 'utf8').toString('latin1');
  updateLocked(file, (bytes) => {
    // latin1 maps every byte to one character, so content in any encoding survives.
    const before = bytes ? bytes.toString('latin1') : '';
    let after;
    try {
      after = replaceBlock(before, block);
    } catch (error) {
      throw new GhvmError(`The ghvm block in ${file} is damaged (${error.message}). Fix or delete the ghvm markers, then try again.`);
    }
    if (after === before) return null;
    // No block yet means ghvm has not changed this file, so keep a copy of it.
    if (bytes && !before.includes(BLOCK_START)) backUp(ctx, bytes);
    return Buffer.from(after, 'latin1');
  });
}

/**
 * Makes files on disk match the new state. The state is saved last, so a
 * failure never leaves ghvm claiming something that Git does not use.
 */
export function applyState(ctx, state) {
  for (const [name, profile] of Object.entries(state.profiles)) {
    const file = ctx.paths.profileConfig(name);
    const text = renderProfile(profile);
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) writeAtomic(file, text);
  }
  updateGlobalConfig(ctx, state);
  saveState(ctx, state);
}
