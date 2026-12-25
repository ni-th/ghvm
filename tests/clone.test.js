import test from 'node:test';
import assert from 'node:assert/strict';
import { createSandbox, slash } from './helpers.js';

test('git clone inside a linked folder uses the key of the link', (t) => {
  const box = createSandbox(t, { folder: 'my files' });
  box.add('personal');
  const key = box.add('work');
  box.ok(['use', 'personal']);
  const folder = box.dir('work');
  box.ok(['link', 'work', folder]);
  // Nothing listens on port 1, so these fail, but the trace shows the ssh command.
  box.env.GIT_TRACE = '1';
  const url = 'ssh://git@127.0.0.1:1/o/r.git';
  assert.ok(box.git(folder, 'clone', url).stderr.includes(`ssh -i "${slash(key)}"`));
  // ls-remote has no repo at all, so it uses the default. The README explains this.
  assert.ok(box.git(folder, 'ls-remote', url).stderr.includes('id_personal"'));
});
