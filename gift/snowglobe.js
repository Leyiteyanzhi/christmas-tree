import * as T from '../studio/vendor/three.js';
import { woodTextures, contactShadowTexture } from '../studio/textures.js';
import { createTreeCollar } from '../studio/decor.js';

export const GLOBE_CENTER_Y = 1.18;
export const GLOBE_R = 1.72;
export const GLOBE_R_IN = 1.665;
export const SEAT_Y = 0.0;
export const BASE_BOTTOM_Y = -0.80;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * High-contrast luxury jewelry-studio PMREM environment map so antique brass,
 * lacquered mahogany, ornaments, and crystal glass gleam with crisp highlights.
 */
export function createSnowglobeEnvMap(renderer) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep velvet studio backdrop for rich metallic contrast
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#182432');
  bg.addColorStop(0.35, '#0e1920');
  bg.addColorStop(0.62, '#1c1216');
  bg.addColorStop(1.0, '#090608');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp studio softbox panels (give razor reflections on brass & baubles)
  const drawSoftbox = (x, y, rw, rh, inner, mid) => {
    ctx.save();
    ctx.translate(x * w, y * h);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(rw * w, rh * h));
    g.addColorStop(0.0, inner);
    g.addColorStop(0.42, mid);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.scale(1, (rh * h) / Math.max(1, rw * w));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rw * w, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Upper-left cool arched window softbox
  drawSoftbox(0.24, 0.28, 0.16, 0.22, 'rgba(235,246,255,1.0)', 'rgba(165,212,255,0.55)');
  // Overhead champagne key strip
  drawSoftbox(0.50, 0.10, 0.26, 0.08, 'rgba(255,244,220,0.96)', 'rgba(255,220,165,0.42)');
  // Right warm fireplace / candle accent
  drawSoftbox(0.77, 0.46, 0.18, 0.16, 'rgba(255,200,120,0.98)', 'rgba(255,142,64,0.45)');
  // Warm rim accents
  drawSoftbox(0.07, 0.48, 0.10, 0.14, 'rgba(255,224,168,0.82)', 'rgba(255,190,115,0.28)');
  drawSoftbox(0.93, 0.36, 0.10, 0.14, 'rgba(182,222,255,0.78)', 'rgba(120,178,240,0.26)');

  // Sharp specular window pane rectangles for jewel glints
  ctx.fillStyle = 'rgba(255,252,244,0.88)';
  ctx.fillRect(w * 0.20, h * 0.18, w * 0.032, h * 0.14);
  ctx.fillRect(w * 0.242, h * 0.18, w * 0.032, h * 0.14);
  ctx.fillStyle = 'rgba(255,228,176,0.85)';
  ctx.fillRect(w * 0.75, h * 0.38, w * 0.045, h * 0.085);

  const eqTex = new T.CanvasTexture(canvas);
  eqTex.mapping = T.EquirectangularReflectionMapping;
  eqTex.colorSpace = T.SRGBColorSpace;
  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Procedural delicate 6-pointed crystalline snowflake sprite texture.
 */
function createSnowflakeSprite() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Soft outer icy halo
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
  halo.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.26, 'rgba(240,248,255,0.68)');
  halo.addColorStop(0.58, 'rgba(215,235,255,0.20)');
  halo.addColorStop(1.0, 'rgba(215,235,255,0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Crisp 6-pointed crystal star core
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size * 0.33);
    ctx.stroke();

    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.16);
    ctx.lineTo(-size * 0.08, -size * 0.24);
    ctx.moveTo(0, -size * 0.16);
    ctx.lineTo(size * 0.08, -size * 0.24);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * 4-point diamond star glint texture for crystal glitter & bokeh sparkles.
 */
function createGlintSprite() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.45);
  core.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  core.addColorStop(0.22, 'rgba(255,244,210,0.82)');
  core.addColorStop(0.55, 'rgba(255,222,155,0.16)');
  core.addColorStop(1.0, 'rgba(255,222,155,0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    const g = ctx.createLinearGradient(0, 0, 0, -size * 0.46);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,242,200,0.35)');
    g.addColorStop(1, 'rgba(255,242,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-2.6, 0);
    ctx.lineTo(0, -size * 0.46);
    ctx.lineTo(2.6, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Soft out-of-focus camera-lens bokeh circle with delicate rim ring.
 */
function createBokehSprite() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.47);
  g.addColorStop(0.0, 'rgba(255,245,220,0.45)');
  g.addColorStop(0.68, 'rgba(255,232,185,0.34)');
  g.addColorStop(0.86, 'rgba(255,240,205,0.52)');
  g.addColorStop(0.95, 'rgba(255,228,170,0.12)');
  g.addColorStop(1.0, 'rgba(255,228,170,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Fine granular snow normal/bump + subtle frost albedo texture.
 */
function createSnowTextures() {
  const size = 512;
  const cCol = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cCol.width = cBump.width = cRough.width = size;
  cCol.height = cBump.height = cRough.height = size;
  const ctxC = cCol.getContext('2d');
  const ctxB = cBump.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const rand = mulberry32(20261225);

  // Subtle radial warm center to crisp frost-blue rim
  const rg = ctxC.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.5);
  rg.addColorStop(0.0, '#fff9ef');
  rg.addColorStop(0.58, '#f4f8ff');
  rg.addColorStop(1.0, '#dce8f7');
  ctxC.fillStyle = rg;
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#b0b0b0';
  ctxR.fillRect(0, 0, size, size);

  // Soft snowdrift pillows
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 24 + rand() * 58;
    const light = rand() > 0.45;
    const gb = ctxB.createRadialGradient(x, y, 1, x, y, r);
    gb.addColorStop(0, light ? 'rgba(225,225,225,0.22)' : 'rgba(42,42,42,0.20)');
    gb.addColorStop(1, 'rgba(128,128,128,0)');
    ctxB.fillStyle = gb;
    ctxB.beginPath();
    ctxB.arc(x, y, r, 0, Math.PI * 2);
    ctxB.fill();
  }

  // Fine sparkly ice crystals in roughness & bump maps
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const b = 105 + Math.floor(rand() * 140);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(x, y, 1.8, 1.8);
    if (rand() > 0.78) {
      // Micro shiny crystal facet (low roughness!)
      ctxR.fillStyle = 'rgb(28,28,28)';
      ctxR.fillRect(x, y, 2, 2);
    }
  }

  const mk = (c, srgb) => {
    const t = new T.CanvasTexture(c);
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = 8;
    return t;
  };
  return {
    map: mk(cCol, true),
    bumpMap: mk(cBump, false),
    roughnessMap: mk(cRough, false),
  };
}

/**
 * Dynamic high-DPI brushed & engraved antique-brass plaque textures (albedo + bump).
 */
