import * as T from '../studio/vendor/three.js';

/**
 * Merge multiple transformed Three.js geometries into one non-indexed BufferGeometry
 * with per-vertex colors so each multi-part sculpted ornament renders in a SINGLE InstancedMesh draw call!
 */
function mergeParts(parts) {
  const positions = [];
  const normals = [];
  const colors = [];
  const mat4 = new T.Matrix4();
  const q = new T.Quaternion();
  const euler = new T.Euler();
  const pos = new T.Vector3();
  const scl = new T.Vector3();
  const normalMat = new T.Matrix3();
  const v = new T.Vector3();
  const n = new T.Vector3();
  const col = new T.Color();

  for (const part of parts) {
    const src = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (!src.attributes.normal) src.computeVertexNormals();

    pos.set(...(part.pos || [0, 0, 0]));
    euler.set(...(part.rot || [0, 0, 0]));
    q.setFromEuler(euler);
    if (typeof part.scale === 'number') scl.setScalar(part.scale);
    else if (Array.isArray(part.scale)) scl.set(...part.scale);
    else scl.set(1, 1, 1);

    mat4.compose(pos, q, scl);
    normalMat.getNormalMatrix(mat4);
    col.set(part.color);

    const pAttr = src.attributes.position;
    const nAttr = src.attributes.normal;
    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i).applyMatrix4(mat4);
      n.fromBufferAttribute(nAttr, i).applyMatrix3(normalMat).normalize();
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      colors.push(col.r, col.g, col.b);
    }
    src.dispose();
  }

  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  out.computeBoundingSphere();
  return out;
}

function buildBaubleGeo(bodyColor, capColor = 0xe3b861) {
  return mergeParts([
    { geo: new T.SphereGeometry(0.11, 14, 12), color: bodyColor },
    { geo: new T.CylinderGeometry(0.026, 0.032, 0.034, 8), pos: [0, 0.112, 0], color: capColor },
    { geo: new T.TorusGeometry(0.018, 0.005, 6, 12), pos: [0, 0.138, 0], color: capColor },
  ]);
}

function buildStarGeo() {
  const outerR = 0.135;
  const innerR = 0.058;
  const depth = 0.044;
  const verts = [];
  const ring = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    ring.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  const fApex = [0, 0, depth];
  const bApex = [0, 0, -depth];
  for (let i = 0; i < 10; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 10];
    verts.push(...fApex, ...a, ...b);
    verts.push(...bApex, ...b, ...a);
  }
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  starGeo.computeVertexNormals();
  return mergeParts([
    { geo: starGeo, color: 0xf2c255 },
    { geo: new T.TorusGeometry(0.016, 0.0045, 6, 10), pos: [0, 0.138, 0], color: 0xffe49c },
  ]);
}

function buildSnowflakeGeo() {
  const ray = new T.ConeGeometry(0.024, 0.125, 4);
  ray.translate(0, 0.062, 0);
  const dirs = [
    [0, 0, 0],
    [Math.PI, 0, 0],
    [0, 0, Math.PI / 2],
    [0, 0, -Math.PI / 2],
    [Math.PI / 2, 0, 0],
    [-Math.PI / 2, 0, 0],
    [0, 0, Math.PI / 4],
    [0, 0, -Math.PI / 4],
    [0, 0, (3 * Math.PI) / 4],
    [0, 0, -(3 * Math.PI) / 4],
  ];
  const parts = dirs.map((rot, idx) => ({
    geo: ray,
    rot,
    scale: idx < 6 ? 1.0 : 0.72,
    color: idx < 6 ? 0xe4f3ff : 0xb2d8f8,
  }));
  parts.push({ geo: new T.OctahedronGeometry(0.042, 0), color: 0xffffff });
  return mergeParts(parts);
}

function buildBowGeo() {
  const loop = new T.TorusGeometry(0.052, 0.019, 8, 16);
  const tail = new T.BoxGeometry(0.032, 0.12, 0.012);
  return mergeParts([
    { geo: loop, pos: [-0.054, 0.015, 0.008], rot: [0.16, 0.35, 0.25], scale: [1.22, 0.82, 0.72], color: 0xa61d29 },
    { geo: loop, pos: [0.054, 0.015, 0.008], rot: [0.16, -0.35, -0.25], scale: [1.22, 0.82, 0.72], color: 0xa61d29 },
    { geo: new T.SphereGeometry(0.028, 10, 8), pos: [0, 0.015, 0.016], color: 0xc22735 },
    { geo: tail, pos: [-0.036, -0.065, 0.004], rot: [0.08, 0.15, -0.26], color: 0x8d1722 },
    { geo: tail, pos: [0.036, -0.065, 0.004], rot: [0.08, -0.15, 0.26], color: 0x8d1722 },
    { geo: new T.TorusGeometry(0.014, 0.004, 6, 10), pos: [0, 0.072, 0], color: 0xe3b861 },
  ]);
}

