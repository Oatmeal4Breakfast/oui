#!/bin/sh
# Install the oui CLI from GitHub Releases.
# Works on macOS and glibc-based Linux, on x64 and arm64.
set -eu

REPO="${OUI_REPO:-Oatmeal4Breakfast/oui}"
VERSION="${OUI_VERSION:-latest}"
INSTALL_DIR="${OUI_INSTALL_DIR:-$HOME/.local/bin}"

case "$(uname -s)" in
  Darwin) os="darwin" ;;
  Linux) os="linux" ;;
  *)
    echo "oui: unsupported operating system: $(uname -s)" >&2
    exit 1
    ;;
esac

case "$(uname -m)" in
  arm64 | aarch64) arch="arm64" ;;
  x86_64 | amd64) arch="x64" ;;
  *)
    echo "oui: unsupported architecture: $(uname -m)" >&2
    exit 1
    ;;
esac

asset="oui-${os}-${arch}"
base_url="${OUI_BASE_URL:-https://github.com/${REPO}/releases}"

if [ "$VERSION" = "latest" ]; then
  url="${base_url}/latest/download/${asset}"
else
  case "$VERSION" in
    v*) tag="$VERSION" ;;
    *) tag="v$VERSION" ;;
  esac
  url="${base_url}/download/${tag}/${asset}"
fi

echo "Downloading ${url}..."

tmp="$(mktemp "${TMPDIR:-/tmp}/oui.XXXXXX")"
trap 'rm -f "$tmp"' EXIT

if command -v curl >/dev/null 2>&1; then
  if ! curl -fsSL "$url" -o "$tmp"; then
    echo "oui: download failed" >&2
    exit 1
  fi
elif command -v wget >/dev/null 2>&1; then
  if ! wget -qO "$tmp" "$url"; then
    echo "oui: download failed" >&2
    exit 1
  fi
else
  echo "oui: curl or wget is required" >&2
  exit 1
fi

mkdir -p "$INSTALL_DIR"
install_path="${INSTALL_DIR}/oui"
chmod 755 "$tmp"
mv "$tmp" "$install_path"
trap - EXIT

echo "Installed oui to ${install_path}"

case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *)
    echo
    echo "Add ${INSTALL_DIR} to your PATH:"
    echo "  export PATH=\"${INSTALL_DIR}:\$PATH\""
    ;;
esac

"$install_path" --version 2>/dev/null || true
