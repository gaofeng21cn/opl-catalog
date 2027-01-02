# OPL Catalog Development & Agent Instructions

`opl-catalog` (`gaofeng21cn/opl-catalog`) is the read-only software catalog and signed package index for One Person Lab.

## Ownership & Boundaries

- **Read-Only Package Index**: Owns static consumer package metadata (`packages/`), public verification keys, and the deterministically generated `catalog-index.json`.
- **Separation of Duties**: Product implementation stays in product owner repositories; horizontal release orchestration stays in `gaofeng21cn/opl-release`; local runtime execution stays in `gaofeng21cn/one-person-lab`.
- **Zero Private Disclosure**: Never commit credentials, private repository identifiers, internal LAN addresses, or machine-specific filesystem paths into tracked catalog files.
- **Deterministic Index Parity**: `catalog-index.json` must exactly match `node scripts/build-index.mjs` canonical output, and `packages/payloads/` must match active `v2_release` payload references 1:1.

## Local Verification

Run before committing or opening a pull request:

```bash
node scripts/build-index.mjs
node scripts/validate-catalog.mjs
```
