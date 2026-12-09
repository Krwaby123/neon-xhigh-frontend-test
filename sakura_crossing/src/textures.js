import * as THREE from 'three';
import { mulberry32 } from './config.js';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Wet Japanese stone-brick path texture (interlocking cool slate/taupe pavers with damp mortar & subtle moss)
 */
export function createStoneBrickTexture(repeatX = 1.6, repeatY = 6.5) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(101);

  // Damp mortar background
  ctx.fillStyle = '#534f61';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 12;
  const rowH = 512 / rows;
  const tones = ['#9e9ba8', '#908d9d', '#a9a4b0', '#878696', '#b1aab2', '#9794a3'];

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = r % 2 === 0 ? 5 : 6;
    const offset = (r % 2) * 38;
    let x = -offset;
    for (let c = 0; c <= cols + 1; c++) {
      const w = 512 / cols + (rand() - 0.5) * 14;
      const tone = tones[Math.floor(rand() * tones.length)];
      const gap = 4;

      // Stone base
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.roundRect(x + gap, y + gap, w - gap * 2, rowH - gap * 2, 4);
      ctx.fill();

      // Subtle rainy highlight on top-left edge
      ctx.fillStyle = 'rgba(255, 244, 232, 0.16)';
      ctx.fillRect(x + gap + 2, y + gap + 2, w - gap * 2 - 4, 4);

      // Subtle cool shadow on bottom edge
      ctx.fillStyle = 'rgba(54, 42, 72, 0.22)';
      ctx.fillRect(x + gap + 2, y + rowH - gap - 5, w - gap * 2 - 4, 4);

      // Fine anime surface grain speckles
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(45,38,60,0.10)';
        ctx.fillRect(
          x + gap + rand() * (w - gap * 2 - 6),
          y + gap + rand() * (rowH - gap * 2 - 4),
          4 + rand() * 8,
          2 + rand() * 3
        );
      }

      // Occasional tiny moss touch in mortar
      if (rand() < 0.18) {
        ctx.fillStyle = 'rgba(84, 118, 92, 0.45)';
        ctx.fillRect(x + 1, y + 1, 10 + rand() * 14, 3);
      }

      x += w;
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Wet coastal asphalt texture with aggregate grain & subtle tire track sheen
 */