function createEngravedPlaquePainter() {
  const W = 1024;
  const H = 320;
  const cCol = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cCol.width = cBump.width = W;
  cCol.height = cBump.height = H;
  const ctxC = cCol.getContext('2d');
  const ctxB = cBump.getContext('2d');

  const map = new T.CanvasTexture(cCol);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new T.CanvasTexture(cBump);
  bumpMap.colorSpace = T.NoColorSpace;
  bumpMap.anisotropy = 8;

  function drawScrollCorner(ctx, cx, cy, sx, sy, color, lw) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(44, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 34);
    ctx.moveTo(10, 10);
    ctx.bezierCurveTo(26, 8, 30, 22, 18, 25);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(8, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function paint(recipient, sender) {
    const rand = mulberry32(88421);

    // 1. Brushed champagne-gold brass surface
    const grad = ctxC.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0.0, '#d8aa54');
    grad.addColorStop(0.28, '#f6d88b');
    grad.addColorStop(0.52, '#e2b660');
    grad.addColorStop(0.76, '#f8de96');
    grad.addColorStop(1.0, '#c7933f');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, 0, W, H);

    ctxB.fillStyle = '#c8c8c8';
    ctxB.fillRect(0, 0, W, H);

    // Fine horizontal brushed-metal hairline sheen
    for (let i = 0; i < 240; i++) {
      const y = rand() * H;
      const alpha = 0.03 + rand() * 0.055;
      ctxC.fillStyle = rand() > 0.5 ? `rgba(255,250,232,${alpha})` : `rgba(92,56,16,${alpha})`;
      ctxC.fillRect(0, y, W, 1.3);
    }

    // Subtle edge bevel shading
    const edge = ctxC.createLinearGradient(0, 0, 0, H);
    edge.addColorStop(0.0, 'rgba(255,248,225,0.45)');
    edge.addColorStop(0.08, 'rgba(255,248,225,0)');
    edge.addColorStop(0.92, 'rgba(65,36,10,0)');
    edge.addColorStop(1.0, 'rgba(65,36,10,0.48)');
    ctxC.fillStyle = edge;
    ctxC.fillRect(0, 0, W, H);

    // Double recessed ornamental frame
    const drawFrame = (ctx, color, lw) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.strokeRect(26, 22, W - 52, H - 44);
      ctx.lineWidth = lw * 0.55;
      ctx.strokeRect(38, 34, W - 76, H - 68);
      drawScrollCorner(ctx, 48, 44, 1, 1, color, lw * 0.72);
      drawScrollCorner(ctx, W - 48, 44, -1, 1, color, lw * 0.72);
      drawScrollCorner(ctx, 48, H - 44, 1, -1, color, lw * 0.72);
      drawScrollCorner(ctx, W - 48, H - 44, -1, -1, color, lw * 0.72);
    };
    drawFrame(ctxC, '#5a3512', 4.5);
    drawFrame(ctxB, '#424242', 5.0);

    // Engraved serif inscription
    const nameClean = (recipient || '').trim();
    const fromClean = (sender || '').trim();
    const mainLine = nameClean ? `For ${nameClean}` : 'Merry Christmas';
    const subLine = fromClean ? `✦  FROM ${fromClean.toUpperCase()}  ✦` : '✦  WINTER KEEPSAKE  ✦';

    const drawText = (ctx, fill, offsetY = 0) => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fill;
      const mainSize = mainLine.length > 16 ? 70 : mainLine.length > 11 ? 82 : 94;
      ctx.font = `italic 600 ${mainSize}px Georgia, "Palatino Linotype", "Times New Roman", serif`;
      ctx.fillText(mainLine, W / 2, H * 0.43 + offsetY, W - 180);

      ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(subLine, W / 2, H * 0.74 + offsetY, W - 210);
    };

    // Highlight catch on bottom lip of engraving + dark recessed bronze-patina ink
    drawText(ctxC, 'rgba(255,246,216,0.62)', 2.4);
    drawText(ctxC, '#3c2109', 0);
    drawText(ctxB, '#202020', 0);

    map.needsUpdate = true;
    bumpMap.needsUpdate = true;
  }

  paint('', '');
  return { map, bumpMap, paint };
}

/**
 * Optical hand-blown crystal glass dome (inner wall + outer Fresnel/specular/dispersion).
 * Center stays crystal-clear (~98% transparent) so the 3D tree inside stays razor-sharp,
 * while curved studio window reflections, diamond Fresnel rim, and collar meniscus gleam.
 */
