/* =========================================================================
   terrain: diorama base, ground, coastal road, sea & water cross-section
   ========================================================================= */
(function () {
  const T = THREE;
  const S = window.SCENE;
  const world = S.world;
  const L = S.LAYOUT;
  const R = S.R, clamp = S.clamp;

  S.uTime = { value: 0 };

  /* ------------------------------------------------------------ base block */
  const baseGroup = new T.Group();
  world.add(baseGroup);

  const soilTop = S.toon(0x5b4a3d);
  const soilMid = S.toon(0x6f5445);
  const soilRock = S.toon(0x6a6862);
  const plinthMat = S.toon(0x2f3644);
  const brassMat = S.toon(0xb08c50, { emissive: 0x3a2a10, emissiveIntensity: 0.5 });

  function addBaseBox(w, h, d, mat, y, z) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(0, y, z === undefined ? 3.5 : z);
    m.castShadow = true; m.receiveShadow = true;
    baseGroup.add(m);
    return m;
  }
  // strata of earth (land part only: z from -10 to 17)
  // 顶层土面比草地低 2cm，避免与草地大平面共面造成 z-fighting 闪烁
  addBaseBox(34, 0.34, 27, soilTop, -0.19);
  // 三层土体在 y 上首尾紧接、不重叠，避免侧面共面产生条纹闪烁
  addBaseBox(34, 0.84, 27, soilMid, -0.78);
  addBaseBox(34, 1.02, 27, soilRock, -1.71);

  // plinth
  const plinth = new T.Mesh(new T.BoxGeometry(35.2, 0.94, 35.2), plinthMat);
  plinth.position.y = -2.67;
  plinth.castShadow = true; plinth.receiveShadow = true;
  baseGroup.add(plinth);
  S.outline(plinth, 0.0016);

  const board = new T.Mesh(new T.BoxGeometry(36.0, 0.16, 36.0), S.toon(0x1f2530));
  board.position.y = -3.22;
  board.receiveShadow = true;
  baseGroup.add(board);

  const trim = new T.Mesh(new T.BoxGeometry(35.32, 0.05, 35.32), brassMat);
  trim.position.y = -2.19;
  baseGroup.add(trim);

  // brass nameplate on the front face
  const plate = new T.Mesh(new T.PlaneGeometry(4.6, 1.15),
    S.toon(0xffffff, { map: S.brassTex, emissive: 0x2a1d08, emissiveIntensity: 0.25 }));
  plate.position.set(0, -2.68, 17.62);
  baseGroup.add(plate);
  const plateFrame = new T.Mesh(new T.BoxGeometry(4.9, 1.4, 0.09), S.toon(0x1b202a));
  plateFrame.position.set(0, -2.68, 17.56);
  baseGroup.add(plateFrame);

  /* ------------------------------------------------------------ land plane */
  const grassTex = S.tex('grass', 512, 512, (g, w, h) => {
    g.fillStyle = '#7d9670'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = R(-26, 22);
      g.fillStyle = `rgba(${110 + v},${140 + v},${96 + v},${R(0.25, 0.7)})`;
      g.fillRect(R(0, w), R(0, h), R(1, 3), R(1, 4));
    }
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(84,104,74,${R(0.05, 0.14)})`;
      g.beginPath(); g.ellipse(R(0, w), R(0, h), R(18, 80), R(12, 46), R(0, 3), 0, 6.29); g.fill();
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(160,152,124,${R(0.05, 0.12)})`;
      g.beginPath(); g.ellipse(R(0, w), R(0, h), R(10, 34), R(6, 20), R(0, 3), 0, 6.29); g.fill();
    }
  }, 7, 7);

  const land = new T.Mesh(new T.PlaneGeometry(34, 20.85),
    S.toon(0xffffff, { map: grassTex }));
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, 0, L.WALK_Z1 + 20.85 / 2);
  land.receiveShadow = true;
  world.add(land);

  // dirt rings under the two sakura trees
  [[-7.3, 7.9, 3.5], [7.5, 6.7, 3.2]].forEach(([x, z, r]) => {
    const geo = new T.CircleGeometry(r, 30);
    const pos = geo.attributes.position;
    for (let i = 1; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i);
      const a = Math.atan2(py, px);
      const k = 1 + Math.sin(a * 5.3) * 0.05 + Math.cos(a * 2.1) * 0.06;
      pos.setXY(i, px * k, py * k);
    }
    geo.rotateX(-Math.PI / 2);
    const dirt = new T.Mesh(geo, S.toon(0x7d6552));
    dirt.position.set(x, 0.012, z);
    dirt.receiveShadow = true;
    world.add(dirt);
  });

  /* ---------------------------------------------------------- coastal road */
  const road = new T.Mesh(new T.PlaneGeometry(34, L.ROAD_Z1 - L.ROAD_Z0),
    S.toon(0xffffff, { map: S.asphalt }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.012, (L.ROAD_Z0 + L.ROAD_Z1) / 2);
  road.receiveShadow = true;
  world.add(road);

  const paintMat = S.toon(0xdedbd1);
  function paint(w, d, x, z, ry) {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), paintMat);
    m.rotation.x = -Math.PI / 2;
    if (ry) m.rotation.z = ry;
    m.position.set(x, 0.028, z);
    m.receiveShadow = true;
    world.add(m);
    return m;
  }
  // edge lines
  paint(34, 0.12, 0, L.ROAD_Z0 + 0.42);
  paint(34, 0.12, 0, L.ROAD_Z1 - 0.42);
  // centre dashes
  for (let x = -16.4; x < 16.4; x += 2.6) paint(1.25, 0.13, x + 0.6, -7.32);
  // crosswalk over the coastal road
  for (let i = 0; i < 7; i++) {
    paint(3.7, 0.36, 0, L.ROAD_Z0 + 0.75 + i * 0.6);
  }
  // stop line on the left approach
  paint(0.3, 3.1, -3.1, -8.3);

  /* -------------------------------------------------------------- sidewalk */
  const walkMat = S.toon(0xffffff, { map: S.concrete });
  const walk = new T.Mesh(new T.BoxGeometry(34, 0.16, L.WALK_Z1 - L.ROAD_Z1), walkMat);
  walk.position.set(0, 0.08, (L.ROAD_Z1 + L.WALK_Z1) / 2);
  walk.receiveShadow = true; walk.castShadow = true;
  world.add(walk);
  // curb
  const curb = new T.Mesh(new T.BoxGeometry(34, 0.19, 0.16), S.toon(0xc8c4ba));
  curb.position.set(0, 0.095, L.ROAD_Z1 + 0.02);
  curb.castShadow = true; curb.receiveShadow = true;
  world.add(curb);
  // tactile paving strip
  const tactile = new T.Mesh(new T.BoxGeometry(3.9, 0.03, 0.34), S.toon(0xd6b45a));
  tactile.position.set(0, 0.18, -4.55);
  tactile.receiveShadow = true;
  world.add(tactile);

  /* ------------------------------------------------------------------ path */
  S.cobble.repeat.set(2.2, 11.5);
  const path = new T.Mesh(new T.PlaneGeometry(L.PATH_HALF * 2, 20.7),
    S.toon(0xffffff, { map: S.cobble }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.022, L.WALK_Z1 + 20.55 / 2 - 0.05);
  path.receiveShadow = true;
  world.add(path);

  // stone edging + drainage gutters
  const edgeMat = S.toon(0x8e8478);
  [-1, 1].forEach(s => {
    const edge = new T.Mesh(new T.BoxGeometry(0.16, 0.09, 20.7), edgeMat);
    edge.position.set(s * (L.PATH_HALF + 0.06), 0.045, 6.5);
    edge.castShadow = true; edge.receiveShadow = true;
    world.add(edge);
    const gut = new T.Mesh(new T.BoxGeometry(0.16, 0.05, 20.7), S.toon(0x6e6b66));
    gut.position.set(s * (L.PATH_HALF + 0.22), 0.03, 6.5);
    gut.receiveShadow = true;
    world.add(gut);
  });

  /* ----------------------------------------------------------- water cut-in */
  const sandMat = S.toon(0xb6a482);
  const seabed = new T.Mesh(new T.BoxGeometry(34, 0.5, 7), sandMat);
  seabed.position.set(0, -1.95, -13.5);
  seabed.receiveShadow = true;
  baseGroup.add(seabed);

  const slope = new T.Mesh(new T.BoxGeometry(34, 0.5, 1.9), sandMat);
  slope.position.set(0, -1.55, -10.75);
  slope.rotation.x = 0.42;
  slope.receiveShadow = true;
  baseGroup.add(slope);

  // pebbles on the seabed
  const pebbleMat = S.toon(0x8b8172);
  const pebbleGeo = new T.IcosahedronGeometry(0.22, 0);
  const pebbles = new T.InstancedMesh(pebbleGeo, pebbleMat, 46);
  const dummy = new T.Object3D();
  for (let i = 0; i < 46; i++) {
    dummy.position.set(R(-16, 16), -2.05 + R(0, 0.12), R(-16.6, -10.6));
    dummy.rotation.set(R(0, 3), R(0, 3), R(0, 3));
    const s = R(0.4, 1.4);
    dummy.scale.set(s, s * 0.6, s);
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  }
  pebbles.receiveShadow = true;
  baseGroup.add(pebbles);

  // kelp-ish silhouettes
  const kelpMat = S.toon(0x487a5a, { side: T.DoubleSide, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 12; i++) {
    const h = R(0.5, 1.4);
    const k = new T.Mesh(new T.PlaneGeometry(0.16, h), kelpMat);
    k.position.set(R(-15, 15), -1.9 + h / 2, R(-16.2, -11.2));
    k.rotation.set(R(-0.2, 0.2), R(0, 3.14), R(-0.3, 0.3));
    baseGroup.add(k);
  }

  // water volume (transparent cross-section)
  const waterVolMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: S.uTime },
    vertexShader: `
      varying vec3 vW;
      void main(){
        vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0);
      }`,
    fragmentShader: `
      varying vec3 vW;
      uniform float uTime;
      void main(){
        float t = clamp((vW.y + 2.2) / 1.68, 0.0, 1.0);
        vec3 deep = vec3(0.055, 0.175, 0.265);
        vec3 midc = vec3(0.105, 0.360, 0.435);
        vec3 shallow = vec3(0.320, 0.660, 0.660);
        vec3 col = mix(deep, midc, smoothstep(0.0, 0.62, t));
        col = mix(col, shallow, smoothstep(0.55, 1.0, t));
        // 水下光柱
        float ray = sin(vW.x * 1.15 + uTime * 0.55) * sin(vW.z * 2.2 - uTime * 0.3);
        ray *= smoothstep(0.12, 1.0, t);
        col += ray * 0.032;
        // 焦散条纹
        float caust = sin(vW.x * 5.5 + sin(vW.z * 2.0 + uTime * 0.6) * 2.0 + uTime * 1.3);
        col += smoothstep(0.72, 1.0, caust) * 0.048 * t;
        // 水面线微光
        col = mix(col, vec3(0.620, 0.930, 0.920), smoothstep(0.94, 1.0, t) * 0.5);
        float a = mix(0.92, 0.50, smoothstep(0.0, 1.0, t));
        gl_FragColor = vec4(col, a);
      }`
  });
  const waterVol = new T.Mesh(new T.BoxGeometry(34.14, 1.66, 7.04), waterVolMat);
  waterVol.position.set(0, -1.37, -13.5);
  waterVol.renderOrder = 2;
  baseGroup.add(waterVol);

  // bright water-line strip on the exposed section
  const lineMat = new T.MeshBasicMaterial({ color: 0xcdeeee, transparent: true, opacity: 0.72 });
  const lineF = new T.Mesh(new T.BoxGeometry(34.2, 0.05, 0.04), lineMat);
  lineF.position.set(0, L.WATER_Y, -17.06);
  baseGroup.add(lineF);
  const lineR = new T.Mesh(new T.BoxGeometry(0.04, 0.05, 7.1), lineMat);
  lineR.position.set(17.06, L.WATER_Y, -13.5);
  baseGroup.add(lineR);
  const lineL = lineR.clone(); lineL.position.x = -17.06; baseGroup.add(lineL);

  // underwater rocks
  const rockMat = S.toon(0x5e6a6c);
  for (let i = 0; i < 7; i++) {
    const r = R(0.35, 0.8);
    const rock = new T.Mesh(new T.IcosahedronGeometry(r, 0), rockMat);
    rock.position.set(R(-14, 14), -1.85 + R(-0.1, 0.2), R(-16, -11));
    rock.rotation.set(R(0, 3), R(0, 3), R(0, 3));
    rock.scale.y = R(0.6, 0.9);
    baseGroup.add(rock);
  }

  /* ------------------------------------------------------------ sea surface */
  const seaMat = new T.ShaderMaterial({
    uniforms: {
      uTime: S.uTime,
      uSun: { value: new T.Vector3(-0.44, 0.31, -0.84).normalize() }
    },
    transparent: true,
    vertexShader: `
      varying vec3 vW; varying vec2 vUv;
      void main(){
        vUv = uv;
        vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0);
      }`,
    fragmentShader: `
      varying vec3 vW; varying vec2 vUv;
      uniform float uTime; uniform vec3 uSun;
      float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float ripples(vec2 p, float t){
        float acc = 0.0;
        for (int i = 0; i < 2; i++){
          float sc = 3.0 + float(i) * 3.4;
          vec2 q = p * sc; vec2 id = floor(q); vec2 f = fract(q) - 0.5;
          float h = hash21(id + float(i) * 7.3);
          float ph = fract(t * 0.65 + h);
          float rad = ph * 0.5;
          float d = length(f);
          acc += smoothstep(0.03, 0.0, abs(d - rad)) * (1.0 - ph) * smoothstep(0.5, 0.15, d);
        }
        return acc;
      }
      void main(){
        vec2 p = vW.xz;
        float w1 = sin(p.x * 0.85 + uTime * 1.15) * 0.5;
        float w2 = sin(p.y * 1.5 - uTime * 0.85 + p.x * 0.35) * 0.32;
        float w3 = sin(p.x * 2.3 - p.y * 1.1 + uTime * 1.7) * 0.13;
        vec3 N = normalize(vec3(-(w1 + w3) * 0.055, 1.0, -(w2 + w3) * 0.075));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);

        float rain = ripples(p * 0.7, uTime);
        vec3 col = mix(vec3(0.118, 0.302, 0.373), vec3(0.290, 0.545, 0.596),
                       clamp(0.35 + N.x * 1.5, 0.0, 1.0));
        // sky reflection
        vec3 skyR = mix(vec3(0.760, 0.745, 0.760), vec3(0.475, 0.615, 0.745), clamp(fres * 1.35, 0.0, 1.0));
        col = mix(col, skyR, 0.28 + fres * 0.62);
        // sun glitter
        vec3 H = normalize(V + uSun);
        float spec = pow(max(dot(N, H), 0.0), 120.0);
        col += vec3(1.0, 0.82, 0.62) * spec * 0.95;
        col += vec3(0.55, 0.78, 0.80) * rain * 0.30;
        // 近岸更清透
        col = mix(col, vec3(0.340, 0.640, 0.640), smoothstep(-14.2, -10.1, vW.z) * 0.30);
        // foam near the sea wall
        float shore = smoothstep(-11.35, -10.05, vW.z);
        float foam = smoothstep(0.42, 0.82, shore + 0.13 * sin(p.x * 2.0 + uTime * 1.6)
                     + 0.07 * sin(p.x * 5.0 - uTime * 2.2));
        col = mix(col, vec3(0.890, 0.945, 0.935), foam * 0.55);
        gl_FragColor = vec4(col, 0.90);
      }`
  });
  const sea = new T.Mesh(new T.PlaneGeometry(34.14, 7.04), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, L.WATER_Y, -13.5);
  sea.renderOrder = 1;
  world.add(sea);
  S.seaMat = seaMat;

  /* --------------------------------------------------------------- sea wall */
  const wallMat = S.toon(0xffffff, { map: S.concrete });
  const seaWall = new T.Mesh(new T.BoxGeometry(34, 2.3, 0.95), wallMat);
  seaWall.position.set(0, -0.58, -9.98);
  seaWall.castShadow = true; seaWall.receiveShadow = true;
  world.add(seaWall);
  S.outline(seaWall, 0.0014);

  const cap = new T.Mesh(new T.BoxGeometry(34, 0.16, 1.15), S.toon(0xc4bfb4));
  cap.position.set(0, 0.63, -9.98);
  cap.castShadow = true; cap.receiveShadow = true;
  world.add(cap);

  // wall panel seams
  for (let x = -16; x <= 16; x += 2.3) {
    const seam = new T.Mesh(new T.BoxGeometry(0.05, 1.86, 0.03), S.toon(0x9a958b));
    seam.position.set(x, 0.15, -10.46);
    world.add(seam);
  }
  // drainage holes
  for (let x = -14.5; x <= 15; x += 3.4) {
    const hole = new T.Mesh(new T.BoxGeometry(0.22, 0.22, 0.06), S.toon(0x3b3a36));
    hole.position.set(x, 0.18, -10.46);
    world.add(hole);
  }

  /* ----------------------------------------------------------------- puddles */
  const puddleMat = new T.ShaderMaterial({
    uniforms: {
      uTime: S.uTime,
      uTint: { value: new T.Color(0xc8d8e8) }
    },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    vertexShader: `
      varying vec2 vUv; varying vec3 vW;
      void main(){
        vUv = uv;
        vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vW;
      uniform float uTime; uniform vec3 uTint;
      float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float ripples(vec2 p, float t){
        float acc = 0.0;
        for (int i = 0; i < 2; i++){
          float sc = 2.6 + float(i) * 2.2;
          vec2 q = p * sc; vec2 id = floor(q); vec2 f = fract(q) - 0.5;
          float h = hash21(id + float(i) * 5.7);
          float ph = fract(t * 0.5 + h);
          float rad = ph * 0.5;
          float d = length(f);
          acc += smoothstep(0.032, 0.0, abs(d - rad)) * (1.0 - ph) * smoothstep(0.5, 0.2, d);
        }
        return acc;
      }
      void main(){
        vec2 p = vUv * 4.0;
        float rain = ripples(p, uTime);
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0);
        vec3 refl = mix(vec3(0.30, 0.36, 0.46), vec3(0.70, 0.77, 0.86), clamp(fres * 1.35 + 0.12, 0.0, 1.0));
        // warm backlight streak
        refl += vec3(0.50, 0.32, 0.16) * smoothstep(0.65, 0.10, abs(vUv.y - 0.62)) * 0.55;
        // sakura tint at the rim
        refl = mix(refl, vec3(0.80, 0.62, 0.70), smoothstep(0.42, 0.5, length(vUv - 0.5)) * 0.35);
        vec3 col = refl + rain * 0.5;
        float a = 0.62 + 0.26 * fres;
        gl_FragColor = vec4(col, a);
      }`
  });
  S.puddleMat = puddleMat;

  function addPuddle(x, z, sx, sz, rot) {
    const geo = new T.CircleGeometry(1, 34);
    const pos = geo.attributes.position;
    for (let i = 1; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i);
      const a = Math.atan2(py, px);
      const k = 1 + Math.sin(a * 3.1 + x) * 0.10 + Math.cos(a * 5.7 + z) * 0.06;
      pos.setXY(i, px * k, py * k);
    }
    geo.rotateX(-Math.PI / 2);
    const m = new T.Mesh(geo, puddleMat);
    m.position.set(x, 0.055, z);
    m.scale.set(sx, 1, sz);
    if (rot) m.rotation.y = rot;
    m.renderOrder = 3;
    world.add(m);
    return m;
  }

  addPuddle(0.35, 4.9, 1.15, 0.62, 0.3);
  addPuddle(-0.55, 8.4, 0.85, 0.5, -0.2);
  addPuddle(0.75, 12.3, 1.0, 0.55, 0.8);
  addPuddle(-0.3, 15.2, 0.75, 0.42, 0.1);
  addPuddle(-1.1, 1.2, 0.7, 0.4, 1.2);
  addPuddle(4.6, -6.9, 1.5, 0.55, 0.05);
  addPuddle(-5.4, -8.1, 1.2, 0.45, -0.1);
  addPuddle(9.2, -7.6, 1.65, 0.5, 0.02);
  addPuddle(-10.8, -6.4, 1.15, 0.5, 0.15);

  // wet sheen strip along the rails handled in rail.js

  /* ------------------------------------------------------- soft ground glow */
  const halo = new T.Mesh(new T.CircleGeometry(30, 40),
    new T.MeshBasicMaterial({ color: 0x8fa8c0, transparent: true, opacity: 0.10, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -3.5;
  scene_add(halo);
  function scene_add(m) { S.scene.add(m); }
})();
