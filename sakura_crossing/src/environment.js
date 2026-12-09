import * as THREE from 'three';
import {
  BASE_HALF,
  BASE_SIZE,
  CROSSING_DECK_Y,
  PALETTE,
  PATH_HALF_W,
  PATH_Z_MAX,
  PATH_Z_MIN,
  PLINTH_BOTTOM_Y,
  PROMENADE_Z_MAX,
  ROAD_Z_MAX,
  ROAD_Z_MIN,
  SEABED_Y_FAR,
  SEABED_Y_NEAR,
  SEA_Z_MAX,
  SEA_Z_MIN,
  SUN_DIR,
  TERRACE_X_MAX,
  TERRACE_X_MIN,
  TERRACE_Y,
  TERRACE_Z_MAX,
  TERRACE_Z_MIN,
  TRACK_ANGLE,
  TRAY_BOTTOM_Y,
  WATER_Y,
  getPathElevation,
  mulberry32,
  trackToWorld,
} from './config.js';
import {
  createChainLinkTexture,
  createGeologicalCutawayTexture,
  createGraffitiWallTexture,
  createSeawallTexture,
  createStoneBrickTexture,
  createStoneWallTexture,
  createWetAsphaltTexture,
} from './textures.js';
import { addInkEdges, addOutline, createToonMaterial } from './toon.js';

// Shared GLSL wave function so ocean top surface & cutaway walls align with 0 gap
const GLSL_WAVE_FN = `
float getWaveY(float x, float z, float t) {
  float w1 = sin(x * 0.65 + z * 0.45 + t * 1.45) * 0.032;
  float w2 = cos(x * 0.42 - z * 0.92 + t * 1.15) * 0.022;
  float w3 = sin((x - z) * 1.15 + t * 2.05) * 0.011;
  return ${WATER_Y.toFixed(3)} + w1 + w2 + w3;
}
`;

