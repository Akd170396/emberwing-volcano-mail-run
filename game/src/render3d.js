// Emberwing renderer: a small hand-rolled WebGL1 engine.
// Flat-shaded low-poly meshes, sunset fog, a gradient sky dome with sun glow,
// and a detailed twin-prop mail plane built from boxes, prisms and cylinders.
import { WORLD, RUNWAY, RINGS, RING_R, TARGETS, TOWNS, LIGHTHOUSE, CLOUDS, VOLCANO, terrainHeight, terrainColor, rng } from './world.js';

const VS = `
attribute vec3 p; attribute vec3 n; attribute vec3 c;
uniform mat4 mvp; uniform vec3 cam;
varying vec3 vc; varying float fog; varying float li;
void main(){ gl_Position = mvp * vec4(p,1.0);
  vec3 sun = normalize(vec3(-0.55,0.38,-0.74));
  li = 0.74 + 0.52*max(dot(normalize(n),sun),0.0);
  float d = distance(p,cam); fog = smoothstep(2300.0,7600.0,d);
  vc = c; }`;
const FS = `
precision mediump float; varying vec3 vc; varying float fog; varying float li;
void main(){ vec3 col = vc*li; vec3 fogCol = vec3(0.98,0.68,0.52);
  gl_FragColor = vec4(mix(col,fogCol,fog*0.48),1.0); }`;
const SKY_VS = `attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p,0.999,1.0); }`;
const SKY_FS = `
precision mediump float; varying vec2 v; uniform vec3 fwd; uniform float t;
void main(){
  float h = clamp(v.y*0.5+0.5,0.0,1.0);
  vec3 top=vec3(0.20,0.42,0.85); vec3 mid=vec3(0.98,0.52,0.52); vec3 low=vec3(1.0,0.72,0.38);
  vec3 col = h<0.52 ? mix(low,mid,smoothstep(0.18,0.50,h)) : mix(mid,top,smoothstep(0.52,0.95,h));
  vec2 sp = vec2(-0.42,0.30) + vec2(fwd.x,-fwd.z)*0.55;
  float sd = distance(v,sp);
  col += vec3(1.0,0.75,0.40)*pow(max(0.0,1.0-sd*1.5),3.0)*0.85;
  col += vec3(1.0,0.92,0.75)*smoothstep(0.075,0.062,sd)*1.25;
  float star = step(0.9985,fract(sin(dot(floor(v*220.0),vec2(12.9898,78.233)))*43758.5453));
  col += star*smoothstep(0.62,0.95,h)*0.7;
  gl_FragColor=vec4(col,1.0); }`;

