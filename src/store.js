import fs from 'node:fs';
import { GhvmError } from './errors.js';
import { writeAtomic } from './fsutil.js';
import { pathKey } from './paths.js';
import {
  validateEmail, validateGitName, validateKeyPathText, validateProfileName, validateUsername,
} from './validate.js';

function emptyState() {
  return { version: 1, active: null, profiles: Object.create(null), links: [] };
}

/** Loads profiles.json, checking it again because it can be edited by hand. */
export function loadState(ctx) {
  const file = ctx.paths.state;
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return emptyState();
    throw error;
  }
  try {
    const data = JSON.parse(text);
    if (data.version !== 1) throw new Error(`unsupported version ${data.version}`);
    const state = emptyState();
    for (const [name, profile] of Object.entries(data.profiles)) {
      state.profiles[validateProfileName(name)] = {
        gitName: validateGitName(profile.gitName),
        email: validateEmail(profile.email),
        username: validateUsername(profile.username),
        key: validateKeyPathText(profile.key),
      };
    }
    for (const { folder, profile } of data.links) {
      if (typeof folder !== 'string' || /[\u0000-\u001f\u007f]/.test(folder)) throw new Error('invalid linked folder');
      if (!(profile in state.profiles)) throw new Error(`link to unknown profile "${profile}"`);
      state.links.push({ folder, profile });
    }
    if (data.active !== null && !(data.active in state.profiles)) throw new Error('unknown active profile');
    state.active = data.active;
    return state;
  } catch (error) {
    throw new GhvmError(`Cannot read ${file}: ${error.message}`);
  }
}

export function saveState(ctx, state) {
  writeAtomic(ctx.paths.state, `${JSON.stringify(state, null, 2)}\n`);
}

/** Finds the stored spelling of a name. Case is ignored because file names ignore it on Windows. */
export function findProfileName(state, name) {
  const wanted = name.toLowerCase();
  return Object.keys(state.profiles).find((key) => key.toLowerCase() === wanted) ?? null;
}

export function requireProfile(state, name) {
  validateProfileName(name);
  const found = findProfileName(state, name);
  if (!found) {
    const names = Object.keys(state.profiles);
    throw new GhvmError(
      `There is no profile called "${name}". ${names.length ? `Profiles: ${names.join(', ')}.` : 'Create one with: ghvm add <name>'}`,
    );
  }
  return found;
}

export function findLink(state, folder) {
  return state.links.find((link) => pathKey(link.folder) === pathKey(folder)) ?? null;
}
