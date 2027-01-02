#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalogIndex, canonicalJson, STRICT_SEMVER_RE } from './build-index.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEGACY_GRANDFATHERED_PACKAGE_IDS = new Set([
  'mag',
  'mas',
  'obf',
  'occ',
  'oma',
  'rca',
  'agent-old-photo-workflow',
]);
const CANONICAL_NEW_PACKAGE_ID_RE = /^[a-z][a-z0-9]{1,}(?:-[a-z0-9]+){1,3}$/;
const { index } = buildCatalogIndex(repoRoot);

assert.equal(index.schema_version, 'opl_software_catalog_index.v1');
assert.equal(index.schema_track, 'v2_release');
assert.equal(index.catalog_id, 'public-registry:opl');

const referencedPayloads = new Set();
for (const entry of index.packages) {
  if (!LEGACY_GRANDFATHERED_PACKAGE_IDS.has(entry.package_id)) {
    assert.match(
      entry.package_id,
      CANONICAL_NEW_PACKAGE_ID_RE,
      `${entry.package_id} violates new package_id naming standard (must be 2-4 lowercase kebab-case words; see gaofeng21cn/opl-release docs/naming-and-versioning.md)`,
    );
    assert.ok(
      !entry.package_id.endsWith('-workflow'),
      `${entry.package_id} must not end with '-workflow' (see gaofeng21cn/opl-release docs/naming-and-versioning.md)`,
    );
  }
  assert.match(entry.manifest_sha256, /^sha256:[0-9a-f]{64}$/);
  assert.match(entry.manifest.source_repo ?? '', /^https:\/\/github\.com\/[^/]+\/[^/]+\.git$/, `${entry.package_id} must declare a canonical GitHub source_repo`);
  const publicationRef = entry.manifest.codex_surface?.configured_codex_plugin_carrier?.publication_ref;
  if (publicationRef) {
    assert.ok(publicationRef.startsWith('ghcr.io/') && publicationRef.includes(`/${entry.package_id}:`), `${entry.package_id} publication_ref must target its own package ID`);
  }
  assert.ok(!('content_lock' in entry.manifest), `${entry.package_id} must not retain legacy v1 content_lock`);
  assert.ok(
    !('plugin_payload_manifest_url' in (entry.manifest.codex_surface ?? {})),
    `${entry.package_id} must not retain legacy v1 codex_surface.plugin_payload_manifest_url`,
  );
  assert.ok(!('payload' in entry), `${entry.package_id} catalog entry must not inline payload`);
  assert.ok(!('allowlist' in entry), `${entry.package_id} catalog entry must not inline allowlist`);
  assert.ok(!('payload_path' in entry), `${entry.package_id} catalog entry must not emit legacy payload_path`);
  assert.ok(!('payload_sha256' in entry), `${entry.package_id} catalog entry must not emit legacy payload_sha256`);
  assert.ok(!('allowlist_path' in entry), `${entry.package_id} catalog entry must not emit legacy allowlist_path`);
  assert.ok(!('allowlist_sha256' in entry), `${entry.package_id} catalog entry must not emit legacy allowlist_sha256`);
  const v2Release = entry.manifest?.v2_release;
  const v2PayloadRef = v2Release?.payload_manifest_ref;
  assert.ok(v2Release?.version !== undefined && v2PayloadRef, `${entry.package_id} must declare v2_release with payload_manifest_ref`);
  assert.match(
    String(v2Release.version),
    STRICT_SEMVER_RE,
    `${entry.package_id} v2_release.version must use strict MAJOR.MINOR.PATCH SemVer`,
  );
  if (v2Release?.published_at !== undefined) {
    assert.ok(
      typeof v2Release.published_at === 'string' && Number.isFinite(Date.parse(v2Release.published_at)),
      `${entry.package_id} v2_release.published_at must be a valid ISO-8601 timestamp`,
    );
  }
  if (v2Release?.archive_bytes !== undefined) {
    assert.ok(
      Number.isSafeInteger(v2Release.archive_bytes) && v2Release.archive_bytes > 0,
      `${entry.package_id} v2_release.archive_bytes must be a positive integer`,
    );
  }
  if (v2Release?.unpacked_bytes !== undefined) {
    assert.ok(
      Number.isSafeInteger(v2Release.unpacked_bytes) && v2Release.unpacked_bytes > 0,
      `${entry.package_id} v2_release.unpacked_bytes must be a positive integer`,
    );
  }
  const v2PayloadPath = `packages/${v2PayloadRef}`;
  const v2PayloadAbs = path.join(repoRoot, v2PayloadPath);
  assert.equal(
    v2PayloadRef,
    `payloads/${entry.package_id}-${v2Release.version}.json`,
    `${entry.package_id} v2_release.payload_manifest_ref must match version`,
  );
  assert.ok(fs.existsSync(v2PayloadAbs), `${entry.package_id} v2_release payload is missing: ${v2PayloadPath}`);
  const v2Payload = JSON.parse(fs.readFileSync(v2PayloadAbs, 'utf8'));
  assert.equal(v2Payload.package_format, 'v2', `${entry.package_id} v2_release payload package_format must be v2`);
  assert.equal(v2Payload.package_id, entry.package_id, `${entry.package_id} v2_release payload package_id mismatch`);
  assert.equal(v2Payload.package_version, v2Release.version, `${entry.package_id} v2_release payload version mismatch`);
  assert.equal(v2Payload.source_repo, entry.manifest.source_repo, `${entry.package_id} v2_release payload source_repo mismatch`);
  assert.match(
    v2Release.payload_sha256 ?? '',
    /^sha256:[0-9a-f]{64}$/,
    `${entry.package_id} v2_release.payload_sha256 is required when payload_manifest_ref is declared`,
  );
  const crypto = await import('node:crypto');
  const expectedDigest = `sha256:${crypto.createHash('sha256').update(canonicalJson(v2Payload), 'utf8').digest('hex')}`;
  assert.equal(v2Release.payload_sha256, expectedDigest, `${entry.package_id} v2_release payload_sha256 mismatch`);
  assert.equal(entry.selected_version, v2Release.version, `${entry.package_id} selected_version must match v2_release.version`);
  assert.equal(entry.selected_payload_sha256, v2Release.payload_sha256, `${entry.package_id} selected_payload_sha256 must match v2_release.payload_sha256`);
  assert.equal(entry.schema_track, 'v2_release', `${entry.package_id} schema_track must be v2_release`);
  referencedPayloads.add(v2PayloadPath);
  assert.ok(['public', 'authorized_only'].includes(entry.visibility), `${entry.package_id} invalid visibility: ${entry.visibility}`);
}

