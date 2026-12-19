// The night sky around the globe (specs/023): a MapLibre custom layer at the bottom of the style,
// drawing the naked-eye stars and a faint Milky Way where space shows. Plain WebGL2 (no three.js:
// the 2D bundle loads this module too). Stars are directions projected with the globe matrix and
// w = 0, turned by the sidereal angle, and hidden behind Earth by an analytic ray-sphere test
// (research R3–R5), so the result does not depend on MapLibre's pass order. On the flat map the
// layer draws nothing. Third-party drawing, so not unit-tested (Constitution III): the numbers it
// draws with come from tested modules (skyMath, starLook, catalogue, skyPlan) and e2e checks the
// pixels.
import type { CustomLayerInterface, Map as MaplibreMap } from 'maplibre-gl';
import { siderealAngleDeg } from '@santa/core';
import { findNamedStar, parseCatalogue, type Catalogue } from './catalogue.ts';
import {
  LIMB_FADE,
  applyMat3,
  cameraFromMatrix,
  invert4,
  projectDirection,
  skyRotation,
  visibility,
  type Mat3,
  type Vec3,
} from './skyMath.ts';
import type { SkyPlan } from './skyPlan.ts';
import { TWINKLE_DEPTH, starAlpha, starColor, starSize, twinkle } from './starLook.ts';
import milkyWayAsset from './milky-way.webp?url';

export const SKY_LAYER = 'sky';
/** The Milky Way's brightness over the sky colour: faint, behind the stars (spec FR-009). */
export const MILKY_WAY_STRENGTH = 0.1;
/** Default picture: hashed by Vite, served by the app itself (FR-017). */
export const MILKY_WAY_URL = milkyWayAsset;

/** What the last frame drew, for the test hook (contracts/sky-debug.md). */
export interface SkyDebug {
  drawn: boolean;
  stars: number;
  plan: SkyPlan;
  milkyWayReady: boolean;
  siderealDeg: number | null;
  countVisible(): number;
  locate(name: string): { x: number; y: number; visibility: number } | null;
}

export type SkyLayer = CustomLayerInterface & {
  setPlan(plan: SkyPlan): void;
  /** The displayed instant (live or preview), or null before the first frame. */
  setClock(getNowUtc: () => number | null): void;
  readonly debug: SkyDebug;
};

export interface SkyLayerOptions {
  milkyWayUrl?: string;
  /** The catalogue's JSON; by default the bundled stars.json, loaded on the first globe frame. */
  loadCatalogue?: () => Promise<unknown>;
}

// The ray-sphere visibility of skyMath.visibility, in GLSL.
const VISIBILITY_GLSL = `
float skyVisibility(vec3 camera, vec3 d) {
  float b = dot(camera, d);
  if (b >= 0.0) return 1.0;
  float closest = sqrt(max(0.0, dot(camera, camera) - b * b));
  return smoothstep(1.0, ${(1 + LIMB_FADE).toFixed(4)}, closest);
}`;

const STAR_VERTEX = `#version 300 es
precision highp float;
in vec3 a_dir;
in vec4 a_look;
in vec3 a_color;
uniform mat4 u_matrix;
uniform mat3 u_sky;
uniform vec3 u_camera;
uniform float u_pixel_ratio;
uniform float u_time;
uniform float u_twinkle;
uniform float u_fade;
out vec3 v_color;
out float v_radius;
out float v_point;
${VISIBILITY_GLSL}
void main() {
  vec3 d = u_sky * a_dir;
  vec4 clip = u_matrix * vec4(d, 0.0);
  float twinkle = 1.0;
  if (u_twinkle > 0.5 && a_look.z > 0.0) {
    twinkle = 1.0 - ${TWINKLE_DEPTH.toFixed(2)} * (0.5 + 0.5 * sin(6.2831853 * u_time / a_look.z + a_look.w));
  }
  float alpha = a_look.y * skyVisibility(u_camera, d) * u_fade * twinkle;
  if (clip.w <= 0.0 || alpha <= 0.002) {
    // Off screen: outside the clip volume, nothing rasterised.
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 1.0;
    v_color = vec3(0.0);
    v_radius = 0.0;
    v_point = 1.0;
    return;
  }
  // A point at infinity: never depth-clipped.
  gl_Position = vec4(clip.xy, 0.0, clip.w);
  float diameter = a_look.x * u_pixel_ratio;
  // One device pixel of feather around the disc.
  gl_PointSize = ceil(diameter) + 2.0;
  v_point = gl_PointSize;
  v_radius = diameter * 0.5;
  // Additive light, premultiplied by its strength.
  v_color = a_color * alpha;
}`;

