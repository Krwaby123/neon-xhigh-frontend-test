import * as THREE from 'three';
import {
  BASE_HALF,
  CROSSING_DECK_Y,
  PALETTE,
  RAIL_TOP_Y,
  ROAD_Z_MAX,
  SEA_Z_MAX,
  TRACK_ANGLE,
  TRACK_COS,
  TRACK_GAUGE,
  TRACK_SIN,
  TRACK_Z0,
  mulberry32,
  trackToWorld,
} from './config.js';
import {
  createCrossingDeckTexture,
  createHazardStripeTexture,
  createRoadSignTexture,
  createSignalBoxFrontTexture,
  createSleeperWoodTexture,
  createStoneWallTexture,
} from './textures.js';
import { addInkEdges, addOutline, createToonMaterial } from './toon.js';

/**
 * Build a track-aligned extruded profile (cross-section in (d, y)) sliced razor-flush
 * at the square diorama boundaries x = ±BASE_HALF.
 */
function buildClippedTrackExtrusion(profilePoints, segments = 48) {
  // profilePoints: array of [d, y] forming a closed loop counter-clockwise
  const sMin = -12.0;
  const sMax = 12.0;
  const n = profilePoints.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const s = THREE.MathUtils.lerp(sMin, sMax, u);
    for (let j = 0; j < n; j++) {
      const [d, y] = profilePoints[j];
      let wx = s * TRACK_COS - d * TRACK_SIN;
      let wz = TRACK_Z0 + s * TRACK_SIN + d * TRACK_COS;
      // Slide cleanly along track tangent T so worldX is strictly clamped to [-9.99, +9.99]
      const clampedX = THREE.MathUtils.clamp(wx, -BASE_HALF + 0.01, BASE_HALF - 0.01);
      if (clampedX !== wx) {
        const ds = (clampedX - wx) / TRACK_COS;
        wx = clampedX;
        wz += ds * TRACK_SIN;
      }
      positions.push(wx, y, wz);
      uvs.push(u * 10, j / n);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < n; j++) {
      const jNext = (j + 1) % n;
      const a = i * n + j;
      const b = i * n + jNext;
      const c = (i + 1) * n + j;
      const d = (i + 1) * n + jNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildRailwayAndProps(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const updaters = [];

  // -------------------------------------------------------------------------
  // 1. Diagonal Ballast Bed + 1,100+ Instanced Multi-Sized Gravel Stones
  // -------------------------------------------------------------------------
  const ballastProfile = [
    [-1.32, -0.02],
    [-1.02, 0.135],
    [1.02, 0.135],
    [1.32, -0.02],
  ];
  const ballastGeo = buildClippedTrackExtrusion(ballastProfile, 54);
  const ballastMat = createToonMaterial({
    color: 0x77737e,
    rimStrength: 0.16,
    shadowTintStrength: 0.26,
    wetness: 0.22,
  });
  const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
  ballastMesh.receiveShadow = true;
  root.add(ballastMesh);

  // Instanced angular multi-sized ballast stones (大小不一的道砟碎石)
  const randBallast = mulberry32(1337);
  const stoneCount = 1550;
  const stoneGeo = new THREE.DodecahedronGeometry(0.058, 0);
  const stoneMat = createToonMaterial({
    color: 0xffffff,
    rimStrength: 0.18,
    shadowTintStrength: 0.26,
    wetness: 0.25,
  });
  const stoneInst = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stoneInst.receiveShadow = true;

  const stonePalette = [
    new THREE.Color(0x9a96a3),
    new THREE.Color(0x7e7a88),
    new THREE.Color(0x8e8386),
    new THREE.Color(0x6b6978),
    new THREE.Color(0xa9a3aa),
  ];
  const dummy = new THREE.Object3D();
  let placed = 0;
  let tries = 0;
  while (placed < stoneCount && tries < stoneCount * 4) {
    tries++;
    const s = (randBallast() - 0.5) * 21.4;
    if (Math.abs(s) < 1.56) continue; // Keep crossing deck clean
    const d = (randBallast() - 0.5) * 2.48;
    const wp = trackToWorld(s, d, 0);
    if (Math.abs(wp.x) > BASE_HALF - 0.12 || Math.abs(wp.z) > BASE_HALF - 0.12) continue;

    // Follow trapezoidal embankment slope height
    const ad = Math.abs(d);
    const bedY = ad <= 1.0 ? 0.132 : Math.max(0.0, 0.132 * (1 - (ad - 1.0) / 0.34));
    const scaleBase = 0.48 + randBallast() * 1.02;
    dummy.position.set(wp.x, bedY + scaleBase * 0.014, wp.z);
    dummy.rotation.set(randBallast() * 3.14, randBallast() * 6.28, randBallast() * 3.14);
    dummy.scale.set(
      scaleBase * (0.85 + randBallast() * 0.45),
      scaleBase * (0.48 + randBallast() * 0.35),
      scaleBase * (0.85 + randBallast() * 0.45)
    );
    dummy.updateMatrix();
    stoneInst.setMatrixAt(placed, dummy.matrix);
    stoneInst.setColorAt(placed, stonePalette[Math.floor(randBallast() * stonePalette.length)]);
    placed++;
  }
  stoneInst.count = placed;
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
  root.add(stoneInst);

  // -------------------------------------------------------------------------
  // 2. Weathered Wooden Sleepers (枕木木纹色差) & Tie-Plates / Fasteners (扣件)
  // -------------------------------------------------------------------------
  const randSleeper = mulberry32(2026);
  const sleeperMats = [0, 1, 2, 3].map((v) =>
    createToonMaterial({
      map: createSleeperWoodTexture(v),
      rimStrength: 0.18,
      shadowTintStrength: 0.28,
      wetness: 0.28,
    })
  );
  const sleeperGeo = new THREE.BoxGeometry(0.21, 0.11, 2.02);

  const sleeperPositions = [];
  for (let s = -10.5; s <= 10.5; s += 0.56) {
    if (Math.abs(s) < 1.56) continue; // Crossing deck covers sleepers cleanly
    const wp = trackToWorld(s, 0, 0);
    // Keep sleeper ends inside the 20x20 square base
    if (Math.abs(wp.x) > BASE_HALF - 0.38) continue;

    const mat = sleeperMats[Math.floor(randSleeper() * sleeperMats.length)];
    const sleeper = new THREE.Mesh(sleeperGeo, mat);
    sleeper.position.set(wp.x, 0.125 + (randSleeper() - 0.5) * 0.008, wp.z);
    sleeper.rotation.y = -TRACK_ANGLE + (randSleeper() - 0.5) * 0.016;
    sleeper.castShadow = true;
    sleeper.receiveShadow = true;
    addInkEdges(sleeper, 35, 0.32);
    root.add(sleeper);
    sleeperPositions.push(s);
  }

  // Instanced iron tie-plates & Pandrol/spike rail fasteners (扣件) at every sleeper-rail junction
  const plateGeo = new THREE.BoxGeometry(0.16, 0.022, 0.22);
  const plateMat = createToonMaterial({ color: 0x3b333c, rimStrength: 0.22, wetness: 0.45 });
  const clipGeo = new THREE.BoxGeometry(0.055, 0.036, 0.042);
  const clipMat = createToonMaterial({ color: 0x4f434a, rimStrength: 0.28, wetness: 0.55 });

  const platesInst = new THREE.InstancedMesh(plateGeo, plateMat, sleeperPositions.length * 2);
  const clipsInst = new THREE.InstancedMesh(clipGeo, clipMat, sleeperPositions.length * 4);
  let pIdx = 0;
  let cIdx = 0;

  for (const s of sleeperPositions) {
    for (const side of [-1, 1]) {
      const d = (side * TRACK_GAUGE) / 2;
      const wp = trackToWorld(s, d, 0.184);
      dummy.position.copy(wp);
      dummy.rotation.set(0, -TRACK_ANGLE, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      platesInst.setMatrixAt(pIdx++, dummy.matrix);

      // Pair of clamping clips/bolts flanking rail base foot
      for (const offset of [-0.068, 0.068]) {
        const cp = trackToWorld(s, d + offset, 0.198);
        dummy.position.copy(cp);
        dummy.rotation.set(0, -TRACK_ANGLE, 0);
        dummy.updateMatrix();
        clipsInst.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
  }
  platesInst.instanceMatrix.needsUpdate = true;
  clipsInst.instanceMatrix.needsUpdate = true;
  root.add(platesInst);
  root.add(clipsInst);

  // -------------------------------------------------------------------------
  // 3. Detailed Steel I-Profile Rails (钢轨) with Wet Reflective Tops
  // -------------------------------------------------------------------------
  const railWebMat = createToonMaterial({
    color: 0x5c4643, // Weathered iron-rust rail web & foot
    rimStrength: 0.24,
    shadowTintStrength: 0.22,
    wetness: 0.55,
  });
  const railHeadMat = createToonMaterial({
    color: 0xc2cbd9, // Polished rain-slicked steel rail running head
    rimStrength: 0.48,
    shadowTintStrength: 0.15,
    wetness: 0.96,
  });

  for (const side of [-1, 1]) {
    const dc = (side * TRACK_GAUGE) / 2;
    // Lower foot + web
    const webProfile = [
      [dc - 0.048, 0.178],
      [dc - 0.048, 0.196],
      [dc - 0.016, 0.204],
      [dc - 0.016, 0.246],
      [dc + 0.016, 0.246],
      [dc + 0.016, 0.204],
      [dc + 0.048, 0.196],
      [dc + 0.048, 0.178],
    ];
    const webMesh = new THREE.Mesh(buildClippedTrackExtrusion(webProfile, 48), railWebMat);
    webMesh.castShadow = true;
    webMesh.receiveShadow = true;
    root.add(webMesh);

    // Glossy polished steel rail head reaching exact RAIL_TOP_Y (0.27)
    const headProfile = [
      [dc - 0.030, 0.244],
      [dc - 0.030, RAIL_TOP_Y],
      [dc + 0.030, RAIL_TOP_Y],
      [dc + 0.030, 0.244],
    ];
    const headMesh = new THREE.Mesh(buildClippedTrackExtrusion(headProfile, 48), railHeadMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    root.add(headMesh);
  }

  // -------------------------------------------------------------------------
  // 4. Crossing Deck Panels (道口铺面板) with Flangeway Grooves
  // -------------------------------------------------------------------------
  const crossingGroup = new THREE.Group();
  crossingGroup.position.set(0, 0, TRACK_Z0);
  crossingGroup.rotation.y = -TRACK_ANGLE;
  root.add(crossingGroup);

  const deckTex = createCrossingDeckTexture();
  const deckMat = createToonMaterial({
    map: deckTex,
    rimStrength: 0.22,
    shadowTintStrength: 0.24,
    wetness: 0.65,
  });
  const deckSideMat = createToonMaterial({ color: 0x625e6e, rimStrength: 0.15 });
  const deckW = 3.04; // Spans neatly across the oblique stone-brick path

  // Center deck slab between the rails (leaving flangeway grooves beside each inner rail!)
  const centerSlab = new THREE.Mesh(
    new THREE.BoxGeometry(deckW, 0.14, TRACK_GAUGE - 0.16),
    [deckSideMat, deckSideMat, deckMat, deckSideMat, deckSideMat, deckSideMat]
  );
  centerSlab.position.set(0, CROSSING_DECK_Y - 0.07, 0);
  centerSlab.receiveShadow = true;
  addInkEdges(centerSlab, 35, 0.35);
  crossingGroup.add(centerSlab);

  // Outer deck slabs flanking the outer rail edges
  for (const side of [-1, 1]) {
    const outerSlab = new THREE.Mesh(
      new THREE.BoxGeometry(deckW, 0.16, 0.56),
      [deckSideMat, deckSideMat, deckMat, deckSideMat, deckSideMat, deckSideMat]
    );
    outerSlab.position.set(0, CROSSING_DECK_Y - 0.08, side * (TRACK_GAUGE / 2 + 0.32));
    outerSlab.receiveShadow = true;
    addInkEdges(outerSlab, 35, 0.32);
    crossingGroup.add(outerSlab);
  }

  // -------------------------------------------------------------------------
  // 5. Low Stone Walls Along Both Sides of Track (轨道两侧的矮石墙)
  // -------------------------------------------------------------------------
  const lowWallMat = createToonMaterial({
    map: createStoneWallTexture(3.8, 1),
    rimStrength: 0.20,
    shadowTintStrength: 0.26,
    wetness: 0.32,
  });
  const wallCapMat = createToonMaterial({
    color: PALETTE.concrete,
    rimStrength: 0.24,
    shadowTintStrength: 0.22,
    wetness: 0.36,
  });

  const buildLowStoneWall = (sStart, sEnd, dOffset, height = 0.56) => {
    const len = sEnd - sStart;
    const sMid = (sStart + sEnd) / 2;
    const wp = trackToWorld(sMid, dOffset, 0);

    const wallGroup = new THREE.Group();
    wallGroup.position.set(wp.x, 0, wp.z);
    wallGroup.rotation.y = -TRACK_ANGLE;

    const body = new THREE.Mesh(new THREE.BoxGeometry(len, height, 0.28), lowWallMat);
    body.position.y = height / 2 - 0.02;
    body.castShadow = true;
    body.receiveShadow = true;
    addOutline(body, 0.015);
    addInkEdges(body, 35, 0.34);
    wallGroup.add(body);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.08, 0.34), wallCapMat);
    cap.position.y = height + 0.02;
    cap.castShadow = true;
    cap.receiveShadow = true;
    addInkEdges(cap, 35, 0.36);
    wallGroup.add(cap);

    root.add(wallGroup);
  };

  // Inland side low stone walls
  buildLowStoneWall(-9.4, -2.9, 1.72, 0.56);
  buildLowStoneWall(4.3, 9.5, 1.72, 0.56);
  // Sea side low stone walls (safely inside coastal highway z = -3.15!)
  buildLowStoneWall(-9.1, -2.95, -1.62, 0.52);
  buildLowStoneWall(2.75, 9.5, -1.68, 0.56);

  // -------------------------------------------------------------------------
  // 6. Yellow-Black Protective Guardrails at Crossing Corners (黄黑防护栏)
  // -------------------------------------------------------------------------
  const hazardFenceTex = createHazardStripeTexture(3.0, 0.5, false);
  const hazardFenceMat = createToonMaterial({
    map: hazardFenceTex,
    rimStrength: 0.26,
    shadowTintStrength: 0.22,
    wetness: 0.36,
  });
  const hazardPostMat = createToonMaterial({
    color: PALETTE.hazardYellow,
    rimStrength: 0.24,
    wetness: 0.32,
  });
  const darkIronMat = createToonMaterial({
    color: 0x343140,
    rimStrength: 0.26,
    wetness: 0.42,
  });

  const buildGuardrailSegment = (sStart, sEnd, dOffset) => {
    const len = sEnd - sStart;
    const sMid = (sStart + sEnd) / 2;
    const wp = trackToWorld(sMid, dOffset, 0);
    const g = new THREE.Group();
    g.position.set(wp.x, 0, wp.z);
    g.rotation.y = -TRACK_ANGLE;

    // Two horizontal yellow-black striped bars
    for (const ry of [0.46, 0.84]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.075, 0.055), hazardFenceMat);
      bar.position.y = ry;
      bar.castShadow = true;
      bar.receiveShadow = true;
      addOutline(bar, 0.011);
      g.add(bar);
    }
    // End & center posts anchored in small concrete footings
    const posts = [-len / 2 + 0.04, 0, len / 2 - 0.04];
    for (const px of posts) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.92, 10), hazardPostMat);
      post.position.set(px, 0.46, 0);
      post.castShadow = true;
      addOutline(post, 0.01);
      g.add(post);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.08, 8), wallCapMat);
      foot.position.set(px, 0.03, 0);
      g.add(foot);
    }
    root.add(g);
  };

  buildGuardrailSegment(-2.82, -1.78, 1.54);
  buildGuardrailSegment(2.55, 3.65, 1.54);
  buildGuardrailSegment(-3.45, -2.55, -1.52);
  buildGuardrailSegment(1.76, 2.75, -1.52);

  // -------------------------------------------------------------------------
  // 7. Twin Japanese Crossing Alarm Posts (道口警报机) & Liftable Barrier Gates (道闸栏杆)
  // -------------------------------------------------------------------------
  const poleHazardTex = createHazardStripeTexture(1.0, 5.5, false);
  const poleHazardMat = createToonMaterial({
    map: poleHazardTex,
    rimStrength: 0.28,
    shadowTintStrength: 0.22,
    wetness: 0.40,
  });
  const armHazardTex = createHazardStripeTexture(1.0, 8.5, true); // Wraps cleanly lengthwise with white reflective strips!
  const armHazardMat = createToonMaterial({
    map: armHazardTex,
    rimStrength: 0.30,
    shadowTintStrength: 0.20,
    wetness: 0.45,
  });
  const crossbuckMat = createToonMaterial({
    map: createHazardStripeTexture(4.0, 0.5, false),
    rimStrength: 0.25,
    wetness: 0.35,
  });
  const gearboxYellowMat = createToonMaterial({
    color: 0xe6b62e,
    rimStrength: 0.26,
    shadowTintStrength: 0.22,
    wetness: 0.42,
  });

  const crossingState = {
    lampMaterials: [],     // { left, right }
    arrowMaterials: [],    // { posDir, negDir }
    tipLampMaterials: [],
    armPivots: [],         // { pivot, dirSign }
    lampPointLights: [],
  };

  const buildCrossingPost = (sPos, dPos, armDirSign) => {
    // armDirSign: -1 means arm extends toward -s (Post A inland-right), +1 means arm extends toward +s (Post B sea-left)
    const wp = trackToWorld(sPos, dPos, 0);
    const group = new THREE.Group();
    group.position.set(wp.x, 0, wp.z);
    group.rotation.y = -TRACK_ANGLE;
    root.add(group);

    // Concrete foundation pedestal
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.46), wallCapMat);
    ped.position.y = 0.08;
    ped.castShadow = true;
    ped.receiveShadow = true;
    addOutline(ped, 0.014);
    group.add(ped);

    // Yellow-black diagonal striped cylindrical mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 3.25, 14), poleHazardMat);
    mast.position.y = 1.72;
    mast.castShadow = true;
    mast.receiveShadow = true;
    addOutline(mast, 0.015);
    group.add(mast);

    // Top acoustic alarm speaker / bell housing
    const bellStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 10), darkIronMat);
    bellStem.position.y = 3.42;
    group.add(bellStem);
    const bellDome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.16, 14), darkIronMat);
    bellDome.position.y = 3.55;
    bellDome.castShadow = true;
    addOutline(bellDome, 0.013);
    group.add(bellDome);

    // Crossbuck X-sign (踏切警標) facing approaching pedestrians (along ±d / local ±Z)
    const faceZ = dPos > 0 ? 0.10 : -0.10;
    const crossGroup = new THREE.Group();
    crossGroup.position.set(0, 2.74, faceZ);
    for (const rot of [Math.PI / 4, -Math.PI / 4]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.032), crossbuckMat);
      blade.rotation.z = rot;
      blade.castShadow = true;
      addOutline(blade, 0.012);
      crossGroup.add(blade);
    }
    group.add(crossGroup);

    // Twin Red Flashing Warning Lamps with deep curved hood visors (遮光罩与灯罩)
    const lampBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.065, 0.065), darkIronMat);
    lampBar.position.set(0, 2.12, faceZ * 0.9);
    lampBar.castShadow = true;
    addOutline(lampBar, 0.01);
    group.add(lampBar);

    const makeRedLamp = (lx) => {
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 2.12, faceZ * 1.15);
      // Orient face outward toward approaching pedestrian
      if (dPos < 0) lGroup.rotation.y = Math.PI;

      // Rear circular black housing
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.135, 0.12, 16), darkIronMat);
      housing.rotation.x = Math.PI / 2;
      housing.castShadow = true;
      addOutline(housing, 0.012);
      lGroup.add(housing);

      // Curved black sun-hood visor (遮光罩) over upper half of lens
      const visorGeo = new THREE.CylinderGeometry(0.152, 0.152, 0.20, 16, 1, true, -Math.PI * 0.12, Math.PI * 1.24);
      visorGeo.rotateX(Math.PI / 2);
      visorGeo.rotateZ(Math.PI * 0.5);
      const visor = new THREE.Mesh(
        visorGeo,
        createToonMaterial({ color: 0x24202e, side: THREE.DoubleSide, rimStrength: 0.2 })
      );
      visor.position.z = 0.11;
      visor.castShadow = true;
      lGroup.add(visor);

      // Ribbed domed ruby-red lens (灯罩) — both front and small rear peek lens
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0x62161f,
        emissive: 0xff2233,
        emissiveIntensity: 0.08,
        roughness: 0.25,
        metalness: 0.1,
      });
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.z = 0.05;
      lGroup.add(lens);

      group.add(lGroup);
      return lensMat;
    };

    const leftLampMat = makeRedLamp(-0.34);
    const rightLampMat = makeRedLamp(0.34);
    crossingState.lampMaterials.push({ left: leftLampMat, right: rightLampMat });

    // Local soft crimson point light right in front of the flashing lamps
    const flashLight = new THREE.PointLight(0xff2c3c, 0, 5.2, 1.8);
    flashLight.position.set(0, 2.15, faceZ * 3.5);
    group.add(flashLight);
    crossingState.lampPointLights.push(flashLight);

    // Train Direction Indicator Box (列车方向指示器) mounted below lamps
    const dirBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.13), darkIronMat);
    dirBox.position.set(0, 1.62, faceZ * 1.1);
    dirBox.castShadow = true;
    addOutline(dirBox, 0.011);
    group.add(dirBox);

    // Helper for crisp triangular glowing LED arrows (← and →)
    const makeArrowMesh = (pointRight) => {
      const shape = new THREE.Shape();
      if (pointRight) {
        shape.moveTo(-0.10, 0.03);
        shape.lineTo(0.01, 0.03);
        shape.lineTo(0.01, 0.068);
        shape.lineTo(0.11, 0);
        shape.lineTo(0.01, -0.068);
        shape.lineTo(0.01, -0.03);
        shape.lineTo(-0.10, -0.03);
      } else {
        shape.moveTo(0.10, 0.03);
        shape.lineTo(-0.01, 0.03);
        shape.lineTo(-0.01, 0.068);
        shape.lineTo(-0.11, 0);
        shape.lineTo(-0.01, -0.068);
        shape.lineTo(-0.01, -0.03);
        shape.lineTo(0.10, -0.03);
      }
      shape.closePath();
      const mat = new THREE.MeshBasicMaterial({ color: 0x3b2a1e });
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
      const zOff = dPos > 0 ? 0.072 : -0.072;
      mesh.position.set(pointRight ? 0.13 : -0.13, 1.62, faceZ * 1.1 + zOff);
      if (dPos < 0) mesh.rotation.y = Math.PI;
      group.add(mesh);
      return mat;
    };
    const posArrowMat = makeArrowMesh(true);
    const negArrowMat = makeArrowMesh(false);
    crossingState.arrowMaterials.push({ posDir: posArrowMat, negDir: negArrowMat });

    // Motorized Barrier Gate Mechanism Box (遮断機本体) beside mast
    const boxX = -armDirSign * 0.24;
    const gateBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.28), gearboxYellowMat);
    gateBox.position.set(boxX, 0.72, 0);
    gateBox.castShadow = true;
    gateBox.receiveShadow = true;
    addOutline(gateBox, 0.014);
    addInkEdges(gateBox, 35, 0.35);
    group.add(gateBox);

    const gateBoxPed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.32), darkIronMat);
    gateBoxPed.position.set(boxX, 0.21, 0);
    gateBoxPed.castShadow = true;
    addOutline(gateBoxPed, 0.013);
    group.add(gateBoxPed);

    // Pivot Group for Liftable Barrier Arm (可升降的道闸栏杆)
    const armPivot = new THREE.Group();
    armPivot.position.set(boxX, 0.92, dPos > 0 ? 0.17 : -0.17);
    group.add(armPivot);

    // Pivot axle cap
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 12), darkIronMat);
    axle.rotation.x = Math.PI / 2;
    armPivot.add(axle);

    // Counterweight arm extending behind pivot
    const cwRod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.055), darkIronMat);
    cwRod.position.set(-armDirSign * 0.24, 0, 0);
    armPivot.add(cwRod);
    const cwBlock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.12), darkIronMat);
    cwBlock.position.set(-armDirSign * 0.46, 0, 0);
    cwBlock.castShadow = true;
    addOutline(cwBlock, 0.012);
    armPivot.add(cwBlock);

    // Tapered yellow-black barrier arm with reflective stripes (道闸杆与反光条)
    const armLen = 3.22;
    const armGeo = new THREE.CylinderGeometry(0.024, 0.044, armLen, 10);
    armGeo.rotateZ(armDirSign > 0 ? -Math.PI / 2 : Math.PI / 2);
    const armMesh = new THREE.Mesh(armGeo, armHazardMat);
    armMesh.position.set(armDirSign * (armLen / 2), 0, 0);
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    addOutline(armMesh, 0.011);
    armPivot.add(armMesh);

    // Subtle reflective collar rings along the barrier arm
    const reflectMat = new THREE.MeshBasicMaterial({ color: 0xfff8e8 });
    for (const frac of [0.28, 0.54, 0.78]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.075, 10), reflectMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(armDirSign * armLen * frac, 0, 0);
      armPivot.add(collar);
    }

    // Small glowing red LED tip lamp at the far end of the barrier arm (杆端小红灯)
    const tipLampMat = new THREE.MeshStandardMaterial({
      color: 0x8a1b24,
      emissive: 0xff2b3c,
      emissiveIntensity: 0.4,
      roughness: 0.25,
    });
    const tipLamp = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), tipLampMat);
    tipLamp.position.set(armDirSign * (armLen + 0.02), 0, 0);
    armPivot.add(tipLamp);
    crossingState.tipLampMaterials.push(tipLampMat);

    // Start raised upright (84 deg)
    const upAngle = armDirSign * (84 * Math.PI) / 180;
    armPivot.rotation.z = upAngle;
    crossingState.armPivots.push({ pivot: armPivot, dirSign: armDirSign });
  };

  // Post A (inland-right): arm closes in -s direction across the stone path
  buildCrossingPost(2.15, 1.84, -1);
  // Post B (sea-left): arm closes in +s direction across the stone path
  buildCrossingPost(-2.15, -1.84, 1);

  // -------------------------------------------------------------------------
  // 8. Detailed Signal Control Cabinet (信号控制箱: 门缝、铭牌、散热百叶、走线管)
  // -------------------------------------------------------------------------
  const sigBoxPos = trackToWorld(3.48, 2.18, 0);
  const sigGroup = new THREE.Group();
  sigGroup.position.set(sigBoxPos.x, 0, sigBoxPos.z);
  sigGroup.rotation.y = 0.22; // Angled nicely toward hero view & crossing path so doors & nameplate are prominently visible
  root.add(sigGroup);

  const sigPad = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.68), wallCapMat);
  sigPad.position.y = 0.07;
  sigPad.castShadow = true;
  sigPad.receiveShadow = true;
  addOutline(sigPad, 0.014);
  sigGroup.add(sigPad);

  const sigFrontTex = createSignalBoxFrontTexture();
  const sigBodyMat = createToonMaterial({
    color: 0xd9d6d3,
    rimStrength: 0.25,
    shadowTintStrength: 0.24,
    wetness: 0.36,
  });
  const sigFrontMat = createToonMaterial({
    map: sigFrontTex,
    rimStrength: 0.24,
    shadowTintStrength: 0.22,
    wetness: 0.38,
  });
  // BoxGeometry face 4 = +Z (facing inland/viewer), face 5 = -Z (facing track)
  const sigCabinet = new THREE.Mesh(
    new THREE.BoxGeometry(0.90, 1.38, 0.52),
    [sigBodyMat, sigBodyMat, sigBodyMat, sigBodyMat, sigFrontMat, sigBodyMat]
  );
  sigCabinet.position.y = 0.15 + 0.69;
  sigCabinet.castShadow = true;
  sigCabinet.receiveShadow = true;
  addOutline(sigCabinet, 0.016);
  addInkEdges(sigCabinet, 35, 0.38);
  sigGroup.add(sigCabinet);

  // Sloped rain overhang roof cap on control box
  const sigRoof = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.07, 0.62), createToonMaterial({ color: 0xbcb9bf, wetness: 0.45 }));
  sigRoof.position.y = 1.56;
  sigRoof.rotation.x = 0.06;
  sigRoof.castShadow = true;
  addOutline(sigRoof, 0.013);
  sigGroup.add(sigRoof);

  // 3D physical handle relief + steel electrical conduit pipes leading cleanly into ground
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.13, 0.035), darkIronMat);
  handleBar.position.set(-0.04, 0.85, 0.275);
  sigGroup.add(handleBar);

  for (const cx of [-0.26, -0.14]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), darkIronMat);
    pipe.position.set(cx, 0.18, -0.30);
    pipe.rotation.x = 0.25;
    sigGroup.add(pipe);
  }

  // -------------------------------------------------------------------------
  // 9. Utility Poles (电线杆) & Dynamic Swaying Overhead Wires (架空电线)
  // -------------------------------------------------------------------------
  const poleConcreteMat = createToonMaterial({
    color: 0xbbb8c2,
    rimStrength: 0.24,
    shadowTintStrength: 0.24,
    wetness: 0.30,
  });
  const ceramicMat = createToonMaterial({ color: 0xf4f5f8, rimStrength: 0.35 });
  const transMat = createToonMaterial({ color: 0x7c8291, rimStrength: 0.22, wetness: 0.38 });

  const buildUtilityPole = (x, z, height = 6.5, rotY = 0, opts = {}) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    root.add(g);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, height, 12), poleConcreteMat);
    mast.position.y = height / 2 - 0.04;
    mast.castShadow = true;
    mast.receiveShadow = true;
    addOutline(mast, 0.016);
    g.add(mast);

    // Subtle yellow-black lower safety wrap band on roadside pole
    if (opts.safetyWrap) {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.142, 0.72, 12), poleHazardMat);
      wrap.position.y = 1.05;
      g.add(wrap);
    }

    // Metal climbing pegs alternating up the pole
    const pegGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6);
    pegGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 9; i++) {
      const peg = new THREE.Mesh(pegGeo, darkIronMat);
      const side = i % 2 === 0 ? 1 : -1;
      peg.position.set(side * 0.14, 2.0 + i * 0.42, 0);
      g.add(peg);
    }

    // Two galvanized steel crossarms with white ceramic insulators
    const attachPoints = [];
    for (const [armY, armW] of [[height - 0.52, 1.48], [height - 1.15, 1.24]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armW, 0.07, 0.07), darkIronMat);
      arm.position.y = armY;
      arm.castShadow = true;
      addOutline(arm, 0.01);
      g.add(arm);

      // Diagonal V-braces
      for (const sgn of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), darkIronMat);
        brace.position.set(sgn * 0.22, armY - 0.18, 0);
        brace.rotation.z = sgn * 0.65;
        g.add(brace);
      }

      for (const ix of [-armW * 0.42, armW * 0.42]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.11, 8), ceramicMat);
        ins.position.set(ix, armY + 0.08, 0);
        g.add(ins);
        const worldPt = new THREE.Vector3(ix, armY + 0.12, 0);
        g.updateMatrixWorld(true);
        worldPt.applyMatrix4(g.matrixWorld);
        attachPoints.push(worldPt);
      }
    }

    // Pole-mounted cylindrical electrical transformer on designated pole
    if (opts.transformer) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 14), transMat);
      tr.position.set(0.32, height - 1.78, 0);
      tr.castShadow = true;
      addOutline(tr, 0.016);
      g.add(tr);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), darkIronMat);
      bracket.position.set(0.14, height - 1.68, 0);
      g.add(bracket);
    }

    // Railway overhead catenary cantilever arm reaching cleanly over track centerline
    let catenaryPt = null;
    if (opts.catenaryDir) {
      const dir = opts.catenaryDir; // +1 or -1 along local Z
      const reach = opts.catenaryReach || 2.15;
      const topArm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, reach), darkIronMat);
      topArm.position.set(0, 4.92, dir * (reach / 2));
      topArm.rotation.x = dir * 0.12;
      topArm.castShadow = true;
      g.add(topArm);

      const steadyArm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, reach * 0.96), darkIronMat);
      steadyArm.position.set(0, 4.38, dir * (reach * 0.48));
      g.add(steadyArm);

      const dropper = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 6), darkIronMat);
      dropper.position.set(0, 4.62, dir * (reach * 0.92));
      g.add(dropper);

      g.updateMatrixWorld(true);
      catenaryPt = new THREE.Vector3(0, 4.38, dir * (reach * 0.95)).applyMatrix4(g.matrixWorld);
    }

    return { attachPoints, catenaryPt };
  };

  // Place 4 poles thoughtfully framing the railway & seaside road clear of sakura canopies
  const pTrackLeft = trackToWorld(-8.3, 2.08, 0);
  const pTrackRight = trackToWorld(8.4, 2.08, 0);
  const pole1 = buildUtilityPole(pTrackLeft.x, pTrackLeft.z, 7.1, -TRACK_ANGLE, {
    transformer: true,
    catenaryDir: -1,
    catenaryReach: 2.12,
  });
  const pole2 = buildUtilityPole(pTrackRight.x, pTrackRight.z, 7.1, -TRACK_ANGLE, {
    catenaryDir: -1,
    catenaryReach: 2.12,
  });
  const pole3 = buildUtilityPole(-8.6, -2.78, 6.8, 0.06, { safetyWrap: true });
  const pole4 = buildUtilityPole(8.6, -2.75, 6.8, -0.06, { safetyWrap: true });

  // Dynamic swaying catenary overhead wires (架空电线轻微晃动)
  const dynamicWires = [];
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a2538, transparent: true, opacity: 0.85 });
  const catenaryWireMat = new THREE.LineBasicMaterial({ color: 0x363046, transparent: true, opacity: 0.9 });

  const addSwayWire = (pA, pB, sag = 0.45, phase = 0, isCatenary = false) => {
    const segs = 22;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(pA, pB, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(geo, isCatenary ? catenaryWireMat : wireMat);
    root.add(line);
    dynamicWires.push({ geo, pA: pA.clone(), pB: pB.clone(), sag, phase, segs });
  };

  // Power lines spanning seaside poles cleanly + high trackside lines clear of canopies
  for (let i = 0; i < 4; i++) {
    addSwayWire(pole3.attachPoints[i], pole4.attachPoints[i], 0.38 + (i % 2) * 0.10, i * 1.4 + 0.5);
  }
  // Upper-tier trackside transmission lines clearing above the sakura arch
  for (let i = 0; i < 2; i++) {
    addSwayWire(pole1.attachPoints[i], pole2.attachPoints[i], 0.30 + i * 0.08, i * 1.1);
  }
  // Feeder cross-wires connecting roadside poles to trackside poles
  addSwayWire(pole3.attachPoints[0], pole1.attachPoints[0], 0.28, 2.3);
  addSwayWire(pole4.attachPoints[1], pole2.attachPoints[1], 0.28, 3.1);

  // Railway overhead contact wire & messenger wire right above track centerline (y = 4.38)
  const catStart = trackToWorld(-10.2, 0, 4.38);
  const catEnd = trackToWorld(10.2, 0, 4.38);
  addSwayWire(catStart, catEnd, 0.04, 0.7, true);
  addSwayWire(
    trackToWorld(-10.2, 0, 4.86),
    trackToWorld(10.2, 0, 4.86),
    0.26,
    0.7,
    true
  );

  updaters.push((t) => {
    for (const w of dynamicWires) {
      const pos = w.geo.attributes.position;
      const swayZ = Math.sin(t * 1.45 + w.phase) * 0.055 + Math.sin(t * 2.7 + w.phase * 1.6) * 0.018;
      const swayY = Math.cos(t * 1.9 + w.phase) * 0.014;
      for (let i = 0; i <= w.segs; i++) {
        const u = i / w.segs;
        const arch = Math.sin(u * Math.PI);
        const x = THREE.MathUtils.lerp(w.pA.x, w.pB.x, u);
        const y = THREE.MathUtils.lerp(w.pA.y, w.pB.y, u) - arch * (w.sag + swayY);
        const z = THREE.MathUtils.lerp(w.pA.z, w.pB.z, u) + arch * swayZ;
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  });

  // -------------------------------------------------------------------------
  // 10. Streetlamps (路灯 — gradually lighting up in the rainy afternoon)
  // -------------------------------------------------------------------------
  const streetLampGlowMats = [];
  const streetLampLights = [];

  const buildStreetlamp = (x, baseY, z, rotY, lampH = 4.4) => {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = rotY;
    root.add(g);

    const poleMat = createToonMaterial({ color: 0x5c6272, rimStrength: 0.28, wetness: 0.45 });
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.35, 10), poleMat);
    foot.position.y = 0.17;
    foot.castShadow = true;
    g.add(foot);

    // Graceful curved Japanese coastal streetlamp arm
    const s = lampH / 4.44;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.25, 0),
      new THREE.Vector3(0, 3.3 * s, 0),
      new THREE.Vector3(0.08, 4.15 * s, 0),
      new THREE.Vector3(0.52, 4.46 * s, 0),
      new THREE.Vector3(0.92, 4.44 * s, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.042, 8, false);
    const tube = new THREE.Mesh(tubeGeo, poleMat);
    tube.castShadow = true;
    addOutline(tube, 0.012);
    g.add(tube);

    // Lamp hood
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.19), poleMat);
    hood.position.set(1.04, 4.44 * s, 0);
    hood.castShadow = true;
    addOutline(hood, 0.011);
    g.add(hood);

    // Warm frosted lamp diffuser
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: PALETTE.lampWarm,
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.14), bulbMat);
    bulb.position.set(1.04, 4.38 * s, 0);
    g.add(bulb);
    streetLampGlowMats.push(bulbMat);

    const ptLight = new THREE.PointLight(0xffcb78, 0, 7.8, 1.7);
    ptLight.position.set(1.04, 4.18 * s, 0);
    g.add(ptLight);
    streetLampLights.push(ptLight);
  };

  // Along stone-brick path (positioned cleanly clear of Tree 1 canopy!) + two along coastal promenade
  buildStreetlamp(-1.82, 0.0, 8.25, 0.0, 3.82);
  buildStreetlamp(3.35, 0.08, -6.58, -Math.PI / 2, 4.45);
  buildStreetlamp(-7.65, 0.08, -6.58, -Math.PI / 2, 4.45);

  // -------------------------------------------------------------------------
  // 11. Orange-Hooded Convex Road Mirror (道路反光镜)
  // -------------------------------------------------------------------------
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(2.05, 0, -2.55);
  mirrorGroup.rotation.y = -0.62; // Angled nicely toward crossing & coastal highway
  root.add(mirrorGroup);

  const mirrorPole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 2.75, 10), poleHazardMat);
  mirrorPole.position.y = 1.36;
  mirrorPole.castShadow = true;
  addOutline(mirrorPole, 0.011);
  mirrorGroup.add(mirrorPole);

  const orangeHoodMat = createToonMaterial({
    color: 0xf07834,
    rimStrength: 0.32,
    shadowTintStrength: 0.22,
    wetness: 0.42,
  });
  // Circular orange mirror back rim + protective top rain visor
  const mBack = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 22), orangeHoodMat);
  mBack.rotation.x = Math.PI / 2;
  mBack.position.set(0, 2.66, 0.08);
  mBack.castShadow = true;
  addOutline(mBack, 0.014);
  mirrorGroup.add(mBack);

  const mVisorGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.14, 20, 1, true, -Math.PI * 0.1, Math.PI * 1.2);
  mVisorGeo.rotateX(Math.PI / 2);
  mVisorGeo.rotateZ(Math.PI * 0.5);
  const mVisor = new THREE.Mesh(mVisorGeo, createToonMaterial({ color: 0xf07834, side: THREE.DoubleSide }));
  mVisor.position.set(0, 2.66, 0.14);
  mirrorGroup.add(mVisor);

  // Convex reflective glass dome
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0xd8e4f5,
    emissive: 0x58627a,
    emissiveIntensity: 0.25,
    metalness: 0.85,
    roughness: 0.14,
  });
  const mGlass = new THREE.Mesh(new THREE.SphereGeometry(0.295, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.36), mirrorGlassMat);
  mGlass.rotation.x = Math.PI / 2;
  mGlass.position.set(0, 2.66, 0.03);
  mirrorGroup.add(mGlass);

  // -------------------------------------------------------------------------
  // 12. Coastal Traffic Light & Pedestrian Signal (交通信号灯 — subtle cycling)
  // -------------------------------------------------------------------------
  const tlGroup = new THREE.Group();
  tlGroup.position.set(-2.35, 0, -2.82);
  root.add(tlGroup);

  const tlPoleMat = createToonMaterial({ color: 0x9ea5b2, rimStrength: 0.28, wetness: 0.40 });
  const tlPost = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 4.75, 12), tlPoleMat);
  tlPost.position.y = 2.36;
  tlPost.castShadow = true;
  addOutline(tlPost, 0.014);
  tlGroup.add(tlPost);

  // Cantilever boom extending over coastal highway (-Z direction)
  const tlBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 2.35, 10), tlPoleMat);
  tlBoom.rotation.x = Math.PI / 2;
  tlBoom.position.set(0, 4.45, -1.12);
  tlBoom.castShadow = true;
  addOutline(tlBoom, 0.011);
  tlGroup.add(tlBoom);

  // Horizontal Japanese 3-light traffic signal box facing +X / -X coastal traffic
  const tlBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.96), createToonMaterial({ color: 0x626775, wetness: 0.38 }));
  tlBox.position.set(0, 4.38, -1.68);
  tlBox.castShadow = true;
  addOutline(tlBox, 0.013);
  tlGroup.add(tlBox);

  const tlLenses = {};
  const lensSpecs = [
    { key: 'green', zOff: -0.28, color: 0x14181e, emissive: 0x2df5a8 },
    { key: 'amber', zOff: 0.0, color: 0x16171f, emissive: 0xffc136 },
    { key: 'red', zOff: 0.28, color: 0x16151c, emissive: 0xff3646 },
  ];
  for (const spec of lensSpecs) {
    const mat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.emissive,
      emissiveIntensity: 0.0,
      roughness: 0.22,
    });
    tlLenses[spec.key] = mat;
    // Double-sided coastal highway lenses (+X and -X)
    for (const sx of [-0.135, 0.135]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.03, 14), mat);
      l.rotation.z = Math.PI / 2;
      l.position.set(sx, 4.38, -1.68 + spec.zOff);
      tlGroup.add(l);

      const hoodGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.12, 12, 1, true, -Math.PI * 0.1, Math.PI * 1.2);
      hoodGeo.rotateX(Math.PI / 2);
      hoodGeo.rotateZ(Math.PI / 2);
      const hood = new THREE.Mesh(
        hoodGeo,
        createToonMaterial({ color: 0x262230, side: THREE.DoubleSide })
      );
      hood.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      hood.position.set(sx + (sx > 0 ? 0.055 : -0.055), 4.38, -1.68 + spec.zOff);
      tlGroup.add(hood);
    }
  }

  // Pedestrian signal box mounted lower on the post facing zebra crossing (+X)
  const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.24), createToonMaterial({ color: 0x626775, wetness: 0.35 }));
  pedBox.position.set(0.18, 2.72, -0.08);
  pedBox.castShadow = true;
  addOutline(pedBox, 0.012);
  tlGroup.add(pedBox);

  const pedRedMat = new THREE.MeshStandardMaterial({ color: 0x16151e, emissive: 0xff3646, emissiveIntensity: 0.0 });
  const pedGreenMat = new THREE.MeshStandardMaterial({ color: 0x14181e, emissive: 0x34f5b2, emissiveIntensity: 0.0 });
  const pedTopLens = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), pedRedMat);
  pedTopLens.position.set(0.305, 2.83, -0.08);
  pedTopLens.rotation.y = Math.PI / 2;
  tlGroup.add(pedTopLens);
  const pedBotLens = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), pedGreenMat);
  pedBotLens.position.set(0.305, 2.61, -0.08);
  pedBotLens.rotation.y = Math.PI / 2;
  tlGroup.add(pedBotLens);

  // Subtle ambient coastal traffic light cycle (crisp single-lens illumination)
  updaters.push((t) => {
    const cycle = t % 24.0;
    const isGreen = cycle < 11.5;
    const isAmber = cycle >= 11.5 && cycle < 14.0;
    const isRed = cycle >= 14.0;

    tlLenses.green.emissiveIntensity = isGreen ? 3.2 : 0.0;
    tlLenses.amber.emissiveIntensity = isAmber ? 3.2 : 0.0;
    tlLenses.red.emissiveIntensity = isRed ? 3.2 : 0.0;

    // Pedestrian signal mirrors opposite state with gentle blink before turning red
    const pedBlink = cycle >= 21.8 && cycle < 23.8 ? (Math.sin(t * 10) > 0 ? 2.8 : 0.0) : 2.8;
    pedGreenMat.emissiveIntensity = isRed ? pedBlink : 0.0;
    pedRedMat.emissiveIntensity = isRed ? 0.0 : 2.8;
  });

  // -------------------------------------------------------------------------
  // 13. Japanese Road Signs (路牌: 止まれ, 踏切あり, 海岸通り)
  // -------------------------------------------------------------------------
  const signBackMat = createToonMaterial({ color: 0xb9bec8, rimStrength: 0.2, wetness: 0.35 });
  const signPostMat = createToonMaterial({ color: 0x9aa0ae, rimStrength: 0.25, wetness: 0.35 });

  const buildRoadSign = (type, x, z, rotY, height = 2.35) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    root.add(g);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, height, 8), signPostMat);
    post.position.y = height / 2 - 0.02;
    post.castShadow = true;
    addOutline(post, 0.009);
    g.add(post);

    const tex = createRoadSignTexture(type);
    const frontMat = createToonMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.3,
      rimStrength: 0.22,
      wetness: 0.38,
    });

    const sizeW = type === 'route' ? 0.88 : 0.58;
    const sizeH = type === 'route' ? 0.62 : 0.58;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(sizeW, sizeH), frontMat);
    plate.position.set(0, height - 0.14, 0.034);
    g.add(plate);

    // Subtle metallic backplate so viewing from behind looks solid & authentic
    const back = new THREE.Mesh(new THREE.PlaneGeometry(sizeW * 0.82, sizeH * 0.78), signBackMat);
    back.position.set(0, height - 0.14, 0.028);
    back.rotation.y = Math.PI;
    g.add(back);
  };

  buildRoadSign('stop', 1.76, 5.15, 0.08, 2.25);
  buildRoadSign('stop', -1.82, -2.25, Math.PI - 0.1, 2.25);
  buildRoadSign('crossing', -4.2, -2.78, 0.15, 2.45);
  buildRoadSign('route', 6.85, -2.75, -0.18, 2.65);

  // -------------------------------------------------------------------------
  // Animation Driver for Crossing Lamps, Direction Arrows, Barrier Gates & Streetlamps
  // -------------------------------------------------------------------------
  updaters.push((t, state) => {
    const active = state?.crossingActive || false;
    const trainDir = state?.trainDir || 1; // +1 or -1
    const gateClosed = state?.gateClosed || 0; // 0 = upright, 1 = lowered horizontal
    const lampWarmup = state?.lampWarmup ?? 1.0;

    // Alternating twin red warning lights (~1.25 Hz Japanese fumikiri cadence)
    const phase = Math.sin(t * Math.PI * 2.5);
    const leftOn = active && phase >= 0;
    const rightOn = active && phase < 0;

    for (const pair of crossingState.lampMaterials) {
      pair.left.emissiveIntensity = leftOn ? 3.2 : 0.06;
      pair.right.emissiveIntensity = rightOn ? 3.2 : 0.06;
    }
    for (const light of crossingState.lampPointLights) {
      light.intensity = active ? 2.4 + Math.abs(phase) * 1.1 : 0;
    }

    // Train direction orange arrow glow
    const arrowColorOn = 0xffaa33;
    const arrowColorOff = 0x362824;
    for (const arr of crossingState.arrowMaterials) {
      arr.posDir.color.setHex(active && trainDir > 0 ? arrowColorOn : arrowColorOff);
      arr.negDir.color.setHex(active && trainDir < 0 ? arrowColorOn : arrowColorOff);
    }

    // Red tip LEDs glow steadily during rain & brighten strongly during crossing warning
    for (const tip of crossingState.tipLampMaterials) {
      tip.emissiveIntensity = active ? 2.8 : 0.55 * lampWarmup;
    }

    // Smooth barrier arm lift/lower rotation
    for (const arm of crossingState.armPivots) {
      const deg = THREE.MathUtils.lerp(84, 0, gateClosed);
      arm.pivot.rotation.z = arm.dirSign * ((deg * Math.PI) / 180);
    }

    // Streetlamps smoothly warm up and breathe gently in the rainy twilight
    const breathe = 0.92 + 0.08 * Math.sin(t * 0.75);
    const lum = lampWarmup * breathe;
    for (const mat of streetLampGlowMats) {
      mat.emissiveIntensity = 0.15 + lum * 2.15;
    }
    for (const pt of streetLampLights) {
      pt.intensity = lum * 2.8;
    }
  });

  return {
    update(t, state) {
      for (const fn of updaters) fn(t, state);
    },
  };
}
