# oui

A small CLI for looking up MAC address vendors using the
[MACLookup API v2](https://maclookup.app/api-v2/documentation).

## Requirements

- **Prebuilt binary:** macOS (Apple Silicon or Intel), Windows (x64 or ARM64),
  or Linux (glibc, x64 or ARM64)
- **From source:** [Bun](https://bun.com) 1.4 or newer

## Install

### macOS / Linux

```bash
curl -fsSL https://raw.githubusercontent.com/Oatmeal4Breakfast/oui/main/install.sh | sh
```

### Windows

```powershell
irm https://raw.githubusercontent.com/Oatmeal4Breakfast/oui/main/install.ps1 | iex
```

Binaries are also available on
[GitHub Releases](https://github.com/Oatmeal4Breakfast/oui/releases). The
scripts install to `~/.local/bin` on macOS/Linux and
`%LOCALAPPDATA%\Programs\oui` on Windows. Set `OUI_INSTALL_DIR` or
`-InstallDir` to use another location.

The binaries are unsigned, so macOS Gatekeeper or Windows SmartScreen may warn
if you download them through a browser.

### From source

```bash
bun install
bun link
```

Use either the binary install or `bun link`, not both, so `PATH` resolution is
unambiguous. If `oui` isn't found after linking, add Bun's global bin directory
to your `PATH`:

```zsh
export PATH="$HOME/.bun/bin:$PATH"
```

## Usage

```bash
oui 00:1A:2B:3C:4D:5E
```

Full MAC addresses and six-digit OUI prefixes are both accepted. Separators
(`:`, `-`, `.`, spaces) are optional.

```bash
oui 001A2B
oui 00-1A-2B-3C-4D-5E A4:83:E7
```

Without linking, run it directly:

```bash
bun run index.ts 00:1A:2B:3C:4D:5E
```

Run `oui --help` for the available options.

## Updating

Replace an installed binary with the latest GitHub release:

```bash
oui upgrade
```

The download is verified against the release's `SHA256SUMS` before replacing the
binary. Updating is only available from an installed binary; when running from
source, use `git pull` and `bun install` instead.

## Releasing

Push a version tag matching the version in `package.json`:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The workflow in `.github/workflows/release.yml` builds the binaries, generates
`SHA256SUMS`, and attaches everything to the GitHub release. To build locally:

```bash
bun run build:binaries
```
