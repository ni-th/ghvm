import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { replaceBlock } from '../src/gitconfig.js';
import { createSandbox } from './helpers.js';

const START = '# >>> ghvm >>>';

test('the block moves back to the end when settings were added after it', (t) => {
  const box = createSandbox(t);
  box.add('work');
  box.ok(['use', 'work']);
  fs.appendFileSync(box.globalConfig, '[user]\n\temail = late@example.com\n');
  const repo = box.repo('repo');
  assert.equal(box.email(repo), 'late@example.com');
  assert.match(box.ghvm(['current'], { cwd: repo }).stderr, /overrides profile "work"/);

  box.ok(['use', 'work']);
  assert.equal(box.email(repo), 'work@example.com');
  assert.match(box.readGlobal(), /late@example\.com/);
  assert.match(box.readGlobal(), /# <<< ghvm <<<\n$/);
});

test('a damaged block or a locked file is reported and nothing changes', (t) => {
  const box = createSandbox(t);
  box.add('work');
  const damaged = `[a]\n\tb = c\n${START}\n[d]\n\te = f\n`;
  fs.writeFileSync(box.globalConfig, damaged);
  box.fails(['use', 'work'], /damaged/);
  assert.equal(box.readGlobal(), damaged);
  assert.equal(box.state().active, null);
  assert.equal(fs.existsSync(`${box.globalConfig}.lock`), false);

  fs.writeFileSync(box.globalConfig, '');
  fs.writeFileSync(`${box.globalConfig}.lock`, '');
  box.fails(['use', 'work'], /locked/);
  assert.ok(fs.existsSync(`${box.globalConfig}.lock`), "another program's lock is not removed");
});

test('replaceBlock adds a missing final newline and keeps text on both sides', () => {
  const block = `${START}\nX\n# <<< ghvm <<<\n`;
  assert.equal(replaceBlock('a', block), `a\n${block}`);
  assert.equal(replaceBlock(`a\n${block}b\n`, block), `a\nb\n${block}`);
  assert.equal(replaceBlock(`a\n${block}`, ''), 'a\n');
});

test('a symlinked global config stays a symlink', (t) => {
  const box = createSandbox(t);
  box.add('work');
  const target = path.join(box.dir('dotfiles'), 'gitconfig');
  fs.writeFileSync(target, '# dotfiles\n');
  try {
    fs.symlinkSync(target, box.globalConfig, 'file');
  } catch (error) {
    if (error.code !== 'EPERM') throw error;
    t.skip('creating symlinks is not allowed here');
    return;
  }
  box.ok(['use', 'work']);
  assert.ok(fs.lstatSync(box.globalConfig).isSymbolicLink());
  assert.match(fs.readFileSync(target, 'utf8'), /# dotfiles\n# >>> ghvm/);
});
