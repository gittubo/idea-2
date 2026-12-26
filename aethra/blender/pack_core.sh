#!/bin/sh
# Rebuild The Core's buildings and pack them for the game: sh blender/pack_core.sh [facades city shops]
cd "$(dirname "$0")/.." && T=${TMP_OUT:-$(mktemp -d)} && mkdir -p assets/core && for k in ${*:-facades city shops}; do ${BLENDER:-blender -b -P} blender/$k.py -- blender "$T" || exit 1; done
cp "$T"/*.webp assets/core/ 2>/dev/null
python3 - "$T" <<'P'
import base64, glob, os, sys
for p in glob.glob(sys.argv[1] + '/*.glb'):
    k = os.path.basename(p).split('.')[0]; open(f'assets/core/{k}.js', 'w').write(f'(window.VU_ASSETS=window.VU_ASSETS||{{}}).{k}="{base64.b64encode(open(p, "rb").read()).decode()}";'); print('packed', k)
P