function shader(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs) {
  const pr = gl.createProgram();
  gl.attachShader(pr, shader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(pr, shader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr); return pr;
}

// ---- mesh builder: positions, normals, colours, flat shaded ----
export class Mesh {
  constructor() { this.data = []; }
  tri(a, b, c, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) this.data.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2]);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // axis-aligned box, optionally rotated about Y then pitched/rolled by caller matrix
  box(cx, cy, cz, sx, sy, sz, col, m) {
    const x0 = -sx / 2, x1 = sx / 2, y0 = -sy / 2, y1 = sy / 2, z0 = -sz / 2, z1 = sz / 2;
    const P = (x, y, z) => m ? m([cx + x, cy + y, cz + z]) : [cx + x, cy + y, cz + z];
    this.quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), col);            // top
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x0, y0, z0), shade(col, 0.7)); // bottom
    this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), col);            // front -z
    this.quad(P(x1, y0, z1), P(x0, y0, z1), P(x0, y1, z1), P(x1, y1, z1), shade(col, 0.88));
    this.quad(P(x0, y0, z1), P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1), shade(col, 0.8));
    this.quad(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), shade(col, 0.94));
  }
  cone(cx, cy, cz, r, h, col, seg = 7) {
    const tip = [cx, cy + h, cz];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      this.tri([cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r],
               [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r], tip,
               shade(col, 0.85 + 0.3 * ((i % 2) ? 1 : 0.4)));
    }
  }
  cyl(cx, cy, cz, r, h, col, seg = 9, m) {
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const P = (a, y) => { const p = [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r]; return m ? m(p) : p; };
      this.quad(P(a0, 0), P(a1, 0), P(a1, h), P(a0, h), shade(col, 0.8 + 0.35 * Math.abs(Math.sin(a0))));
    }
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, col, seg = 10, rings = 5) {
    for (let j = 0; j < rings; j++) {
      const p0 = j / rings * Math.PI, p1 = (j + 1) / rings * Math.PI;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        const P = (a, p) => [cx + Math.cos(a) * Math.sin(p) * rx, cy + Math.cos(p) * ry, cz + Math.sin(a) * Math.sin(p) * rz];
        this.quad(P(a0, p0), P(a1, p0), P(a1, p1), P(a0, p1), shade(col, 0.9 + 0.18 * Math.cos(p0)));
      }
    }
  }
  upload(gl) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.data), gl.STATIC_DRAW);
    return { buf, count: this.data.length / 9 };
  }
}
export function shade(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
const C = {
  trunk: [0.36, 0.23, 0.13], pine: [0.10, 0.42, 0.22], pine2: [0.16, 0.52, 0.26],
  palm: [0.18, 0.62, 0.30], wall: [0.97, 0.92, 0.82], wall2: [0.98, 0.80, 0.62],
  roofR: [0.78, 0.25, 0.18], roofB: [0.16, 0.36, 0.62], roofP: [0.48, 0.26, 0.55],
  rock: [0.45, 0.42, 0.40], white: [0.98, 0.98, 0.98], red: [0.85, 0.20, 0.16],
};

function buildStatic() {
  const m = new Mesh();
  // sea
  m.quad([-WORLD, 0, -WORLD], [WORLD, 0, -WORLD], [WORLD, 0, WORLD], [-WORLD, 0, WORLD], [0.04, 0.34, 0.66]);
  m.quad([-WORLD, 0.4, -WORLD], [WORLD, 0.4, -WORLD], [WORLD, 0.4, -900], [-WORLD, 0.4, -900], [0.16, 0.48, 0.70]);
  // terrain grid
  const N = 110, step = WORLD * 2 / N;
  const H = [];
  for (let j = 0; j <= N; j++) { H.push([]); for (let i = 0; i <= N; i++) H[j].push(terrainHeight(-WORLD + i * step, -WORLD + j * step)); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -WORLD + i * step, z = -WORLD + j * step;
    const h = (H[j][i] + H[j][i + 1] + H[j + 1][i] + H[j + 1][i + 1]) / 4;
    if (h < -14) continue;
    const slope = Math.max(Math.abs(H[j][i] - H[j][i + 1]), Math.abs(H[j][i] - H[j + 1][i])) / step;
    const col = terrainColor(x + step / 2, z + step / 2, h, slope);
    m.quad([x, H[j][i], z], [x + step, H[j][i + 1], z], [x + step, H[j + 1][i + 1], z + step], [x, H[j + 1][i], z + step], col);
  }
  // lava pool in crater + glowing river down the south flank
  m.cyl(VOLCANO.x, 338, VOLCANO.z, 92, 4, [1.0, 0.45, 0.08], 14);
  for (let i = 0; i < 16; i++) {
    const t = i / 16, x = VOLCANO.x + 40 * Math.sin(t * 5), z = VOLCANO.z + 110 + t * 560;
    m.box(x, terrainHeight(x, z) + 2, z, 26 - t * 12, 3, 46, [0.98, 0.40 - t * 0.18, 0.07]);
  }
  // runway: asphalt, threshold bars, centreline, edge lights, numbers pad
  const ry = 6.6;
  m.quad([-RUNWAY.wid / 2, ry, RUNWAY.z - RUNWAY.len / 2], [RUNWAY.wid / 2, ry, RUNWAY.z - RUNWAY.len / 2],
         [RUNWAY.wid / 2, ry, RUNWAY.z + RUNWAY.len / 2], [-RUNWAY.wid / 2, ry, RUNWAY.z + RUNWAY.len / 2], [0.16, 0.17, 0.20]);
  for (let i = 0; i < 6; i++) {
    const x = -RUNWAY.wid / 2 + 5 + i * 7.4;
    m.box(x, ry + 0.3, RUNWAY.z + RUNWAY.len / 2 - 26, 3.4, 0.4, 34, C.white);
    m.box(x, ry + 0.3, RUNWAY.z - RUNWAY.len / 2 + 26, 3.4, 0.4, 34, C.white);
  }
  for (let z = RUNWAY.z - RUNWAY.len / 2 + 70; z < RUNWAY.z + RUNWAY.len / 2 - 60; z += 52)
    m.box(0, ry + 0.3, z, 2.2, 0.4, 26, [1, 0.85, 0.3]);
  for (let z = RUNWAY.z - RUNWAY.len / 2; z <= RUNWAY.z + RUNWAY.len / 2; z += 62) {
    m.box(-RUNWAY.wid / 2 - 4, ry + 1.6, z, 1.6, 3.2, 1.6, [1, 0.75, 0.25]);
    m.box(RUNWAY.wid / 2 + 4, ry + 1.6, z, 1.6, 3.2, 1.6, [1, 0.75, 0.25]);
  }
  // hangar + tower + fuel drums by the strip
  m.box(95, 16, RUNWAY.z + 150, 64, 20, 44, [0.30, 0.48, 0.58]);
  m.box(95, 29, RUNWAY.z + 150, 70, 7, 50, [0.85, 0.42, 0.18]);
  m.box(-95, 26, RUNWAY.z + 40, 18, 40, 18, C.wall);
  m.box(-95, 50, RUNWAY.z + 40, 24, 9, 24, [0.12, 0.30, 0.48]);
  for (let i = 0; i < 6; i++) m.cyl(58 + (i % 3) * 7, ry, RUNWAY.z - 120 + Math.floor(i / 3) * 8, 2.6, 6, C.red, 8);
  // towns: houses with prism roofs, a church spire in the harbour town
  const roofs = [C.roofR, C.roofB, C.roofP];
  for (const town of TOWNS) for (let i = 0; i < town.n; i++) {
    const x = town.x + (rng() - 0.5) * 330, z = town.z + (rng() - 0.5) * 300;
    const h = terrainHeight(x, z); if (h < 3 || h > 90) continue;
    const w = 16 + rng() * 14, d = 14 + rng() * 12, hh = 11 + rng() * 10;
    m.box(x, h + hh / 2, z, w, hh, d, rng() > 0.5 ? C.wall : C.wall2);
    const rc = roofs[Math.floor(rng() * 3)];
    m.quad([x - w / 2 - 2, h + hh, z - d / 2 - 2], [x + w / 2 + 2, h + hh, z - d / 2 - 2], [x, h + hh + 8, z], [x, h + hh + 8, z], rc);
    m.quad([x + w / 2 + 2, h + hh, z + d / 2 + 2], [x - w / 2 - 2, h + hh, z + d / 2 + 2], [x, h + hh + 8, z], [x, h + hh + 8, z], shade(rc, 0.85));
    m.quad([x - w / 2 - 2, h + hh, z + d / 2 + 2], [x - w / 2 - 2, h + hh, z - d / 2 - 2], [x, h + hh + 8, z], [x, h + hh + 8, z], shade(rc, 0.75));
    m.quad([x + w / 2 + 2, h + hh, z - d / 2 - 2], [x + w / 2 + 2, h + hh, z + d / 2 + 2], [x, h + hh + 8, z], [x, h + hh + 8, z], shade(rc, 0.92));
    m.box(x, h + hh * 0.45, z - d / 2 - 0.4, 4, 6, 0.8, [1, 0.82, 0.35]); // lit window
  }
  m.box(300, terrainHeight(300, 860) + 22, 860, 20, 44, 20, C.wall);
  m.cone(300, terrainHeight(300, 860) + 44, 860, 15, 30, C.roofB, 4);
  // lighthouse with red bands
  const lh = terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z);
  for (let i = 0; i < 5; i++) m.cyl(LIGHTHOUSE.x, lh + i * 17, LIGHTHOUSE.z, 11 - i * 0.9, 17, i % 2 ? C.red : C.white, 10);
  m.cyl(LIGHTHOUSE.x, lh + 85, LIGHTHOUSE.z, 8, 10, [1, 0.85, 0.3], 10);
  m.cone(LIGHTHOUSE.x, lh + 95, LIGHTHOUSE.z, 10, 14, [0.15, 0.15, 0.2], 10);
  // forest: pines on slopes, palms on beaches
  for (let i = 0; i < 900; i++) {
    const x = (rng() - 0.5) * 3800, z = (rng() - 0.5) * 3800, h = terrainHeight(x, z);
    if (h < 2 || h > 230) continue;
    if (Math.abs(x) < 90 && Math.abs(z - RUNWAY.z) < 420) continue;
    if (h < 16) { // palm
      m.cyl(x, h, z, 1.1, 17, C.trunk, 5);
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        m.tri([x, h + 18, z], [x + Math.cos(a) * 15, h + 12, z + Math.sin(a) * 15],
              [x + Math.cos(a + 0.5) * 13, h + 13.5, z + Math.sin(a + 0.5) * 13], C.palm);
      }
    } else {
      const s = 0.8 + rng() * 0.9;
      m.cyl(x, h, z, 1.3 * s, 7 * s, C.trunk, 5);
      m.cone(x, h + 5 * s, z, 8.5 * s, 20 * s, rng() > 0.5 ? C.pine : C.pine2, 7);
      m.cone(x, h + 16 * s, z, 6 * s, 15 * s, C.pine2, 7);
    }
  }
  // harbour boats with sails
  for (let i = 0; i < 11; i++) {
    const x = 420 + rng() * 500, z = 700 + rng() * 700;
    if (terrainHeight(x, z) > -4) continue;
    m.box(x, 2.5, z, 7, 4, 22, [0.55, 0.32, 0.16]);
    m.cyl(x, 4, z, 0.7, 26, C.trunk, 5);
    m.tri([x, 29, z], [x, 6, z], [x, 6, z + 15], [0.98, 0.95, 0.88]);
  }
  // cargo target rings painted on the ground
  for (const t of TARGETS) {
    for (let i = 0; i < 20; i++) {
      const a0 = i / 20 * Math.PI * 2, a1 = (i + 1) / 20 * Math.PI * 2;
      const P = (a, r) => [t.x + Math.cos(a) * r, t.y + 1.2, t.z + Math.sin(a) * r];
      m.quad(P(a0, t.r), P(a1, t.r), P(a1, t.r - 9), P(a0, t.r - 9), i % 2 ? C.white : C.red);
    }
    m.box(t.x, t.y + 1, t.z, 10, 1.4, 10, [1, 0.8, 0.2]);
  }
  return m;
}

