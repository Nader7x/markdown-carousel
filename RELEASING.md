# Releasing & Publishing Guide

This repository publishes **both** the **VS Code extension** (Visual Studio Marketplace, Open VSX, and downloadable `.vsix`) and the **Obsidian plugin** (GitHub Release assets compatible with **Obsidian Community Plugins** and **BRAT**) from a single release tag.

## Required Workspace Script Contract (For CI & Release)

The GitHub Actions workflows (`.github/workflows/ci.yml` and `.github/workflows/release.yml`) expect these workspace scripts:

- Root `package.json`:
  - `pnpm run typecheck`
  - `pnpm run test`
  - `pnpm run build`
- `packages/vscode/package.json`:
  - Package name: `@markdown-carousel/vscode`
  - `package` script: runs `vsce package` (producing a `.vsix` under `packages/vscode/`)
- `packages/obsidian`:
  - `build` outputs `packages/obsidian/main.js`, `packages/obsidian/manifest.json`, and `packages/obsidian/styles.css`.
- **Repository Root (Required by Obsidian & BRAT)**:
  - Keep `manifest.json` and `versions.json` at the **repository root**, kept byte-identical to `packages/obsidian/manifest.json` and `packages/obsidian/versions.json` (verified automatically in CI and Release).

## One-Time Repository Secrets Setup

Configure these secrets in **GitHub → Settings → Secrets and variables → Actions** (or inside the `vscode-marketplace` / `open-vsx` Environments):

| Secret | Target | Required? |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | GitHub Release + Build Provenance Attestation (Obsidian / BRAT + `.vsix`) | Automatic |
| `VSCE_PAT` | Visual Studio Marketplace (Azure DevOps PAT with `Marketplace (Manage)` scope) | Optional (skips cleanly if unset) |
| `OVSX_PAT` | Open VSX Registry (Cursor, Windsurf, VSCodium, Positron) | Optional (skips cleanly if unset) |

## How to Cut a Release

> **CRITICAL (Obsidian / BRAT Rule):** Release tags **MUST** be strict semver `X.Y.Z` **without** a leading `v` (e.g., `0.1.0`, `1.0.0`). Obsidian downloads `releases/download/<manifest.version>/main.js` directly.

1. Bump the version to `X.Y.Z` across:
   - `packages/vscode/package.json`
   - `packages/obsidian/manifest.json` and root `manifest.json` (must be byte-identical)
   - `versions.json` (map `"X.Y.Z"` to `minAppVersion`)
2. Commit and merge to `main` (ensure CI is green on both Linux and Windows).
3. Optional dry run: trigger **Actions → Release & Publish → Run workflow** with `version=X.Y.Z` and `dry_run=true`.
4. Tag and push:
   ```bash
   git tag -a 0.1.0 -m "0.1.0"
   git push origin 0.1.0
   ```
5. GitHub Actions automatically:
   - Validates version parity across VS Code, Obsidian, and `versions.json`
   - Runs full typecheck, tests, and production builds
   - Generates `SHA256SUMS.txt` and SLSA build provenance attestations
   - Publishes the GitHub Release with `main.js`, `manifest.json`, `styles.css`, `markdown-carousel-X.Y.Z.vsix`, and `SHA256SUMS.txt`
   - Publishes to Visual Studio Marketplace and Open VSX if `VSCE_PAT` / `OVSX_PAT` are configured.
