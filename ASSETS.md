# ASSETS.md

Everything in the game is generated in code, built by a script in this repository, or
generated locally. Third-party items are listed with their licence.

## Environment models (built in Blender by script)

| File (`public/models/`) | Build script | Triangles | Notes |
|---|---|---|---|
| `spruce_a.glb`, `spruce_a_lod1.glb` | `blender/build_spruce.py` | 2053 / 261 | vertex colours, no textures |
| `spruce_b.glb`, `spruce_b_lod1.glb` | `blender/build_spruce.py` | 1975 / 255 | vertex colours, no textures |
| `rock_a.glb`, `rock_b.glb`, `rock_c.glb` | `blender/build_rocks.py` (Poly Haven `dark_rock_02`, CC0) | 405 / 329 / 263 | embedded rock texture, see below |
| `lantern_post.glb` | `blender/build_lantern_post.py` (Poly Haven `wood_planks_grey`, CC0) | 676 | embedded wood texture (`blender/textures/wood_*.jpg`), see below |

The rock and wood textures embedded in those models were fetched through the Blender add-on's
Poly Haven library (https://polyhaven.com, all assets CC0). The exact asset ids are named in
the build scripts.

## Code-generated

Terrain, sky, snow detail texture, particles, glows and all audio are generated at run time
(`src/`). No audio files are shipped.

## Libraries

- three.js (MIT), Vite (MIT, build only), Playwright (Apache-2.0, tests only).
