<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/opl-catalog-logo-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="assets/branding/opl-catalog-logo.webp" />
    <img src="assets/branding/opl-catalog-logo.webp" alt="OPL Software Catalog 标志" width="132" decoding="async" />
  </picture>
</p>

<p align="center"><a href="./README.md">English</a> | <strong>中文</strong></p>

<h1 align="center">OPL 官方软件目录（<code>opl-catalog</code>）</h1>

**One Person Lab (OPL)** 生态的官方软件目录与确定性静态软件包索引仓库。

[`one-person-lab`](https://github.com/gaofeng21cn/one-person-lab)（OPL Framework）提供软件源协议、验签引擎与生命周期运行时；本仓库负责维护供 `opld` 目录同步（`opl sources list`、`opl pack install`）消费的官方软件目录元数据。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/opl-catalog-overview-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="assets/branding/opl-catalog-overview.webp" />
    <img src="assets/branding/opl-catalog-overview.webp" alt="OPL 官方软件目录架构总览" width="100%" decoding="async" loading="lazy" />
  </picture>
</p>

## 目录结构

| 目录 | 分类（`presentation.software_type`） | 内容 |
| --- | --- | --- |
| `packages/agents/` | `agent` | 标准领域智能体（Domain Agents） |
| `packages/applications/` | `application` | 独立的本地应用与工作流应用 |
| `packages/extensions/` | `extension` | 效率与协同扩展（如 `opl-flow`） |
| `packages/channels/` | `channel` | 外部通道连接器（微信等 Studio 原生内置通道位于 `opl-studio/plugins/channels/`） |
| `packages/dependencies/` | `dependency` | 内部运行时依赖包（`catalog_scope: host_component`） |
| `packages/payloads/` | — | 由 `payloads/<id>-<version>.json` 引用的固定版本 v2 载荷清单 |
| `allowlists/` | — | 软件包载荷路径白名单 |
| `keys/` | — | 发布者验签公钥 |
| `public-listings.json` | — | 受限软件包的可选公开摘要（绑定各软件源仓库） |
| `catalog-index.json` | — | 供单次 HTTP / ETag 同步使用的确定性 `opl_software_catalog_index.v1` 静态索引 |

## 可见性与访问控制

目录同时收录公开包与受限包的已发布元数据。受限包可将自身 Package ID 与精确源仓库登记至 `public-listings.json`，从而在 OPL 软件中心支持匿名浏览；索引会自动投射源仓库发布的中英文名称与简介（`public_summary`）。下载、安装或更新受限包仍需具备 GHCR 制品访问权限并通过 Framework 签名校验。

## 发布与溯源验证

[`daily-release-packages.json`](daily-release-packages.json) 统一纳管目录中全部已准入软件包（由 `scripts/validate-catalog.mjs` 强制执行 1:1 排序校验），所有软件中心上架软件包均遵循同一套 `daily_patch` 每日变更检测、目录投射与自动发布逻辑。

本仓 `main` 分支的校验工作流会对 `catalog-index.json` 生成不可篡改的 GitHub 制品溯源证明（Artifact Attestation），可通过以下命令独立核验：

```bash
gh attestation verify catalog-index.json \
  --repo gaofeng21cn/opl-catalog \
  --signer-workflow gaofeng21cn/opl-catalog/.github/workflows/validate-catalog.yml \
  --source-ref refs/heads/main \
  --source-digest <catalog-commit>
```

每个目录提交均完整保留当前有效载荷清单，`validate-catalog.mjs` 强制要求磁盘上的 `packages/payloads/` 与活跃的 `v1`/`v2_release` 引用严格 1:1 对应（零孤儿历史载荷）。

## 包 ID 与版本规范

- 新注册软件包须遵守 [OPL Package ID 与版本标准](https://github.com/gaofeng21cn/opl-release/blob/main/docs/naming-and-versioning.md)：使用 2–4 个单词的小写 `kebab-case`（`opl-*` 仅保留给平台核心组件，不再新增三字母缩写或 `-workflow` 后缀），且 `v2_release.version` 采用严格 `MAJOR.MINOR.PATCH` 语义化版本。
- 7 个既有兼容包 ID（`mag`、`mas`、`obf`、`occ`、`oma`、`rca`、`agent-old-photo-workflow`）保持冻结以保障存量用户平滑升级，由 `scripts/validate-catalog.mjs` 统一执行校验。

## 日常维护

修改任何包描述文件、载荷清单或路径白名单后，重新构建并校验静态索引：

```bash
node scripts/build-index.mjs
node scripts/validate-catalog.mjs
```
