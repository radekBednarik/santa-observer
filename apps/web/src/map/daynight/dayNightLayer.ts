// Day and night on the map (specs/015 research R3, R4): a MapLibre custom layer that shades every
// pixel by the sun's elevation there. One world mesh (tile 0/0/0, MapLibre's own `createTileMesh`,
// extended to both poles) is projected with MapLibre's `projectTile` prelude, so the same layer
// works on the flat map and the globe, is continuous across the antimeridian and covers the poles.
// Plain WebGL2 (no three.js): the 2D bundle uses it too. Third-party drawing, so not unit-tested
// (Constitution III); the numbers it draws with come from tested modules.
import type { CustomLayerInterface, Map as MaplibreMap, TileMesh } from 'maplibre-gl';
import { sunPosition } from '@santa/core';
import { layerUniforms, type ShadingPlan, type ShadingRole } from './shading.ts';

/** Tile-local units of one tile edge (MapLibre's EXTENT). */
const EXTENT = 8192;
/** Mesh subdivisions per world edge: ~2.8° quads keep the globe's curvature and the gradient smooth. */
const GRANULARITY = 128;
/** World copies drawn either side of the main one on the flat map. */
const MAX_WRAPS = 3;
/** Warm sodium colour of the city lights. */
const LIGHTS_COLOR = [1.0, 0.78, 0.45] as const;

export interface DayNightLayerOptions {
  id: string;
  role: ShadingRole;
  /** The displayed instant (live or preview), or null before the first frame. */
  getNowUtc(): number | null;
  getPlan(): ShadingPlan;
  /** City-lights image (base layer only); requested only while the plan asks for city lights. */
  nightLightsUrl: string;
}

export type DayNightLayer = CustomLayerInterface & {
  /** A new basemap or quality: loads or releases the city lights and repaints. */
  setPlan(): void;
};

const VERTEX_SOURCE = `
in vec2 a_pos;
out vec3 v_normal;
out vec2 v_uv;
void main() {
  gl_Position = projectTile(a_pos, a_pos);
  // Tile 0/0/0: tile units are web mercator 0..1 times EXTENT (the world copy is in the matrix).
  vec2 merc = a_pos / ${EXTENT.toFixed(1)};
  float lng = merc.x * 2.0 * PI - PI;
  // Gudermannian via exp, as MapLibre's projectToSphere.
  float t = exp(PI - merc.y * 2.0 * PI);
  float sinLat = (t * t - 1.0) / (t * t + 1.0);
  float cosLat = (2.0 * t) / (t * t + 1.0);
  v_normal = vec3(sin(lng) * cosLat, sinLat, cos(lng) * cosLat);
  // Equirectangular texture coordinates, per vertex: continuous inside every triangle.
  v_uv = vec2(merc.x, 0.5 - asin(clamp(sinLat, -1.0, 1.0)) / PI);
  if (a_pos.y < -32767.5) { v_normal = vec3(0.0, 1.0, 0.0); v_uv.y = 0.0; }
  if (a_pos.y > 32766.5) { v_normal = vec3(0.0, -1.0, 0.0); v_uv.y = 1.0; }
}`;

const FRAGMENT_SOURCE = `#version 300 es
precision highp float;
in vec3 v_normal;
in vec2 v_uv;
uniform vec3 u_sun;
uniform float u_night_alpha;
uniform float u_day_lift;
uniform vec3 u_day_color;
uniform vec3 u_night_color;
uniform sampler2D u_lights;
uniform float u_lights_strength;
uniform vec3 u_lights_color;
out vec4 fragColor;
void main() {
  vec3 n = normalize(v_normal);
  float elevation = degrees(asin(clamp(dot(n, u_sun), -1.0, 1.0)));
  // daylight() of @santa/core: 1 at >= 0 deg, 0 at <= -18 deg, smoothstep between.
  float x = clamp((elevation + 18.0) / 18.0, 0.0, 1.0);
  float day = x * x * (3.0 - 2.0 * x);
  float night = 1.0 - day;
  // Premultiplied output (blend ONE, ONE_MINUS_SRC_ALPHA): darkening at night, lift by day.
  float darken = night * u_night_alpha;
  float lift = day * u_day_lift;
  vec3 rgb = u_night_color * darken + u_day_color * lift;
  float alpha = darken + lift;
  if (u_lights_strength > 0.0) {
    float lights = texture(u_lights, v_uv).r;
    rgb += u_lights_color * lights * night * u_lights_strength;
  }
  fragColor = vec4(rgb, alpha);
}`;

