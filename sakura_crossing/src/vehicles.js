import * as THREE from 'three';
import {
  DIORAMA_CLIP_PLANES,
  PALETTE,
  RAIL_TOP_Y,
  TRACK_ANGLE,
  trackToWorld,
} from './config.js';
import { createTrainDestTexture } from './textures.js';
import { addInkEdges, addOutline, createToonMaterial } from './toon.js';

/**
 * Helper to create a clean hollow window wall panel with solid vertical pillars & top/bottom sills
 * so viewing through glass windows accurately reveals the interior AND opposite background scenery.
 */
function buildWindowedSideWall(opts) {
  const {
    length,
    yBottom,
    ySill,
    yHeader,
    yTop,
    thickness,
    pillarPositions,
    pillarWidth,
    lowerMat,
    upperMat,
    glassMat,
    clippingPlanes,
    addOutlines = true,
  } = opts;

  const group = new THREE.Group();

  // Solid lower body skirt below window sill
  const lowerH = ySill - yBottom;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(length, lowerH, thickness), lowerMat);
  lower.position.y = yBottom + lowerH / 2;
  lower.castShadow = true;
  lower.receiveShadow = true;
  if (addOutlines) addOutline(lower, 0.015, PALETTE.ink, clippingPlanes);
  group.add(lower);

  // Solid upper header above windows
  const headerH = yTop - yHeader;
  const header = new THREE.Mesh(new THREE.BoxGeometry(length, headerH, thickness), upperMat);
  header.position.y = yHeader + headerH / 2;
  header.castShadow = true;
  header.receiveShadow = true;
  if (addOutlines) addOutline(header, 0.014, PALETTE.ink, clippingPlanes);
  group.add(header);

  // Solid vertical window pillars
  const winH = yHeader - ySill;
  const winMidY = (ySill + yHeader) / 2;
  for (const px of pillarPositions) {
    const pw = Array.isArray(px) ? px[1] : pillarWidth;
    const xPos = Array.isArray(px) ? px[0] : px;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(pw, winH + 0.02, thickness * 0.96), upperMat);
    pillar.position.set(xPos, winMidY, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    if (addOutlines) addOutline(pillar, 0.011, PALETTE.ink, clippingPlanes);
    group.add(pillar);
  }

  // Single continuous thin transparent window pane spanning the glazing band
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.14, winH - 0.02), glassMat);
  glass.position.set(0, winMidY, 0);
  glass.renderOrder = 6;
  group.add(glass);

  return group;
}

/**
 * 1. Vintage Yellow Minibus (复古的黄色小面包车) parked along the coastal highway
 * True hollow cabin interior (seats, dashboard, steering wheel) visible through clear windows!
 */
