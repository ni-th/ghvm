import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSandbox, slash } from './helpers.js';

test('add stores the profile, prints the public key and leaves the key alone', (t) => {
  const box = createSandbox(t);
  const key = box.key('id_work');
  const out = box.ok(['add', 'work', '--git-name', 'Work User', '--email', 'w@example.com', '--username', 'octo-work', '--key', key]);
  assert.match(out, /ssh-ed25519 AAAATEST/);
  assert.match(out, /github\.com\/settings\/keys/);
  assert.doesNotMatch(out, /PRIVATE-KEY-CONTENT/);
  assert.equal(fs.readFileSync(key, 'utf8'), 'PRIVATE-KEY-CONTENT\n');
  assert.deepEqual(box.state().profiles.work, {
    gitName: 'Work User', email: 'w@example.com', username: 'octo-work', key: slash(key),
  });
});

test('add refuses a duplicate name, also with different case', (t) => {
  const box = createSandbox(t);
  const key = box.add('work');
  box.fails(['add', 'WORK', '--git-name', 'x', '--email', 'x@example.com', '--username', 'x', '--key', key], /already exists/);
});

test('list marks the active profile and shows links', (t) => {
  const box = createSandbox(t);
  assert.match(box.ok(['list']), /No profiles yet/);
  box.add('personal');
  box.add('work');
  box.ok(['use', 'personal']);
  box.ok(['link', 'work', box.dir('jobs')]);
  const out = box.ok(['list']);
  assert.match(out, /^\* personal \(active\)$/m);
  assert.match(out, /^ {2}work$/m);
  assert.match(out, /Linked: .*\/jobs/);
});

test('remove needs confirmation, removes links, clears active and keeps the key', (t) => {
  const box = createSandbox(t);
  const key = box.add('work');
  box.add('personal');
  box.ok(['use', 'work']);
  box.ok(['link', 'work', box.dir('jobs')]);
  box.fails(['remove', 'work'], /--yes/);
  assert.ok(box.state().profiles.work, 'nothing is removed without confirmation');

  box.ok(['remove', 'work', '--yes']);
  const state = box.state();
  assert.equal(state.active, null);
  assert.deepEqual(state.links, []);
  assert.deepEqual(Object.keys(state.profiles), ['personal']);
  assert.ok(fs.existsSync(key) && fs.existsSync(`${key}.pub`));
  assert.equal(fs.existsSync(path.join(box.ghvmHome, 'profiles', 'work.gitconfig')), false);
  assert.doesNotMatch(box.readGlobal(), /ghvm/);
});

test('ghvm alone welcomes new users, then shows the help', (t) => {
  const box = createSandbox(t);
  assert.match(box.ok([]), /Welcome to ghvm[^]*ghvm add personal/);
  assert.equal(fs.existsSync(box.ghvmHome), false, 'the welcome message creates no files');
  assert.doesNotMatch(box.ok(['help']), /Welcome/);
  box.add('work');
  assert.equal(box.ok([]), box.ok(['help']));
  fs.writeFileSync(path.join(box.ghvmHome, 'profiles.json'), 'not json');
  assert.match(box.ok([]), /Usage: ghvm/);
});

test('help, version and usage errors', (t) => {
  const box = createSandbox(t);
  assert.match(box.ok(['help']), /fix-remote/);
  assert.match(box.ok(['--version']), /^\d+\.\d+\.\d+$/m);
  box.fails(['nope'], /Unknown command/);
  box.fails(['constructor'], /Unknown command/);
  box.fails(['use'], /Missing argument/);
  box.fails(['list', '--bogus'], /Usage: ghvm list/);
});
