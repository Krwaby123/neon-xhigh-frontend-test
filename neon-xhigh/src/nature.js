import * as THREE from 'three';
import {
  BASE_HALF,
  CROSSING_DECK_Y,
  PALETTE,
  PATH_HALF_W,
  ROAD_Z_MAX,
  TERRACE_X_MAX,
  TERRACE_X_MIN,
  TERRACE_Y,
  TERRACE_Z_MAX,
  TERRACE_Z_MIN,
  TRACK_COS,
  TRACK_SIN,
  WATER_Y,
  getPathElevation,
  mulberry32,
  trackToWorld,
  worldToTrack,
} from './config.js';
import { createSakuraBarkTexture, createWindChimeTextures } from './textures.js';
import { addOutline, createToonMaterial } from './toon.js';

/**
 * Build a smoothly tapered organic branch mesh along a CatmullRomCurve3 spline.
 */
function createTaperedBranchGeometry(points, rStart, rEnd, tubularSegs = 16, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const V = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    curve.getPointAt(u, P);
    // Natural flared root / smooth taper
    const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.85));
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      V.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize();

      positions.push(P.x + radius * V.x, P.y + radius * V.y, P.z + radius * V.z);
      normals.push(V.x, V.y, V.z);
      uvs.push(j / radialSegs, u * 3.0);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Create a silky smooth painterly anime blossom puff using indexed SphereGeometry
 * with multi-harmonic organic lobes and blended canopy-smoothed normals (zero faceted triangles!)
 */
