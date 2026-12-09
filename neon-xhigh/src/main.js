import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PALETTE, SUN_POS } from './config.js';
import { buildEnvironment } from './environment.js';
import { buildNatureAndAtmosphere } from './nature.js';
import { buildRailwayAndProps } from './railway.js';
import { buildCommuterTrain, buildVintageMinibus } from './vehicles.js';

// ---------------------------------------------------------------------------
// 1. Renderer, Scene & Camera (Pure Canvas — Zero UI Elements)
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true; // Cleanly slices the commuter train at the square diorama edges
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Soft lavender-mist atmospheric depth cue matching the rainy anime sky
scene.fog = new THREE.FogExp2(0x9da2bd, 0.0068);

const camera = new THREE.PerspectiveCamera(
  36,
  window.innerWidth / window.innerHeight,
  0.25,
  240
);
// Hero 3/4 miniature showcase viewpoint showing the full collectible square base, sakura crossing, van & sunlit ocean
camera.position.set(17.8, 12.2, 19.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.2, 1.15, -0.15);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.rotateSpeed = 0.78;
controls.zoomSpeed = 0.92;
controls.panSpeed = 0.75;
controls.minDistance = 4.2;
controls.maxDistance = 44.0;
controls.minPolarAngle = 0.14;
controls.maxPolarAngle = Math.PI * 0.56; // Allows dipping low to admire the transparent sea cross-section
controls.update();

// ---------------------------------------------------------------------------
// 2. Rainy-Day Japanese Anime Backlit Lighting Setup
// ---------------------------------------------------------------------------
// Golden-peach cloud-break sun streaming from the ocean side (-Z/-X), casting long anime shadows
const sunLight = new THREE.DirectionalLight(PALETTE.sunWarm, 2.25);
sunLight.position.copy(SUN_POS);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -14.5;
sunLight.shadow.camera.right = 14.5;
sunLight.shadow.camera.top = 14.5;
sunLight.shadow.camera.bottom = -14.5;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 62;
sunLight.shadow.bias = -0.00045;
sunLight.shadow.normalBias = 0.032;
scene.add(sunLight);

// Soft overcast blue-lavender zenith + violet-pink ground shadow bounce
const hemiLight = new THREE.HemisphereLight(0xc8d5f5, 0x9b72a8, 1.15);
scene.add(hemiLight);

// Gentle cool-lavender viewer-side fill so shadowed faces stay luminous and cel-clean
const fillLight = new THREE.DirectionalLight(0xd4c8f2, 0.44);
fillLight.position.set(14, 11, 16);
scene.add(fillLight);

// Subtle sakura canopy pink-violet under-glow beneath both giant cherry trees
const sakuraBounceL = new THREE.PointLight(0xf5a3cc, 0.72, 9.0, 1.6);
sakuraBounceL.position.set(-4.3, 2.8, 4.1);
scene.add(sakuraBounceL);

const sakuraBounceR = new THREE.PointLight(0xf5a3cc, 0.65, 9.0, 1.6);
sakuraBounceR.position.set(4.8, 2.8, -0.4);
scene.add(sakuraBounceR);

// ---------------------------------------------------------------------------
// 3. Build All Diorama Modules
// ---------------------------------------------------------------------------
const environment = buildEnvironment(scene);
const railway = buildRailwayAndProps(scene);
const minibus = buildVintageMinibus(scene);
const train = buildCommuterTrain(scene);
const nature = buildNatureAndAtmosphere(scene);

// ---------------------------------------------------------------------------
// 4. Master Choreography State Machine (Gates, Lights, Train, Petals, Lamps)
// ---------------------------------------------------------------------------
function easeInOutCubic(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function computeChoreography(simTime) {
  const period = 26.0;
  const shifted = simTime + 1.5; // Starts shortly before the first warning bell so life unfolds soon
  const cycleIdx = Math.floor(shifted / period);
  const phase = shifted % period;
  const trainDir = cycleIdx % 2 === 0 ? 1 : -1;

  // Phase windows:
  // 0.0 - 3.5  : Calm rainy pause
  // 3.5 - 6.2  : Red warning lamps alternate flashing + direction arrow illuminates
  // 6.2 - 9.2  : Barrier gates lower smoothly with gentle mechanical settle bounce
  // 9.2 - 17.8 : Short 2-car commuter train glides cleanly across the diagonal track
  // 17.8 - 20.6: Barrier gates raise smoothly back upright, warning lights turn off
  // 20.6 - 26.0: Peaceful rainy-day stillness

  const crossingActive = phase >= 3.5 && phase < 18.6;

  let gateClosed = 0;
  if (phase >= 6.2 && phase < 9.2) {
    const u = (phase - 6.2) / 3.0;
    const base = easeInOutCubic(u);
    // Subtle authentic motorized settle bounce right as the gate reaches horizontal
    const bounce = u > 0.82 ? Math.sin(((u - 0.82) / 0.18) * Math.PI) * -0.025 : 0;
    gateClosed = THREE.MathUtils.clamp(base + bounce, 0, 1);
  } else if (phase >= 9.2 && phase < 17.8) {
    gateClosed = 1;
  } else if (phase >= 17.8 && phase < 20.6) {
    gateClosed = 1 - easeInOutCubic((phase - 17.8) / 2.8);
  }

  let trainS = -trainDir * 24.0;
  let trainSpeed = 0;
  if (phase >= 9.0 && phase <= 18.0) {
    const u = (phase - 9.0) / 9.0;
    // Slight smooth glide across the diorama (-18.5 to +18.5)
    trainS = THREE.MathUtils.lerp(-trainDir * 18.5, trainDir * 18.5, u);
    trainSpeed = 37.0 / 9.0;
  }

  // Streetlamps & vintage minibus headlights smoothly brighten up over the first ~9 seconds
  const lampWarmup = easeInOutCubic(THREE.MathUtils.clamp((simTime - 0.8) / 8.5, 0, 1)) * 0.85 + 0.15;

  const crossingFlashGlow = crossingActive ? 0.55 + 0.45 * Math.abs(Math.sin(simTime * Math.PI * 2.5)) : 0;

  return {
    crossingActive,
    crossingFlashGlow,
    gateClosed,
    trainS,
    trainDir,
    trainSpeed,
    lampWarmup,
  };
}

// ---------------------------------------------------------------------------
// 5. Animation Loop & Resize Handler
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let manualTime = null;

function stepScene(simTime, dt) {
  const state = computeChoreography(simTime);
  environment.update(simTime, state);
  railway.update(simTime, state);
  minibus.update(simTime, state);
  train.update(simTime, state);
  nature.update(simTime, state, dt);
  controls.update();
  renderer.render(scene, camera);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const simTime = manualTime !== null ? manualTime : clock.elapsedTime;
  stepScene(simTime, dt);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Non-visual inspection API (zero DOM/UI footprint)
window.__diorama = {
  setCamera(pos, target) {
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    renderer.render(scene, camera);
  },
  setTime(t) {
    manualTime = t;
    stepScene(t, 0.016);
  },
  resume() {
    manualTime = null;
  },
};
