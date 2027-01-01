#!/bin/sh
# Builds the text effects engine to WebAssembly, for the tools in this repo.
# Needs Rust with the wasm32-wasip1 target (rustup target add wasm32-wasip1).
set -e
cd "$(dirname "$0")/crate"
cargo build --release --locked --target wasm32-wasip1
cp target/wasm32-wasip1/release/ttfx_web.wasm ../ttfx.wasm
