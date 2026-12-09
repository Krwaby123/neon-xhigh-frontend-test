/* =========================================================================
   海辺の踏切 — core: renderer, toon pipeline, textures, camera control
   ========================================================================= */
(function () {
  const T = THREE;
  const S = (window.SCENE = {});

  /* ---------------------------------------------------------------- utils */
  if (T.ColorManagement) {
    if ('legacyMode' in T.ColorManagement) T.ColorManagement.legacyMode = false;
    if ('enabled' in T.ColorManagement) T.ColorManagement.enabled = true;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  S.rnd = mulberry32(20261209);
  S.R = (a, b) => (b === undefined ? S.rnd() * a : a + S.rnd() * (b - a));
  S.RI = (a, b) => Math.floor(a + S.rnd() * (b - a + 1));
  S.pick = (arr) => arr[Math.floor(S.rnd() * arr.length)];
  S.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.smooth = (a, b, x) => { const t = S.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  S.damp = (a, b, lambda, dt) => S.lerp(a, b, 1 - Math.exp(-lambda * dt));

  /* ------------------------------------------------------------- renderer */
  const canvas = document.getElementById('scene');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  renderer.setClearColor(0x9fb6cb, 1);
  // 沙盘剖切：列车等物体在底座边界被干净切断，而不是凭空出现/消失
  renderer.localClippingEnabled = true;
  S.renderer = renderer;

  const scene = new T.Scene();
  S.scene = scene;

  const camera = new T.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.4, 900);
  S.camera = camera;

  const world = new T.Group();
  scene.add(world);
  S.world = world;

  /* --------------------------------------------------------------- layout */
  S.LAYOUT = {
    HALF: 17,
    SEA_FAR: -17,
    SEA_EDGE: -10.0,
    WATER_Y: -0.52,
    ROAD_Z0: -9.5,
    ROAD_Z1: -5.15,
    WALK_Z1: -3.85,
    TRACK_Z: 2.6,
    TRACK_ANG: -0.30,
    PATH_HALF: 1.9
  };
  const L = S.LAYOUT;

  /* ---------------------------------------------------------- toon shades */
  function gradientMap(steps) {
    const data = new Uint8Array(steps.length * 4);
    steps.forEach((v, i) => {
      data[i * 4 + 0] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
    });
    const tex = new T.DataTexture(data, steps.length, 1, T.RGBAFormat);
    tex.minFilter = T.NearestFilter;
    tex.magFilter = T.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }
  const GRAD = gradientMap([88, 150, 205, 255]);
  S.GRAD = GRAD;

  S.toon = function (color, opts) {
    const m = new T.MeshToonMaterial(Object.assign({
      color: color,
      gradientMap: GRAD
    }, opts || {}));
    return m;
  };

  /* ------------------------------------------------------------- outline */
  const OUTLINE_VERT = `
    uniform float uThick;
    #include <clipping_planes_pars_vertex>
    void main() {
      #ifdef USE_INSTANCING
        mat4 im = instanceMatrix;
      #else
        mat4 im = mat4(1.0);
      #endif
      vec4 wp = modelMatrix * im * vec4(position, 1.0);
      vec3 wn = normalize(mat3(modelMatrix) * mat3(im) * normal);
      vec4 mvPosition = viewMatrix * wp;
      vec3 vn = normalize(mat3(viewMatrix) * wn);
      mvPosition.xyz += vn * uThick * max(8.0, -mvPosition.z);
      #include <clipping_planes_vertex>
      gl_Position = projectionMatrix * mvPosition;
    }`;
  const OUTLINE_FRAG = `
    uniform vec3 uColor;
    #include <clipping_planes_pars_fragment>
    void main() {
      #include <clipping_planes_fragment>
      gl_FragColor = vec4(uColor, 1.0);
    }`;

  S.outline = function (obj, thick, color) {
    // groups / nested containers: recurse over children
    if (!obj.geometry) {
      obj.children.slice().forEach(c => {
        if (c.isMesh || c.isInstancedMesh) S.outline(c, thick, color);
        else if (c.isGroup) S.outline(c, thick, color);
      });
      return null;
    }
    if (obj.isSprite) return null;
    const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (ms.some(m => !m || m.transparent || (m.alphaTest && m.alphaTest > 0) || m.isSpriteMaterial)) return null;

    const mat = new T.ShaderMaterial({
      uniforms: {
        uThick: { value: (thick === undefined ? 0.0019 : thick) },
        uColor: { value: new T.Vector3(0.135, 0.115, 0.175) }
      },
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      side: T.BackSide
    });
    let o;
    if (obj.isInstancedMesh) {
      o = new T.InstancedMesh(obj.geometry, mat, obj.count);
      o.instanceMatrix = obj.instanceMatrix;
      o.count = obj.count;
    } else {
      o = new T.Mesh(obj.geometry, mat);
    }
    o.frustumCulled = obj.frustumCulled;
    o.castShadow = false; o.receiveShadow = false;
    o.matrixAutoUpdate = true;
    o.renderOrder = obj.renderOrder;
    obj.add(o);
    return o;
  };

  /* -------------------------------------------------------------- helpers */
  S.mesh = function (geo, mat, x, y, z, ry) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  S.put = function (parent, obj, x, y, z, ry) {
    obj.position.set(x || 0, y || 0, z || 0);
    if (ry) obj.rotation.y = ry;
    parent.add(obj);
    return obj;
  };
  S.boxGeo = (w, h, d) => new T.BoxGeometry(w, h, d);
  S.cylGeo = (rt, rb, h, seg) => new T.CylinderGeometry(rt, rb, h, seg || 10);

  /* ------------------------------------------------------------- lighting */
  const hemi = new T.HemisphereLight(0xc6d8f2, 0x6b5878, 0.78);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xffd9a8, 1.32);
  sun.position.set(-26, 21, -38);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -27;
  sun.shadow.camera.right = 27;
  sun.shadow.camera.top = 27;
  sun.shadow.camera.bottom = -27;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.2;
  scene.add(sun);
  scene.add(sun.target);
  S.sun = sun;

  const rim = new T.DirectionalLight(0x9c86ff, 0.52);
  rim.position.set(18, 11, 26);
  scene.add(rim);
  S.rim = rim;

  const fill = new T.DirectionalLight(0xbfe0ff, 0.18);
  fill.position.set(24, 8, -6);
  scene.add(fill);

  const lampGlow = new T.PointLight(0xffc98a, 0.0, 9, 2.0);
  lampGlow.position.set(-9.6, 3.2, -4.3);
  scene.add(lampGlow);
  S.lampGlow = lampGlow;

  /* ------------------------------------------------------------------ sky */
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    uniforms: {
      uSun: { value: new T.Vector3(-0.44, 0.31, -0.84).normalize() }
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 uSun;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vWorld);
        float h = d.y * 0.5 + 0.5;
        vec3 zenith = vec3(0.400, 0.495, 0.640);
        vec3 mid    = vec3(0.700, 0.765, 0.845);
        vec3 hor    = vec3(0.995, 0.925, 0.840);
        vec3 below  = vec3(0.330, 0.360, 0.440);
        vec3 col = mix(hor, mid, smoothstep(0.475, 0.60, h));
        col = mix(col, zenith, smoothstep(0.60, 0.96, h));
        col = mix(below, col, smoothstep(0.300, 0.485, h));

        float sd = max(dot(d, uSun), 0.0);
        col += vec3(1.0, 0.68, 0.42) * pow(sd, 5.0) * 0.30;
        col += vec3(1.0, 0.86, 0.68) * pow(sd, 42.0) * 0.48;

        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.22);
          float n = fbm(p * vec2(0.55, 1.35) + vec2(2.3, 6.1));
          float cl = smoothstep(0.46, 0.70, n) * smoothstep(0.015, 0.30, d.y);
          vec3 cloudCol = mix(vec3(0.615, 0.600, 0.700), vec3(1.0, 0.880, 0.735), pow(sd, 2.0));
          col = mix(col, cloudCol, cl * 0.60);
          col += cl * pow(sd, 3.0) * vec3(0.35, 0.22, 0.10);
        }
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const sky = new T.Mesh(new T.SphereGeometry(420, 40, 24), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  S.sky = sky;

  /* --------------------------------------------------------- canvas texte */
  const texCache = {};
  S.tex = function (key, w, h, draw, rx, ry) {
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (rx || ry) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(rx || 1, ry || 1);
    }
    texCache[key] = t;
    return t;
  };

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  S.rr = rr;

  /* stone paving */
  const cobble = S.tex('cobble', 512, 512, (g, w, h) => {
    g.fillStyle = '#8d8478'; g.fillRect(0, 0, w, h);
    const rows = 9, rh = h / rows;
    for (let r = -1; r <= rows; r++) {
      let x = -40 + S.R(-24, 24) + (r % 2 ? -26 : 0);
      while (x < w + 40) {
        const sw = S.R(42, 76);
        const pad = S.R(3, 6);
        const sh = rh - S.R(3, 7);
        const yb = r * rh + S.R(-2, 2);
        const tone = S.R(-0.11, 0.13);
        const base = [176 + tone * 60, 167 + tone * 58, 155 + tone * 55];
        const col = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`;
        rr(g, x + pad, yb + pad * 0.7, sw - pad * 1.6, sh, 7);
        g.fillStyle = col; g.fill();
        g.strokeStyle = 'rgba(96,86,76,.75)'; g.lineWidth = 2.4; g.stroke();
        g.save(); g.clip();
        const grd = g.createLinearGradient(x, yb, x + sw, yb + sh);
        grd.addColorStop(0, 'rgba(255,255,255,.16)');
        grd.addColorStop(.55, 'rgba(255,255,255,0)');
        grd.addColorStop(1, 'rgba(40,34,30,.18)');
        g.fillStyle = grd; g.fillRect(x, yb, sw, sh);
        for (let k = 0; k < 5; k++) {
          g.fillStyle = `rgba(60,52,44,${S.R(0.04, 0.10)})`;
          g.beginPath();
          g.ellipse(x + S.R(6, sw - 6), yb + S.R(6, sh), S.R(3, 12), S.R(2, 6), S.R(0, 3), 0, 6.29);
          g.fill();
        }
        g.restore();
        x += sw + S.R(5, 11);
      }
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(105,124,86,${S.R(0.05, 0.16)})`;
      g.beginPath();
      g.ellipse(S.R(0, w), S.R(0, h), S.R(8, 40), S.R(5, 22), S.R(0, 3), 0, 6.29);
      g.fill();
    }
  }, 3, 3);
  S.cobble = cobble;

  const asphalt = S.tex('asphalt', 512, 512, (g, w, h) => {
    g.fillStyle = '#5d6169'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = S.R(-18, 26);
      g.fillStyle = `rgba(${93 + v},${97 + v},${105 + v},${S.R(0.15, 0.55)})`;
      g.fillRect(S.R(0, w), S.R(0, h), S.R(1, 2.6), S.R(1, 2.6));
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(40,44,52,${S.R(0.04, 0.13)})`;
      g.beginPath();
      g.ellipse(S.R(0, w), S.R(0, h), S.R(20, 90), S.R(12, 54), S.R(0, 3), 0, 6.29);
      g.fill();
    }
    g.strokeStyle = 'rgba(38,40,46,.35)'; g.lineWidth = 1.4;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      let x = S.R(0, w), y = S.R(0, h);
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += S.R(-34, 34); y += S.R(10, 40); g.lineTo(x, y); }
      g.stroke();
    }
  }, 5, 2);
  S.asphalt = asphalt;

  const concrete = S.tex('concrete', 256, 256, (g, w, h) => {
    g.fillStyle = '#b3ada2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = S.R(-22, 18);
      g.fillStyle = `rgba(${168 + v},${162 + v},${151 + v},.5)`;
      g.fillRect(S.R(0, w), S.R(0, h), S.R(1, 3), S.R(1, 3));
    }
    for (let i = 0; i < 7; i++) {
      g.fillStyle = `rgba(92,96,86,${S.R(0.04, 0.12)})`;
      g.fillRect(S.R(0, w), 0, S.R(3, 16), h);
    }
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(74,80,70,${S.R(0.05, 0.1)})`;
      g.beginPath();
      g.ellipse(S.R(0, w), S.R(h * 0.5, h), S.R(10, 36), S.R(14, 44), 0, 0, 6.29);
      g.fill();
    }
  }, 4, 2);
  S.concrete = concrete;

  const wood = S.tex('wood', 256, 128, (g, w, h) => {
    g.fillStyle = '#7a5c46'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const v = S.R(-24, 20);
      g.strokeStyle = `rgba(${112 + v},${83 + v},${60 + v},.55)`;
      g.lineWidth = S.R(0.6, 2.6);
      g.beginPath();
      const y = S.R(0, h);
      g.moveTo(0, y);
      for (let x = 0; x < w; x += 16) g.lineTo(x, y + Math.sin(x * 0.09 + i) * S.R(0.6, 2.4));
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(52,38,28,.5)';
      g.beginPath();
      g.ellipse(S.R(0, w), S.R(0, h), S.R(2, 5), S.R(1.4, 3), 0, 0, 6.29);
      g.fill();
    }
  }, 2, 1);
  S.woodTex = wood;

  const chain = S.tex('chain', 128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(206,212,218,0.95)';
    g.lineWidth = 2.1;
    for (let i = -h; i < w + h; i += 22) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke();
    }
  }, 12, 3);
  S.chainTex = chain;

  const graffiti = S.tex('graffiti', 1024, 512, (g, w, h) => {
    g.drawImage(concrete.image, 0, 0, w, h);
    g.fillStyle = 'rgba(120,116,108,.35)'; g.fillRect(0, 0, w, h);
    // big soft spray blobs
    const blobs = [
      [230, 300, 170, '#ff7d6e'], [470, 250, 150, '#6fd8c8'],
      [660, 330, 140, '#ffd166'], [820, 250, 120, '#c08cff']
    ];
    blobs.forEach(b => {
      const grd = g.createRadialGradient(b[0], b[1], 6, b[0], b[1], b[2]);
      grd.addColorStop(0, b[3]); grd.addColorStop(0.72, b[3] + 'aa'); grd.addColorStop(1, b[3] + '00');
      g.fillStyle = grd;
      g.beginPath(); g.arc(b[0], b[1], b[2], 0, 6.29); g.fill();
    });
    // tag strokes
    g.lineCap = 'round';
    g.strokeStyle = '#f7f3ee'; g.lineWidth = 16;
    g.beginPath();
    g.moveTo(190, 350); g.bezierCurveTo(240, 180, 330, 400, 380, 220);
    g.bezierCurveTo(420, 140, 500, 330, 540, 240);
    g.stroke();
    g.strokeStyle = '#2a2b38'; g.lineWidth = 8;
    g.beginPath();
    g.moveTo(600, 360); g.bezierCurveTo(650, 250, 700, 380, 760, 260);
    g.stroke();
    // text
    g.save();
    g.translate(660, 320); g.rotate(-0.03);
    g.font = '900 118px "Yu Gothic UI", "Meiryo", sans-serif';
    g.lineWidth = 14; g.strokeStyle = '#2a2b38'; g.strokeText('海風', 0, 0);
    g.fillStyle = '#f6eee4'; g.fillText('海風', 0, 0);
    g.restore();
    // drips
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${S.RI(190, 250)},${S.RI(180, 235)},${S.RI(170, 225)},.35)`;
      g.fillRect(S.R(120, 900), S.R(330, 420), S.R(2, 5), S.R(10, 46));
    }
    // grime
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(50,54,50,${S.R(0.02, 0.08)})`;
      g.beginPath();
      g.ellipse(S.R(0, w), S.R(h * 0.55, h), S.R(20, 90), S.R(8, 26), 0, 0, 6.29);
      g.fill();
    }
  });
  S.graffitiTex = graffiti;

  const brass = S.tex('brass', 512, 128, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#d9b873'); grd.addColorStop(0.5, '#b9974f'); grd.addColorStop(1, '#8f6f34');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,50,20,.65)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#3a2c16';
    g.font = '600 46px "Yu Gothic UI","Meiryo",serif';
    g.textAlign = 'center';
    g.fillText('海辺の踏切', w / 2, 62);
    g.font = '500 20px "Yu Gothic UI","Meiryo",sans-serif';
    g.fillText('SEASIDE CROSSING  ·  1 : 87', w / 2, 96);
  });
  S.brassTex = brass;

  /* signs */
  function sign(key, w, h, draw) {
    return S.tex(key, w, h, (g) => { g.clearRect(0, 0, w, h); draw(g); });
  }
  S.signStop = sign('signStop', 256, 256, (g) => {
    g.save(); g.translate(128, 132);
    g.beginPath(); g.moveTo(0, -108); g.lineTo(112, 86); g.lineTo(-112, 86); g.closePath();
    g.fillStyle = '#e8503f'; g.fill();
    g.lineWidth = 12; g.strokeStyle = '#f5efe6'; g.stroke();
    g.rotate(-Math.PI);
    g.fillStyle = '#f7f2e8';
    g.font = '700 54px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('止まれ', 0, 6);
    g.restore();
  });
  S.signSpeed = sign('signSpeed', 256, 256, (g) => {
    g.beginPath(); g.arc(128, 128, 120, 0, 6.29); g.fillStyle = '#f7f2e8'; g.fill();
    g.lineWidth = 22; g.strokeStyle = '#e8503f'; g.stroke();
    g.fillStyle = '#2c3040'; g.font = '800 112px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('40', 128, 136);
  });
  S.signCross = sign('signCross', 256, 160, (g) => {
    g.fillStyle = '#f5c33b'; rr(g, 6, 6, 244, 148, 16); g.fill();
    g.strokeStyle = '#23252e'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#23252e'; g.font = '800 74px "Yu Gothic UI","Meiryo",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('踏切', 128, 84);
  });

  /* ---------------------------------------------------------- camera rig */
  const ctl = {
    theta: 0.58, phi: 1.06, radius: 58,
    tTheta: 0.58, tPhi: 1.06, tRadius: 58,
    target: new T.Vector3(0, 1.7, 1.2),
    tTarget: new T.Vector3(0, 1.7, 1.2),
    lastInput: performance.now(),
    dragging: false,
    auto: true
  };
  S.ctl = ctl;
  const pointers = new Map();
  let pinchDist = 0;

  function markInput() { ctl.lastInput = performance.now(); }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
    ctl.dragging = true; markInput();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2) {
      const arr = [...pointers.values()];
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (pinchDist) ctl.tRadius = S.clamp(ctl.tRadius * (1 + (pinchDist - d) * 0.004), 26, 96);
      pinchDist = d;
      markInput();
      return;
    }
    if (p.button === 2 || e.shiftKey) {
      const f = ctl.tRadius * 0.0016;
      ctl.tTarget.x = S.clamp(ctl.tTarget.x - dx * f * 0.9, -4.5, 4.5);
      ctl.tTarget.z = S.clamp(ctl.tTarget.z - dy * f * 1.2, -3, 6);
    } else {
      ctl.tTheta -= dx * 0.0042;
      ctl.tPhi = S.clamp(ctl.tPhi - dy * 0.0036, 0.20, 1.40);
    }
    markInput();
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 0) ctl.dragging = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    ctl.tRadius = S.clamp(ctl.tRadius * (1 + e.deltaY * 0.0011), 26, 96);
    markInput();
  }, { passive: false });

  S.updateCamera = function (dt) {
    const idle = (performance.now() - ctl.lastInput) / 1000;
    if (!ctl.dragging && idle > 9) ctl.tTheta += dt * 0.045;
    const k = 1 - Math.exp(-6.5 * dt);
    ctl.theta = S.lerp(ctl.theta, ctl.tTheta, k);
    ctl.phi = S.lerp(ctl.phi, ctl.tPhi, k);
    ctl.radius = S.lerp(ctl.radius, ctl.tRadius, k);
    ctl.target.lerp(ctl.tTarget, k);
    const sp = Math.sin(ctl.phi);
    camera.position.set(
      ctl.target.x + ctl.radius * sp * Math.sin(ctl.theta),
      ctl.target.y + ctl.radius * Math.cos(ctl.phi),
      ctl.target.z + ctl.radius * sp * Math.cos(ctl.theta)
    );
    camera.lookAt(ctl.target);
  };

  /* --------------------------------------------------------------- resize */
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ------------------------------------------------------------- registries */
  S.tickers = [];
  S.onTick = fn => { S.tickers.push(fn); return fn; };
  S.t = 0;
  S.clock = new T.Clock();
  S.ready = false;
})();
