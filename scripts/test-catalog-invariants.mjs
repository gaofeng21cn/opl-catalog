import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCatalogIndex, canonicalJson } from './build-index.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function copyCatalogToTemp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opl-catalog-test-'));
  for (const name of ['packages', 'allowlists', 'public-listings.json', 'daily-release-packages.json', 'catalog-index.json', 'scripts']) {
    fs.cpSync(path.join(repoRoot, name), path.join(tmp, name), { recursive: true });
  }
  return tmp;
}

test('INV-S04-28: validate-catalog rejects missing v2_release.payload_sha256', () => {
  const tmp = copyCatalogToTemp();
  try {
    const manifestPath = path.join(tmp, 'packages', 'applications', 'agent-old-photo-workflow.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    delete manifest.v2_release.payload_sha256;
    fs.writeFileSync(manifestPath, canonicalJson(manifest));
    const { index } = buildCatalogIndex(tmp);
    fs.writeFileSync(path.join(tmp, 'catalog-index.json'), canonicalJson(index));
    assert.throws(
      () => execFileSync('node', ['scripts/validate-catalog.mjs'], { cwd: tmp, stdio: 'pipe' }),
      /payload_sha256 is required/,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('INV-S04-28: buildCatalogIndex rejects non-strict v2_release.version', () => {
  const tmp = copyCatalogToTemp();
  try {
    const manifestPath = path.join(tmp, 'packages', 'applications', 'agent-old-photo-workflow.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.v2_release.version = '0.7.0-beta.1';
    fs.writeFileSync(manifestPath, canonicalJson(manifest));
    assert.throws(() => buildCatalogIndex(tmp), /strict MAJOR\.MINOR\.PATCH SemVer/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('INV-S04-29: buildCatalogIndex rejects unknown visibility instead of folding to public', () => {
  const tmp = copyCatalogToTemp();
  try {
    const manifestPath = path.join(tmp, 'packages', 'applications', 'agent-old-photo-workflow.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.visibility = 'private';
    fs.writeFileSync(manifestPath, canonicalJson(manifest));
    assert.throws(() => buildCatalogIndex(tmp), /unsupported visibility=private/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('INV-S10-10: catalog-index exposes explicit v2_release schema_track and aligned selected_* fields', () => {
  const { index } = buildCatalogIndex(repoRoot);
  assert.equal(index.schema_track, 'v2_release');
  for (const pkg of index.packages) {
    assert.equal(pkg.schema_track, 'v2_release');
    assert.equal(pkg.selected_version, pkg.manifest.v2_release.version);
    assert.equal(pkg.selected_payload_sha256, pkg.manifest.v2_release.payload_sha256);
    assert.ok(!('payload' in pkg));
    assert.ok(!('allowlist' in pkg));
    assert.ok(!('content_lock' in pkg.manifest));
    assert.ok(!('plugin_payload_manifest_url' in (pkg.manifest.codex_surface ?? {})));
    const payloadRef = pkg.manifest.v2_release.payload_manifest_ref;
    const payload = JSON.parse(fs.readFileSync(path.join(repoRoot, 'packages', payloadRef), 'utf8'));
    const digest = `sha256:${crypto.createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex')}`;
    assert.equal(pkg.selected_payload_sha256, digest);
  }
});
