# Aethra prototype

## The game (start here)

`game.html` is the single game. It replaces the separate world pages, which stay here for reference.

- **The Core**: the Arrival Plaza from the concept art. Safe zone with people to talk to, an upgrade station, a dance floor and three open World Gates.
- **Veladara**: find five relics. **Velocity**: two laps against three rivals. **Oblivion**: three waves of machines, then the Warden.
- Finished tasks pay Shards, which buy ranks for powers and the car. Shards are earned only: they cannot be bought, transferred or cashed out. Progress is kept in the browser (`vu-game-v1`).
- It is single player. Everyone you meet is a computer character.

| File | What it does |
| --- | --- |
| `game/engine.js` | Renderer, sky and light, mirror floors, corner and contact shadows, focus blur, quality tiers, solid objects |
| `game/people.js` | Realistic people, motion blending, foot placement, blinking and talking, crowds |
| `game/kit.js` | Buildings, terrain, grass, gates, particles |
| `game/core.js`, `veladara.js`, `velocity.js`, `oblivion.js` | The four places |
| `game/main.js`, `sound.js` | Player, camera, controls, HUD, saving, sound |

On foot: WASD to move, Shift to sprint, hold X to walk, Space to jump. The full list is in the pause menu.

To run it, serve this folder (`npx serve aethra`) and open `/game.html`. Models are stored as base64 `.js` files because the hosting page does not accept `.glb`.

### Speed

Press M in the game to show frames a second, draw calls and triangles.

- People, grass and props that are out of view are not drawn. Small still pieces that share a material are joined into one mesh (`joinLoose` in `game/kit.js`), and the four race cars share their parts.
- Shadows of still things are kept in a stored map and redrawn only when the shadow area moves on about 4 m (`bakeShadows` in `game/engine.js`). Mark a mesh `userData.still = true` only if it never moves.
- Cars use a lighter version in reflections, in shadows and far away. `blender/lighter.mjs` adds it to a model.
- Model geometry is stored as deflated 16-bit data. After you rebuild any model, run `node blender/squeeze.mjs <file.js>` on it (run `lighter.mjs` first if it needs a lighter version). Unpacked models still load.
- `./bundle.sh <folder with three and esbuild in node_modules> <output folder>` makes the page players load, with all the code in one file. Copy `assets`, `planets` and `world` next to it.

### Blender

Oblivion's machines are original models made in Blender. Open `blender/drone.blend` or `blender/warden.blend` (Blender 5.3 or newer) to look at them or change them. `blender/machine.py` builds both from scratch, and `sh blender/pack.sh` rebuilds them and packs them for the game. That overwrites the `.blend` files, so save hand edits under a new name.

Veladara's scenery is made in Blender too. `sh blender/pack_valley.sh [mountains flora ruins]` rebuilds and packs it (set `BLENDER` as above).

| Script | Makes | Notes |
|---|---|---|
| `mountains.py` | `mountains.js`, `valley.js` | Rock is pushed up while simulated rivers cut it down. `valley.js` is the height map the walkable ground follows, so it meets the far mountains. |
| `flora.py` | `flora.js` | Two pines, their far-away version, daisies, lupins, poppies, a shrub. |
| `ruins.py` | `ruins.js` | Arches, columns, a wall, a standing stone, three mossy rocks. One shared texture. |

Each script saves an editable `.blend` beside it. The flower and pine cards come from modelled needles and petals, kept hidden in `flora.blend`.

The Core's buildings: `sh blender/pack_core.sh [facades city shops]` (`city` uses the wall pictures from `facades`; to run it alone, point `TMP_OUT` at a folder that has them).

| Script | Makes | Notes |
|---|---|---|
| `facades.py` | `assets/core/*.webp` | Four modelled walls (stone, brick, glass, metal fins) and a plain trim, photographed as 16 x 16 m tiles. The see-through part of the colour picture is the glass. Window sizes must match `skins` in `game/core.js`. |
| `city.py` | `city.js` | Seven skyscrapers, the Core tower and one curved plaza building. |
| `shops.py` | `shops.js` | Six furnished shops with their light baked in. Players can look in but not go in. |

Velocity's city: `sh blender/pack_street.sh` runs `street.py`, which needs the wall pictures and the shops, so build those first with `TMP_OUT` set to the same folder for both commands. It makes `assets/velocity/street.js`: six street blocks, light versions of the six shops, the grandstand, gantry, lamp, fence post, railway and train. The skyline reuses The Core's seven towers. `build.py` holds the walls, ledges and beams that `city.py` and `street.py` share.

Oblivion's land: `sh blender/pack_volcano.sh [volcano basalt]`. `volcano.py` shapes the crater, four volcanoes and the lava streams; `basin.js` is the height map the walkable ground follows, so it meets the far land. `basalt.py` makes the columns, cliffs, boulders, broken crust, wrecked tower and buried rib, with two shared sets of baked pictures (about three minutes). `land.py` holds the erosion and noise that `mountains.py` and `volcano.py` share.

### Credits for the game