// ---- the Emberwing: twin-prop mail plane, nose toward -z in local space ----
export function buildPlane(m, mat, propAngle, gearDown) {
  const P = (x, y, z) => mat([x, y, z]);
  const body = [0.96, 0.94, 0.90], accent = [0.92, 0.36, 0.10], navy = [0.10, 0.22, 0.45];
  // fuselage: tapered segments
  const seg = [[-11, 1.1], [-8, 2.3], [-3, 2.9], [3, 2.8], [8, 2.0], [12.5, 1.0]];
  for (let s = 0; s < seg.length - 1; s++) {
    const [z0, r0] = seg[s], [z1, r1] = seg[s + 1], N = 10;
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
      const col = (i === 2 || i === 7) ? accent : body;   // cheatline stripe
      m.quad(P(Math.cos(a0) * r0, Math.sin(a0) * r0, z0), P(Math.cos(a1) * r0, Math.sin(a1) * r0, z0),
             P(Math.cos(a1) * r1, Math.sin(a1) * r1, z1), P(Math.cos(a0) * r1, Math.sin(a0) * r1, z1),
             shade(col, 0.82 + 0.3 * Math.max(0, Math.sin(a0))));
    }
  }
  // glass canopy
  m.ellipsoid(0, 0, 0, 1, 1, 1, navy, 4, 2); // placeholder removed below by scale trick
  m.data.length -= 4 * 5 * 2 * 3 * 9;
  const can = new Mesh();
  can.ellipsoid(0, 2.2, -4.6, 2.0, 1.7, 4.4, [0.15, 0.45, 0.75], 10, 5);
  for (let i = 0; i < can.data.length; i += 9) {
    const p = mat([can.data[i], can.data[i + 1], can.data[i + 2]]);
    m.data.push(p[0], p[1], p[2], can.data[i + 3], can.data[i + 4], can.data[i + 5],
                can.data[i + 6], can.data[i + 7], can.data[i + 8]);
  }
  // main wing with accent tips + aileron hint
  m.box(0, 1.1, -0.5, 34, 0.55, 5.6, body, mat);
  m.box(-15.6, 1.12, -0.5, 3.4, 0.6, 5.6, accent, mat);
  m.box(15.6, 1.12, -0.5, 3.4, 0.6, 5.6, accent, mat);
  m.box(0, 1.45, -0.5, 7, 0.3, 5.8, navy, mat);
  // tailplane + tall fin with sun disc
  m.box(0, 1.6, 11.8, 13, 0.45, 3.6, body, mat);
  m.box(-5.8, 1.62, 11.8, 2.2, 0.5, 3.6, accent, mat);
  m.box(5.8, 1.62, 11.8, 2.2, 0.5, 3.6, accent, mat);
  m.quad(P(0, 1.8, 8.6), P(0, 1.8, 13.2), P(0, 7.6, 12.6), P(0, 6.4, 10.2), accent);
  m.quad(P(0.06, 3.4, 10.4), P(0.06, 3.4, 12.4), P(0.06, 5.9, 12.2), P(0.06, 5.2, 10.8), [1, 0.8, 0.25]);
  m.quad(P(-0.06, 3.4, 12.4), P(-0.06, 3.4, 10.4), P(-0.06, 5.2, 10.8), P(-0.06, 5.9, 12.2), [1, 0.8, 0.25]);
  // engine nacelles + spinning props + exhausts
  for (const sx of [-8.6, 8.6]) {
    m.box(sx, 0.7, -1.2, 2.9, 2.7, 10.5, navy, mat);
    m.box(sx, 0.7, -6.6, 3.0, 2.8, 0.8, [0.16, 0.16, 0.18], mat);
    for (let b = 0; b < 3; b++) {
      const a = propAngle + b * Math.PI * 2 / 3;
      const dx = Math.cos(a), dy = Math.sin(a);
      m.quad(P(sx - dy * 0.55, 0.7 + dx * 0.55, -7.3), P(sx + dy * 0.55, 0.7 - dx * 0.55, -7.3),
             P(sx + dx * 5.4 + dy * 0.4, 0.7 + dy * 5.4 - dx * 0.4, -7.3),
             P(sx + dx * 5.4 - dy * 0.4, 0.7 + dy * 5.4 + dx * 0.4, -7.3), [0.14, 0.14, 0.16]);
      m.box(sx + dx * 5.0, 0.7 + dy * 5.0, -7.3, 1.1, 1.1, 0.25, [1, 0.8, 0.25], mat);
    }
    m.ellipsoid(sx, 0, 0, 1, 1, 1, navy, 2, 1); m.data.length -= 2 * 1 * 2 * 3 * 9;
    const spin = new Mesh(); spin.ellipsoid(sx, 0.7, -7.5, 0.85, 0.85, 1.5, accent, 8, 4);
    for (let i = 0; i < spin.data.length; i += 9) {
      const p = mat([spin.data[i], spin.data[i + 1], spin.data[i + 2]]);
      m.data.push(p[0], p[1], p[2], spin.data[i + 3], spin.data[i + 4], spin.data[i + 5],
                  spin.data[i + 6], spin.data[i + 7], spin.data[i + 8]);
    }
  }
  // cargo pod under the belly + landing gear
  m.box(0, -3.1, 1.5, 4.4, 2.2, 9, accent, mat);
  if (gearDown) for (const [gx, gz] of [[-3.4, -2], [3.4, -2], [0, 9.5]]) {
    m.box(gx, -3.6, gz, 0.7, 3.4, 0.7, [0.5, 0.5, 0.55], mat);
    m.box(gx, -5.4, gz, 1.5, 2.2, 2.6, [0.10, 0.10, 0.12], mat);
  }
  // nav lights
  m.box(-17.2, 1.2, -0.5, 0.8, 0.8, 0.8, [1, 0.15, 0.1], mat);
  m.box(17.2, 1.2, -0.5, 0.8, 0.8, 0.8, [0.2, 1, 0.35], mat);
}