function buildCandyCaneGeo() {
  const parts = [];
  const segs = 10;
  const pts = [
    new T.Vector3(-0.024, -0.12, 0),
    new T.Vector3(-0.024, 0.03, 0),
    new T.Vector3(-0.020, 0.088, 0),
    new T.Vector3(0.012, 0.118, 0),
    new T.Vector3(0.048, 0.105, 0),
    new T.Vector3(0.060, 0.064, 0),
  ];
  const curve = new T.CatmullRomCurve3(pts);
  const up = new T.Vector3(0, 1, 0);
  const q = new T.Quaternion();
  const euler = new T.Euler();
  for (let i = 0; i < segs; i++) {
    const p0 = curve.getPoint(i / segs);
    const p1 = curve.getPoint((i + 1) / segs);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const dir = p1.clone().sub(p0);
    const len = dir.length();
    q.setFromUnitVectors(up, dir.normalize());
    euler.setFromQuaternion(q);
    parts.push({
      geo: new T.CylinderGeometry(0.019, 0.019, len * 1.12, 8),
      pos: [mid.x, mid.y, mid.z],
      rot: [euler.x, euler.y, euler.z],
      color: i % 2 === 0 ? 0xd4262f : 0xfaf5eb,
    });
  }
  return mergeParts(parts);
}

function buildBellGeo() {
  const profile = [
    new T.Vector2(0.002, 0.095),
    new T.Vector2(0.032, 0.085),
    new T.Vector2(0.046, 0.055),
    new T.Vector2(0.055, -0.005),
    new T.Vector2(0.080, -0.062),
    new T.Vector2(0.098, -0.088),
    new T.Vector2(0.088, -0.098),
  ];
  return mergeParts([
    { geo: new T.LatheGeometry(profile, 16), color: 0xe3b354 },
    { geo: new T.SphereGeometry(0.024, 8, 8), pos: [0, -0.105, 0], color: 0xc99438 },
    { geo: new T.TorusGeometry(0.022, 0.009, 6, 10), pos: [-0.024, 0.095, 0.015], rot: [0.1, 0.3, 0.3], color: 0xa41d28 },
    { geo: new T.TorusGeometry(0.022, 0.009, 6, 10), pos: [0.024, 0.095, 0.015], rot: [0.1, -0.3, -0.3], color: 0xa41d28 },
  ]);
}

function buildIcicleGeo() {
  const cone = new T.ConeGeometry(0.034, 0.24, 6, 6);
  const p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const twist = y * 15;
    const c = Math.cos(twist), s = Math.sin(twist);
    p.setXYZ(i, x * c - z * s, y, x * s + z * c);
  }
  cone.computeVertexNormals();
  return mergeParts([
    { geo: cone, pos: [0, -0.01, 0], rot: [Math.PI, 0, 0], color: 0xd6efff },
    { geo: new T.CylinderGeometry(0.022, 0.028, 0.028, 8), pos: [0, 0.118, 0], color: 0xdbe3ec },
  ]);
}

function buildHeartGeo() {
  const shape = new T.Shape();
  shape.moveTo(0, -0.095);
  shape.bezierCurveTo(-0.11, -0.02, -0.125, 0.08, -0.055, 0.095);
  shape.bezierCurveTo(-0.02, 0.102, 0, 0.072, 0, 0.055);
  shape.bezierCurveTo(0, 0.072, 0.02, 0.102, 0.055, 0.095);
  shape.bezierCurveTo(0.125, 0.08, 0.11, -0.02, 0, -0.095);
  const body = new T.ExtrudeGeometry(shape, { depth: 0.034, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 });
  body.center();
  const trim = new T.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false });
  trim.center();
  return mergeParts([
    { geo: body, color: 0xb16935 },
    { geo: trim, pos: [0, 0, 0.024], scale: 0.78, color: 0xfbf3e4 },
    { geo: trim, pos: [0, 0, -0.024], scale: 0.78, color: 0xfbf3e4 },
    { geo: new T.TorusGeometry(0.015, 0.004, 6, 10), pos: [0, 0.105, 0], color: 0xe3b861 },
  ]);
}

function buildDrumGeo() {
  return mergeParts([
    { geo: new T.CylinderGeometry(0.082, 0.082, 0.125, 16), color: 0xb3252d },
    { geo: new T.CylinderGeometry(0.088, 0.088, 0.022, 16), pos: [0, 0.06, 0], color: 0xe4b558 },
    { geo: new T.CylinderGeometry(0.088, 0.088, 0.022, 16), pos: [0, -0.06, 0], color: 0xe4b558 },
    { geo: new T.CylinderGeometry(0.078, 0.078, 0.01, 16), pos: [0, 0.072, 0], color: 0xf7ecd4 },
    { geo: new T.TorusGeometry(0.015, 0.004, 6, 10), pos: [0, 0.092, 0], color: 0xe4b558 },
  ]);
}