interface Program {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

const UNIFORM_NAMES = [
  'u_projection_matrix',
  'u_projection_fallback_matrix',
  'u_projection_tile_mercator_coords',
  'u_projection_clipping_plane',
  'u_projection_tile_origin',
  'u_projection_tile_origin_position',
  'u_projection_transition',
  'u_sun',
  'u_night_alpha',
  'u_day_lift',
  'u_day_color',
  'u_night_color',
  'u_lights',
  'u_lights_strength',
  'u_lights_color',
] as const;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Day/night: cannot create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Day/night shader: ${log ?? 'compile error'}`);
  }
  return shader;
}

/** The world copies on screen of the flat map, west to east (wrap 0 is the main world). */
function visibleWraps(map: MaplibreMap): number[] {
  const bounds = map.getBounds();
  const first = Math.max(-MAX_WRAPS, Math.floor((bounds.getWest() + 180) / 360));
  const last = Math.min(MAX_WRAPS, Math.floor((bounds.getEast() + 180) / 360));
  const wraps: number[] = [];
  for (let wrap = first; wrap <= last; wrap++) wraps.push(wrap);
  return wraps.length > 0 ? wraps : [0];
}

export function createDayNightLayer(options: DayNightLayerOptions): DayNightLayer {
  let map: MaplibreMap | undefined;
  let gl: WebGL2RenderingContext | undefined;
  const programs = new Map<string, Program>();
  let vertexBuffer: WebGLBuffer | null = null;
  let indexBuffer: WebGLBuffer | null = null;
  let indexCount = 0;
  let indexType = 0;
  let lightsTexture: WebGLTexture | null = null;
  let blackTexture: WebGLTexture | null = null;
  /** True once the city-lights image is on the GPU. */
  let lightsReady = false;
  /** Bumped to drop a load that finishes after the lights were released or the layer removed. */
  let lightsGeneration = 0;
  let lightsLoading = false;

  const wantsLights = () => options.role === 'base' && options.getPlan().cityLights;

  const releaseLights = () => {
    lightsGeneration++;
    lightsLoading = false;
    lightsReady = false;
    if (gl && lightsTexture) gl.deleteTexture(lightsTexture);
    lightsTexture = null;
  };

  const loadLights = () => {
    if (lightsLoading || lightsReady || !gl) return;
    lightsLoading = true;
    const generation = ++lightsGeneration;
    // fetch, so the CSP's connect-src governs another host (like the imagery tiles).
    fetch(options.nightLightsUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
        return response.blob();
      })
      .then((blob) => createImageBitmap(blob, { imageOrientation: 'none' }))
      .then((bitmap) => {
        if (generation !== lightsGeneration || !gl || !map) {
          bitmap.close();
          return;
        }
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, bitmap);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        bitmap.close();
        lightsTexture = texture;
        lightsReady = true;
        lightsLoading = false;
        map.triggerRepaint();
      })
      .catch(() => {
        // No city lights is not an error the visitor needs to see (Clarification Q3): the night
        // side is still darkened.
        if (generation === lightsGeneration) lightsLoading = false;
      });
  };

  const programFor = (
    context: WebGL2RenderingContext,
    shaderData: { variantName: string; vertexShaderPrelude: string; define: string },
  ): Program => {
    const cached = programs.get(shaderData.variantName);
    if (cached) return cached;
    const vertex = compile(
      context,
      context.VERTEX_SHADER,
      `#version 300 es\n${shaderData.vertexShaderPrelude}\n${shaderData.define}\n${VERTEX_SOURCE}`,
    );
    const fragment = compile(context, context.FRAGMENT_SHADER, FRAGMENT_SOURCE);
    const program = context.createProgram();
    context.attachShader(program, vertex);
    context.attachShader(program, fragment);
    context.linkProgram(program);
    context.deleteShader(vertex);
    context.deleteShader(fragment);
    if (!context.getProgramParameter(program, context.LINK_STATUS)) {
      throw new Error(`Day/night program: ${context.getProgramInfoLog(program) ?? 'link error'}`);
    }
    const vao = context.createVertexArray();
    context.bindVertexArray(vao);
    context.bindBuffer(context.ARRAY_BUFFER, vertexBuffer);
    const position = context.getAttribLocation(program, 'a_pos');
    context.enableVertexAttribArray(position);
    context.vertexAttribPointer(position, 2, context.SHORT, false, 4, 0);
    context.bindBuffer(context.ELEMENT_ARRAY_BUFFER, indexBuffer);
    context.bindVertexArray(null);
    const uniforms: Program['uniforms'] = {};
    for (const name of UNIFORM_NAMES) uniforms[name] = context.getUniformLocation(program, name);
    const built = { program, vao, uniforms };
    programs.set(shaderData.variantName, built);
    return built;
  };

  return {
    id: options.id,
    type: 'custom',
    renderingMode: '2d',
    onAdd(added, context) {
      map = added;
      const webgl = context;
      gl = webgl;
      // A 1x1 black stand-in keeps the sampler valid while the lights load or are off.
      blackTexture = webgl.createTexture();
      webgl.bindTexture(webgl.TEXTURE_2D, blackTexture);
      webgl.texImage2D(
        webgl.TEXTURE_2D,
        0,
        webgl.R8,
        1,
        1,
        0,
        webgl.RED,
        webgl.UNSIGNED_BYTE,
        new Uint8Array(1),
      );
      webgl.bindTexture(webgl.TEXTURE_2D, null);
      // maplibre-gl is loaded lazily (useMaplibre): it is in memory by now, so this resolves the
      // module without a download and keeps it out of the main bundle.
      import('maplibre-gl')
        .then(({ createTileMesh }) => {
          if (map !== added || gl !== webgl) return;
          // Between frames MapLibre leaves its last vertex array bound, and an element-array
          // binding belongs to the bound vertex array: unbind it so ours cannot replace its index
          // buffer (independent review of 659845f).
          webgl.bindVertexArray(null);
          const mesh: TileMesh = createTileMesh(
            {
              granularity: GRANULARITY,
              generateBorders: false,
              extendToNorthPole: true,
              extendToSouthPole: true,
            },
            '16bit',
          );
          vertexBuffer = webgl.createBuffer();
          webgl.bindBuffer(webgl.ARRAY_BUFFER, vertexBuffer);
          webgl.bufferData(webgl.ARRAY_BUFFER, mesh.vertices, webgl.STATIC_DRAW);
          indexBuffer = webgl.createBuffer();
          webgl.bindBuffer(webgl.ELEMENT_ARRAY_BUFFER, indexBuffer);
          webgl.bufferData(webgl.ELEMENT_ARRAY_BUFFER, mesh.indices, webgl.STATIC_DRAW);
          indexCount = mesh.indices.byteLength / (mesh.uses32bitIndices ? 4 : 2);
          indexType = mesh.uses32bitIndices ? webgl.UNSIGNED_INT : webgl.UNSIGNED_SHORT;
          webgl.bindBuffer(webgl.ARRAY_BUFFER, null);
          webgl.bindBuffer(webgl.ELEMENT_ARRAY_BUFFER, null);
          added.triggerRepaint();
        })
        .catch((error: unknown) => {
          console.error('Day and night could not be drawn:', error);
        });
      if (wantsLights()) loadLights();
    },
    setPlan() {
      if (wantsLights()) loadLights();
      else if (lightsReady || lightsLoading) releaseLights();
      map?.triggerRepaint();
    },
    render(context, args) {
      const nowUtc = options.getNowUtc();
      if (!map || nowUtc === null || !vertexBuffer) return;
      const webgl = context;
      const { program, vao, uniforms } = programFor(webgl, args.shaderData);
      const sun = sunPosition(nowUtc).vector;
      const plan = options.getPlan();
      const values = layerUniforms(plan, options.role, map.getZoom());
      const lightsStrength = lightsReady ? values.lightsStrength : 0;

      webgl.useProgram(program);
      webgl.bindVertexArray(vao);
      webgl.disable(webgl.DEPTH_TEST);
      webgl.disable(webgl.STENCIL_TEST);
      webgl.disable(webgl.CULL_FACE);
      webgl.enable(webgl.BLEND);
      webgl.blendFunc(webgl.ONE, webgl.ONE_MINUS_SRC_ALPHA);
      webgl.uniform3f(uniforms.u_sun ?? null, sun[0], sun[1], sun[2]);
      webgl.uniform1f(uniforms.u_night_alpha ?? null, values.nightAlpha);
      webgl.uniform1f(uniforms.u_day_lift ?? null, values.dayLift);
      webgl.uniform3fv(uniforms.u_day_color ?? null, plan.dayLiftColor);
      webgl.uniform3fv(uniforms.u_night_color ?? null, plan.nightColor);
      webgl.uniform1f(uniforms.u_lights_strength ?? null, lightsStrength);
      webgl.uniform3fv(uniforms.u_lights_color ?? null, LIGHTS_COLOR);
      webgl.activeTexture(webgl.TEXTURE0);
      webgl.bindTexture(webgl.TEXTURE_2D, lightsReady ? lightsTexture : blackTexture);
      webgl.uniform1i(uniforms.u_lights ?? null, 0);

      const globe = args.shaderData.define.includes('GLOBE');
      for (const wrap of globe ? [0] : visibleWraps(map)) {
        const data = args.getProjectionData({
          tileID: { wrap, canonical: { x: 0, y: 0, z: 0 } },
          applyGlobeMatrix: true,
        });
        webgl.uniformMatrix4fv(uniforms.u_projection_matrix ?? null, false, data.mainMatrix);
        webgl.uniformMatrix4fv(
          uniforms.u_projection_fallback_matrix ?? null,
          false,
          data.fallbackMatrix,
        );
        webgl.uniform4f(
          uniforms.u_projection_tile_mercator_coords ?? null,
          ...data.tileMercatorCoords,
        );
        webgl.uniform4f(uniforms.u_projection_clipping_plane ?? null, ...data.clippingPlane);
        webgl.uniform4f(uniforms.u_projection_tile_origin ?? null, ...data.tileOrigin);
        webgl.uniform2f(
          uniforms.u_projection_tile_origin_position ?? null,
          ...data.tileOriginPosition,
        );
        webgl.uniform1f(uniforms.u_projection_transition ?? null, data.projectionTransition);
        webgl.drawElements(webgl.TRIANGLES, indexCount, indexType, 0);
      }
      webgl.bindVertexArray(null);
      webgl.bindTexture(webgl.TEXTURE_2D, null);
    },
    onRemove(_removed, context) {
      const webgl = context;
      releaseLights();
      for (const { program, vao } of programs.values()) {
        webgl.deleteProgram(program);
        webgl.deleteVertexArray(vao);
      }
      programs.clear();
      if (vertexBuffer) webgl.deleteBuffer(vertexBuffer);
      if (indexBuffer) webgl.deleteBuffer(indexBuffer);
      if (blackTexture) webgl.deleteTexture(blackTexture);
      vertexBuffer = null;
      indexBuffer = null;
      blackTexture = null;
      map = undefined;
      gl = undefined;
    },
  };
}