function buildRing(m, ring, col, scale = 1, spin = 0) {
  const seg = 26, tube = 1.7 * scale, R = RING_R * scale;
  // ring faces the incoming pilot: orient toward previous point roughly south
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2 + spin, a1 = (i + 1) / seg * Math.PI * 2 + spin;
    const P = (a, dr, dz) => [ring.x + Math.cos(a) * (R + dr), ring.y + Math.sin(a) * (R + dr), ring.z + dz];
    const c = shade(col, i % 2 ? 1.0 : 0.72);
    m.quad(P(a0, -tube, -tube), P(a1, -tube, -tube), P(a1, tube, -tube), P(a0, tube, -tube), c);
    m.quad(P(a0, tube, tube), P(a1, tube, tube), P(a1, -tube, tube), P(a0, -tube, tube), shade(c, 0.8));
    m.quad(P(a0, tube, -tube), P(a1, tube, -tube), P(a1, tube, tube), P(a0, tube, tube), shade(c, 1.12));
    m.quad(P(a0, -tube, tube), P(a1, -tube, tube), P(a1, -tube, -tube), P(a0, -tube, -tube), shade(c, 0.62));
  }
  // beacon gems at top and bottom
  m.box(ring.x, ring.y + R + 3.4, ring.z, 3.2, 3.2, 3.2, [1, 0.9, 0.4]);
  m.box(ring.x, ring.y - R - 3.4, ring.z, 3.2, 3.2, 3.2, [1, 0.9, 0.4]);
}

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl', { antialias: true });
    this.prog = program(gl, VS, FS);
    this.skyProg = program(gl, SKY_VS, SKY_FS);
    this.staticMesh = buildStatic().upload(gl);
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
  }
  draw(state) {
    const gl = this.gl, cv = gl.canvas;
    const dpr = Math.min(devicePixelRatio || 1, 1.6);
    const w = Math.floor(cv.clientWidth * dpr), h = Math.floor(cv.clientHeight * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.98, 0.62, 0.38, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // sky
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.skyProg);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    const sp = gl.getAttribLocation(this.skyProg, 'p');
    gl.enableVertexAttribArray(sp); gl.vertexAttribPointer(sp, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(gl.getUniformLocation(this.skyProg, 'fwd'),
      Math.sin(state.camHdg), 0, -Math.cos(state.camHdg));
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 't'), state.time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(sp);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    // camera matrices
    const mvp = viewProj(state.cam, state.look, w / h);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.prog, 'mvp'), false, mvp);
    gl.uniform3f(gl.getUniformLocation(this.prog, 'cam'), state.cam[0], state.cam[1], state.cam[2]);
    const loc = { p: gl.getAttribLocation(this.prog, 'p'), n: gl.getAttribLocation(this.prog, 'n'), c: gl.getAttribLocation(this.prog, 'c') };
    const bind = (mesh) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      gl.enableVertexAttribArray(loc.p); gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 36, 0);
      gl.enableVertexAttribArray(loc.n); gl.vertexAttribPointer(loc.n, 3, gl.FLOAT, false, 36, 12);
      gl.enableVertexAttribArray(loc.c); gl.vertexAttribPointer(loc.c, 3, gl.FLOAT, false, 36, 24);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    };
    bind(this.staticMesh);
    // dynamic mesh: rings, plane, clouds, crates, smoke, birds
    const dyn = new Mesh();
    RINGS.forEach((ring, i) => {
      if (i < state.ringIdx) buildRing(dyn, ring, [0.35, 0.95, 0.45], 1);
      else if (i === state.ringIdx) buildRing(dyn, ring, [1.0, 0.72, 0.12], 1 + 0.035 * Math.sin(state.time * 4), state.time * 0.25);
      else buildRing(dyn, ring, [0.75, 0.85, 1.0], 1);
    });
    for (const cl of CLOUDS) {
      const x = ((cl.x + state.time * cl.drift + 2600) % 5200) - 2600;
      dyn.ellipsoid(x, cl.y, cl.z, cl.s, cl.s * 0.22, cl.s * 0.55, [1.22, 1.02, 0.98], 9, 4);
      dyn.ellipsoid(x + cl.s * 0.45, cl.y + cl.s * 0.10, cl.z + 20, cl.s * 0.62, cl.s * 0.20, cl.s * 0.42, [1.26, 1.08, 1.02], 9, 4);
    }
    // volcano smoke puffs rising and drifting east
    for (let i = 0; i < 11; i++) {
      const t = ((state.time * 0.045 + i / 11) % 1);
      dyn.ellipsoid(VOLCANO.x + t * 420 + Math.sin(i * 7) * 26, 360 + t * 330, VOLCANO.z + t * 90,
        20 + t * 58, 13 + t * 28, 20 + t * 44, shade([0.96, 0.86, 0.88], 1 - t * 0.15), 8, 4);
    }
    // gull flock circling the harbour
    for (let i = 0; i < 9; i++) {
      const a = state.time * 0.25 + i * 0.7, r = 260 + (i % 3) * 60;
      const x = 500 + Math.cos(a) * r, y = 240 + Math.sin(state.time + i) * 14, z = 760 + Math.sin(a) * r;
      const flap = Math.sin(state.time * 9 + i * 2) * 3.2;
      dyn.tri([x - 6, y + flap, z], [x, y, z], [x, y, z + 3], [0.98, 0.98, 0.98]);
      dyn.tri([x + 6, y + flap, z], [x, y, z + 3], [x, y, z], [0.92, 0.92, 0.95]);
    }
    // falling / landed cargo crates with little parachutes
    for (const crate of state.crates) {
      dyn.box(crate.x, crate.y, crate.z, 5, 5, 5, [0.72, 0.50, 0.26]);
      dyn.box(crate.x, crate.y + 0.4, crate.z, 5.6, 1.2, 5.6, [0.92, 0.36, 0.10]);
      if (!crate.landed) dyn.cone(crate.x, crate.y + 7, crate.z, 8, 5, [0.98, 0.55, 0.20], 8);
    }
    // exhaust / speed streak particles behind the plane
    for (const pt of state.particles) dyn.box(pt.x, pt.y, pt.z, pt.s, pt.s, pt.s, pt.col);
    if (!state.cockpit) buildPlane(dyn, state.planeMat, state.propAngle, state.gear);
    else { // nose + wing roots visible from the cockpit
      buildPlane(dyn, state.planeMat, state.propAngle, state.gear);
    }
    const dynUp = dyn.upload(gl);
    bind(dynUp);
    gl.deleteBuffer(dynUp.buf);
  }
}

