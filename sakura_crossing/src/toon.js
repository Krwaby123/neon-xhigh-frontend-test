import * as THREE from 'three';
import { PALETTE, SUN_DIR } from './config.js';

// Shared 256x1 smooth-stepped 4-band anime cel gradient map
// Gives clean Japanese anime color stepping without harsh nearest-neighbor jagged edges
let cachedGradientMap = null;
let cachedSoftGradientMap = null;

export function getAnimeGradientMap(soft = false) {
  if (!soft && cachedGradientMap) return cachedGradientMap;
  if (soft && cachedSoftGradientMap) return cachedSoftGradientMap;

  const width = 256;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    let v;
    if (soft) {
      // Slightly smoother cel-ramp for sakura canopies and curved car/train panels
      if (t < 0.24) v = 0.42;
      else if (t < 0.29) v = 0.42 + ((t - 0.24) / 0.05) * 0.24;
      else if (t < 0.58) v = 0.66;
      else if (t < 0.63) v = 0.66 + ((t - 0.58) / 0.05) * 0.22;
      else if (t < 0.86) v = 0.88;
      else if (t < 0.90) v = 0.88 + ((t - 0.86) / 0.04) * 0.12;
      else v = 1.0;
    } else {
      // Crisp 3-to-4 band cel-ramp for buildings, wood, stone, metal
      if (t < 0.27) v = 0.40;
      else if (t < 0.30) v = 0.40 + ((t - 0.27) / 0.03) * 0.28;
      else if (t < 0.64) v = 0.68;
      else if (t < 0.67) v = 0.68 + ((t - 0.64) / 0.03) * 0.24;
      else if (t < 0.88) v = 0.92;
      else if (t < 0.91) v = 0.92 + ((t - 0.88) / 0.03) * 0.08;
      else v = 1.0;
    }
    const byte = Math.round(v * 255);
    data[i * 4 + 0] = byte;
    data[i * 4 + 1] = byte;
    data[i * 4 + 2] = byte;
    data[i * 4 + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  if (soft) cachedSoftGradientMap = tex;
  else cachedGradientMap = tex;
  return tex;
}

const SHARED_RIM_COLOR = new THREE.Color(PALETTE.sunWarm);
const SHARED_SHADOW_TINT = new THREE.Color(PALETTE.shadowTint);

/**
 * Create a Japanese anime cel-shaded (三渲二) MeshToonMaterial enhanced with:
 * - Warm golden ocean-side backlit rim light
 * - Subtle lavender-pink shadow coloration (eliminates muddy grey shadows)
 * - Optional rainy-day wet specular sheen
 */
export function createToonMaterial(opts = {}) {
  const {
    color = 0xffffff,
    map = null,
    bumpMap = null,
    bumpScale = 0.02,
    softRamp = false,
    rimStrength = 0.32,
    rimPower = 2.6,
    shadowTintStrength = 0.24,
    wetness = 0.0,
    emissive = 0x000000,
    emissiveIntensity = 1.0,
    side = THREE.FrontSide,
    transparent = false,
    opacity = 1.0,
    alphaTest = 0.0,
    depthWrite = true,
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
    clippingPlanes = null,
    vertexColors = false,
  } = opts;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    bumpMap,
    bumpScale,
    gradientMap: getAnimeGradientMap(softRamp),
    emissive,
    emissiveIntensity,
    side,
    transparent,
    opacity,
    alphaTest,
    depthWrite,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
    vertexColors,
  });

  if (clippingPlanes) {
    mat.clippingPlanes = clippingPlanes;
    mat.clipShadows = true;
  }

  // Inject anime rim highlight, purple-pink shadow tint, and rainy specular via onBeforeCompile
  if (rimStrength > 0.001 || shadowTintStrength > 0.001 || wetness > 0.001) {
    const cacheKey = `animeToon_${rimStrength.toFixed(2)}_${shadowTintStrength.toFixed(2)}_${wetness.toFixed(2)}`;
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = { value: SUN_DIR };
      shader.uniforms.uRimColor = { value: SHARED_RIM_COLOR };
      shader.uniforms.uShadowTint = { value: SHARED_SHADOW_TINT };
      shader.uniforms.uRimStrength = { value: rimStrength };
      shader.uniforms.uRimPower = { value: rimPower };
      shader.uniforms.uShadowTintStrength = { value: shadowTintStrength };
      shader.uniforms.uWetness = { value: wetness };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAnimeWorldNormal;
          varying vec3 vAnimeWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 animeWp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            animeWp = instanceMatrix * animeWp;
          #endif
          animeWp = modelMatrix * animeWp;
          vAnimeWorldPos = animeWp.xyz;
          vec3 animeN = objectNormal;
          #ifdef USE_INSTANCING
            animeN = mat3( instanceMatrix ) * animeN;
          #endif
          vAnimeWorldNormal = normalize( mat3( modelMatrix ) * animeN );`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uSunDir;
          uniform vec3 uRimColor;
          uniform vec3 uShadowTint;
          uniform float uRimStrength;
          uniform float uRimPower;
          uniform float uShadowTintStrength;
          uniform float uWetness;
          varying vec3 vAnimeWorldNormal;
          varying vec3 vAnimeWorldPos;`
        )
        .replace(
          '#include <dithering_fragment>',
          `{
            vec3 nW = normalize(vAnimeWorldNormal);
            vec3 vW = normalize(cameraPosition - vAnimeWorldPos);
            float ndv = clamp(dot(nW, vW), 0.0, 1.0);
            float sunDot = dot(nW, uSunDir);

            // Lavender-pink anime shadow lift on faces turned away from the ocean sun
            float shadowZone = smoothstep(0.18, -0.35, sunDot);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * (0.76 + 0.48 * uShadowTint) + uShadowTint * 0.09, shadowZone * uShadowTintStrength);

            // Warm golden backlit anime rim highlight from ocean side
            float fresnel = pow(1.0 - ndv, uRimPower);
            float rimMask = smoothstep(-0.25, 0.55, sunDot + 0.35) * smoothstep(0.28, 0.72, fresnel);
            gl_FragColor.rgb += uRimColor * rimMask * uRimStrength;

            // Rainy wet surface glossy specular band catching ocean cloud-break light
            if (uWetness > 0.001) {
              vec3 hVec = normalize(uSunDir + vW);
              float spec = pow(max(dot(nW, hVec), 0.0), 42.0);
              float specBand = smoothstep(0.28, 0.58, spec) * 0.42 + spec * 0.35;
              float wetFresnel = pow(1.0 - ndv, 3.2) * 0.16;
              gl_FragColor.rgb += (uRimColor * specBand + vec3(0.76, 0.82, 0.96) * wetFresnel) * uWetness;
            }
          }
          #include <dithering_fragment>`
        );
    };
  }

  return mat;
}

