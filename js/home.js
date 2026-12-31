// The room of the last scene, and the loop in which the robot tidies it up:
// it puts a cup back on the sideboard, puts a paper ball in the bin and pushes a chair in.
// Everything here is drawn with simple shapes. Sizes are in metres. x = right on the screen, z = toward the viewer.

// ---------- Settings you can change ----------
const SPEED = 0.5, TURN = 1.9;                    // how fast the robot drives (m/s) and turns (rad/s)
const DROP = 0.16, EACH = 0.11, FADE = 0.55;      // furniture appears: height of the drop, delay between two pieces, length of one fade (s)
const COLORS = { fabric: '#b3aea6', wood: '#9e8468', white: '#cfcdc8', dark: '#232326', rug: '#bdb4d1', accent: '#a57ad6', paper: '#d6d2c9', metal: '#a9acb2' };
const PLACES = {                                  // [x, z] of each piece, and where the robot stops
  sofa: [-0.9, -1.5], table: [-0.9, -0.6], rug: [-0.55, -0.2], sideboard: [1.35, -1.5], bin: [-2.0, 1.3],
  desk: [-2.45, 0.2], lamp: [-2.3, -1.55],
  cup: [-0.57, -0.45], cupHome: [1.15, -1.41], paper: [-0.25, 0.85], chairOut: [-1.5, 0.3, 0.3], chairIn: [-1.92, 0.22, 0],
};