function createOpticalCrystalDome() {
  const group = new T.Group();
  const phiEnd = Math.acos((SEAT_Y - GLOBE_CENTER_Y) / GLOBE_R);

  // Pass A: Inner glass wall (subtle refracted warm bounce & cool rim)
  const innerGeo = new T.SphereGeometry(GLOBE_R_IN, 72, 48, 0, Math.PI * 2, 0, phiEnd);
  const innerMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    uniforms: {
      uRimCool: { value: new T.Color(0x9bd4ff) },
      uRimWarm: { value: new T.Color(0xffd28b) },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimCool;
      uniform vec3 uRimWarm;
      uniform float uIntensity;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(-vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndv, 0.0001), 3.6);
        float bottomBand = smoothstep(-0.72, -1.16, vLocalPos.y);
        float upperMix = smoothstep(-0.3, 1.2, vLocalPos.y);
        vec3 col = mix(uRimWarm, uRimCool, upperMix) * (0.45 + 0.55 * fresnel);
        col += uRimWarm * bottomBand * 0.42;
        float alpha = (fresnel * 0.22 + bottomBand * 0.12) * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const innerMesh = new T.Mesh(innerGeo, innerMat);
  innerMesh.position.y = GLOBE_CENTER_Y;
  innerMesh.renderOrder = 6;
  group.add(innerMesh);

  // Pass B: Outer optical hand-blown crystal shell
  const outerGeo = new T.SphereGeometry(GLOBE_R, 84, 56, 0, Math.PI * 2, 0, phiEnd);
  const outerMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uRimCool: { value: new T.Color(0xcceaff) },
      uRimWarm: { value: new T.Color(0xffe1a8) },
      uKeyDir: { value: new T.Vector3(-0.46, 0.72, 0.52).normalize() },
      uRimDir: { value: new T.Vector3(0.58, 0.48, -0.66).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uRimCool;
      uniform vec3 uRimWarm;
      uniform vec3 uKeyDir;
      uniform vec3 uRimDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 VN = normalize(vViewNormal);
        float ndv = clamp(dot(N, V), 0.0, 1.0);

        // Dual-exponent Schlick Fresnel for thick optical crystal
        float invNdv = max(1.0 - ndv, 0.0001);
        float fSoft = pow(invNdv, 2.8);
        float fEdge = pow(invNdv, 5.8);
        float fRazor = smoothstep(0.14, 0.02, ndv);

        // Subtle chromatic prism dispersion along grazing crystal rim
        float prism = 0.5 + 0.5 * sin(VN.x * 3.8 + VN.y * 2.6 + uTime * 0.35);
        vec3 prismCol = mix(vec3(0.76, 0.92, 1.0), vec3(1.0, 0.90, 0.74), prism);
        vec3 rimTint = mix(uRimWarm, uRimCool, smoothstep(-0.45, 0.85, VN.y));

        // 1) Iconic curved arched studio window reflection (upper-left shoulder)
        float radXY = length(VN.xy);
        float ang = atan(VN.y, VN.x);
        float winArc = smoothstep(0.52, 0.62, radXY) * (1.0 - smoothstep(0.74, 0.83, radXY));
        float winAng = smoothstep(1.88, 2.04, ang) * (1.0 - smoothstep(2.58, 2.74, ang));
        // Subtle gothic window mullion cross-bar inside the reflection
        float mvD = (ang - 2.31) * 26.0;
        float mhD = (radXY - 0.68) * 32.0;
        float mullionV = 1.0 - 0.52 * exp(-(mvD * mvD));
        float mullionH = 1.0 - 0.45 * exp(-(mhD * mhD));
        float windowRefl = winArc * winAng * mullionV * mullionH;

        // Secondary delicate top-left crescent glint
        float crescent = smoothstep(0.79, 0.86, radXY) * (1.0 - smoothstep(0.89, 0.94, radXY))
                       * smoothstep(1.65, 1.95, ang) * (1.0 - smoothstep(2.65, 2.95, ang));

        // 2) Warm candlelight counter-reflection (lower-right glass cheek)
        float warmArc = smoothstep(0.46, 0.62, radXY) * (1.0 - smoothstep(0.75, 0.88, radXY));
        float warmAng = smoothstep(-0.88, -0.58, ang) * (1.0 - smoothstep(-0.08, 0.22, ang));
        float warmRefl = warmArc * warmAng;

        // 3) World-space razor specular glints that sweep naturally during orbit
        vec3 H1 = normalize(uKeyDir + V);
        vec3 H2 = normalize(uRimDir + V);
        float spec1 = pow(max(dot(N, H1), 0.0001), 190.0) * 1.15;
        float spec2 = pow(max(dot(N, H2), 0.0001), 120.0) * 0.58;

        // 4) Thickened crystal glass base meniscus catching warm internal caustics
        float meniscus = smoothstep(-0.96, -1.16, vLocalPos.y);
        float meniscusRim = meniscus * (0.45 + 0.55 * fSoft);

        vec3 col = vec3(0.0);
        col += rimTint * fSoft * 0.28;
        col += prismCol * fEdge * 0.72;
        col += vec3(0.95, 0.98, 1.0) * fRazor * 0.48;
        col += vec3(0.96, 0.99, 1.0) * windowRefl * 0.78;
        col += vec3(1.0, 0.98, 0.93) * crescent * 0.65;
        col += vec3(1.0, 0.84, 0.58) * warmRefl * 0.36;
        col += vec3(1.0, 0.97, 0.90) * spec1;
        col += vec3(0.78, 0.92, 1.0) * spec2;
        col += vec3(1.0, 0.86, 0.60) * meniscusRim * 0.55;

        // Keep center razor clear (~1.2% haze) so tree & ornaments stay vivid!
        float alpha = 0.012
          + fSoft * 0.14
          + fEdge * 0.34
          + fRazor * 0.22
          + windowRefl * 0.44
          + crescent * 0.38
          + warmRefl * 0.18
          + spec1 * 0.55
          + spec2 * 0.28
          + meniscusRim * 0.34;

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
  const outerMesh = new T.Mesh(outerGeo, outerMat);
  outerMesh.position.y = GLOBE_CENTER_Y;
  outerMesh.renderOrder = 8;
  group.add(outerMesh);

  return { group, innerMat, outerMat };
}

/**
 * Heirloom lathe-turned lacquered mahogany & antique-brass music-box pedestal
 * with 72 pearl beads, wind-up key, and curved 3D engraved brass plaque.
 */
function createHeirloomPedestal(plaquePainter) {
  const group = new T.Group();

  const woodTex = woodTextures('snowglobe-mahogany', {
    base: [72, 22, 28],
    grain: [30, 8, 12],
    hi: [122, 42, 46],
    repeatX: 4,
    repeatY: 1.5,
  });

  const mahoganyMat = new T.MeshPhysicalMaterial({
    map: woodTex.map,
    bumpMap: woodTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: woodTex.roughnessMap,
    roughness: 0.26,
    metalness: 0.06,
    clearcoat: 0.94,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.45,
  });

  const brassMat = new T.MeshPhysicalMaterial({
    color: 0xe6bc6a,
    metalness: 0.92,
    roughness: 0.19,
    clearcoat: 0.38,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.85,
  });

  const antiqueBrassMat = new T.MeshPhysicalMaterial({
    color: 0xc5923d,
    metalness: 0.88,
    roughness: 0.28,
    clearcoat: 0.22,
    envMapIntensity: 1.55,
  });

  // 1. Sculpted Lathe mahogany body (classical ogee, waist, stepped plinth)
  const profile = [
    new T.Vector2(0.0, BASE_BOTTOM_Y),
    new T.Vector2(1.66, BASE_BOTTOM_Y),
    new T.Vector2(1.75, -0.785),
    new T.Vector2(1.78, -0.745),
    new T.Vector2(1.74, -0.695),
    new T.Vector2(1.67, -0.665),
    new T.Vector2(1.69, -0.615),
    new T.Vector2(1.63, -0.565),
    new T.Vector2(1.575, -0.525),
    new T.Vector2(1.54, -0.455),
    new T.Vector2(1.49, -0.355),
    new T.Vector2(1.455, -0.255),
    new T.Vector2(1.475, -0.185),
    new T.Vector2(1.455, -0.115),
    new T.Vector2(1.385, -0.065),
    new T.Vector2(1.315, -0.045),
    new T.Vector2(1.295, -0.005),
    new T.Vector2(1.22, 0.015),
    new T.Vector2(0.0, 0.015),
  ];
  const latheGeo = new T.LatheGeometry(profile, 96);
  const pedBody = new T.Mesh(latheGeo, mahoganyMat);
  pedBody.castShadow = true;
  pedBody.receiveShadow = true;
  group.add(pedBody);

  // 2. Machined brass collar seat hugging the exact glass dome radius (r = 1.251 at y = 0)
  const seatOuter = new T.Mesh(new T.TorusGeometry(1.288, 0.036, 18, 96), brassMat);
  seatOuter.rotation.x = Math.PI / 2;
  seatOuter.position.y = 0.002;
  const seatLip = new T.Mesh(new T.TorusGeometry(1.242, 0.022, 16, 96), antiqueBrassMat);
  seatLip.rotation.x = Math.PI / 2;
  seatLip.position.y = 0.024;
  group.add(seatOuter, seatLip);

  // 3. Swiss pearl-beaded brass filigree collar (72 gleaming micro-pearls)
  const beadCount = 72;
  const beadGeo = new T.SphereGeometry(0.022, 10, 8);
  const beads = new T.InstancedMesh(beadGeo, brassMat, beadCount);
  const dummy = new T.Object3D();
  for (let i = 0; i < beadCount; i++) {
    const a = (i / beadCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 1.382, -0.062, Math.sin(a) * 1.382);
    dummy.scale.set(1, 0.88, 1);
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
  }
  beads.instanceMatrix.needsUpdate = true;
  group.add(beads);

  // 4. Mid-collar and stepped plinth antique-brass trim rings
  const ringMid = new T.Mesh(new T.TorusGeometry(1.472, 0.018, 14, 96), brassMat);
  ringMid.rotation.x = Math.PI / 2;
  ringMid.position.y = -0.185;
  const ringLower = new T.Mesh(new T.TorusGeometry(1.622, 0.022, 14, 96), brassMat);
  ringLower.rotation.x = Math.PI / 2;
  ringLower.position.y = -0.562;
  const ringFoot = new T.Mesh(new T.TorusGeometry(1.768, 0.024, 16, 96), brassMat);
  ringFoot.rotation.x = Math.PI / 2;
  ringFoot.position.y = -0.752;
  group.add(ringMid, ringLower, ringFoot);

  // 5. Soft crimson velvet felt pad at bottom
  const feltPad = new T.Mesh(
    new T.CylinderGeometry(1.68, 1.70, 0.02, 64),
    new T.MeshStandardMaterial({ color: 0x3b0e16, roughness: 0.96, metalness: 0.0 })
  );
  feltPad.position.y = BASE_BOTTOM_Y - 0.005;
  group.add(feltPad);

  // 6. Real Curved 3D Engraved Brass Nameplate hugging the mahogany waist
  const plaqueGroup = new T.Group();
  const arcHalf = 0.34;
  const pTopR = 1.484;
  const pBotR = 1.584;
  const pH = 0.255;
  const pY = -0.382;

  const plaqueFaceGeo = new T.CylinderGeometry(pTopR, pBotR, pH, 36, 1, true, -arcHalf, arcHalf * 2);
  const plaqueFaceMat = new T.MeshPhysicalMaterial({
    map: plaquePainter.map,
    bumpMap: plaquePainter.bumpMap,
    bumpScale: 0.015,
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.35,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.7,
  });
  const plaqueFace = new T.Mesh(plaqueFaceGeo, plaqueFaceMat);
  plaqueFace.position.y = pY;
  plaqueGroup.add(plaqueFace);

  // Subtle brass backing plate + beveled top/bottom curved trim moldings
  const plaqueBackGeo = new T.CylinderGeometry(pTopR - 0.006, pBotR - 0.006, pH + 0.022, 36, 1, true, -arcHalf - 0.014, (arcHalf + 0.014) * 2);
  const plaqueBack = new T.Mesh(plaqueBackGeo, antiqueBrassMat);
  plaqueBack.position.y = pY;
  plaqueGroup.add(plaqueBack);

  const makeCurvedRail = (radius, yPos) => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = -arcHalf - 0.012 + (i / 24) * (arcHalf * 2 + 0.024);
      pts.push(new T.Vector3(Math.sin(a) * radius, yPos, Math.cos(a) * radius));
    }
    return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, 0.013, 8, false), brassMat);
  };
  plaqueGroup.add(makeCurvedRail(pTopR + 0.004, pY + pH / 2 + 0.006));
  plaqueGroup.add(makeCurvedRail(pBotR + 0.004, pY - pH / 2 - 0.006));
  for (const sa of [-1, 1]) {
    const a = sa * (arcHalf + 0.011);
    const sideCurve = new T.LineCurve3(
      new T.Vector3(Math.sin(a) * (pTopR + 0.004), pY + pH / 2 + 0.006, Math.cos(a) * (pTopR + 0.004)),
      new T.Vector3(Math.sin(a) * (pBotR + 0.004), pY - pH / 2 - 0.006, Math.cos(a) * (pBotR + 0.004))
    );
    plaqueGroup.add(new T.Mesh(new T.TubeGeometry(sideCurve, 8, 0.012, 8, false), brassMat));
  }

  // 4 miniature brass corner rivets on the engraved plaque
  const rivetGeo = new T.SphereGeometry(0.014, 10, 8);
  for (const sa of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const a = sa * (arcHalf - 0.045);
      const y = pY + sy * (pH * 0.36);
      const rad = T.MathUtils.lerp(pBotR, pTopR, (sy + 1) * 0.5) + 0.005;
      const rivet = new T.Mesh(rivetGeo, brassMat);
      rivet.position.set(Math.sin(a) * rad, y, Math.cos(a) * rad);
      plaqueGroup.add(rivet);
    }
  }
  group.add(plaqueGroup);

  // 7. Miniature antique-brass music-box wind-up key on the back (-Z)
  const keyGroup = new T.Group();
  keyGroup.position.set(0, -0.39, -1.53);
  const stem = new T.Mesh(new T.CylinderGeometry(0.028, 0.036, 0.16, 16), antiqueBrassMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = -0.07;
  const collar = new T.Mesh(new T.TorusGeometry(0.056, 0.014, 10, 24), brassMat);
  const wingL = new T.Mesh(new T.TorusGeometry(0.075, 0.016, 10, 20), brassMat);
  wingL.position.set(-0.072, 0, -0.155);
  wingL.scale.set(1.15, 0.85, 0.65);
  const wingR = wingL.clone();
  wingR.position.x = 0.072;
  const centerPin = new T.Mesh(new T.SphereGeometry(0.03, 12, 10), brassMat);
  centerPin.position.set(0, 0, -0.155);
  keyGroup.add(stem, collar, wingL, wingR, centerPin);
  group.add(keyGroup);

  return { group, keyGroup };
}

