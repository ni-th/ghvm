import test from 'node:test';
import assert from 'node:assert/strict';
import { createSandbox } from './helpers.js';

test('fix-remote shows the change, asks first and hides credentials', (t) => {
  const box = createSandbox(t);
  const repo = box.repo('repo');
  const origin = () => box.git(repo, 'config', 'remote.origin.url').stdout.trim();
  box.fails(['fix-remote'], /no remote called origin/, { cwd: repo });
  box.git(repo, 'remote', 'add', 'origin', 'https://user:s3cret@github.com/owner/my.repo');

  const refused = box.fails(['fix-remote'], /--yes/, { cwd: repo });
  assert.match(refused.stdout, /New origin: {5}git@github\.com:owner\/my\.repo\.git/);
  assert.doesNotMatch(refused.stdout + refused.stderr, /s3cret/);
  assert.match(origin(), /^https:/);

  box.ok(['fix-remote', '--yes'], { cwd: repo });
  assert.equal(origin(), 'git@github.com:owner/my.repo.git');
  assert.match(box.ok(['fix-remote'], { cwd: repo }), /already uses SSH/);
  box.git(repo, 'remote', 'set-url', 'origin', 'https://github.com.evil.example/owner/repo');
  box.fails(['fix-remote', '--yes'], /not an https:\/\/github\.com/, { cwd: repo });
});
