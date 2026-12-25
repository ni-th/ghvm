import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createSandbox } from './helpers.js';

test('invalid input is rejected and nothing is stored', (t) => {
  const box = createSandbox(t);
  const good = { name: 'ok', 'git-name': 'Ok', email: 'ok@example.com', username: 'ok', key: box.key('id_ok') };
  const cases = [
    [{ name: '../evil' }, /Invalid profile name/],
    [{ name: 'a b' }, /Invalid profile name/],
    [{ name: 'nul' }, /reserved/],
    [{ 'git-name': 'A\n[core]' }, /line breaks/],
    [{ 'git-name': '  ' }, /empty/],
    [{ email: 'nope' }, /not a valid email/],
    [{ email: 'a@example.com\nx' }, /line breaks/],
    [{ username: 'bad name' }, /not a valid GitHub username/],
    [{ username: '--help' }, /not a valid GitHub username/],
    [{ key: 'a\r\nb' }, /line breaks/],
    [{ key: 'x$(whoami)' }, /cannot contain any/],
    [{ key: 'x"y' }, /cannot contain any/],
    [{ key: `${good.key}.pub` }, /public key/],
    [{ key: path.join(box.root, 'missing') }, /no SSH key/],
    [{ key: box.root }, /not a file/],
  ];
  for (const [change, pattern] of cases) {
    const { name, ...flags } = { ...good, ...change };
    // The = form also carries values that start with a hyphen.
    box.fails(['add', name, ...Object.entries(flags).map(([key, value]) => `--${key}=${value}`)], pattern);
  }
  assert.match(box.ok(['list']), /No profiles yet/);
  box.fails(['use', 'missing'], /no profile called/);
  box.fails(['use', '__proto__'], /no profile called/);
});

test('missing values are not asked for without a terminal', (t) => {
  createSandbox(t).fails(['add', 'work'], /no interactive terminal/);
});

test('overrides are reported', (t) => {
  const box = createSandbox(t);
  box.add('work');
  box.ok(['use', 'work']);
  const repo = box.repo('repo');
  box.git(repo, 'config', 'user.email', 'local@example.com');
  const result = box.ghvm(['current'], { cwd: repo, env: { GIT_SSH_COMMAND: 'ssh -v' } });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Email: {3}local@example\.com/);
  assert.match(result.stdout, /SSH: {5}ssh -v/);
  assert.match(result.stdout, /Profile: none/);
  assert.match(result.stderr, /own user\.email/);
  assert.match(result.stderr, /GIT_SSH_COMMAND/);
  assert.match(box.ghvm(['use', 'work'], { cwd: repo }).stderr, /own user\.email/);
});