function buildMiniGiftGeo() {
  return mergeParts([
    { geo: new T.BoxGeometry(0.15, 0.14, 0.15), color: 0xa6232b },
    { geo: new T.BoxGeometry(0.162, 0.036, 0.162), pos: [0, 0.062, 0], color: 0xb92932 },
    { geo: new T.BoxGeometry(0.030, 0.158, 0.166), pos: [0, 0.004, 0], color: 0xebc26c },
    { geo: new T.BoxGeometry(0.166, 0.158, 0.030), pos: [0, 0.004, 0], color: 0xebc26c },
    { geo: new T.TorusGeometry(0.028, 0.009, 6, 12), pos: [-0.026, 0.098, 0], rot: [0, 0, 0.35], color: 0xf2cf7c },
    { geo: new T.TorusGeometry(0.028, 0.009, 6, 12), pos: [0.026, 0.098, 0], rot: [0, 0, -0.35], color: 0xf2cf7c },
  ]);
}

function buildLanternGeo() {
  return mergeParts([
    { geo: new T.CylinderGeometry(0.068, 0.056, 0.15, 6), color: 0xffe49c },
    { geo: new T.CylinderGeometry(0.052, 0.082, 0.035, 6), pos: [0, 0.09, 0], color: 0xc9963d },
    { geo: new T.CylinderGeometry(0.068, 0.044, 0.026, 6), pos: [0, -0.085, 0], color: 0xc9963d },
    { geo: new T.TorusGeometry(0.018, 0.005, 6, 10), pos: [0, 0.122, 0], color: 0xebc26c },
  ]);
}

/**
 * Create the 16 geometry + material definitions keyed by ornamentId (1..16).
 * Every ornament uses vertexColors: true and a single InstancedMesh (max 16 draw calls for 10,000 ornaments!).
 */
export function createOrnamentBlueprints() {
  const glossyMat = (roughness = 0.22, metalness = 0.25, emissive = 0x000000, emissiveIntensity = 0) =>
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness,
      metalness,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.5,
      emissive: new T.Color(emissive),
      emissiveIntensity,
    });

  const metalMat = (emissive = 0x000000, emissiveIntensity = 0) =>
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.76,
      clearcoat: 0.45,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.75,
      emissive: new T.Color(emissive),
      emissiveIntensity,
    });

  const crystalMat = () =>
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.9,
      emissive: new T.Color(0x95ccf8),
      emissiveIntensity: 0.24,
    });

  const matteCraftMat = () =>
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.08,
      clearcoat: 0.25,
      envMapIntensity: 1.0,
    });

  const lanternMat = () =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.2,
      emissive: new T.Color(0xffb84d),
      emissiveIntensity: 0.85,
      envMapIntensity: 1.2,
    });

  return new Map([
    [1, { geo: buildBaubleGeo(0xc42832), mat: glossyMat(0.22, 0.25, 0x3b090e, 0.15) }],
    [2, { geo: buildBaubleGeo(0xe2b254), mat: metalMat(0x5a3d0a, 0.16) }],
    [3, { geo: buildBaubleGeo(0x4b8ec2), mat: glossyMat(0.20, 0.28, 0x102944, 0.16) }],
    [4, { geo: buildBaubleGeo(0x217a53), mat: glossyMat(0.22, 0.25, 0x092b1d, 0.14) }],
    [5, { geo: buildBaubleGeo(0xdbe4ee), mat: metalMat(0x223042, 0.14) }],
    [6, { geo: buildBaubleGeo(0xd8768c), mat: glossyMat(0.24, 0.22, 0x3f121e, 0.16) }],
    [7, { geo: buildStarGeo(), mat: metalMat(0xffc855, 0.36) }],
    [8, { geo: buildSnowflakeGeo(), mat: crystalMat() }],
    [9, { geo: buildBowGeo(), mat: matteCraftMat() }],
    [10, { geo: buildCandyCaneGeo(), mat: glossyMat(0.2, 0.05) }],
    [11, { geo: buildBellGeo(), mat: metalMat(0x4a310a, 0.16) }],
    [12, { geo: buildIcicleGeo(), mat: crystalMat() }],
    [13, { geo: buildHeartGeo(), mat: matteCraftMat() }],
    [14, { geo: buildDrumGeo(), mat: glossyMat(0.34, 0.24) }],
    [15, { geo: buildMiniGiftGeo(), mat: glossyMat(0.36, 0.2) }],
    [16, { geo: buildLanternGeo(), mat: lanternMat() }],
  ]);
}
