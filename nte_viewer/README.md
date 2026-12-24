# Mint Studio

[Open the viewer](https://androochen.com/nte_viewer/) · [Reference viewer](https://lacrivrs.studio-webviewer.cc/)

This independent Three.js page has two local model slots, [Mint](https://androochen.com/nte_viewer/#mint) and [Nitsa](https://androochen.com/nte_viewer/#nitsa). The first visit shows an original sprout robot so the controls work before loading a file. It contains no game models or animations. There is no game character catalog, access to the reference service or dependency on the existing Lantern Lane reconstruction.

## Open Mint or Nitsa

1. Obtain a copy you have permission to use. Read the terms on the [Mint (薄荷)](https://www.aplaybox.com/details/model/jlThXlKZdLwM) and [Nitsa (妮夏)](https://www.aplaybox.com/details/model/5ovELNiyg7Dy) MMD listings. Both pages specify credit and use restrictions. A PlayBox account may be required.
2. Choose **Models → Mint** or **Models → Nitsa**, then **Choose files** or drop a file on the stage. For MMD, select a ZIP containing a PMX or PMD model with its texture folders. On supported browsers, **Choose folder** accepts the unpacked model folder and preserves the relative texture paths. Select just one character’s folder at a time. Loose files work when every texture has a unique filename. Use only trusted files.
3. Include compatible VMD motions in the ZIP or use **Motion → Add motion**. For binary glTF, use a self-contained GLB with embedded clips or add another GLB with matching node names. The viewer cannot infer missing animation data.
4. Choose **Expressions** to adjust the available shape keys, or **Outfit** to select a model file, a named clothing group or accessories. For models with many controls, search by the original clip or morph names. Some models use morphs for clothing.
5. Optional **Remember on this device** stores a snapshot of the selected files and active model in this browser's IndexedDB. Save each character separately. Switching slots keeps the files for this tab and rebuilds only the active rig. Save again after adding assets to update the selected character. **Unload model** clears the current stage. **Forget saved files** removes only the current character’s saved snapshot. The other character stays intact. Other scripts on the same origin can access browser storage. Avoid saving on a shared device.

Drag to orbit. Shift-drag or right-drag to pan. On touchscreens use two fingers to pan and pinch to zoom. The wheel and + / − also zoom. Press R to reframe, L to lock, Space to play or pause, S to stop, comma or period to step 1/30 second, brackets to adjust speed, H to hide the interface and P for a PNG. The Scene panel controls transparent export. Press ? for help.

## Asset rights and practical limits

- Both PlayBox listings identify the model source as 异环, rigging as 矩阵映画 and copyright as Hotta Studio. The required model credit is **模型：异环/矩阵映画**. The listings permit adjustments including rig and material optimization. They prohibit secondary distribution, commercial use and extracting parts or textures. The English distribution panels also restrict use outside video production. Confirm your intended use is permitted before importing files. These MMD releases may differ from the in-game rigs.
- The [publisher's fan content guidelines](https://nte.perfectworld.com/en/article/news/gamebroad/20261113/265053.html) cover models and exclude direct extraction and redistribution. [Creator recruitment](https://nte.perfectworld.com/en/article/news/gameevent/20260324/261416.html) mentions 3D materials for approved creators. That application window ended May 24, 2026. No verified grant for publishing the original Mint or Nitsa meshes, textures, outfits, or animations was found. Contact nte.contactus@perfectworld.com about specific web redistribution rights. A motion author may require separate credit and permission.
- A publicly served model can be downloaded by visitors. Converting it to GLB does not change those restrictions. Leave proprietary files out of Git and the Pages output. No extracted assets, game audio, reference code or reference shaders ship here.
- Local import cannot verify a model's identity or its license. The selected character determines the slot. Extra models in one import are treated as outfits for that character. There is no cross-rig retargeting, physics simulation, combat VFX, audio, embedded game camera playback or exact reproduction of the game's proprietary shading.
- Use ZIP with standard UTF-8 paths and preserved folder structure. Encrypted, nested, RAR and 7z archives are unsupported. The import budget is 256 MiB of selected supported files per batch, checked against declared ZIP sizes. Decoded textures, animation tracks and morph buffers can require substantially more RAM. Reduce texture sizes and the number of morphs if a phone runs out of memory. WebGL 2 is required.

## Reference investigation

Reviewed December 23, 2026 using the public page, browser interactions, response metadata, visible credits and shipped production modules. The deployed bundles are minified. The findings describe that build. No asset payloads were extracted for reuse.

| Observation | Evidence and boundary |
| --- | --- |
| App shell | The HTML loads theme code, Vite modules, CSS, Figtree and Material Symbols. The About panel credits Three.js, Blender, meshoptimizer, glTF Transform, sharp and Cloudflare R2. These are author-reported tools. |
| Requests | In a Chromium session opening the model picker and selecting Mint, the app requested 25 binary responses from `assets.lacrivrs.studio-webviewer.cc/d/…` with about 9.50 MB in reported content lengths, including the catalog and picker resources. Four large requests in the selection burst totaled about 8.22 MB. Browser caching, transfer encoding and selections affect this. The main origin also attempted a Cloudflare analytics beacon. |
| Formats | The public `main-BMWNKmFt.js` refers to a logical model manifest. `assets-ppt6zn3z.js` handles opaque resources, progress and optional gzip. `viewer-BsaXLhjC.js` uses the glTF loader with meshopt, separate animation GLBs, material packs and bitmap decoding. The binary response type alone does not identify an individual file. |
| Rendering | The viewer module modifies Three.js shader chunks with `onBeforeCompile`. It includes toon lighting, face direction and signed-distance masks, a hair depth shadow pass, moving hair highlights, rim and emissive terms, bloom and depth-of-field code. Presence of a shader path does not establish that Mint uses it on every frame. |
| Mint | The reference UI reported 54,034 vertices, 339 bones, 213 face shapes, 395 animation entries and a 10.3 MB download estimate. This UI estimate and observed HTTP byte counts measure different things. The MMD release need not contain those tracks or shape keys. |
| Client vs service | Browser code handles camera input, timeline and speed, pose evaluation, material changes, expressions, rendering and PNG capture. Selecting an uncached model, outfit or clip can require additional network reads. The inspected flow showed asset delivery with no remote frame rendering or per-frame pose API. A frontend trace cannot establish all backend behavior. |

## This implementation

| File | Responsibility |
| --- | --- |
| `viewer.js` and `studio.css` | Responsive panel layout, touch and keyboard shortcuts, transport, runtime model statistics and file selection. The camera reserves room for visible panels. Reduced-motion users start paused. |
| `stage.js` | WebGL renderer, perspective camera, OrbitControls, procedural studio backdrop shader, environment reflections, key/fill/rim lighting, floor shadow, skeleton helper and screenshot export. Native materials, Three.js toon, clay and wireframe modes. Pixel ratio is capped at 2 and the drawing buffer at about 3.5 million pixels. |
| `imports.js` | Binary glTF 2.0 via GLTFLoader and MeshoptDecoder. ZIP handling via fflate. Local MMD via @moeru/three-mmd with a texture resolver scoped to the selected files. Blob URLs are released after loading. |
| `subject.js` | One AnimationMixer with absolute time for scrubbing and stepping. Manual morph weights override sampled values until reset. MMD evaluates IK and grants after sampling. Geometry, material and texture resources are disposed when switching models. |
| `preview.js` | Original procedural geometry, bone hierarchy, morph targets, two jackets and four demo clips. |
| `storage.js` | Opt-in IndexedDB snapshots in `nte-mint-studio`. The existing `mint` record remains compatible. Nitsa uses the separate `nitsa` key. |
| `build.mjs` | esbuild bundles local ES modules and copies the page, CSS, icon, font and licenses. No source, tests, game files or model archives are copied. |

### GLB authoring contract

Use Y up, face +Z, and put the feet near ground level. Export skin weights, bones, named morphs, materials and clips. Embed PNG, JPEG or WebP textures and buffers. Meshopt is supported. Avoid Draco, KTX2 and external URLs. Test in the original authoring tool first. The viewer scales the displayed bounds without editing the file.

Use unique bone and node names for motion matching. An extra `*.motion.glb` alongside the main file is treated as a motion source. Using **Add motion** accepts a regular GLB too. The source and target must share compatible transforms and rig semantics. Unmatched clips are skipped. Use named parent groups such as `Outfit_Field` and `Outfit_Orbit` for mutually exclusive clothing and `Accessory_Bag` for independent visibility. Alternatively supply one complete model per outfit.

## Network and hosting

The initial page reads relative HTML, CSS, SVG, WOFF2, the entry module and shared Three.js chunk. ZIP and MMD modules are fetched from the same Pages directory on demand. Selected files are read with browser file APIs and local blob/data URLs. The page's content security policy restricts fetch connections to blob/data URLs. External links open only when followed. No API endpoint, secret, CDN runtime, telemetry, upload, server process, database service or R2 account is required.

The December build was approximately 0.80 MB before compression for startup resources and about 0.22 MB with local gzip estimates. Loading both optional modules adds about 0.14 MB raw or 0.04 MB gzipped. At 10,000 cold visits with both modules, this is roughly 2.7 GB compressed or 9.5 GB uncompressed before protocol overhead. Imported model bytes add zero Pages traffic. Browser caches reduce repeat transfers.

**Expected additional hosting cost is $0** on this existing public GitHub Pages site within its limits, excluding existing domain registration. [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published site and a soft 100 GB/month bandwidth limit shared with the rest of the site. For comparison, serving a permitted 20 MB model to 5,000 cold visitors would consume roughly 100 GB by itself.

## Build, deploy and test

From the repository root with Node 22, run the standalone build without installing the game.

```sh
npm ci
npm run viewer:build
python3 -m http.server 8000 --directory dist
```

Visit [the local viewer](http://localhost:8000/nte_viewer/). The whole `dist/nte_viewer/` directory is portable under a subpath. The repository's existing [Pages workflow](../.github/workflows/pages.yml) runs on pushes to main. It installs root and game dependencies, rebuilds dist, runs checks and publishes dist. No main-site menu entry is added. Commit the source files. Generated bundles are rebuilt on Actions.

```sh
npm ci --prefix lantern_lane
npm run build
npm run check
python3 -m pip install playwright
python3 -m playwright install chromium
python3 nte_viewer/tests/browser.py
```

The regular check includes Node tests for reversible playback, override release, clothing groups and import errors. The separate browser test starts a local static server on a free port. Set `CHROMIUM` for a custom executable and `VIEWER_SHOTS` for an existing screenshot directory. It generates its own tiny rigged GLB and PMX, BMP and VMD archive in memory.

Tested in Chromium with software WebGL at desktop and touch-emulated phone sizes, including landscape layout. Coverage includes camera gestures, reset/lock, playback, timeline, speed selection, expressions, lighting, outfits, PNG download, local file loading, rejection of external GLB resources, save/restore/forget and request monitoring. Tests use synthetic models. Original Mint and Nitsa files, physical iOS and Android hardware and Safari were unavailable for validation.