/**
 * Sculpted winter diorama resting inside the crystal dome:
 * - Organic rolling snowdrifts with micro-glitter crystals
 * - Pleated cream & gold tree collar
 * - 5 miniature heirloom wrapped gift boxes with silk ribbons & bows
 * - 2 miniature glowing antique-brass lanterns casting cozy warmth
 * - Soft golden caustic pool on the snow
 */
function createSnowDiorama() {
  const group = new T.Group();
  const snowTex = createSnowTextures();

  // Helper height function for rolling snowdrifts (higher soft mound at center, tapering cleanly into collar)
  const snowHeight = (x, z) => {
    const r = Math.hypot(x, z);
    const t = Math.min(1, r / 1.24);
    const dome = 0.085 * Math.cos(t * Math.PI * 0.5);
    const drift =
      0.024 * Math.sin(x * 2.8 + 0.6) * Math.cos(z * 2.5 - 0.4) +
      0.014 * Math.cos(r * 5.2 - Math.atan2(z, x) * 2.0);
    const edgeFade = 1.0 - Math.pow(t, 3.0);
    return -0.005 + dome + drift * edgeFade;
  };

  // Sculpted snow mound geometry (dense polar mesh)
  const segR = 32;
  const segA = 72;
  const maxR = 1.235;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let ir = 0; ir <= segR; ir++) {
    const frac = ir / segR;
    const rad = frac * maxR;
    for (let ia = 0; ia <= segA; ia++) {
      const a = (ia / segA) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const y = ir === segR ? -0.03 : snowHeight(x, z);
      positions.push(x, y, z);
      uvs.push(0.5 + (x / (maxR * 2)), 0.5 + (z / (maxR * 2)));
    }
  }
  const ringStride = segA + 1;
  for (let ir = 0; ir < segR; ir++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = ir * ringStride + ia;
      const b = a + ringStride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, c, b, a, d, c);
    }
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  snowGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  snowGeo.setIndex(indices);
  snowGeo.computeVertexNormals();

  const snowMat = new T.MeshPhysicalMaterial({
    map: snowTex.map,
    bumpMap: snowTex.bumpMap,
    bumpScale: 0.018,
    roughnessMap: snowTex.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
    sheen: 0.45,
    sheenColor: new T.Color(0xeef6ff),
    sheenRoughness: 0.55,
    clearcoat: 0.14,
    clearcoatRoughness: 0.35,
    envMapIntensity: 0.9,
  });
  const snowMesh = new T.Mesh(snowGeo, snowMat);
  snowMesh.receiveShadow = true;
  group.add(snowMesh);

  // Soft warm golden light pool & tree shadow on the snow under the tree
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 256;
  const pctx = poolCanvas.getContext('2d');
  const pg = pctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  pg.addColorStop(0.0, 'rgba(30,18,12,0.42)');
  pg.addColorStop(0.32, 'rgba(255,198,110,0.34)');
  pg.addColorStop(0.68, 'rgba(255,216,142,0.14)');
  pg.addColorStop(1.0, 'rgba(255,216,142,0.0)');
  pctx.fillStyle = pg;
  pctx.fillRect(0, 0, 256, 256);
  const poolTex = new T.CanvasTexture(poolCanvas);
  poolTex.colorSpace = T.SRGBColorSpace;
  const poolMesh = new T.Mesh(
    new T.CircleGeometry(1.14, 48),
    new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false })
  );
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.y = 0.088;
  group.add(poolMesh);

  // Pleated fabric & brass tree collar snugly around the tree base
  const collar = createTreeCollar();
  collar.scale.setScalar(0.62);
  collar.position.y = -0.075;
  group.add(collar);

  // Micro-glitter snow crystals sparkling across the snowdrift surface
  const sparkleCount = 190;
  const spPos = new Float32Array(sparkleCount * 3);
  const spPhase = new Float32Array(sparkleCount);
  const rand = mulberry32(991225);
  for (let i = 0; i < sparkleCount; i++) {
    const rad = 0.28 + Math.sqrt(rand()) * 0.90;
    const ang = rand() * Math.PI * 2;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    spPos[i * 3] = x;
    spPos[i * 3 + 1] = snowHeight(x, z) + 0.012;
    spPos[i * 3 + 2] = z;
    spPhase[i] = rand() * Math.PI * 2;
  }
  const spGeo = new T.BufferGeometry();
  spGeo.setAttribute('position', new T.BufferAttribute(spPos, 3));
  spGeo.setAttribute('aPhase', new T.BufferAttribute(spPhase, 1));
  const glintTex = createGlintSprite();
  const spMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: glintTex },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = max(0.0, sin(uTime * 2.8 + aPhase * 3.0) * sin(uTime * 1.3 + aPhase));
        vTwinkle = s * s * s;
        gl_PointSize = (18.0 + 36.0 * vTwinkle) * (1.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vTwinkle;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(vec3(0.86, 0.95, 1.0), vec3(1.0, 0.92, 0.72), vTwinkle);
        gl_FragColor = vec4(col, tex.a * (0.18 + 0.82 * vTwinkle));
      }
    `,
  });
  const snowSparkles = new T.Points(spGeo, spMat);
  snowSparkles.renderOrder = 3;
  group.add(snowSparkles);

  // Miniature heirloom wrapped gift boxes nestled around the snow perimeter
  const goldRibbonMat = new T.MeshPhysicalMaterial({
    color: 0xf2c972,
    metalness: 0.78,
    roughness: 0.24,
    clearcoat: 0.4,
  });
  const makeMiniGift = (w, h, d, colorHex, ribbonColor = null) => {
    const g = new T.Group();
    const boxMat = new T.MeshPhysicalMaterial({
      color: colorHex,
      roughness: 0.42,
      metalness: 0.08,
      clearcoat: 0.35,
      sheen: 0.35,
    });
    const ribMat = ribbonColor
      ? new T.MeshPhysicalMaterial({ color: ribbonColor, metalness: 0.35, roughness: 0.32 })
      : goldRibbonMat;
    const body = new T.Mesh(new T.BoxGeometry(w, h, d), boxMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const lid = new T.Mesh(new T.BoxGeometry(w + 0.012, h * 0.22, d + 0.012), boxMat);
    lid.position.y = h * 0.92;
    const r1 = new T.Mesh(new T.BoxGeometry(w * 0.16, h + 0.016, d + 0.018), ribMat);
    r1.position.y = h / 2 + 0.004;
    const r2 = new T.Mesh(new T.BoxGeometry(w + 0.018, h + 0.016, d * 0.16), ribMat);
    r2.position.y = h / 2 + 0.004;
    const bowL = new T.Mesh(new T.TorusGeometry(w * 0.18, 0.009, 8, 16), ribMat);
    bowL.position.set(-w * 0.14, h + 0.025, 0);
    bowL.rotation.z = 0.45;
    const bowR = bowL.clone();
    bowR.position.x = w * 0.14;
    bowR.rotation.z = -0.45;
    g.add(body, lid, r1, r2, bowL, bowR);
    return g;
  };

  const giftSpecs = [
    { a: 0.48, r: 0.88, w: 0.18, h: 0.15, d: 0.18, col: 0x9b1f31, rot: 0.32 },
    { a: 0.72, r: 0.95, w: 0.14, h: 0.11, d: 0.14, col: 0xf4e8d2, rib: 0xb02638, rot: -0.45 },
    { a: 2.35, r: 0.90, w: 0.19, h: 0.14, d: 0.16, col: 0x184e3d, rot: 0.55 },
    { a: 3.72, r: 0.89, w: 0.17, h: 0.16, d: 0.17, col: 0x243b68, rot: -0.25 },
    { a: 5.38, r: 0.92, w: 0.16, h: 0.12, d: 0.19, col: 0x8a1e2e, rot: 0.18 },
  ];
  for (const s of giftSpecs) {
    const x = Math.cos(s.a) * s.r;
    const z = Math.sin(s.a) * s.r;
    const box = makeMiniGift(s.w, s.h, s.d, s.col, s.rib || null);
    box.position.set(x, snowHeight(x, z) - 0.012, z);
    box.rotation.y = s.rot;
    group.add(box);
  }

  // 2 Miniature glowing antique-brass winter lanterns nestled on the snow
  const lanternFrameMat = new T.MeshStandardMaterial({ color: 0xcfa04c, metalness: 0.88, roughness: 0.25 });
  const lanternGlowMat = new T.MeshBasicMaterial({ color: 0xffe4a0 });
  const lanternLights = [];
  const makeMiniLantern = (angle, radius) => {
    const lg = new T.Group();
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const base = new T.Mesh(new T.CylinderGeometry(0.056, 0.068, 0.028, 6), lanternFrameMat);
    base.position.y = 0.014;
    const glass = new T.Mesh(new T.CylinderGeometry(0.044, 0.040, 0.115, 6), lanternGlowMat);
    glass.position.y = 0.085;
    const roof = new T.Mesh(new T.ConeGeometry(0.068, 0.055, 6), lanternFrameMat);
    roof.position.y = 0.168;
    const ring = new T.Mesh(new T.TorusGeometry(0.018, 0.005, 6, 12), lanternFrameMat);
    ring.position.y = 0.205;
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: glintTex,
        color: 0xffd17c,
        transparent: true,
        opacity: 0.65,
        blending: T.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(0.36);
    halo.position.y = 0.095;
    lg.add(base, glass, roof, ring, halo);
    lg.position.set(x, snowHeight(x, z) - 0.008, z);
    group.add(lg);
    lanternLights.push(halo);
  };
  makeMiniLantern(-0.55, 0.94);
  makeMiniLantern(2.85, 0.96);

  return { group, snowHeight, spMat, lanternLights };
}

/**
 * Dual-layer true-spherical snowglobe snowfall & shimmering gold/diamond glitter,
 * with interactive Shake impulse physics strictly contained inside the crystal dome!
 */
function createSphericalParticles(snowHeight) {
  const group = new T.Group();
  const rand = mulberry32(314159);
  const maxR = GLOBE_R_IN - 0.085;

  const sampleInsideSphere = () => {
    for (let tries = 0; tries < 20; tries++) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const rr = Math.cbrt(rand()) * maxR;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      const x = rr * s * Math.cos(theta);
      const y = GLOBE_CENTER_Y + rr * u;
      const z = rr * s * Math.sin(theta);
      if (y > snowHeight(x, z) + 0.08) return [x, y, z, theta, Math.hypot(x, z)];
    }
    return [0, GLOBE_CENTER_Y + 0.5, 0, 0, 0.2];
  };

  // Layer 1: 320 delicate crystalline snowflakes
  const SNOW_N = 320;
  const sPos = new Float32Array(SNOW_N * 3);
  const sSize = new Float32Array(SNOW_N);
  const sPhase = new Float32Array(SNOW_N);
  const sSpeed = new Float32Array(SNOW_N);
  const sRad = new Float32Array(SNOW_N);
  const sAng = new Float32Array(SNOW_N);

  for (let i = 0; i < SNOW_N; i++) {
    const [x, y, z, theta, hr] = sampleInsideSphere();
    sPos[i * 3] = x;
    sPos[i * 3 + 1] = y;
    sPos[i * 3 + 2] = z;
    sSize[i] = 0.65 + rand() * 1.15;
    sPhase[i] = rand() * Math.PI * 2;
    sSpeed[i] = 0.22 + rand() * 0.48;
    sRad[i] = Math.max(0.14, hr);
    sAng[i] = theta;
  }

  const sGeo = new T.BufferGeometry();
  sGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aSize', new T.BufferAttribute(sSize, 1));
  sGeo.setAttribute('aPhase', new T.BufferAttribute(sPhase, 1));
  const snowMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uMap: { value: createSnowflakeSprite() },
      uColor: { value: new T.Color(0xf6fbff) },
      uScale: { value: 1.0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uScale;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vAlpha = 0.62 + 0.38 * sin(uTime * 1.8 + aPhase);
        gl_PointSize = aSize * uScale * 44.0 * (1.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(uColor * t.rgb, t.a * vAlpha * 0.88);
      }
    `,
  });
  const snowPoints = new T.Points(sGeo, snowMat);
  snowPoints.renderOrder = 5;
  group.add(snowPoints);

  // Layer 2: 170 shimmering gold-leaf & diamond snowglobe glitter specks
  const GLIT_N = 170;
  const gPos = new Float32Array(GLIT_N * 3);
  const gPhase = new Float32Array(GLIT_N);
  const gSpeed = new Float32Array(GLIT_N);
  const gRad = new Float32Array(GLIT_N);
  const gAng = new Float32Array(GLIT_N);

  for (let i = 0; i < GLIT_N; i++) {
    const [x, y, z, theta, hr] = sampleInsideSphere();
    gPos[i * 3] = x;
    gPos[i * 3 + 1] = y;
    gPos[i * 3 + 2] = z;
    gPhase[i] = rand() * Math.PI * 2;
    gSpeed[i] = 0.30 + rand() * 0.55;
    gRad[i] = Math.max(0.18, hr);
    gAng[i] = theta;
  }

  const gGeo = new T.BufferGeometry();
  gGeo.setAttribute('position', new T.BufferAttribute(gPos, 3));
  gGeo.setAttribute('aPhase', new T.BufferAttribute(gPhase, 1));
  const glitMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uMap: { value: createGlintSprite() },
      uColorA: { value: new T.Color(0xffe192) },
      uColorB: { value: new T.Color(0xffffff) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vFlash;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float f = 0.5 + 0.5 * sin(uTime * 4.2 + aPhase * 5.0);
        vFlash = pow(max(0.0001, f), 2.6);
        gl_PointSize = (18.0 + 36.0 * vFlash) * (1.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vFlash;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(uColorA, uColorB, vFlash);
        gl_FragColor = vec4(col, t.a * (0.28 + 0.72 * vFlash));
      }
    `,
  });
  const glitterPoints = new T.Points(gGeo, glitMat);
  glitterPoints.renderOrder = 5;
  group.add(glitterPoints);

  let shakeEnergy = 0.35; // gentle welcoming flurry on first load!

  function shake(strength = 1.0) {
    shakeEnergy = Math.min(2.2, shakeEnergy + strength);
  }

  function update(dt, clock, themeKey) {
    shakeEnergy *= Math.exp(-dt * 0.55);
    const swirlBoost = 1.0 + shakeEnergy * 3.8;
    const isGlobe = themeKey === 'snowglobe';
    const isRising = themeKey === 'aurora';
    snowMat.uniforms.uTime.value = clock;
    glitMat.uniforms.uTime.value = clock;

    const stepLayer = (geo, angArr, radArr, speedArr, phaseArr, count, baseDrift) => {
      const attr = geo.getAttribute('position');
      for (let i = 0; i < count; i++) {
        const sp = speedArr[i];
        const ph = phaseArr[i];
        angArr[i] += dt * (isGlobe ? 0.32 : 0.20) * sp * swirlBoost;
        let y = attr.getY(i);

        // When shaken, particles lift in a dreamy vortex then gently float down
        const lift = shakeEnergy * 0.95 * (0.45 + 0.55 * Math.sin(ph + clock * 2.4));
        const vy = isRising ? (baseDrift * sp + lift * 0.4) : (-baseDrift * sp + lift);
        y += vy * dt;

        // Horizontal flutter
        let r = radArr[i] + Math.sin(clock * 1.4 + ph) * 0.05;
        if (isGlobe) {
          // Strict spherical containment inside crystal dome!
          const dy = y - GLOBE_CENTER_Y;
          if (y < 0.14) {
            y = GLOBE_CENTER_Y + maxR * (0.58 + 0.36 * ((ph % 1.0 + 1.0) % 1.0));
          } else if (y > GLOBE_CENTER_Y + maxR - 0.04) {
            y = GLOBE_CENTER_Y + maxR - 0.06;
          }
          const dyClamped = T.MathUtils.clamp(y - GLOBE_CENTER_Y, -maxR + 0.05, maxR - 0.05);
          const maxHoriz = Math.sqrt(Math.max(0.02, maxR * maxR - dyClamped * dyClamped));
          r = Math.min(r, maxHoriz * 0.96);
        } else {
          if (y < 0.12) y = 2.75;
          if (y > 2.80) y = 0.14;
          r = Math.min(r * 1.25, 2.25);
        }

        const a = angArr[i];
        attr.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
      }
      attr.needsUpdate = true;
    };

    stepLayer(sGeo, sAng, sRad, sSpeed, sPhase, SNOW_N, 0.22);
    stepLayer(gGeo, gAng, gRad, gSpeed, gPhase, GLIT_N, 0.16);
  }

  return { group, snowMat, glitMat, shake, update };
}

/**
 * Luxury gallery tabletop (polished dark walnut-obsidian surface, contact shadow,
 * warm crystal caustic ring) + depth bokeh backdrop + optional Aurora curtains.
 */
function createGalleryStage() {
  const group = new T.Group();

  // 1. Seamless gradient velvet backdrop dome
  const bgMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new T.Color(0x0b151e) },
      uMid: { value: new T.Color(0x16292f) },
      uBot: { value: new T.Color(0x090609) },
      uGlow: { value: new T.Color(0x3a281d) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      uniform vec3 uGlow;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uBot, uMid, smoothstep(0.18, 0.54, h));
        col = mix(col, uTop, smoothstep(0.54, 0.92, h));
        float hd = (vDir.y - 0.02) * 3.8;
        float horizonGlow = exp(-(hd * hd));
        col += uGlow * horizonGlow * 0.42;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const bgDome = new T.Mesh(new T.SphereGeometry(22, 32, 24), bgMat);
  group.add(bgDome);

  // 2. Polished dark display tabletop catching warm specular highlights
  const tableMat = new T.MeshPhysicalMaterial({
    color: 0x130e10,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.15,
  });
  const tableDisc = new T.Mesh(new T.CylinderGeometry(13.0, 13.0, 0.06, 64), tableMat);
  tableDisc.position.y = BASE_BOTTOM_Y - 0.042;
  tableDisc.receiveShadow = true;
  group.add(tableDisc);

  // Rich soft contact shadow directly under the pedestal
  const shadowMesh = new T.Mesh(
    new T.PlaneGeometry(4.5, 4.5),
    new T.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = BASE_BOTTOM_Y - 0.008;
  group.add(shadowMesh);

  // Delicate golden crystal-refraction caustic ring resting on the tabletop around the pedestal
  const causticsCanvas = document.createElement('canvas');
  causticsCanvas.width = causticsCanvas.height = 512;
  const cctx = causticsCanvas.getContext('2d');
  const cg = cctx.createRadialGradient(256, 256, 130, 256, 256, 248);
  cg.addColorStop(0.0, 'rgba(255,212,132,0.0)');
  cg.addColorStop(0.28, 'rgba(255,210,130,0.22)');
  cg.addColorStop(0.50, 'rgba(182,226,255,0.14)');
  cg.addColorStop(0.75, 'rgba(255,200,115,0.07)');
  cg.addColorStop(1.0, 'rgba(255,200,115,0.0)');
  cctx.fillStyle = cg;
  cctx.fillRect(0, 0, 512, 512);
  const causticTex = new T.CanvasTexture(causticsCanvas);
  causticTex.colorSpace = T.SRGBColorSpace;
  const causticMesh = new T.Mesh(
    new T.PlaneGeometry(6.2, 6.2),
    new T.MeshBasicMaterial({
      map: causticTex,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  );
  causticMesh.rotation.x = -Math.PI / 2;
  causticMesh.position.y = BASE_BOTTOM_Y - 0.005;
  group.add(causticMesh);

  // 3. Soft floating out-of-focus warm gallery bokeh orbs in the background
  const BOKEH_N = 34;
  const bPos = new Float32Array(BOKEH_N * 3);
  const bSize = new Float32Array(BOKEH_N);
  const bPhase = new Float32Array(BOKEH_N);
  const rand = mulberry32(7719);
  for (let i = 0; i < BOKEH_N; i++) {
    const a = (i / BOKEH_N) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const rad = 5.4 + rand() * 5.2;
    const y = -0.2 + rand() * 5.2;
    bPos[i * 3] = Math.cos(a) * rad;
    bPos[i * 3 + 1] = y;
    bPos[i * 3 + 2] = Math.sin(a) * rad;
    bSize[i] = 0.7 + rand() * 1.45;
    bPhase[i] = rand() * Math.PI * 2;
  }
  const bGeo = new T.BufferGeometry();
  bGeo.setAttribute('position', new T.BufferAttribute(bPos, 3));
  bGeo.setAttribute('aSize', new T.BufferAttribute(bSize, 1));
  bGeo.setAttribute('aPhase', new T.BufferAttribute(bPhase, 1));
  const bokehMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      uMap: { value: createBokehSprite() },
      uColorA: { value: new T.Color(0xffd280) },
      uColorB: { value: new T.Color(0x90c8ff) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      varying float vMix;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.35 + aPhase) * 0.16;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vMix = 0.5 + 0.5 * sin(aPhase * 2.3);
        vAlpha = 0.22 + 0.20 * sin(uTime * 0.8 + aPhase);
        gl_PointSize = aSize * 340.0 * (1.0 / max(2.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vMix;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col, t.a * vAlpha);
      }
    `,
  });
  const bokehPoints = new T.Points(bGeo, bokehMat);
  bokehPoints.renderOrder = 1;
  group.add(bokehPoints);

  // 4. Shimmering 3D Aurora ribbon curtain (visible in 'aurora' theme)
  const auroraGeo = new T.CylinderGeometry(6.8, 7.4, 4.4, 72, 12, true);
  const auroraMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float wave = sin(vUv.x * 24.0 + uTime * 0.7) * 0.5 + 0.5;
        float wave2 = sin(vUv.x * 38.0 - uTime * 0.45 + vUv.y * 3.0) * 0.5 + 0.5;
        float curtains = pow(max(0.0001, wave * 0.65 + wave2 * 0.35), 2.2);
        float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
        vec3 col = mix(vec3(0.18, 0.96, 0.72), vec3(0.42, 0.54, 1.0), vUv.y);
        gl_FragColor = vec4(col * curtains * vert, curtains * vert * 0.36);
      }
    `,
  });
  const auroraMesh = new T.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.y = 2.6;
  auroraMesh.visible = false;
  group.add(auroraMesh);

  return { group, bgMat, bokehMat, causticMesh, auroraMesh, auroraMat };
}

/**
 * Assemble the complete heirloom 3D Crystal Snowglobe theater components.
 */
export function createCrystalSnowglobe(stageRoot) {
  const plaquePainter = createEngravedPlaquePainter();
  const gallery = createGalleryStage();
  const pedestal = createHeirloomPedestal(plaquePainter);
  const diorama = createSnowDiorama();
  const dome = createOpticalCrystalDome();
  const particles = createSphericalParticles(diorama.snowHeight);

  stageRoot.add(gallery.group);
  stageRoot.add(pedestal.group);
  stageRoot.add(diorama.group);
  stageRoot.add(dome.group);
  stageRoot.add(particles.group);

  function setEngraving(recipient, sender) {
    plaquePainter.paint(recipient, sender);
  }

  function applyTheme(themeKey) {
    const isGlobe = themeKey === 'snowglobe';
    dome.group.visible = isGlobe;
    gallery.causticMesh.visible = isGlobe;
    gallery.auroraMesh.visible = themeKey === 'aurora';

    if (themeKey === 'snowglobe') {
      gallery.bgMat.uniforms.uTop.value.setHex(0x0b1722);
      gallery.bgMat.uniforms.uMid.value.setHex(0x162b30);
      gallery.bgMat.uniforms.uBot.value.setHex(0x090609);
      gallery.bgMat.uniforms.uGlow.value.setHex(0x472d1c);
      gallery.bokehMat.uniforms.uColorA.value.setHex(0xffd282);
      gallery.bokehMat.uniforms.uColorB.value.setHex(0x90caff);
      particles.snowMat.uniforms.uColor.value.setHex(0xf5fbff);
      particles.snowMat.uniforms.uScale.value = 1.0;
      particles.glitMat.uniforms.uColorA.value.setHex(0xffe192);
      particles.glitMat.uniforms.uColorB.value.setHex(0xffffff);
    } else if (themeKey === 'aurora') {
      gallery.bgMat.uniforms.uTop.value.setHex(0x071324);
      gallery.bgMat.uniforms.uMid.value.setHex(0x0e2a38);
      gallery.bgMat.uniforms.uBot.value.setHex(0x050912);
      gallery.bgMat.uniforms.uGlow.value.setHex(0x1a5a52);
      gallery.bokehMat.uniforms.uColorA.value.setHex(0x78ffd6);
      gallery.bokehMat.uniforms.uColorB.value.setHex(0x88b4ff);
      particles.snowMat.uniforms.uColor.value.setHex(0xb4ffea);
      particles.snowMat.uniforms.uScale.value = 1.08;
      particles.glitMat.uniforms.uColorA.value.setHex(0x88ffd6);
      particles.glitMat.uniforms.uColorB.value.setHex(0xfff0b5);
    } else if (themeKey === 'fireside') {
      gallery.bgMat.uniforms.uTop.value.setHex(0x1e0e14);
      gallery.bgMat.uniforms.uMid.value.setHex(0x34171c);
      gallery.bgMat.uniforms.uBot.value.setHex(0x0e0608);
      gallery.bgMat.uniforms.uGlow.value.setHex(0x7a3818);
      gallery.bokehMat.uniforms.uColorA.value.setHex(0xffb862);
      gallery.bokehMat.uniforms.uColorB.value.setHex(0xff7d45);
      particles.snowMat.uniforms.uColor.value.setHex(0xffe0a8);
      particles.snowMat.uniforms.uScale.value = 1.05;
      particles.glitMat.uniforms.uColorA.value.setHex(0xffc066);
      particles.glitMat.uniforms.uColorB.value.setHex(0xfff2cc);
    } else {
      // champagne
      gallery.bgMat.uniforms.uTop.value.setHex(0x1a111d);
      gallery.bgMat.uniforms.uMid.value.setHex(0x2d1b28);
      gallery.bgMat.uniforms.uBot.value.setHex(0x0b070c);
      gallery.bgMat.uniforms.uGlow.value.setHex(0x6b4720);
      gallery.bokehMat.uniforms.uColorA.value.setHex(0xffe08a);
      gallery.bokehMat.uniforms.uColorB.value.setHex(0xffb8d0);
      particles.snowMat.uniforms.uColor.value.setHex(0xfff0c2);
      particles.snowMat.uniforms.uScale.value = 1.12;
      particles.glitMat.uniforms.uColorA.value.setHex(0xffd76e);
      particles.glitMat.uniforms.uColorB.value.setHex(0xffffff);
    }
  }

  function update(dt, clock, themeKey) {
    dome.outerMat.uniforms.uTime.value = clock;
    diorama.spMat.uniforms.uTime.value = clock;
    gallery.bokehMat.uniforms.uTime.value = clock;
    gallery.auroraMat.uniforms.uTime.value = clock;
    // Gentle music-box wind-up key rotation & warm lantern candle flicker
    pedestal.keyGroup.rotation.z = clock * 0.45;
    for (let i = 0; i < diorama.lanternLights.length; i++) {
      const flick = 0.56 + 0.14 * Math.sin(clock * 5.2 + i * 2.1) + 0.06 * Math.sin(clock * 11.7 + i);
      diorama.lanternLights[i].material.opacity = flick;
      diorama.lanternLights[i].scale.setScalar(0.32 + flick * 0.08);
    }
    particles.update(dt, clock, themeKey);
  }

  return {
    setEngraving,
    applyTheme,
    shake: particles.shake,
    update,
  };
}
