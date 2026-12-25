import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { GhvmError } from './errors.js';

const RETRYABLE = new Set(['EPERM', 'EACCES', 'EBUSY']);

function renameWithRetry(from, to) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      // On Windows a virus scanner or indexer can hold the file for a moment.
      if (process.platform !== 'win32' || !RETRYABLE.has(error.code) || attempt >= 9) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * (attempt + 1));
    }
  }
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}

/**
 * Writes to a temporary file in the same folder, then renames it into place.
 * With gitLock, the temporary file is "<file>.lock": Git's own locking protocol,
 * so ghvm and `git config` cannot overwrite each other's changes.
 */
export function writeAtomic(file, data, { mode = 0o600 } = {}) {
  ensureDir(path.dirname(file));
  const temp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temp, data, { mode, flag: 'wx' });
    renameWithRetry(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

/** Runs update(currentBytes) while holding Git's lock. Return null from it to change nothing. */
export function updateLocked(file, update) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  let fd;
  try {
    fd = fs.openSync(lock, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new GhvmError(
        `The Git config is locked by another program (${lock} exists). Try again, and delete that file if no Git command is running.`,
      );
    }
    throw error;
  }
  let renamed = false;
  try {
    const exists = fs.existsSync(file);
    const next = update(exists ? fs.readFileSync(file) : null);
    if (next !== null) {
      fs.writeFileSync(fd, next);
      fs.fsyncSync(fd);
      if (process.platform !== 'win32') {
        fs.fchmodSync(fd, exists ? fs.statSync(file).mode & 0o777 : 0o644);
      }
      fs.closeSync(fd);
      fd = undefined;
      renameWithRetry(lock, file);
      renamed = true;
    }
    return renamed;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (!renamed) fs.rmSync(lock, { force: true });
  }
}