const STAR_FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_color;
in float v_radius;
in float v_point;
out vec4 fragColor;
void main() {
  float r = length(gl_PointCoord - 0.5) * v_point;
  // A soft disc: full inside, a one-pixel edge (stars are at least 1.3 CSS px across).
  float cover = 1.0 - smoothstep(v_radius - 0.5, v_radius + 0.5, r);
  fragColor = vec4(v_color * cover, 0.0);
}`;

const MILKY_VERTEX = `#version 300 es
in vec2 a_pos;
out vec2 v_ndc;
void main() {
  v_ndc = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const MILKY_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_ndc;
uniform mat4 u_inverse;
uniform vec3 u_camera;
uniform mat3 u_sky_inverse;
uniform sampler2D u_texture;
uniform float u_strength;
out vec4 fragColor;
${VISIBILITY_GLSL}
void main() {
  vec4 p = u_inverse * vec4(v_ndc, 0.0, 1.0);
  vec3 d = normalize(p.xyz / p.w - u_camera);
  float shown = skyVisibility(u_camera, d);
  if (shown <= 0.0) discard;
  // Back to the celestial frame: right ascension and declination of this pixel.
  vec3 c = u_sky_inverse * d;
  float alpha = atan(c.x, c.z);
  float delta = asin(clamp(c.y, -1.0, 1.0));
  // The picture is centred on RA 0h with RA increasing to the left (research R2).
  vec2 uv = vec2(fract(0.5 - alpha / 6.2831853), 0.5 - delta / 3.1415927);
  vec3 light = texture(u_texture, uv).rgb;
  fragColor = vec4(light * u_strength * shown, 0.0);
}`;

interface Programs {
  star: WebGLProgram;
  starUniforms: Record<string, WebGLUniformLocation | null>;
  milky: WebGLProgram;
  milkyUniforms: Record<string, WebGLUniformLocation | null>;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Sky: cannot create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Sky shader: ${log ?? 'compile error'}`);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Sky program: ${gl.getProgramInfoLog(program) ?? 'link error'}`);
  }
  return program;
}

const uniformsOf = (gl: WebGL2RenderingContext, program: WebGLProgram, names: string[]) =>
  Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)]));

/** The star buffer: direction (3), look (4: size, alpha, period, phase), colour (3) per star. */
function starVertices(catalogue: Catalogue): Float32Array {
  const stride = 10;
  const data = new Float32Array(catalogue.count * stride);
  for (let i = 0; i < catalogue.count; i++) {
    const vmag = catalogue.vmag[i] ?? 6;
    const { period, phase } = twinkle(i);
    const [r, g, b] = starColor(catalogue.bv[i] ?? 0.6);
    data.set(
      [
        catalogue.direction[i * 3] ?? 0,
        catalogue.direction[i * 3 + 1] ?? 0,
        catalogue.direction[i * 3 + 2] ?? 0,
        starSize(vmag),
        starAlpha(vmag),
        period,
        phase,
        r,
        g,
        b,
      ],
      i * stride,
    );
  }
  return data;
}

/** The transpose of a rotation is its inverse. */
const transpose3 = (m: Mat3): number[] => [0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => m[i] ?? 0);

export function createSkyLayer(options: SkyLayerOptions = {}): SkyLayer {
  let getNowUtc: () => number | null = () => null;
  const milkyWayUrl = options.milkyWayUrl ?? MILKY_WAY_URL;
  const loadCatalogue =
    options.loadCatalogue ?? (() => import('./stars.json').then((module) => module.default));
  let map: MaplibreMap | undefined;
  let gl: WebGL2RenderingContext | undefined;
  let programs: Programs | null = null;
  let starVao: WebGLVertexArrayObject | null = null;
  let starBuffer: WebGLBuffer | null = null;
  let milkyVao: WebGLVertexArrayObject | null = null;
  let milkyBuffer: WebGLBuffer | null = null;
  let milkyTexture: WebGLTexture | null = null;
  let plan: SkyPlan = { stars: true, milkyWay: false, twinkle: false };
  /** Kept across style rebuilds and context restores: the data does not change. */
  let catalogue: Catalogue | null = null;
  let catalogueLoading = false;
  let milkyLoading = false;
  /** A failed picture is not asked for again until the plan or the graphics context changes. */
  let milkyFailed = false;
  /** Bumped to drop a picture load that finishes after a release or removal. */
  let milkyGeneration = 0;
  /** True when the GPU objects for the current context exist. */
  let gpuReady = false;
  let failed = false;
  /** The shaders or buffers could not be set up on this context: no sky until the next one. */
  let gpuFailed = false;

  // The last frame, for the test hook.
  let lastMatrix: number[] | null = null;
  let lastRotation: Mat3 | null = null;
  let lastCamera: Vec3 | null = null;
  let lastFade = 0;
  let lastSize = { width: 0, height: 0 };

  const debug: SkyDebug = {
    drawn: false,
    stars: 0,
    get plan() {
      return plan;
    },
    milkyWayReady: false,
    siderealDeg: null,
    countVisible() {
      if (!catalogue || !debug.drawn) return 0;
      let count = 0;
      for (let i = 0; i < catalogue.count; i++) {
        const at = locateIndex(i);
        if (
          at &&
          at.visibility > 0 &&
          at.x >= 0 &&
          at.y >= 0 &&
          at.x <= lastSize.width &&
          at.y <= lastSize.height
        ) {
          count++;
        }
      }
      return count;
    },
    locate(name) {
      if (!catalogue || !debug.drawn) return null;
      const index = findNamedStar(catalogue, name);
      return index === null ? null : locateIndex(index);
    },
  };

  function locateIndex(index: number) {
    if (!catalogue || !lastMatrix || !lastRotation || !lastCamera) return null;
    const d = applyMat3(lastRotation, [
      catalogue.direction[index * 3] ?? 0,
      catalogue.direction[index * 3 + 1] ?? 0,
      catalogue.direction[index * 3 + 2] ?? 0,
    ]);
    const at = projectDirection(lastMatrix, d, lastSize.width, lastSize.height);
    return at ? { ...at, visibility: visibility(lastCamera, d) * lastFade } : null;
  }

  const releaseMilkyWay = () => {
    milkyGeneration++;
    milkyLoading = false;
    milkyFailed = false;
    debug.milkyWayReady = false;
    if (gl && milkyTexture) gl.deleteTexture(milkyTexture);
    milkyTexture = null;
  };

  const loadMilkyWay = () => {
    if (milkyLoading || milkyTexture || milkyFailed || !gl) return;
    milkyLoading = true;
    const generation = ++milkyGeneration;
    const webgl = gl;
    fetch(milkyWayUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
        return response.blob();
      })
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'none' }))
      .then((bitmap) => {
        if (generation !== milkyGeneration || gl !== webgl || !map) {
          bitmap.close();
          return;
        }
        webgl.bindVertexArray(null);
        const texture = webgl.createTexture();
        webgl.bindTexture(webgl.TEXTURE_2D, texture);
        webgl.pixelStorei(webgl.UNPACK_FLIP_Y_WEBGL, false);
        webgl.pixelStorei(webgl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        webgl.texImage2D(webgl.TEXTURE_2D, 0, webgl.RGB8, webgl.RGB, webgl.UNSIGNED_BYTE, bitmap);
        // Magnified almost everywhere on screen: no mipmaps, so the right-ascension seam (where
        // the texture coordinate wraps) samples cleanly.
        webgl.texParameteri(webgl.TEXTURE_2D, webgl.TEXTURE_MIN_FILTER, webgl.LINEAR);
        webgl.texParameteri(webgl.TEXTURE_2D, webgl.TEXTURE_MAG_FILTER, webgl.LINEAR);
        webgl.texParameteri(webgl.TEXTURE_2D, webgl.TEXTURE_WRAP_S, webgl.REPEAT);
        webgl.texParameteri(webgl.TEXTURE_2D, webgl.TEXTURE_WRAP_T, webgl.CLAMP_TO_EDGE);
        webgl.bindTexture(webgl.TEXTURE_2D, null);
        bitmap.close();
        milkyTexture = texture;
        milkyLoading = false;
        debug.milkyWayReady = true;
        map.triggerRepaint();
      })
      .catch(() => {
        // No Milky Way is not an error the visitor needs to see (FR-012): the stars still show.
        if (generation === milkyGeneration) {
          milkyLoading = false;
          milkyFailed = true;
        }
      });
  };

  const uploadStars = (webgl: WebGL2RenderingContext, stars: Catalogue, p: Programs) => {
    // MapLibre leaves its last vertex array bound between frames (feature 015).
    webgl.bindVertexArray(null);
    starBuffer = webgl.createBuffer();
    webgl.bindBuffer(webgl.ARRAY_BUFFER, starBuffer);
    webgl.bufferData(webgl.ARRAY_BUFFER, starVertices(stars), webgl.STATIC_DRAW);
    starVao = webgl.createVertexArray();
    webgl.bindVertexArray(starVao);
    const attribute = (name: string, size: number, offset: number) => {
      const location = webgl.getAttribLocation(p.star, name);
      if (location < 0) return;
      webgl.enableVertexAttribArray(location);
      webgl.vertexAttribPointer(location, size, webgl.FLOAT, false, 40, offset);
    };
    attribute('a_dir', 3, 0);
    attribute('a_look', 4, 12);
    attribute('a_color', 3, 28);
    webgl.bindVertexArray(null);
    webgl.bindBuffer(webgl.ARRAY_BUFFER, null);
  };

  const setUpGpu = (webgl: WebGL2RenderingContext) => {
    webgl.bindVertexArray(null);
    const star = link(webgl, STAR_VERTEX, STAR_FRAGMENT);
    const milky = link(webgl, MILKY_VERTEX, MILKY_FRAGMENT);
    programs = {
      star,
      starUniforms: uniformsOf(webgl, star, [
        'u_matrix',
        'u_sky',
        'u_camera',
        'u_pixel_ratio',
        'u_time',
        'u_twinkle',
        'u_fade',
      ]),
      milky,
      milkyUniforms: uniformsOf(webgl, milky, [
        'u_inverse',
        'u_camera',
        'u_sky_inverse',
        'u_texture',
        'u_strength',
      ]),
    };
    // One triangle covering the screen.
    milkyBuffer = webgl.createBuffer();
    webgl.bindBuffer(webgl.ARRAY_BUFFER, milkyBuffer);
    webgl.bufferData(
      webgl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      webgl.STATIC_DRAW,
    );
    milkyVao = webgl.createVertexArray();
    webgl.bindVertexArray(milkyVao);
    const position = webgl.getAttribLocation(milky, 'a_pos');
    webgl.enableVertexAttribArray(position);
    webgl.vertexAttribPointer(position, 2, webgl.FLOAT, false, 8, 0);
    webgl.bindVertexArray(null);
    webgl.bindBuffer(webgl.ARRAY_BUFFER, null);
    gpuReady = true;
  };

  const ensureCatalogue = () => {
    if (catalogue || catalogueLoading) return;
    catalogueLoading = true;
    loadCatalogue()
      .then((json) => {
        catalogue = parseCatalogue(json);
        debug.stars = catalogue.count;
        map?.triggerRepaint();
      })
      .catch((error: unknown) => {
        catalogueLoading = false;
        failed = true;
        console.error('The night sky could not be drawn:', error);
      });
  };

  return {
    id: SKY_LAYER,
    type: 'custom',
    renderingMode: '2d',
    debug,
    onAdd(added, context) {
      map = added;
      gl = context;
      gpuReady = false;
      programs = null;
      starVao = null;
      starBuffer = null;
      milkyTexture = null;
      milkyLoading = false;
      milkyFailed = false;
      milkyGeneration++;
      gpuFailed = false;
      debug.milkyWayReady = false;
      debug.drawn = false;
    },
    onRemove(_removed, context) {
      milkyGeneration++;
      milkyLoading = false;
      if (gl === context && !context.isContextLost()) {
        if (milkyTexture) context.deleteTexture(milkyTexture);
        if (starBuffer) context.deleteBuffer(starBuffer);
        if (milkyBuffer) context.deleteBuffer(milkyBuffer);
        if (starVao) context.deleteVertexArray(starVao);
        if (milkyVao) context.deleteVertexArray(milkyVao);
        if (programs) {
          context.deleteProgram(programs.star);
          context.deleteProgram(programs.milky);
        }
      }
      milkyTexture = null;
      starBuffer = null;
      milkyBuffer = null;
      starVao = null;
      milkyVao = null;
      programs = null;
      gpuReady = false;
      debug.milkyWayReady = false;
      debug.drawn = false;
      map = undefined;
      gl = undefined;
    },
    setClock(clock) {
      getNowUtc = clock;
    },
    setPlan(next) {
      plan = next;
      if (!plan.milkyWay) releaseMilkyWay();
      map?.triggerRepaint();
    },
    render(context, args) {
      const nowUtc = getNowUtc();
      const globe = args.shaderData.define.includes('GLOBE');
      const fade = globe ? args.defaultProjectionData.projectionTransition : 0;
      if (!map || nowUtc === null || !plan.stars || fade <= 0 || failed || gpuFailed) {
        debug.drawn = false;
        return;
      }
      ensureCatalogue();
      if (plan.milkyWay) loadMilkyWay();
      if (!catalogue) {
        debug.drawn = false;
        return;
      }
      const webgl = context;
      try {
        if (!gpuReady) setUpGpu(webgl);
        if (programs && !starVao) uploadStars(webgl, catalogue, programs);
      } catch (error: unknown) {
        // Never let the sky break the map's frame: draw the rest without it.
        gpuFailed = true;
        debug.drawn = false;
        webgl.bindVertexArray(null);
        console.error('The night sky could not be drawn:', error);
        return;
      }
      if (!programs) return;

      const matrix = Array.from(args.defaultProjectionData.mainMatrix);
      let inverse: number[];
      try {
        inverse = invert4(matrix);
      } catch {
        // A degenerate camera for one frame (e.g. mid-transition): skip the sky this frame.
        debug.drawn = false;
        return;
      }
      const camera = cameraFromMatrix(matrix, inverse);
      const sidereal = siderealAngleDeg(nowUtc);
      const rotation = skyRotation(sidereal);
      const pixelRatio = map.getPixelRatio();
      lastMatrix = matrix;
      lastRotation = rotation;
      lastCamera = camera;
      lastFade = fade;
      lastSize = {
        width: webgl.drawingBufferWidth / pixelRatio,
        height: webgl.drawingBufferHeight / pixelRatio,
      };
      debug.siderealDeg = sidereal;

      webgl.disable(webgl.DEPTH_TEST);
      webgl.disable(webgl.STENCIL_TEST);
      webgl.disable(webgl.CULL_FACE);
      webgl.enable(webgl.BLEND);
      // Light added onto the sky colour.
      webgl.blendFunc(webgl.ONE, webgl.ONE);

      if (plan.milkyWay && milkyTexture && milkyVao) {
        const u = programs.milkyUniforms;
        webgl.useProgram(programs.milky);
        webgl.bindVertexArray(milkyVao);
        webgl.uniformMatrix4fv(u.u_inverse ?? null, false, new Float32Array(inverse));
        webgl.uniform3f(u.u_camera ?? null, camera[0], camera[1], camera[2]);
        webgl.uniformMatrix3fv(u.u_sky_inverse ?? null, false, transpose3(rotation));
        webgl.uniform1f(u.u_strength ?? null, MILKY_WAY_STRENGTH * fade);
        webgl.activeTexture(webgl.TEXTURE0);
        webgl.bindTexture(webgl.TEXTURE_2D, milkyTexture);
        webgl.uniform1i(u.u_texture ?? null, 0);
        webgl.drawArrays(webgl.TRIANGLES, 0, 3);
      }

      const u = programs.starUniforms;
      webgl.useProgram(programs.star);
      webgl.bindVertexArray(starVao);
      webgl.uniformMatrix4fv(u.u_matrix ?? null, false, new Float32Array(matrix));
      webgl.uniformMatrix3fv(u.u_sky ?? null, false, Array.from(rotation));
      webgl.uniform3f(u.u_camera ?? null, camera[0], camera[1], camera[2]);
      webgl.uniform1f(u.u_pixel_ratio ?? null, pixelRatio);
      // Presentation time for the twinkle only (research R7); wrapped to keep float precision.
      webgl.uniform1f(u.u_time ?? null, (performance.now() / 1000) % 3600);
      webgl.uniform1f(u.u_twinkle ?? null, plan.twinkle ? 1 : 0);
      webgl.uniform1f(u.u_fade ?? null, fade);
      webgl.drawArrays(webgl.POINTS, 0, catalogue.count);
      webgl.bindVertexArray(null);
      debug.drawn = true;
    },
  };
}
