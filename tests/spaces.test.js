import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createSandbox, slash } from './helpers.js';

test('spaces, wildcards and non-ASCII letters in paths work', (t) => {
  const box = createSandbox(t, { folder: 'my files' });
  const key = box.add('work', box.key('id work key'));
  for (const name of ['code [x] \u00e9', 'plain folder']) {
    const repo = box.repo(name, 'my repo');
    box.ok(['link', 'work', path.join(box.root, name)]);
    assert.equal(box.email(repo), 'work@example.com');
    assert.equal(
      box.git(repo, 'config', 'core.sshCommand').stdout.trim(),
      `ssh -i "${slash(key)}" -o IdentitiesOnly=yes`,
    );
    assert.match(box.ok(['current'], { cwd: repo }), /Profile: work\nSource: {2}linked folder/);
  }
});
