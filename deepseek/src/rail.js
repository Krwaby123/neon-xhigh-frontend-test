/* =========================================================================
   rail: ballast, sleepers, rails, crossing deck, alarms, gates, walls
   ========================================================================= */
(function () {
  const T = THREE;
  const S = window.SCENE;
  const world = S.world;
  const L = S.LAYOUT;
  const R = S.R;

  const track = new T.Group();
  track.position.set(0, 0, L.TRACK_Z);
  track.rotation.y = L.TRACK_ANG;
  world.add(track);
  S.track = track;

  /* --------------------------------------------------------------- ballast */
  const sh = new T.Shape();
  sh.moveTo(-3.0, 0.0);
  sh.lineTo(-2.3, 0.30);
  sh.lineTo(2.3, 0.30);
  sh.lineTo(3.0, 0.0);
  sh.lineTo(-3.0, 0.0);
  const ballastGeo = new T.ExtrudeGeometry(sh, { depth: 35.6, bevelEnabled: false, steps: 1 });
  ballastGeo.rotateY(Math.PI / 2);
  ballastGeo.translate(-17.8, 0, 0);
  const ballast = new T.Mesh(ballastGeo, S.toon(0x8f8b83));
  ballast.castShadow = true; ballast.receiveShadow = true;
  track.add(ballast);

  // ballast stones — four tonal groups
  const stoneGeo = new T.IcosahedronGeometry(1, 0);
  const stoneMats = [0x9a958c, 0x7f7b74, 0xb0aa9f, 0x6d6a66].map(c => S.toon(c));
  const STONE_N = 720;
  const stoneMeshes = stoneMats.map(m => {
    const im = new T.InstancedMesh(stoneGeo, m, Math.ceil(STONE_N / 4));
    im.count = 0; im.castShadow = true; im.receiveShadow = true;
    track.add(im);
    return im;
  });
  const dmy = new T.Object3D();
  let counters = [0, 0, 0, 0];
  for (let i = 0; i < STONE_N; i++) {
    const x = R(-17.7, 17.7);
    const side = S.rnd();
    let z;
    if (side < 0.5) {
      z = (S.rnd() < 0.5 ? -1 : 1) * R(1.35, 2.95);
    } else {
      z = R(-1.3, 1.3);
    }
    const y = 0.30 + R(-0.02, 0.09) - Math.max(0, Math.abs(z) - 2.3) * 0.22;
    const s = R(0.055, 0.13);
    dmy.position.set(x, y, z);
    dmy.rotation.set(R(0, 6.28), R(0, 6.28), R(0, 6.28));
    dmy.scale.set(s * R(0.8, 1.5), s * R(0.55, 0.9), s * R(0.8, 1.4));
    dmy.updateMatrix();
    const g = i % 4;
    stoneMeshes[g].setMatrixAt(counters[g]++, dmy.matrix);
  }
  stoneMeshes.forEach((m, i) => { m.count = counters[i]; m.instanceMatrix.needsUpdate = true; });

  /* -------------------------------------------------------------- sleepers */
  const sleeperMat = [
    S.toon(0x5b4232, { map: S.woodTex }),
    S.toon(0x6b5140, { map: S.woodTex }),
    S.toon(0x4d3a2f, { map: S.woodTex })
  ];
  const sleeperGeo = new T.BoxGeometry(0.36, 0.14, 2.55);
  const sleeperMeshes = sleeperMat.map(m => {
    const im = new T.InstancedMesh(sleeperGeo, m, 20);
    im.count = 0; im.castShadow = true; im.receiveShadow = true;
    track.add(im); return im;
  });
  let sci = [0, 0, 0];
  const sleeperXs = [];
  for (let x = -17.6; x <= 17.6; x += 0.72) {
    sleeperXs.push(x);
    const idx = S.RI(0, 2);
    dmy.position.set(x, 0.37, 0);
    dmy.rotation.set(0, R(-0.012, 0.012), 0);
    dmy.scale.set(1, 1, 1);
    dmy.updateMatrix();
    sleeperMeshes[idx].setMatrixAt(sci[idx]++, dmy.matrix);
  }
  sleeperMeshes.forEach((m, i) => { m.count = sci[i]; m.instanceMatrix.needsUpdate = true; });

  /* ----------------------------------------------------------------- rails */
  const railProfile = new T.Shape();
  const RP = [
    [-0.075, 0], [0.075, 0], [0.075, 0.032], [0.028, 0.06], [0.028, 0.118],
    [0.072, 0.146], [0.072, 0.178], [-0.072, 0.178], [-0.072, 0.146],
    [-0.028, 0.118], [-0.028, 0.06], [-0.075, 0.032]
  ];
  railProfile.moveTo(RP[0][0], RP[0][1]);
  for (let i = 1; i < RP.length; i++) railProfile.lineTo(RP[i][0], RP[i][1]);
  railProfile.closePath();
  const railGeo = new T.ExtrudeGeometry(railProfile, { depth: 35.7, bevelEnabled: false, steps: 1 });
  railGeo.rotateY(Math.PI / 2);
  railGeo.translate(-17.85, 0, 0);

  const railMat = S.toon(0x7b818c);
  const railShine = S.toon(0xa9b3bf, { emissive: 0x2e3640, emissiveIntensity: 0.55 });
  [-0.75, 0.75].forEach(z => {
    const r = new T.Mesh(railGeo, railMat);
    r.position.set(0, 0.44, z);
    r.castShadow = true; r.receiveShadow = true;
    track.add(r);
    S.outline(r, 0.0011);
    const top = new T.Mesh(new T.BoxGeometry(35.7, 0.016, 0.105), railShine);
    top.position.set(0, 0.44 + 0.178, z);
    track.add(top);
  });

  // tie plates / fasteners
  const plateGeo = new T.BoxGeometry(0.17, 0.035, 0.15);
  const plateMat = S.toon(0x5a5751);
  const plates = new T.InstancedMesh(plateGeo, plateMat, sleeperXs.length * 4);
  let pi = 0;
  sleeperXs.forEach(x => {
    [-0.75, 0.75].forEach(z => {
      [-0.15, 0.15].forEach(off => {
        dmy.position.set(x + off, 0.455, z);
        dmy.rotation.set(0, 0, 0);
        dmy.scale.set(1, 1, 1);
        dmy.updateMatrix();
        plates.setMatrixAt(pi++, dmy.matrix);
      });
    });
  });
  plates.count = pi;
  plates.castShadow = true; plates.receiveShadow = true;
  track.add(plates);

  /* --------------------------------------------------------- crossing deck */
  const deckTex = S.tex('deck', 256, 256, (g, w, h) => {
    g.fillStyle = '#8b867f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = R(-16, 16);
      g.fillStyle = `rgba(${132 + v},${127 + v},${120 + v},.5)`;
      g.fillRect(R(0, w), R(0, h), R(1, 4), R(1, 4));
    }
    for (let y = 0; y < h; y += 42) {
      g.fillStyle = 'rgba(58,55,51,.45)';
      g.fillRect(0, y, w, 3);
      g.fillStyle = 'rgba(176,171,164,.30)';
      g.fillRect(0, y + 3, w, 2);
    }
  }, 1, 3);
  const deckMat = S.toon(0xffffff, { map: deckTex });
  // 道口铺面板：与石板路同向，钢轨铺在板面上
  const deck = new T.Mesh(new T.BoxGeometry(3.9, 0.11, 5.2), deckMat);
  deck.position.set(0, 0.465, 2.6);
  deck.receiveShadow = true; deck.castShadow = true;
  world.add(deck);
  // 橡胶收边
  [-1.93, 1.93].forEach(x => {
    const e = new T.Mesh(new T.BoxGeometry(0.08, 0.10, 5.2), S.toon(0x3b3a39));
    e.position.set(x, 0.515, 2.6);
    world.add(e);
  });
  // 两侧上坡引道，使路面与铺面板齐平
  const rampA = new T.Mesh(new T.BoxGeometry(3.9, 0.1, 1.65), deckMat);
  rampA.rotation.x = -0.303;
  rampA.position.set(0, 0.27, -0.8);
  rampA.receiveShadow = true;
  world.add(rampA);
  const rampB = rampA.clone();
  rampB.rotation.x = 0.303;
  rampB.position.set(0, 0.27, 6.0);
  world.add(rampB);

  /* --------------------------------------------------------------- helpers */
  const darkMetal = S.toon(0x3b3f47);
  const yellow = S.toon(0xe9c034);
  const black = S.toon(0x272a31);

  function stripedPole(height, radius, segH, offset) {
    const g = new T.Group();
    const n = Math.ceil(height / segH);
    for (let i = 0; i < n; i++) {
      const h = Math.min(segH, height - i * segH);
      const seg = new T.Mesh(new T.CylinderGeometry(radius, radius, h, 12), (i % 2 === 0) ? yellow : black);
      seg.position.y = (offset || 0) + i * segH + h / 2;
      seg.castShadow = true; seg.receiveShadow = true;
      g.add(seg);
    }
    return g;
  }

  const glowTexRed = S.tex('glowRed', 128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,120,100,1)');
    grd.addColorStop(0.25, 'rgba(255,60,50,.75)');
    grd.addColorStop(0.6, 'rgba(255,40,40,.22)');
    grd.addColorStop(1, 'rgba(255,30,30,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });

  function makeLamp(lensMat, glowScale) {
    const g = new T.Group();
    const back = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.05, 16), darkMetal);
    back.rotation.x = Math.PI / 2;
    g.add(back);
    const hood = new T.Mesh(new T.CylinderGeometry(0.205, 0.16, 0.16, 16, 1, true),
      S.toon(0x26282e, { side: T.DoubleSide }));
    hood.rotation.x = Math.PI / 2;
    hood.position.z = 0.10;
    g.add(hood);
    const lens = new T.Mesh(new T.CircleGeometry(0.135, 18), lensMat);
    lens.position.z = 0.115;
    g.add(lens);
    const glow = new T.Sprite(new T.SpriteMaterial({
      map: glowTexRed, transparent: true, depthWrite: false,
      blending: T.AdditiveBlending, opacity: 0
    }));
    glow.scale.setScalar(glowScale || 1.1);
    glow.position.z = 0.24;
    g.add(glow);
    g.userData.glow = glow;
    return g;
  }
  const lensMatA = S.toon(0x6a1c22, { emissive: 0xff2a22, emissiveIntensity: 0 });
  const lensMatB = S.toon(0x6a1c22, { emissive: 0xff2a22, emissiveIntensity: 0 });
  S.lensMats = [lensMatA, lensMatB];
  S.glowSprites = [[], []];

  function crossbuck(scale) {
    const g = new T.Group();
    for (let i = 0; i < 2; i++) {
      const blade = new T.Mesh(new T.BoxGeometry(1.5 * scale, 0.17 * scale, 0.06), yellow);
      blade.rotation.z = (i === 0 ? 1 : -1) * Math.PI / 4;
      blade.castShadow = true;
      g.add(blade);
      for (let k = -1; k <= 1; k++) {
        const st = new T.Mesh(new T.BoxGeometry(0.2 * scale, 0.17 * scale, 0.065), black);
        st.position.x = k * 0.34 * scale;
        st.rotation.z = 0;
        blade.add(st);
      }
      S.outline(blade, 0.0016);
    }
    return g;
  }

  const signMat = S.toon(0xffffff, { map: S.signCross, emissive: 0x222222, emissiveIntensity: 0.15 });

  // 列车方向指示器
  const dirIndTex = S.tex('dirInd', 256, 88, (g, w, h) => {
    g.fillStyle = '#1f242b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#454c57'; g.lineWidth = 5;
    g.strokeRect(3, 3, w - 6, h - 6);
    const arrow = (dir, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(128 + dir * 86, 44);
      g.lineTo(128 + dir * 38, 18);
      g.lineTo(128 + dir * 38, 33);
      g.lineTo(128 + dir * 6, 33);
      g.lineTo(128 + dir * 6, 55);
      g.lineTo(128 + dir * 38, 55);
      g.lineTo(128 + dir * 38, 70);
      g.closePath(); g.fill();
    };
    arrow(-1, '#ffc35c');
    arrow(1, '#4a4436');
  });
  const dirIndMat = S.toon(0xffffff, { map: dirIndTex, emissive: 0xb8781a, emissiveIntensity: 0.3 });

  function warningMachine() {
    const g = new T.Group();
    const base = new T.Mesh(new T.BoxGeometry(0.78, 0.2, 0.78), S.toon(0x9d998f));
    base.position.y = 0.1; base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    // lower striped section
    const lower = stripedPole(1.0, 0.085, 0.166, 0.2);
    g.add(lower);
    // upper pole
    const pole = new T.Mesh(new T.CylinderGeometry(0.072, 0.078, 1.75, 12), S.toon(0x6d737d));
    pole.position.y = 1.2 + 0.875 - 0.02;
    pole.castShadow = true;
    g.add(pole);
    S.outline(pole, 0.0014);

    // lamps
    const lamps = new T.Group();
    lamps.position.y = 2.16;
    [-0.28, 0.28].forEach((x, i) => {
      const holder = new T.Mesh(new T.BoxGeometry(0.52, 0.08, 0.1), darkMetal);
      holder.position.set(x, 0, -0.02);
      lamps.add(holder);
      const lamp = makeLamp(i === 0 ? lensMatA : lensMatB, 1.25);
      lamp.position.set(x, 0, 0.07);
      lamps.add(lamp);
      S.glowSprites[i === 0 ? 0 : 1].push(lamp.userData.glow);
    });
    g.add(lamps);

    // speaker horn
    const horn = new T.Mesh(new T.CylinderGeometry(0.13, 0.05, 0.2, 14), black);
    horn.rotation.x = Math.PI / 2;
    horn.position.set(0, 1.86, 0.08);
    g.add(horn);

    // crossing sign
    const plate = new T.Mesh(new T.PlaneGeometry(0.62, 0.39), signMat);
    plate.position.set(0, 1.58, 0.082);
    g.add(plate);
    const plateBack = new T.Mesh(new T.BoxGeometry(0.66, 0.43, 0.05), darkMetal);
    plateBack.position.set(0, 1.58, 0.05);
    g.add(plateBack);

    // crossbuck
    const cb = crossbuck(0.92);
    cb.position.set(0, 2.68, 0.02);
    g.add(cb);

    // cable gland at base
    const gland = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.3, 8), black);
    gland.rotation.z = Math.PI / 2;
    gland.position.set(0.18, 0.25, 0.18);
    g.add(gland);

    // direction indicator
    const diBack = new T.Mesh(new T.BoxGeometry(0.6, 0.23, 0.05), darkMetal);
    diBack.position.set(0, 0.95, 0.052);
    g.add(diBack);
    const di = new T.Mesh(new T.PlaneGeometry(0.56, 0.19), dirIndMat);
    di.position.set(0, 0.95, 0.079);
    g.add(di);

    return g;
  }

  const mA = warningMachine();
  mA.position.set(-2.62, 0, 5.85);
  world.add(mA);
  const mB = warningMachine();
  mB.position.set(2.62, 0, -0.85);
  mB.rotation.y = Math.PI;
  world.add(mB);

  /* ----------------------------------------------------------------- gates */
  function makeGate(dir) {
    const g = new T.Group();
    const base = new T.Mesh(new T.BoxGeometry(0.62, 0.22, 0.62), S.toon(0x9d998f));
    base.position.y = 0.11; base.castShadow = true; base.receiveShadow = true;
    g.add(base);

    const post = stripedPole(1.22, 0.115, 0.174, 0.22);
    g.add(post);
    const postTop = new T.Mesh(new T.CylinderGeometry(0.125, 0.125, 0.08, 12), black);
    postTop.position.y = 1.48; g.add(postTop);

    const head = new T.Mesh(new T.BoxGeometry(0.34, 0.3, 0.3), darkMetal);
    head.position.y = 1.32; head.castShadow = true;
    g.add(head);

    // crossbuck on gate post
    const cb = crossbuck(0.62);
    cb.position.set(0, 1.92, 0.0);
    g.add(cb);

    // emergency button
    const eb = new T.Mesh(new T.BoxGeometry(0.15, 0.2, 0.1), S.toon(0xe1d8c2));
    eb.position.set(0.09, 1.0, 0.15);
    g.add(eb);

    // arm
    const arm = new T.Group();
    arm.position.set(0, 1.31, 0.16);
    const segs = 10, segLen = 0.44;
    for (let i = 0; i < segs; i++) {
      const isY = i % 2 === 0;
      const seg = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, segLen, 10), isY ? yellow : black);
      seg.rotation.z = Math.PI / 2;
      seg.position.x = dir * (0.22 + segLen * (i + 0.5));
      seg.castShadow = true;
      arm.add(seg);
      if (i === 2 || i === 5 || i === 8) {
        const ring = new T.Mesh(new T.CylinderGeometry(0.056, 0.056, 0.07, 10),
          S.toon(0xf2f0ea, { emissive: 0x555555, emissiveIntensity: 0.35 }));
        ring.rotation.z = Math.PI / 2;
        ring.position.x = dir * (0.22 + segLen * (i + 0.5));
        arm.add(ring);
      }
    }
    const tip = new T.Mesh(new T.SphereGeometry(0.075, 12, 8), S.toon(0x7a1b1b, { emissive: 0xff2a1a, emissiveIntensity: 0.0 }));
    tip.position.x = dir * (0.22 + segLen * segs + 0.02);
    arm.add(tip);
    S.gateTips = S.gateTips || [];
    S.gateTips.push(tip);

    const tipGlow = new T.Sprite(new T.SpriteMaterial({
      map: glowTexRed, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0
    }));
    tipGlow.scale.setScalar(0.7);
    tipGlow.position.copy(tip.position);
    arm.add(tipGlow);
    S.gateGlows = S.gateGlows || [];
    S.gateGlows.push(tipGlow);

    const cw = new T.Mesh(new T.BoxGeometry(0.26, 0.19, 0.19), darkMetal);
    cw.position.x = -dir * 0.28;
    cw.position.y = -0.02;
    arm.add(cw);

    g.add(arm);
    g.userData.arm = arm;
    g.userData.dir = dir;
    g.userData.angle = 0;
    S.outline(g, 0.0015);
    return g;
  }

  const gateA = makeGate(-1);
  gateA.position.set(2.62, 0, 5.85);
  world.add(gateA);

  const gateB = makeGate(1);
  gateB.position.set(-2.62, 0, -0.85);
  world.add(gateB);

  S.gates = [gateA, gateB];

  /* ------------------------------------------------------------ stone walls */
  const wallTex = S.tex('stonewall', 256, 128, (g, w, h) => {
    g.fillStyle = '#7a766d'; g.fillRect(0, 0, w, h);
    const rows = 4, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -24;
      while (x < w) {
        const bw = R(34, 62);
        const v = R(-18, 18);
        g.fillStyle = `rgb(${148 + v},${143 + v},${132 + v})`;
        rr(g, x + 2, r * rh + 2, bw - 4, rh - 4, 4);
        g.fill();
        g.strokeStyle = 'rgba(70,66,60,.55)'; g.lineWidth = 2; g.stroke();
        x += bw;
      }
    }
  }, 4, 1);
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  const wallMat = S.toon(0xffffff, { map: wallTex });
  const wallCapMat = S.toon(0xa8a396);
  [-3.2, 3.2].forEach(z => {
    [-1, 1].forEach(sgn => {
      const len = 13.4;
      const cx = sgn * (3.5 + len / 2);
      const w = new T.Mesh(new T.BoxGeometry(len, 0.56, 0.34), wallMat);
      w.position.set(cx, 0.28, z);
      w.castShadow = true; w.receiveShadow = true;
      track.add(w);
      S.outline(w, 0.0012);
      const cap = new T.Mesh(new T.BoxGeometry(len + 0.06, 0.08, 0.44), wallCapMat);
      cap.position.set(cx, 0.6, z);
      cap.castShadow = true;
      track.add(cap);
    });
  });

  /* --------------------------------------------------------- signal cabinet */
  const cabTex = S.tex('plateCab', 256, 256, (g, w, h) => {
    g.fillStyle = '#c9c3b4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f333c';
    g.font = '700 30px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center';
    g.fillText('踏切制御盤', w / 2, 52);
    g.strokeStyle = '#3a3f49'; g.lineWidth = 3; g.strokeRect(16, 16, w - 32, h - 32);
    g.beginPath(); g.moveTo(16, 90); g.lineTo(w - 16, 90); g.stroke();
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(60,64,70,.55)';
      g.fillRect(30, 118 + i * 18, 196, 5);
    }
    g.fillStyle = '#bf4a3c';
    g.beginPath(); g.arc(226, 44, 8, 0, 6.29); g.fill();
  });
  const cabinet = new T.Group();
  const cbase = new T.Mesh(new T.BoxGeometry(1.2, 0.18, 0.82), S.toon(0x8f8b82));
  cbase.position.y = 0.09; cbase.castShadow = true; cbase.receiveShadow = true;
  cabinet.add(cbase);
  const cbody = new T.Mesh(new T.BoxGeometry(1.05, 1.32, 0.66), S.toon(0xffffff, { map: cabTex }));
  cbody.position.y = 0.84; cbody.castShadow = true; cbody.receiveShadow = true;
  cabinet.add(cbody);
  S.outline(cbody, 0.0016);
  const croof = new T.Mesh(new T.BoxGeometry(1.16, 0.09, 0.76), S.toon(0x9d998f));
  croof.position.y = 1.54; croof.castShadow = true;
  cabinet.add(croof);
  cabinet.position.set(4.75, 0, 8.9);
  cabinet.rotation.y = -0.22;
  world.add(cabinet);

  // ground conduit from cabinet toward the crossing
  const conduitMat = S.toon(0x4a4d54);
  const conduitPts = [
    new T.Vector3(4.35, 0.12, 8.7),
    new T.Vector3(3.2, 0.1, 7.2),
    new T.Vector3(2.7, 0.1, 5.9)
  ];
  const conduit = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(conduitPts), 20, 0.055, 6, false), conduitMat);
  conduit.castShadow = true;
  world.add(conduit);

  /* ---------------------------------------------------- pedestrian guardrail */
  function guardrail(x, z0, z1) {
    const g = new T.Group();
    const len = z1 - z0;
    const n = Math.max(2, Math.round(len / 1.5) + 1);
    for (let i = 0; i < n; i++) {
      const post = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.95, 8), yellow);
      post.position.set(x, 0.48, z0 + (len * i) / (n - 1));
      post.castShadow = true;
      g.add(post);
      const cap = new T.Mesh(new T.SphereGeometry(0.055, 8, 6), black);
      cap.position.set(x, 0.96, z0 + (len * i) / (n - 1));
      g.add(cap);
    }
    [0.42, 0.8].forEach(y => {
      const bar = new T.Mesh(new T.BoxGeometry(0.06, 0.06, len), black);
      bar.position.set(x, y, (z0 + z1) / 2);
      bar.castShadow = true;
      g.add(bar);
      const stripe = new T.Mesh(new T.BoxGeometry(0.065, 0.062, len), yellow);
      stripe.position.set(x, y, (z0 + z1) / 2);
      stripe.scale.z = 0.34;
      stripe.visible = false;
      g.add(stripe);
    });
    world.add(g);
    return g;
  }
  guardrail(-2.08, 6.35, 9.85);
  guardrail(2.08, 6.35, 9.85);
  guardrail(-2.08, -3.55, -1.3);
  guardrail(2.08, -3.55, -1.3);

  /* ---------------------------------------------------------------- signs */
  function signPost(tex, w, h, x, z, ry, poleH) {
    const g = new T.Group();
    const pole = new T.Mesh(new T.CylinderGeometry(0.035, 0.04, poleH || 1.9, 8), S.toon(0x8b8f96));
    pole.position.y = (poleH || 1.9) / 2;
    pole.castShadow = true;
    g.add(pole);
    const face = new T.Mesh(new T.PlaneGeometry(w, h),
      S.toon(0xffffff, { map: tex, emissive: 0x1a1a1a, emissiveIntensity: 0.12, alphaTest: 0.5 }));
    face.position.set(0, (poleH || 1.9) - h / 2 - 0.05, 0.025);
    g.add(face);
    const back = new T.Mesh(new T.BoxGeometry(w, h, 0.03), S.toon(0x8d9096));
    back.position.set(0, (poleH || 1.9) - h / 2 - 0.05, 0.008);
    g.add(back);
    g.position.set(x, 0, z);
    g.rotation.y = ry || 0;
    world.add(g);
    return g;
  }
  signPost(S.signStop, 0.6, 0.6, 2.55, 10.3, 0, 1.75);
  signPost(S.signSpeed, 0.56, 0.56, -14.7, -4.25, Math.PI * 0.5, 1.8);
  signPost(S.signCross, 0.8, 0.5, -3.55, 6.45, 0, 1.5);
})();
