# Launch film in Blender

Renders part of the launch film with Blender Cycles. No window opens and no
picture is made by AI: flight, cameras, sun, smoke and flame all come from the
simulation.

Needs Blender 5.2, Chrome or Edge, Node 20 or newer, and an NVIDIA card.
Allow about 10 GB of free disk space for 10 seconds at 1920x1080.

```
npm install
npm install --prefix tools/film
node tools/film/render.mjs --check
node tools/film/render.mjs --from 0 --to 10
```

`--check` lists the Blender and the graphics cards it found and renders nothing.
The second command makes 10 seconds of liftoff twice, with Blender and with the
simulation, and puts them side by side in `renders/film/`. Run it again after an
interruption and it carries on. After an update of the project
it starts again, so that one film never mixes two looks. Options are at the top of `render.mjs`.

| file | role |
|---|---|
| `render.mjs` | runs everything, in batches, one Blender for each big card |
| `bake.mjs` | exports the scene, clouds, smoke, flame, cameras and sun from the simulation |
| `film.py` | the Blender side: light, sky, haze, materials, rendering |
| `steady.py` | takes the flicker out of finished frames by averaging each with its neighbours along the movement |

Tried so far: liftoff only. Not there yet: sea, stage
separation, re-entry plasma, Earth from orbit, picture in picture and the
broadcast graphics. The clouds are the
simulation's own, as volumes, finest within 7 km of the camera at mid-shot; a
shot that travels further needs them exported in shorter pieces.
