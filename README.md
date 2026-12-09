# oui

A small Bun CLI for looking up MAC address vendors using the
[MACLookup API v2](https://maclookup.app/api-v2/documentation).

## Requirements

- [Bun](https://bun.com) 1.4 or newer

## Install

```bash
bun install
bun link
```

If `oui` isn't found after linking, add Bun's global bin directory to your
`PATH`:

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
