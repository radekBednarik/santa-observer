# Night sky of the globe (specs/023)

## stars.json

The 5,080 stars of visual magnitude 6.0 or brighter (the naked-eye sky).

- **Source**: Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991), distributed
  by NASA's Astronomical Data Center and CDS (catalogue V/50); file `bsc5.dat.gz` from the Harvard
  TDC mirror, `http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz`.
- **Licence**: public scientific data, free to use with attribution. Credit: "Yale Bright Star
  Catalogue (Hoffleit & Warren)".
- **Format**: `{ "version": 1, "source": "BSC5", "stars": [ra, dec, vmag, bv, ...] }`, integers in
  hundredths (degrees J2000, magnitudes), brightest first; a missing B−V is written as 0.60.
- **Regenerate**: `node apps/web/scripts/make-sky.ts /path/to/bsc5.dat.gz`.

## milky-way.webp

The Milky Way behind the stars, 2048 × 1024, plate carrée in celestial coordinates (ICRF/J2000),
centred on right ascension 0h with right ascension increasing to the left: `u = 0.5 − α / 360°`,
`v = 0.5 − δ / 180°`.

- **Source**: NASA SVS "Deep Star Maps 2020" (Ernie Wright, SVS 4851), map
  `milkyway_2020_4k.exr`: the star map without the bright (Hipparcos and Tycho) stars, so the
  catalogue's stars are not drawn twice.
  <https://svs.gsfc.nasa.gov/4851>
- **Licence**: free to use with credit. Credit: "NASA/Goddard Space Flight Center Scientific
  Visualization Studio. Gaia DR2: ESA/Gaia/DPAC".
- **Conversion** (ImageMagick 7 with OpenEXR): exposure × 6, gamma 2.2, a 22 % black level to drop
  the faint-star haze, a slight blur, WebP quality 62:

  ```sh
  magick milkyway_2020_4k.exr -resize 2048x1024 -evaluate multiply 6 -gamma 2.2 \
    -level 22%,100% -blur 0x0.6 -quality 62 -define webp:method=6 milky-way.webp
  ```

  The layer dims it further when drawing (see `MILKY_WAY_STRENGTH` in `skyLayer.ts`).
