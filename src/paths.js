import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GhvmError } from './errors.js';

const isWindows = process.platform === 'win32';

export function toSlashes(p) {
  return isWindows ? p.replaceAll('\\', '/') : p;
}

/** A form of the path that is only for comparing. */
export function pathKey(p) {
  const text = toSlashes(p);
  return isWindows ? text.toLowerCase() : text;
}

export function expandHome(p) {
  if (p === '~') return os.homedir();
  if (/^~[\\/]/.test(p)) return path.join(os.homedir(), p.slice(2));
  return p;
}

export function resolveUserPath(p, cwd) {
  return path.resolve(cwd, expandHome(p));
}

/** The home folder that Git uses, which on Windows can differ from Node's. */
function gitHome(env) {
  if (env.HOME) return env.HOME;
  if (isWindows && env.HOMEDRIVE && env.HOMEPATH) {
    const home = env.HOMEDRIVE + env.HOMEPATH;
    if (fs.existsSync(home)) return home;
  }
  return os.homedir();
}

export function globalConfigPath(env, cwd) {
  if (env.GIT_CONFIG_GLOBAL) return path.resolve(cwd, env.GIT_CONFIG_GLOBAL);
  return path.join(gitHome(env), '.gitconfig');
}

export function ghvmPaths(env, cwd) {
  const home = env.GHVM_HOME ? path.resolve(cwd, env.GHVM_HOME) : path.join(os.homedir(), '.ghvm');
  return {
    home,
    state: path.join(home, 'profiles.json'),
    profiles: path.join(home, 'profiles'),
    backup: path.join(home, 'backup'),
    profileConfig: (name) => path.join(home, 'profiles', `${name}.gitconfig`),
  };
}

/**
 * Resolves symlinks, junctions and 8.3 short names, because Git compares
 * includeIf patterns with the real path of the repository.
 */
export function realPath(p) {
  try {
    const real = fs.realpathSync(p);
    const native = fs.realpathSync.native(real);
    // For mapped or substituted drives the native call returns another root
    // (such as a UNC path), but Git keeps the drive letter.
    return pathKey(path.parse(native).root) === pathKey(path.parse(real).root) ? native : real;
  } catch {
    return path.resolve(p);
  }
}

/** The form in which linked folders are stored: real path, forward slashes, no trailing slash. */
export function normalizeFolder(input, cwd) {
  if (/[\u0000-\u001f\u007f]/.test(input)) {
    throw new GhvmError('Folder path cannot contain line breaks or control characters.');
  }
  if (input.trim() === '') throw new GhvmError('Folder path cannot be empty.');
  const folder = toSlashes(realPath(resolveUserPath(input, cwd)));
  return folder.length > 1 ? folder.replace(/\/$/, '') : folder;
}

/** Whether child is the folder itself or something inside it. */
export function isInside(child, folder) {
  const parent = pathKey(folder).replace(/\/$/, '');
  const inner = pathKey(child);
  return inner === parent || inner.startsWith(`${parent}/`);
}
