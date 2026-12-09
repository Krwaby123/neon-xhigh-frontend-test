/* =========================================================================
   life: train, rain, petals, motion score & render loop
   ========================================================================= */
(function () {
  const T = THREE;
  const S = window.SCENE;
  const world = S.world;
  const L = S.LAYOUT;
  const R = S.R;
  const clamp = S.clamp, smooth = S.smooth, lerp = S.lerp;

  /* ------------------------------------------------------------------ train */
  const cream = S.toon(0xe9dcbd);
  const creamDark = S.toon(0xd2c4a6);
  const mint = S.toon(0x76a99c);
  const roofMat = S.toon(0xb5b2ab);
  const trainDark = S.toon(0x35373d);
  const glassMat = S.toon(0xa9ccd4, {
    transparent: true, opacity: 0.16, side: T.DoubleSide,
    depthWrite: false, emissive: 0x2c434b, emissiveIntensity: 0.12
  });
  const innerWall = S.toon(0xd6ccb7);
  const seatMat2 = S.toon(0x6c8d7e);
  const floorMat = S.toon(0x4d5b5a);

  const trainGroup = new T.Group();
  const wheels = [];
  const destTex = S.tex('dest', 512, 160, (g, w, h) => {
    g.fillStyle = '#181a1e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd98a';
    g.font = '700 70px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('各停  海浜', w / 2, h / 2 + 2);
  });
  const numTex = S.tex('carNum', 128, 64, (g, w, h) => {
    g.fillStyle = '#f2ecdf'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#38403f'; g.font = '700 40px monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('キハ 102', w / 2, h / 2);
  });

  function makeCar(withCab) {
    const car = new T.Group();
    const CL = 6.2, CW = 2.14;

    // underframe + bogies
    const frame = new T.Mesh(new T.BoxGeometry(CL, 0.3, CW * 0.86), trainDark);
    frame.position.y = 0.72; car.add(frame);
    [-2.0, 2.0].forEach(x => {
      const bg = new T.Mesh(new T.BoxGeometry(1.5, 0.32, 1.75), trainDark);
      bg.position.set(x, 0.5, 0); car.add(bg);
      [-0.55, 0.55].forEach(dx => {
        [-0.86, 0.86].forEach(z => {
          const w = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.12, 14), S.toon(0x2a2c30));
          w.rotation.x = Math.PI / 2;
          w.position.set(x + dx, 0.34, z);
          car.add(w);
          wheels.push(w);
          const hub = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.13, 10), creamDark);
          hub.rotation.x = Math.PI / 2;
          hub.position.set(x + dx, 0.34, z);
          car.add(hub);
        });
      });
    });

    // floor
    const floor = new T.Mesh(new T.BoxGeometry(CL - 0.1, 0.1, CW - 0.12), floorMat);
    floor.position.y = 0.9; car.add(floor);

    // lower body
    const lower = new T.Mesh(new T.BoxGeometry(CL, 0.88, CW), cream);
    lower.position.y = 1.39; lower.castShadow = true; lower.receiveShadow = true;
    car.add(lower);
    S.outline(lower, 0.0014);

    // mint stripe
    const stripe = new T.Mesh(new T.BoxGeometry(CL + 0.02, 0.14, CW + 0.03), mint);
    stripe.position.y = 1.06; car.add(stripe);

    // roof
    const roof = new T.Mesh(new T.BoxGeometry(CL, 0.22, CW), cream);
    roof.position.y = 2.73; roof.castShadow = true;
    car.add(roof);
    const roof2 = new T.Mesh(new T.BoxGeometry(CL - 0.08, 0.18, CW - 0.24), roofMat);
    roof2.position.y = 2.9; roof2.castShadow = true;
    car.add(roof2);
    const roof3 = new T.Mesh(new T.BoxGeometry(CL - 0.4, 0.08, CW - 0.7), roofMat);
    roof3.position.y = 3.0;
    car.add(roof3);
    // roof vents
    [-1.6, 1.6].forEach(x => {
      const v = new T.Mesh(new T.BoxGeometry(0.6, 0.12, 0.5), S.toon(0x9d9a93));
      v.position.set(x, 3.06, 0); car.add(v);
    });

    // window pillars + glass
    const pillarXs = [-3.05, -1.95, -0.85, 0.25, 1.35, 2.45, 3.05];
    pillarXs.forEach(x => {
      [-1, 1].forEach(s => {
        const p = new T.Mesh(new T.BoxGeometry(0.19, 1.02, 0.06), cream);
        p.position.set(x, 2.14, s * (CW / 2));
        car.add(p);
      });
    });
    // window band glass between pillars
    for (let i = 0; i < pillarXs.length - 1; i++) {
      const a = pillarXs[i], b = pillarXs[i + 1];
      const w = (b - a) - 0.19;
      if (w < 0.2) continue;
      [-1, 1].forEach(s => {
        const gl = new T.Mesh(new T.PlaneGeometry(w, 0.96), glassMat);
        gl.rotation.y = s > 0 ? 0 : Math.PI;
        gl.position.set((a + b) / 2, 2.14, s * (CW / 2 + 0.005));
        car.add(gl);
      });
    }
    // cream letter strip above windows
    const strip = new T.Mesh(new T.BoxGeometry(CL, 0.16, CW + 0.01), cream);
    strip.position.y = 2.62; car.add(strip);

    // door markings (slightly recessed colour blocks)
    [-2.4, 2.4].forEach(x => {
      [-1, 1].forEach(s => {
        const d = new T.Mesh(new T.BoxGeometry(1.2, 0.82, 0.02), creamDark);
        d.position.set(x, 1.42, s * (CW / 2 + 0.012));
        car.add(d);
        const dw = new T.Mesh(new T.PlaneGeometry(0.95, 0.72), glassMat);
        dw.rotation.y = s > 0 ? 0 : Math.PI;
        dw.position.set(x, 2.12, s * (CW / 2 + 0.02));
        car.add(dw);
      });
    });

    // interior — long benches
    [-1, 1].forEach(s => {
      const bench = new T.Mesh(new T.BoxGeometry(CL - 1.3, 0.14, 0.52), seatMat2);
      bench.position.set(0, 1.34, s * 0.72);
      car.add(bench);
      const back = new T.Mesh(new T.BoxGeometry(CL - 1.3, 0.52, 0.12), seatMat2);
      back.position.set(0, 1.6, s * 0.95);
      car.add(back);
      const base = new T.Mesh(new T.BoxGeometry(CL - 1.3, 0.26, 0.12), trainDark);
      base.position.set(0, 1.14, s * 0.9);
      car.add(base);
    });
    // interior partition walls (ends)
    [-CL / 2 + 0.09, CL / 2 - 0.09].forEach(x => {
      const wall = new T.Mesh(new T.BoxGeometry(0.1, 1.75, CW - 0.1), innerWall);
      wall.position.set(x, 1.85, 0);
      car.add(wall);
    });
    // handrails & straps
    [-2.6, -1.0, 0.6, 2.2].forEach(x => {
      const pole = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 1.75, 6), S.toon(0xcfc7b4));
      pole.position.set(x, 1.86, 0);
      car.add(pole);
    });
    [-0.42, 0.42].forEach(z => {
      const rail = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, CL - 0.8, 6), S.toon(0xcfc7b4));
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 2.5, z);
      car.add(rail);
    });
    for (let x = -2.7; x <= 2.7; x += 0.55) {
      [-0.42, 0.42].forEach(z => {
        const strap = new T.Mesh(new T.TorusGeometry(0.055, 0.012, 4, 10), S.toon(0xe9dfc6));
        strap.position.set(x, 2.36, z);
        strap.rotation.y = Math.PI / 2;
        car.add(strap);
      });
    }
    // ceiling lights
    [-0.5, 0.5].forEach(z => {
      const cl = new T.Mesh(new T.BoxGeometry(CL - 1.6, 0.04, 0.12),
        S.toon(0xf3e8d0, { emissive: 0xffe8b8, emissiveIntensity: 0.42 }));
      cl.position.set(0, 2.6, z);
      car.add(cl);
    });

    if (withCab) {
      // cab partition
      const part = new T.Mesh(new T.BoxGeometry(0.08, 1.75, CW - 0.14), innerWall);
      part.position.set(1.5, 1.85, 0);
      car.add(part);
      const door = new T.Mesh(new T.BoxGeometry(0.12, 1.4, 0.62), creamDark);
      door.position.set(1.52, 1.6, 0.42);
      car.add(door);
      // console + seat + wheel
      const cons = new T.Mesh(new T.BoxGeometry(0.42, 0.62, 1.1), trainDark);
      cons.position.set(2.72, 1.25, 0);
      car.add(cons);
      const desk = new T.Mesh(new T.BoxGeometry(0.3, 0.08, 1.2), S.toon(0x4e5158));
      desk.position.set(2.62, 1.58, 0);
      car.add(desk);
      const drvSeat = new T.Mesh(new T.BoxGeometry(0.5, 0.14, 0.5), seatMat2);
      drvSeat.position.set(2.02, 1.4, -0.38);
      car.add(drvSeat);
      const drvBack = new T.Mesh(new T.BoxGeometry(0.14, 0.55, 0.5), seatMat2);
      drvBack.position.set(1.78, 1.6, -0.38);
      car.add(drvBack);
      const wheelSteer = new T.Mesh(new T.TorusGeometry(0.14, 0.026, 6, 16), trainDark);
      wheelSteer.position.set(2.48, 1.72, -0.38);
      wheelSteer.rotation.y = Math.PI / 2;
      wheelSteer.rotation.x = -0.5;
      car.add(wheelSteer);
      // cab front window
      const cw = new T.Mesh(new T.PlaneGeometry(1.7, 0.9), glassMat);
      cw.rotation.y = Math.PI / 2;
      cw.position.set(CL / 2 + 0.005, 2.2, 0);
      car.add(cw);
    }

    // front / rear faces
    [-1, 1].forEach(s => {
      const face = new T.Mesh(new T.BoxGeometry(0.14, 0.95, CW), cream);
      face.position.set(s * (CL / 2 + 0.02), 1.4, 0);
      car.add(face);
      const fw = new T.Mesh(new T.PlaneGeometry(CW - 0.24, 0.86), glassMat);
      fw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      fw.position.set(s * (CL / 2 + 0.1), 2.18, 0);
      car.add(fw);
      // skirt
      const skirt = new T.Mesh(new T.BoxGeometry(0.3, 0.36, CW * 0.9), trainDark);
      skirt.position.set(s * (CL / 2 - 0.05), 0.6, 0);
      car.add(skirt);
      const coupler = new T.Mesh(new T.BoxGeometry(0.26, 0.16, 0.22), trainDark);
      coupler.position.set(s * (CL / 2 + 0.16), 0.62, 0);
      car.add(coupler);
    });

    // head / tail lights
    const headMatT = S.toon(0xfff6dd, { emissive: 0xffe3a4, emissiveIntensity: 1.0 });
    const tailMatT = S.toon(0x7a1f1f, { emissive: 0xff3a26, emissiveIntensity: 0.7 });
    [-0.66, 0.66].forEach(z => {
      const hl = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.06, 12), headMatT);
      hl.rotation.z = Math.PI / 2;
      hl.position.set(CL / 2 + 0.11, 1.08, z);
      car.add(hl);
      const gl = new T.Sprite(new T.SpriteMaterial({
        map: S.lampGlowTex || null, transparent: true, depthWrite: false,
        blending: T.AdditiveBlending, opacity: 0.9, color: 0xffe0a0
      }));
      gl.scale.setScalar(1.2);
      gl.position.set(CL / 2 + 0.3, 1.08, z);
      car.add(gl);
      const tl = new T.Mesh(new T.BoxGeometry(0.05, 0.14, 0.22), tailMatT);
      tl.position.set(-CL / 2 - 0.1, 1.08, z);
      car.add(tl);
    });

    // destination board
    const dest = new T.Mesh(new T.PlaneGeometry(1.5, 0.42), S.toon(0xffffff, {
      map: destTex, emissive: 0xffcf80, emissiveIntensity: 0.6
    }));
    dest.rotation.y = Math.PI / 2;
    dest.position.set(CL / 2 + 0.12, 2.62, 0);
    car.add(dest);

    // car number
    const num = new T.Mesh(new T.PlaneGeometry(0.5, 0.25), S.toon(0xffffff, { map: numTex }));
    num.rotation.y = Math.PI / 2;
    num.position.set(CL / 2 + 0.105, 1.62, -0.72);
    car.add(num);

    car.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return car;
  }

  const carFront = makeCar(true);
  carFront.position.x = 3.2;
  const carRear = makeCar(false);
  carRear.position.x = -3.2;
  trainGroup.add(carFront, carRear);
  trainGroup.position.set(-40, 0.6, 0);
  S.track.add(trainGroup);
  S.train = trainGroup;

  // 沙盘剖切：列车驶到底座左右边界时沿 x=±17 被干净切断，而不是整体凭空闪现
  const trainClipPlanes = [
    new T.Plane(new T.Vector3(-1, 0, 0), 16.98),
    new T.Plane(new T.Vector3(1, 0, 0), 16.98)
  ];
  trainGroup.traverse(o => {
    if (!o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(m => {
      if (!m || m.isSpriteMaterial) return;
      m.clippingPlanes = trainClipPlanes;
      m.clipping = true;
    });
  });

  // 精灵（车头灯辉光）不支持裁剪，改为按世界坐标手动开关，避免灯飘在底座外
  const trainSprites = [];
  trainGroup.traverse(o => { if (o.isSprite) trainSprites.push(o); });
  S.trainSprites = trainSprites;

  // warm interior spill sprite
  const spill = new T.Sprite(new T.SpriteMaterial({
    map: null, color: 0xffe4b0, transparent: true, opacity: 0.0,
    blending: T.AdditiveBlending, depthWrite: false
  }));
  carFront.add(spill);

  /* --------------------------------------------------------------- the rain */
  const RAIN_N = 1250;
  const rainGeo = new T.BufferGeometry();
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainSpeed = new Float32Array(RAIN_N);
  const rainX = new Float32Array(RAIN_N);
  const rainY = new Float32Array(RAIN_N);
  const rainZ = new Float32Array(RAIN_N);
  for (let i = 0; i < RAIN_N; i++) {
    rainX[i] = R(-19, 19);
    rainY[i] = R(0, 17);
    rainZ[i] = R(-19, 19);
    rainSpeed[i] = R(16, 27);
  }
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  const rainMat = new T.LineBasicMaterial({
    color: 0xd2e5f2, transparent: true, opacity: 0.34, depthWrite: false
  });
  const rain = new T.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  world.add(rain);

  function updateRain(dt) {
    const slant = 1.35;
    for (let i = 0; i < RAIN_N; i++) {
      rainY[i] -= rainSpeed[i] * dt;
      rainX[i] += slant * dt * 3.2;
      if (rainY[i] < -1.5) {
        rainY[i] = R(13, 18);
        rainX[i] = R(-19, 19);
        rainZ[i] = R(-19, 19);
      }
      if (rainX[i] > 19) rainX[i] -= 38;
      const l = 0.55;
      const o = i * 6;
      rainPos[o] = rainX[i];
      rainPos[o + 1] = rainY[i];
      rainPos[o + 2] = rainZ[i];
      rainPos[o + 3] = rainX[i] - slant * 0.16;
      rainPos[o + 4] = rainY[i] + l;
      rainPos[o + 5] = rainZ[i];
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  /* --------------------------------------------------------- falling petals */
  const fPetalGeo = new T.CircleGeometry(0.075, 5);
  fPetalGeo.rotateX(-Math.PI / 2);
  const fPetalMats = [S.toon(0xf4b6ce), S.toon(0xe694b4), S.toon(0xfdd0e2)];
  const fPetalCounts = [130, 110, 90];
  const fMeshes = [];
  const fState = [];
  fPetalMats.forEach((mat, gi) => {
    const im = new T.InstancedMesh(fPetalGeo, mat, fPetalCounts[gi]);
    im.frustumCulled = false;
    im.castShadow = false;
    world.add(im);
    fMeshes.push(im);
    for (let i = 0; i < fPetalCounts[gi]; i++) {
      fState.push({
        mesh: gi, idx: i,
        x: 0, y: 0, z: 0, vy: 0, phase: 0, spin: 0, angle: 0, lift: 0
      });
    }
  });
  fState.forEach((p, i) => {
    resetPetal(p, true);
    Object.defineProperty(p, 'i', { value: i });
  });
  function resetPetal(p, initial) {
    const zone = S.rnd();
    if (zone < 0.45) {
      const t = S.rnd() < 0.5;
      p.x = (t ? -7.6 : 8.0) + R(-4.2, 4.2);
      p.z = (t ? 8.2 : 7.8) + R(-4.2, 4.2);
    } else if (zone < 0.75) {
      p.x = R(-3.2, 3.2); p.z = R(-2, 15);
    } else {
      p.x = R(-14, 14); p.z = R(-4, 15);
    }
    p.y = initial ? R(0.5, 11) : R(9, 12.5);
    p.vy = R(-0.42, -0.18);
    p.phase = R(0, 6.28);
    p.spin = R(-1.6, 1.6);
    p.angle = R(0, 6.28);
    p.lift = 0;
  }
  const fDummy = new T.Object3D();
  function updatePetals(dt, t) {
    const trainX = S.train.position.x;
    const trainWX = trainX * Math.cos(L.TRACK_ANG);
    const trainWZ = L.TRACK_Z - trainX * Math.sin(L.TRACK_ANG);
    const moving = Math.abs(S.trainSpeed) > 1;
    for (let k = 0; k < fState.length; k++) {
      const p = fState[k];
      p.angle += p.spin * dt;
      p.phase += dt * 1.4;
      let vx = 0.28 + Math.sin(t * 0.7 + p.phase) * 0.32;
      let vz = 0.16 + Math.cos(t * 0.5 + p.phase) * 0.2;
      if (p.lift > 0) {
        p.lift -= dt;
        p.vy += 1.6 * dt;
        vx += Math.sin(p.phase * 2.3) * 1.4;
        vz += Math.cos(p.phase * 1.7) * 1.1;
      }
      // train draft
      if (moving) {
        const dx = p.x - trainWX, dz = p.z - trainWZ;
        if (Math.abs(dx) < 5.5 && Math.abs(dz) < 3.4 && p.y < 3.6) {
          p.lift = Math.max(p.lift, 0.9);
          p.vy += 2.4 * dt;
          vz += (dz > 0 ? 1 : -1) * dt * 2.2;
        }
      }
      p.vy += (-0.4 - p.vy) * dt * 0.8;
      p.x += vx * dt;
      p.y += p.vy * dt;
      p.z += vz * dt;
      if (p.x > 18) p.x = -18;
      if (p.x < -18) p.x = 18;
      if (p.z > 18) p.z = -18;
      if (p.z < -18) p.z = 18;
      if (p.y < 0.04 || p.y > 13) resetPetal(p, false);
      fDummy.position.set(p.x, p.y, p.z);
      fDummy.rotation.set(-Math.PI / 2 + Math.sin(p.phase) * 0.6, p.angle, Math.cos(p.phase * 0.8) * 0.5);
      fDummy.scale.setScalar(1);
      fDummy.updateMatrix();
      fMeshes[p.mesh].setMatrixAt(p.idx, fDummy.matrix);
    }
    fMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
  }

  /* --------------------------------------------------------------- motion */
  const CYCLE = 27;
  S.trainSpeed = 0;

  function gateClosed(p) {
    if (p < 0.4) return 0;
    if (p < 1.9) return smooth(0.4, 1.9, p);
    if (p < 11.6) return 1;
    if (p < 13.3) return 1 - smooth(11.6, 13.3, p);
    return 0;
  }

  function updateMotion(dt, t) {
    const p = t % CYCLE;

    // gates
    const cl = gateClosed(p);
    S.gates.forEach(g => {
      g.userData.angle = cl;
      // cl=1 为关闭：栏杆水平；cl=0 为开放：栏杆抬起
      g.userData.arm.rotation.z = g.userData.dir * (1 - cl) * 1.34;
    });

    // warning lamps
    const active = (p > 0.3 && p < 13.4) || (p > 19.5 && p < 21.8);
    const rate = (p > 19.5 && p < 21.8) ? 0.68 : 1.18;
    const phase = Math.floor(t * rate * 2) % 2;
    const lampA = active && phase === 0;
    const lampB = active && phase === 1;
    S.lensMats[0].emissiveIntensity = lampA ? 3.6 : 0;
    S.lensMats[1].emissiveIntensity = lampB ? 3.6 : 0;
    S.glowSprites[0].forEach(g => { g.material.opacity = lampA ? 0.85 : 0; });
    S.glowSprites[1].forEach(g => { g.material.opacity = lampB ? 0.85 : 0; });
    // gate tip lamps
    if (S.gateGlows) {
      const tipOn = cl > 0.02 ? (lampA ? 1 : 0.4) : 0;
      S.gateGlows.forEach(g => { g.material.opacity = tipOn * 0.75; });
      if (S.gateTips) S.gateTips.forEach(tp => { tp.material.emissiveIntensity = tipOn * 2.4; });
    }

    // train
    const tStart = 3.2, tEnd = 10.5;
    if (p > tStart && p < tEnd) {
      const k = (p - tStart) / (tEnd - tStart);
      S.train.position.x = lerp(-26, 26, k);
      S.train.visible = true;
      S.trainSpeed = (26 + 26) / (tEnd - tStart);
    } else {
      S.train.position.x = -60;
      S.train.visible = false;
      S.trainSpeed = 0;
    }
    // 车头灯辉光精灵不参与裁剪，单独按世界坐标在底座边界处关掉
    if (S.train.visible) {
      const tmp = S._sv || (S._sv = new T.Vector3());
      S.trainSprites.forEach(sp => {
        sp.getWorldPosition(tmp);
        sp.visible = Math.abs(tmp.x) < 16.9;
      });
    }
    wheels.forEach(w => { w.rotation.y -= S.trainSpeed * dt * 0.9; });

    // trees & chimes
    S.props.trees.forEach(tr => {
      tr.canopy.rotation.z = Math.sin(t * 0.62 + tr.phase) * 0.013;
      tr.canopy.rotation.x = Math.cos(t * 0.47 + tr.phase * 1.7) * 0.010;
      tr.canopy.position.y = (tr.baseY || 2.85) + Math.sin(t * 0.8 + tr.phase) * 0.02;
    });
    S.props.chimes.forEach(c => {
      c.pivot.rotation.z = Math.sin(t * 1.25 + c.phase) * 0.13;
      c.pivot.rotation.x = Math.cos(t * 0.95 + c.phase * 1.4) * 0.09;
      c.strip.rotation.z = Math.sin(t * 1.75 + c.phase) * 0.3;
      c.strip.rotation.x = Math.cos(t * 1.45 + c.phase) * 0.22;
      c.bell.rotation.y = Math.sin(t * 1.1 + c.phase) * 0.18;
    });

    // wires
    if (S.wireGroup) {
      S.wireGroup.rotation.z = Math.sin(t * 0.45) * 0.0026;
      S.wireGroup.position.y = Math.sin(t * 0.62) * 0.006;
    }
  }

  /* ---------------------------------------------------------------- lights */
  function updateLights(t) {
    const on = smooth(0.8, 4.6, t);
    S.props.lamps.forEach(l => {
      l.lensMat.emissiveIntensity = on * 1.9;
      l.glow.material.opacity = on * 0.85;
    });
    S.lampGlow.intensity = on * 1.5;
    S.props.vanHeads.forEach(g => { g.material.opacity = on * 0.9; });
    if (S.props.vanPool) S.props.vanPool.material.opacity = on * 0.4;

    // traffic signal — slow, subtle cycle
    const sig = S.props.signal;
    if (sig) {
      const cyc = t % 18;
      let idx = 0; // red
      if (cyc < 6) idx = 0;
      else if (cyc < 7.5) idx = 1;
      else if (cyc < 13.5) idx = 2;
      else if (cyc < 15) idx = 1;
      sig.lenses.forEach((l, i) => {
        const isOn = (i === idx);
        const c = [0xff4b3a, 0xffc94a, 0x46d6a0][i];
        l.mat.color.setHex(isOn ? c : 0x30343c);
        l.halo.material.opacity = isOn ? 0.34 : 0.0;
      });
      sig.pedMats[0].color.setHex(idx === 0 ? 0xff5a44 : 0x3a2a28);
      sig.pedMats[1].color.setHex(idx === 2 ? 0x4ce0a8 : 0x223a32);
    }
  }

  /* ------------------------------------------------------------------ loop */
  S.clock.start();
  let firstFrame = true;

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(0.06, S.clock.getDelta());
    S.t += dt;
    S.uTime.value = S.t;

    S.updateCamera(dt);
    updateMotion(dt, S.t);
    updateRain(dt);
    updatePetals(dt, S.t);
    updateLights(S.t);

    S.renderer.render(S.scene, S.camera);

    if (firstFrame) {
      firstFrame = false;
      document.getElementById('scene').classList.add('ready');
      const veil = document.getElementById('veil');
      if (veil) veil.classList.add('gone');
    }
  }
  frame();
})();
