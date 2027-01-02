import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildCatalogIndex, writeTextAtomicSync } from '../scripts/build-index.mjs';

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

test('v2-only slimming: buildCatalogIndex omits legacy payload and allowlist blobs and fields', () => {
  const { index } = buildCatalogIndex(repoRoot);
  assert.equal(index.schema_version, 'opl_software_catalog_index.v1');
  assert.equal(index.schema_track, 'v2_release');
  assert.equal(index.catalog_id, 'public-registry:opl');
  assert.equal(index.package_count, index.packages.length);
  assert.ok(index.package_count > 0);
  for (const entry of index.packages) {
    assert.equal(entry.schema_track, 'v2_release');
    assert.equal(entry.selected_version, entry.manifest.v2_release.version);
    assert.equal(entry.selected_payload_sha256, entry.manifest.v2_release.payload_sha256);
    for (const removed of ['payload', 'payload_path', 'payload_sha256', 'allowlist', 'allowlist_path', 'allowlist_sha256']) {
      assert.equal(Object.hasOwn(entry, removed), false, `${entry.package_id} unexpectedly contains ${removed}`);
    }
    assert.equal(Object.hasOwn(entry.manifest, 'content_lock'), false);
    assert.equal(Object.hasOwn(entry.manifest.codex_surface ?? {}, 'plugin_payload_manifest_url'), false);
    assert.ok(entry.manifest.codex_surface?.configured_codex_plugin_carrier, `${entry.package_id} missing configured_codex_plugin_carrier`);
  }
});
