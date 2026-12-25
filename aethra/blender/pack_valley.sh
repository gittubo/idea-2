#!/bin/sh
# Rebuild Veladara's scenery and pack it for the game: sh blender/pack_valley.sh [mountains flora ruins]
cd "$(dirname "$0")/.." && T=$(mktemp -d) && for k in ${*:-mountains flora ruins}; do ${BLENDER:-blender -b -P} blender/$k.py -- blender "$T" || exit 1; done
python3 - "$T" <<'P'
import base64, glob, os, sys
for p in glob.glob(sys.argv[1] + '/*.glb') + glob.glob(sys.argv[1] + '/*.bin'):
    k = os.path.basename(p).split('.')[0]; open(f'assets/veladara/{k}.js', 'w').write(f'(window.VU_ASSETS=window.VU_ASSETS||{{}}).{k}="{base64.b64encode(open(p, "rb").read()).decode()}";'); print('packed', k)
P
echo "Preview pictures are in $T"
