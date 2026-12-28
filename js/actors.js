/* PLANET XI - the players: planet heads, shirts, rubber limbs, and every pose.
   All 22 players share a handful of instanced meshes, so a phone draws them in about 25 calls.
   Local axes of a body: +z forward, +y up, +x to the player's left. */
(function (G) {
  'use strict';
  const { ST } = G.PXI, A = G.ART, T3 = G.THREE, PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, hyp = Math.hypot, sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const NF = 17; // numbers stored per player and frame: x y z h ph st stt sdur sa sb sc vx vz off lookx lookz gk

  /* ---------- geometry ---------- */
  function merge(parts) { // [{ g, m?, c? }] -> one geometry with position, normal, uv and color
    const P = [], N = [], U = [], C = [], I = []; let o = 0; const v = new T3.Vector3(), n = new T3.Vector3(), nm = new T3.Matrix3();
    for (const { g, m, c } of parts) { const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, col = new T3.Color(c || '#ffffff'); if (m) nm.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n.fromBufferAttribute(q, i); if (m) { v.applyMatrix4(m); n.applyMatrix3(nm).normalize(); } P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); C.push(col.r, col.g, col.b); } const ix = g.index ? g.index.array : [...Array(p.count).keys()]; for (const k of ix) I.push(k + o); o += p.count; }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T3.Matrix4().compose(new T3.Vector3(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz, 'YXZ')), new T3.Vector3(sx, sy, sz));
  const ball = (w = 14, h = 10) => new T3.SphereGeometry(1, w, h);
  // a flat pebble stuck on the head at yaw / pitch, facing outwards
  const pebble = (yaw, pitch, rx, ry, d, out, c, roll = 0, g) => ({ g: g || ball(), c, m: new T3.Matrix4().makeRotationFromEuler(new T3.Euler(-pitch, yaw, 0, 'YXZ')).multiply(mat(0, 0, out, 0, 0, roll, rx, ry, d)) });
  const INK = A.INK, W = '#ffffff';
  const eye = (s, big = 1, pup = 1, dy = 0) => [pebble(s * .4, .13, .235 * big, .285 * big, .1, .93, W), pebble(s * .36, .12 + dy, .115 * pup, .15 * pup, .07, 1.0, INK), pebble(s * .36 - .05, .19 + dy, .04 * pup, .05 * pup, .04, 1.055, W)];
  const brow = (s, tilt, up = .53) => pebble(s * .4, up, .2, .05, .06, .985, INK, s * tilt);
  const FACES = {
    focus: () => merge([...eye(1), ...eye(-1), brow(1, .34), brow(-1, .34), pebble(0, -.36, .13, .03, .05, .97, INK)]),
    happy: () => { const arc = new T3.TorusGeometry(1, .27, 6, 12, PI); return merge([pebble(.4, .06, .17, .19, .12, .985, INK, 0, arc), pebble(-.4, .06, .17, .19, .12, .985, INK, 0, arc), pebble(0, -.34, .24, .17, .08, .93, INK), pebble(0, -.42, .15, .08, .06, .985, '#ff5f6e')]); },
    worry: () => merge([...eye(1, 1.1, .72, -.02), ...eye(-1, 1.1, .72, -.02), brow(1, -.36, .6), brow(-1, -.36, .6), pebble(0, -.4, .085, .1, .06, .97, INK)]),
    dizzy: () => { const b = new T3.BoxGeometry(2, .5, 1), x = s => [pebble(s * .4, .12, .15, .13, .05, .99, INK, PI / 4, b), pebble(s * .4, .12, .15, .13, .05, .99, INK, -PI / 4, b)]; return merge([...x(1), ...x(-1), pebble(0, -.36, .12, .09, .06, .96, INK)]); }
  };
  const cone = (r, h, s = 7) => new T3.ConeGeometry(r, h, s);
  /* What each planet wears on its head (head radius = 1). */
  const HATS = {
    earth: () => merge([{ g: ball(12, 9), c: '#d9dbe6', m: mat(0, 0, 0, 0, 0, 0, .19, .19, .19) }]), // little moon, circles the head
    mars: () => merge([{ g: new T3.CylinderGeometry(.2, .52, .5, 12), c: '#b9472a', m: mat(0, 1.08, -.05) }, { g: new T3.CylinderGeometry(.155, .155, .04, 12), c: '#ffc72e', m: mat(0, 1.34, -.05) }]),
    saturn: () => { const t = new T3.TorusGeometry(1, .17, 8, 40), u = new T3.TorusGeometry(1, .07, 6, 40), r = mat(0, 0, 0, PI / 2 - .2, .18, 0); return merge([{ g: t, c: '#fff0c4', m: r.clone().multiply(mat(0, 0, 0, 0, 0, 0, 1.48, 1.48, .34)) }, { g: u, c: '#c98a3c', m: r.clone().multiply(mat(0, 0, 0, 0, 0, 0, 1.84, 1.84, .5)) }]); },
    jupiter: () => { const s = new T3.Shape(); [[-.12, 0], [.2, .34], [.04, .36], [.3, .78], [-.2, .3], [-.02, .28]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const g = new T3.ExtrudeGeometry(s, { depth: .16, bevelEnabled: false }); return merge([{ g, c: '#ffe14d', m: mat(0, .92, -.08, 0, 0, .12) }]); },
    neptune: () => merge([-.72, -.36, 0, .36, .72].map((a, i) => ({ g: cone(.2, .62 - Math.abs(a) * .28, 5), c: i % 2 ? '#7be8ff' : '#e4fbff', m: new T3.Matrix4().makeRotationX(a).multiply(mat(0, 1.18 - Math.abs(a) * .06, 0)) }))),
    moon: () => merge([{ g: new T3.CylinderGeometry(.03, .03, .8, 6), c: '#e9ebf5', m: mat(0, 1.3, 0) }, { g: new T3.BoxGeometry(.5, .3, .035), c: '#ff5136', m: mat(-.27, 1.53, 0) }]),
    sun: () => merge([...Array(13)].map((_, i) => { const a = i / 13 * TAU; return { g: cone(.2, .44, 5), c: i % 2 ? '#ff7a1a' : '#ff9d1c', m: new T3.Matrix4().makeRotationZ(a).multiply(mat(0, 1.12, -.22, -.22)) }; })),
    pluto: () => merge([{ g: new T3.SphereGeometry(1.05, 18, 8, 0, TAU, 0, PI * .36), c: '#5b2a6e', m: mat(0, .03, -.02, -.12) }, { g: new T3.TorusGeometry(.97, .13, 7, 22), c: '#ffffff', m: mat(0, .5, -.07, PI / 2 - .12) }, { g: ball(10, 8), c: '#ffffff', m: mat(0, 1.22, -.15, 0, 0, 0, .24, .24, .24) }]),
    mercury: () => merge([{ g: new T3.TorusGeometry(.9, .1, 7, 24), c: '#1264ff', m: mat(0, .52, -.03, PI / 2 - .1) }, { g: ball(14, 8), c: '#7db4ff', m: mat(0, .6, .86, .2, 0, 0, .6, .055, .42) }, // a narrow racing visor, and the wings of the messenger
      ...[1, -1].flatMap(s => [0, 1, 2].map(i => ({ g: cone(.13 - i * .015, .78 - i * .17, 6), c: i % 2 ? '#dfe8f5' : '#ffffff', m: mat(s * (1.02 + i * .03), .8 - i * .21, -.3, -.75, 0, s * (-.45 - i * .32)) })))]),
    venus: () => merge([{ g: new T3.TorusGeometry(.875, .12, 7, 26), c: '#ffc72e', m: mat(0, .56, -.03, PI / 2 - .12) }, { g: new T3.OctahedronGeometry(.17), c: '#8b3df0', m: mat(0, .68, .86, -.3) }, // gold headband with a gem, a curl of cloud on top, long lashes
      ...[[0, 1.0, -.1, .36], [.24, 1.16, -.16, .27], [.3, 1.38, -.18, .19], [.13, 1.52, -.16, .14]].map(([x, y, z, s], i) => ({ g: ball(10, 8), c: i % 2 ? '#f6e2b5' : '#fff6e0', m: mat(x, y, z, 0, 0, 0, s, s * .82, s) })),
      ...[1, -1].flatMap(s => [0, 1, 2].map(i => pebble(s * (.66 + i * .035), .37 - i * .11, .1, .032, .05, .97, INK, s * (.75 - i * .3))))]),
    uranus: () => { const r = mat(0, .24, -.06, PI / 2 - .56, .1, 0).premultiply(new T3.Matrix4().makeRotationZ(.42)), on = (a, s, c) => ({ g: ball(9, 7), c, m: r.clone().multiply(mat(Math.cos(a) * 1.36, Math.sin(a) * 1.36, 0, 0, 0, 0, s, s, s)) }); // the tilted ring, worn like a hat that slipped, with two little moons
      return merge([{ g: new T3.TorusGeometry(1, .15, 8, 40), c: '#14235c', m: r.clone().multiply(mat(0, 0, 0, 0, 0, 0, 1.22, 1.22, .5)) }, { g: new T3.TorusGeometry(1, .06, 6, 40), c: '#eafffe', m: r.clone().multiply(mat(0, 0, 0, 0, 0, 0, 1.47, 1.47, .8)) }, on(.7, .15, '#ffc72e'), on(3.5, .11, '#ffffff'),
        ...[1, -1].map(s => pebble(s * .62, -.2, .13, .07, .04, .965, '#5cc7d6', s * .1))]); },
    titan: () => merge([{ g: new T3.SphereGeometry(1.12, 20, 9, 0, TAU, 0, PI * .37), c: '#2c2733', m: mat(0, .02, -.05, -.14) }, { g: new T3.TorusGeometry(1.03, .12, 7, 26), c: '#ffa314', m: mat(0, .47, -.1, PI / 2 - .14) }, // a bulky helmet: dome, rim, a thick crest and two ear plates
      ...[-.95, -.55, -.15, .25, .62].map((a, i) => ({ g: new T3.BoxGeometry(.24, .34 - Math.abs(i - 2) * .04, .44), c: i % 2 ? '#ffc24d' : '#ffa314', m: new T3.Matrix4().makeRotationX(a).multiply(mat(0, 1.2, 0)) })),
      ...[1, -1].flatMap(s => [{ g: ball(12, 9), c: '#2c2733', m: mat(s * .97, .1, -.14, 0, 0, 0, .19, .42, .36) }, { g: ball(9, 7), c: '#ffa314', m: mat(s * 1.11, .12, -.12, 0, 0, 0, .1, .15, .15) }])])
  };
  function limbGeo() { // capsule from y=0 to y=1, radius 1
    const pr = [], cap = .27, n = 3; for (let i = 0; i <= n; i++) { const a = -PI / 2 + i / n * PI / 2; pr.push(new T3.Vector2(Math.max(.001, Math.cos(a)), Math.sin(a) * cap)); } for (let i = 0; i <= n; i++) { const a = i / n * PI / 2; pr.push(new T3.Vector2(Math.max(.001, Math.cos(a)), 1 + Math.sin(a) * cap)); } return new T3.LatheGeometry(pr, 7);
  }
  function torsoGeo() { const p = [[.001, -.07], [.17, -.06], [.255, .0], [.265, .12], [.285, .28], [.3, .4], [.265, .5], [.17, .56], [.001, .585]].map(([r, y]) => new T3.Vector2(r, y)); const g = new T3.LatheGeometry(p, 18, -PI / 2); g.scale(1, 1, .84); const u = g.attributes.uv, q = g.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, clamp((q.getY(i) + .03) / .58, .01, .99)); g.computeVertexNormals(); return g; }
  function bootGeo() { const g = ball(12, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) * .1, y = p.getY(i) * .1, z = p.getZ(i) * .2 + .06; if (y < -.055) y = -.055; if (z > 0) y *= 1 - z * .9; p.setXYZ(i, x, y, z); } g.computeVertexNormals(); return g; }

  /* ---------- materials ---------- */
  const LIGHT = new T3.Vector3(-.45, .82, .36).normalize();
  // Toon shading with a rim of light and, for shiny things, one crisp highlight.
  function toy(p, o = {}) {
    const m = new T3.MeshToonMaterial(p); m.onBeforeCompile = s => {
      s.uniforms.uL = { value: LIGHT }; let vh = '', vb = '', fh = 'uniform vec3 uL;\n', fb = '';
      if (o.cell) { vh += 'attribute vec2 aCell;uniform vec2 uCell;'; s.uniforms.uCell = { value: o.cell }; vb += 'vMapUv = uv*uCell+aCell;'; }
      if (o.two) { vh += 'attribute vec3 aA;attribute vec3 aB;attribute float aS;varying vec3 vA;varying vec3 vB;varying vec2 vS;'; vb += 'vA=aA;vB=aB;vS=vec2(position.y,aS);'; fh += 'varying vec3 vA;varying vec3 vB;varying vec2 vS;'; fb += 'diffuseColor.rgb*=vS.x>vS.y?vB:vA;'; }
      s.vertexShader = vh + '\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n' + vb);
      if (fb) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + fb);
      s.fragmentShader = fh + '\n' + s.fragmentShader.replace('#include <opaque_fragment>', `vec3 vd=normalize(vViewPosition);vec3 ld=normalize((viewMatrix*vec4(uL,0.)).xyz);float rim=smoothstep(.62,.8,1.-dot(normal,vd))*smoothstep(-.2,.5,dot(normal,ld));outgoingLight+=diffuseColor.rgb*rim*.35;${o.shine ? `float sp=smoothstep(.972,.982,dot(normal,normalize(vd+ld)));outgoingLight=mix(outgoingLight,vec3(1.),sp*${o.shine.toFixed(2)});` : ''}\n#include <opaque_fragment>`);
    }; m.customProgramCacheKey = () => JSON.stringify([!!o.cell, !!o.two, o.shine || 0]); return m;
  }
  const outU = { uW: { value: .02 }, uPx: { value: .001 }, uC: { value: new T3.Color(INK) } };
  const outMat = new T3.ShaderMaterial({ uniforms: outU, side: T3.BackSide, vertexShader: `uniform float uW,uPx;void main(){vec4 p=vec4(position,1.);mat4 m=modelViewMatrix;
#ifdef USE_INSTANCING
m=m*instanceMatrix;
#endif
vec4 v=m*p;vec3 n=normalize(mat3(m)*normal);v.xyz+=n*max(uW,uPx*-v.z);gl_Position=projectionMatrix*v;}`, fragmentShader: 'uniform vec3 uC;void main(){gl_FragColor=vec4(uC,1.);\n#include <colorspace_fragment>\n}' });

  /* ---------- the squad on screen ---------- */
  const HR = { jupiter: .5, pluto: .41, moon: .45 }, SC = { jupiter: 1.07, pluto: .92, mercury: .94, venus: .97, uranus: .95, titan: 1.05 };
  class Squad {
    constructor(scene, match) {
      const n = match.P.length; this.n = n; this.m = match; this.scene = scene; this.big = 1; const g = this.g = new T3.Group(); scene.add(g); this.disp = [];
      // atlas with all shirts and both planets
      const cw = 384, ch = 192, sc = A.cv(cw * 4, ch * 6), sg = sc.getContext('2d'); this.cells = [];
      match.P.forEach((p, i) => { const d = match.T[p.team].data, kit = match.o.kits[p.team] ? d.alt : d.kit, x = i % 4, y = (i / 4) | 0; A.shirt(sg, x * cw, y * ch, cw, ch, kit, p.num, p.name, p.gk ? d.gk : null); this.cells.push([x / 4, 1 - (y + 1) / 6]); });
      const hc = A.cv(512, 512), hg = hc.getContext('2d'); match.T.forEach((T, i) => hg.drawImage(A.planet(T.data.id), 0, i * 256));
      const tex = c => { const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; this.disp.push(t); return t; };
      const inst = (geo, material, count, o = {}) => { const m = new T3.InstancedMesh(geo, material, count); m.frustumCulled = false; m.castShadow = !o.flat; m.instanceMatrix.setUsage(T3.DynamicDrawUsage); g.add(m); this.disp.push(geo, material, m); if (o.out !== false) { const k = new T3.InstancedMesh(geo, outMat, count); k.instanceMatrix = m.instanceMatrix; k.frustumCulled = false; k.renderOrder = -1; g.add(k); m.userData.out = k; } return m; };
      const cellAttr = (geo, list) => geo.setAttribute('aCell', new T3.InstancedBufferAttribute(new Float32Array(list.flat()), 2));
      const tg = torsoGeo(); cellAttr(tg, this.cells); this.sg = sg; this.stex = tex(sc); this.torso = inst(tg, toy({ map: this.stex }, { cell: new T3.Vector2(1 / 4, 1 / 6) }), n);
      const hgeo = new T3.SphereGeometry(1, 22, 15); cellAttr(hgeo, match.P.map(p => [0, p.team ? 0 : .5])); this.head = inst(hgeo, toy({ map: tex(hc) }, { cell: new T3.Vector2(1, .5), shine: .75 }), n);
      const fm = toy({ vertexColors: true }); this.faces = ['focus', 'happy', 'worry', 'dizzy'].map(k => inst(FACES[k](), fm, n, { out: false, flat: true }));
      this.hats = match.T.map(T => inst(HATS[T.data.id](), toy({ vertexColors: true }), match.S.n));
      const lg = limbGeo(), L = n * 8, cA = new Float32Array(L * 3), cB = new Float32Array(L * 3), cS = new Float32Array(L), col = new T3.Color(), set = (a, i, c) => { col.set(c); a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; };
      const boots = ['#ff5136', '#ffc72e', '#ffffff', '#2f6bff', '#14b8a0', '#ff5fa2']; this.bootC = [];
      match.P.forEach((p, i) => { const d = match.T[p.team].data, kit = match.o.kits[p.team] ? d.alt : d.kit, sh = p.gk ? d.gk : kit.a, so = p.gk ? INK : kit.c, sk = d.skin, sock = p.gk ? d.gk : kit.s; for (let s = 0; s < 2; s++) { const o = i * 8 + s * 4; set(cA, o, so); set(cB, o, sk); cS[o] = .6; set(cA, o + 1, sk); set(cB, o + 1, sock); cS[o + 1] = .12; set(cA, o + 2, sh); set(cB, o + 2, p.gk ? sh : sk); cS[o + 2] = .62; set(cA, o + 3, p.gk ? sh : sk); set(cB, o + 3, p.gk ? sh : sk); cS[o + 3] = .5; } this.bootC.push(boots[(p.i * 5 + p.team * 2) % 6]); });
      lg.setAttribute('aA', new T3.InstancedBufferAttribute(cA, 3)); lg.setAttribute('aB', new T3.InstancedBufferAttribute(cB, 3)); lg.setAttribute('aS', new T3.InstancedBufferAttribute(cS, 1)); this.limb = inst(lg, toy({}, { two: true }), L);
      const colored = (m, f) => { for (let i = 0; i < m.count; i++) m.setColorAt(i, col.set(f(i))); return m; };
      this.hand = colored(inst(ball(10, 8), toy({}), n * 2), i => { const p = match.P[i >> 1]; return p.gk ? '#ffffff' : match.T[p.team].data.skin; });
      this.boot = colored(inst(bootGeo(), toy({}, { shine: .5 }), n * 2), i => this.bootC[i >> 1]);
      this.hip = colored(inst(ball(12, 9), toy({}), n), i => { const p = match.P[i], d = match.T[p.team].data; return p.gk ? INK : (match.o.kits[p.team] ? d.alt : d.kit).c; });
      { const gold = toy({ color: '#ffc72e' }, { shine: .9 }), pts = [[.001, 0], [.13, 0], [.13, .04], [.035, .07], [.035, .15], [.1, .2], [.14, .3], [.145, .38], [.12, .38], [.09, .24], [.001, .22]].map(q => new T3.Vector2(...q)), cg = new T3.LatheGeometry(pts, 14), hg2 = new T3.TorusGeometry(.17, .02, 6, 14); this.cup = new T3.Group(); for (const [q, y] of [[cg, 0], [hg2, .29]]) { const k = new T3.Mesh(q, gold), u = new T3.Mesh(q, outMat); k.position.y = u.position.y = y; k.scale.y = u.scale.y = y ? .6 : 1; this.cup.add(k, u); } this.cup.visible = false; g.add(this.cup); this.disp.push(cg, hg2, gold); }
      this.R3b = new T3.Matrix4(); this.R = new T3.Matrix4(); this.TM = new T3.Matrix4(); this.H = new T3.Matrix4(); this.L = new T3.Matrix4(); this.q = new T3.Quaternion(); this.e = new T3.Euler(0, 0, 0, 'YXZ'); this.v = new T3.Vector3(); this.s = new T3.Vector3(); this.zero = new T3.Matrix4().makeScale(0, 0, 0); this.a = new T3.Vector3(); this.b = new T3.Vector3(); this.c = new T3.Vector3(); this.k = new T3.Vector3(); this.X = new T3.Vector3(); this.Y = new T3.Vector3(); this.Z = new T3.Vector3(); this.F = new T3.Vector3();
      this.foot = [[0, 0, 0], [0, 0, 0]]; this.toe = [0, 0]; this.arm = [[0, 0, 0], [0, 0, 0]]; this.top = new Float32Array(n * 3);
    }
    // somebody else wears this place now: paint his shirt again
    redress(i) { const p = this.m.P[i], d = this.m.T[p.team].data, kit = this.m.o.kits[p.team] ? d.alt : d.kit; A.shirt(this.sg, i % 4 * 384, ((i / 4) | 0) * 192, 384, 192, kit, p.num, p.name, p.gk ? d.gk : null); this.stex.needsUpdate = true; }
    outlines(on) { this.g.children.forEach(c => { if (c === this.cup) return; if (c.userData.out) c.userData.out.visible = on; }); }
    dispose() { this.scene.remove(this.g); this.disp.forEach(d => d.dispose && d.dispose()); }
    comp(m, x, y, z, rx, ry, rz, sx, sy, sz) { this.e.set(rx, ry, rz); this.q.setFromEuler(this.e); this.v.set(x, y, z); this.s.set(sx, sy, sz); return m.compose(this.v, this.q, this.s); }
    // one bone: capsule from world point a to b
    bone(i, a, b, r) { const Y = this.Y.subVectors(b, a), l = Y.length() || .001; Y.divideScalar(l); const X = this.X.crossVectors(Y, this.F); if (X.lengthSq() < .01) X.crossVectors(Y, this.s.set(1, .2, 0)); X.normalize(); const Z = this.Z.crossVectors(X, Y); const e = this.L.elements; e[0] = X.x * r; e[1] = X.y * r; e[2] = X.z * r; e[3] = 0; e[4] = Y.x * l; e[5] = Y.y * l; e[6] = Y.z * l; e[7] = 0; e[8] = Z.x * r; e[9] = Z.y * r; e[10] = Z.z * r; e[11] = 0; e[12] = a.x; e[13] = a.y; e[14] = a.z; e[15] = 1; this.limb.setMatrixAt(i, this.L); }
    // knee or elbow between a and b, bent towards pole
    joint(a, b, l1, l2, px, py, pz, rubber) { const k = this.k, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; let d = hyp(dx, dy, dz) || .001; if (rubber && d > l1 + l2 - .01) l1 = l2 = d * .505; const m = l1 + l2 - .004; if (d > m) { const f = m / d; b.set(a.x + dx * f, a.y + dy * f, a.z + dz * f); d = m; } const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, uz = (b.z - a.z) / d, q = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - q * q)), t = px * ux + py * uy + pz * uz; let vx = px - ux * t, vy = py - uy * t, vz = pz - uz * t; const n = hyp(vx, vy, vz) || 1; return k.set(a.x + ux * q + vx / n * h, a.y + uy * q + vy / n * h, a.z + uz * q + vz / n * h); }

    // F: frame numbers of all players, bx/bz: where the ball is, time: seconds for idle motion
    update(F, bx, by, bz, time) {
      this.cupAt = null; for (let i = 0; i < this.n; i++) this.pose(i, F, i * NF, bx, by, bz, time);
      this.cup.visible = !!this.cupAt; if (this.cupAt) { const [i, e] = this.cupAt, a = this.hand.instanceMatrix.array, u = i * 32, v = u + 16, s = this.big; this.cup.position.set((a[u + 12] + a[v + 12]) / 2, (a[u + 13] + a[v + 13]) / 2 + .03, (a[u + 14] + a[v + 14]) / 2); this.cup.rotation.y = time * 2.4; this.cup.scale.setScalar((.25 + .75 * e) * s); }
      for (const m of [this.torso, this.head, this.limb, this.hand, this.boot, this.hip, ...this.faces, ...this.hats]) m.instanceMatrix.needsUpdate = true;
    }
    hide(i) { const z = this.zero, p = this.m.P[i]; this.torso.setMatrixAt(i, z); this.head.setMatrixAt(i, z); this.hip.setMatrixAt(i, z); this.faces.forEach(f => f.setMatrixAt(i, z)); this.hats[p.team].setMatrixAt(p.i, z); for (let k = 0; k < 8; k++) this.limb.setMatrixAt(i * 8 + k, z); for (let k = 0; k < 2; k++) { this.hand.setMatrixAt(i * 2 + k, z); this.boot.setMatrixAt(i * 2 + k, z); } this.top[i * 3 + 1] = -99; }
    pose(i, F, o, bx, by, bz, time) {
      const p = this.m.P[i]; if (F[o + 13]) return this.hide(i); const id = this.m.T[p.team].data.id, x = F[o], y = F[o + 1], z = F[o + 2], h = F[o + 3], ph = F[o + 4], st = F[o + 5], t = F[o + 6], dur = F[o + 7] || .5, sa = F[o + 8], sb = F[o + 9], sc = F[o + 10], vx = F[o + 11], vz = F[o + 12], gk = p.gk;
      const v = hyp(vx, vz), k = clamp(v / 8.3, 0, 1.1), kk = Math.min(1, k * 4), foot = this.foot, arm = this.arm, toe = this.toe, S = (SC[id] || 1) * this.big; let yaw = PI / 2 - h, pitch = 0, roll = 0, hy = .6, dy = y, tp = 0, ty = 0, tr = 0, hp = 0, hyw = 0, hr = 0, face = 0, hatUp = 0, hatTurn = 0, pv = 0, look = 1, dx = 0;
      const legs = (q, w) => { for (let j = 0; j < 2; j++) { const a = ph + (j ? PI : 0), c = Math.cos(a), s = Math.sin(a), am = (.1 + .36 * q) * w; foot[j][0] = (j ? -1 : 1) * .115; foot[j][1] = .09 + Math.max(0, -s) * (.06 + .3 * q) * w + Math.max(0, -c) * .1 * q * w; foot[j][2] = c * am - .03 * q; toe[j] = c < 0 ? -c * .9 * q * w : -.35 * c * q * w; } };
      const arms = (q, w) => { for (let j = 0; j < 2; j++) { const c = Math.cos(ph + (j ? 0 : PI)); arm[j][0] = (j ? -1 : 1) * (.39 - .04 * q); arm[j][1] = .06 + .16 * q * w + Math.max(0, c) * .16 * q; arm[j][2] = .05 + c * (.1 + .3 * q) * w; } };
      const setA = (a, b) => { arm[0][0] = a[0]; arm[0][1] = a[1]; arm[0][2] = a[2]; arm[1][0] = b[0]; arm[1][1] = b[1]; arm[1][2] = b[2]; }, both = (ax, ay, az) => { arm[0][0] = ax; arm[1][0] = -ax; arm[0][1] = arm[1][1] = ay; arm[0][2] = arm[1][2] = az; };
      const run = () => { legs(k, kk); arms(k, kk); hy = .6 - .05 * k + Math.abs(Math.sin(ph)) * .055 * k + (k < .05 ? Math.sin(time * 2.4 + i) * .008 : 0); tp = .03 + .25 * k; ty = Math.cos(ph) * .22 * k; const vl = -vx * Math.sin(h) + vz * Math.cos(h); tr = clamp(vl * .035, -.3, .3); hp = -.12 * k; };
      switch (st) {
        case ST.KICK: { run(); const pw = sa || .6, a = t < .035 ? -t / .035 : t < .095 ? -1 + (t - .035) / .03 : Math.max(0, 1 - (t - .095) / (dur - .075)); /* the foot is through the ball when it leaves, .09 s after the start */ const f = foot[1]; f[0] = -.1; if (a < 0) { f[2] = .44 * a * pw; f[1] = .09 - .3 * a * pw; toe[1] = -a * .7; } else { f[2] = .6 * a * pw; f[1] = .09 + .46 * a * a * pw; toe[1] = -.5 * a; } foot[0][2] *= .4; foot[0][1] = .09; tp = -.2 * a * pw; ty = -.45 * a * pw; setA([.52, .3 + .15 * a, .28 * a], [-.46, .2, -.3 * a]); hp = .15; break; }
        case ST.POKE: { run(); const e = Math.sin(clamp(t / dur, 0, 1) * PI); foot[1][0] = -.08; foot[1][1] = .1 + .06 * e; foot[1][2] = .68 * e; foot[0][2] = -.26 * e; foot[0][1] = .09; hy = .6 - .13 * e; tp = -.18 * e; both(.55, .22, .02); break; }
        case ST.SLIDE: { const e = sm(t / .12); pitch = -1.12 * e; pv = hy; dy += -.38 * e; foot[1][0] = -.12; foot[1][1] = hy - .55; foot[1][2] = .06; foot[0][0] = .16; foot[0][1] = hy - .36; foot[0][2] = .22; toe[0] = toe[1] = -.4; setA([.5, .02, -.24], [-.6, .55, .1]); hp = .62 * e; look = .4; break; }
        case ST.TUMBLE: { const q = dur * .62, e = clamp(t / q, 0, 1), a = (1 - (1 - e) ** 1.7) * (TAU + PI / 2) * (sa || 1); pitch = a; pv = .58; dy += lerp(0, -.36, sm(e)); yaw += sb * e * 2; const w = 1 - .85 * sm((t - q) / .3), s = Math.sin(t * 19); foot[0][0] = .24; foot[1][0] = -.24; foot[0][1] = .14 + .08 * s * w; foot[1][1] = .14 - .08 * s * w; foot[0][2] = s * .34 * w; foot[1][2] = -s * .34 * w; toe[0] = toe[1] = .5; setA([.62, .5 + s * .32 * w, .12], [-.62, .5 - s * .32 * w, .12]); face = 3; look = 0; break; }
        case ST.GETUP: { const e = sm(t / dur); legs(0, 0); hy = lerp(.32, .6, e); tp = lerp(.95, 0, e); both(.32, lerp(-.12, .06, e), lerp(.35, .05, e)); foot[0][2] = .18 * (1 - e); foot[1][2] = -.2 * (1 - e); hp = -.3 * (1 - e); face = e < .6 ? 3 : 0; look = .3; break; }
        case ST.STUMBLE: { run(); const e = 1 - t / dur, s = Math.sin(t * 24); tp = .55 * e; tr = .25 * s * e; both(.6, .4, .1); arm[0][1] += s * .3 * e; arm[1][1] -= s * .3 * e; hp = -.3 * e; face = 2; break; }
        case ST.STUN: if (sa > 6) { // in a fight: arms and legs everywhere
            const q = time * 21 + sb, s = Math.sin(q), c = Math.cos(q); legs(0, 0); foot[0][2] = .42 * s; foot[1][2] = -.42 * s; foot[0][1] = .12 + .26 * Math.max(0, c); foot[1][1] = .12 + .26 * Math.max(0, -c); setA([.42 + .16 * c, .5 + .42 * s, .34 + .24 * c], [-.42 - .16 * s, .5 + .42 * c, .34 - .24 * s]); dy += Math.abs(Math.sin(time * 9 + sb)) * .4; roll = Math.sin(time * 13 + sb) * .5; tp = .3 + .3 * s; pv = .6; hr = s * .4; look = 0; face = ((time * 3 + sb) | 0) % 3 ? 0 : 3; break; }
          legs(0, 0); both(.2, .1, .22); dx = Math.sin(time * 70 + i) * .025; hy = .57; face = 2; look = 0; break;
        case ST.DIVE: { const L = Math.sign(-Math.cos(h) * sa) || 1, e = sm(t / .17), T = sc || .3, up = Math.max(.45, sb - .15), cy = t < T ? lerp(.85, up, Math.sin(t / T * 1.57)) : Math.max(.28, lerp(up, .28, clamp((t - T) / .3, 0, 1) ** 1.6)); roll = -L * 1.42 * e; pv = .85; dy = cy - .85; const rh = lerp(1, clamp(1.05 - (t - T) * 1.4, .55, 1), t > T ? 1 : 0); setA([.2, .2 + 1.3 * e * rh, .12], [-.2, .2 + 1.3 * e * rh, .12]); foot[0][0] = .13; foot[1][0] = -.13; foot[0][1] = foot[1][1] = hy - .5; foot[0][2] = -.16 * e; foot[1][2] = .1 * e; toe[0] = toe[1] = .5 * e; look = .2; break; }
        case ST.HOLD: legs(k, kk); both(.21, .28, .36); hy = .58; tp = .05; look = 0; hyw = Math.sin(time * 1.7 + i) * .4; break;
        case ST.THROWIN: legs(0, 0); foot[0][2] = .1; foot[1][2] = -.12; both(.23, 1.5, .02); tp = -.1 + Math.sin(time * 3) * .03; break;
        case ST.THROW: { const e = clamp(t / .16, 0, 1), a = lerp(-.2, 1.5, e); legs(0, 0); foot[0][2] = .16; foot[1][2] = -.2; both(.2, .5 + Math.cos(a) * .95, Math.sin(a) * .7); tp = .34 * e * (1 - t / dur * .7); break; }
        case ST.HEAD: { const e = t < .1 ? -t / .1 : Math.max(-.2, 1 - Math.abs(t - .2) / .12); legs(0, 0); foot[0][1] = .2; foot[1][1] = .26; foot[0][2] = -.12; foot[1][2] = -.26; tp = .1 + e * .3; hp = e * .45; both(.56, .42, -.02); break; }
        case ST.TRICK: { yaw -= t / dur * TAU * (sa || 1); legs(.45, 1); hy = .56; both(.6, .34, .05); tp = .06; look = 0; break; }
        case ST.WALL: legs(0, 0); foot[0][0] = .08; foot[1][0] = -.08; if (y > .02) { const e = Math.min(1, y * 2.2); foot[0][1] = foot[1][1] = .11 + .13 * e; foot[0][2] = foot[1][2] = -.06 - .16 * e; } both(.075, -.02, .3); face = 2; tp = .06; break;
        case ST.CROQ: { const e = Math.sin(clamp(t / dur, 0, 1) * PI), d = -(sa || 1); legs(.25, 1); foot[0][0] = .115 + (d > 0 ? .36 : .14) * e; foot[1][0] = -.115 - (d < 0 ? .36 : .14) * e; foot[d > 0 ? 1 : 0][1] += .12 * e; hy = .6 - .1 * e; tr = -d * .34 * e; tp = .14; ty = -d * .3 * e; both(.62, .34, .05); arm[d > 0 ? 1 : 0][1] += .3 * e; look = .7; break; }
        case ST.DRAG: { const f = clamp(t / dur, 0, 1); if (f < .42) { const q = f / .42; legs(0, 0); foot[1][0] = -.07; foot[1][1] = .3 - .06 * q; foot[1][2] = lerp(.46, -.12, q); toe[1] = -.25; foot[0][2] = -.05; hy = .56; tp = -.12 + .3 * q; both(.6, .26, -.06); look = 1; } else { run(); tr += Math.sin((f - .42) / .58 * PI) * .3 * (sa || 1); both(.55, .3, .05); } break; }
        case ST.FLICK: { const e = Math.sin(clamp(t / dur, 0, 1) * PI); run(); foot[1][0] = -.06; foot[1][1] = .1 + .52 * e; foot[1][2] = -.36 * e; toe[1] = 1.1 * e; foot[0][2] *= 1 - e; foot[0][1] = .09; dy += .16 * e; tp = .34 * e; both(.62, .5, -.1 - .15 * e); hp = -.35 * e; look = .6; break; }
        case ST.FAKE: { const q = clamp(t / dur, 0, 1), a = q < .45 ? -Math.sin(q / .45 * PI / 2) : -1 + 1.35 * sm((q - .45) / .4), f = foot[1]; run(); f[0] = -.1; if (a < 0) { f[2] = .46 * a; f[1] = .09 - .32 * a; toe[1] = -a * .7; } else { f[2] = .2 * a; f[1] = .1; } foot[0][2] = .02; foot[0][1] = .09; tp = -.14 * a; ty = -.5 * a; tr = .18 * Math.sin(q * PI); setA([.56, .36, .26 * a], [-.5, .24, -.3 * a]); hp = .1; break; }
        case ST.SHIELD: { legs(k * .55, kk); foot[0][0] += .1; foot[1][0] -= .1; hy = .52; tp = -.16; both(.68, .3 + Math.sin(time * 6 + i) * .03, -.12); tr = Math.sin(time * 4 + i) * .06; look = .25; hyw = Math.sin(time * 3 + i) * .7; break; }
        case ST.VOLLEY: { const a = t < .16 ? .35 + .65 * (t / .16) : Math.max(0, 1 - (t - .16) / (dur - .16)); legs(0, 0); const f = foot[1]; f[0] = -.3 * a - .08; f[1] = .09 + .52 * a; f[2] = .56 * a; toe[1] = -.5 * a; foot[0][2] = -.06; hy = .6; dy += .06 * a; tp = -.34 * a; tr = .42 * a; ty = -.5 * a; setA([.62, .42, -.1], [-.4, .62, -.2 * a]); break; }
        case ST.BIKE: { const e = sm(t / .2), w = sm((t - .34) / .32), c = clamp(1 - Math.abs(t - .23) / .16, 0, 1); pitch = -2.15 * e + .62 * w; pv = .62; dy += .12 * e - .5 * w; foot[1][0] = -.09; foot[1][1] = .42 + .14 * c; foot[1][2] = .26 + .42 * c; toe[1] = -.4 * c; foot[0][0] = .12; foot[0][1] = .2 + .1 * e; foot[0][2] = .32 - .3 * c; setA([.62, .2, -.2 * e], [-.62, .2, -.2 * e]); look = .3; break; }
        case ST.LIE: { pitch = -1.53; pv = .62; dy += -.38; foot[0][0] = .2; foot[1][0] = -.2; foot[0][1] = foot[1][1] = .1; foot[0][2] = .05; foot[1][2] = .16; toe[0] = toe[1] = -.3; setA([.62, .3, .02], [-.62, .3, .02]); look = 0; face = 0; break; }
        case ST.READY: legs(0, 0); foot[0][2] = .07; foot[1][2] = -.09; both(.33, .04, .06); hy = .59 + Math.sin(time * 2.2 + i) * .01; tr = Math.sin(time * 1.1 + i) * .03; look = .3; break;
        case ST.JOY: { face = 1; look = 0; const w = sa | 0; if (w === 1) { run(); both(.74, .5, 0); tr += Math.sin(time * 5 + i) * .3; } else if (w === 2) { legs(0, 0); yaw += time * 6; dy += Math.abs(Math.sin(time * 6 + sb)) * .3; both(.62, .9, 0); } else if (w === 3) { run(); const s = Math.sin(time * 8 + sb); setA([.45, .6 + s * .5, .1], [-.45, .6 - s * .5, .1]); tr = s * .2; hy += Math.abs(s) * .05 - .04; } else if (w === 4) { const e = sm(t / .22); legs(0, 0); hy = lerp(.6, .36, e); dy += -.05 * e; foot[0][0] = .15; foot[1][0] = -.15; foot[0][1] = foot[1][1] = .07; foot[0][2] = foot[1][2] = lerp(0, -.36, e); toe[0] = toe[1] = 1.3 * e; tp = -.3 * e; const s = Math.sin(time * 9) * .06; setA([.6, .96 + s, .04], [-.6, .96 - s, .04]); hp = -.2 * e; }
            else if (w === 5) { const u = ((t + sb * .1) % 1.15) / .72; legs(0, 0); if (u < 1) { const q = 4 * u * (1 - u), z = u * u * (3 - 2 * u); dy += q * .95; pitch = -TAU * z; pv = .66; foot[0][1] = foot[1][1] = .09 + .3 * q; foot[0][2] = foot[1][2] = .26 * q; both(.45, .5 + .4 * (1 - q), .1 + .2 * q); } else both(.6, 1.05, .02); }
            else if (w === 7) { // spins faster and faster until he is too dizzy to stand
              const q = Math.min(t, 1.55), e = sm((t - 1.95) / .35), d = sm((t - 1.5) / .2); legs(.35 * (1 - d), 1 - d); yaw += 7.846 * q * q; both(.66, lerp(.62, .2, e), 0); face = d > .5 ? 3 : 1; tr = Math.sin(t * 7.5) * .42 * d * (1 - e); dx = Math.sin(t * 7.5) * .16 * d * (1 - e); dy -= .4 * e; pitch = -.25 * e; hy = .6 - .1 * e; foot[0][2] = foot[1][2] = .42 * e; foot[0][0] = .13 + .1 * e; foot[1][0] = -.13 - .1 * e; if (e) { foot[0][1] = foot[1][1] = lerp(.09, .4, e); toe[0] = toe[1] = -.8 * e; hr = Math.sin(t * 5) * .3; } }
            else if (w === 8) { // finds a tiny trophy behind his back and shows it to everybody
              const e = sm((t - .45) / .3), c = sm(t / .25) * (1 - e); legs(0, 0); hy = .6 - .1 * c; tp = .35 * c; dy += Math.abs(Math.sin(t * 6)) * .16 * e; setA([lerp(.2, .16, e), lerp(.05, 1.42, e), lerp(-.26, .16, e)], [lerp(-.2, -.16, e), lerp(.05, 1.42, e), lerp(-.26, .16, e)]); hp = -.35 * e; yaw += Math.sin(t * 1.6) * .7 * e; if (t > .4) this.cupAt = [i, e]; }
            else if (w === 9) { run(); both(.76, .72 + Math.sin(time * 9 + i) * .08, .12); }
            else if (w === 10) { const u = clamp((t - .28) / 2, 0, 1), c = t < .28 ? sm(t / .28) : u === 1 ? 1 - sm((t - 2.28) / .4) : 0, a = u > 0 && u < 1 ? 1 : 0; legs(0, 0); hy = .6 - .24 * c; tp = .3 * c; dy += 12.4 * u * (1 - u) - .02 * c; const s = Math.sin(t * 3.4); both(lerp(.4, .66, a), lerp(-.05, .62, a) + s * .22 * a, .04); if (a) { foot[0][0] = .24; foot[1][0] = -.24; foot[0][1] = .16 + .1 * s; foot[1][1] = .16 - .1 * s; foot[0][2] = .22 * s; foot[1][2] = -.22 * s; roll = Math.sin(t * 1.7) * .22; } } // one jump, as if the pitch were on the Moon
            else if (w === 11) { const e = clamp(t - .3, 0, 9), j = Math.abs(Math.sin(t * 5.2)); legs(0, 0); hatUp = e ? .95 * (1 - Math.exp(-e * 1.5)) + Math.sin(t * 2.6) * .1 : 0; hatTurn = e * 1.5; dy += e ? j * .5 : 0; both(.2, e ? 1.18 + j * .12 : .4, .1); foot[0][1] += j * .1; foot[1][1] += j * .2; hp = -.4; face = e ? 2 : 1; } // his hat floats away and he cannot reach it
            else if (w === 12) { const b = t * 7.4 + sb, s = Math.sin(b), c = Math.sin(b * .5); legs(0, 0); dy += Math.abs(s) * .09; tr = c * .34; ty = c * .5; hy = .56; setA([.5, .55 + s * .5, .14], [-.5, .55 - s * .5, .14]); foot[0][0] = .2 + .07 * c; foot[1][0] = -.2 + .07 * c; foot[0][1] += Math.max(0, s) * .16; foot[1][1] += Math.max(0, -s) * .16; hr = -c * .3; } // the keeper's dance
            else if (w === 13) { const b = Math.floor(t * 3.4), P = [[[.55, .45, .25], [-.5, -.05, .2]], [[.5, .95, .1], [-.55, .45, .25]], [[.5, -.05, .2], [-.5, .95, .1]], [[.3, .4, .5], [-.3, .4, .5]]][b & 3]; legs(0, 0); setA(P[0], P[1]); ty = [.5, 0, -.5, 0][b & 3]; hyw = [-.8, .5, .8, 0][b & 3]; yaw += [0, .5, 0, -.5][(b >> 1) & 3]; hy = b & 1 ? .53 : .6; foot[b & 1][1] += .1; face = 0; } // stiff and square, on the beat
            else if (w === 14) { // counts down, takes off, and comes back down
              const u = clamp((t - .55) / 2, 0, 1), up = u > 0 && u < 1, c = u === 0 ? sm(t / .4) : u === 1 ? 1 - sm((t - 2.55) / .5) : 0; legs(0, 0); hy = .6 - .27 * c; dx = u === 0 ? Math.sin(t * 80) * .03 : 0; dy += 28 * u * (1 - u); if (up && u < .5) { both(.3, -.12, -.05); foot[0][0] = .07; foot[1][0] = -.07; toe[0] = toe[1] = 1.2; yaw += t * 9; } else if (up) { const s = Math.sin(t * 26); setA([.62, .85 + s * .25, 0], [-.62, .85 - s * .25, 0]); foot[0][2] = s * .3; foot[1][2] = -s * .3; roll = Math.sin(t * 9) * .3; face = 2; } else { both(.4, u ? .1 : -.05, .1); face = u ? 3 : 0; } }
            else if (w === 15) { const e = sm(t / .45), b = Math.sin(time * 2.1 + i) * .03; pitch = -1.53 * e; yaw += 1.25 * e; pv = .62; dy += -.38 * e + b; legs(0, 0); foot[0][0] = .1; foot[1][0] = .02; foot[1][1] = .16; toe[0] = toe[1] = -.3; setA([.3, .82, -.12], [-.3, .82, -.12]); } // time for a nap
            else if (w === 6) { const e = sm(t / .9); legs(0, 0); dy += (.85 + Math.sin(time * 1.9 + sb) * .1) * e; yaw += time * 1.1; pitch = -.35 * e; roll = Math.sin(time * 1.3 + sb) * .3 * e; pv = .6; foot[0][0] = .2; foot[1][0] = -.2; foot[0][1] = .12 + Math.sin(time * 2.2) * .06 * e; foot[1][1] = .12 - Math.sin(time * 2.2) * .06 * e; foot[0][2] = .12 * e; foot[1][2] = -.14 * e; const s = Math.sin(time * 1.7 + sb) * .12; setA([.64, .5 + s, .05], [-.64, .5 - s, .05]); }
            else { legs(k, kk); const j = Math.abs(Math.sin(time * 7 + sb)); dy += j * .42; both(.62, 1.08 + j * .12, .02); if (j > .3) { foot[0][1] += .1; foot[1][1] += .16; foot[1][2] -= .15; } } break; }
        case ST.SAD: legs(k, kk); face = 2; look = 0; hp = .42; tp = .2; if (sb > 3) { both(.33, .92, .16); hp = .1; } else both(.3, -.03, .1); hyw = Math.sin(time * 1.3 + i) * .25; break;
        default: run(); if (gk && k < .5) { const e = 1 - k * 2; hy -= .07 * e; tp += .16 * e; both(lerp(arm[0][0], .5, e), lerp(arm[0][1], .2, e), lerp(arm[0][2], .24, e)); foot[0][0] += .09 * e; foot[1][0] -= .09 * e; }
      }
      // root of the body
      const R = this.comp(this.R, x + dx * 1, dy * S, z, 0, yaw, 0, S, S, S); if (pitch || roll) { R.multiply(this.comp(this.L, 0, pv, 0, pitch, 0, roll, 1, 1, 1)); R.multiply(this.comp(this.L, 0, -pv, 0, 0, 0, 0, 1, 1, 1)); }
      const Re = R.elements; this.F.set(Re[8], Re[9], Re[10]).normalize(); const TM = this.TM.multiplyMatrices(R, this.comp(this.L, 0, hy, 0, tp, ty, tr, 1, 1, 1)); this.torso.setMatrixAt(i, TM); this.hip.setMatrixAt(i, this.L.multiplyMatrices(R, this.comp(this.H, 0, hy + .015, 0, 0, 0, 0, .235, .15, .2)));
      // head looks at the ball
      if (look) { const a = Math.atan2(bz - z, bx - x), d = hyp(bx - x, bz - z); let r = (h - a) % TAU; if (r > PI) r -= TAU; if (r < -PI) r += TAU; hyw += clamp(r, -.95, .95) * look; hp += clamp((1.5 - by) / Math.max(2, d), -.5, .35) * look; }
      const hr0 = HR[id] || .46, H = this.H.multiplyMatrices(TM, this.comp(this.L, 0, .57 + hr0 * .72, .02, hp - tp * .6, hyw, hr - tr * .5, hr0, hr0, hr0)); this.head.setMatrixAt(i, H); for (let f = 0; f < 4; f++) this.faces[f].setMatrixAt(i, f === (p.hurt && !face ? 2 : face) ? H : this.zero);
      const he = H.elements; this.top[i * 3] = he[12]; this.top[i * 3 + 1] = he[13] + hr0 * S; this.top[i * 3 + 2] = he[14];
      if (id === 'earth') { const a = time * 1.7 + i * 1.3; this.hats[p.team].setMatrixAt(p.i, this.L.multiplyMatrices(H, this.comp(this.R2 || (this.R2 = new T3.Matrix4()), Math.cos(a) * 1.42, .35 + hatUp * 2.4 + Math.sin(a) * .4, Math.sin(a) * 1.42, 0, 0, 0, 1, 1, 1))); } else if (hatUp) this.hats[p.team].setMatrixAt(p.i, this.L.makeRotationY(hatTurn).multiply(this.comp(this.R2 || (this.R2 = new T3.Matrix4()), -he[12], -he[13], -he[14], 0, 0, 0, 1, 1, 1)).multiply(H).premultiply(this.R3b.makeTranslation(he[12], he[13] + hatUp, he[14]))); else this.hats[p.team].setMatrixAt(p.i, H);
      // limbs
      const a = this.a, b = this.b, wa = this.wa || (this.wa = new T3.Vector3()), wk = this.wk || (this.wk = new T3.Vector3()), wb = this.wb || (this.wb = new T3.Vector3());
      for (let j = 0; j < 2; j++) {
        const s = j ? -1 : 1, q = i * 8 + j * 4; a.set(s * .12, hy, 0); b.set(foot[j][0], foot[j][1], foot[j][2]); let kn = this.joint(a, b, .275, .275, s * .12, 0, 1); wa.copy(a).applyMatrix4(R); wk.copy(kn).applyMatrix4(R); wb.copy(b).applyMatrix4(R); this.bone(q, wa, wk, .098 * S); this.bone(q + 1, wk, wb, .076 * S);
        this.boot.setMatrixAt(i * 2 + j, this.L.multiplyMatrices(R, this.comp(this.R3 || (this.R3 = new T3.Matrix4()), b.x, b.y - .015, b.z, toe[j], s * .12, 0, 1, 1, 1)));
        a.set(s * .285, .45, 0); b.set(arm[j][0], arm[j][1], arm[j][2]); kn = this.joint(a, b, .225, .225, s * .6, -.35, -.7, 1); wa.copy(a).applyMatrix4(TM); wk.copy(kn).applyMatrix4(TM); wb.copy(b).applyMatrix4(TM); this.bone(q + 2, wa, wk, .078 * S); this.bone(q + 3, wk, wb, .062 * S);
        const r = (gk ? .15 : .092) * S; this.L.makeScale(r, r, r).setPosition(wb); this.hand.setMatrixAt(i * 2 + j, this.L);
      }
    }
  }
  G.ACT = { Squad, toy, outMat, outU, merge, mat, ball, NF, LIGHT, HATS, FACES, SC };
})(window);