export function buildEnvironment(scene) {
  const updaters = [];
  const puddleUniforms = [];

  // -------------------------------------------------------------------------
  // 1. Anime Rainy-Day Sky Dome (warm golden ocean cloud-break + soft indigo clouds)
  // -------------------------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(125, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);

        // Soft pastel rainy-day anime sky gradient
        vec3 zenith = vec3(0.45, 0.52, 0.70);
        vec3 midSky = vec3(0.69, 0.67, 0.80);
        vec3 horizon = vec3(0.91, 0.80, 0.79);
        vec3 lowerMist = vec3(0.55, 0.58, 0.71);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.32, max(h, 0.0)));
        col = mix(col, zenith, smoothstep(0.28, 0.82, max(h, 0.0)));
        col = mix(lowerMist, col, smoothstep(-0.22, 0.04, h));

        // Warm golden cloud-break glow coming from the ocean horizon
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        vec3 sunGlowCol = vec3(1.0, 0.86, 0.66);
        col += sunGlowCol * pow(sunAmt, 3.2) * 0.42;
        col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 18.0) * 0.48;

        // Soft painterly anime rainy clouds drifting gently across the sky
        if (h > -0.04) {
          vec2 uv = d.xz / (max(h, 0.06) + 0.36);
          float c1 = fbm(uv * 1.45 + vec2(uTime * 0.008, uTime * 0.004));
          float c2 = fbm(uv * 2.7 - vec2(uTime * 0.012, 0.0));
          float cloudMask = smoothstep(0.46, 0.76, c1 * 0.7 + c2 * 0.3) * smoothstep(-0.02, 0.14, h) * smoothstep(0.92, 0.45, h);
          vec3 cloudShadow = vec3(0.53, 0.53, 0.67);
          vec3 cloudLit = mix(vec3(0.93, 0.89, 0.95), vec3(1.0, 0.88, 0.72), pow(sunAmt, 2.0));
          float litEdge = smoothstep(0.44, 0.72, c2 + pow(sunAmt, 2.2) * 0.35);
          vec3 cloudCol = mix(cloudShadow, cloudLit, litEdge);
          col = mix(col, cloudCol, cloudMask * 0.62);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);
  updaters.push((t) => {
    skyMat.uniforms.uTime.value = t;
  });

  // -------------------------------------------------------------------------
  // 2. Collectible Square Diorama Plinth & Layered Cutaway Ground Block
  // -------------------------------------------------------------------------
  const baseGroup = new THREE.Group();
  scene.add(baseGroup);

  // Dark slate museum display plinth tray under the square cutaway
  const trayH = PLINTH_BOTTOM_Y - TRAY_BOTTOM_Y;
  const trayMat = createToonMaterial({
    color: 0x302b3d,
    rimStrength: 0.16,
    shadowTintStrength: 0.15,
  });
  const trayBottomCleanMat = new THREE.MeshBasicMaterial({ color: 0x241f30 });
  const trayMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE + 0.46, trayH, BASE_SIZE + 0.46),
    [trayMat, trayMat, trayMat, trayBottomCleanMat, trayMat, trayMat]
  );
  trayMesh.position.set(0, TRAY_BOTTOM_Y + trayH / 2, 0);
  trayMesh.receiveShadow = false;
  addInkEdges(trayMesh, 25, 0.55, 0x1b1626);
  baseGroup.add(trayMesh);

  // Subtle champagne-gold hairline trim collar separating plinth tray from cutaway earth
  const trimMat = createToonMaterial({ color: 0xcbb793, rimStrength: 0.25 });
  const trimMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE + 0.16, 0.045, BASE_SIZE + 0.16),
    trimMat
  );
  trimMesh.position.set(0, PLINTH_BOTTOM_Y + 0.01, 0);
  baseGroup.add(trimMesh);

  // Main land cutaway slab: x in [-10, 10], z in [SEA_Z_MAX (-7), +10] (depth 17)
  const landDepth = BASE_HALF - SEA_Z_MAX; // 17
  const landCenterZ = (SEA_Z_MAX + BASE_HALF) / 2; // +1.5
  const landH = -PLINTH_BOTTOM_Y; // 2.42

  const geoCutTex = createGeologicalCutawayTexture(2.6, 1);
  const geoCutTexSide = createGeologicalCutawayTexture(2.2, 1);
  const seawallTex = createSeawallTexture(5, 1);

  const landTopMat = createToonMaterial({
    color: 0x7b8178, // Rain-damp earthy moss-gravel base under roads & foliage
    rimStrength: 0.14,
    shadowTintStrength: 0.28,
    wetness: 0.18,
  });
  const landSideMatX = createToonMaterial({
    map: geoCutTexSide,
    rimStrength: 0.12,
    shadowTintStrength: 0.22,
  });
  const landSideMatZ = createToonMaterial({
    map: geoCutTex,
    rimStrength: 0.12,
    shadowTintStrength: 0.22,
  });
  const seawallFaceMat = createToonMaterial({
    map: seawallTex,
    rimStrength: 0.18,
    shadowTintStrength: 0.24,
    wetness: 0.35,
  });

  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  const landBlock = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE, landH, landDepth),
    [landSideMatX, landSideMatX, landTopMat, trayMat, landSideMatZ, seawallFaceMat]
  );
  landBlock.position.set(0, -landH / 2, landCenterZ);
  landBlock.receiveShadow = true;
  addInkEdges(landBlock, 35, 0.38);
  baseGroup.add(landBlock);

  // Concrete seawall coping cap along z = -7.0 (overlaps seawall top cleanly)
  const concreteMat = createToonMaterial({
    color: PALETTE.concrete,
    rimStrength: 0.22,
    shadowTintStrength: 0.25,
    wetness: 0.32,
  });
  const seawallCap = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE, 0.16, 0.24),
    concreteMat
  );
  seawallCap.position.set(0, 0.04, SEA_Z_MAX + 0.11);
  seawallCap.receiveShadow = true;
  seawallCap.castShadow = true;
  addInkEdges(seawallCap, 30, 0.35);
  baseGroup.add(seawallCap);

  // -------------------------------------------------------------------------
  // 3. Sloped Seabed with Underwater Caustics, Bedrock Cutaway & Submerged Rocks
  // -------------------------------------------------------------------------
  const seaDepth = SEA_Z_MAX - SEA_Z_MIN; // 3.0
  const seaCenterZ = (SEA_Z_MIN + SEA_Z_MAX) / 2; // -8.5

  // Build exact wedge geometry for seabed + bedrock cutaway (top slopes from SEABED_Y_FAR to SEABED_Y_NEAR)
  const seabedGeo = new THREE.BoxGeometry(BASE_SIZE, 1, seaDepth, 24, 1, 8);
  const sbPos = seabedGeo.attributes.position;
  for (let i = 0; i < sbPos.count; i++) {
    const localY = sbPos.getY(i); // -0.5 or +0.5
    const localZ = sbPos.getZ(i); // -1.5 to +1.5
    const worldX = sbPos.getX(i);
    const tZ = (localZ + seaDepth / 2) / seaDepth; // 0 at z=-10 (far), 1 at z=-7 (seawall)
    if (localY > 0) {
      const ripple = Math.sin(worldX * 0.55) * 0.045 + Math.cos(worldX * 1.15 + localZ * 1.4) * 0.025;
      const topY = THREE.MathUtils.lerp(SEABED_Y_FAR, SEABED_Y_NEAR, tZ) + ripple * Math.sin(tZ * Math.PI);
      sbPos.setY(i, topY);
    } else {
      sbPos.setY(i, PLINTH_BOTTOM_Y);
    }
  }
  seabedGeo.computeVertexNormals();

  // Underwater sandy seabed shader with animated anime water caustics
  const seabedTopMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      float causticPattern(vec2 uv, float t) {
        vec2 p = uv * 1.65;
        float c1 = sin(p.x * 2.1 + t * 1.3 + cos(p.y * 1.8 - t * 1.1));
        float c2 = cos(p.y * 2.4 - t * 1.0 + sin(p.x * 1.9 + t * 1.4));
        float v = abs(c1 + c2);
        return pow(clamp(1.0 - v * 0.52, 0.0, 1.0), 3.4);
      }

      void main() {
        float depthT = clamp((${SEA_Z_MAX.toFixed(2)} - vWorldPos.z) / 3.0, 0.0, 1.0);
        vec3 shallowSand = vec3(0.68, 0.72, 0.68);
        vec3 deepSand = vec3(0.28, 0.48, 0.56);
        vec3 baseCol = mix(shallowSand, deepSand, depthT);

        // Subtle sand ripples & pebbles
        float grain = sin(vWorldPos.x * 5.2 + sin(vWorldPos.z * 3.1)) * 0.04;
        baseCol += grain;

        // Animated golden-cyan anime caustics dancing on the seabed
        float c = causticPattern(vWorldPos.xz, uTime) * (1.0 - depthT * 0.35);
        vec3 causticCol = vec3(0.75, 0.96, 0.95);
        baseCol += causticCol * smoothstep(0.22, 0.72, c) * 0.42;

        // Soft seawall shadow near z = -7
        float wallShadow = smoothstep(0.0, 0.32, depthT);
        baseCol *= mix(0.66, 1.0, wallShadow);

        gl_FragColor = vec4(baseCol, 1.0);
      }
    `,
  });
  updaters.push((t) => {
    seabedTopMat.uniforms.uTime.value = t;
  });

  const bedrockMat = createToonMaterial({
    color: 0x575060,
    rimStrength: 0.08,
    shadowTintStrength: 0.18,
  });

  const seabedMesh = new THREE.Mesh(seabedGeo, [
    bedrockMat,
    bedrockMat,
    seabedTopMat,
    trayMat,
    bedrockMat,
    bedrockMat,
  ]);
  seabedMesh.position.set(0, 0, seaCenterZ);
  seabedMesh.renderOrder = 1;
  baseGroup.add(seabedMesh);

  // Submerged coastal boulders & riprap stones resting solidly on the seabed along seawall footing
  const randSea = mulberry32(4242);
  const subRockGeo = new THREE.DodecahedronGeometry(0.32, 1);
  const subRockMat = createToonMaterial({
    color: 0x587179,
    rimStrength: 0.14,
    shadowTintStrength: 0.2,
  });
  for (let i = 0; i < 34; i++) {
    const rx = -9.4 + randSea() * 18.8;
    const rz = SEA_Z_MAX - 0.25 - randSea() * 1.95;
    const tZ = (rz - SEA_Z_MIN) / seaDepth;
    const bedY = THREE.MathUtils.lerp(SEABED_Y_FAR, SEABED_Y_NEAR, tZ);
    const sx = 0.55 + randSea() * 1.1;
    const sy = 0.38 + randSea() * 0.55;
    const sz = 0.55 + randSea() * 0.95;
    const rock = new THREE.Mesh(subRockGeo, subRockMat);
    rock.scale.set(sx, sy, sz);
    rock.position.set(rx, bedY + sy * 0.12, rz);
    rock.rotation.set(randSea() * 2, randSea() * 3, randSea() * 2);
    rock.renderOrder = 1;
    baseGroup.add(rock);
  }

  // -------------------------------------------------------------------------
  // 4. Clear Anime Ocean Surface + Sealed Transparent Cutaway Water Walls
  // -------------------------------------------------------------------------
  // Top ocean surface
  const waterGeo = new THREE.PlaneGeometry(BASE_SIZE, seaDepth, 80, 24);
  waterGeo.rotateX(-Math.PI / 2);

  const waterSurfaceMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      ${GLSL_WAVE_FN}
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y = getWaveY(wp.x, wp.z, uTime);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      ${GLSL_WAVE_FN}

      // Compute cycling concentric raindrop impact ripples on the sea surface
      float rainRipple(vec2 p, vec2 center, float phase, float period) {
        float age = fract((uTime + phase) / period);
        float radius = age * 0.95;
        float dist = length(p - center);
        float ring = exp(-pow((dist - radius) * 18.0, 2.0)) * sin((dist - radius) * 34.0);
        float fade = (1.0 - age) * smoothstep(0.0, 0.08, age);
        return ring * fade;
      }

      void main() {
        // Analytical wave normal
        float eps = 0.06;
        float hC = getWaveY(vWorldPos.x, vWorldPos.z, uTime);
        float hX = getWaveY(vWorldPos.x + eps, vWorldPos.z, uTime);
        float hZ = getWaveY(vWorldPos.x, vWorldPos.z + eps, uTime);
        vec3 n = normalize(vec3(hC - hX, eps, hC - hZ));

        // Add 10 distributed raindrop ripple rings across the ocean patch
        float rip = 0.0;
        rip += rainRipple(vWorldPos.xz, vec2(-7.8, -8.3), 0.00, 2.2);
        rip += rainRipple(vWorldPos.xz, vec2(-5.1, -9.1), 0.37, 2.4);
        rip += rainRipple(vWorldPos.xz, vec2(-2.9, -7.8), 0.82, 2.1);
        rip += rainRipple(vWorldPos.xz, vec2(-0.6, -8.9), 1.15, 2.5);
        rip += rainRipple(vWorldPos.xz, vec2( 1.9, -8.0), 1.54, 2.3);
        rip += rainRipple(vWorldPos.xz, vec2( 4.3, -9.2), 0.58, 2.2);
        rip += rainRipple(vWorldPos.xz, vec2( 6.8, -8.1), 1.88, 2.6);
        rip += rainRipple(vWorldPos.xz, vec2( 8.6, -9.0), 0.95, 2.1);
        rip += rainRipple(vWorldPos.xz, vec2(-3.8, -9.4), 1.42, 2.7);
        rip += rainRipple(vWorldPos.xz, vec2( 3.1, -7.6), 0.21, 2.4);

        n = normalize(n + vec3(rip * 0.24, 0.0, rip * 0.24));

        vec3 vDir = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(n, vDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.6);

        // Anime watercolor depth gradient (crystal aqua near seawall -> rich cerulean further out)
        float distWall = clamp((${SEA_Z_MAX.toFixed(2)} - vWorldPos.z) / 3.0, 0.0, 1.0);
        vec3 shallowCol = vec3(0.38, 0.80, 0.86);
        vec3 deepCol = vec3(0.20, 0.56, 0.78);
        vec3 waterCol = mix(shallowCol, deepCol, distWall);

        // Sky & golden cloud-break reflection
        vec3 skyRefl = mix(vec3(0.70, 0.76, 0.90), vec3(1.0, 0.88, 0.72), 0.45);
        waterCol = mix(waterCol, skyRefl, fresnel * 0.58);

        // Cel-stepped backlit golden sun glitter sparkles
        vec3 hVec = normalize(normalize(uSunDir) + vDir);
        float spec = pow(max(dot(n, hVec), 0.0), 75.0);
        float sparkle = smoothstep(0.18, 0.42, spec) * 0.72 + smoothstep(0.55, 0.82, spec) * 0.65;
        waterCol += vec3(1.0, 0.92, 0.76) * sparkle;

        // Crisp bright raindrop ripple ring highlights
        float ripRing = smoothstep(0.16, 0.58, abs(rip));
        waterCol = mix(waterCol, vec3(0.95, 0.98, 1.0), ripRing * 0.52);

        // Stylized white anime shoreline foam lapping along concrete seawall (z = -7.0)
        float foamNoise = sin(vWorldPos.x * 2.8 + uTime * 1.8) * 0.06 + cos(vWorldPos.x * 5.6 - uTime * 2.2) * 0.03;
        float foamBand = smoothstep(0.16 + foamNoise, 0.03, distWall);
        float foamLine = smoothstep(0.24 + foamNoise, 0.21 + foamNoise, distWall) * smoothstep(0.15 + foamNoise, 0.18 + foamNoise, distWall);
        float foam = clamp(foamBand + foamLine * 0.7, 0.0, 1.0);
        waterCol = mix(waterCol, vec3(0.95, 0.97, 1.0), foam * 0.84);

        // Translucent so seabed rocks & caustics remain clearly visible
        float alpha = clamp(0.46 + fresnel * 0.34 + foam * 0.35 + ripRing * 0.20, 0.44, 0.92);
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });

  const waterSurface = new THREE.Mesh(waterGeo, waterSurfaceMat);
  waterSurface.position.set(0, 0, seaCenterZ);
  waterSurface.renderOrder = 5;
  baseGroup.add(waterSurface);

  // Helper for transparent glass-like seawater cutaway walls (sealed flush to wave top & sloped seabed)
  const makeWaterCutawayWall = (x0, z0, x1, z1, segs) => {
    const geo = new THREE.BufferGeometry();
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const wx = THREE.MathUtils.lerp(x0, x1, u);
      const wz = THREE.MathUtils.lerp(z0, z1, u);
      const tZ = (wz - SEA_Z_MIN) / seaDepth;
      const botY = THREE.MathUtils.lerp(SEABED_Y_FAR, SEABED_Y_NEAR, tZ) - 0.02;

      // Bottom vertex (v = 0)
      positions.push(wx, botY, wz);
      uvs.push(u, 0);
      // Top vertex (v = 1, displaced dynamically to wave height in vertex shader)
      positions.push(wx, WATER_Y, wz);
      uvs.push(u, 1);

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        ${GLSL_WAVE_FN}
        void main() {
          vUv = uv;
          vec3 p = position;
          if (uv.y > 0.5) {
            p.y = getWaveY(p.x, p.z, uTime);
          }
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          // Clear aquamarine-to-cerulean glass cutaway gradient
          vec3 topCol = vec3(0.42, 0.84, 0.90);
          vec3 botCol = vec3(0.16, 0.48, 0.70);
          vec3 col = mix(botCol, topCol, vUv.y);

          // Subtle diagonal underwater light shafts
          float shaft = sin((vWorldPos.x + vWorldPos.z) * 1.4 - vUv.y * 2.2 + uTime * 0.65) * 0.5 + 0.5;
          col += vec3(0.24, 0.42, 0.46) * pow(shaft, 3.0) * vUv.y * 0.35;

          // Bright glass-edge meniscus line along waving water surface
          float meniscus = smoothstep(0.92, 0.995, vUv.y);
          col = mix(col, vec3(0.92, 0.98, 1.0), meniscus * 0.82);

          // Crisp subtle vertical glass corner edges
          float edge = smoothstep(0.03, 0.0, vUv.x) + smoothstep(0.97, 1.0, vUv.x);
          col = mix(col, vec3(0.75, 0.93, 0.98), clamp(edge, 0.0, 1.0) * 0.32);

          float alpha = mix(0.60, 0.42, vUv.y) + meniscus * 0.32;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    baseGroup.add(mesh);
    updaters.push((t) => {
      mat.uniforms.uTime.value = t;
    });
  };

  // Back wall (-Z = -10), Left cutaway (-X = -10), Right cutaway (+X = +10) flush to seawall joint
  makeWaterCutawayWall(-BASE_HALF, SEA_Z_MIN, BASE_HALF, SEA_Z_MIN, 64);
  makeWaterCutawayWall(-BASE_HALF, SEA_Z_MAX + 0.01, -BASE_HALF, SEA_Z_MIN, 24);
  makeWaterCutawayWall(BASE_HALF, SEA_Z_MIN, BASE_HALF, SEA_Z_MAX + 0.01, 24);

  updaters.push((t) => {
    waterSurfaceMat.uniforms.uTime.value = t;
  });

  // -------------------------------------------------------------------------
  // 5. Seawall Promenade & Coastal Guardrail (海堤护栏)
  // -------------------------------------------------------------------------
  const promDepth = PROMENADE_Z_MAX - SEA_Z_MAX; // 0.75
  const promCenterZ = (SEA_Z_MAX + PROMENADE_Z_MAX) / 2;
  const promTex = createStoneBrickTexture(6.2, 0.45);
  const promMat = createToonMaterial({
    map: promTex,
    color: 0xd0cfd8,
    rimStrength: 0.22,
    shadowTintStrength: 0.24,
    wetness: 0.48,
  });
  const promMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE, 0.12, promDepth),
    promMat
  );
  promMesh.position.set(0, 0.03, promCenterZ);
  promMesh.receiveShadow = true;
  addInkEdges(promMesh, 35, 0.3);
  baseGroup.add(promMesh);

  // Coastal tubular steel guardrail (海堤护栏) along seawall edge z = -6.88
  const guardrailGroup = new THREE.Group();
  const railMetalMat = createToonMaterial({
    color: 0xe6e8ef,
    rimStrength: 0.36,
    shadowTintStrength: 0.22,
    wetness: 0.45,
  });
  const basePlateMat = createToonMaterial({ color: 0x747785, rimStrength: 0.18 });

  const railZ = SEA_Z_MAX + 0.12; // -6.88
  const railSpan = BASE_SIZE - 0.32;
  const railYTop = 0.90;
  const railYMid = 0.54;

  for (const ry of [railYTop, railYMid]) {
    const barGeo = new THREE.CylinderGeometry(0.032, 0.032, railSpan, 10);
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, railMetalMat);
    bar.position.set(0, ry, railZ);
    bar.castShadow = true;
    bar.receiveShadow = true;
    addOutline(bar, 0.012);
    guardrailGroup.add(bar);
  }

  const postCount = 13;
  const postGeo = new THREE.CylinderGeometry(0.036, 0.038, 0.88, 10);
  const plateGeo = new THREE.BoxGeometry(0.14, 0.035, 0.14);
  for (let i = 0; i < postCount; i++) {
    const px = -railSpan / 2 + (i / (postCount - 1)) * railSpan;
    const post = new THREE.Mesh(postGeo, railMetalMat);
    post.position.set(px, 0.09 + 0.44, railZ);
    post.castShadow = true;
    post.receiveShadow = true;
    addOutline(post, 0.012);
    guardrailGroup.add(post);

    const plate = new THREE.Mesh(plateGeo, basePlateMat);
    plate.position.set(px, 0.095, railZ);
    guardrailGroup.add(plate);
  }
  baseGroup.add(guardrailGroup);

  // -------------------------------------------------------------------------
  // 6. Coastal Highway (滨海公路) & Zebra Crossing (斑马线)
  // -------------------------------------------------------------------------
  const roadDepth = ROAD_Z_MAX - ROAD_Z_MIN; // 3.10
  const roadCenterZ = (ROAD_Z_MIN + ROAD_Z_MAX) / 2; // -4.70
  const asphaltTex = createWetAsphaltTexture(6.0, 1.3);
  const asphaltMat = createToonMaterial({
    map: asphaltTex,
    rimStrength: 0.16,
    shadowTintStrength: 0.24,
    wetness: 0.68,
  });
  const roadMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BASE_SIZE, 0.05, roadDepth),
    asphaltMat
  );
  roadMesh.position.set(0, -0.005, roadCenterZ); // Top face at y = +0.02
  roadMesh.receiveShadow = true;
  baseGroup.add(roadMesh);

  // Road white paint lines (polygonOffset avoids any z-fighting)
  const paintWhiteMat = createToonMaterial({
    color: 0xf1efe9,
    rimStrength: 0.12,
    shadowTintStrength: 0.22,
    wetness: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const paintAmberMat = createToonMaterial({
    color: 0xeeb849,
    rimStrength: 0.14,
    shadowTintStrength: 0.22,
    wetness: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const roadPaintY = 0.024;
  // North & south road edge lines
  for (const lz of [ROAD_Z_MIN + 0.14, ROAD_Z_MAX - 0.14]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(BASE_SIZE, 0.10), paintWhiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, roadPaintY, lz);
    line.receiveShadow = true;
    baseGroup.add(line);
  }

  // Center dashed road markings (skipping cleanly around the zebra crossing)
  for (let x = -9.1; x <= 9.1; x += 1.65) {
    if (Math.abs(x) < 2.25) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.10), paintAmberMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, roadPaintY, roadCenterZ);
    dash.receiveShadow = true;
    baseGroup.add(dash);
  }

  // Stop lines flanking the zebra crossing
  for (const sx of [-2.05, 2.05]) {
    const stopBar = new THREE.Mesh(new THREE.PlaneGeometry(0.24, roadDepth * 0.44), paintWhiteMat);
    stopBar.rotation.x = -Math.PI / 2;
    stopBar.position.set(sx, roadPaintY, sx < 0 ? roadCenterZ + roadDepth * 0.22 : roadCenterZ - roadDepth * 0.22);
    stopBar.receiveShadow = true;
    baseGroup.add(stopBar);
  }

  // Zebra Crossing (斑马线) connecting stone-brick path across coastal road to promenade
  const zebraCount = 6;
  const zebraW = 2.55;
  const zebraStartZ = ROAD_Z_MIN + 0.34;
  const zebraEndZ = ROAD_Z_MAX - 0.34;
  for (let i = 0; i < zebraCount; i++) {
    const zz = THREE.MathUtils.lerp(zebraStartZ, zebraEndZ, i / (zebraCount - 1));
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(zebraW, 0.28), paintWhiteMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, roadPaintY + 0.002, zz);
    stripe.receiveShadow = true;
    baseGroup.add(stripe);
  }

  // Concrete south road curb split cleanly around the stone-brick path opening
  const curbH = 0.11;
  const curbD = 0.18;
  const leftCurbW = BASE_HALF - PATH_HALF_W - 0.06;
  const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(leftCurbW, curbH, curbD), concreteMat);
  leftCurb.position.set(-BASE_HALF + leftCurbW / 2, curbH / 2 - 0.01, ROAD_Z_MAX + curbD / 2);
  leftCurb.receiveShadow = true;
  leftCurb.castShadow = true;
  addInkEdges(leftCurb, 35, 0.28);
  baseGroup.add(leftCurb);

  const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(leftCurbW, curbH, curbD), concreteMat);
  rightCurb.position.set(BASE_HALF - leftCurbW / 2, curbH / 2 - 0.01, ROAD_Z_MAX + curbD / 2);
  rightCurb.receiveShadow = true;
  rightCurb.castShadow = true;
  addInkEdges(rightCurb, 35, 0.28);
  baseGroup.add(rightCurb);

  // -------------------------------------------------------------------------
  // 7. Stone-Brick Paved Path (石砖铺成的小路) with Smooth Crossing Ramps
  // -------------------------------------------------------------------------
  const pathLen = PATH_Z_MAX - PATH_Z_MIN; // 13.15
  const pathCenterZ = (PATH_Z_MIN + PATH_Z_MAX) / 2;
  const pathGeo = new THREE.BoxGeometry(PATH_HALF_W * 2, 0.08, pathLen, 10, 1, 64);
  const pPos = pathGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    const wx = pPos.getX(i);
    const wz = pPos.getZ(i) + pathCenterZ;
    const elev = getPathElevation(wx, wz);
    if (pPos.getY(i) > 0) {
      pPos.setY(i, elev);
    } else {
      pPos.setY(i, -0.04);
    }
  }
  pathGeo.computeVertexNormals();

  const stoneBrickTex = createStoneBrickTexture(1.35, 6.2);
  const stonePathMat = createToonMaterial({
    map: stoneBrickTex,
    rimStrength: 0.22,
    shadowTintStrength: 0.26,
    wetness: 0.62,
  });
  const stonePathMesh = new THREE.Mesh(pathGeo, stonePathMat);
  stonePathMesh.position.set(0, 0, pathCenterZ);
  stonePathMesh.receiveShadow = true;
  baseGroup.add(stonePathMesh);

  // Stone path side curb edgings following the exact ramp curve (broken neatly at crossing deck)
  const buildPathCurb = (sideSign) => {
    const curbX = sideSign * (PATH_HALF_W + 0.075);
    const segs = 56;
    const cGeo = new THREE.BoxGeometry(0.15, 0.10, pathLen, 1, 1, segs);
    const cPos = cGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const wz = cPos.getZ(i) + pathCenterZ;
      const elev = getPathElevation(curbX, wz);
      if (cPos.getY(i) > 0) {
        cPos.setY(i, elev + 0.032);
      } else {
        cPos.setY(i, -0.04);
      }
    }
    cGeo.computeVertexNormals();
    const curbMesh = new THREE.Mesh(cGeo, concreteMat);
    curbMesh.position.set(curbX, 0, pathCenterZ);
    curbMesh.receiveShadow = true;
    curbMesh.castShadow = true;
    baseGroup.add(curbMesh);
  };
  buildPathCurb(-1);
  buildPathCurb(1);

  // Small stone-paved terrace patio nook under the park bench (-4.9..-1.45, z = 4.9..6.95)
  const patioTex = createStoneBrickTexture(1.8, 1.2);
  const patioMat = createToonMaterial({
    map: patioTex,
    color: 0xd8d5df,
    rimStrength: 0.2,
    shadowTintStrength: 0.26,
    wetness: 0.45,
  });
  const patioMesh = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.05, 2.15), patioMat);
  patioMesh.position.set(-3.18, -0.006, 5.88);
  patioMesh.receiveShadow = true;
  baseGroup.add(patioMesh);

  // -------------------------------------------------------------------------
  // 8. Reflective Wet Rain Puddles (石砖路面与滨海公路积水反光 + 雨滴涟漪)
  // -------------------------------------------------------------------------
  const createPuddle = (x, z, rx, rz, rot = 0, sakuraWeight = 0.45) => {
    const shape = new THREE.Shape();
    const pts = 20;
    const rP = mulberry32(Math.floor((x + 30) * 100 + (z + 30) * 17));
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const wobble = 0.82 + 0.26 * Math.sin(a * 3 + rP() * 1.2) + 0.14 * Math.cos(a * 5);
      const px = Math.cos(a) * rx * wobble;
      const py = Math.sin(a) * rz * wobble;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape, 12);
    geo.rotateX(-Math.PI / 2);

    const uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
      uRedGlow: { value: 0 },
      uSakuraWeight: { value: sakuraWeight },
      uSeed: { value: rP() * 10.0 },
    };
    puddleUniforms.push(uniforms);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec2 vLocal;
        void main() {
          vLocal = position.xz;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uRedGlow;
        uniform float uSakuraWeight;
        uniform float uSeed;
        varying vec3 vWorldPos;
        varying vec2 vLocal;

        float puddleRing(vec2 p, vec2 c, float offset, float period) {
          float age = fract((uTime + offset) / period);
          float r = age * 0.48;
          float d = length(p - c);
          float wave = exp(-pow((d - r) * 32.0, 2.0)) * (1.0 - age) * smoothstep(0.0, 0.08, age);
          return wave;
        }

        void main() {
          vec3 vDir = normalize(cameraPosition - vWorldPos);
          float ndv = clamp(vDir.y, 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 1.85);

          // Sky + golden cloud-break reflection
          vec3 skyCol = mix(vec3(0.68, 0.72, 0.86), vec3(1.0, 0.88, 0.72), clamp(0.35 + fresnel * 0.65, 0.0, 1.0));
          // Soft pink sakura canopy reflection tint
          vec3 sakuraRefl = vec3(0.98, 0.76, 0.85);
          vec3 col = mix(skyCol, sakuraRefl, uSakuraWeight * 0.42);

          // Specular streak toward backlit sun
          vec3 hVec = normalize(normalize(uSunDir) + vDir);
          float spec = pow(max(hVec.y, 0.0), 48.0);
          col += vec3(1.0, 0.93, 0.78) * smoothstep(0.18, 0.52, spec) * 0.68;

          // Red crossing warning light shimmer in puddle
          col += vec3(1.0, 0.24, 0.28) * uRedGlow * 0.34;

          // Raindrop micro-ripples in puddle
          float r1 = puddleRing(vLocal, vec2(0.12, -0.08), uSeed * 0.31, 1.85);
          float r2 = puddleRing(vLocal, vec2(-0.18, 0.14), uSeed * 0.73 + 0.9, 2.15);
          float ringVal = clamp(r1 + r2, 0.0, 1.0);
          col = mix(col, vec3(0.98, 0.99, 1.0), ringVal * 0.68);

          // Soft feathered puddle rim
          float edgeDist = length(vLocal / vec2(${rx.toFixed(2)}, ${rz.toFixed(2)}));
          float edgeAlpha = smoothstep(1.05, 0.62, edgeDist);
          float alpha = clamp((0.36 + fresnel * 0.44 + ringVal * 0.25) * edgeAlpha, 0.0, 0.84);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    const baseY = z < ROAD_Z_MAX ? 0.027 : getPathElevation(x, z) + 0.008;
    mesh.position.set(x, baseY, z);
    mesh.rotation.y = rot;
    mesh.renderOrder = 3;
    baseGroup.add(mesh);
  };

  // Stone path puddles (on flat segments before/after ramps)
  createPuddle(-0.35, 5.8, 0.72, 0.92, 0.25, 0.72);
  createPuddle(0.42, 8.2, 0.66, 0.82, -0.35, 0.55);
  createPuddle(-0.22, -2.05, 0.62, 0.58, 0.15, 0.35);
  // Coastal road puddles (catching sky, sakura & yellow van!)
  createPuddle(-1.9, -4.2, 1.15, 0.64, 0.12, 0.22);
  createPuddle(3.6, -4.3, 1.25, 0.68, -0.1, 0.42);
  createPuddle(-6.8, -4.5, 0.95, 0.56, 0.2, 0.15);
  // Patio puddle near bench
  createPuddle(-2.8, 5.2, 0.55, 0.48, 0.4, 0.85);

  updaters.push((t, state) => {
    const redGlow = state?.crossingFlashGlow || 0;
    for (const u of puddleUniforms) {
      u.uTime.value = t;
      u.uRedGlow.value = redGlow;
    }
  });

  // -------------------------------------------------------------------------
  // 9. Inland-Left Raised Terrace with Graffiti Retaining Wall (带涂鸦的挡墙)
  // -------------------------------------------------------------------------
  const terraceW = TERRACE_X_MAX - TERRACE_X_MIN; // 7.75
  const terraceD = TERRACE_Z_MAX - TERRACE_Z_MIN; // 3.05
  const terraceCenterX = (TERRACE_X_MIN + TERRACE_X_MAX) / 2;
  const terraceCenterZ = (TERRACE_Z_MIN + TERRACE_Z_MAX) / 2;

  const graffitiTex = createGraffitiWallTexture();
  const stoneWallSideTex = createStoneWallTexture(1.6, 1.2);
  const graffitiMat = createToonMaterial({
    map: graffitiTex,
    rimStrength: 0.18,
    shadowTintStrength: 0.24,
    wetness: 0.25,
  });
  const terraceSideMat = createToonMaterial({
    map: stoneWallSideTex,
    rimStrength: 0.16,
    shadowTintStrength: 0.26,
    wetness: 0.22,
  });
  const terraceTopMat = createToonMaterial({
    color: 0x5c7c66,
    rimStrength: 0.18,
    shadowTintStrength: 0.28,
  });
  const terraceCutMat = createToonMaterial({
    color: 0x776868,
    rimStrength: 0.12,
    shadowTintStrength: 0.22,
  });

  // Box faces: +X (facing stone path with vibrant graffiti!), -X (diorama edge), +Y (grass top), -Y, +Z (diorama edge), -Z (graffiti mural!)
  const graffitiSideMat = createToonMaterial({
    map: createGraffitiWallTexture(),
    rimStrength: 0.20,
    shadowTintStrength: 0.24,
    wetness: 0.28,
  });
  const terraceMesh = new THREE.Mesh(
    new THREE.BoxGeometry(terraceW, TERRACE_Y, terraceD),
    [graffitiSideMat, terraceCutMat, terraceTopMat, trayMat, terraceCutMat, graffitiMat]
  );
  terraceMesh.position.set(terraceCenterX, TERRACE_Y / 2 - 0.02, terraceCenterZ);
  terraceMesh.castShadow = true;
  terraceMesh.receiveShadow = true;
  addInkEdges(terraceMesh, 35, 0.42);
  baseGroup.add(terraceMesh);

  // Concrete coping cap ledges along front & path-side edges of the graffiti retaining wall
  const capFront = new THREE.Mesh(
    new THREE.BoxGeometry(terraceW + 0.08, 0.12, 0.26),
    concreteMat
  );
  capFront.position.set(terraceCenterX + 0.02, TERRACE_Y + 0.02, TERRACE_Z_MIN + 0.10);
  capFront.castShadow = true;
  capFront.receiveShadow = true;
  addInkEdges(capFront, 35, 0.35);
  baseGroup.add(capFront);

  const capSide = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.12, terraceD),
    concreteMat
  );
  capSide.position.set(TERRACE_X_MAX - 0.10, TERRACE_Y + 0.02, terraceCenterZ);
  capSide.castShadow = true;
  capSide.receiveShadow = true;
  addInkEdges(capSide, 35, 0.35);
  baseGroup.add(capSide);

  // -------------------------------------------------------------------------
  // 10. Chain-Link Fences (铁丝网围栏) — Terrace Top + Inland Trackside
  // -------------------------------------------------------------------------
  const buildChainLinkRun = (p0, p1, baseY, height = 1.25) => {
    const group = new THREE.Group();
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const fenceMetalMat = createToonMaterial({
      color: 0xa4acb9,
      rimStrength: 0.30,
      shadowTintStrength: 0.22,
      wetness: 0.35,
    });
    const wireTex = createChainLinkTexture(len * 2.2, height * 2.2);
    const wireMat = new THREE.MeshBasicMaterial({
      map: wireTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });

    // Wire mesh panel
    const panelGeo = new THREE.PlaneGeometry(len, height - 0.08);
    const panel = new THREE.Mesh(panelGeo, wireMat);
    panel.position.set(0, height / 2, 0);
    panel.rotation.y = Math.PI / 2;
    group.add(panel);

    // Top & bottom tubular rails
    for (const ry of [0.06, height]) {
      const railGeo = new THREE.CylinderGeometry(0.022, 0.022, len, 8);
      railGeo.rotateX(Math.PI / 2);
      const rail = new THREE.Mesh(railGeo, fenceMetalMat);
      rail.position.set(0, ry, 0);
      rail.castShadow = true;
      group.add(rail);
    }

    // Vertical posts
    const numPosts = Math.max(2, Math.round(len / 1.5) + 1);
    const pGeo = new THREE.CylinderGeometry(0.028, 0.028, height + 0.08, 8);
    for (let i = 0; i < numPosts; i++) {
      const pz = -len / 2 + (i / (numPosts - 1)) * len;
      const post = new THREE.Mesh(pGeo, fenceMetalMat);
      post.position.set(0, height / 2, pz);
      post.castShadow = true;
      addOutline(post, 0.008);
      group.add(post);
    }

    group.position.set((p0.x + p1.x) / 2, baseY, (p0.z + p1.z) / 2);
    group.rotation.y = angle;
    baseGroup.add(group);
  };

  // Fence topping the graffiti retaining wall
  buildChainLinkRun(
    new THREE.Vector3(-9.82, 0, TERRACE_Z_MIN + 0.12),
    new THREE.Vector3(TERRACE_X_MAX - 0.12, 0, TERRACE_Z_MIN + 0.12),
    TERRACE_Y + 0.06,
    1.22
  );
  buildChainLinkRun(
    new THREE.Vector3(TERRACE_X_MAX - 0.12, 0, TERRACE_Z_MIN + 0.12),
    new THREE.Vector3(TERRACE_X_MAX - 0.12, 0, BASE_HALF - 0.18),
    TERRACE_Y + 0.06,
    1.22
  );

  // Second chain-link fence running neatly along the right-inland track property border
  const fTrackA = trackToWorld(4.6, 2.55, 0);
  const fTrackB = trackToWorld(9.4, 2.55, 0);
  buildChainLinkRun(fTrackA, fTrackB, 0.0, 1.32);

  // -------------------------------------------------------------------------
  // 11. Wooden & Cast-Iron Park Bench (长椅) in front of Graffiti Wall
  // -------------------------------------------------------------------------
  const benchGroup = new THREE.Group();
  const benchWoodMat = createToonMaterial({
    color: 0xa67355,
    rimStrength: 0.24,
    shadowTintStrength: 0.28,
    wetness: 0.36,
  });
  const benchIronMat = createToonMaterial({
    color: 0x324743,
    rimStrength: 0.25,
    shadowTintStrength: 0.2,
    wetness: 0.35,
  });

  const benchLen = 1.62;
  // 3 seat wood slats
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(benchLen, 0.042, 0.115), benchWoodMat);
    slat.position.set(0, 0.44 - i * 0.006, -0.14 + i * 0.135);
    slat.castShadow = true;
    slat.receiveShadow = true;
    addOutline(slat, 0.011);
    benchGroup.add(slat);
  }
  // 2 backrest wood slats
  for (let i = 0; i < 2; i++) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(benchLen, 0.115, 0.04), benchWoodMat);
    back.position.set(0, 0.65 + i * 0.145, 0.22 + i * 0.025);
    back.rotation.x = -0.17;
    back.castShadow = true;
    back.receiveShadow = true;
    addOutline(back, 0.011);
    benchGroup.add(back);
  }
  // Cast-iron legs & curved armrests resting firmly on patio y = 0.02
  for (const lx of [-0.66, 0.66]) {
    const frontLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.44, 0.055), benchIronMat);
    frontLeg.position.set(lx, 0.22, -0.17);
    frontLeg.castShadow = true;
    addOutline(frontLeg, 0.01);
    benchGroup.add(frontLeg);

    const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.84, 0.055), benchIronMat);
    backLeg.position.set(lx, 0.42, 0.18);
    backLeg.rotation.x = -0.08;
    backLeg.castShadow = true;
    addOutline(backLeg, 0.01);
    benchGroup.add(backLeg);

    const seatBrace = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.045, 0.40), benchIronMat);
    seatBrace.position.set(lx, 0.40, 0.0);
    benchGroup.add(seatBrace);

    const armRest = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.38), benchIronMat);
    armRest.position.set(lx, 0.59, 0.0);
    addOutline(armRest, 0.009);
    benchGroup.add(armRest);

    const armSupport = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.18, 0.042), benchIronMat);
    armSupport.position.set(lx, 0.50, -0.16);
    benchGroup.add(armSupport);
  }

  // Seated squarely on the stone patio in front of the graffiti wall, facing the sakura crossing & ocean
  benchGroup.position.set(-3.35, 0.018, 6.22);
  benchGroup.rotation.y = 0.06;
  baseGroup.add(benchGroup);

  return {
    update(t, state) {
      for (const fn of updaters) fn(t, state);
    },
  };
}
