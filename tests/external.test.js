import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createContext } from '../src/context.js';
import { add } from '../src/commands/add.js';
import { test as testCommand } from '../src/commands/check-key.js';
import { httpsToSsh, switchGhAccount } from '../src/github.js';
import { createSandbox } from './helpers.js';

const reply = (status, stdout = '', stderr = '') => ({ missing: false, status, stdout, stderr });

/** A context whose programs and answers are fake, so no network or account is used. */
function fakeContext(box, { run, answers = [] }) {
  const calls = [];
  const lines = [];
  const ctx = createContext({
    env: box.env,
    cwd: box.root,
    run: (program, args, options) => {
      calls.push([program, ...args]);
      return run(program, args, options);
    },
    prompt: {
      interactive: true,
      ask: async () => answers.shift(),
      confirm: async () => answers.shift(),
    },
    out: (line) => lines.push(line),
    warn: (line) => lines.push(line),
  });
  return { ctx, calls, lines };
}

test('ghvm test reads the greeting and ignores the exit code', (t) => {
  const box = createSandbox(t);
  box.add('work');
  const withOutput = (status, text) => fakeContext(box, {
    run: (program) => (program === 'ssh' ? reply(status, '', text) : reply(128)),
  });
  const hi = (name) => `Hi ${name}! You've successfully authenticated, but GitHub does not provide shell access.\n`;

  const good = withOutput(1, hi('Octo-Work'));
  testCommand(good.ctx, ['work']);
  assert.match(good.lines.at(-1), /^OK/);
  const sshCall = good.calls.find(([program]) => program === 'ssh');
  assert.ok(sshCall.includes('IdentitiesOnly=yes') && sshCall.at(-1) === 'git@github.com');

  assert.throws(() => testCommand(withOutput(1, hi('someone')).ctx, ['work']), /greeted "someone"/);
  assert.throws(() => testCommand(withOutput(0, 'Permission denied (publickey).').ctx, ['work']), /did not accept/);
  assert.throws(() => testCommand(withOutput(255, 'Host key verification failed.').ctx, ['work']), /was not tried[^]*type the full word yes/);
});

test('gh is switched only when logged in to that username', (t) => {
  const box = createSandbox(t);
  const status = 'github.com\n  Logged in to github.com account octo-work (keyring)\n  - Token: gho_****\n';
  const good = fakeContext(box, { run: (_program, args) => reply(0, args[1] === 'status' ? status : '') });
  assert.equal(switchGhAccount(good.ctx, 'octo-work'), 'GitHub CLI switched to octo-work.');
  assert.deepEqual(good.calls.at(-1), ['gh', 'auth', 'switch', '--hostname', 'github.com', '--user', 'octo-work']);

  const other = fakeContext(box, { run: () => reply(0, status) });
  assert.match(switchGhAccount(other.ctx, 'octo'), /not logged in as octo/);
  assert.equal(other.calls.length, 1);

  const missing = fakeContext(box, { run: () => ({ missing: true, stdout: '', stderr: '' }) });
  assert.match(switchGhAccount(missing.ctx, 'octo-work'), /not installed/);
});

test('add can ask questions and generate a key, letting ssh-keygen use the terminal', async (t) => {
  const box = createSandbox(t);
  const key = path.join(box.root, 'new keys', 'id');
  let stdio;
  const { ctx, calls, lines } = fakeContext(box, {
    answers: ['New User', 'bad-email', 'new@example.com', 'octo-new', key, true],
    run: (_program, args, options) => {
      stdio = options.stdio;
      const file = args[args.indexOf('-f') + 1];
      fs.writeFileSync(file, 'PRIVATE');
      fs.writeFileSync(`${file}.pub`, 'ssh-ed25519 NEWKEY new@example.com\n');
      return reply(0);
    },
  });
  await add(ctx, ['new'], {});
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 5), ['ssh-keygen', '-t', 'ed25519', '-C', 'new@example.com']);
  assert.equal(calls[0].includes('-N'), false, 'the passphrase is never passed by ghvm');
  assert.equal(stdio, 'inherit');
  assert.ok(lines.includes('ssh-ed25519 NEWKEY new@example.com'));
  assert.equal(box.state().profiles.new.email, 'new@example.com');
});

test('add never overwrites a leftover public key', async (t) => {
  const box = createSandbox(t);
  const key = path.join(box.dir('keys'), 'id');
  fs.writeFileSync(`${key}.pub`, 'keep me');
  const { ctx, calls } = fakeContext(box, { answers: [true], run: () => reply(0) });
  const flags = { 'git-name': 'A', email: 'a@example.com', username: 'a', key };
  await assert.rejects(add(ctx, ['a'], flags), /never overwrites/);
  assert.equal(calls.length, 0);
  assert.equal(fs.readFileSync(`${key}.pub`, 'utf8'), 'keep me');
});

test('httpsToSsh', () => {
  const expected = 'git@github.com:owner/repo.git';
  for (const url of ['https://github.com/owner/repo', 'https://github.com/owner/repo.git', 'https://GitHub.com/owner/repo/', 'https://tok@github.com/owner/repo']) {
    assert.equal(httpsToSsh(url), expected);
  }
  for (const url of ['https://gitlab.com/owner/repo', 'https://github.com/owner', 'https://github.com/owner/repo/tree/main', 'https://github.com@evil.example/owner/repo']) {
    assert.equal(httpsToSsh(url), null);
  }
});
