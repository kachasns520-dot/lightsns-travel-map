#!/bin/bash
set -e
ROOT=/root/ls-travel-map-probe
dist=$ROOT/dist/lightsns-pc-page-travel-map
rm -rf "$dist"
mkdir -p "$dist/backend" "$dist/frontend/vendor" "$dist/catalog"
cp "$ROOT/build/target/wasm32-wasip2/release/lightsns_pc_page_travel_map.wasm" "$dist/backend/module.wasm"
cp "$ROOT/src/manifest.json" "$dist/"
cp "$ROOT/src/module.js" "$ROOT/src/controller.js" "$ROOT/src/app.js" "$ROOT/src/module.css" "$dist/frontend/"
mkdir -p "$dist/frontend/pages"
cp "$ROOT/src/pages/"*.js "$dist/frontend/pages/"
cp "$ROOT/src/vendor/maplibre-gl.js" "$ROOT/src/vendor/maplibre-gl.css" "$ROOT/src/vendor/travel-style.json" "$ROOT/src/vendor/travel-style-sat.json" "$ROOT/src/vendor/bathymetry.json" "$ROOT/src/vendor/landcover.jpg" "$dist/frontend/vendor/"
mkdir -p "$dist/frontend/vendor/fonts"
cp "$ROOT/src/vendor/fonts/PlusJakartaSans.woff2" "$dist/frontend/vendor/fonts/"
cp "$ROOT/src/catalog/logo.svg" "$ROOT/src/catalog/cover.svg" "$dist/catalog/"
find "$dist" -type f -printf '%s %p\n' | sort -k2