export function buildVintageMinibus(scene) {
  const van = new THREE.Group();
  // Parked neatly on the seaside shoulder of coastal road, angled slightly for natural charm, facing +X
  van.position.set(-5.15, 0.02, -5.08);
  van.rotation.y = 0.03;
  scene.add(van);

  const yellowMat = createToonMaterial({
    color: PALETTE.vanYellow,
    softRamp: true,
    rimStrength: 0.42,
    shadowTintStrength: 0.24,
    wetness: 0.62,
  });
  const creamMat = createToonMaterial({
    color: PALETTE.vanCream,
    softRamp: true,
    rimStrength: 0.36,
    shadowTintStrength: 0.22,
    wetness: 0.56,
  });
  const chromeMat = createToonMaterial({
    color: 0xe2e6ee,
    rimStrength: 0.52,
    shadowTintStrength: 0.14,
    wetness: 0.85,
  });
  const tireMat = createToonMaterial({ color: 0x2b2934, rimStrength: 0.16, wetness: 0.4 });
  const interiorFloorMat = createToonMaterial({ color: 0x4b4654, rimStrength: 0.12 });
  const seatLeatherMat = createToonMaterial({ color: 0xb87654, rimStrength: 0.22, shadowTintStrength: 0.26 });
  const dashMat = createToonMaterial({ color: 0x564c56, rimStrength: 0.18 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9ecff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const L = 3.72; // Length along local X (front is +X)
  const W = 1.56; // Width along local Z
  const halfW = W / 2;
  const wallT = 0.085;

  // Solid chassis floor pan & wheel wells
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(L - 0.16, 0.12, W - 0.12), interiorFloorMat);
  floorPan.position.set(0, 0.36, 0);
  floorPan.castShadow = true;
  floorPan.receiveShadow = true;
  van.add(floorPan);

  // Left & Right hollow windowed body walls
  const pillars = [
    [-L / 2 + 0.09, 0.18], // Rear D-pillar
    [-0.78, 0.11],         // C-pillar
    [0.06, 0.12],          // B-pillar
    [0.86, 0.11],          // Door frame pillar
    [L / 2 - 0.09, 0.18],  // Front A-pillar
  ];
  for (const sZ of [-1, 1]) {
    const sideWall = buildWindowedSideWall({
      length: L,
      yBottom: 0.36,
      ySill: 1.04,
      yHeader: 1.58,
      yTop: 1.72,
      thickness: wallT,
      pillarPositions: pillars,
      pillarWidth: 0.11,
      lowerMat: yellowMat,
      upperMat: creamMat,
      glassMat,
      clippingPlanes: null,
    });
    sideWall.position.z = sZ * (halfW - wallT / 2);
    van.add(sideWall);

    // Classic horizontal cream beltline molding trim along side
    const trim = new THREE.Mesh(new THREE.BoxGeometry(L + 0.02, 0.055, 0.03), chromeMat);
    trim.position.set(0, 1.03, sZ * (halfW + 0.01));
    van.add(trim);
  }

  // Front fascia (+X) with hollow split-windshield frame
  const frontLower = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.06, 0.68, W), yellowMat);
  frontLower.position.set(L / 2 - 0.05, 0.70, 0);
  frontLower.castShadow = true;
  frontLower.receiveShadow = true;
  addOutline(frontLower, 0.016);
  van.add(frontLower);

  // Iconic vintage V-chevron cream front nose accent + circular chrome badge + Japanese license plate
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.74, 0.24);
  vShape.lineTo(0.74, 0.24);
  vShape.lineTo(0.74, 0.15);
  vShape.lineTo(0.0, -0.20);
  vShape.lineTo(-0.74, 0.15);
  vShape.closePath();
  const vGeo = new THREE.ShapeGeometry(vShape);
  vGeo.rotateY(Math.PI / 2);
  const noseV = new THREE.Mesh(vGeo, creamMat);
  noseV.position.set(L / 2 + 0.024, 0.80, 0);
  van.add(noseV);

  // Circular vintage chrome front emblem & tiny amber turn signals
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.032, 16), chromeMat);
  emblem.rotation.z = Math.PI / 2;
  emblem.position.set(L / 2 + 0.032, 0.85, 0);
  addOutline(emblem, 0.008);
  van.add(emblem);

  const turnMat = new THREE.MeshStandardMaterial({ color: 0xf08c24, emissive: 0xff9822, emissiveIntensity: 0.45 });
  for (const tz of [-0.52, 0.52]) {
    const turn = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), turnMat);
    turn.position.set(L / 2 + 0.025, 0.90, tz);
    van.add(turn);
  }

  // Miniature white Japanese front license plate
  const plateMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.14, 0.30),
    createToonMaterial({ color: 0xf7f7f2, rimStrength: 0.2 })
  );
  plateMesh.position.set(L / 2 + 0.065, 0.45, 0);
  addOutline(plateMesh, 0.007);
  van.add(plateMesh);

  // Delicate black windshield wipers
  for (const wz of [-0.35, 0.35]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.018), tireMat);
    wiper.position.set(L / 2 + 0.005, 1.14, wz);
    wiper.rotation.x = 0.52;
    van.add(wiper);
  }

  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.03, 0.15, W), creamMat);
  frontHeader.position.set(L / 2 - 0.06, 1.65, 0);
  frontHeader.castShadow = true;
  addOutline(frontHeader, 0.014);
  van.add(frontHeader);

  // Center split windshield mullion + clear front windshield glass
  const frontMullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.07), creamMat);
  frontMullion.position.set(L / 2 - 0.04, 1.31, 0);
  van.add(frontMullion);

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.24, 0.54), glassMat);
  frontGlass.rotation.y = Math.PI / 2;
  frontGlass.position.set(L / 2 - 0.05, 1.31, 0);
  frontGlass.renderOrder = 6;
  van.add(frontGlass);

  // Rear wall (-X) with open rear window frame
  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, 0.70, W), yellowMat);
  rearLower.position.set(-L / 2 + 0.04, 0.71, 0);
  rearLower.castShadow = true;
  addOutline(rearLower, 0.016);
  van.add(rearLower);

  const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, 0.16, W), creamMat);
  rearHeader.position.set(-L / 2 + 0.04, 1.64, 0);
  rearHeader.castShadow = true;
  van.add(rearHeader);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.34, 0.50), glassMat);
  rearGlass.rotation.y = -Math.PI / 2;
  rearGlass.position.set(-L / 2 + 0.05, 1.31, 0);
  rearGlass.renderOrder = 6;
  van.add(rearGlass);

  // Gently crowned retro cream roof + vintage chrome roof luggage rack
  const roofMain = new THREE.Mesh(new THREE.BoxGeometry(L - 0.06, 0.11, W - 0.04), creamMat);
  roofMain.position.set(0, 1.75, 0);
  roofMain.castShadow = true;
  roofMain.receiveShadow = true;
  addOutline(roofMain, 0.016);
  van.add(roofMain);

  const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(L - 0.28, 0.075, W - 0.24), creamMat);
  roofCrown.position.set(0, 1.825, 0);
  roofCrown.castShadow = true;
  addOutline(roofCrown, 0.013);
  van.add(roofCrown);

  // Sleek retro roof rack on rear half of roof
  const rackY = 1.93;
  for (const rz of [-0.52, 0.52]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.68, 8), chromeMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-0.55, rackY, rz);
    van.add(rail);
  }
  for (const rx of [-1.35, -0.55, 0.25]) {
    const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.06, 8), chromeMat);
    slat.rotation.x = Math.PI / 2;
    slat.position.set(rx, rackY - 0.03, 0);
    van.add(slat);
    for (const rz of [-0.52, 0.52]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.10, 6), chromeMat);
      leg.position.set(rx, rackY - 0.05, rz);
      van.add(leg);
    }
  }

  // ---- True Hollow Cabin Interior (Dashboard, Steering Wheel, Front & Rear Seats!) ----
  const interior = new THREE.Group();
  van.add(interior);

  // Front dashboard
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, W - 0.20), dashMat);
  dash.position.set(L / 2 - 0.28, 0.96, 0);
  dash.renderOrder = 2;
  interior.add(dash);

  // Steering column & retro steering wheel (Japanese right-hand drive -> +Z side when facing +X!)
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), dashMat);
  steerCol.position.set(L / 2 - 0.44, 1.04, 0.38);
  steerCol.rotation.z = 0.75;
  interior.add(steerCol);

  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 18), dashMat);
  steerWheel.position.set(L / 2 - 0.54, 1.15, 0.38);
  steerWheel.rotation.y = Math.PI / 2;
  steerWheel.rotation.x = 0.55;
  interior.add(steerWheel);

  // Two front bucket seats
  for (const sz of [-0.38, 0.38]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.48), seatLeatherMat);
    cushion.position.set(0.95, 0.64, sz);
    cushion.renderOrder = 2;
    interior.add(cushion);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.52, 0.46), seatLeatherMat);
    backrest.position.set(0.75, 0.94, sz);
    backrest.rotation.z = 0.12;
    backrest.renderOrder = 2;
    interior.add(backrest);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.24), seatLeatherMat);
    headrest.position.set(0.72, 1.27, sz);
    interior.add(headrest);
  }

  // Two cozy rear passenger bench seats
  for (const bx of [-0.15, -1.18]) {
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, W - 0.26), seatLeatherMat);
    benchSeat.position.set(bx, 0.64, 0);
    benchSeat.renderOrder = 2;
    interior.add(benchSeat);

    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.50, W - 0.28), seatLeatherMat);
    benchBack.position.set(bx - 0.20, 0.93, 0);
    benchBack.rotation.z = 0.10;
    benchBack.renderOrder = 2;
    interior.add(benchBack);
  }

  // Subtle warm interior ceiling dome lamp
  const cabinLight = new THREE.PointLight(0xffd796, 0, 2.8, 1.8);
  cabinLight.position.set(0.15, 1.60, 0);
  van.add(cabinLight);

  // ---- Bumpers, Round Headlights (gradually illuminating!), Taillights, Mirrors & Wheels ----
  for (const bx of [-L / 2 - 0.06, L / 2 + 0.06]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, W + 0.10), chromeMat);
    bumper.position.set(bx, 0.40, 0);
    bumper.castShadow = true;
    addOutline(bumper, 0.012);
    van.add(bumper);
  }

  // Twin circular retro headlights on +X front nose
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: 0xffd27a,
    emissiveIntensity: 0.25,
    roughness: 0.18,
  });
  for (const hz of [-0.52, 0.52]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.06, 16), chromeMat);
    bezel.rotation.z = Math.PI / 2;
    bezel.position.set(L / 2 + 0.02, 0.72, hz);
    addOutline(bezel, 0.01);
    van.add(bezel);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.068, 16), headlightMat);
    lens.rotation.z = Math.PI / 2;
    lens.position.set(L / 2 + 0.028, 0.72, hz);
    van.add(lens);

    // Rear red tail lamps on -X
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x99202a,
      emissive: 0xff2b38,
      emissiveIntensity: 0.3,
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.10), tailMat);
    tail.position.set(-L / 2 - 0.01, 0.68, hz * 1.08);
    van.add(tail);
  }

  // Soft warm headlight road-spill pool ahead of the van
  const vanHeadGlow = new THREE.PointLight(0xffcf77, 0, 5.4, 1.8);
  vanHeadGlow.position.set(L / 2 + 0.85, 0.68, 0);
  van.add(vanHeadGlow);

  // Retro chrome side mirrors
  for (const sz of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.14), chromeMat);
    stem.position.set(L / 2 - 0.34, 1.12, sz * (halfW + 0.06));
    van.add(stem);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.10), chromeMat);
    mir.position.set(L / 2 - 0.34, 1.16, sz * (halfW + 0.12));
    addOutline(mir, 0.008);
    van.add(mir);
  }

  // 4 Retro whitewall wheels resting solidly on asphalt (y = 0 -> world y = 0.02)
  const wheelR = 0.30;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 18);
  wheelGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.23, 14);
  rimGeo.rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.25, 12);
  capGeo.rotateX(Math.PI / 2);

  for (const wx of [-1.14, 1.12]) {
    for (const wz of [-halfW + 0.08, halfW - 0.08]) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, wheelR, wz);
      wheel.castShadow = true;
      addOutline(wheel, 0.012);
      van.add(wheel);

      const rim = new THREE.Mesh(rimGeo, creamMat);
      rim.position.set(wx, wheelR, wz);
      van.add(rim);

      const cap = new THREE.Mesh(capGeo, chromeMat);
      cap.position.set(wx, wheelR, wz);
      van.add(cap);
    }
  }

  return {
    van,
    update(t, state) {
      const warm = state?.lampWarmup ?? 1.0;
      const pulse = 0.94 + 0.06 * Math.sin(t * 0.8 + 1.2);
      headlightMat.emissiveIntensity = 0.2 + warm * 2.6 * pulse;
      vanHeadGlow.intensity = warm * 2.4 * pulse;
      cabinLight.intensity = warm * 0.85 * pulse;
    },
  };
}

