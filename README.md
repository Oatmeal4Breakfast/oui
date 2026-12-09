# oui

A small Bun CLI for looking up MAC address vendors using the
[MACLookup API v2](https://maclookup.app/api-v2/documentation).

## Requirements

- [Bun](https://bun.com) 1.4 or newer

## Install

```bash
bun install
```

Optionally link the command globally:

```bash
bun link
```

## Usage

```bash
bun run index.ts 00:1A:2B:3C:4D:5E
```

Once linked, use `oui` directly:

```bash
oui 00:1A:2B:3C:4D:5E
```

Pass multiple addresses or just a six-digit OUI prefix:

```bash
oui 001A2B 3C:5A:B4:00:00:00
```

Input is case-insensitive and accepts `:`, `-`, `.`, and spaces as
separators. Longer input is matched by its first six hex digits.

### Options

| Option            | Description                        |
| ----------------- | ---------------------------------- |
| `-j`, `--json`    | Print the raw API response as JSON |
| `--no-color`      | Disable colored output             |
| `-h`, `--help`    | Show help                          |
| `-v`, `--version` | Show the version                   |

Set `NO_COLOR=1` to disable colors, or `FORCE_COLOR=1` to force them.
`MACLOOKUP_API_BASE` can override the API base URL.

### Example output

```
  00:1A:2B:3C:4D:5E  ·  MA-L
  ────────────────────────────────────────────────────────────
  Company   Ayecom Technology Co., Ltd.
  Country   TW
  Address   No. 25, R&D Road 2, Science-Based Industrial Park,
            Hsinchu 300, TW
  Block     00:1A:2B:00:00:00 – 00:1A:2B:FF:FF:FF
  Type      MA-L  ·  16,777,215 addresses
  Updated   2015-11-17
```

## Development

```bash
bun run dev 00:1A:2B:3C:4D:5E  # run locally
bun test                       # run tests
bun run typecheck              # type check
bun run fmt                    # format
```
