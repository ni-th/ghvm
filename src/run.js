import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { GhvmError } from './errors.js';

/**
 * Finds a program on PATH. On Windows, spawning a bare name also searches the
 * current folder, so a repo containing its own git.exe could get it executed.
 */
export function findProgram(name, env = process.env) {
  const extensions = process.platform === 'win32' ? ['.exe', '.com'] : [''];
  for (const entry of (env.PATH ?? '').split(path.delimiter)) {
    const dir = entry.replace(/^"(.*)"$/, '$1');
    if (!path.isAbsolute(dir)) continue;
    for (const extension of extensions) {
      const file = path.join(dir, name + extension);
      try {
        if (!fs.statSync(file).isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
        return file;
      } catch {
        // Not here; keep looking.
      }
    }
  }
  return null;
}

/**
 * Runs a program with an argument array, never through a shell.
 * Returns { missing, status, stdout, stderr }.
 */
export function run(program, args, { cwd, env = process.env, stdio = 'pipe' } = {}) {
  const file = findProgram(program, env);
  if (!file) return { missing: true, status: null, stdout: '', stderr: '' };
  const result = spawnSync(file, args, { cwd, env, stdio, encoding: 'utf8', windowsHide: false });
  if (result.error) throw new GhvmError(`Could not run ${program}: ${result.error.message}`);
  return {
    missing: false,
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}