// Cache outline materials by key so draw calls stay ultra-clean
const outlineMatCache = new Map();

/**
 * Create a clean distance-stabilized inverted-hull anime outline material.
 * Extrudes along vertex normal in object space with gentle screen-scale clamping
 * so contours stay crisp both zoomed-out and in macro close-ups.
 */
export function getOutlineMaterial(thickness = 0.022, colorHex = PALETTE.ink, clippingPlanes = null) {
  const key = `${thickness.toFixed(4)}_${colorHex}_${clippingPlanes ? 'clip' : 'noclip'}`;
  if (outlineMatCache.has(key)) return outlineMatCache.get(key);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thickness },
    },
    vertexShader: `
      #include <clipping_planes_pars_vertex>
      uniform float uThickness;
      void main() {
        vec4 worldBase = modelMatrix * vec4(position, 1.0);
        float camDist = distance(cameraPosition, worldBase.xyz);
        // Scale gently with distance so close-ups aren't chunky and far views remain crisp
        float scaledThick = uThickness * clamp(camDist * 0.052, 0.38, 1.55);
        vec3 extruded = position + normalize(normal) * scaledThick;
        vec4 mvPosition = modelViewMatrix * vec4(extruded, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uColor;
      void main() {
        #include <clipping_planes_fragment>
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
    clipping: !!clippingPlanes,
    clippingPlanes: clippingPlanes || [],
  });

  outlineMatCache.set(key, mat);
  return mat;
}

// Cache smoothed-normal outline geometries so hard-edged boxes never split at corners
const smoothOutlineGeoCache = new WeakMap();

function getSmoothOutlineGeometry(srcGeo) {
  if (smoothOutlineGeoCache.has(srcGeo)) return smoothOutlineGeoCache.get(srcGeo);

  const posAttr = srcGeo.attributes.position;
  const normAttr = srcGeo.attributes.normal;
  if (!posAttr || !normAttr) return srcGeo;

  const geo = srcGeo.clone();
  const count = posAttr.count;
  const sumMap = new Map();

  for (let i = 0; i < count; i++) {
    const key = `${Math.round(posAttr.getX(i) * 1000)}_${Math.round(posAttr.getY(i) * 1000)}_${Math.round(posAttr.getZ(i) * 1000)}`;
    let acc = sumMap.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      sumMap.set(key, acc);
    }
    acc[0] += normAttr.getX(i);
    acc[1] += normAttr.getY(i);
    acc[2] += normAttr.getZ(i);
  }

  const smoothNormals = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(posAttr.getX(i) * 1000)}_${Math.round(posAttr.getY(i) * 1000)}_${Math.round(posAttr.getZ(i) * 1000)}`;
    const acc = sumMap.get(key);
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    smoothNormals[i * 3 + 0] = acc[0] / len;
    smoothNormals[i * 3 + 1] = acc[1] / len;
    smoothNormals[i * 3 + 2] = acc[2] / len;
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(smoothNormals, 3));
  smoothOutlineGeoCache.set(srcGeo, geo);
  return geo;
}

/**
 * Attach a seamless inverted-hull cel outline child mesh directly onto a mesh.
 */
export function addOutline(mesh, thickness = 0.022, colorHex = PALETTE.ink, clippingPlanes = null) {
  const outlineMesh = new THREE.Mesh(
    getSmoothOutlineGeometry(mesh.geometry),
    getOutlineMaterial(thickness, colorHex, clippingPlanes)
  );
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  outlineMesh.renderOrder = mesh.renderOrder;
  mesh.add(outlineMesh);
  return outlineMesh;
}

/**
 * Attach crisp anime ink edge lines onto architectural geometry (control box, walls, steps, etc.).
 */
export function addInkEdges(mesh, thresholdAngle = 24, opacity = 0.48, colorHex = PALETTE.ink, clippingPlanes = null) {
  const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lineMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: opacity < 0.99,
    opacity,
    clippingPlanes: clippingPlanes || [],
  });
  const lines = new THREE.LineSegments(edgesGeo, lineMat);
  lines.renderOrder = mesh.renderOrder + 1;
  mesh.add(lines);
  return lines;
}
