# Project 3: Graphics-BLINK
**A Computer Graphics festival of light and art** — Jared Krekeler

A WebGL2 light + color + texture "show" for a 3D model, built on the course starter code.

## Run it
Browsers block `file://` pages from loading other files, so serve the folder:

```sh
python3 -m http.server 8000     # then open http://localhost:8000
```

## The four levels (tabs on the right)
| Tab | What it does |
|-----|--------------|
| **1 · Light** | Blinn/Phong lighting in the fragment shader: ambient + directional + point + spot. Toggle lights, switch Blinn ↔ Phong, change the texture. |
| **2 · Controls** | Full UI: every light's color, intensity and position, material (matte / shiny / highlight color), two textures with a blend slider, tint, tiling, or load your own image. |
| **3 · Effects** | Six fragment shaders swapped with `gl.useProgram()`, each with its own parameters: neon wireframe, nearest-vertex mosaic, black-becomes-color, barycentric zones, split lights (per-vertex flag attribute), toon shading. |
| **4 · Party** | An 8-scene show on a 120 BPM beat clock that reuses the Level 3 shaders, with music synthesized live (Web Audio). Mouse = rainbow light, click = flash + hue shift, keys 1–8 / N / A / Space. |

Camera: drag = orbit · Shift/right-drag = pan · wheel = zoom · `R` = reset.

## Files
| File | Purpose |
|------|---------|
| `index.html`, `style.css` | Page, header (title, name, instructions) and panel layout |
| `main.js` | Startup, geometry "un-sharing", level panels, render loop, uniform uploads |
| `config.js` | Default state and the description of every effect's parameters |
| `show.js` | Level 4 beat clock, the 8 scenes, interaction |
| `audio.js` | Web Audio synthesizer (kick, clap, hat, bass, arp, pad) |
| `ui.js`, `textures.js` | Control builders; procedural textures |
| `shaders/basic.vert` | Shared vertex shader (adds barycentric coords, vertex ids, group flag) |
| `shaders/common.glsl` | Inputs, texture blend, Blinn/Phong light model; prepended to every fragment shader |
| `shaders/phong.frag` | Levels 1–2 |
| `shaders/fx-*.frag` | Level 3 / 4 effects |
| `obj-loader.js`, `helpers.js`, `lib/` | Provided by the starter |

## Credits
- **WWI airplane** (`airplane.obj`): by Kala1987, CC0, from [OpenGameArt](https://opengameart.org/content/ww1-wwi-airplane-model-obj); texture coordinates added by box projection.
- **Fleur-de-lis** (`fleur-de-lis.obj`): made for this project (2D outline inflated with a distance field, meshed with marching cubes).
- **gl-matrix**: Brandon Jones and Colin MacKenzie IV, MIT license.
- Music and the extra textures are generated in code.
- Starter code developed with Claude Code by the course instructor.