/**
 * 2. Short 2-Car Cream-White Commuter Train (短编组米白色电车)
 * Features full hollow cabin interior (driver cabs, passenger benches, hanging straps, glowing cabin lights),
 * clear see-through glass windows, bogies resting accurately on RAIL_TOP_Y, diamond pantograph,
 * and diorama-edge clipping planes so it glides cleanly in and out of the 20x20 square base!
 */
export function buildCommuterTrain(scene) {
  const trainRoot = new THREE.Group();
  scene.add(trainRoot);

  const clip = DIORAMA_CLIP_PLANES;

  const creamMat = createToonMaterial({
    color: PALETTE.trainCream,
    softRamp: true,
    rimStrength: 0.36,
    shadowTintStrength: 0.22,
    wetness: 0.52,
    clippingPlanes: clip,
  });
  const tealMat = createToonMaterial({
    color: PALETTE.trainTeal,
    softRamp: true,
    rimStrength: 0.30,
    shadowTintStrength: 0.24,
    wetness: 0.55,
    clippingPlanes: clip,
  });
  const goldMat = createToonMaterial({
    color: PALETTE.trainGold,
    rimStrength: 0.42,
    wetness: 0.65,
    clippingPlanes: clip,
  });
  const roofMat = createToonMaterial({
    color: 0xbec0ca,
    rimStrength: 0.28,
    shadowTintStrength: 0.24,
    wetness: 0.58,
    clippingPlanes: clip,
  });
  const bogieMat = createToonMaterial({
    color: 0x353240,
    rimStrength: 0.20,
    wetness: 0.45,
    clippingPlanes: clip,
  });
  const floorMat = createToonMaterial({
    color: 0xd4c8b4,
    rimStrength: 0.14,
    clippingPlanes: clip,
  });
  const seatMat = createToonMaterial({
    color: 0x5c7c69, // Classic cozy Japanese commuter moss-green plush seats
    rimStrength: 0.18,
    clippingPlanes: clip,
  });
  const cabDeskMat = createToonMaterial({
    color: 0x454a5c,
    rimStrength: 0.18,
    clippingPlanes: clip,
  });
  const chromeMat = createToonMaterial({
    color: 0xdce2ec,
    rimStrength: 0.40,
    clippingPlanes: clip,
  });
  const strapMat = createToonMaterial({
    color: 0xf4f0e8,
    rimStrength: 0.2,
    clippingPlanes: clip,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdceeff,
    transparent: true,
    opacity: 0.22,
    roughness: 0.1,
    metalness: 0.05,
    depthWrite: false,
    side: THREE.DoubleSide,
    clippingPlanes: clip,
  });
  const destMat = new THREE.MeshBasicMaterial({
    map: createTrainDestTexture(),
    clippingPlanes: clip,
  });

  const headLightMatsFront = [];
  const tailLightMatsFront = [];
  const headLightMatsRear = [];
  const tailLightMatsRear = [];
  const cabinStripMats = [];
  const bogieWheels = [];

  const carLen = 6.25;
  const carW = 2.28;
  const halfW = carW / 2;
  const wallT = 0.095;
  const yFloor = RAIL_TOP_Y + 0.66; // 0.93
  const ySill = yFloor + 0.78;      // 1.71
  const yHeader = ySill + 0.96;     // 2.67
  const yTop = yHeader + 0.34;      // 3.01

  const buildCar = (isLeadCar) => {
    const car = new THREE.Group();
    const frontSign = isLeadCar ? 1 : -1; // Lead car nose is at +X, rear car nose is at -X

    // Chassis floor slab & underfloor equipment boxes
    const floor = new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.12, 0.14, carW - 0.10), floorMat);
    floor.position.y = yFloor;
    floor.castShadow = true;
    floor.receiveShadow = true;
    car.add(floor);

    const underSkirt = new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.08, 0.20, carW - 0.24), bogieMat);
    underSkirt.position.y = yFloor - 0.17;
    car.add(underSkirt);

    // Underfloor resistor/compressor boxes between bogies
    for (const ux of [-0.65, 0.45]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.32, 1.35), bogieMat);
      box.position.set(ux, yFloor - 0.34, 0);
      box.castShadow = true;
      car.add(box);
    }

    // Two detailed bogies with wheels resting EXACTLY on RAIL_TOP_Y
    const wheelR = 0.29;
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.10, 14);
    wheelGeo.rotateX(Math.PI / 2);
    for (const bx of [-1.85, 1.85]) {
      const bogie = new THREE.Group();
      bogie.position.set(bx, RAIL_TOP_Y + wheelR, 0);
      car.add(bogie);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 1.48), bogieMat);
      frame.position.y = 0.08;
      frame.castShadow = true;
      bogie.add(frame);

      for (const ax of [-0.52, 0.52]) {
        const axleGroup = new THREE.Group();
        axleGroup.position.set(ax, 0, 0);
        bogie.add(axleGroup);
        bogieWheels.push(axleGroup);

        const axleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.32, 8), bogieMat);
        axleRod.rotation.x = Math.PI / 2;
        axleGroup.add(axleRod);

        for (const wz of [-0.56, 0.56]) {
          const w = new THREE.Mesh(wheelGeo, bogieMat);
          w.position.z = wz;
          axleGroup.add(w);
        }
      }
    }

    // Left & Right hollow windowed body walls (cream upper, vintage coastal teal lower band!)
    const sidePillars = [
      [-carLen / 2 + 0.14, 0.28],
      [-2.02, 0.18],
      [-1.02, 0.16],
      [0.0, 0.18],
      [1.02, 0.16],
      [2.02, 0.18],
      [carLen / 2 - 0.14, 0.28],
    ];
    for (const sZ of [-1, 1]) {
      const wall = buildWindowedSideWall({
        length: carLen,
        yBottom: yFloor - 0.06,
        ySill,
        yHeader,
        yTop,
        thickness: wallT,
        pillarPositions: sidePillars,
        pillarWidth: 0.16,
        lowerMat: tealMat,
        upperMat: creamMat,
        glassMat,
        clippingPlanes: clip,
      });
      wall.position.z = sZ * (halfW - wallT / 2);
      car.add(wall);

      // Warm gold vintage beltline pinstripe along cream/teal seam
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(carLen + 0.02, 0.055, 0.024), goldMat);
      stripe.position.set(0, ySill - 0.02, sZ * (halfW + 0.01));
      car.add(stripe);

      // Subtle recessed sliding passenger door seam lines
      for (const dx of [-1.52, 1.52]) {
        const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.022, yHeader - yFloor, 0.02), bogieMat);
        doorSeam.position.set(dx, (yFloor + yHeader) / 2, sZ * (halfW + 0.006));
        car.add(doorSeam);
      }
    }

    // Rounded arched train roof + rooftop HVAC units
    const roofBase = new THREE.Mesh(new THREE.BoxGeometry(carLen + 0.04, 0.14, carW + 0.04), roofMat);
    roofBase.position.y = yTop + 0.06;
    roofBase.castShadow = true;
    roofBase.receiveShadow = true;
    addOutline(roofBase, 0.018, PALETTE.ink, clip);
    car.add(roofBase);

    const roofArch = new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.18, 0.14, carW - 0.34), roofMat);
    roofArch.position.y = yTop + 0.18;
    roofArch.castShadow = true;
    addOutline(roofArch, 0.015, PALETTE.ink, clip);
    car.add(roofArch);

    // Rooftop air-conditioning units
    for (const ax of [-1.25, 1.25]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 1.15), creamMat);
      ac.position.set(ax, yTop + 0.35, 0);
      ac.castShadow = true;
      addOutline(ac, 0.014, PALETTE.ink, clip);
      addInkEdges(ac, 35, 0.35, PALETTE.ink, clip);
      car.add(ac);
    }

    // Diamond Pantograph on lead car reaching smoothly up to the overhead contact wire (y = 4.38)
    if (isLeadCar) {
      const panto = new THREE.Group();
      panto.position.set(-1.95, yTop + 0.26, 0);
      car.add(panto);

      const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.92), bogieMat);
      panto.add(pBase);

      // Diamond scissor arms
      const armGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6);
      for (const sz of [-0.32, 0.32]) {
        const lowerF = new THREE.Mesh(armGeo, chromeMat);
        lowerF.position.set(0.18, 0.28, sz);
        lowerF.rotation.z = -0.58;
        panto.add(lowerF);
        const lowerB = new THREE.Mesh(armGeo, chromeMat);
        lowerB.position.set(-0.18, 0.28, sz);
        lowerB.rotation.z = 0.58;
        panto.add(lowerB);
        const upperF = new THREE.Mesh(armGeo, chromeMat);
        upperF.position.set(0.18, 0.80, sz);
        upperF.rotation.z = 0.58;
        panto.add(upperF);
        const upperB = new THREE.Mesh(armGeo, chromeMat);
        upperB.position.set(-0.18, 0.80, sz);
        upperB.rotation.z = -0.58;
        panto.add(upperB);
      }
      // Top collector contact shoe bow brushing right beneath contact wire
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.15), chromeMat);
      shoe.position.y = 1.07;
      panto.add(shoe);
    }

    // ---- Outer Nose Face (frontSign * carLen/2) with Hollow 3-Pane Cab Windshield ----
    const noseX = frontSign * (carLen / 2 - wallT / 2);
    const noseLower = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, ySill - yFloor + 0.08, carW), tealMat);
    noseLower.position.set(noseX, (yFloor + ySill) / 2, 0);
    noseLower.castShadow = true;
    addOutline(noseLower, 0.016, PALETTE.ink, clip);
    car.add(noseLower);

    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, carW + 0.02), goldMat);
    noseStripe.position.set(noseX + frontSign * 0.06, ySill - 0.02, 0);
    car.add(noseStripe);

    const noseHeader = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, yTop - yHeader + 0.02, carW), creamMat);
    noseHeader.position.set(noseX, (yHeader + yTop) / 2, 0);
    noseHeader.castShadow = true;
    addOutline(noseHeader, 0.015, PALETTE.ink, clip);
    car.add(noseHeader);

    for (const pz of [-halfW + 0.10, -0.38, 0.38, halfW - 0.10]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wallT, yHeader - ySill + 0.02, 0.11), creamMat);
      m.position.set(noseX, (ySill + yHeader) / 2, pz);
      car.add(m);
    }

    const noseGlass = new THREE.Mesh(new THREE.PlaneGeometry(carW - 0.24, yHeader - ySill - 0.04), glassMat);
    noseGlass.rotation.y = frontSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    noseGlass.position.set(noseX, (ySill + yHeader) / 2, 0);
    noseGlass.renderOrder = 6;
    car.add(noseGlass);

    // Front glowing destination sign ("鎌倉") above center windshield
    const destBoard = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.22), destMat);
    destBoard.rotation.y = frontSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    destBoard.position.set(noseX + frontSign * 0.075, yHeader + 0.16, 0);
    car.add(destBoard);

    // Twin front headlights & red taillights on nose
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xfff8de,
      emissive: 0xffd782,
      emissiveIntensity: 0.2,
      clippingPlanes: clip,
    });
    const tlMat = new THREE.MeshStandardMaterial({
      color: 0x6b1822,
      emissive: 0xff2838,
      emissiveIntensity: 0.1,
      clippingPlanes: clip,
    });
    if (isLeadCar) {
      headLightMatsFront.push(hlMat);
      tailLightMatsFront.push(tlMat);
    } else {
      headLightMatsRear.push(hlMat);
      tailLightMatsRear.push(tlMat);
    }

    // Center classic vintage roof-brow cyclops headlight + lower corner taillights
    const browLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.10, 14), hlMat);
    browLamp.rotation.z = Math.PI / 2;
    browLamp.position.set(noseX + frontSign * 0.05, yTop + 0.04, 0);
    car.add(browLamp);

    for (const lz of [-0.72, 0.72]) {
      const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 12), hlMat);
      h2.rotation.z = Math.PI / 2;
      h2.position.set(noseX + frontSign * 0.06, yFloor + 0.36, lz);
      car.add(h2);

      const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 12), tlMat);
      t2.rotation.z = Math.PI / 2;
      t2.position.set(noseX + frontSign * 0.06, yFloor + 0.18, lz * 1.16);
      car.add(t2);
    }

    // Front steel cowcatcher / coupler bumper
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.38), bogieMat);
    coupler.position.set(noseX + frontSign * 0.18, yFloor - 0.14, 0);
    car.add(coupler);

    // Inner coupling end bulkhead (with open gangway doorway!)
    const backX = -frontSign * (carLen / 2 - wallT / 2);
    for (const bz of [-0.76, 0.76]) {
      const endPanel = new THREE.Mesh(new THREE.BoxGeometry(wallT, yTop - yFloor, 0.74), creamMat);
      endPanel.position.set(backX, (yFloor + yTop) / 2, bz);
      car.add(endPanel);
    }
    const endTop = new THREE.Mesh(new THREE.BoxGeometry(wallT, 0.56, 0.80), creamMat);
    endTop.position.set(backX, yTop - 0.28, 0);
    car.add(endTop);

    // ---- RICH HOLLOW CABIN INTERIOR (Driver Cab, Passenger Seats, Stanchions & Hanging Hand-Straps!) ----
    // 1. Driver Cab Console, Controller & Seat at nose end
    const cabX = frontSign * (carLen / 2 - 0.52);
    const cabDesk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, carW - 0.32), cabDeskMat);
    cabDesk.position.set(cabX + frontSign * 0.12, yFloor + 0.38, 0);
    cabDesk.renderOrder = 2;
    car.add(cabDesk);

    const driverSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.44), seatMat);
    driverSeat.position.set(cabX - frontSign * 0.36, yFloor + 0.42, 0.42 * frontSign);
    driverSeat.renderOrder = 2;
    car.add(driverSeat);

    // Cab bulkhead glass partition behind driver
    const cabWallL = new THREE.Mesh(new THREE.BoxGeometry(0.08, yTop - yFloor - 0.1, 0.68), creamMat);
    cabWallL.position.set(cabX - frontSign * 0.72, (yFloor + yTop) / 2, -0.72);
    car.add(cabWallL);
    const cabWallR = new THREE.Mesh(new THREE.BoxGeometry(0.08, yTop - yFloor - 0.1, 0.68), creamMat);
    cabWallR.position.set(cabX - frontSign * 0.72, (yFloor + yTop) / 2, 0.72);
    car.add(cabWallR);

    // 2. Longitudinal Cozy Plush Passenger Bench Seats along both sides (visible clearly through windows!)
    const seatSpans = [
      { cx: -frontSign * 0.25, len: 2.05 },
      { cx: -frontSign * 2.35, len: 1.15 },
    ];
    for (const sZ of [-1, 1]) {
      for (const sp of seatSpans) {
        const seatBase = new THREE.Mesh(new THREE.BoxGeometry(sp.len, 0.24, 0.44), creamMat);
        seatBase.position.set(sp.cx, yFloor + 0.18, sZ * (halfW - 0.34));
        seatBase.renderOrder = 2;
        car.add(seatBase);

        const cushion = new THREE.Mesh(new THREE.BoxGeometry(sp.len, 0.12, 0.46), seatMat);
        cushion.position.set(sp.cx, yFloor + 0.36, sZ * (halfW - 0.34));
        cushion.renderOrder = 2;
        car.add(cushion);

        const backPad = new THREE.Mesh(new THREE.BoxGeometry(sp.len, 0.44, 0.12), seatMat);
        backPad.position.set(sp.cx, yFloor + 0.60, sZ * (halfW - 0.18));
        backPad.renderOrder = 2;
        car.add(backPad);
      }

      // Vertical stainless handrail stanchion poles
      for (const px of [-1.25, 0.75]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, yTop - yFloor - 0.12, 6), chromeMat);
        pole.position.set(px * frontSign, (yFloor + yTop) / 2, sZ * (halfW - 0.58));
        car.add(pole);
      }

      // Overhead longitudinal grab bar & dangling Japanese commuter ring straps (吊り革 / 扶手!)
      const overheadBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, carLen - 1.65, 6), chromeMat);
      overheadBar.rotation.z = Math.PI / 2;
      overheadBar.position.set(-frontSign * 0.35, yHeader - 0.06, sZ * 0.48);
      car.add(overheadBar);

      for (let sx = -2.35; sx <= 1.65; sx += 0.56) {
        const strapStem = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.19, 0.02), strapMat);
        strapStem.position.set(sx * frontSign, yHeader - 0.16, sZ * 0.48);
        car.add(strapStem);

        const strapRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.015, 6, 12), strapMat);
        strapRing.position.set(sx * frontSign, yHeader - 0.29, sZ * 0.48);
        strapRing.rotation.y = Math.PI / 2;
        car.add(strapRing);
      }
    }

    // 3. Warm glowing ceiling fluorescent light strip illuminating interior seats & straps
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0xfff3d4,
      clippingPlanes: clip,
    });
    cabinStripMats.push(stripMat);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(carLen - 1.2, 0.05, 0.34), stripMat);
    strip.position.set(-frontSign * 0.2, yTop - 0.04, 0);
    car.add(strip);

    return car;
  };

  const leadCar = buildCar(true);
  leadCar.position.x = 3.34;
  trainRoot.add(leadCar);

  const rearCar = buildCar(false);
  rearCar.position.x = -3.34;
  trainRoot.add(rearCar);

  // Flexible dark rubber accordion gangway bellows connecting the two cars
  const gangway = new THREE.Mesh(new THREE.BoxGeometry(0.46, 2.02, 1.15), bogieMat);
  gangway.position.set(0, yFloor + 1.04, 0);
  trainRoot.add(gangway);

  // Warm interior cabin glow point light traveling with the train
  const trainCabinLight = new THREE.PointLight(0xffe1a6, 2.0, 7.5, 1.7);
  trainCabinLight.position.set(0, yFloor + 1.4, 0);
  trainRoot.add(trainCabinLight);

  trainRoot.rotation.y = -TRACK_ANGLE;

  return {
    trainRoot,
    totalLength: 13.0,
    update(t, state) {
      const s = state?.trainS ?? -24.0;
      const dir = state?.trainDir ?? 1;
      const speed = state?.trainSpeed ?? 0;
      const visible = Math.abs(s) < 19.5;
      trainRoot.visible = visible;

      if (!visible) return;

      const wp = trackToWorld(s, 0, 0);
      // Subtle organic track suspension micro-sway while moving
      const bounceY = Math.sin(t * 14.0) * 0.008 * Math.min(Math.abs(speed), 1.0);
      const rollZ = Math.sin(t * 7.2) * 0.005 * Math.min(Math.abs(speed), 1.0);
      trainRoot.position.set(wp.x, bounceY, wp.z);
      trainRoot.rotation.set(rollZ, -TRACK_ANGLE, 0);

      // Spin bogie wheels accurately with travel distance
      const wheelRot = -s / 0.29;
      for (const w of bogieWheels) {
        w.rotation.z = wheelRot;
      }

      // Direction-aware warm headlights & red taillights
      const frontIsHead = dir > 0;
      for (const m of headLightMatsFront) m.emissiveIntensity = frontIsHead ? 2.8 : 0.05;
      for (const m of tailLightMatsFront) m.emissiveIntensity = frontIsHead ? 0.05 : 2.6;
      for (const m of headLightMatsRear) m.emissiveIntensity = frontIsHead ? 0.05 : 2.8;
      for (const m of tailLightMatsRear) m.emissiveIntensity = frontIsHead ? 2.6 : 0.05;
    },
  };
}
