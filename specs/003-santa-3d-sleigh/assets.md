# Assets: CC0 Models for the Sleigh Team

**Feature**: `003-santa-3d-sleigh` | **Date**: 2026-12-06 | **Research**: [research.md](./research.md) R3

## Chosen assets

| Piece    | Source file                         | Author     | Page (licence verified there)                                        | Licence evidence                                                                 | SHA-256 of the original                                            |
| -------- | ----------------------------------- | ---------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Sleigh   | Holiday Kit 2.0, `sled.glb` (+ `Textures/colormap.png`) | Kenney     | https://kenney.nl/assets/holiday-kit                                  | Page shows "CC0"; `License.txt` in the pack: "Creative Commons Zero, CC0"       | `4e33b581b495375c289b36fe60e4d53a3f8e2e7bd957a1b05185f17f101930d4` |
| Reindeer | `stag.glb` ("Stag", Ultimate Animated Animals) | Quaternius | https://poly.pizza/m/tQdzbZ1Cmw                                       | Page: "Public Domain (CC0)", metadata `"Licence":"CC0 1.0"`; Quaternius pack page lists CC0 | `3c2df7c13a3d37c8660684e46aa1e5a2bf7e91a9b279983921d48bd93d0b67ed` |
| Santa    | `santab.glb` ("Santa Claus 2")     | Lyricsz    | https://opengameart.org/content/santa-claus-2                         | OpenGameArt licence field: CC0                                                    | `402ddf64956360a627dc6db131788a57cf2a8cc51539b7ddc5da32f7329a0d4b` |
| Nose     | project-made sphere + glow sprite   | Santa Observer | -                                                                 | Project-made                                                                      | -                                                                  |

Rejected: every other sled/sleigh/reindeer/Santa found on Poly Pizza was CC-BY (not CC0). The
Poly Pizza "Santa" by Polygonal Mind (100Avatars) is marked CC0 there, but its upstream repository
has no licence file and adds a "do not sell" request, so it was not used. No CC0 combined sleigh
team or seated Santa exists in glTF form; the team is assembled at runtime (research R3).

## Geometry facts used by the layout

| File           | Forward axis | Up | Size (source units)                     | Notes                                         |
| -------------- | ------------ | -- | --------------------------------------- | --------------------------------------------- |
| `sleigh.glb`   | +Z (runner curl) | +Y | 0.62 W × 0.38 H × 1.0 L              | Small sled; scaled up in the layout.          |
| `reindeer.glb` | +Z (head, horns) | +Y | 2.56 W × 5.38 H × 4.84 L (horns incl.) | Skinned, 38 joints, clip `Gallop` (1 s loop). Feet at y = 0. |
| `santa.glb`    | +X (face, boots) | +Y | 1.33 × 2.77 H × 1.97 (T-pose arms on Z) | Standing; yaw −90° to face +Z.                |

## Processing (one-off, offline; not a project dependency)

Run in a scratch directory with `@gltf-transform/core`, `/functions` and `/extensions` 4.x
installed. Output: `apps/web/src/map/model/assets/{sleigh,reindeer,santa}.glb`.

```js
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, getBounds, resample, quantize } from '@gltf-transform/functions';
const [,, sled, stag, santa, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function run(inp, name, fn) {
  const doc = await io.read(inp);
  if (fn) await fn(doc);
  await doc.transform(dedup(), prune(), weld(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeWeight: 8 }));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const b = getBounds(scene);
  await io.write(`${out}/${name}.glb`, doc);
  console.log(name, 'bounds min', b.min.map(v=>v.toFixed(3)), 'max', b.max.map(v=>v.toFixed(3)),
    'anims', root.listAnimations().map(a=>a.getName()), 'nodes', root.listNodes().map(n=>n.getName()).slice(0,12));
}
await run(sled, 'sleigh');
await run(stag, 'reindeer', async (doc) => {
  for (const a of doc.getRoot().listAnimations()) if (a.getName() !== 'Gallop') a.dispose();
  await doc.transform(resample());
});
await run(santa, 'santa');
```

```bash
node process.mjs "Models/GLB format/sled.glb" stag.glb santab.glb <out-dir>
```

Result sizes: `sleigh.glb` 22 576 B, `reindeer.glb` 779 292 B, `santa.glb` 120 976 B; total
922 844 B (≤ 1 048 576, FR-013). Mesh simplification was tried on the reindeer and gave no
saving (already low-poly), so it is not applied.