export function createHome({ THREE, scene, arm, hand, calm, pose }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const ease = t => t * t * (3 - 2 * t), clamp = t => Math.max(0, Math.min(1, t)), out = t => 1 - (1 - t) ** 3;

  // ----- furniture -----
  const blob = (() => {                           // soft dark patch under each piece
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64); grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.55, 'rgba(0,0,0,0.5)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const props = []; let now = null;
  function piece(x, z, turn, foot, build) {       // foot = [width, depth] of the dark patch on the floor, or null
    const group = new THREE.Group(), p = { group, mats: [], shown: -1, base: 0 };
    now = p; build(group); now = null;
    group.position.set(x, 0, z); group.rotation.y = turn; root.add(group);
    p.meshes = []; group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; p.meshes.push(o); } });
    if (foot) {
      p.shade = new THREE.Mesh(new THREE.PlaneGeometry(foot[0], foot[1]), new THREE.MeshBasicMaterial({ color: 0, alphaMap: blob, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      p.shade.rotation.x = -Math.PI / 2; p.shade.position.set(x, 0.011, z); p.shade.rotation.z = turn; p.shade.renderOrder = 1; root.add(p.shade);
    }
    props.push(p); return p;
  }
  const mat = (color, rough = 0.8, metal = 0) => { const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); now.mats.push(m); return m; };
  function box(w, h, d, r, m) {                   // box with rounded edges, centred
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
    g.translate(0, 0, -(d - 2 * r) / 2); return new THREE.Mesh(g, m);
  }
  const put = (g, mesh, x, y, z) => { mesh.position.set(x, y, z); g.add(mesh); return mesh; };
  const rod = (r, h, m, r2 = r) => new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 20), m);
  const lathe = (pts, m) => { m.side = THREE.DoubleSide; return new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 40), m); };

  const [sx, sz] = PLACES.sofa, [tx, tz] = PLACES.table, [bx, bz] = PLACES.sideboard, [dx, dz] = PLACES.desk;
  piece(...PLACES.rug, 0, null, g => {
    const s = new THREE.Shape(), w = 1.4, d = 0.95, r = 0.12;
    s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d);
    s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d);
    const rug = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }), mat(COLORS.rug, 1));
    rug.rotation.x = -Math.PI / 2; g.add(rug);
  });
  piece(sx, sz, 0, [2.3, 1.2], g => {             // sofa
    const f = mat(COLORS.fabric, 0.95), leg = mat(COLORS.wood, 0.6);
    put(g, box(1.9, 0.2, 0.85, 0.05, f), 0, 0.21, 0);
    for (const s of [-1, 1]) { put(g, box(0.84, 0.16, 0.62, 0.06, f), s * 0.43, 0.37, 0.1); put(g, box(0.2, 0.42, 0.85, 0.07, f), s * 1.0, 0.36, 0); }
    put(g, box(1.8, 0.46, 0.2, 0.08, f), 0, 0.56, -0.33).rotation.x = -0.12;
    put(g, box(0.36, 0.36, 0.12, 0.05, mat(COLORS.accent, 0.9)), 0.62, 0.58, -0.14).rotation.x = -0.35;
    for (const a of [-0.85, 0.85]) for (const b of [-0.33, 0.33]) put(g, rod(0.016, 0.11, leg, 0.022), a, 0.055, b);
  });
  piece(tx, tz, 0, [1.25, 0.8], g => {            // low table
    put(g, box(0.95, 0.04, 0.5, 0.018, mat(COLORS.wood, 0.55)), 0, 0.36, 0);
    const m = mat(COLORS.dark, 0.5); for (const a of [-0.4, 0.4]) for (const b of [-0.19, 0.19]) put(g, rod(0.012, 0.34, m), a, 0.17, b);
    put(g, box(0.24, 0.02, 0.17, 0.006, mat(COLORS.white, 0.7)), -0.2, 0.392, 0.02).rotation.y = 0.2;      // a book
  });
  piece(bx, bz, 0, [1.4, 0.7], g => {             // sideboard: the cups belong on its tray
    put(g, box(1.1, 0.6, 0.38, 0.02, mat(COLORS.white, 0.6)), 0, 0.52, 0);
    const m = mat(COLORS.wood, 0.6); for (const a of [-0.48, 0.48]) for (const b of [-0.13, 0.13]) put(g, rod(0.014, 0.22, m, 0.02), a, 0.11, b);
    put(g, box(0.5, 0.012, 0.28, 0.005, m), -0.22, 0.826, 0.02);
    put(g, cupMesh(mat(COLORS.white, 0.5)), -0.38, 0.832, 0.0);
    put(g, lathe([[0, 0], [0.05, 0], [0.07, 0.1], [0.045, 0.2], [0.03, 0.26], [0.036, 0.28]], mat(COLORS.accent, 0.5)), 0.32, 0.82, -0.02);   // a vase
    put(g, new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.52, 0.004), mat(COLORS.dark, 0.6)), 0, 0.52, 0.19);        // the gap between its two doors
  });
  piece(...PLACES.bin, 0, [0.55, 0.55], g => {    // bin, open at the top
    g.add(lathe([[0.0, 0.006], [0.125, 0.006], [0.15, 0.34], [0.158, 0.34], [0.132, 0], [0, 0]], mat(COLORS.dark, 0.55)));
  });
  piece(dx, dz, 0, [0.95, 1.5], g => {            // desk
    put(g, box(0.62, 0.035, 1.25, 0.014, mat(COLORS.wood, 0.55)), 0, 0.725, 0);
    const m = mat(COLORS.dark, 0.5); for (const a of [-0.26, 0.26]) for (const b of [-0.57, 0.57]) put(g, rod(0.014, 0.71, m), a, 0.355, b);
    const l = mat(COLORS.metal, 0.4, 0.8); put(g, box(0.22, 0.012, 0.32, 0.004, l), -0.02, 0.75, 0.0); put(g, box(0.012, 0.21, 0.32, 0.004, l), -0.14, 0.855, 0.0).rotation.z = 0.22;   // a laptop
  });
  piece(...PLACES.lamp, 0, [0.5, 0.5], g => {     // floor lamp
    const m = mat(COLORS.dark, 0.5); put(g, rod(0.14, 0.02, m), 0, 0.01, 0); put(g, rod(0.011, 1.2, m), 0, 0.62, 0);
    const shade = lathe([[0.19, 0], [0.13, 0.26]], mat(COLORS.white, 0.9)); shade.material.emissive = new THREE.Color('#fff3df'); shade.material.emissiveIntensity = 0.35;
    put(g, shade, 0, 1.14, 0);
  });
  function cupMesh(m) {
    const c = lathe([[0, 0.004], [0.034, 0.004], [0.04, 0.09], [0.044, 0.09], [0.037, 0], [0, 0]], m);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI), m); h.rotation.z = -Math.PI / 2; h.position.set(0.04, 0.047, 0); c.add(h); return c;
  }
  // the three things the robot moves
  const chair = piece(PLACES.chairOut[0], PLACES.chairOut[1], Math.PI / 2 + PLACES.chairOut[2], [0.75, 0.75], g => {
    const w = mat(COLORS.wood, 0.6), s = mat(COLORS.white, 0.7);
    put(g, box(0.42, 0.045, 0.42, 0.02, s), 0, 0.45, 0); put(g, box(0.4, 0.3, 0.035, 0.016, s), 0, 0.72, 0.2).rotation.x = 0.1;
    for (const a of [-0.17, 0.17]) { put(g, rod(0.014, 0.43, w, 0.018), a, 0.215, -0.17); put(g, rod(0.014, 0.82, w, 0.018), a, 0.41, 0.2); }
  });
  const cup = piece(PLACES.cup[0], PLACES.cup[1], 0, null, g => { put(g, cupMesh(mat(COLORS.accent, 0.45)), 0, 0.38, 0).rotation.y = 0.6; });
  const paper = piece(PLACES.paper[0], PLACES.paper[1], 0, [0.2, 0.2], g => {
    const geo = new THREE.IcosahedronGeometry(0.045, 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.22 * Math.sin(p.getX(i) * 190 + p.getY(i) * 140) * Math.cos(p.getZ(i) * 170); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat(COLORS.paper, 0.95)); m.material.flatShading = true; put(g, m, 0, 0.045, 0);
  });
  const cupBody = cup.group.children[0], ball = paper.group.children[0];

  // ----- the loop: where the robot stands, where its hand is, how far the gripper is open -----
  const R = 0.5, GAP = arm.panZ + R;              // the robot stops so that the thing is R in front of its arm
  const stop = (x, z, fx, fz) => { const l = Math.hypot(fx, fz); return [x - GAP * fx / l, z - GAP * fz / l, Math.atan2(fx, fz)]; };
  const rest = { r: arm.rest.r, h: arm.rest.h, pitch: arm.rest.pitch, grip: 0 }, carry = { r: 0.4, h: 0.72 };
  const steps = []; let cur = { x: 0, z: 0, th: 0, push: 0, ...rest }, total = 0;
  const add = (dur, to, event) => { steps.push({ at: total, dur, from: { ...cur }, to: { ...cur, ...to }, event }); Object.assign(cur, to); total += dur; };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const turnTo = th => { const d = wrap(th - cur.th); if (Math.abs(d) > 0.02) add(Math.max(0.4, Math.abs(d) / TURN), { th: cur.th + d }); };
  const driveTo = (x, z, th) => {
    const ax = x - cur.x, az = z - cur.z, dist = Math.hypot(ax, az);
    if (dist > 0.03) { turnTo(Math.atan2(ax, az)); add(Math.max(0.6, dist / SPEED), { x, z }); }
    if (th !== undefined) turnTo(th);
  };
  const TABLE = 0.38, TRAY = 0.832, [cx, cz] = PLACES.cup, [hx, hz] = PLACES.cupHome, [px, pz] = PLACES.paper, [nx, nz] = PLACES.bin;
  add(0.9, {});
  driveTo(...stop(cx, cz, -1, 0));                                            // 1. the cup on the low table
  add(0.9, { r: R, h: TABLE + 0.2, pitch: 0.75, grip: 1 }); add(0.5, { h: TABLE + 0.092 }); add(0.35, { grip: 0.3 }, 'takeCup');
  add(0.7, { ...carry });
  driveTo(...stop(hx, hz, 0, -1));                                            //    goes back on the tray of the sideboard
  add(0.8, { r: R, h: TRAY + 0.17 }); add(0.5, { h: TRAY + 0.094 }); add(0.35, { grip: 1 }, 'putCup'); add(0.5, { h: TRAY + 0.2, r: 0.42 }); add(0.7, { ...rest });
  driveTo(...stop(px, pz, -0.75, 0.66));                                      // 2. the paper ball on the floor
  add(1.0, { r: R, h: 0.26, pitch: 1.45, grip: 1 }); add(0.5, { h: 0.065 }); add(0.35, { grip: 0.25 }, 'takePaper'); add(0.8, { r: 0.42, h: 0.62, pitch: 1.1 });
  driveTo(...stop(nx, nz, nx - cur.x, nz - cur.z));                           //    goes into the bin
  add(0.7, { r: R, h: 0.6 }); add(0.3, { grip: 1 }, 'dropPaper'); add(0.9, { ...rest });
  const [ox, oz, oa] = PLACES.chairOut, [ix, iz] = PLACES.chairIn, BACK = 0.21;
  driveTo(...stop(ox + BACK, oz, -1, 0));                                     // 3. the chair at the desk
  add(0.8, { r: R, h: 0.84, pitch: 0.2 });
  add(1.7, { x: cur.x - (ox - ix), push: 1 }); add(0.6, { ...rest });
  driveTo(0, 0, 0); add(1.2, {}, 'reset');
  const at = t => {                                                           // the state at time t
    let s = steps[0]; for (const k of steps) if (k.at <= t) s = k;
    const u = ease(clamp((t - s.at) / s.dur)), o = {};
    for (const k in s.to) o[k] = s.from[k] + (s.to[k] - s.from[k]) * u; return o;
  };

  // ----- things in the hand -----
  let held = null, fall = null, settle = [];
  const events = {
    takeCup() { hand.attach(cupBody); held = cupBody; },
    putCup() { cup.group.attach(cupBody); held = null; settle.push({ o: cupBody, to: new THREE.Vector3(hx - cx, TRAY, hz - cz), turn: 2.2 }); },
    takePaper() { hand.attach(ball); held = ball; paper.shadeOff = true; },
    dropPaper() { paper.group.attach(ball); held = null; fall = { v: 0 }; },
    reset() { again = 0.001; },
  };
  let again = 0;                                  // > 0: the moved things fade out and come back at their first places
  function home() {
    cup.group.attach(cupBody); cupBody.position.set(0, TABLE, 0); cupBody.rotation.set(0, 0.6, 0); cupBody.scale.setScalar(1);
    paper.group.attach(ball); ball.position.set(0, 0.045, 0); ball.rotation.set(0, 0, 0); ball.visible = true; paper.shadeOff = false;
    held = null; fall = null; settle = [];
  }
  function show(p, a) {                           // a = 0 hidden, 1 in place
    if (p.shade) p.shade.material.opacity = (p.shadeOff ? 0 : 0.2) * a;
    if (p.shown === a) return; p.shown = a;
    p.group.visible = a > 0.001; p.group.position.y = (1 - out(a)) * DROP;
    for (const m of p.mats) { m.transparent = a < 0.999; m.opacity = a; m.depthWrite = a > 0.5; }
    for (const o of p.meshes) o.castShadow = a > 0.6;
  }

  let time = 0, seen = 0, fired = -1, started = false, frozen = false;
  function advance(dt) {
    const before = time; time += dt;
    for (let i = fired + 1; i < steps.length && steps[i].at + steps[i].dur <= time; i++) { fired = i; if (steps[i].event) events[steps[i].event](); }
    if (fall) { fall.v += 9.8 * dt * 0.6; ball.position.y -= fall.v * dt; ball.position.x += (nx - px - ball.position.x) * Math.min(1, dt * 6); ball.position.z += (nz - pz - ball.position.z) * Math.min(1, dt * 6);
      if (ball.position.y < 0.07) { ball.position.y = 0.07; fall = null; ball.visible = false; } }
    for (const s of settle) { s.o.position.lerp(s.to, Math.min(1, dt * 10)); s.o.rotation.set(0, s.turn, 0); }
    if (time >= total) { time = 0; fired = -1; }
    return before;
  }
  const state = { mix: 0, x: 0, z: 0, th: 0, ...rest, time: 0 };
  return {
    root, total, marks: steps.filter(k => k.event).map(k => [k.event, +(k.at + k.dur).toFixed(2)]),
    // P = scroll progress (0 to 3). Returns where the robot is and what its arm does; mix = 0 means "not in this scene".
    update(dt, P) {
      const on = P >= 2.42, near = P >= 2.2;
      seen = Math.max(0, Math.min(props.length * EACH + FADE + 0.3, seen + (on ? dt : -dt * 2.5)));
      root.visible = seen > 0;
      const ready = seen >= props.length * EACH + FADE;
      if (!on && seen === 0 && (time > 0 || started)) { time = 0; fired = -1; started = false; again = 0; home(); chair.pose = null; }
      if (ready && !calm && !frozen) { started = true; advance(dt); }
      if (again > 0) { again += dt; if (again > 0.45 && again - dt <= 0.45) { home(); } if (again > 1.0) again = 0; }
      const back = again > 0 ? (again < 0.45 ? 1 - again / 0.45 : (again - 0.45) / 0.55) : 1;      // the moved things blink out and in
      props.forEach((p, i) => { const a = calm ? (on ? 1 : 0) : clamp((seen - i * EACH) / FADE); show(p, (p === cup || p === paper || p === chair) ? a * back : a); });
      const s = at(time), m = state;
      const k = !started ? 0 : again > 0 ? (again < 0.45 ? 1 : 0) : s.push;  // the chair moves with the push
      chair.group.position.x = ox + (ix - ox) * k; chair.group.position.z = oz + (iz - oz) * k; chair.group.rotation.y = Math.PI / 2 + oa * (1 - k);
      if (chair.shade) { chair.shade.position.x = chair.group.position.x; chair.shade.position.z = chair.group.position.z; }
      const target = near ? 1 : 0; m.mix += (target - m.mix) * Math.min(1, dt * 5); if (Math.abs(target - m.mix) < 0.002) m.mix = target;
      Object.assign(m, s); m.time = time + seen + again; return m;
    },
    // jumps to a time of the loop, for checking it from the browser console: zip4.home.seek(12). With seek(12, true) the loop stays there.
    seek(t, hold) { time = 0; fired = -1; again = 0; home(); seen = 99; started = true; frozen = !!hold; for (let k = 0; k < t; k += 1 / 30) { pose(at(time)); advance(1 / 30); } },
  };
}