const payloadsDir = path.join(repoRoot, 'packages', 'payloads');
const diskPayloads = fs.existsSync(payloadsDir)
  ? fs.readdirSync(payloadsDir).filter((name) => name.endsWith('.json')).sort().map((name) => `packages/payloads/${name}`)
  : [];
assert.deepEqual(
  diskPayloads,
  [...referencedPayloads].sort(),
  'packages/payloads/ must match active v2_release payload references 1:1 (no orphaned or legacy v1 payloads)',
);

const allowlistsDir = path.join(repoRoot, 'allowlists');
const diskAllowlists = fs.readdirSync(allowlistsDir).filter((name) => name.endsWith('.json')).sort();
assert.deepEqual(
  diskAllowlists,
  index.packages.map((entry) => `${entry.package_id}.json`).sort(),
  'allowlists/ must match packages/ 1:1',
);

const dailyReleasePath = path.join(repoRoot, 'daily-release-packages.json');
assert.ok(fs.existsSync(dailyReleasePath), 'daily-release-packages.json is missing');
const dailyReleaseIds = JSON.parse(fs.readFileSync(dailyReleasePath, 'utf8'));
assert.ok(Array.isArray(dailyReleaseIds), 'daily-release-packages.json must be a JSON array');
const expectedDailyReleaseIds = index.packages
  .filter((entry) => !['retired', 'development_only'].includes(entry.manifest?.publication_channel_admission))
  .map((entry) => entry.package_id)
  .sort();
assert.deepEqual(
  dailyReleaseIds,
  expectedDailyReleaseIds,
  'daily-release-packages.json must match all admitted catalog packages 1:1 in sorted order',
);

const indexPath = path.join(repoRoot, 'catalog-index.json');
assert.ok(fs.existsSync(indexPath), 'catalog-index.json is missing; run node scripts/build-index.mjs');
const actual = fs.readFileSync(indexPath, 'utf8');
const expected = canonicalJson(index);
assert.equal(actual, expected, 'catalog-index.json is out of date; run node scripts/build-index.mjs');

console.log(`Catalog validation passed: ${index.package_count} packages (${dailyReleaseIds.length} unified daily-release packages)`, index.counts_by_category);
