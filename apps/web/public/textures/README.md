# Textures

## night-lights.jpg

City lights on the night side of the map (specs/015 research R4).

- **Source**: NASA Black Marble 2016 (VIIRS Day/Night Band composite), layer `VIIRS_Black_Marble`
  from NASA GIBS (WMS GetMap, EPSG:4326, 4096 × 2048).
- **Licence**: public domain (NASA imagery is not copyrighted). Credit: "NASA Black Marble".
- **Changes**: the moonlit land and ice of the composite were removed by keeping warm pixels only
  (`max(0, R − 0.85·B)`, levels 2–70%), and the result saved as a grayscale JPEG. Equirectangular:
  x = longitude −180…180, y = latitude 90…−90.
- **Replace**: set `NIGHT_LIGHTS_URL` (and `NIGHT_LIGHTS_ATTRIBUTION`); another host must also be
  listed in `MAP_CONNECT_SRC`.
