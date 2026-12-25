import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/ghvm.js', import.meta.url));
export const slash = (p) => (process.platform === 'win32' ? p.replaceAll('\\', '/') : p);

/**
 * A temporary world with its own home folder, Git config and ghvm folder.
 * Nothing in it can reach the real Git config, SSH keys or gh login.
 */
export function createSandbox(t, { folder = 'plain' } = {}) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ghvm-test-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }));
  const root = path.join(base, folder);
  const home = path.join(root, 'home');
  fs.mkdirSync(home, { recursive: true });

  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!/^(GIT_|GH_|GITHUB_|GHVM_|SSH_|HOME)/i.test(key)) env[key] = value;
  }
  Object.assign(env, {
    HOME: home,
    USERPROFILE: home,
    GIT_CONFIG_GLOBAL: path.join(root, 'global.gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CEILING_DIRECTORIES: slash(base),
    GHVM_HOME: path.join(root, 'ghvm-home'),
    GH_CONFIG_DIR: path.join(root, 'gh'),
  });

  const box = {
    root,
    env,
    globalConfig: env.GIT_CONFIG_GLOBAL,
    ghvmHome: env.GHVM_HOME,
    dir(...parts) {
      const dir = path.join(root, ...parts);
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    },
    /** A stand-in key: ghvm must never read or change it. */
    key(name) {
      const file = path.join(box.dir('keys'), name);
      fs.writeFileSync(file, 'PRIVATE-KEY-CONTENT\n');
      fs.writeFileSync(`${file}.pub`, `ssh-ed25519 AAAATEST ${name}\n`);
      return file;
    },
    ghvm(args, options = {}) {
      return spawnSync(process.execPath, [BIN, ...args], {
        cwd: options.cwd ?? root, env: { ...env, ...options.env }, encoding: 'utf8',
      });
    },
    ok(args, options) {
      const result = box.ghvm(args, options);
      assert.equal(result.status, 0, `ghvm ${args.join(' ')} failed:\n${result.stderr}`);
      return result.stdout;
    },
    fails(args, pattern, options) {
      const result = box.ghvm(args, options);
      assert.notEqual(result.status, 0, `ghvm ${args.join(' ')} should fail`);
      assert.match(result.stderr, pattern);
      assert.doesNotMatch(result.stderr, /^\s+at /m, 'no stack trace');
      return result;
    },
    add(name, key = box.key(`id_${name}`)) {
      box.ok(['add', name, '--git-name', `${name} user`, '--email', `${name}@example.com`, '--username', `octo-${name}`, '--key', key]);
      return key;
    },
    git(cwd, ...args) {
      const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
      assert.ifError(result.error);
      return result;
    },
    repo(...parts) {
      const dir = box.dir(...parts);
      assert.equal(box.git(dir, 'init', '-q').status, 0);
      return dir;
    },
    email: (cwd) => box.git(cwd, 'config', 'user.email').stdout.trim(),
    readGlobal: () => fs.readFileSync(box.globalConfig, 'utf8'),
    state: () => JSON.parse(fs.readFileSync(path.join(box.ghvmHome, 'profiles.json'), 'utf8')),
  };
  return box;
}