function createBlossomPuffGeometry(seed = 1) {
  const geo = new THREE.SphereGeometry(1.0, 22, 16);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);
  const p1 = rand() * 6.28;
  const p2 = rand() * 6.28;
  const p3 = rand() * 6.28;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const bump =
      1.0 +
      0.13 * Math.sin(v.x * 2.8 + p1) * Math.cos(v.y * 2.6 + p2) +
      0.09 * Math.sin(v.z * 3.2 + p3) +
      0.06 * Math.cos((v.x - v.z) * 4.0 + p1);
    v.multiplyScalar(bump);
    // Gently cushion undersides like lush layered Japanese anime sakura clouds
    if (v.y < 0) v.y *= 0.82;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  // Blend computed normals slightly toward radial outward vector for painterly cel-shaded continuity
  const norm = geo.attributes.normal;
  const n = new THREE.Vector3();
  const rad = new THREE.Vector3();
  for (let i = 0; i < norm.count; i++) {
    n.fromBufferAttribute(norm, i);
    rad.fromBufferAttribute(pos, i).normalize();
    n.lerp(rad, 0.38).normalize();
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

/**
 * Create a curved 3-blade stylized anime grass tuft geometry (replaces stiff single cones!)
 */
function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const indices = [];

  const bladeSpecs = [
    { angle: 0.0, lean: 0.10, h: 0.30, w: 0.036 },
    { angle: 2.1, lean: 0.13, h: 0.25, w: 0.032 },
    { angle: 4.3, lean: 0.11, h: 0.27, w: 0.034 },
  ];

  let vOffset = 0;
  for (const b of bladeSpecs) {
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const tx = -sa;
    const tz = ca;

    // 3 segments up each arched grass blade (base -> mid -> tip)
    const rows = [
      { y: 0.0, push: 0.0, hw: b.w },
      { y: b.h * 0.52, push: b.lean * 0.38, hw: b.w * 0.65 },
      { y: b.h, push: b.lean, hw: 0.004 },
    ];
    for (const r of rows) {
      const cx = ca * r.push;
      const cz = sa * r.push;
      positions.push(cx - tx * r.hw, r.y, cz - tz * r.hw);
      positions.push(cx + tx * r.hw, r.y, cz + tz * r.hw);
      normals.push(ca * 0.4, 0.9, sa * 0.4);
      normals.push(ca * 0.4, 0.9, sa * 0.4);
    }
    indices.push(
      vOffset + 0, vOffset + 1, vOffset + 2,
      vOffset + 1, vOffset + 3, vOffset + 2,
      vOffset + 2, vOffset + 3, vOffset + 4,
      vOffset + 3, vOffset + 5, vOffset + 4
    );
    vOffset += 6;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Create a curved heart-notched sakura cherry blossom petal geometry
 */
function createSakuraPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.055);
  shape.bezierCurveTo(0.042, -0.032, 0.052, 0.028, 0.022, 0.062);
  shape.lineTo(0, 0.044); // Signature sakura tip notch
  shape.lineTo(-0.022, 0.062);
  shape.bezierCurveTo(-0.052, 0.028, -0.042, -0.032, 0, -0.055);

  const geo = new THREE.ShapeGeometry(shape, 4);
  // Subtle natural cup curvature
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, (x * x + y * y) * 3.2);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildNatureAndAtmosphere(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const updaters = [];

  const barkMat = createToonMaterial({
    map: createSakuraBarkTexture(),
    rimStrength: 0.24,
    shadowTintStrength: 0.30,
    wetness: 0.28,
  });

  // 4-tone cel-shaded anime sakura canopy materials (sunlit blush -> pastel pink -> rose shade -> plum shadow)
  const sakuraMats = {
    light: createToonMaterial({
      color: PALETTE.sakuraLight,
      softRamp: true,
      rimStrength: 0.54,
      rimPower: 2.1,
      shadowTintStrength: 0.22,
    }),
    mid: createToonMaterial({
      color: PALETTE.sakuraMid,
      softRamp: true,
      rimStrength: 0.44,
      rimPower: 2.2,
      shadowTintStrength: 0.28,
    }),
    shade: createToonMaterial({
      color: PALETTE.sakuraShade,
      softRamp: true,
      rimStrength: 0.32,
      rimPower: 2.5,
      shadowTintStrength: 0.32,
    }),
    deep: createToonMaterial({
      color: PALETTE.sakuraDeep,
      softRamp: true,
      rimStrength: 0.22,
      rimPower: 2.8,
      shadowTintStrength: 0.30,
    }),
  };

  const puffGeos = [
    createBlossomPuffGeometry(11),
    createBlossomPuffGeometry(29),
    createBlossomPuffGeometry(47),
  ];
  const swayingCanopies = [];
  const canopySpawnZones = []; // Used to spawn falling petals organically from the treetops!
  const windChimeAnchors = []; // Exact branch underside attachment points for hanging glass wind chimes!

  // -------------------------------------------------------------------------
  // 1. Two Sculptural Giant Blooming Sakura Trees (两棵盛开的大樱花树)
  // -------------------------------------------------------------------------
  const buildSakuraTree = (spec) => {
    const { pos, rotY, seed, trunkPts, branches, chimeBranches } = spec;
    const rand = mulberry32(seed);
    const treeGroup = new THREE.Group();
    treeGroup.position.set(pos[0], pos[1], pos[2]);
    treeGroup.rotation.y = rotY;
    root.add(treeGroup);

    // Mossy root earth mound anchoring trunk firmly to ground
    const moundMat = createToonMaterial({
      color: 0x4f6d5c,
      rimStrength: 0.16,
      shadowTintStrength: 0.28,
    });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), moundMat);
    mound.scale.set(1.15, 0.24, 1.05);
    mound.position.y = -0.02;
    mound.receiveShadow = true;
    treeGroup.add(mound);

    // Flared root buttresses gripping soil mound
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2 + rand() * 0.35;
      const rootPts = [
        new THREE.Vector3(Math.cos(a) * 0.12, 0.65, Math.sin(a) * 0.12),
        new THREE.Vector3(Math.cos(a) * 0.44, 0.22, Math.sin(a) * 0.44),
        new THREE.Vector3(Math.cos(a) * 0.82, -0.06, Math.sin(a) * 0.82),
      ];
      const rootMesh = new THREE.Mesh(createTaperedBranchGeometry(rootPts, 0.19, 0.06, 8, 7), barkMat);
      rootMesh.castShadow = true;
      rootMesh.receiveShadow = true;
      treeGroup.add(rootMesh);
    }

    // Main curved sculptural trunk
    const trunkGeo = createTaperedBranchGeometry(
      trunkPts.map((p) => new THREE.Vector3(...p)),
      0.42,
      0.24,
      18,
      10
    );
    const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    addOutline(trunkMesh, 0.022);
    treeGroup.add(trunkMesh);

    // Primary & secondary spreading limbs + layered sakura blossom clusters
    branches.forEach((b, bIdx) => {
      const pts = b.pts.map((p) => new THREE.Vector3(...p));
      const bMesh = new THREE.Mesh(
        createTaperedBranchGeometry(pts, b.r0, b.r1, 14, 8),
        barkMat
      );
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      addOutline(bMesh, 0.017);
      treeGroup.add(bMesh);

      // Sub-twigs for extra silhouette richness
      if (b.twigs) {
        for (const tw of b.twigs) {
          const tMesh = new THREE.Mesh(
            createTaperedBranchGeometry(tw.map((p) => new THREE.Vector3(...p)), b.r1 * 0.9, 0.032, 8, 6),
            barkMat
          );
          tMesh.castShadow = true;
          treeGroup.add(tMesh);
        }
      }

      // Canopy sway pivot anchored at the outer fork of this limb
      const tip = pts[pts.length - 1];
      const swayPivot = new THREE.Group();
      swayPivot.position.copy(tip);
      treeGroup.add(swayPivot);
      swayingCanopies.push({
        group: swayPivot,
        phase: seed * 0.1 + bIdx * 1.17,
        amp: 0.026 + (bIdx % 3) * 0.008,
      });

      // Record world spawn zone for continuously falling sakura petals
      treeGroup.updateMatrixWorld(true);
      const worldTip = tip.clone().applyMatrix4(treeGroup.matrixWorld);
      canopySpawnZones.push({ center: worldTip, radius: b.crownRadius || 1.65 });

      // Multi-layered lush anime blossom clouds around branch tip (4-tone light/dark hierarchy!)
      const puffCount = b.puffs || 14;
      const rad = b.crownRadius || 1.6;
      for (let i = 0; i < puffCount; i++) {
        const theta = rand() * Math.PI * 2;
        const phi = rand() * Math.PI * 0.78;
        const dist = rad * (0.20 + Math.pow(rand(), 0.7) * 0.85);
        const px = Math.cos(theta) * Math.sin(phi) * dist;
        const py = (Math.cos(phi) * 0.65 + 0.12) * dist * 0.75;
        const pz = Math.sin(theta) * Math.sin(phi) * dist;

        // Assign material by height & ocean-side sunlight exposure (-Z is sunlit, bottom is shaded plum!)
        let mat;
        if (py < -0.18) {
          mat = rand() < 0.65 ? sakuraMats.deep : sakuraMats.shade;
        } else if (py > 0.42 || (pz < -0.25 && py > 0.12)) {
          mat = rand() < 0.62 ? sakuraMats.light : sakuraMats.mid;
        } else if (py < 0.12) {
          mat = rand() < 0.55 ? sakuraMats.shade : sakuraMats.mid;
        } else {
          mat = rand() < 0.72 ? sakuraMats.mid : sakuraMats.light;
        }

        const puff = new THREE.Mesh(puffGeos[i % puffGeos.length], mat);
        const s = (0.44 + rand() * 0.46) * (rad / 1.55);
        puff.scale.set(s * (1.06 + rand() * 0.22), s * (0.72 + rand() * 0.20), s * (1.06 + rand() * 0.22));
        puff.position.set(px, py, pz);
        puff.rotation.set(rand() * 3, rand() * 6, rand() * 3);
        puff.castShadow = true;
        puff.receiveShadow = true;
        // Delicate warm-rose anime outline on key outer blossom puffs (subtle, never harsh black)
        if (s > 0.64 && i % 3 === 0) {
          addOutline(puff, 0.013, 0x8f5b7e);
        }
        swayPivot.add(puff);
      }
    });

    // Dedicated lower graceful branches carrying the hanging glass wind chimes (zero floating!)
    if (chimeBranches) {
      treeGroup.updateMatrixWorld(true);
      for (const cb of chimeBranches) {
        const pts = cb.pts.map((p) => new THREE.Vector3(...p));
        const cbMesh = new THREE.Mesh(createTaperedBranchGeometry(pts, 0.085, 0.028, 10, 6), barkMat);
        cbMesh.castShadow = true;
        treeGroup.add(cbMesh);

        // Compute exact anchor point along the branch curve so each chime string touches wood!
        const curve = new THREE.CatmullRomCurve3(pts);
        for (const u of cb.anchorTs) {
          const localPt = curve.getPointAt(u);
          // Offset slightly down to underside of branch radius
          localPt.y -= 0.025;
          const worldPt = localPt.clone().applyMatrix4(treeGroup.matrixWorld);
          windChimeAnchors.push(worldPt);
        }
      }
    }
  };

  // Tree 1 (Inland-Left): planted at (-4.95, 0, 4.15), overarching bench, patio & crossing left (clear of streetlamp!)
  buildSakuraTree({
    pos: [-4.95, 0, 4.15],
    rotY: 0.15,
    seed: 101,
    trunkPts: [
      [0, -0.06, 0],
      [0.18, 1.15, -0.08],
      [0.45, 2.35, -0.25],
      [0.62, 3.35, -0.32],
    ],
    branches: [
      // Graceful arching bough reaching toward crossing & stone path (clears train > 4.8m!)
      {
        pts: [[0.55, 3.15, -0.28], [1.75, 4.28, -0.62], [3.05, 5.10, -0.95]],
        r0: 0.20, r1: 0.06, crownRadius: 1.78, puffs: 20,
        twigs: [[[1.9, 4.35, -0.65], [2.55, 5.10, -0.15]]],
      },
      // Overhanging canopy above bench (kept cleanly clear of streetlamp at z=8.25!)
      {
        pts: [[0.52, 3.05, -0.15], [1.28, 3.98, 0.72], [1.95, 4.65, 1.38]],
        r0: 0.18, r1: 0.055, crownRadius: 1.56, puffs: 17,
        twigs: [[[1.35, 4.0, 0.8], [0.75, 4.70, 1.45]]],
      },
      // Crown apex spreading skyward
      {
        pts: [[0.60, 3.30, -0.32], [0.42, 4.78, -0.22], [0.78, 5.88, -0.42]],
        r0: 0.19, r1: 0.055, crownRadius: 1.88, puffs: 20,
      },
      // Outer left bough spreading over the inland grass & fence (-X)
      {
        pts: [[0.35, 2.85, -0.15], [-0.90, 3.92, 0.10], [-2.05, 4.68, 0.42]],
        r0: 0.17, r1: 0.052, crownRadius: 1.58, puffs: 16,
      },
      // Ocean-facing bough catching golden backlight (-Z)
      {
        pts: [[0.48, 3.10, -0.30], [-0.42, 4.22, -1.35], [-1.18, 4.95, -2.15]],
        r0: 0.16, r1: 0.052, crownRadius: 1.52, puffs: 16,
      },
    ],
    // Lower graceful limbs right above the bench & patio holding 3 blue-purple glass wind chimes!
    chimeBranches: [
      {
        pts: [[0.35, 2.25, 0.0], [1.25, 2.78, 0.85], [2.25, 2.95, 1.45]],
        anchorTs: [0.58, 0.86],
      },
      {
        pts: [[0.45, 2.45, -0.22], [1.55, 3.05, -0.18], [2.45, 3.22, -0.05]],
        anchorTs: [0.78],
      },
    ],
  });

  // Tree 2 (Sea-Right): planted at (5.45, 0, -0.58), gracefully framing right side while keeping ocean & poles clear!
  buildSakuraTree({
    pos: [5.45, 0, -0.58],
    rotY: -0.22,
    seed: 207,
    trunkPts: [
      [0, -0.06, 0],
      [-0.22, 1.20, 0.06],
      [-0.50, 2.40, 0.22],
      [-0.65, 3.45, 0.28],
    ],
    branches: [
      // Arching left toward the crossing center (strictly > 4.9m over track!)
      {
        pts: [[-0.58, 3.25, 0.25], [-1.75, 4.35, 0.62], [-2.95, 5.15, 0.95]],
        r0: 0.20, r1: 0.06, crownRadius: 1.72, puffs: 19,
        twigs: [[[-1.85, 4.42, 0.65], [-2.35, 5.18, 0.15]]],
      },
      // Airy seaside branch framing golden ocean view (-Z)
      {
        pts: [[-0.52, 3.15, 0.18], [-0.88, 4.02, -0.95], [-1.38, 4.65, -1.85]],
        r0: 0.17, r1: 0.055, crownRadius: 1.50, puffs: 16,
      },
      // High sunlit crown peak
      {
        pts: [[-0.62, 3.40, 0.26], [-0.35, 4.88, 0.15], [-0.60, 5.95, 0.22]],
        r0: 0.19, r1: 0.055, crownRadius: 1.82, puffs: 20,
      },
      // Rightward spreading canopy (+X, kept clear of utility pole at s=8.4)
      {
        pts: [[-0.38, 2.90, 0.22], [0.85, 3.82, -0.12], [1.88, 4.52, -0.40]],
        r0: 0.17, r1: 0.052, crownRadius: 1.50, puffs: 16,
      },
      // Inland-right branch arching softly over signal cabinet area (+Z)
      {
        pts: [[-0.45, 3.05, 0.28], [0.55, 4.10, 1.18], [1.22, 4.85, 1.92]],
        r0: 0.16, r1: 0.052, crownRadius: 1.48, puffs: 15,
      },
    ],
    // Lower delicate limb holding 2 blue-purple glass wind chimes near right crossing side
    chimeBranches: [
      {
        pts: [[-0.42, 2.35, 0.10], [-1.42, 2.85, -0.45], [-2.35, 3.05, -0.82]],
        anchorTs: [0.56, 0.88],
      },
    ],
  });

  // Gentle wind sway for sakura blossom clusters
  updaters.push((t) => {
    for (const c of swayingCanopies) {
      c.group.rotation.z = Math.sin(t * 1.15 + c.phase) * c.amp + Math.sin(t * 2.3 + c.phase * 1.7) * (c.amp * 0.35);
      c.group.rotation.x = Math.cos(t * 0.95 + c.phase * 1.3) * (c.amp * 0.72);
    }
  });

  // -------------------------------------------------------------------------
  // 2. Blue-Purple Glass Wind Chimes (蓝紫色玻璃风铃与纸签微微摆动)
  // -------------------------------------------------------------------------
  const { glassTex, paperTex } = createWindChimeTextures();

  // Edo Furin bell profile via LatheGeometry (open at bottom, smooth rounded dome)
  const bellProfile = [
    new THREE.Vector2(0.012, 0.16),
    new THREE.Vector2(0.068, 0.155),
    new THREE.Vector2(0.115, 0.115),
    new THREE.Vector2(0.125, 0.055),
    new THREE.Vector2(0.108, 0.008),
    new THREE.Vector2(0.114, 0.0),
  ];
  const bellGeo = new THREE.LatheGeometry(bellProfile, 18);
  const bellGlassMat = new THREE.MeshPhysicalMaterial({
    map: glassTex,
    color: 0x9fa8ff,
    emissive: 0x3f3c96,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.76,
    roughness: 0.08,
    metalness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stringMat = new THREE.MeshBasicMaterial({ color: 0x3b3452 });
  const clapperMat = createToonMaterial({ color: 0x5c64cc, rimStrength: 0.5 });
  const paperMat = new THREE.MeshToonMaterial({
    map: paperTex,
    side: THREE.DoubleSide,
  });

  const windChimes = [];
  windChimeAnchors.forEach((anchor, idx) => {
    const chimePivot = new THREE.Group();
    chimePivot.position.copy(anchor);
    root.add(chimePivot);

    const topCordLen = 0.24 + (idx % 2) * 0.08;
    const topCord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, topCordLen, 5), stringMat);
    topCord.position.y = -topCordLen / 2;
    chimePivot.add(topCord);

    // Translucent blue-purple glass bell
    const bell = new THREE.Mesh(bellGeo, bellGlassMat);
    bell.position.y = -topCordLen - 0.16;
    bell.renderOrder = 6;
    chimePivot.add(bell);

    // Inner hanging clapper & tanzaku paper strip pivot suspended inside bell
    const stripPivot = new THREE.Group();
    stripPivot.position.y = -topCordLen - 0.04;
    chimePivot.add(stripPivot);

    const midCord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.24, 5), stringMat);
    midCord.position.y = -0.12;
    stripPivot.add(midCord);

    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), clapperMat);
    clapper.position.y = -0.12;
    stripPivot.add(clapper);

    // Fluttering paper strip (纸签)
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.29), paperMat);
    strip.position.y = -0.37;
    strip.rotation.y = idx * 0.9;
    stripPivot.add(strip);

    windChimes.push({
      chimePivot,
      stripPivot,
      strip,
      phase: idx * 1.45,
      baseYaw: idx * 0.9,
    });
  });

  updaters.push((t) => {
    for (const wc of windChimes) {
      const gust = Math.sin(t * 1.75 + wc.phase) + 0.45 * Math.sin(t * 3.1 + wc.phase * 1.8);
      wc.chimePivot.rotation.z = gust * 0.075;
      wc.chimePivot.rotation.x = Math.cos(t * 1.35 + wc.phase) * 0.048;
      // Paper strip lags slightly behind the glass bell & flutters lightly
      const lagGust = Math.sin(t * 1.75 + wc.phase - 0.55) + 0.5 * Math.sin(t * 3.6 + wc.phase);
      wc.stripPivot.rotation.z = lagGust * 0.135;
      wc.stripPivot.rotation.x = Math.cos(t * 1.8 + wc.phase - 0.4) * 0.085;
      wc.strip.rotation.y = wc.baseYaw + Math.sin(t * 2.1 + wc.phase) * 0.42;
    }
  });

  // -------------------------------------------------------------------------
  // 3. Coastal Shrubs, Hydrangeas & Stylized Grass Tufts (草丛与灌木)
  // -------------------------------------------------------------------------
  const shrubMats = [
    createToonMaterial({ color: PALETTE.foliageLight, softRamp: true, rimStrength: 0.34, shadowTintStrength: 0.28 }),
    createToonMaterial({ color: PALETTE.foliageMid, softRamp: true, rimStrength: 0.28, shadowTintStrength: 0.30 }),
    createToonMaterial({ color: PALETTE.foliageDark, softRamp: true, rimStrength: 0.22, shadowTintStrength: 0.28 }),
  ];
  // Rainy-season Japanese hydrangea (紫陽花) blossom clusters tucked into coastal shrubs!
  const hydrangeaMats = [
    createToonMaterial({ color: 0x8ea8f2, softRamp: true, rimStrength: 0.42 }),
    createToonMaterial({ color: 0xb194e8, softRamp: true, rimStrength: 0.42 }),
    createToonMaterial({ color: 0xdca0d6, softRamp: true, rimStrength: 0.40 }),
  ];

  const randVeg = mulberry32(5555);
  const bushGeo = createBlossomPuffGeometry(77);
  const hydrangeaGeo = new THREE.DodecahedronGeometry(0.14, 1);

  const placeShrubCluster = (x, baseY, z, scale = 1.0, count = 4, withHydrangea = false) => {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    root.add(g);

    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(bushGeo, shrubMats[i % shrubMats.length]);
      const r = (0.34 + randVeg() * 0.28) * scale;
      const a = (i / count) * Math.PI * 2 + randVeg() * 0.6;
      const dist = i === 0 ? 0 : (0.28 + randVeg() * 0.28) * scale;
      m.scale.set(r * 1.15, r * 0.82, r * 1.1);
      m.position.set(Math.cos(a) * dist, r * 0.42, Math.sin(a) * dist);
      m.rotation.y = randVeg() * 6.28;
      m.castShadow = true;
      m.receiveShadow = true;
      if (i === 0) addOutline(m, 0.015, 0x263834);
      g.add(m);
    }

    if (withHydrangea) {
      for (let h = 0; h < 3; h++) {
        const fl = new THREE.Mesh(hydrangeaGeo, hydrangeaMats[(h + Math.floor(randVeg() * 3)) % 3]);
        const a = randVeg() * Math.PI * 2;
        fl.position.set(Math.cos(a) * 0.34 * scale, (0.48 + randVeg() * 0.22) * scale, Math.sin(a) * 0.34 * scale);
        fl.scale.setScalar(0.85 + randVeg() * 0.45);
        fl.castShadow = true;
        g.add(fl);
      }
    }
  };

  // Shrubs flanking low stone walls, sakura bases, graffiti terrace top & road edges (strictly clear of fences!)
  placeShrubCluster(-6.8, 0, 2.3, 1.10, 5, true);
  placeShrubCluster(-8.5, 0, 4.8, 1.15, 5, true);
  placeShrubCluster(-6.4, 0, 5.7, 0.92, 4, true);
  placeShrubCluster(4.9, 0, 6.2, 1.05, 5, true);
  placeShrubCluster(7.8, 0, 7.6, 1.18, 5, false);
  placeShrubCluster(3.4, 0, 8.0, 1.02, 4, true);
  placeShrubCluster(8.3, 0, 1.2, 1.05, 5, true);
  placeShrubCluster(4.1, 0, -2.3, 0.88, 4, true);
  placeShrubCluster(7.5, 0, -2.1, 0.90, 4, false);
  placeShrubCluster(-5.8, 0, -2.25, 0.74, 3, false);
  placeShrubCluster(-8.8, 0, -2.25, 0.72, 3, false);
  // Lush bushes seated cleanly inside the raised graffiti terrace well clear of chain-link fence!
  placeShrubCluster(-8.4, TERRACE_Y, 8.65, 1.18, 5, true);
  placeShrubCluster(-5.6, TERRACE_Y, 8.75, 1.12, 5, true);
  placeShrubCluster(-3.7, TERRACE_Y, 8.60, 0.92, 4, true);

  // Instanced curved 3-blade stylized anime grass tufts with strict boundary & walkway exclusion!
  const bladeGeo = createGrassTuftGeometry();
  const grassMat = createToonMaterial({
    color: 0x628c6e,
    rimStrength: 0.25,
    shadowTintStrength: 0.26,
    side: THREE.DoubleSide,
  });
  const grassSpots = [];
  const isValidGrassSpot = (x, z, onTerrace) => {
    if (Math.abs(x) > BASE_HALF - 0.45 || Math.abs(z) > BASE_HALF - 0.45) return false;
    if (onTerrace) {
      return (
        x >= TERRACE_X_MIN + 0.45 &&
        x <= TERRACE_X_MAX - 0.55 &&
        z >= TERRACE_Z_MIN + 0.55 &&
        z <= TERRACE_Z_MAX - 0.45
      );
    }
    // Keep strictly off coastal road & sea
    if (z < ROAD_Z_MAX + 0.35) return false;
    // Keep strictly off stone-brick path & curbs
    if (Math.abs(x) < PATH_HALF_W + 0.38) return false;
    // Keep strictly off brick bench patio (-5.0..-1.35, z = 4.75..7.0)
    if (x > -5.1 && x < -1.3 && z > 4.7 && z < 7.05) return false;
    // Keep strictly outside raised terrace footprint
    if (x < TERRACE_X_MAX + 0.22 && z > TERRACE_Z_MIN - 0.22) return false;
    // Keep strictly clear of railway ballast & low walls
    const { d } = worldToTrack(x, z);
    if (Math.abs(d) < 1.98) return false;
    return true;
  };

  const addGrassCluster = (cx, cy, cz, radius, n, onTerrace = false) => {
    let added = 0;
    let tries = 0;
    while (added < n && tries < n * 5) {
      tries++;
      const a = randVeg() * Math.PI * 2;
      const r = Math.sqrt(randVeg()) * radius;
      const gx = cx + Math.cos(a) * r;
      const gz = cz + Math.sin(a) * r;
      if (!isValidGrassSpot(gx, gz, onTerrace)) continue;
      grassSpots.push({
        x: gx,
        y: cy,
        z: gz,
        s: 0.72 + randVeg() * 0.65,
        ry: randVeg() * 6.28,
        tilt: (randVeg() - 0.5) * 0.16,
      });
      added++;
    }
  };
  addGrassCluster(-5.4, 0, 3.8, 1.55, 24);
  addGrassCluster(5.45, 0, -0.58, 1.55, 26);
  addGrassCluster(-7.6, 0, 3.6, 1.85, 28);
  addGrassCluster(6.4, 0, 7.2, 2.35, 36);
  addGrassCluster(3.2, 0, 7.6, 1.65, 26);
  addGrassCluster(7.8, 0, 0.8, 1.55, 22);
  addGrassCluster(-6.0, TERRACE_Y, 8.5, 2.6, 30, true);
  addGrassCluster(2.4, 0, 6.4, 1.15, 16);

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassSpots.length);
  const dummy = new THREE.Object3D();
  grassSpots.forEach((g, idx) => {
    dummy.position.set(g.x, g.y, g.z);
    dummy.rotation.set(g.tilt, g.ry, g.tilt * 0.6);
    dummy.scale.set(g.s, g.s * (0.85 + (idx % 3) * 0.18), g.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  root.add(grassInst);

  // Delicate outer sakura blossom sprigs decorating canopy silhouettes for close-up detail
  const sprigGeo = createSakuraPetalGeometry();
  const sprigMat = new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const sprigCount = 260;
  const sprigInst = new THREE.InstancedMesh(sprigGeo, sprigMat, sprigCount);
  const sprigPalette = [
    new THREE.Color(0xfff4f8),
    new THREE.Color(0xffcce0),
    new THREE.Color(0xffb5d0),
  ];
  for (let i = 0; i < sprigCount; i++) {
    const zone = canopySpawnZones[i % canopySpawnZones.length];
    const theta = randVeg() * Math.PI * 2;
    const phi = randVeg() * Math.PI * 0.82;
    const r = zone.radius * (0.78 + randVeg() * 0.36);
    dummy.position.set(
      zone.center.x + Math.cos(theta) * Math.sin(phi) * r,
      zone.center.y + Math.cos(phi) * r * 0.68,
      zone.center.z + Math.sin(theta) * Math.sin(phi) * r
    );
    dummy.rotation.set(randVeg() * 6.28, randVeg() * 6.28, randVeg() * 6.28);
    dummy.scale.setScalar(1.35 + randVeg() * 0.9);
    dummy.updateMatrix();
    sprigInst.setMatrixAt(i, dummy.matrix);
    sprigInst.setColorAt(i, sprigPalette[i % sprigPalette.length]);
  }
  sprigInst.instanceMatrix.needsUpdate = true;
  if (sprigInst.instanceColor) sprigInst.instanceColor.needsUpdate = true;
  root.add(sprigInst);

  // -------------------------------------------------------------------------
  // 4. Settled Sakura Petals on Ground, Bench & Van Roof
  // -------------------------------------------------------------------------
  const petalGeo = createSakuraPetalGeometry();
  const petalMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  const petalColors = [
    new THREE.Color(0xffd2e2),
    new THREE.Color(0xffb5ce),
    new THREE.Color(0xffe6f0),
    new THREE.Color(0xf6a3c2),
  ];

  const randPetal = mulberry32(8888);
  const settledCount = 190;
  const settledInst = new THREE.InstancedMesh(petalGeo, petalMat, settledCount);
  for (let i = 0; i < settledCount; i++) {
    let x, y, z;
    if (i < 12) {
      // A few petals resting delicately on the wet wooden park bench slats!
      x = -3.35 + (randPetal() - 0.5) * 1.45;
      z = 6.22 + (randPetal() - 0.5) * 0.28;
      y = 0.485;
    } else if (i < 85) {
      // Scattered across stone-brick path & patio
      x = (randPetal() - 0.5) * 2.55;
      z = -2.6 + randPetal() * 12.2;
      y = getPathElevation(x, z) + 0.015;
    } else {
      // Under both sakura canopies on grass & terrace
      const treeChoice = randPetal() < 0.55;
      const cx = treeChoice ? -4.8 : 5.2;
      const cz = treeChoice ? 4.2 : -0.6;
      const a = randPetal() * Math.PI * 2;
      const r = 0.7 + randPetal() * 3.1;
      x = THREE.MathUtils.clamp(cx + Math.cos(a) * r, -9.6, 9.6);
      z = THREE.MathUtils.clamp(cz + Math.sin(a) * r, -6.1, 6.7);
      y = z < -3.15 ? 0.032 : 0.025;
    }

    dummy.position.set(x, y, z);
    dummy.rotation.set(-Math.PI / 2 + (randPetal() - 0.5) * 0.25, randPetal() * 6.28, (randPetal() - 0.5) * 0.25);
    const sc = 0.85 + randPetal() * 0.75;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    settledInst.setMatrixAt(i, dummy.matrix);
    settledInst.setColorAt(i, petalColors[i % petalColors.length]);
  }
  settledInst.instanceMatrix.needsUpdate = true;
  if (settledInst.instanceColor) settledInst.instanceColor.needsUpdate = true;
  root.add(settledInst);

  // -------------------------------------------------------------------------
  // 5. Continuously Drifting Falling Sakura Petals (樱花花瓣持续飘落)
  // -------------------------------------------------------------------------
  const fallCount = 420;
  const fallInst = new THREE.InstancedMesh(petalGeo, petalMat, fallCount);
  const fallData = [];

  const resetFallingPetal = (p, randomProgress = false) => {
    const zone = canopySpawnZones[Math.floor(randPetal() * canopySpawnZones.length)];
    const a = randPetal() * Math.PI * 2;
    const r = Math.sqrt(randPetal()) * zone.radius * 1.15;
    p.x = zone.center.x + Math.cos(a) * r;
    p.y = zone.center.y + (randPetal() - 0.35) * 1.4;
    p.z = zone.center.z + Math.sin(a) * r;
    if (randomProgress) {
      const drop = randPetal() * 5.2;
      p.y -= drop;
      p.x += drop * 0.32;
      p.z += drop * 0.22;
    }
    p.vy = -(0.42 + randPetal() * 0.42);
    p.vx = 0.24 + randPetal() * 0.28;
    p.vz = 0.14 + randPetal() * 0.24;
    p.rx = randPetal() * 6.28;
    p.ry = randPetal() * 6.28;
    p.rz = randPetal() * 6.28;
    p.spinX = (randPetal() - 0.5) * 2.8;
    p.spinY = (randPetal() - 0.5) * 2.4;
    p.phase = randPetal() * 6.28;
    p.scale = 0.8 + randPetal() * 0.85;
  };

  for (let i = 0; i < fallCount; i++) {
    const p = {};
    resetFallingPetal(p, true);
    fallData.push(p);
    fallInst.setColorAt(i, petalColors[i % petalColors.length]);
  }
  if (fallInst.instanceColor) fallInst.instanceColor.needsUpdate = true;
  root.add(fallInst);

  // -------------------------------------------------------------------------
  // 6. Interactive Trackside Petals Swirled Up by the Passing Train! (散落在铁道的花瓣被火车扬起)
  // -------------------------------------------------------------------------
  const trackPetalCount = 260;
  const trackPetalInst = new THREE.InstancedMesh(petalGeo, petalMat, trackPetalCount);
  const trackPetals = [];

  for (let i = 0; i < trackPetalCount; i++) {
    const s = (randPetal() - 0.5) * 19.2;
    const d = (randPetal() - 0.5) * 2.35;
    const restPos = trackToWorld(s, d, Math.abs(s) < 1.55 ? CROSSING_DECK_Y + 0.015 : 0.165);
    trackPetals.push({
      s,
      d,
      restX: restPos.x,
      restY: restPos.y,
      restZ: restPos.z,
      x: restPos.x,
      y: restPos.y,
      z: restPos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: -Math.PI / 2,
      ry: randPetal() * 6.28,
      rz: 0,
      scale: 0.9 + randPetal() * 0.7,
      airborne: false,
      swirlSeed: randPetal() * 6.28,
    });
    trackPetalInst.setColorAt(i, petalColors[i % petalColors.length]);
  }
  if (trackPetalInst.instanceColor) trackPetalInst.instanceColor.needsUpdate = true;
  root.add(trackPetalInst);

  // -------------------------------------------------------------------------
  // 7. Rainy-Day Falling Rain Streaks (细腻的日式动画雨丝)
  // -------------------------------------------------------------------------
  const rainCount = 620;
  const rainPos = new Float32Array(rainCount * 2 * 3);
  const rainMeta = [];
  const randRain = mulberry32(7777);

  for (let i = 0; i < rainCount; i++) {
    const rx = (randRain() - 0.5) * 22.0;
    const ry = randRain() * 13.0;
    const rz = (randRain() - 0.5) * 22.0;
    const len = 0.52 + randRain() * 0.48;
    const spd = 11.5 + randRain() * 4.5;
    rainMeta.push({ x: rx, y: ry, z: rz, len, spd });
  }

  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xdbe5ff,
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.renderOrder = 8;
  root.add(rainLines);

  // Master per-frame particle updater (falling petals, train-wake swirling petals, falling rain)
  updaters.push((t, state, dt) => {
    const safeDt = Math.min(dt, 0.05);

    // 1. Update continuously falling sakura petals
    for (let i = 0; i < fallCount; i++) {
      const p = fallData[i];
      const flutter = Math.sin(t * 2.8 + p.phase) * 0.35;
      p.x += (p.vx + flutter * 0.45) * safeDt;
      p.y += p.vy * safeDt;
      p.z += (p.vz + Math.cos(t * 2.3 + p.phase) * 0.25) * safeDt;
      p.rx += p.spinX * safeDt;
      p.ry += p.spinY * safeDt;

      const floorLimit = p.z < -7.0 ? WATER_Y : 0.02;
      if (p.y < floorLimit || Math.abs(p.x) > BASE_HALF + 0.6 || Math.abs(p.z) > BASE_HALF + 0.6) {
        resetFallingPetal(p, false);
      }

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      fallInst.setMatrixAt(i, dummy.matrix);
    }
    fallInst.instanceMatrix.needsUpdate = true;

    // 2. Update track petals swirled into the air by the passing commuter train!
    const trainS = state?.trainS ?? -99;
    const trainSpeed = Math.abs(state?.trainSpeed ?? 0);
    const trainDir = state?.trainDir ?? 1;
    const trainPassing = Math.abs(trainS) < 18.5 && trainSpeed > 0.2;

    for (let i = 0; i < trackPetalCount; i++) {
      const tp = trackPetals[i];

      if (trainPassing) {
        // Detect proximity to train nose / body / turbulent rear wake!
        const relS = tp.s - trainS;
        if (Math.abs(relS) < 6.8 && !tp.airborne) {
          // Kick petal up into swirling aerodynamic vortex!
          tp.airborne = true;
          const sideSign = tp.d >= 0 ? 1 : -1;
          const burst = 1.6 + Math.sin(tp.swirlSeed * 5.0) * 0.65;
          tp.vy = 2.1 + Math.abs(Math.sin(tp.swirlSeed * 3.1)) * 2.4;
          // Push slightly forward with train draft & swirl outward from rails
          const pushS = trainDir * (1.2 + Math.cos(tp.swirlSeed) * 0.6);
          const pushD = sideSign * burst;
          tp.vx = pushS * TRACK_COS - pushD * TRACK_SIN;
          tp.vz = pushS * TRACK_SIN + pushD * TRACK_COS;
        }
      }

      if (tp.airborne) {
        // Swirling vortex turbulence + soft flutter gravity
        tp.vy -= 1.75 * safeDt;
        const swirl = Math.sin(t * 5.5 + tp.swirlSeed) * 0.9;
        tp.vx *= 1.0 - 0.85 * safeDt;
        tp.vz *= 1.0 - 0.85 * safeDt;
        tp.x += (tp.vx + swirl * 0.45) * safeDt;
        tp.y += tp.vy * safeDt;
        tp.z += (tp.vz + Math.cos(t * 4.8 + tp.swirlSeed) * 0.45) * safeDt;
        tp.rx += 4.2 * safeDt;
        tp.ry += 3.6 * safeDt;

        // Softly settle back onto ground / track
        if (tp.y <= tp.restY && tp.vy < 0) {
          // Gently reset near rest spot if drifted out of square diorama
          if (Math.abs(tp.x) > BASE_HALF - 0.4 || Math.abs(tp.z) > BASE_HALF - 0.4) {
            tp.x = tp.restX;
            tp.z = tp.restZ;
          }
          tp.y = tp.restY;
          tp.vx = 0;
          tp.vy = 0;
          tp.vz = 0;
          tp.rx = -Math.PI / 2;
          tp.airborne = false;
        }
      } else {
        // Slowly drift settled petals back near track center when train is gone so next train always has rich swirls!
        if (!trainPassing) {
          tp.x = THREE.MathUtils.lerp(tp.x, tp.restX, safeDt * 0.15);
          tp.z = THREE.MathUtils.lerp(tp.z, tp.restZ, safeDt * 0.15);
        }
      }

      dummy.position.set(tp.x, tp.y, tp.z);
      dummy.rotation.set(tp.rx, tp.ry, tp.rz);
      dummy.scale.setScalar(tp.scale);
      dummy.updateMatrix();
      trackPetalInst.setMatrixAt(i, dummy.matrix);
    }
    trackPetalInst.instanceMatrix.needsUpdate = true;

    // 3. Update slanted rainy-day rain streaks
    const windSlopeX = 0.16; // Slight ocean-side breeze slant
    const windSlopeZ = 0.12;
    const posArr = rainGeo.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      const rm = rainMeta[i];
      rm.y -= rm.spd * safeDt;
      rm.x += rm.spd * windSlopeX * safeDt;
      rm.z += rm.spd * windSlopeZ * safeDt;

      const minY = rm.z < -7.0 ? WATER_Y : 0.0;
      if (rm.y < minY) {
        rm.y = 11.5 + (i % 5) * 0.6;
        rm.x = ((i * 73.13) % 21.0) - 10.5;
        rm.z = ((i * 41.79) % 21.0) - 10.5;
      }

      const idx = i * 6;
      posArr[idx + 0] = rm.x;
      posArr[idx + 1] = rm.y;
      posArr[idx + 2] = rm.z;
      posArr[idx + 3] = rm.x - rm.len * windSlopeX;
      posArr[idx + 4] = rm.y + rm.len;
      posArr[idx + 5] = rm.z - rm.len * windSlopeZ;
    }
    rainGeo.attributes.position.needsUpdate = true;
  });

  return {
    update(t, state, dt) {
      for (const fn of updaters) fn(t, state, dt);
    },
  };
}