function viewProj(cam, look, aspect) {
  const fov = 1.12, near = 0.6, far = 9000;
  const f = 1 / Math.tan(fov / 2);
  const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  let zx = cam[0] - look[0], zy = cam[1] - look[1], zz = cam[2] - look[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = zz * 0 - 1 * 0 + (1 * zz - 0 * zy), xy = 0 * zx - 0 * zz, xz = 0 * zy - 1 * zx;
  // x = up × z with up=(0,1,0) → (zz? ) compute properly:
  xx = 1 * zz - 0 * zy; xy = 0 * zx - 0 * zz; xz = 0 * zy - 1 * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const view = [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * cam[0] + xy * cam[1] + xz * cam[2]),
    -(yx * cam[0] + yy * cam[1] + yz * cam[2]),
    -(zx * cam[0] + zy * cam[1] + zz * cam[2]), 1];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += proj[k * 4 + r] * view[c * 4 + k];
    out[c * 4 + r] = s;
  }
  return out;
}

// rotation matrix helper: heading (yaw about Y), pitch, roll → point transform
export function planeMatrix(pos, hdg, pitch, roll) {
  const cy = Math.cos(hdg), sy = Math.sin(hdg);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return ([x, y, z]) => {
    // roll about z (forward axis is -z, roll in xy plane)
    let x1 = x * cr - y * sr, y1 = x * sr + y * cr, z1 = z;
    // pitch about x
    let y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp, x2 = x1;
    // yaw about y: heading 0 = facing -z, positive heading turns east (+x)
    const x3 = x2 * cy - z2 * sy, z3 = x2 * sy + z2 * cy;
    return [pos[0] + x3, pos[1] + y2, pos[2] + z3];
  };
}
export function forwardVec(hdg, pitch) {
  return [Math.sin(hdg) * Math.cos(pitch), Math.sin(pitch), -Math.cos(hdg) * Math.cos(pitch)];
}
