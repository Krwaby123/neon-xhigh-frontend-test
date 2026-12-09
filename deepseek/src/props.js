/* =========================================================================
   props: sakura trees, wind chimes, retro van, street furniture, shoreline
   ========================================================================= */
(function () {
  const T = THREE;
  const S = window.SCENE;
  const world = S.world;
  const L = S.LAYOUT;
  const R = S.R, RI = S.RI;
  const P = (S.props = { trees: [], chimes: [], lamps: [], glows: [] });

  const dummy = new T.Object3D();

  /* ---------------------------------------------------------------- helpers */
  function box(parent, w, h, d, mat, x, y, z, shadow) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(parent, rt, rb, h, seg, mat, x, y, z) {
    const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg || 10), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function limb(parent, a, b, r1, r2, mat, seg) {
    const dir = new T.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new T.Mesh(new T.CylinderGeometry(r2, r1, len, seg || 8), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  const woodMat = S.toon(0x8a6a4f);
  const woodDark = S.toon(0x5d4433);
  const metalDark = S.toon(0x363942);
  const metalGray = S.toon(0x8b9099);
  const chrome = S.toon(0xc7ccd2, { emissive: 0x2a2e33, emissiveIntensity: 0.4 });

  /* --------------------------------------------------------------- sakura */
  const blossomMats = [
    S.toon(0xf7c3d6),
    S.toon(0xefa7c2),
    S.toon(0xdf86aa),
    S.toon(0xfdd2e3)
  ];
  // 有机起伏的花团：球面做多谐波变形 + 法线向径向混合，弱化"小球堆叠"的硬边观感
  const blossomGeo = (function () {
    const geo = new T.SphereGeometry(1, 16, 12);
    const pos = geo.attributes.position;
    const p1 = R(0, 6.283), p2 = R(0, 6.283), p3 = R(0, 6.283);
    const v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const bump = 1
        + 0.15 * Math.sin(v.x * 2.6 + p1) * Math.cos(v.y * 2.4 + p2)
        + 0.09 * Math.sin(v.z * 3.0 + p3)
        + 0.05 * Math.cos((v.x - v.z) * 3.8 + p1);
      v.multiplyScalar(bump);
      if (v.y < 0) v.y *= 0.84;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const n = new T.Vector3(), rad = new T.Vector3();
    for (let i = 0; i < nrm.count; i++) {
      n.fromBufferAttribute(nrm, i);
      rad.fromBufferAttribute(pos, i).normalize();
      n.lerp(rad, 0.35).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    return geo;
  })();

  function makeSakura(bx, bz, sx, sz, canopyShift, seedScale) {
    const g = new T.Group();
    g.position.set(bx, 0, bz);
    world.add(g);

    const trunkMat = S.toon(0x5c4a52);
    const base = new T.Vector3(0, 0, 0);
    const mid = new T.Vector3(0.1, 2.1, 0.12);
    const top = new T.Vector3(0.35, 4.2, 0.28);
    const t1 = limb(g, base, mid, 0.44, 0.30, trunkMat, 10);
    S.outline(t1, 0.0016);
    const t2 = limb(g, mid, top, 0.31, 0.19, trunkMat, 9);
    S.outline(t2, 0.0016);

    // root flare
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.4;
      const r0 = new T.Vector3(Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12);
      const r1 = new T.Vector3(Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62);
      limb(g, r0, r1, 0.16, 0.05, trunkMat, 7);
    }

    const baseY = 3.55;
    const canopy = new T.Group();
    canopy.position.set(0.35, baseY, 0.28);
    g.add(canopy);
    P.trees.push({ group: g, canopy: canopy, phase: R(0, 6.28), baseRy: 0, baseY: baseY });

    // main limbs
    const tips = [
      new T.Vector3(-2.3, 2.0, 0.9),
      new T.Vector3(2.0, 2.2, 0.2),
      new T.Vector3(0.5, 2.6, 2.1),
      new T.Vector3(-1.2, 2.5, -1.9),
      new T.Vector3(2.4, 1.2, -1.4)
    ];
    const c = new T.Vector3(0.35, 4.2, 0.28);
    tips.forEach((tip, i) => {
      const end = tip.clone().add(new T.Vector3(0.35, 4.2, 0.28));
      const l = limb(g, c, end, 0.15, 0.055, trunkMat, 7);
      S.outline(l, 0.0013);
      // twigs
      for (let k = 0; k < 2; k++) {
        const p = c.clone().lerp(end, R(0.55, 0.9));
        const q = p.clone().add(new T.Vector3(R(-0.72, 0.72), R(0.3, 0.7), R(-0.72, 0.72)));
        limb(g, p, q, 0.05, 0.02, trunkMat, 5);
      }
    });

    // blossom clouds
    const clouds = [
      { x: 0.0 + canopyShift[0], y: 2.55, z: 0.0 + canopyShift[1], r: 1.95 },
      { x: 2.25 + canopyShift[0] * 0.5, y: 2.05, z: 0.6, r: 1.45 },
      { x: -2.35 + canopyShift[0] * 0.5, y: 2.1, z: 0.2, r: 1.5 },
      { x: 0.55, y: 1.65, z: 1.95, r: 1.3 },
      { x: -0.4, y: 3.05, z: -1.3, r: 1.3 },
      { x: 1.2, y: 2.95, z: -0.75, r: 1.2 }
    ];
    // 枝端补小簇花团，遮住伸出的裸枝末端
    tips.forEach(tip => {
      clouds.push({ x: tip.x, y: tip.y + 0.65, z: tip.z, r: 0.95, small: true });
    });
    const counts = [0, 0, 0, 0];
    const maxPer = 150;
    const meshes = blossomMats.map(m => {
      const im = new T.InstancedMesh(blossomGeo, m, maxPer);
      im.count = 0; im.castShadow = true; im.receiveShadow = true;
      canopy.add(im);
      return im;
    });
    clouds.forEach(cl => {
      const n = Math.round((cl.small ? 14 : 38) * seedScale);
      for (let i = 0; i < n; i++) {
        const r = cl.r * (0.52 + Math.pow(S.rnd(), 0.55) * 0.48);
        const theta = R(0, 6.283);
        const phi = Math.acos(R(-1, 1));
        const px = cl.x + Math.sin(phi) * Math.cos(theta) * r;
        const py = cl.y + Math.cos(phi) * r * 0.6;
        const pz = cl.z + Math.sin(phi) * Math.sin(theta) * r * 0.92;
        const s = R(0.29, 0.52) * (0.9 + (0.55 - Math.abs(phi - 1.2) * 0.1));
        const gi = S.rnd() < 0.34 ? 0 : (S.rnd() < 0.45 ? 1 : (S.rnd() < 0.72 ? 2 : 3));
        if (counts[gi] >= maxPer) continue;
        dummy.position.set(px, py, pz);
        dummy.rotation.set(R(0, 3.14), R(0, 3.14), R(0, 3.14));
        dummy.scale.set(s * R(1.0, 1.35), s * R(0.75, 1.0), s * R(1.0, 1.3));
        dummy.updateMatrix();
        meshes[gi].setMatrixAt(counts[gi]++, dummy.matrix);
      }
    });
    meshes.forEach((m, i) => {
      m.count = counts[i];
      m.instanceMatrix.needsUpdate = true;
    });

    return g;
  }

  makeSakura(-7.6, 8.2, 1.0, 1.0, [0.7, -0.55], 1.05);
  makeSakura(8.0, 7.8, 1.0, 1.0, [-0.8, -0.5], 0.95);

  /* ------------------------------------------------------------ wind chime */
  const bellMat = S.toon(0x9fb8f4, {
    transparent: true, opacity: 0.5, side: T.DoubleSide,
    emissive: 0x4a5cc0, emissiveIntensity: 0.25
  });
  const paperTex = S.tex('tanzaku', 128, 256, (g, w, h) => {
    g.fillStyle = '#eef3fa'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,175,220,.55)';
    g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12);
    g.strokeStyle = 'rgba(120,150,205,.65)'; g.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(20, 50 + i * 34); g.lineTo(108, 46 + i * 34); g.stroke();
    }
    g.fillStyle = 'rgba(150,120,170,.5)';
    g.beginPath(); g.arc(64, 205, 16, 0, 6.29); g.fill();
  });
  const paperMat = S.toon(0xffffff, { map: paperTex, side: T.DoubleSide, emissive: 0x30384a, emissiveIntensity: 0.2 });

  function windChime(ax, ay, az, cordLen) {
    // 支点固定在树冠枝条上，绳子、玻璃铃、纸签整串绕支点摆动，绳子自然连着树
    const pivot = new T.Group();
    pivot.position.set(ax, ay, az);
    world.add(pivot);

    const knot = new T.Mesh(new T.SphereGeometry(0.024, 6, 5), metalDark);
    pivot.add(knot);

    // suspension cord from the branch down to the bell
    const w = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, cordLen, 4), metalDark);
    w.position.y = -cordLen / 2;
    pivot.add(w);

    const bell = new T.Group();
    bell.position.y = -cordLen;
    pivot.add(bell);
    const dome = new T.Mesh(new T.SphereGeometry(0.17, 16, 10, 0, 6.283, 0, Math.PI / 2), bellMat);
    dome.rotation.x = Math.PI;
    dome.position.y = -0.16;
    dome.castShadow = false;
    bell.add(dome);
    const rim = new T.Mesh(new T.TorusGeometry(0.17, 0.012, 6, 20), S.toon(0xb7c8ff, { transparent: true, opacity: 0.6 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.16;
    bell.add(rim);
    const knob = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), S.toon(0x8fa4ee));
    knob.position.y = 0.02;
    bell.add(knob);
    const clapper = new T.Mesh(new T.SphereGeometry(0.045, 8, 6), S.toon(0xd9e4ff, { emissive: 0x405070, emissiveIntensity: 0.3 }));
    clapper.position.y = -0.34;
    bell.add(clapper);

    // tanzaku paper strip
    const strip = new T.Group();
    strip.position.y = -0.36;
    bell.add(strip);
    const str = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.22, 4), metalDark);
    str.position.y = -0.11;
    strip.add(str);
    const paper = new T.Mesh(new T.PlaneGeometry(0.19, 0.46), paperMat);
    paper.position.y = -0.45;
    strip.add(paper);
    const paper2 = paper.clone();
    paper2.rotation.y = Math.PI / 2;
    strip.add(paper2);

    P.chimes.push({ pivot: pivot, bell: bell, strip: strip, phase: R(0, 6.28), speed: R(0.85, 1.25) });
    return pivot;
  }
  windChime(-4.65, 5.15, 9.02, 0.95);
  windChime(-9.25, 5.2, 8.66, 1.0);
  windChime(-6.7, 4.85, 10.35, 0.8);
  windChime(10.2, 5.15, 8.62, 0.95);
  windChime(5.6, 5.2, 8.26, 1.0);

  /* --------------------------------------------------------------- the van */
  const vanMat = S.toon(0xe8b23c);
  const vanCream = S.toon(0xf1e8d6);
  const vanGlass = S.toon(0xbfe2ea, {
    transparent: true, opacity: 0.26, side: T.DoubleSide,
    depthWrite: false, emissive: 0x304a55, emissiveIntensity: 0.25
  });
  const tireMat = S.toon(0x26272c);
  const seatMat = S.toon(0xb08868);
  const interiorMat = S.toon(0xd8cbb8);

  const van = new T.Group();
  van.position.set(6.5, 0, -7.55);
  van.rotation.y = 0.03;
  world.add(van);
  P.van = van;

  // chassis + floor
  box(van, 3.34, 0.18, 1.5, metalDark, 0, 0.55, 0);
  box(van, 3.24, 0.1, 1.52, interiorMat, 0, 0.68, 0, false);
  // lower body
  box(van, 3.36, 0.52, 1.58, vanMat, 0, 0.94, 0);
  box(van, 3.3, 0.12, 1.6, vanCream, 0, 0.7, 0);
  // roof
  box(van, 3.3, 0.14, 1.56, vanCream, 0, 1.86, 0);
  box(van, 3.2, 0.06, 1.46, vanMat, 0, 1.78, 0, false);
  // pillars
  [[-1.6, 0.72], [-1.6, -0.72], [1.58, 0.72], [1.58, -0.72], [0.1, 0.75], [0.1, -0.75], [-0.86, 0.75], [-0.86, -0.75]].forEach(([x, z]) => {
    box(van, 0.1, 0.62, 0.09, vanMat, x, 1.44, z);
  });
  // front / rear panels above the lower body
  box(van, 0.08, 0.12, 1.5, vanMat, 1.61, 1.25, 0, false);
  box(van, 0.08, 0.12, 1.5, vanMat, -1.61, 1.25, 0, false);
  // windshield + windows
  const windshield = new T.Mesh(new T.PlaneGeometry(1.36, 0.5), vanGlass);
  windshield.rotation.y = Math.PI / 2;
  windshield.position.set(1.63, 1.48, 0);
  van.add(windshield);
  const rearWin = windshield.clone();
  rearWin.position.x = -1.63;
  van.add(rearWin);
  [1, -1].forEach(s => {
    const w1 = new T.Mesh(new T.PlaneGeometry(1.02, 0.48), vanGlass);
    w1.rotation.y = s > 0 ? 0 : Math.PI;
    w1.position.set(0.85, 1.48, s * 0.79);
    van.add(w1);
    const w2 = new T.Mesh(new T.PlaneGeometry(0.62, 0.48), vanGlass);
    w2.rotation.y = s > 0 ? 0 : Math.PI;
    w2.position.set(-0.38, 1.48, s * 0.79);
    van.add(w2);
  });

  // interior: dashboard, wheel, seats, rails
  box(van, 0.3, 0.22, 1.4, interiorMat, 1.36, 1.08, 0, false);
  const wheelSteer = new T.Mesh(new T.TorusGeometry(0.15, 0.022, 6, 18), metalDark);
  wheelSteer.rotation.y = Math.PI / 2;
  wheelSteer.rotation.x = -0.22;
  wheelSteer.position.set(1.12, 1.24, -0.4);
  van.add(wheelSteer);
  cyl(van, 0.02, 0.02, 0.16, 6, metalDark, 1.2, 1.18, -0.4);

  function seat(x, w, backX, hasHead) {
    box(van, w, 0.16, 1.16, seatMat, x, 0.96, 0, false);
    box(van, 0.12, 0.44, 1.16, seatMat, backX, 1.18, 0, false);
    if (hasHead) {
      [0.42, -0.42].forEach(z => {
        box(van, 0.12, 0.16, 0.28, seatMat, backX - 0.02, 1.46, z, false);
      });
    }
  }
  seat(0.35, 0.7, 0.02, true);
  seat(-0.72, 0.66, -1.04, true);
  // ceiling light
  box(van, 1.7, 0.045, 0.09, S.toon(0xfff1d6, { emissive: 0xffd9a0, emissiveIntensity: 0.8 }), -0.1, 1.745, 0, false);
  // door handles + mirrors
  box(van, 0.24, 0.045, 0.03, chrome, 0.55, 1.22, 0.8, false);
  box(van, 0.24, 0.045, 0.03, chrome, 0.55, 1.22, -0.8, false);
  [[1.5, 1], [1.5, -1]].forEach(([x, s]) => {
    box(van, 0.05, 0.16, 0.14, vanMat, x, 1.55, s * 0.92, false);
    const mir = new T.Mesh(new T.CircleGeometry(0.075, 10), chrome);
    mir.rotation.y = Math.PI / 2;
    mir.position.set(x, 1.55, s * 1.0);
    van.add(mir);
  });
  // bumpers
  box(van, 0.16, 0.16, 1.62, chrome, 1.74, 0.72, 0);
  box(van, 0.16, 0.16, 1.62, chrome, -1.74, 0.72, 0);
  // headlights
  const headMat = S.toon(0xfdf0cf, { emissive: 0xffcf88, emissiveIntensity: 1.2 });
  const glowTexWarm = S.tex('glowWarm', 128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,236,190,1)');
    grd.addColorStop(0.3, 'rgba(255,205,130,.6)');
    grd.addColorStop(0.65, 'rgba(255,180,90,.18)');
    grd.addColorStop(1, 'rgba(255,160,60,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  S.lampGlowTex = glowTexWarm;
  const headGlows = [];
  [0.55, -0.55].forEach(z => {
    const hl = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.06, 14), headMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(1.72, 1.02, z);
    van.add(hl);
    const gl = new T.Sprite(new T.SpriteMaterial({
      map: glowTexWarm, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0
    }));
    gl.scale.setScalar(1.5);
    gl.position.set(1.85, 1.02, z);
    van.add(gl);
    headGlows.push(gl);
  });
  P.vanHeads = headGlows;
  // tail lights
  const tailMat = S.toon(0x7d2222, { emissive: 0xff3a2a, emissiveIntensity: 0.5 });
  [0.58, -0.58].forEach(z => box(van, 0.05, 0.16, 0.2, tailMat, -1.76, 1.0, z, false));
  // plate
  const plateTex = S.tex('vanPlate', 256, 128, (g, w, h) => {
    g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a6b45'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#2f4a38'; g.font = '700 44px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.fillText('さくら', 96, 74);
    g.font = '700 34px monospace'; g.fillText('51-2', 192, 72);
  });
  const vplate = new T.Mesh(new T.PlaneGeometry(0.42, 0.21), S.toon(0xffffff, { map: plateTex }));
  vplate.rotation.y = Math.PI / 2;
  vplate.position.set(1.83, 0.8, 0);
  van.add(vplate);

  // wheels
  const wheelGeo = new T.CylinderGeometry(0.33, 0.33, 0.2, 16);
  const hubGeo = new T.CylinderGeometry(0.16, 0.16, 0.21, 12);
  [[1.05, 1], [1.05, -1], [-1.05, 1], [-1.05, -1]].forEach(([x, s]) => {
    const t = new T.Mesh(wheelGeo, tireMat);
    t.rotation.x = Math.PI / 2;
    t.position.set(x, 0.33, s * 0.76);
    t.castShadow = true;
    van.add(t);
    const hub = new T.Mesh(hubGeo, chrome);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, 0.33, s * 0.775);
    van.add(hub);
  });
  // roof rack
  [0.62, -0.62].forEach(z => box(van, 3.0, 0.05, 0.06, chrome, 0, 2.0, z));
  [-1.2, 0, 1.2].forEach(x => box(van, 0.06, 0.05, 1.34, chrome, x, 2.02, 0));
  S.outline(van, 0.0012);

  // warm light pool on the wet road
  const pool = new T.Mesh(new T.CircleGeometry(1.5, 22),
    new T.MeshBasicMaterial({ map: glowTexWarm, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(2.3, 0.035, -7.55);
  pool.scale.set(1.5, 0.75, 1);
  world.add(pool);
  P.vanPool = pool;

  /* ----------------------------------------------------------------- bench */
  const bench = new T.Group();
  [-0.72, 0.72].forEach(x => {
    box(bench, 0.08, 0.42, 0.52, metalDark, x, 0.21, 0);
    box(bench, 0.08, 0.5, 0.08, metalDark, x, 0.62, -0.22);
  });
  for (let i = 0; i < 3; i++) box(bench, 1.78, 0.055, 0.12, woodMat, 0, 0.43, -0.16 + i * 0.16);
  for (let i = 0; i < 2; i++) box(bench, 1.78, 0.11, 0.05, woodMat, 0, 0.62 + i * 0.16, -0.26);
  bench.position.set(-6.3, 0, -4.52);
  bench.rotation.y = Math.PI;
  world.add(bench);
  S.outline(bench, 0.0013);

  /* ----------------------------------------------------------- street lamps */
  function streetLamp(x, z, dir) {
    const g = new T.Group();
    const pole = cyl(g, 0.055, 0.075, 3.5, 10, S.toon(0x5f6670), 0, 1.75, 0);
    S.outline(pole, 0.0013);
    const arm = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 1.1, 8), S.toon(0x5f6670));
    arm.rotation.z = Math.PI / 2;
    arm.rotation.y = 0;
    arm.position.set(dir * 0.55, 3.45, 0);
    g.add(arm);
    const head = new T.Mesh(new T.BoxGeometry(0.5, 0.14, 0.28), S.toon(0x4c525b));
    head.position.set(dir * 1.05, 3.4, 0);
    g.add(head);
    const lensMat = S.toon(0xfff0cd, { emissive: 0xffc978, emissiveIntensity: 0.0 });
    const lens = new T.Mesh(new T.BoxGeometry(0.36, 0.05, 0.2), lensMat);
    lens.position.set(dir * 1.05, 3.31, 0);
    g.add(lens);
    const glow = new T.Sprite(new T.SpriteMaterial({
      map: glowTexWarm, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0
    }));
    glow.scale.setScalar(2.4);
    glow.position.set(dir * 1.05, 3.22, 0);
    g.add(glow);
    g.position.set(x, 0, z);
    world.add(g);
    P.lamps.push({ lensMat: lensMat, glow: glow });
    S.glowSprites = S.glowSprites || [];
    return g;
  }
  streetLamp(-9.7, -4.35, -1);
  streetLamp(5.85, -4.35, -1);
  streetLamp(14.6, 12.4, -1);

  /* --------------------------------------------------- utility poles + wires */
  const wireMat = S.toon(0x2e323b);
  const poleMat = S.toon(0xa7a196);
  const poleXs = [-14.4, -3.6, 10.8];
  const poleZ = -4.35;
  const wireGroups = [];
  poleXs.forEach((x, idx) => {
    const g = new T.Group();
    g.position.set(x, 0, poleZ);
    const p = cyl(g, 0.11, 0.16, 6.7, 12, poleMat, 0, 3.35, 0);
    S.outline(p, 0.0013);
    // crossarm
    const arm = box(g, 0.1, 0.1, 1.9, S.toon(0x77726a), 0, 6.35, 0);
    [-0.7, 0, 0.7].forEach(z => {
      const ins = new T.Mesh(new T.CylinderGeometry(0.05, 0.07, 0.16, 8), S.toon(0xd8d3c6));
      ins.position.set(0, 6.51, z);
      g.add(ins);
    });
    // second lower arm
    box(g, 0.08, 0.08, 1.3, S.toon(0x77726a), 0, 5.55, 0.1);
    [-0.45, 0.45].forEach(z => {
      const ins = new T.Mesh(new T.CylinderGeometry(0.045, 0.06, 0.14, 8), S.toon(0xd8d3c6));
      ins.position.set(0, 5.68, z + 0.1);
      g.add(ins);
    });
    // transformer + plate on the last pole
    if (idx === 2) {
      const tr = cyl(g, 0.27, 0.27, 0.8, 12, S.toon(0x8d9199), 0.42, 5.1, 0.0);
      S.outline(tr, 0.0012);
      box(g, 0.16, 0.3, 0.16, metalDark, 0.42, 5.55, 0.0);
    }
    // service cable stub
    const stub = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(0.1, 5.0, 0.1),
      new T.Vector3(0.55, 3.0, 0.2),
      new T.Vector3(0.5, 0.4, 0.4)
    ]), 16, 0.016, 4, false), wireMat);
    g.add(stub);
    world.add(g);
  });

  const wireGroup = new T.Group();
  world.add(wireGroup);
  S.wireGroup = wireGroup;
  function spanWire(x1, x2, zOff, y, sag, r) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = S.lerp(x1, x2, t);
      const y2 = y - Math.sin(t * Math.PI) * sag;
      pts.push(new T.Vector3(x, y2, poleZ + zOff));
    }
    const curve = new T.CatmullRomCurve3(pts);
    const m = new T.Mesh(new T.TubeGeometry(curve, 24, r || 0.018, 4, false), wireMat);
    m.castShadow = true;
    wireGroup.add(m);
  }
  for (let i = 0; i < poleXs.length - 1; i++) {
    const a = poleXs[i], b = poleXs[i + 1];
    [-0.7, 0, 0.7].forEach(zOff => spanWire(a, b, zOff, 6.55, 0.55));
    [-0.45, 0.45].forEach(zOff => spanWire(a, b, zOff + 0.1, 5.74, 0.42, 0.015));
  }
  // wires running off the base edge
  spanWire(-16.9, -14.4, -0.4, 6.5, 0.2);
  spanWire(10.8, 17.2, 0.3, 6.45, 0.3);

  /* ---------------------------------------------------------- traffic signal */
  const sigGroup = new T.Group();
  sigGroup.position.set(-2.95, 0, -4.28);
  const sigPole = cyl(sigGroup, 0.06, 0.085, 3.5, 10, metalGray, 0, 1.75, 0);
  S.outline(sigPole, 0.0013);
  const sigArm = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.8, 8), metalGray);
  sigArm.rotation.z = Math.PI / 2;
  sigArm.position.set(0.4, 3.4, 0);
  sigGroup.add(sigArm);
  const sigHead = box(sigGroup, 0.3, 0.92, 0.34, S.toon(0x3c4048), 0.8, 3.05, 0);
  const sigLenses = [];
  const sigCols = [0xff4b3a, 0xffc94a, 0x46d6a0];
  for (let i = 0; i < 3; i++) {
    const mat = new T.MeshBasicMaterial({ color: sigCols[i] });
    const lens = new T.Mesh(new T.CircleGeometry(0.1, 14), mat);
    lens.rotation.y = Math.PI / 2;
    lens.position.set(0.97, 3.38 - i * 0.28, 0);
    sigGroup.add(lens);
    const halo = new T.Sprite(new T.SpriteMaterial({
      map: glowTexWarm, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.2, color: sigCols[i]
    }));
    halo.scale.setScalar(0.55);
    halo.position.set(1.02, 3.38 - i * 0.28, 0);
    sigGroup.add(halo);
    sigLenses.push({ mat: mat, halo: halo });
  }
  // pedestrian signal on the same pole
  const ped = box(sigGroup, 0.22, 0.5, 0.2, S.toon(0x3c4048), 0, 2.45, 0.14);
  const pedRedMat = new T.MeshBasicMaterial({ color: 0xff5a44 });
  const pedGreenMat = new T.MeshBasicMaterial({ color: 0x4ce0a8 });
  const pedR = new T.Mesh(new T.CircleGeometry(0.07, 12), pedRedMat);
  pedR.position.set(0, 2.58, 0.25); sigGroup.add(pedR);
  const pedG = new T.Mesh(new T.CircleGeometry(0.07, 12), pedGreenMat);
  pedG.position.set(0, 2.35, 0.25); sigGroup.add(pedG);
  world.add(sigGroup);
  P.signal = { lenses: sigLenses, pedR: pedR, pedG: pedG, pedMats: [pedRedMat, pedGreenMat] };

  /* ---------------------------------------------------------- convex mirror */
  const mirror = new T.Group();
  mirror.position.set(2.95, 0, -4.22);
  const mp = cyl(mirror, 0.05, 0.06, 2.9, 8, S.toon(0xd07a32), 0, 1.45, 0);
  const mArm = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.5, 8), S.toon(0xd07a32));
  mArm.rotation.z = 1.05;
  mArm.position.set(-0.18, 2.72, 0);
  mirror.add(mArm);
  const rim = new T.Mesh(new T.TorusGeometry(0.36, 0.05, 8, 24), S.toon(0xe07f2e));
  rim.position.set(-0.4, 2.86, 0);
  mirror.add(rim);
  const glassTex = S.tex('mirrorGlass', 256, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#cfe2e8'); grd.addColorStop(0.45, '#9fb9c6');
    grd.addColorStop(0.55, '#87a3b2'); grd.addColorStop(1, '#5c7784');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath(); g.ellipse(80, 70, 54, 26, -0.5, 0, 6.29); g.fill();
    g.fillStyle = 'rgba(60,90,80,.35)';
    g.beginPath(); g.ellipse(150, 190, 80, 30, 0.2, 0, 6.29); g.fill();
  });
  const mGlass = new T.Mesh(new T.CircleGeometry(0.33, 24), S.toon(0xffffff, { map: glassTex, emissive: 0x2a3740, emissiveIntensity: 0.4 }));
  mGlass.position.set(-0.4, 2.86, 0.02);
  mirror.add(mGlass);
  world.add(mirror);

  /* ------------------------------------------------------------ graffiti wall */
  const gw = new T.Group();
  const graffitiMat = S.toon(0xffffff, { map: S.graffitiTex });
  const wallSide = S.toon(0xa39d92);
  const wallBox = new T.Mesh(new T.BoxGeometry(6.6, 1.5, 0.42), [
    wallSide, wallSide, wallSide, wallSide, graffitiMat, wallSide
  ]);
  wallBox.position.set(0, 0.75, 0);
  wallBox.castShadow = true; wallBox.receiveShadow = true;
  gw.add(wallBox);
  S.outline(wallBox, 0.0014);
  const wcap = box(gw, 6.8, 0.12, 0.56, S.toon(0x8b857a), 0, 1.56, 0);
  // moss along the base
  for (let i = 0; i < 26; i++) {
    const m = new T.Mesh(new T.IcosahedronGeometry(R(0.06, 0.14), 0), S.toon(0x5e7d4e));
    m.position.set(R(-3.2, 3.2), R(0.04, 0.2), 0.22);
    gw.add(m);
  }
  // 涂鸦挡墙移到场地西侧边界，与铁丝网围栏连成一段围墙，让出滨海公路与人行道
  gw.position.set(-16.55, 0, 13.4);
  gw.rotation.y = Math.PI / 2;
  world.add(gw);

  // small pieces of rebar sticking out of the top
  for (let i = 0; i < 4; i++) {
    const rb = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, R(0.2, 0.4), 4), S.toon(0x7a6a58));
    rb.position.set(R(-2.8, 2.8), 1.7, R(-0.1, 0.1));
    gw.add(rb);
  }

  /* ------------------------------------------------------------ chain fence */
  const fenceGroup = new T.Group();
  const fenceMat = S.toon(0xffffff, { map: S.chainTex, transparent: true, alphaTest: 0.35, side: T.DoubleSide });
  const fence = new T.Mesh(new T.PlaneGeometry(11, 1.6), fenceMat);
  fence.position.set(0, 0.8, 0);
  fence.rotation.y = Math.PI / 2;
  fenceGroup.add(fence);
  for (let i = 0; i <= 5; i++) {
    const p = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 1.75, 8), metalGray);
    p.position.set(0, 0.87, -5.5 + i * 2.2);
    p.castShadow = true;
    fenceGroup.add(p);
  }
  const rail = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 11, 8), metalGray);
  rail.rotation.x = Math.PI / 2;
  rail.position.set(0, 1.68, 0);
  fenceGroup.add(rail);
  fenceGroup.position.set(-16.45, 0, 4.2);
  world.add(fenceGroup);

  // a second run along the rear edge, 与西侧围栏、涂鸦墙接成一段
  const fence2 = fenceGroup.clone();
  fence2.position.set(-10.75, 0, 16.55);
  fence2.rotation.y = -Math.PI / 2;
  world.add(fence2);

  /* --------------------------------------------------------------- bus stop? */
  const parkSignTex = S.tex('parkSign', 512, 192, (g, w, h) => {
    g.fillStyle = '#2f6f8f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#eaf3f5'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#eaf3f5';
    g.font = '700 74px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('海浜公園', w / 2, 78);
    g.font = '500 30px "Yu Gothic UI","Meiryo",sans-serif';
    g.fillText('SEASIDE PARK  300m', w / 2, 144);
  });
  const ps = new T.Group();
  const psp = cyl(ps, 0.04, 0.045, 2.4, 8, metalGray, 0, 1.2, 0);
  const face = new T.Mesh(new T.PlaneGeometry(1.5, 0.56),
    S.toon(0xffffff, { map: parkSignTex, emissive: 0x1b2c34, emissiveIntensity: 0.25 }));
  face.position.set(0, 2.28, 0.03);
  ps.add(face);
  const back = box(ps, 1.56, 0.62, 0.06, S.toon(0x9aa0a6), 0, 2.28, 0);
  ps.position.set(11.6, 0, -4.28);
  ps.rotation.y = -0.25;
  world.add(ps);

  /* --------------------------------------------------------- bushes & grass */
  const bushMats = [S.toon(0x4f7050), S.toon(0x60835b), S.toon(0x42603f)];
  const bushGeo = new T.IcosahedronGeometry(1, 1);
  const bushSpots = [
    [-14.6, 9.8, 1.15], [-14.2, 13.6, 0.9], [15.0, 3.0, 1.0], [14.2, 9.8, 1.25],
    [-15.3, -2.4, 0.85], [12.6, 14.2, 0.95], [-10.9, 15.5, 1.1], [3.2, 14.6, 0.8],
    [-3.8, 13.2, 0.75], [10.6, -2.6, 0.9], [-13.2, 3.4, 0.8], [15.2, 15.2, 1.0]
  ];
  bushSpots.forEach(([x, z, s]) => {
    const g = new T.Group();
    const n = 4 + Math.floor(R(0, 3));
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(bushGeo, S.pick(bushMats));
      m.position.set(R(-0.55, 0.55) * s, R(0.15, 0.55) * s, R(-0.55, 0.55) * s);
      const sc = R(0.35, 0.62) * s;
      m.scale.set(sc * R(1, 1.4), sc * R(0.7, 1.1), sc * R(1, 1.4));
      m.rotation.set(R(0, 3), R(0, 3), R(0, 3));
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    g.position.set(x, 0, z);
    world.add(g);
    S.outline(g, 0.0012);
  });

  const bladeGeo = new T.ConeGeometry(0.035, 0.34, 4);
  const bladeMats = [S.toon(0x6c8b58), S.toon(0x82a067), S.toon(0x577a4c)];
  const blades = bladeMats.map(m => {
    const im = new T.InstancedMesh(bladeGeo, m, 180);
    im.count = 0; im.castShadow = true; im.receiveShadow = true;
    world.add(im); return im;
  });
  let bi = [0, 0, 0];
  for (let i = 0; i < 420; i++) {
    let x, z;
    const pick = S.rnd();
    if (pick < 0.35) { x = R(-16.4, -2.6); z = R(9.5, 16.4); }
    else if (pick < 0.65) { x = R(2.6, 16.4); z = R(-3.4, 8.0); }
    else if (pick < 0.85) { x = R(-16.4, -2.4); z = R(-3.4, 8.0); }
    else { x = R(2.4, 16.2); z = R(9.5, 16.4); }
    // avoid the track corridor
    const lx = x * Math.cos(-L.TRACK_ANG) - (z - L.TRACK_Z) * Math.sin(-L.TRACK_ANG);
    const lz = x * Math.sin(-L.TRACK_ANG) + (z - L.TRACK_Z) * Math.cos(-L.TRACK_ANG);
    if (Math.abs(lz) < 3.6 && Math.abs(lx) < 17) continue;
    const gi = S.RI(0, 2);
    if (bi[gi] >= 180) continue;
    dummy.position.set(x, 0.17, z);
    dummy.rotation.set(R(-0.2, 0.2), R(0, 6.28), R(-0.2, 0.2));
    dummy.scale.set(R(0.7, 1.3), R(0.7, 1.6), R(0.7, 1.3));
    dummy.updateMatrix();
    blades[gi].setMatrixAt(bi[gi]++, dummy.matrix);
  }
  blades.forEach((m, i) => { m.count = bi[i]; m.instanceMatrix.needsUpdate = true; });

  // small flowers
  const flowerGeo = new T.SphereGeometry(0.055, 6, 5);
  const flowerMats = [S.toon(0xf4e7c8), S.toon(0xf0c3d2), S.toon(0xfff3d0)];
  const flowers = new T.InstancedMesh(flowerGeo, flowerMats[0], 90);
  flowers.count = 0;
  for (let i = 0; i < 90; i++) {
    const x = R(-16, 16), z = R(-3.4, 16.2);
    if (Math.abs(x) < 2.6) continue;
    dummy.position.set(x, R(0.2, 0.34), z);
    dummy.scale.setScalar(R(0.7, 1.3));
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    flowers.setMatrixAt(flowers.count++, dummy.matrix);
  }
  world.add(flowers);

  /* --------------------------------------------------------- fallen petals */
  const petalGeo = new T.CircleGeometry(0.062, 5);
  petalGeo.rotateX(-Math.PI / 2);
  const petalMats = [S.toon(0xeba9c1), S.toon(0xdb8aa9), S.toon(0xf7c3d6)];
  const petalMeshes = petalMats.map(m => {
    const im = new T.InstancedMesh(petalGeo, m, 190);
    im.count = 0;
    world.add(im); return im;
  });
  const pc = [0, 0, 0];
  const petalSpots = [];
  for (let i = 0; i < 470; i++) {
    let x, z;
    const r = S.rnd();
    if (r < 0.52) {
      const t = S.rnd() < 0.5;
      const cx = t ? -7.6 : 8.0, cz = t ? 8.2 : 7.8;
      const a = R(0, 6.283), d = Math.sqrt(S.rnd()) * 5.0;
      x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d * 0.85;
    } else if (r < 0.86) {
      x = R(-1.75, 1.75); z = R(-1.0, 16.2);
    } else {
      x = R(-8, 8); z = R(-4.4, 7.4);
    }
    const gi = S.RI(0, 2);
    if (pc[gi] >= 190) continue;
    dummy.position.set(x, 0.03 + (Math.abs(x) < 3.2 && z > -1 && z < 6.4 ? 0.42 : 0), z);
    dummy.rotation.set(0, R(0, 6.28), 0);
    dummy.scale.set(R(0.75, 1.25), 1, R(0.75, 1.25));
    dummy.updateMatrix();
    petalMeshes[gi].setMatrixAt(pc[gi]++, dummy.matrix);
    petalSpots.push([x, z]);
  }
  petalMeshes.forEach((m, i) => { m.count = pc[i]; m.instanceMatrix.needsUpdate = true; });
  P.petalSpots = petalSpots;

  /* -------------------------------------------------------- shoreline extras */
  // sea-wall guard rail
  const railGroup = new T.Group();
  const railMetal = S.toon(0x9aa4a8, { emissive: 0x1c2226, emissiveIntensity: 0.2 });
  for (let x = -16.8; x <= 16.8; x += 2.4) {
    const p = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 1.05, 8), railMetal);
    p.position.set(x, 1.24, -9.98);
    p.castShadow = true;
    railGroup.add(p);
  }
  [0.95, 1.35, 1.72].forEach(h => {
    const r = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 33.7, 8), railMetal);
    r.rotation.z = Math.PI / 2;
    r.position.set(0, h, -9.98);
    r.castShadow = true;
    railGroup.add(r);
  });
  world.add(railGroup);

  // tetrapods
  function tetrapod(x, z, y, s) {
    const g = new T.Group();
    const mat = S.toon(0x8d8c85);
    const legGeo = new T.CylinderGeometry(0.12, 0.16, 1.0, 6);
    const dirs = [
      [1, 0.7, 0], [-1, 0.7, 0], [0, -0.5, 1], [0, -0.5, -1]
    ];
    dirs.forEach(([dx, dy, dz]) => {
      const d = new T.Vector3(dx, dy, dz).normalize();
      const m = new T.Mesh(legGeo, mat);
      m.position.copy(d).multiplyScalar(0.45);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    });
    g.position.set(x, y, z);
    g.rotation.y = R(0, 3);
    g.scale.setScalar(s);
    world.add(g);
  }
  tetrapod(-13.2, -10.75, -0.35, 1.0);
  tetrapod(-12.0, -11.45, -0.55, 0.85);
  tetrapod(14.6, -10.7, -0.3, 0.95);

  // shore rocks
  const shoreRock = S.toon(0x6f6d66);
  for (let i = 0; i < 10; i++) {
    const r = new T.Mesh(new T.IcosahedronGeometry(R(0.18, 0.42), 0), shoreRock);
    r.position.set(R(-16, 16), -0.42 + R(-0.1, 0.08), R(-10.85, -10.3));
    r.rotation.set(R(0, 3), R(0, 3), R(0, 3));
    r.castShadow = true;
    world.add(r);
  }

  // gulls? no — keep it quiet.
})();
