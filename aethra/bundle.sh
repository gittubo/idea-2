#!/bin/sh
# Builds the page players load: all the code in one small file, without the parts of three.js the game never uses.
# game.html keeps loading the plain files, so nothing needs building while you work on it.
# Usage: ./bundle.sh <folder that has node_modules/three@0.170.0 and node_modules/esbuild> <output folder>
set -e
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$2/game"
NODE_PATH="$1/node_modules" "$1/node_modules/.bin/esbuild" "$here/game/main.js" --bundle --minify --format=esm --target=es2022 --alias:three/addons=three/examples/jsm --legal-comments=none --banner:js="/* Includes three.js, MIT licence, Copyright 2010-2024 three.js authors. https://threejs.org */" --outfile="$2/game/bundle.js"
sed -e '/<script type="importmap">/d' -e 's#src="game/main.js"#src="game/bundle.js"#' "$here/game.html" > "$2/index.html"
