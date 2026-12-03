# 3D model credits

- `sports-car.glb` — red 1980s sports car supplied by the store owner
  (originating file: `1980s-sports-car.glb`).
  - Source / license: not stated in the supplied file. Confirm with the owner
    before redistributing this asset outside the store's own site.
  - Four separate wheel nodes (`wheel_fl/fr/rl/rr`); the page rigs the front
    pair with steering pivots and spins all four. Per the owner's request no
    sign or lettering is added to the car. Optimised with glTF-Transform:
    welded, textures resized to 1024, pruned (1.2 MB → 707 KB).

- `child.glb` — rigged child avatar supplied by the store owner
  (originating file: `child-rigged.glb`).
  - Contains a skeleton and two embedded clips, `walk` and `run`.
  - Source / license: not stated in the supplied file. Confirm with the owner
    before redistributing this asset outside the store's own site.
  - Optimised locally with glTF-Transform: welded and simplified (181k → 78k
    triangles), textures resized to 1024, normal and metallic-roughness maps
    removed. The page replaces the PBR material with a Lambert material at
    load time.

- `camp/*.glb` — **Campground & Lake** low-poly kit by Polyfork
  (https://polyfork.dev/kit/campground-lake-ad32b0).
  - Kit license: commercial use in games, apps and client work, no attribution
    required. The individual mesh files are also CC BY 4.0: share or resell
    them with a credit.
  - Files used: `terrain.glb`, `pine.glb`, `dock.glb`, `cabin-a.glb`,
    `cabin-log.glb`, `skiff.glb`, `string-lights.glb`, `campfire.glb`,
    `picnic-table.glb`, `tent-ridge.glb`, `tent-wall.glb`, `woodpile.glb`,
    `camp-chair.glb`.
  - Source: https://github.com/lucas-martinic/polyfork-catalog/blob/main/kits/campground-lake-ad32b0.md

The car is converted to Lambert + base-colour map and given a blob shadow by
`js/exterior.js`. The child avatar is normalised to 1.4 m and switched to the
`walk` / `run` clips by `js/player.js`. The Polyfork terrain is re-graded in
`js/camp.js`: the store/lot apron is flattened and the south bank is cut down
into the lake, with props merged into a single mesh.

- `cat.glb` — tabby cat supplied by the store owner (originating file:
  `cat.glb`). The supplied mesh is static (no skeleton or clips), so
  `js/cat.js` splits the lower leg triangles into four pivoting groups and
  drives a procedural walk cycle. Source / license: not stated in the supplied
  file. Optimised with glTF-Transform: welded, simplified (765k → 15.3k
  triangles), textures resized to 1024, pruned (29 MB → 986 KB).
- `owl.glb` — snowy owl supplied by the store owner (originating file:
  `snowy-owl.glb`). It is a static perched model, so it is placed on the study
  hut roof rather than used as the flying bird. The flying pigeon in
  `js/birds.js` is built procedurally. Source / license: not stated in the
  supplied file. Optimised with glTF-Transform: welded, simplified (800k →
  22.5k triangles), textures resized to 1024, pruned (30.6 MB → 1.4 MB).
- `assets/audio/meow1.mp3` — derived from "Meow.ogg" by Dcrosby, Wikimedia
  Commons, CC BY-SA 3.0 (https://commons.wikimedia.org/wiki/File:Meow.ogg).
- `assets/audio/meow2.mp3` — derived from "Meow of a Siamese cat - freemaster2.wav"
  by freemaster2, Wikimedia Commons / Freesound, CC0.
- `assets/audio/meow3.mp3` — derived from "Felis silvestris catus meows.ogg" by
  Tobiaspuderer, Wikimedia Commons, CC BY-SA 3.0
  (https://commons.wikimedia.org/wiki/File:Felis_silvestris_catus_meows.ogg).
  Clips were trimmed, peak-normalised and encoded as 64 kbps mono MP3.
