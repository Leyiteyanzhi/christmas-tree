import * as T from '../studio/vendor/three.js';
import {
  cobblestoneTextures,
  plazaPlinthTexture,
  woodTextures,
  plasterTextures,
  alpineVistaTexture,
  chaletInteriorTexture,
  signTexture,
  wallWashTexture,
  awningTexture,
  glowSpriteTexture,
  contactShadowTexture,
} from '../studio/textures.js';
import { buildProceduralOrnament } from '../studio/ornaments.js';
import {
  PLINTH_TOP,
  CROWN_BASE,
  CROWN_TOP,
  TREE_HEIGHT,
  STAR_Y,
  crownRadiusAt,
} from './tree-layout.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMesh(geo, mat, { pos, rot, scale, receive = true } = {}) {
  const m = new T.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale !== undefined) {
    if (typeof scale === 'number') m.scale.setScalar(scale);
    else m.scale.set(scale[0], scale[1], scale[2]);
  }
  m.receiveShadow = receive;
  return m;
}

function addGlow(parent, x, y, z, color, scale, opacity = 0.72) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: glowSpriteTexture(),
      color,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  );
  s.position.set(x, y, z);
  s.scale.setScalar(scale);
  parent.add(s);
  return s;
}

function addLightWash(parent, x, y, z, w, h, color, opacity = 0.34, rot = [-Math.PI / 2, 0, 0]) {
  const mat = new T.MeshBasicMaterial({
    map: wallWashTexture(),
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const p = makeMesh(new T.PlaneGeometry(w, h), mat, { pos: [x, y, z], rot, receive: false });
  parent.add(p);
  return p;
}

/**
 * True 3D volumetric conifer shoot geometry (4 staggered whorls of 3D diamond-prism needle tufts).
 * Bright botanical vertex colors (0x526348 -> 0xd2e4b8) multiply cleanly with per-instance foliage shades
 * so the giant spruce looks lush, feathery, and sunlit from every 360° angle!
 */
function createConiferShootGeometry() {
  const positions = [];
  const normals = [];
  const colors = [];

  const pushTri = (a, b, c, ca, cb, cc) => {
    const ab = new T.Vector3().subVectors(b, a);
    const ac = new T.Vector3().subVectors(c, a);
    const n = new T.Vector3().crossVectors(ab, ac).normalize();
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  const addNeedleTuft = (origin, dir, up, length, width, thickness, cBase, cTip) => {
    const fwd = dir.clone().normalize();
    const right = new T.Vector3().crossVectors(fwd, up);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const realUp = new T.Vector3().crossVectors(right, fwd).normalize();

    const mid = origin.clone().addScaledVector(fwd, length * 0.42);
    const tip = origin.clone().addScaledVector(fwd, length);
    const leftPt = mid.clone().addScaledVector(right, -width * 0.5).addScaledVector(realUp, -thickness * 0.3);
    const rightPt = mid.clone().addScaledVector(right, width * 0.5).addScaledVector(realUp, -thickness * 0.3);
    const ridgePt = mid.clone().addScaledVector(realUp, thickness);
    const cMid = cBase.clone().lerp(cTip, 0.52);

    pushTri(origin, leftPt, ridgePt, cBase, cMid, cMid);
    pushTri(origin, ridgePt, rightPt, cBase, cMid, cMid);
    pushTri(leftPt, tip, ridgePt, cMid, cTip, cMid);
    pushTri(ridgePt, tip, rightPt, cMid, cTip, cMid);
  };

  const stemCol = new T.Color(0x3e523a);
  const tipCol = new T.Color(0xd8ebb9);
  const upRef = new T.Vector3(0, 1, 0);

  // 5 dense feathery whorls of slender 3D pine-needle clusters (authentic fine Norway spruce texture!)
  const rings = [
    { z: 0.02, count: 6, len: 0.48, spread: 0.88, width: 0.145, thick: 0.052, phase: 0.0 },
    { z: 0.22, count: 6, len: 0.50, spread: 0.78, width: 0.140, thick: 0.050, phase: 0.52 },
    { z: 0.44, count: 6, len: 0.46, spread: 0.66, width: 0.132, thick: 0.046, phase: 0.26 },
    { z: 0.66, count: 5, len: 0.39, spread: 0.50, width: 0.118, thick: 0.042, phase: 0.78 },
    { z: 0.84, count: 4, len: 0.30, spread: 0.30, width: 0.100, thick: 0.036, phase: 0.15 },
  ];

  for (const ring of rings) {
    const o = new T.Vector3(0, 0, ring.z);
    for (let i = 0; i < ring.count; i++) {
      const a = ring.phase + (i / ring.count) * Math.PI * 2;
      const radial = Math.sin(ring.spread);
      const forward = Math.cos(ring.spread);
      const dir = new T.Vector3(Math.cos(a) * radial, Math.sin(a) * radial, forward);
      addNeedleTuft(o, dir, upRef, ring.len, ring.width, ring.thick, stemCol, tipCol);
    }
  }
  addNeedleTuft(new T.Vector3(0, 0, 0.90), new T.Vector3(0, 0.05, 1), upRef, 0.28, 0.095, 0.036, stemCol, tipCol);

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function createBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rand = seeded(611);
  ctx.fillStyle = '#3a2417';
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 280; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    const h = 14 + rand() * 34;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(22,12,7,0.45)' : 'rgba(92,62,40,0.32)';
    ctx.fillRect(x, y, 2 + rand() * 4, h);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 6);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Lush 3D evergreen pine garland with red holly berries & warm fairy lights for chalets & plinth.
 */
function createPineGarland(length, sag, evergreenMat, berryMat, lit = true) {
  const g = new T.Group();
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    pts.push(new T.Vector3((f - 0.5) * length, -Math.sin(f * Math.PI) * sag, 0));
  }
  const curve = new T.CatmullRomCurve3(pts);
  g.add(makeMesh(new T.TubeGeometry(curve, 20, 0.085, 6, false), evergreenMat));
  const tuftGeo = new T.ConeGeometry(0.11, 0.28, 5);
  for (let i = 0; i <= 16; i++) {
    const p = curve.getPoint(i / 16);
    g.add(makeMesh(tuftGeo, evergreenMat, {
      pos: [p.x, p.y, 0.04],
      rot: [0.4, 0, (i % 2 === 0 ? 1 : -1) * 0.55],
    }));
    if (i % 4 === 2) {
      g.add(makeMesh(new T.SphereGeometry(0.045, 7, 6), berryMat, { pos: [p.x, p.y - 0.02, 0.11] }));
    }
    if (lit && i % 3 === 1) {
      addGlow(g, p.x, p.y - 0.03, 0.13, 0xffcf78, 0.62, 0.65);
    }
  }
  return g;
}

/**
 * Baroque Layered 3D Gold Summit Star (5-point primary diamond star + secondary crystal sunburst rays).
 */
function createSummitStar() {
  const g = new T.Group();
  const goldMat = new T.MeshPhysicalMaterial({
    color: 0xffd56e,
    metalness: 0.80,
    roughness: 0.18,
    clearcoat: 0.72,
    emissive: new T.Color(0xffbe48),
    emissiveIntensity: 0.68,
    envMapIntensity: 2.0,
  });
  const crystalMat = new T.MeshPhysicalMaterial({
    color: 0xfff4d4,
    metalness: 0.35,
    roughness: 0.10,
    clearcoat: 1.0,
    emissive: new T.Color(0xffe094),
    emissiveIntensity: 0.55,
    envMapIntensity: 2.0,
  });

  // Faceted 5-point main star
  const buildFacetStar = (outerR, innerR, depth) => {
    const verts = [];
    const ring = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outerR : innerR;
      ring.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    }
    for (let i = 0; i < 10; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % 10];
      verts.push(0, 0, depth, ...a, ...b);
      verts.push(0, 0, -depth, ...b, ...a);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const mainStar = new T.Mesh(buildFacetStar(1.18, 0.48, 0.38), goldMat);
  const crossStar = new T.Mesh(buildFacetStar(0.86, 0.32, 0.28), crystalMat);
  crossStar.rotation.z = Math.PI / 5;
  crossStar.rotation.y = Math.PI / 2;

  const starSpin = new T.Group();
  starSpin.add(mainStar, crossStar);
  g.add(starSpin);

  // Sculpted spiral brass finial mount
  const mount = new T.Mesh(new T.CylinderGeometry(0.09, 0.22, 0.92, 12), goldMat);
  mount.position.y = -1.02;
  const collar = new T.Mesh(new T.TorusGeometry(0.24, 0.045, 8, 24), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.58;
  g.add(mount, collar);

  // Soft radiant crown aura + warm summit glow
  const aura = addGlow(g, 0, 0, 0, 0xffd880, 5.8, 0.72);
  g.position.set(0, STAR_Y, 0);
  return { group: g, starSpin, aura };
}

/**
 * Build the lush botanical 20.5m Giant Norway Spruce + Grand European Christmas Market Plaza.
 */
export function buildWorldTreeEnvironment(scene) {
  const rand = seeded(20261225);
  const root = new T.Group();
  scene.add(root);

  // Shared PBR materials matching the single-player 3D studio's high-craft palette
  const cobble = cobblestoneTextures();
  cobble.map.repeat.set(22, 22);
  cobble.roughnessMap.repeat.set(22, 22);
  cobble.bumpMap.repeat.set(22, 22);

  const brassMat = new T.MeshStandardMaterial({ color: 0xd9aa58, metalness: 0.82, roughness: 0.26, envMapIntensity: 1.55 });
  const ironMat = new T.MeshStandardMaterial({ color: 0x1a2129, metalness: 0.82, roughness: 0.40 });
  const darkTimberTex = woodTextures('wt-chalet-dark', { base: [62, 39, 24], grain: [24, 14, 8], hi: [98, 66, 40], repeatX: 2, repeatY: 2 });
  const darkTimber = new T.MeshStandardMaterial({ map: darkTimberTex.map, bumpMap: darkTimberTex.bumpMap, bumpScale: 0.02, roughness: 0.70 });
  const warmTimberTex = woodTextures('wt-chalet-warm', { base: [110, 72, 42], grain: [52, 30, 16], hi: [152, 106, 66], repeatX: 2, repeatY: 1 });
  const warmTimber = new T.MeshStandardMaterial({ map: warmTimberTex.map, bumpMap: warmTimberTex.bumpMap, bumpScale: 0.02, roughness: 0.64 });
  const stuccoTex = plasterTextures('wt-chalet-stucco', '#efe4cf', '#dfd0b4', 2, 1);
  const stucco = new T.MeshStandardMaterial({ map: stuccoTex.map, bumpMap: stuccoTex.bumpMap, bumpScale: 0.015, roughness: 0.85 });
  const snowMat = new T.MeshStandardMaterial({ color: 0xebf2fb, roughness: 0.58, metalness: 0.06, envMapIntensity: 1.05 });
  const icicleMat = new T.MeshPhysicalMaterial({ color: 0xdff0ff, roughness: 0.08, clearcoat: 1.0, metalness: 0.16, envMapIntensity: 1.85 });
  const evergreenMat = new T.MeshStandardMaterial({ color: 0x194230, roughness: 0.80 });
  const berryMat = new T.MeshPhysicalMaterial({ color: 0xb8222a, roughness: 0.24, clearcoat: 0.85 });
  const lanternGlass = new T.MeshStandardMaterial({ color: 0xffe9b8, emissive: 0xffb34e, emissiveIntensity: 1.95, roughness: 0.18 });
  const stonePlinthMat = new T.MeshStandardMaterial({ color: 0x7a8596, roughness: 0.72, metalness: 0.06 });

  // ============================================================================
  // 1. STARLIT TWILIGHT AURORA SKY DOME + 360° PAINTERLY ALPINE VILLAGE PANORAMA
  // ============================================================================
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 zenith = vec3(0.03, 0.06, 0.16);
        vec3 mid = vec3(0.07, 0.14, 0.29);
        vec3 horizon = vec3(0.16, 0.24, 0.39);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.34, h));
        col = mix(col, zenith, smoothstep(0.34, 0.88, h));
        float ribbon = sin(vDir.x * 3.1 + uTime * 0.14) * cos(vDir.z * 2.4 - uTime * 0.09);
        float band = smoothstep(0.18, 0.46, h) * (1.0 - smoothstep(0.46, 0.78, h));
        col += vec3(0.07, 0.20, 0.25) * max(0.0, ribbon) * band * 0.62;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  root.add(makeMesh(new T.SphereGeometry(125, 32, 20), skyMat, { receive: false }));

  // Seamless 360° illustrated nocturnal Alpine mountains & warm snowy village backdrop (ZERO ugly low-poly cones!)
  const panoramaMat = new T.MeshBasicMaterial({
    map: alpineVistaTexture('panorama'),
    side: T.BackSide,
    fog: true,
  });
  root.add(makeMesh(new T.CylinderGeometry(74, 74, 42, 60, 1, true), panoramaMat, {
    pos: [0, 18.5, 0],
    receive: false,
  }));

  // Twinkling winter starfield
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starScale = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = 0.26 + rand() * 1.15;
    const rad = 96;
    starPos[i * 3] = rad * Math.cos(phi) * Math.sin(theta);
    starPos[i * 3 + 1] = rad * Math.sin(phi) + 8;
    starPos[i * 3 + 2] = rad * Math.cos(phi) * Math.cos(theta);
    starPhase[i] = rand() * Math.PI * 2;
    starScale[i] = 0.7 + rand() * 1.25;
  }
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new T.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aScale', new T.BufferAttribute(starScale, 1));
  const starMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aPhase; attribute float aScale; uniform float uTime; varying float vA;
      void main() {
        vA = 0.45 + 0.55 * sin(uTime * 1.8 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aScale * 4.2, 1.8, 6.2);
      }
    `,
    fragmentShader: `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        gl_FragColor = vec4(0.92, 0.96, 1.0, pow(1.0 - r * 2.0, 2.0) * vA);
      }
    `,
  });
  root.add(new T.Points(starGeo, starMat));

  // Luminous crescent moon overhead
  root.add(makeMesh(new T.SphereGeometry(2.1, 20, 16), new T.MeshBasicMaterial({ color: 0xfbf4e0 }), {
    pos: [-28, 36, -54],
    receive: false,
  }));
  addGlow(root, -28, 36, -52, 0xa8d2ff, 18.5, 0.36);

  // ============================================================================
  // 2. SNOW-DUSTED EUROPEAN COBBLESTONE PIAZZA & MONUMENTAL MEDALLION PLINTH
  // ============================================================================
  const cobbleMat = new T.MeshStandardMaterial({
    map: cobble.map,
    roughnessMap: cobble.roughnessMap,
    bumpMap: cobble.bumpMap,
    bumpScale: 0.032,
    roughness: 0.72,
    metalness: 0.08,
    envMapIntensity: 1.05,
  });
  root.add(makeMesh(new T.CircleGeometry(76, 64), cobbleMat, { pos: [0, 0, 0], rot: [-Math.PI / 2, 0, 0] }));

  // Soft contact shadow grounding the grand plinth
  root.add(makeMesh(
    new T.PlaneGeometry(18.0, 18.0),
    new T.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, opacity: 0.62, depthWrite: false }),
    { pos: [0, 0.015, 0], rot: [-Math.PI / 2, 0, 0], receive: false }
  ));

  // Dressed limestone octagonal stepped monument plinth + medallion top + brass rail (refined human-scale steps!)
  root.add(makeMesh(new T.CylinderGeometry(7.35, 7.75, 0.28, 16), stonePlinthMat, { pos: [0, 0.14, 0] }));
  root.add(makeMesh(new T.CylinderGeometry(6.65, 6.95, 0.36, 16), stonePlinthMat, { pos: [0, 0.46, 0] }));
  root.add(makeMesh(
    new T.CylinderGeometry(6.40, 6.50, 0.64, 48),
    new T.MeshStandardMaterial({ map: plazaPlinthTexture(), roughness: 0.64, metalness: 0.08, envMapIntensity: 1.05 }),
    { pos: [0, 0.96, 0] }
  ));
  root.add(makeMesh(new T.TorusGeometry(6.46, 0.06, 10, 64), brassMat, { pos: [0, PLINTH_TOP, 0], rot: [Math.PI / 2, 0, 0] }));
  root.add(makeMesh(new T.TorusGeometry(7.02, 0.10, 8, 48), snowMat, { pos: [0, 0.65, 0], rot: [Math.PI / 2, 0, 0] }));

  // 10 Human-scale Warm Uplight Bollards (~0.78m tall) reinforcing the massive 20.5m tree scale!
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    const bx = Math.cos(a) * 7.45;
    const bz = Math.sin(a) * 7.45;
    const bol = new T.Group();
    bol.position.set(bx, 0.26, bz);
    bol.add(makeMesh(new T.CylinderGeometry(0.085, 0.115, 0.56, 12), ironMat, { pos: [0, 0.28, 0] }));
    bol.add(makeMesh(new T.CylinderGeometry(0.075, 0.075, 0.15, 12), lanternGlass, { pos: [0, 0.62, 0], receive: false }));
    bol.add(makeMesh(new T.ConeGeometry(0.12, 0.12, 12), brassMat, { pos: [0, 0.74, 0] }));
    addGlow(bol, 0, 0.62, 0, 0xffc870, 1.05, 0.62);
    addLightWash(bol, 0, -0.22, 0, 2.8, 2.8, 0xffbe66, 0.26);
    root.add(bol);
  }

  // Human-scale Sculpted 3D Gift Stacks, Gingerbread Houses & Nutcrackers around the giant tree skirt!
  const baseGiftTypes = ['gift-red', 'gift-tartan', 'gift-green', 'gift-cream'];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const dist = 4.65 + rand() * 1.45;
    const kind = i % 8 === 0 ? 'gingerbread-house' : i % 8 === 4 ? 'nutcracker' : baseGiftTypes[i % baseGiftTypes.length];
    const prop = buildProceduralOrnament(kind);
    if (!prop) continue;
    const sc = kind === 'nutcracker' ? 1.45 : kind === 'gingerbread-house' ? 1.35 : 1.25 + rand() * 0.85;
    prop.scale.setScalar(sc);
    prop.position.set(Math.cos(a) * dist, PLINTH_TOP, Math.sin(a) * dist);
    prop.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)) + (rand() - 0.5) * 0.6;
    prop.traverse(n => { if (n.isMesh) { n.castShadow = false; n.receiveShadow = true; } });
    root.add(prop);
  }

  // ============================================================================
  // 3. TWELVE COZY HUMAN-SCALE HALF-TIMBERED EUROPEAN CHRISTMAS MARKET CHALETS
  //    (~4.1m tall vs 20.5m Giant Tree = 5x monumental height contrast!)
  // ============================================================================
  const chaletSpecs = [
    { awning: '#7c222b', title: 'GLÜHWEIN', sub: 'Winter Spiced Wine', v: 0 },
    { awning: '#224a3c', title: 'NOËL CRAFTS', sub: 'Handcrafted Gifts', v: 1 },
    { awning: '#7c222b', title: 'LEBKUCHEN', sub: 'Gingerbread & Sweets', v: 0 },
    { awning: '#224a3c', title: 'WINTER TOYS', sub: 'Alpine Woodwork', v: 1 },
    { awning: '#7c222b', title: 'HOT COCOA', sub: 'Cinnamon & Cream', v: 0 },
    { awning: '#224a3c', title: 'SNOW GLOBES', sub: 'Glass & Music Boxes', v: 1 },
    { awning: '#7c222b', title: 'CAROL BELLS', sub: 'Brass & Ornaments', v: 0 },
    { awning: '#224a3c', title: 'BAKERY', sub: 'Warm Stollen & Tarts', v: 1 },
    { awning: '#7c222b', title: 'CANDLE SHOP', sub: 'Beeswax & Pine', v: 0 },
    { awning: '#224a3c', title: 'WOOL & KNITS', sub: 'Alpine Scarves', v: 1 },
    { awning: '#7c222b', title: 'ROASTED NUTS', sub: 'Cinnamon Almonds', v: 0 },
    { awning: '#224a3c', title: 'POST OFFICE', sub: 'North Pole Mail', v: 1 },
  ];

  function buildChalet(angle, spec) {
    const g = new T.Group();
    const dist = 31.5;
    g.position.set(Math.sin(angle) * dist, 0, Math.cos(angle) * dist);
    g.rotation.y = angle + Math.PI;
    // Authentic cozy human scale (~4.2m roof peak) so the 20.5m giant tree towers 5x taller!
    g.scale.setScalar(1.18);

    g.add(makeMesh(new T.BoxGeometry(3.65, 2.82, 2.15), darkTimber, { pos: [0, 1.41, 0] }));
    g.add(makeMesh(new T.BoxGeometry(3.48, 1.15, 2.19), stucco, { pos: [0, 2.15, 0] }));
    for (const px of [-1.72, 1.72]) g.add(makeMesh(new T.BoxGeometry(0.18, 2.88, 0.22), darkTimber, { pos: [px, 1.44, 1.04] }));
    for (const sx of [-1.30, 1.30]) {
      g.add(makeMesh(new T.BoxGeometry(0.08, 0.72, 0.06), darkTimber, { pos: [sx, 2.48, 1.10], rot: [0, 0, sx > 0 ? 0.48 : -0.48] }));
    }

    // Honey-oak counter + glowing painted Christmas shop window interior
    g.add(makeMesh(new T.BoxGeometry(3.72, 0.14, 0.68), warmTimber, { pos: [0, 1.08, 1.16] }));
    g.add(makeMesh(new T.BoxGeometry(3.54, 0.96, 0.14), warmTimber, { pos: [0, 0.54, 1.06] }));
    const shopMat = new T.MeshBasicMaterial({ map: chaletInteriorTexture(spec.v) });
    g.add(makeMesh(new T.PlaneGeometry(3.16, 1.38), shopMat, { pos: [0, 1.78, 1.09], receive: false }));
    for (const mx of [-0.82, 0.82]) g.add(makeMesh(new T.BoxGeometry(0.075, 1.42, 0.08), darkTimber, { pos: [mx, 1.78, 1.12] }));
    g.add(makeMesh(new T.BoxGeometry(3.20, 0.06, 0.08), darkTimber, { pos: [0, 1.98, 1.12] }));

    // Warm golden light spilling onto cobblestones in front of each stall
    addLightWash(g, 0, 0.02, 2.15, 4.1, 2.8, 0xffbe66, 0.36);

    // Striped pitched awning + warm fairy bulbs
    const awMat = new T.MeshStandardMaterial({ map: awningTexture(spec.awning, '#f4e7cf'), roughness: 0.84, side: T.DoubleSide });
    g.add(makeMesh(new T.PlaneGeometry(3.74, 1.12), awMat, { pos: [0, 2.42, 1.44], rot: [-Math.PI / 2 + 0.44, 0, 0] }));
    g.add(makeMesh(new T.BoxGeometry(3.74, 0.18, 0.03), awMat, { pos: [0, 2.13, 1.94] }));
    for (let i = -4; i <= 4; i += 2) {
      addGlow(g, i * 0.42, 2.04, 1.98, 0xffd384, 0.45, 0.72);
    }

    // Thick snowy Alpine pitched roof + glittering crystal icicles
    const roofW = 2.55, roofL = 4.20;
    g.add(makeMesh(new T.BoxGeometry(roofL, 0.22, roofW), snowMat, { pos: [0, 3.44, 0.68], rot: [0.52, 0, 0] }));
    g.add(makeMesh(new T.BoxGeometry(roofL, 0.22, roofW), snowMat, { pos: [0, 3.44, -0.68], rot: [-0.52, 0, 0] }));
    g.add(makeMesh(new T.BoxGeometry(roofL - 0.10, 0.14, roofW - 0.10), darkTimber, { pos: [0, 3.30, 0.68], rot: [0.52, 0, 0] }));
    g.add(makeMesh(new T.BoxGeometry(roofL - 0.10, 0.14, roofW - 0.10), darkTimber, { pos: [0, 3.30, -0.68], rot: [-0.52, 0, 0] }));
    for (let i = -6; i <= 6; i += 2) {
      const ilen = 0.16 + ((Math.abs(i) * 5 + 3) % 4) * 0.05;
      g.add(makeMesh(new T.ConeGeometry(0.025, ilen, 5), icicleMat, {
        pos: [i * 0.30, 2.74 - ilen * 0.5, 1.76], rot: [Math.PI, 0, 0], receive: false,
      }));
    }

    // Vintage carved wooden signboard
    const signMat = new T.MeshStandardMaterial({ map: signTexture(spec.title, spec.sub), roughness: 0.62 });
    g.add(makeMesh(new T.BoxGeometry(1.70, 0.46, 0.08), darkTimber, { pos: [0, 2.86, 1.82] }));
    g.add(makeMesh(new T.PlaneGeometry(1.56, 0.38), signMat, { pos: [0, 2.86, 1.87] }));

    // Lit pine garland + wine-barrel bistro table with candle lantern
    const chalGarland = createPineGarland(3.48, 0.14, evergreenMat, berryMat, true);
    chalGarland.position.set(0, 2.66, 1.18);
    g.add(chalGarland);

    const barrel = new T.Group();
    barrel.position.set(2.38, 0, 0.95);
    barrel.add(makeMesh(new T.CylinderGeometry(0.30, 0.32, 0.96, 14), warmTimber, { pos: [0, 0.48, 0] }));
    barrel.add(makeMesh(new T.CylinderGeometry(0.42, 0.42, 0.05, 16), darkTimber, { pos: [0, 0.98, 0] }));
    barrel.add(makeMesh(new T.CylinderGeometry(0.068, 0.074, 0.20, 8), lanternGlass, { pos: [0, 1.11, 0], receive: false }));
    addGlow(barrel, 0, 1.14, 0, 0xffc66e, 0.72, 0.65);
    g.add(barrel);

    root.add(g);
  }

  for (let i = 0; i < chaletSpecs.length; i++) {
    buildChalet((i / chaletSpecs.length) * Math.PI * 2 + Math.PI / 8, chaletSpecs[i]);
  }

  // ============================================================================
  // 4. TWELVE HUMAN-SCALE WROUGHT-IRON STREETLAMPS (~4.8m tall) + FESTOON LIGHTS
  // ============================================================================
  const lampPositions = [];
  const lampR = 24.5;
  const lampCount = 12;
  for (let i = 0; i < lampCount; i++) {
    const a = (i / lampCount) * Math.PI * 2;
    const lx = Math.sin(a) * lampR;
    const lz = Math.cos(a) * lampR;
    lampPositions.push(new T.Vector3(lx, 4.45, lz));

    const post = new T.Group();
    post.position.set(lx, 0, lz);
    post.add(makeMesh(new T.CylinderGeometry(0.13, 0.19, 0.66, 10), ironMat, { pos: [0, 0.33, 0] }));
    post.add(makeMesh(new T.CylinderGeometry(0.055, 0.088, 3.85, 10), ironMat, { pos: [0, 2.42, 0] }));
    post.add(makeMesh(new T.CylinderGeometry(0.21, 0.13, 0.40, 6), lanternGlass, { pos: [0, 4.55, 0], receive: false }));
    post.add(makeMesh(new T.ConeGeometry(0.28, 0.22, 6), ironMat, { pos: [0, 4.86, 0] }));
    addGlow(post, 0, 4.55, 0, 0xffca70, 2.1, 0.78);
    addLightWash(post, 0, 0.025, 0, 5.2, 5.2, 0xffbf66, 0.32);
    root.add(post);

    // Human-scale stone winter planter nestled between streetlamps
    const pa = a + Math.PI / lampCount;
    const urn = new T.Group();
    urn.position.set(Math.sin(pa) * 23.8, 0, Math.cos(pa) * 23.8);
    urn.add(makeMesh(new T.CylinderGeometry(0.44, 0.35, 0.54, 8), stonePlinthMat, { pos: [0, 0.27, 0] }));
    urn.add(makeMesh(new T.CylinderGeometry(0.49, 0.46, 0.10, 8), stonePlinthMat, { pos: [0, 0.56, 0] }));
    for (let k = 0; k < 7; k++) {
      const ka = (k / 7) * Math.PI * 2;
      urn.add(makeMesh(new T.ConeGeometry(0.17, 0.52, 6), evergreenMat, {
        pos: [Math.cos(ka) * 0.17, 0.78, Math.sin(ka) * 0.17],
        rot: [Math.sin(ka) * 0.42, 0, -Math.cos(ka) * 0.42],
      }));
    }
    urn.add(makeMesh(new T.ConeGeometry(0.19, 0.68, 7), evergreenMat, { pos: [0, 0.88, 0] }));
    addGlow(urn, 0, 0.90, 0, 0xffd284, 0.78, 0.54);
    root.add(urn);
  }

  // Overhead catenary festoon light strands draping gracefully between every pair of streetlamps!
  const festoonBulbPos = [];
  const wireMat = new T.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.7 });
  for (let i = 0; i < lampPositions.length; i++) {
    const pA = lampPositions[i];
    const pB = lampPositions[(i + 1) % lampPositions.length];
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    mid.y -= 0.95;
    const curve = new T.CatmullRomCurve3([pA, mid, pB]);
    root.add(makeMesh(new T.TubeGeometry(curve, 16, 0.016, 6, false), wireMat, { receive: false }));
    for (let k = 1; k <= 6; k++) festoonBulbPos.push(curve.getPoint(k / 7));
  }
  const festoonBulbs = new T.InstancedMesh(
    new T.SphereGeometry(0.068, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffe4a0 }),
    festoonBulbPos.length
  );
  const m4 = new T.Matrix4();
  festoonBulbPos.forEach((p, idx) => {
    m4.makeTranslation(p.x, p.y, p.z);
    festoonBulbs.setMatrixAt(idx, m4);
    if (idx % 2 === 0) addGlow(root, p.x, p.y, p.z, 0xffc76e, 0.92, 0.50);
  });
  festoonBulbs.instanceMatrix.needsUpdate = true;
  root.add(festoonBulbs);

  // ============================================================================
  // 5. LUSH TRUE-3D BOTANICAL MONUMENTAL CHRISTMAS TREE (matches studio/trees.js!)
  // ============================================================================
  const barkMat = new T.MeshStandardMaterial({ map: createBarkTexture(), roughness: 0.90, metalness: 0.02 });
  const trunk = new T.Mesh(new T.CylinderGeometry(0.18, 0.82, 17.5, 14), barkMat);
  trunk.position.y = PLINTH_TOP + 8.6;
  root.add(trunk);

  // Deep interior shadow evergreen core (tucked far inside boughs at 0.64*R so silhouette is 100% organic feathery needles!)
  const coreMat = new T.MeshStandardMaterial({ color: 0x0b1f15, roughness: 0.94, envMapIntensity: 0.32 });
  const coreTiers = 10;
  for (let i = 0; i < coreTiers; i++) {
    const f = i / (coreTiers - 1);
    const cy = CROWN_BASE + 0.9 + f * (TREE_HEIGHT - 1.8);
    const cr = crownRadiusAt(f) * 0.64;
    const ch = 2.9 - f * 1.25;
    const cone = new T.Mesh(new T.ConeGeometry(cr, ch, 12), coreMat);
    cone.position.y = cy;
    cone.rotation.y = i * 0.85;
    root.add(cone);
  }

  // Generate authentic botanical tiered arching boughs + dense multi-scale volumetric conifer sprays!
  const shootGeo = createConiferShootGeometry();
  const twigGeo = new T.CylinderGeometry(0.048, 0.135, 1.0, 6);
  twigGeo.translate(0, 0.5, 0);
  twigGeo.rotateX(Math.PI / 2);

  const deepShadeCol = new T.Color(0x0d2418);
  const innerCol = new T.Color(0x163826);
  const midCol = new T.Color(0x235839);
  const tipCol = new T.Color(0x407e4e);
  const frostCol = new T.Color(0xd5e6f5);

  const branchMatrices = [];
  const shootTransforms = [];
  const dummy = new T.Object3D();
  const vPos = new T.Vector3();
  const vTip = new T.Vector3();
  const vDir = new T.Vector3();
  const vSide = new T.Vector3();
  const upVec = new T.Vector3(0, 1, 0);

  const tiers = 34;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const yBase = CROWN_BASE - 0.10 + f * (TREE_HEIGHT + 0.05);
    const maxR = crownRadiusAt(f);
    const boughCount = Math.max(7, Math.round(28 * (1 - f * 0.66)));
    const whorlPhase = t * 2.399963 + (rand() - 0.5) * 0.24;

    for (let b = 0; b < boughCount; b++) {
      const a = whorlPhase + (b / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.19;
      // Organic irregular bough reach creates a genuine forest-spruce layered silhouette!
      const len = maxR * (0.83 + rand() * 0.25);
      const droopAmt = 1.65 * (1 - f * 0.62) * (0.82 + rand() * 0.36);
      const tipLift = 0.88;

      const startY = yBase + 0.85 * (1 - f * 0.52);
      const endY = yBase - droopAmt * 0.48 + (rand() - 0.5) * 0.22;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      // Primary woody bough
      vPos.set(cosA * 0.22, startY, sinA * 0.22);
      vTip.set(cosA * len * 0.85, endY, sinA * len * 0.85);
      dummy.position.copy(vPos);
      dummy.lookAt(vTip);
      const bLen = vPos.distanceTo(vTip);
      dummy.scale.set(1 - f * 0.55, 1 - f * 0.55, bLen);
      dummy.updateMatrix();
      branchMatrices.push(dummy.matrix.clone());

      // Populate multi-scale feathery 3D needle sprays along the arching branch!
      const segments = Math.max(3, Math.round(6 * (1 - f * 0.45)));
      for (let s = 0; s <= segments; s++) {
        const u = 0.24 + (s / segments) * 0.76;
        const sag = -Math.sin(u * Math.PI) * droopAmt * 0.44 + Math.pow(u, 2.35) * tipLift * (1 - f * 0.40);
        const rHere = len * u;
        const py = startY * (1 - u) + endY * u + sag;
        const px = cosA * rHere;
        const pz = sinA * rHere;

        vDir.set(cosA, -0.25 * (1 - f * 0.5) + u * 0.34, sinA).normalize();
        vSide.crossVectors(vDir, upVec).normalize();

        const fanOffsets = u > 0.88 ? [0] : [-1, 0, 1];
        for (const side of fanOffsets) {
          const latAngle = side * (0.52 + rand() * 0.26);
          const sp = new T.Vector3(px, py, pz);
          if (side !== 0) sp.addScaledVector(vSide, side * (0.16 + (1 - f) * 0.30));

          const dir = vDir.clone()
            .addScaledVector(vSide, Math.sin(latAngle) * 0.76)
            .addScaledVector(upVec, (rand() - 0.32) * 0.28)
            .normalize();

          // Deep botanical ambient-occlusion gradient from shaded inner boughs to bright outer tips
          const tipFactor = Math.min(1, u * 0.78 + (side === 0 ? 0.14 : 0.06) + f * 0.10);
          const col = deepShadeCol.clone().lerp(innerCol, Math.min(1, u * 1.6));
          col.lerp(midCol, Math.min(1, tipFactor * 1.25));
          if (tipFactor > 0.55) col.lerp(tipCol, (tipFactor - 0.55) / 0.45);
          col.offsetHSL((rand() - 0.5) * 0.028, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.08);

          // Delicate alpine frost kiss on outermost upper tips
          if (u > 0.78 && rand() < 0.38) {
            const frostAmt = ((u - 0.78) / 0.22) * (0.22 + rand() * 0.30);
            col.lerp(frostCol, frostAmt);
          }

          const sc = 0.94 * (1.24 - f * 0.56) * (0.80 + rand() * 0.38) * (side === 0 ? 1.05 : 0.86);
          shootTransforms.push({
            pos: sp,
            target: sp.clone().add(dir),
            roll: rand() * Math.PI * 2,
            scale: new T.Vector3(sc * 0.92, sc * 0.90, sc * (1.12 + rand() * 0.24)),
            color: col,
          });
        }
      }
    }
  }

  // Sculpted spire crown shoots tightly hugging the summit star base
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const sp = new T.Vector3(Math.cos(a) * 0.12, CROWN_TOP - 0.52, Math.sin(a) * 0.12);
    const dir = new T.Vector3(Math.cos(a) * 0.40, 0.92, Math.sin(a) * 0.40).normalize();
    shootTransforms.push({
      pos: sp,
      target: sp.clone().add(dir),
      roll: a,
      scale: new T.Vector3(0.50, 0.50, 0.76),
      color: tipCol.clone().lerp(frostCol, 0.22),
    });
  }

  const branchMesh = new T.InstancedMesh(twigGeo, barkMat, branchMatrices.length);
  for (let i = 0; i < branchMatrices.length; i++) branchMesh.setMatrixAt(i, branchMatrices[i]);
  branchMesh.instanceMatrix.needsUpdate = true;
  root.add(branchMesh);

  const needleMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.82,
    emissive: new T.Color(0x1b341e),
    emissiveIntensity: 0.15,
  });
  const shootMesh = new T.InstancedMesh(shootGeo, needleMat, shootTransforms.length);
  for (let i = 0; i < shootTransforms.length; i++) {
    const item = shootTransforms[i];
    dummy.position.copy(item.pos);
    dummy.lookAt(item.target);
    dummy.rotateZ(item.roll);
    dummy.scale.copy(item.scale);
    dummy.updateMatrix();
    shootMesh.setMatrixAt(i, dummy.matrix);
    shootMesh.setColorAt(i, item.color);
  }
  shootMesh.instanceMatrix.needsUpdate = true;
  if (shootMesh.instanceColor) shootMesh.instanceColor.needsUpdate = true;
  root.add(shootMesh);

  // ============================================================================
  // 6. MONUMENTAL FAIRY LIGHTS, DRAPED ANTIQUE-GOLD BEAD GARLAND & SUMMIT STAR
  // ============================================================================
  const garlandPts = [];
  const sampleCount = 460;
  for (let i = 0; i <= sampleCount; i++) {
    const f = i / sampleCount;
    const angle = f * Math.PI * 26.0;
    const r = crownRadiusAt(f) + 0.02;
    const swag = 0.24 * Math.sin(angle * 2.5) * (1 - f * 0.45);
    garlandPts.push(new T.Vector3(Math.cos(angle) * r, CROWN_BASE + 0.28 + f * (TREE_HEIGHT - 0.62) + swag, Math.sin(angle) * r));
  }
  const garlandCurve = new T.CatmullRomCurve3(garlandPts);
  root.add(makeMesh(
    new T.TubeGeometry(garlandCurve, 340, 0.014, 5, false),
    new T.MeshStandardMaterial({ color: 0x4d412a, metalness: 0.55, roughness: 0.48 }),
    { receive: false }
  ));

  // Delicate Draped Antique-Gold Beaded Garland (560 gleaming metallic pearls in scalloped bough swags!)
  const beadPts = [];
  for (let i = 0; i <= 200; i++) {
    const f = i / 200;
    const angle = f * Math.PI * 12.0 + 0.9;
    const r = crownRadiusAt(f) + 0.05;
    const scallop = -Math.abs(Math.sin(angle * 3.0)) * 0.36 * (1 - f * 0.45);
    beadPts.push(new T.Vector3(Math.cos(angle) * r, CROWN_BASE + 0.65 + f * (TREE_HEIGHT - 1.35) + scallop, Math.sin(angle) * r));
  }
  const beadCurve = new T.CatmullRomCurve3(beadPts);
  const beadCount = 560;
  const beadMesh = new T.InstancedMesh(
    new T.SphereGeometry(0.036, 7, 6),
    new T.MeshPhysicalMaterial({
      color: 0xe6be68,
      metalness: 0.86,
      roughness: 0.20,
      clearcoat: 0.5,
      emissive: new T.Color(0x523708),
      emissiveIntensity: 0.22,
      envMapIntensity: 1.85,
    }),
    beadCount
  );
  for (let i = 0; i < beadCount; i++) {
    const p = beadCurve.getPoint(i / (beadCount - 1));
    m4.makeTranslation(p.x, p.y, p.z);
    beadMesh.setMatrixAt(i, m4);
  }
  beadMesh.instanceMatrix.needsUpdate = true;
  root.add(beadMesh);

  // 960 twinkling micro-LED fairy light bulbs + GLSL bokeh halo sprites
  const bulbCount = 960;
  const bulbs = new T.InstancedMesh(
    new T.SphereGeometry(0.052, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    bulbCount
  );
  const haloPos = new Float32Array(bulbCount * 3);
  const haloCol = new Float32Array(bulbCount * 3);
  const haloPhase = new Float32Array(bulbCount);

  for (let i = 0; i < bulbCount; i++) {
    const p = garlandCurve.getPoint((i + 0.5) / bulbCount);
    m4.makeTranslation(p.x, p.y, p.z);
    bulbs.setMatrixAt(i, m4);
    haloPos[i * 3] = p.x;
    haloPos[i * 3 + 1] = p.y;
    haloPos[i * 3 + 2] = p.z;
    haloPhase[i] = i * 1.6180339;
  }
  bulbs.instanceMatrix.needsUpdate = true;
  root.add(bulbs);

  const haloGeo = new T.BufferGeometry();
  haloGeo.setAttribute('position', new T.BufferAttribute(haloPos, 3));
  haloGeo.setAttribute('aColor', new T.BufferAttribute(haloCol, 3));
  haloGeo.setAttribute('aPhase', new T.BufferAttribute(haloPhase, 1));
  const haloMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.96 } },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = aColor;
        float w = 0.72 + 0.28 * sin(uTime * 2.3 + aPhase * 2.2) * cos(uTime * 1.15 + aPhase);
        vTwinkle = w * uIntensity;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((36.0 + 12.0 * w) * (13.5 / max(3.2, -mv.z)), 5.0, 46.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float core = exp(-r * r * 24.0);
        float halo = pow(max(0.0, 1.0 - r * 2.0), 2.5) * 0.56;
        gl_FragColor = vec4(vColor, (core * 0.92 + halo) * vTwinkle);
      }
    `,
  });
  const halos = new T.Points(haloGeo, haloMat);
  halos.frustumCulled = false;
  root.add(halos);

  // Summit Star
  const summit = createSummitStar();
  root.add(summit.group);

  const PALETTES = {
    warm: [0xffe6a6, 0xffcf74, 0xfff3d0, 0xffc15a],
    colour: [0xff6858, 0xffcf64, 0x58dba8, 0x76b2ff, 0xff94be],
    starlight: [0xe0f3ff, 0xa8d8ff, 0xfff6da, 0xcbe8ff],
  };

  function setLightMode(mode) {
    const pal = PALETTES[mode] || PALETTES.warm;
    const colAttr = haloGeo.getAttribute('aColor');
    const c = new T.Color();
    for (let i = 0; i < bulbCount; i++) {
      c.setHex(pal[i % pal.length]);
      bulbs.setColorAt(i, c);
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    colAttr.needsUpdate = true;
    summit.aura.material.color.setHex(mode === 'starlight' ? 0xbfe4ff : 0xffd880);
    needleMat.emissive.setHex(mode === 'starlight' ? 0x162d36 : 0x223c22);
  }
  setLightMode('warm');

  // ============================================================================
  // 7. SOFT 3D WINTER SNOWFALL & CELEBRATION SPARKLE BURST
  // ============================================================================
  const snowCount = 720;
  const snowPos = new Float32Array(snowCount * 3);
  const snowVel = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rand() - 0.5) * 58;
    snowPos[i * 3 + 1] = rand() * 30;
    snowPos[i * 3 + 2] = (rand() - 0.5) * 58;
    snowVel[i] = 0.55 + rand() * 0.85;
  }
  const snowFieldGeo = new T.BufferGeometry();
  snowFieldGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3));
  const snowFieldMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uColor: { value: new T.Color(0xeef6ff) } },
    vertexShader: `
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(24.0 / max(3.5, -mv.z) * 1.4, 2.0, 9.5);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.08, r) * 0.72;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const snowField = new T.Points(snowFieldGeo, snowFieldMat);
  snowField.frustumCulled = false;
  root.add(snowField);

  // Celebration sparkle burst pool
  const burstCount = 72;
  const burstPos = new Float32Array(burstCount * 3);
  const burstVel = new Float32Array(burstCount * 3);
  const burstGeo = new T.BufferGeometry();
  burstGeo.setAttribute('position', new T.BufferAttribute(burstPos, 3));
  const burstMat = new T.PointsMaterial({
    color: 0xffe08a,
    size: 0.22,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const burstPoints = new T.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  root.add(burstPoints);
  let burstAge = 99;

  function triggerBurst(x, y, z, colorHex = 0xffe08a) {
    burstAge = 0;
    burstMat.color.setHex(colorHex);
    for (let i = 0; i < burstCount; i++) {
      burstPos[i * 3] = x;
      burstPos[i * 3 + 1] = y;
      burstPos[i * 3 + 2] = z;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const sp = 0.65 + Math.random() * 1.75;
      burstVel[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
      burstVel[i * 3 + 1] = Math.cos(ph) * sp + 0.55;
      burstVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
    }
    burstGeo.attributes.position.needsUpdate = true;
  }

  return {
    setLightMode,
    triggerBurst,
    update(time, dt) {
      skyMat.uniforms.uTime.value = time;
      starMat.uniforms.uTime.value = time;
      haloMat.uniforms.uTime.value = time;
      summit.starSpin.rotation.y = time * 0.38;
      summit.aura.scale.setScalar(5.6 + Math.sin(time * 2.2) * 0.42);

      const posAttr = snowFieldGeo.attributes.position;
      for (let i = 0; i < snowCount; i++) {
        let y = snowPos[i * 3 + 1] - snowVel[i] * dt;
        let x = snowPos[i * 3] + Math.sin(time * 0.6 + i) * 0.16 * dt;
        if (y < 0.2) {
          y = 29 + (i % 4);
          x = ((i * 73) % 58) - 29;
        }
        snowPos[i * 3] = x;
        snowPos[i * 3 + 1] = y;
      }
      posAttr.needsUpdate = true;

      if (burstAge < 1.6) {
        burstAge += dt;
        const p = burstAge / 1.6;
        burstMat.opacity = Math.max(0, 1 - p * p);
        for (let i = 0; i < burstCount; i++) {
          burstPos[i * 3] += burstVel[i * 3] * dt;
          burstPos[i * 3 + 1] += burstVel[i * 3 + 1] * dt;
          burstPos[i * 3 + 2] += burstVel[i * 3 + 2] * dt;
          burstVel[i * 3 + 1] -= 1.25 * dt;
        }
        burstGeo.attributes.position.needsUpdate = true;
      } else if (burstMat.opacity > 0) {
        burstMat.opacity = 0;
      }
    },
  };
}