- People and motion capture: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) Microsoft Corporation, MIT licence. Converted and reduced. `hd*.js` are the sharper copies used for the player, `p*.js` the lighter ones for the crowd.
- Jumps and some other motion: [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), created with funding from NSF EIA-0196217. Retargeted.
- Race car: [CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), (c) 2024 Darmstadt Graphics Group GmbH, model and textures by Eric Chadwick, CC BY 4.0. Simplified, repainted, logos removed.
- Rocks, trees, ferns, fort, cafe tables, planters, coffee cart, ground surfaces and skies: [Poly Haven](https://polyhaven.com), CC0.
- Globe map: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0.
- Font: Exo 2, SIL Open Font License (`assets/fonts/exo-2-OFL.txt`). Rendering: three.js, MIT.

A playable browser prototype of Aethra, a shared virtual universe with face-scanned avatars, street racing and elemental powers. This folder is separate from the Northpine marketing files in the rest of the repo.

The browser version tests gameplay. The realistic product (photoreal city, MetaHuman faces from a phone scan) is planned in Unreal Engine 5; see the design document and `../aethra-unreal/`.

## Play

Open `index.html` in a modern browser. It loads Three.js r128 and three add-ons (GLTFLoader, SkeletonUtils, Sky) from public CDNs, and the two characters from `models/`. It works with a keyboard and mouse, a touchscreen or a gamepad. Progress saves in the browser under the key `aethra-save-v1`.

## What's in it

- Two motion-captured characters (woman or man) that idle, walk, run and dance
- Neon Haven in late-afternoon daylight: sun shadows, sky reflections, glass, brick, stone and concrete buildings, asphalt roads with markings, street lights and trees
- Moving traffic you can stop and take, parked cars, pedestrians and a street party in the plaza
- Shop fronts with signs and awnings, bus shelters, bins, hydrants and plaza bollards
- Solid world: people, cars, drones and projectiles collide with buildings, tree trunks, street lights, street furniture, the fountain, other people and car bodies; the camera stays out of walls
- Street race against 3 rivals, with Shard stakes and Clean or Power mode
- Five elements (Fire, Air, Ice, Earth, Lightning) that unlock at levels 1–5 and rank up to 5
- Rogue drones (levels 1–10); beating ones above your level pays up to 3× XP
- Garage for power ranks, car paint and engine upgrades

Shards are earned only. Nothing in the prototype uses real money.

## Avatar Lab

`avatar-lab.html` shows the two characters built from atoms: 16,000 points per body (6,000 on phones), each pinned to a spot on the skin and coloured from the real texture. Atoms bond into molecules, one per bone, and molecules fuse into the solid body. Each frame, every atom follows its bones (linear blend skinning) through a spring, which keeps motion smooth. Buttons assemble the bodies from a cloud, break them apart, switch between the three stages and play idle, walk, run or dance.

## Character files

`models/soldier.js` and `models/michelle.js` are the Soldier and Michelle `.glb` models from the three.js examples, stored as base64 so they load as scripts. Both are Mixamo characters. Mixamo allows use in projects but not redistribution as standalone files; replace them with Aethra's own characters before any public release.

## World Weaver

`world-weaver.html` weaves five scenes from The Virtual Universe concept art (`world/`: the universe map, The Core, the Arrival Plaza, the World Gates and the Space Docks) using the same atoms → molecules → solid principle. Each picture becomes about 180,000 atoms (70,000 on phones) coloured from the art, which stream in from a cosmic cloud, starting at the centre and weaving outward. Atoms then bond into molecules of 12 × 12 atoms, and molecules fuse into a diorama whose depth is estimated from the picture. It's a 2.5D diorama: you can turn it to look in, but not walk behind it.

## Universe Flight

`universe-flight.html` is a cockpit-view flight through a real-looking star system. The Core sits at the centre with the ten worlds where they are on the master map, each a planet with a real surface photo, a day and night side, clouds or city lights, and a glowing atmosphere. Velocity has rings, Oblivion glows with lava, and the Orbital Station is a rotating habitat ring. Planets are not walls: fly into a planet's atmosphere and the sky turns from black to that world's colour, the ship slows, and a **Walk on {world}** button opens that world in `worlds.html`. **Take off** points you back to space. Controls: W/S throttle, Shift boost, mouse or arrow keys to steer, A/D roll; a touch joystick with THRUST, BRAKE and BOOST buttons; or a gamepad. The Autopilot list flies you to any world.

## Worlds

`worlds.html` lets you walk all eleven worlds as the woman or the man. **Veladara** is the first world rebuilt for realism: a photographed sky lights it, and it is made of scanned trees, boulders, grass, ferns, cliffs and stone fort ruins with real ground textures. The other ten are still the earlier simple-shape versions and will be converted the same way. Open it with a world id in the hash (`#nexus`, `#kahem`, and so on) or pick one from the list. Each world takes its colours from its part of the master map. Worlds appear complete when you arrive. The player's planted foot is kept on the ground surface each frame, so feet don't sink into slopes or floors.

- **The Core:** the hub tower, a holographic globe and ten World Gates. Walk into a gate to travel.
- **Orbital Station:** a hangar deck, docked ships and a planet beyond the windows.
- **Nexus:** a lit neon metropolis.
- **Veladara:** a valley of scanned trees and boulders, ringed by cliffs, with the ruins of a stone fort.
- **Kahem:** pyramids, obelisks and ruins in the dunes.
- **Frostborn:** ice spikes, pines, a frozen lake and an outpost, with snow falling.
- **Evermore:** a street of houses, a lake and a skyline.
- **Astra:** crystals, glass domes and craters, with low gravity.
- **Velocity:** an oval race track with boost pads.
- **Oblivion:** lava pools, spires and a citadel.
- **Zephyr:** a dense forest, a giant world tree and glowing mushrooms.

Everything is solid: walls, trees, crystals and pillars stop you, and the camera stays out of walls. Each world has a gate back to The Core.

## Asset credits

- Veladara's models, ground textures and sky (`assets/veladara/`) are from Poly Haven (CC0): island_tree_02, boulder_01, grass_medium_01, fern_02, modular_fort_01, mountainside, aerial_grass_rock and kloofendal_48d_partly_cloudy_puresky. They were simplified and their textures resized for the web.
- Planet, sun and Milky Way textures (`planets/`) are from Solar System Scope, licensed CC BY 4.0, which requires this credit.
