#!/bin/sh
# Rebuild Velocity's streets. TMP_OUT must hold what pack_core.sh made: TMP_OUT=/tmp/city sh blender/pack_core.sh && TMP_OUT=/tmp/city sh blender/pack_street.sh
cd "$(dirname "$0")/.." && : "${TMP_OUT:?set TMP_OUT to the folder pack_core.sh used}" && mkdir -p assets/velocity && ${BLENDER:-blender -b -P} blender/street.py -- blender "$TMP_OUT" || exit 1
python3 - "$TMP_OUT" <<'P'
import base64, sys
open('assets/velocity/street.js', 'w').write('(window.VU_ASSETS=window.VU_ASSETS||{}).street="' + base64.b64encode(open(sys.argv[1] + '/street.glb', 'rb').read()).decode() + '";')
P
