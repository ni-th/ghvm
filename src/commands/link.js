import fs from 'node:fs';
import { GhvmError } from '../errors.js';
import { applyState } from '../gitconfig.js';
import { linkFor, warnAboutOverrides } from '../inspect.js';
import { normalizeFolder } from '../paths.js';
import { findLink, loadState, requireProfile } from '../store.js';

export function link(ctx, [nameArg, folderArg = '.']) {
  const state = loadState(ctx);
  const profile = requireProfile(state, nameArg);
  const folder = normalizeFolder(folderArg, ctx.cwd);
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    throw new GhvmError(`${folder} is not an existing folder.`);
  }
  const existing = findLink(state, folder);
  const previous = existing?.profile;
  if (existing) existing.profile = profile;
  else state.links.push({ folder, profile });
  applyState(ctx, state);
  ctx.out(`Linked ${folder} to "${profile}"${previous && previous !== profile ? ` (was "${previous}")` : ''}.`);
  warnAboutOverrides(ctx, folder);
}

export function unlink(ctx, [folderArg = '.']) {
  const state = loadState(ctx);
  const folder = normalizeFolder(folderArg, ctx.cwd);
  const existing = findLink(state, folder);
  if (!existing) {
    const parent = linkFor(state, folder);
    throw new GhvmError(
      `${folder} is not linked.${parent ? ` The link comes from its parent folder: ghvm unlink "${parent.folder}"` : ''}`,
    );
  }
  state.links = state.links.filter((item) => item !== existing);
  applyState(ctx, state);
  ctx.out(`Removed the link from ${existing.folder} to "${existing.profile}".`);
}