export function createWetAsphaltTexture(repeatX = 6, repeatY = 1.4) {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(202);

  ctx.fillStyle = '#4f5160';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle damp rain bands along direction of travel
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(38, 36, 52, 0.22)');
  grad.addColorStop(0.28, 'rgba(92, 96, 116, 0.12)');
  grad.addColorStop(0.5, 'rgba(42, 42, 58, 0.18)');
  grad.addColorStop(0.76, 'rgba(90, 95, 115, 0.12)');
  grad.addColorStop(1, 'rgba(38, 36, 52, 0.26)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine mineral grain
  for (let i = 0; i < 4200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const bright = rand() > 0.52;
    ctx.fillStyle = bright ? 'rgba(205, 208, 224, 0.09)' : 'rgba(28, 26, 38, 0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Weathered wooden sleeper (枕木) grain texture — 4 subtle tone variants
 */
export function createSleeperWoodTexture(variant = 0) {
  const { canvas, ctx } = makeCanvas(256, 64);
  const rand = mulberry32(303 + variant * 37);
  const baseColors = ['#5b463e', '#4f3d37', '#675147', '#483834'];
  ctx.fillStyle = baseColors[variant % baseColors.length];
  ctx.fillRect(0, 0, 256, 64);

  // Horizontal weathered wood fibers & creosote checks
  for (let i = 0; i < 48; i++) {
    const y = rand() * 64;
    const h = 1 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(32, 22, 24, 0.28)' : 'rgba(155, 130, 112, 0.16)';
    ctx.fillRect(0, y, 256, h);
  }
  // Small cracks & knots
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = 'rgba(26, 18, 22, 0.45)';
    ctx.fillRect(rand() * 220, rand() * 60, 14 + rand() * 35, 1.5);
  }

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Yellow-black diagonal hazard stripe texture (for Fumikiri posts, gates, guardrails)
 */
export function createHazardStripeTexture(repeatX = 1, repeatY = 4, withReflective = false) {
  const { canvas, ctx } = makeCanvas(256, 256);

  ctx.fillStyle = '#f5c52e';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#262131';
  ctx.save();
  for (let offset = -256; offset < 512; offset += 128) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 64, 0);
    ctx.lineTo(offset + 64 + 256, 256);
    ctx.lineTo(offset + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  if (withReflective) {
    // Thin crisp white/silver reflective safety strips along yellow bands
    ctx.fillStyle = 'rgba(255, 252, 240, 0.88)';
    for (let offset = -256; offset < 512; offset += 128) {
      ctx.beginPath();
      ctx.moveTo(offset + 76, 0);
      ctx.lineTo(offset + 88, 0);
      ctx.lineTo(offset + 88 + 256, 256);
      ctx.lineTo(offset + 76 + 256, 256);
      ctx.closePath();
      ctx.fill();
    }
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Crossing deck concrete/timber panel texture (grooved slabs with subtle edge stripes)
 */
export function createCrossingDeckTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(404);

  ctx.fillStyle = '#8b8896';
  ctx.fillRect(0, 0, 512, 512);

  // Panel seams
  ctx.strokeStyle = '#3b3648';
  ctx.lineWidth = 5;
  for (let i = 1; i < 4; i++) {
    const x = (i * 512) / 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  // Anti-slip grooves
  ctx.strokeStyle = 'rgba(54, 48, 68, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 512; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  // Weathered aggregate
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(40,35,52,0.10)';
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  // Painted white-yellow safety border strips at crossing edges
  ctx.fillStyle = 'rgba(244, 240, 232, 0.78)';
  ctx.fillRect(10, 0, 16, 512);
  ctx.fillRect(486, 0, 16, 512);

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Low railway stone retaining wall (ashlar concrete blocks + damp bottom moss)
 */
export function createStoneWallTexture(repeatX = 4, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(512, 256);
  const rand = mulberry32(505);

  ctx.fillStyle = '#6c6878';
  ctx.fillRect(0, 0, 512, 256);

  const rows = 4;
  const rowH = 256 / rows;
  const cols = 6;
  const colW = 512 / cols;
  const blockTones = ['#b4b1bc', '#a8a5b3', '#bdb9c2', '#9d9aa8', '#b0adb8'];

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + shift;
      const y = r * rowH;
      ctx.fillStyle = blockTones[Math.floor(rand() * blockTones.length)];
      ctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      ctx.fillStyle = 'rgba(255, 248, 240, 0.16)';
      ctx.fillRect(x + 3, y + 3, colW - 6, 4);
      ctx.fillStyle = 'rgba(48, 40, 62, 0.20)';
      ctx.fillRect(x + 3, y + rowH - 7, colW - 6, 4);
    }
  }

  // Damp rain-stained base & coastal moss gradient
  const grad = ctx.createLinearGradient(0, 165, 0, 256);
  grad.addColorStop(0, 'rgba(65, 86, 74, 0)');
  grad.addColorStop(1, 'rgba(56, 76, 68, 0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 165, 512, 91);

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Graffiti-covered Japanese concrete retaining wall (带涂鸦的挡墙)
 */
export function createGraffitiWallTexture() {
  const { canvas, ctx } = makeCanvas(1024, 384);
  const rand = mulberry32(606);

  // Weathered concrete panel background
  ctx.fillStyle = '#b9b6c2';
  ctx.fillRect(0, 0, 1024, 384);

  // Panel expansion joints + tie-rod holes
  ctx.strokeStyle = 'rgba(66, 60, 82, 0.45)';
  ctx.lineWidth = 3;
  for (let x = 128; x < 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 384);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 192);
  ctx.lineTo(1024, 192);
  ctx.stroke();

  ctx.fillStyle = 'rgba(68, 62, 84, 0.42)';
  for (let x = 32; x < 1024; x += 64) {
    for (let y = 48; y < 384; y += 96) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Rain streaks dripping from top lip
  for (let i = 0; i < 60; i++) {
    const sx = rand() * 1024;
    const len = 35 + rand() * 120;
    const g = ctx.createLinearGradient(sx, 0, sx, len);
    g.addColorStop(0, 'rgba(62, 58, 76, 0.34)');
    g.addColorStop(1, 'rgba(62, 58, 76, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, 3 + rand() * 6, len);
  }

  // Anime street-art graffiti mural (seaside wave + pastel spray clouds + stylized bubble typography)
  ctx.save();

  // Soft spray-paint background splashes (sky cyan, coral sakura, sunshine yellow)
  const splashes = [
    { x: 240, y: 215, r: 95, c: 'rgba(98, 195, 224, 0.42)' },
    { x: 390, y: 190, r: 105, c: 'rgba(244, 132, 168, 0.40)' },
    { x: 560, y: 210, r: 90, c: 'rgba(250, 212, 92, 0.38)' },
    { x: 740, y: 195, r: 85, c: 'rgba(138, 128, 224, 0.38)' },
  ];
  for (const s of splashes) {
    const rg = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
    rg.addColorStop(0, s.c);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized wave curve motif on left
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#2d2540';
  ctx.fillStyle = '#5eb8d9';
  ctx.beginPath();
  ctx.moveTo(95, 265);
  ctx.bezierCurveTo(130, 145, 240, 130, 265, 200);
  ctx.bezierCurveTo(215, 185, 195, 235, 245, 265);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bold anime graffiti bubble lettering ("UMI / 04" & katakana-inspired shapes)
  ctx.font = '900 108px "Arial Black", Impact, sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#2b2238';
  const letters = [
    { ch: 'S', x: 270, y: 248, rot: -0.09, fill: '#f77fa4', hi: '#ffd4e3' },
    { ch: 'E', x: 356, y: 240, rot: 0.05, fill: '#ffd15c', hi: '#fff1b8' },
    { ch: 'A', x: 438, y: 252, rot: -0.06, fill: '#69c9e3', hi: '#cef2fc' },
    { ch: '★', x: 534, y: 235, rot: 0.14, fill: '#ff8e72', hi: '#ffd5c8' },
  ];
  for (const l of letters) {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.rot);
    ctx.strokeText(l.ch, 0, 0);
    ctx.fillStyle = l.fill;
    ctx.fillText(l.ch, 0, 0);
    // Highlight slash
    ctx.fillStyle = l.hi;
    ctx.fillRect(10, -68, 22, 10);
    ctx.restore();
  }

  // Right-side street tag & sakura blossom stencil
  ctx.strokeStyle = '#2e2542';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(645, 250);
  ctx.quadraticCurveTo(705, 145, 760, 210);
  ctx.quadraticCurveTo(815, 265, 885, 165);
  ctx.stroke();

  ctx.strokeStyle = '#f28eb0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(649, 254);
  ctx.quadraticCurveTo(709, 149, 764, 214);
  ctx.quadraticCurveTo(819, 269, 889, 169);
  ctx.stroke();

  // Spray paint drips
  const dripColors = ['#f77fa4', '#69c9e3', '#ffd15c', '#5eb8d9'];
  for (let i = 0; i < 24; i++) {
    const dx = 140 + rand() * 720;
    const dy = 230 + rand() * 45;
    const dh = 18 + rand() * 52;
    ctx.fillStyle = dripColors[i % dripColors.length];
    ctx.fillRect(dx, dy, 3.5, dh);
    ctx.beginPath();
    ctx.arc(dx + 1.75, dy + dh, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Damp bottom splash stain & moss line
  const bGrad = ctx.createLinearGradient(0, 290, 0, 384);
  bGrad.addColorStop(0, 'rgba(54, 68, 64, 0)');
  bGrad.addColorStop(1, 'rgba(46, 56, 58, 0.58)');
  ctx.fillStyle = bGrad;
  ctx.fillRect(0, 290, 1024, 94);

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Coastal concrete seawall with wet tide line & weep holes
 */
export function createSeawallTexture(repeatX = 5, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(512, 256);
  const rand = mulberry32(707);

  ctx.fillStyle = '#b4b2bc';
  ctx.fillRect(0, 0, 512, 256);

  // Vertical concrete form seams
  ctx.strokeStyle = 'rgba(58, 54, 72, 0.4)';
  ctx.lineWidth = 3;
  for (let x = 0; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Drainage weep holes
  ctx.fillStyle = '#333040';
  for (let x = 64; x < 512; x += 128) {
    ctx.beginPath();
    ctx.arc(x, 90, 9, 0, Math.PI * 2);
    ctx.fill();
    // Wet stain below weep hole
    const wg = ctx.createLinearGradient(x, 95, x, 195);
    wg.addColorStop(0, 'rgba(44, 54, 58, 0.45)');
    wg.addColorStop(1, 'rgba(44, 54, 58, 0)');
    ctx.fillStyle = wg;
    ctx.fillRect(x - 10, 95, 20, 100);
    ctx.fillStyle = '#333040';
  }

  // Wet tide zone + sea moss band near waterline
  const tideGrad = ctx.createLinearGradient(0, 118, 0, 256);
  tideGrad.addColorStop(0, 'rgba(52, 74, 76, 0)');
  tideGrad.addColorStop(0.28, 'rgba(46, 78, 72, 0.56)');
  tideGrad.addColorStop(0.65, 'rgba(34, 62, 66, 0.72)');
  tideGrad.addColorStop(1, 'rgba(28, 48, 56, 0.82)');
  ctx.fillStyle = tideGrad;
  ctx.fillRect(0, 118, 512, 138);

  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(30,28,42,0.09)';
    ctx.fillRect(rand() * 512, rand() * 256, 3, 3);
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Diorama geological soil/rock cutaway strata texture for square base sides
 */
export function createGeologicalCutawayTexture(repeatX = 2, repeatY = 1) {
  const { canvas, ctx } = makeCanvas(512, 256);
  const rand = mulberry32(808);

  // Layered clean anime cutaway strata: concrete lip -> damp soil -> coastal sandstone -> dark bedrock
  const layers = [
    { y0: 0, y1: 28, c: '#8d8b99' },
    { y0: 28, y1: 105, c: '#7a6966' },
    { y0: 105, y1: 185, c: '#65575b' },
    { y0: 185, y1: 256, c: '#4d4452' },
  ];

  for (const l of layers) {
    ctx.fillStyle = l.c;
    ctx.fillRect(0, l.y0, 512, l.y1 - l.y0);
  }

  // Gentle wavy stratum boundaries
  ctx.lineWidth = 4;
  for (let k = 1; k < layers.length; k++) {
    const baseY = layers[k].y0;
    ctx.strokeStyle = 'rgba(38, 30, 46, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.025 + k * 2.1) * 5);
    }
    ctx.stroke();
  }

  // Stylized embedded pebbles in cross-section
  for (let i = 0; i < 95; i++) {
    const x = rand() * 512;
    const y = 34 + rand() * 208;
    const rx = 4 + rand() * 11;
    const ry = 2.5 + rand() * 5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(175, 165, 175, 0.25)' : 'rgba(42, 34, 48, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Cherry tree bark texture (distinctive horizontal lenticels of Prunus sakura bark)
 */
export function createSakuraBarkTexture() {
  const { canvas, ctx } = makeCanvas(256, 512);
  const rand = mulberry32(909);

  ctx.fillStyle = '#5c444c';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical bark tone shifts
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(42, 28, 36, 0.22)' : 'rgba(128, 96, 108, 0.14)';
    ctx.fillRect(rand() * 256, 0, 6 + rand() * 16, 512);
  }

  // Characteristic horizontal sakura bark lenticels
  for (let i = 0; i < 160; i++) {
    const x = rand() * 240;
    const y = rand() * 512;
    const w = 12 + rand() * 28;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(34, 22, 30, 0.42)' : 'rgba(165, 134, 142, 0.32)';
    ctx.fillRect(x, y, w, 2 + rand() * 2);
  }

  return finalizeTexture(canvas, 2, 4);
}

/**
 * Chain-link diamond wire fence alpha texture (used with alphaTest for zero sorting issues)
 */
export function createChainLinkTexture(repeatX = 10, repeatY = 2.6) {
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = '#484a5c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let o = -128; o <= 256; o += 64) {
    ctx.moveTo(o, 0);
    ctx.lineTo(o + 128, 128);
    ctx.moveTo(o + 128, 0);
    ctx.lineTo(o, 128);
  }
  ctx.stroke();

  // Metallic wire highlight
  ctx.strokeStyle = '#c4ccd9';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let o = -128; o <= 256; o += 64) {
    ctx.moveTo(o, 0);
    ctx.lineTo(o + 128, 128);
    ctx.moveTo(o + 128, 0);
    ctx.lineTo(o, 128);
  }
  ctx.stroke();

  return finalizeTexture(canvas, repeatX, repeatY);
}

/**
 * Signal control box front face (door seam, ventilation louvers, metal nameplate, warning decal)
 */
export function createSignalBoxFrontTexture() {
  const { canvas, ctx } = makeCanvas(512, 640);

  // Off-white weathered enamel steel cabinet
  ctx.fillStyle = '#dddad6';
  ctx.fillRect(0, 0, 512, 640);

  // Subtle top rain overhang shadow
  const topGrad = ctx.createLinearGradient(0, 0, 0, 48);
  topGrad.addColorStop(0, 'rgba(48, 44, 62, 0.26)');
  topGrad.addColorStop(1, 'rgba(48, 44, 62, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 512, 48);

  // Outer door recessed seam (门缝)
  ctx.strokeStyle = '#2d263a';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 32, 464, 576);
  // Center double-door split seam
  ctx.beginPath();
  ctx.moveTo(256, 32);
  ctx.lineTo(256, 608);
  ctx.stroke();
  // Door inner bevel highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(29, 37, 222, 566);
  ctx.strokeRect(261, 37, 222, 566);

  // Hinges on left and right edges
  ctx.fillStyle = '#6c6a78';
  for (const hy of [110, 320, 520]) {
    ctx.fillRect(16, hy, 18, 36);
    ctx.fillRect(478, hy, 18, 36);
  }

  // Upper ventilation louver slots
  for (const baseX of [60, 290]) {
    for (let i = 0; i < 6; i++) {
      const ly = 78 + i * 16;
      ctx.fillStyle = '#3c374a';
      ctx.fillRect(baseX, ly, 155, 6);
      ctx.fillStyle = '#f4f2ee';
      ctx.fillRect(baseX, ly + 6, 155, 3);
    }
  }

  // Riveted aluminum nameplate (铭牌)
  ctx.fillStyle = '#2e3346';
  ctx.fillRect(66, 215, 150, 74);
  ctx.strokeStyle = '#d4d6de';
  ctx.lineWidth = 3;
  ctx.strokeRect(70, 219, 142, 66);
  ctx.fillStyle = '#f5f4f0';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('信号器具箱', 88, 248);
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#ffd666';
  ctx.fillText('海浜第2踏切', 90, 274);

  // Small high-voltage lightning decal on right door
  ctx.fillStyle = '#f2c335';
  ctx.strokeStyle = '#2b2238';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(372, 218);
  ctx.lineTo(412, 286);
  ctx.lineTo(332, 286);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2b2238';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('⚡', 356, 275);

  // Recessed stainless lock handle
  ctx.fillStyle = '#5e6070';
  ctx.fillRect(216, 308, 28, 72);
  ctx.fillStyle = '#cfd4de';
  ctx.fillRect(222, 318, 16, 48);

  // Lower louvers
  for (const baseX of [60, 290]) {
    for (let i = 0; i < 5; i++) {
      const ly = 478 + i * 16;
      ctx.fillStyle = '#3c374a';
      ctx.fillRect(baseX, ly, 155, 6);
    }
  }

  // Subtle bottom damp rust/grime tint
  const bGrad = ctx.createLinearGradient(0, 560, 0, 640);
  bGrad.addColorStop(0, 'rgba(92, 74, 72, 0)');
  bGrad.addColorStop(1, 'rgba(84, 68, 70, 0.34)');
  ctx.fillStyle = bGrad;
  ctx.fillRect(0, 560, 512, 80);

  return finalizeTexture(canvas, 1, 1);
}

/**
 * Japanese road signs texture generator
 */
export function createRoadSignTexture(type = 'stop') {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  if (type === 'stop') {
    // Japanese inverted red triangle "止まれ" sign
    ctx.beginPath();
    ctx.moveTo(16, 26);
    ctx.lineTo(240, 26);
    ctx.lineTo(128, 232);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#2b2238';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(30, 36);
    ctx.lineTo(226, 36);
    ctx.lineTo(128, 214);
    ctx.closePath();
    ctx.fillStyle = '#d94545';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('止まれ', 128, 102);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('STOP', 128, 140);
  } else if (type === 'crossing') {
    // Yellow diamond Japanese railway crossing warning sign (踏切あり)
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f5c230';
    ctx.fillRect(-84, -84, 168, 168);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#262130';
    ctx.strokeRect(-76, -76, 152, 152);
    ctx.restore();

    // Stylized train silhouette icon
    ctx.fillStyle = '#262130';
    ctx.fillRect(88, 92, 80, 58);
    ctx.fillStyle = '#f5c230';
    ctx.fillRect(98, 102, 26, 20);
    ctx.fillRect(132, 102, 26, 20);
    ctx.fillStyle = '#262130';
    ctx.fillRect(114, 78, 28, 14);
    ctx.fillRect(96, 150, 14, 14);
    ctx.fillRect(146, 150, 14, 14);
  } else {
    // Blue Japanese coastal route directional sign
    ctx.fillStyle = '#3368a8';
    ctx.beginPath();
    ctx.roundRect(10, 44, 236, 168, 16);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(18, 52, 220, 152, 12);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('← 海岸通り', 128, 114);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('KAMAKURA  134', 128, 156);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('江ノ島 →', 128, 188);
  }

  const tex = finalizeTexture(canvas, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Painted blue-violet Edo glass wind chime (风铃) texture + tanzaku paper strip texture
 */
export function createWindChimeTextures() {
  // Glass dome pattern
  const g = makeCanvas(256, 128);
  const grad = g.ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(138, 146, 235, 0.78)');
  grad.addColorStop(0.55, 'rgba(105, 118, 220, 0.56)');
  grad.addColorStop(1, 'rgba(165, 132, 232, 0.85)');
  g.ctx.fillStyle = grad;
  g.ctx.fillRect(0, 0, 256, 128);

  // Tiny painted white/pink sakura petals around rim
  for (let i = 0; i < 8; i++) {
    const cx = 16 + i * 32;
    const cy = 78 + (i % 2) * 14;
    g.ctx.fillStyle = 'rgba(255, 226, 240, 0.9)';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      g.ctx.beginPath();
      g.ctx.ellipse(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 4.2, 2.6, a, 0, Math.PI * 2);
      g.ctx.fill();
    }
  }
  const glassTex = finalizeTexture(g.canvas, 1, 1);

  // Tanzaku paper strip
  const p = makeCanvas(64, 256);
  const pGrad = p.ctx.createLinearGradient(0, 0, 0, 256);
  pGrad.addColorStop(0, '#eef2ff');
  pGrad.addColorStop(0.6, '#d9dcf8');
  pGrad.addColorStop(1, '#c3b6f0');
  p.ctx.fillStyle = pGrad;
  p.ctx.fillRect(0, 0, 64, 256);
  p.ctx.strokeStyle = 'rgba(102, 92, 168, 0.45)';
  p.ctx.lineWidth = 4;
  p.ctx.strokeRect(4, 4, 56, 248);
  // Subtle vertical poetic brush strokes
  p.ctx.fillStyle = '#474375';
  p.ctx.font = 'bold 24px serif';
  p.ctx.textAlign = 'center';
  const chars = ['春', '雨', '桜', '海'];
  chars.forEach((ch, idx) => p.ctx.fillText(ch, 32, 62 + idx * 46));

  const paperTex = finalizeTexture(p.canvas, 1, 1);
  paperTex.wrapS = THREE.ClampToEdgeWrapping;
  paperTex.wrapT = THREE.ClampToEdgeWrapping;

  return { glassTex, paperTex };
}

/**
 * Train front destination sign board ("鎌倉" / seaside line)
 */
export function createTrainDestTexture() {
  const { canvas, ctx } = makeCanvas(256, 80);
  ctx.fillStyle = '#222434';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#68748a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 72);

  ctx.fillStyle = '#ffdf96';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('鎌 倉', 128, 52);

  const tex = finalizeTexture(canvas, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
