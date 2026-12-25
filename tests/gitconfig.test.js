import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSandbox } from './helpers.js';

const count = (text, part) => text.split(part).length - 1;
const START = '# >>> ghvm >>>';

test('use keeps existing content byte for byte, does not duplicate the block, and backs up once', (t) => {
  const box = createSandbox(t);
  box.add('personal');
  box.add('work');
  // CRLF line endings and a byte that is not valid UTF-8 must both survive.
  const original = Buffer.concat([
    Buffer.from('# mine\r\n[alias]\r\n\tst = status\r\n[user]\r\n\tname = Old '),
    Buffer.from([0xe9]),
    Buffer.from('\r\n\temail = old@example.com\r\n'),
  ]);
  fs.writeFileSync(box.globalConfig, original);
  for (const name of ['personal', 'personal', 'work', 'personal']) box.ok(['use', name]);

  const bytes = fs.readFileSync(box.globalConfig);
  assert.ok(bytes.subarray(0, original.length).equals(original));
  assert.equal(count(bytes.toString('latin1'), START), 1);
  const backups = fs.readdirSync(path.join(box.ghvmHome, 'backup'));
  assert.equal(backups.length, 1);
  assert.ok(fs.readFileSync(path.join(box.ghvmHome, 'backup', backups[0])).equals(original));
  assert.equal(box.email(box.repo('repo')), 'personal@example.com');
  assert.equal(box.git(box.root, 'config', 'alias.st').stdout.trim(), 'status');

  box.ok(['remove', 'personal', '--yes']);
  assert.ok(fs.readFileSync(box.globalConfig).equals(original), 'removing the block restores the file');
});
