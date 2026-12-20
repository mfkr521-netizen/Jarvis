#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
NODE_VERSION="22.23.0"
RUST_VERSION="1.89"

case "$(uname -m)" in
    x86_64)
        NODE_ARCH="x64"
        ;;
    aarch64|arm64)
        NODE_ARCH="arm64"
        ;;
    *)
        echo "Unsupported build architecture: $(uname -m)" >&2
        exit 1
        ;;
esac

NODE_NAME="node-v${NODE_VERSION}-linux-${NODE_ARCH}"
NODE_ROOT="${HOME}/.local/node"
CARGO_HOME="${HOME}/.cargo"
RUSTUP_HOME="${HOME}/.rustup"
mkdir -p "${NODE_ROOT}"
mkdir -p "${CARGO_HOME}" "${RUSTUP_HOME}"
curl --fail --location --silent --show-error \
    "https://nodejs.org/dist/v${NODE_VERSION}/${NODE_NAME}.tar.xz" \
    | tar -xJ -C "${NODE_ROOT}"

export CARGO_HOME RUSTUP_HOME
export PATH="${NODE_ROOT}/${NODE_NAME}/bin:${CARGO_HOME}/bin:${HOME}/.local/bin:${PATH}"
command -v uv >/dev/null || {
    echo "uv is required; install it in the Render environment before building." >&2
    exit 1
}
command -v rustup >/dev/null || {
    echo "rustup is required to build the OpenJarvis Rust extension." >&2
    exit 1
}
rustup toolchain install "${RUST_VERSION}" --profile minimal
rustup default "${RUST_VERSION}"

cd "${ROOT_DIR}/frontend"
npm install --global "$(node -p 'require("./package.json").packageManager')"
npm ci --ignore-scripts
npm run build

cd "${ROOT_DIR}"
uv sync --frozen --no-dev --extra server --extra inference-google --group desktop-native
.venv/bin/python -c "import openjarvis_rust"
test -s src/openjarvis/server/static/index.html
