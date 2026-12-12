import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { writeTextAtomicSync } from '../scripts/build-index.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('SM-060a: writeTextAtomicSync persists via sibling temp + fsync + rename without leftover tmp files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opl-catalog-sm060a-'));
  try {
    const target = path.join(dir, 'catalog-index.json');
    writeTextAtomicSync(target, '{"v":1}\n');
    writeTextAtomicSync(target, '{"v":2}\n');
    assert.equal(fs.readFileSync(target, 'utf8'), '{"v":2}\n');
    assert.deepEqual(fs.readdirSync(dir), ['catalog-index.json']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SM-060a: validate-catalog workflow protects refs/heads/main from cancel-in-progress interruption', () => {
  const wf = fs.readFileSync(path.join(repoRoot, '.github', 'workflows', 'validate-catalog.yml'), 'utf8');
  assert.match(wf, /cancel-in-progress:\s*\$\{\{\s*github\.ref\s*!=\s*'refs\/heads\/main'\s*\}\}/);
});
