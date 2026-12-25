#!/bin/sh
# Rebuild the machines and pack them for the game. Needs Blender 5.3 or newer: sh blender/pack.sh
# After editing a .blend by hand, export it as .glb and run only the python3 line on that file.
cd "$(dirname "$0")/.." && T=$(mktemp -d) && for k in ${*:-drone warden}; do
  ${BLENDER:-blender -b -P} blender/machine.py -- $k blender "$T" $([ $k = warden ] && echo 2048 || echo 1024) && python3 -c "import base64,sys; k,p=sys.argv[1:]; open('assets/oblivion/'+k+'.js','w').write('(window.VU_ASSETS=window.VU_ASSETS||{}).'+k+'=\"'+base64.b64encode(open(p,'rb').read()).decode()+'\";')" $k "$T/$k.glb"
done; echo "Preview pictures are in $T"
