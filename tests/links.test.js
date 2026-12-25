import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSandbox } from './helpers.js';

test('a link beats the default, and a nested link beats its parent', (t) => {
  const box = createSandbox(t);
  for (const name of ['personal', 'work', 'client']) box.add(name);
  const outside = box.repo('other', 'repo');
  const inWork = box.repo('work', 'repo');
  const inClient = box.repo('work', 'client', 'repo');
  const sibling = box.repo('work-notes', 'repo');
  // The child is linked first, so the order in the file cannot be right by accident.
  box.ok(['link', 'client', box.dir('work', 'client')]);
  box.ok(['link', 'work', box.dir('work')]);
  box.ok(['use', 'personal']);

  assert.equal(box.email(outside), 'personal@example.com');
  assert.equal(box.email(inWork), 'work@example.com');
  assert.equal(box.email(inClient), 'client@example.com');
  assert.equal(box.email(sibling), 'personal@example.com');

  assert.match(box.ok(['current'], { cwd: outside }), /Profile: personal\nSource: {2}global default/);
  assert.match(box.ok(['current'], { cwd: inWork }), /Profile: work\nSource: {2}linked folder .*\/work\n/);
  assert.match(box.ok(['current'], { cwd: inClient }), /Profile: client\nSource: {2}linked folder .*\/client\n/);

  box.fails(['unlink'], /comes from its parent/, { cwd: inClient });
  box.ok(['unlink'], { cwd: path.join(box.root, 'work', 'client') });
  assert.equal(box.email(inClient), 'work@example.com');
  box.ok(['unlink', path.join(box.root, 'work')]);
  assert.equal(box.email(inWork), 'personal@example.com');
});

test('linking again replaces the profile, and a deleted folder can be unlinked', (t) => {
  const box = createSandbox(t);
  box.add('a');
  box.add('b');
  const folder = box.dir('code');
  box.ok(['link', 'a', folder]);
  assert.match(box.ok(['link', 'b', `${folder}${path.sep}`]), /was "a"/);
  assert.equal(box.state().links.length, 1);
  fs.rmSync(folder, { recursive: true });
  box.ok(['unlink', folder]);
  assert.deepEqual(box.state().links, []);
  box.fails(['link', 'a', folder], /not an existing folder/);
});
