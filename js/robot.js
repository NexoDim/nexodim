// Zip4 on the page: loads the 3D model and plays four scenes while the page scrolls.
//   0  first screen   the arm rises from its hanging pose, then the hand follows the pointer
//   1  front          the camera turns to the front of the robot
//   2  lights off     the room light flickers off, the two eye slots of the gripper light up, then one lamp shines down
//   3  home           the camera pulls back, a room appears and the robot tidies it up in a loop (js/home.js)
// three.js r170 is in vendor/. In its add-on files the import path 'three' was changed to
// '../../three.module.min.js', so the page needs no import map.

// ---------- Settings you can change ----------
const MODEL = 'model/zip4.glb';
// The same file as base64 text. It is read only when the host does not serve .glb files. A normal web host does not need it.
const MODEL_TEXT = 'model/zip4.glb.txt';
const GROUND = { image: 'model/zip4-ground.png', size: 1.8 };     // soft floor shadow, made together with the model. size in metres
const FOV = 24;                                   // lens angle in degrees
// One camera view per scene. az: angle around the robot (0 = front, 90 = robot's left side), el: height angle,
// target: point the camera looks at (metres), height: metres of the scene that fit in the robot box,
// shift: moves the picture sideways, as a share of the screen width (minus = to the left),
// across: metres of the scene that must fit across the whole window. In a narrow window the camera moves back to keep them in view.
const VIEWS = [
  { az: 50, el: 8,  target: [0.03, 0.585, 0.03],  height: 1.46, shift: 0 },
  { az: 0,  el: 6,  target: [0.02, 0.83, 0.10],   height: 0.90, shift: -0.15 },
  { az: 0,  el: 6,  target: [0.02, 0.83, 0.10],   height: 0.90, shift: 0.17 },
  { az: 32, el: 27, target: [0.15, 0.28, 0.1],    height: 3.95, shift: -0.045, across: 6.3 },
];
// The page scroll runs from 0 to 3. Each pair is the part of the scroll in which the camera moves to the next view.
const MOVES = [[0, 1], [1.08, 1.5], [2.12, 2.9]];
const DARK = [1.42, 2.12];                        // the light is off between these two scroll positions
// The picture follows the scroll at the speed of the scroll, but not faster than this (scroll positions per second; one scene is 1).
// down: scrolling down, up: back up. At 1.5 a very quick scroll still takes 0.3 s to move the robot aside and 0.5 s to pull back to the room.
const PACE = { down: 1.5, up: 2.4 };
// The text of scene 1, as scroll positions: [starts to appear, fully there, starts to fade, gone]
const TEXT1 = [0.5, 0.88, 1.06, 1.28];
// Scrolling past scene 1 does not cut it short: the picture waits at `at` until the text has been fully visible for `ms`.
// After a wait (here or in scene 2) the picture is behind the scroll. It does not hurry to catch up: it replays the scroll
// with that delay, so each change of scene takes as long as the scroll took.
const STAY = { at: 1.04, ms: 800 };
// How far the hand follows the pointer: reach = forward and back, rise = up and down (metres at the edge of the screen),
// pan = turn of the whole arm, tilt = nod of the hand (radians at the edge of the screen)
const FOLLOW = { reach: 0.12, rise: 0.11, pan: 0.30, tilt: 0.12 };
// Optional material changes by name: body, accent, aluminium, servo, tire, steel, lens.
// Example: { body: { color: '#3a3a3d', roughness: 0.5 }, accent: { color: '#c690dd', transmission: 0.3 } }
const MATERIALS = {};
// Light. env: strength of the room reflections, sun: the one lamp that casts the shadow, shade: strength of the dark in gaps (0 to 1),
// shadow: darkness of the lamp shadow on the floor, contact: darkness of the soft shadow under the robot.
// room: brightness of each part of the room (see studio() below).
const LIGHT = { env: 1.15, exposure: 1.0, sun: 2.4, sunFrom: [0.9, 4.2, 1.5], shade: 1.0, shadow: 0.11, contact: 0.62,
  room: { walls: 0.38, floor: 0.9, top: 16, left: 12, right: 9, front: 3, back: 14 } };
// Scene 2. flicker: [milliseconds, darkness] steps of the light going off. eyes and lamp: when they start and how long they take (ms).
// eye: colour of the eye slots, eyePower: their brightness, eyeLight: light they throw on the gripper, eyeGlow and eyeHalo: the soft glow
// along each slot and the round glow around it (0 to 1), lamp: strength of the lamp above,
// lampFrom and lampTo: where it hangs and where it points, lampAngle: half width of its cone (radians), beam: how visible the cone is.
// Scrolling past scene 2 does not cut it short. The picture waits at scroll position `gate` until the lamp is on and has stayed on for
// `hold` ms. While the scroll is already past the scene, everything after the flicker plays `hurry` times faster. Then the picture goes on.
// On the way back up the scene does not play, unless the scroll rests inside it for `rest` ms.
const NIGHT = { color: '#050506', env: 0.05, flicker: [[0, 0.85], [70, 0.2], [130, 0.9], [200, 0.35], [270, 1]],
  eyesAt: 650, eyesFor: 1700, lampAt: 2250, lampFor: 900, gate: 1.96, hurry: 2.6, hold: 500, rest: 250,
  eye: '#efe2ff', eyePower: 9, eyeLight: 0.004, eyeGlow: 0.9, eyeHalo: 0.28, lamp: 105, lampFrom: [0.2, 3.0, 1.6], lampTo: [0, 0.8, 0.15], lampAngle: 0.2, beam: 0.5 };
// Where the notes point on the fallback picture (img/zip4-poster.webp), as a share of the robot box: [across, down]
const NOTE_AT = { tool: [0.23, 0.194], elbow: [0.611, 0.324], camera: [0.345, 0.103] };

const screen = document.querySelector('#screen'), stage = document.querySelector('#stage'), canvas = document.querySelector('#robot');
const main = document.querySelector('#top'), loadNote = document.querySelector('#load'), poster = document.querySelector('#poster');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const wide = () => innerWidth > 1020;
const clamp = t => Math.max(0, Math.min(1, t)), mix = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 4, smooth = t => t * t * (3 - 2 * t);
const ramp = (x, a, b) => smooth(clamp((x - a) / (b - a)));

const scrollGoal = () => wide() ? clamp(scrollY / Math.max(1, main.offsetHeight - innerHeight)) * MOVES.length : 0;
function showScroll(P, lamp) {   // P = scroll position 0 to 3. Fades the texts of the scenes in and out.
  const s = screen.style;
  s.setProperty('--p', clamp(P).toFixed(4));
  s.setProperty('--t1', (ramp(P, TEXT1[0], TEXT1[1]) * (1 - ramp(P, TEXT1[2], TEXT1[3]))).toFixed(3));
  s.setProperty('--t2', ((lamp ?? ramp(P, DARK[0], DARK[0] + 0.25)) * (1 - ramp(P, DARK[1] - 0.14, DARK[1]))).toFixed(3));
  s.setProperty('--t3', ramp(P, 2.62, 2.9).toFixed(3));
  document.querySelectorAll('.fade').forEach(e => e.classList.toggle('gone', P > 0.42));
}
// Notes next to the robot: each line ends at a point on the robot. at(name) gives that point in screen pixels.
function layoutNotes(at) {
  if (!wide()) return;
  const min = Math.max(48, Math.min(110, innerWidth * 0.065)), tips = [...document.querySelectorAll('.tip')];
  const pts = tips.map(el => at(el.dataset.at));
  // notes on the right start in one column, so their text lines up
  const column = Math.max(...tips.map((el, i) => pts[i] && el.classList.contains('r') ? pts[i].x + min + 12 : 0));
  tips.forEach((el, i) => {
    if (!pts[i]) return;
    const left = el.classList.contains('l'), len = left ? min : column - 12 - pts[i].x;
    el.style.setProperty('--len', len + 'px');
    el.style.setProperty('--tx', (left ? pts[i].x - len - 12 - el.offsetWidth : column) + 'px');
    el.style.setProperty('--ty', (pts[i].y - 13) + 'px');
  });
}

let picture = false;
function fallback() {            // no WebGL, or a file did not load: show the picture instead
  if (picture) return;
  picture = true; canvas.hidden = true; loadNote.hidden = true; poster.hidden = false; screen.classList.add('ready', 'picture');
  document.body.classList.remove('dark');
  const update = () => {
    const s = stage.getBoundingClientRect(), c = screen.getBoundingClientRect();
    layoutNotes(name => NOTE_AT[name] && { x: s.left - c.left + NOTE_AT[name][0] * s.width, y: s.top - c.top + NOTE_AT[name][1] * s.height });
    showScroll(scrollGoal());
  };
  addEventListener('scroll', update, { passive: true }); addEventListener('resize', update); update();
}

const isGlb = buffer => new TextDecoder().decode(buffer.slice(0, 4)) === 'glTF';
async function readModel() {     // returns the model file as bytes
  try {
    const r = await fetch(MODEL), buffer = r.ok && await r.arrayBuffer();
    if (buffer && isGlb(buffer)) return buffer;
  } catch (e) { /* try the text copy */ }
  const r = await fetch(MODEL_TEXT);
  if (!r.ok) throw new Error('The 3D model did not load');
  const text = atob((await r.text()).trim()), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  if (!isGlb(bytes.buffer)) throw new Error('The 3D model did not load');
  return bytes.buffer;
}

let THREE, GLTFLoader, MeshoptDecoder, createHome, renderer;
try {
  [THREE, { GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('../vendor/three.module.min.js'),
    import('../vendor/addons/loaders/GLTFLoader.js'), import('../vendor/addons/libs/meshopt_decoder.module.js')]);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) { fallback(); }
try { ({ createHome } = await import('./home.js')); } catch (e) { /* the page works without the last scene */ }

// The room that the robot reflects. Black and metal parts show their shape through these reflections:
// a grey room, a white floor, one large light above and tall lights at the sides.
function studio() {
  const room = new THREE.Scene();
  const add = (w, h, d, x, y, z, v, side = THREE.FrontSide) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side }));
    m.position.set(x, y, z); room.add(m);
  };
  const L = LIGHT.room;
  add(24, 12, 24, 0, 5, 0, L.walls, THREE.BackSide);          // walls and ceiling
  add(24, 0.2, 24, 0, -1.0, 0, L.floor);                      // floor
  add(7, 0.2, 7, 0.5, 10.5, 1.0, L.top);                      // large light above
  add(0.2, 7, 5, -9, 4.5, 3, L.left);                         // tall light at the left
  add(0.2, 7, 3, 9, 4.5, -2, L.right);                        // tall light at the right
  add(6, 5, 0.2, 2, 4, 11, L.front);                          // soft light in front
  add(3, 7, 0.2, -4, 4.5, -11, L.back);                       // rim light behind
  return room;
}
function glowTexture() {         // soft round spot of light, used for the glow of the eyes
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.18, 'rgba(255,255,255,0.55)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.12)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = LIGHT.exposure;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(NIGHT.color, 0);

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(studio(), 0.02).texture; scene.environmentIntensity = LIGHT.env;
  const sun = new THREE.DirectionalLight(0xffffff, LIGHT.sun); sun.position.set(...LIGHT.sunFrom); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 12; sun.shadow.blurSamples = 20; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.01;
  scene.add(sun);
  let shadowSize = 0;
  function sunArea(size) {       // the sun shadow covers a square of this half size (metres) around the middle
    if (size === shadowSize) return; shadowSize = size;
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: 12 }); sun.shadow.camera.updateProjectionMatrix();
  }
  sunArea(1.1);
  // Scene 2: one lamp above the robot, the cone of light that you see in the air, and the glow of the two eye slots
  const lamp = new THREE.SpotLight(0xfff4e6, 0, 0, NIGHT.lampAngle, 0.75, 2); lamp.position.set(...NIGHT.lampFrom); lamp.target.position.set(...NIGHT.lampTo);
  lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0004; lamp.shadow.radius = 5; lamp.shadow.camera.near = 0.5; lamp.shadow.camera.far = 6;
  scene.add(lamp, lamp.target);
  const from = new THREE.Vector3(...NIGHT.lampFrom), to = new THREE.Vector3(...NIGHT.lampTo), along = to.clone().sub(from), reach = along.length() / (from.y - to.y) * from.y;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, Math.tan(NIGHT.lampAngle) * reach, reach, 64, 1, true), new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 }, tint: { value: new THREE.Color(0xfff1dc) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 n; varying vec3 e; varying float h; void main(){ h = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float power; uniform vec3 tint; varying vec3 n; varying vec3 e; varying float h; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.2); gl_FragColor = vec4(tint, f * power * mix(0.12, 1.0, h * h)); }',
  }));
  beam.position.copy(from).addScaledVector(along.normalize(), reach / 2); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), along); beam.visible = false; scene.add(beam);

  // Floor: the soft shadow under the robot comes from an image made with the model (GROUND). The sun adds the shadow of the moving arm.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: LIGHT.shadow }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const robot = new THREE.Group(); scene.add(robot);            // the model and its floor shadow move together
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(GROUND.size, GROUND.size),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = 0.0015; contact.renderOrder = 2; robot.add(contact);
  let contactOn = false;
  new THREE.TextureLoader().load(GROUND.image, map => { contact.material.alphaMap = map; contact.material.needsUpdate = true; contactOn = true; last = ''; });
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

  const joints = {}, anchors = {}, q = new THREE.Quaternion(), v = new THREE.Vector3();
  const setJoint = (name, value) => {
    const j = joints[name]; if (!j) return;
    if (j.type === 'prismatic') j.node.position.copy(j.restP).addScaledVector(j.axis, value);
    else j.node.quaternion.copy(j.restQ).multiply(q.setFromAxisAngle(j.axis, value));
  };

  // Camera: the robot box (#stage) is the reference frame, the canvas shows a wider window around it.
  const view = { az: 0, el: 0, target: new THREE.Vector3(), height: 1, shift: 0 };
  let cw = 0, ch = 0;
  function placeCamera(P) {
    Object.assign(view, VIEWS[0]); view.target = v.fromArray(VIEWS[0].target).clone(); view.across = VIEWS[0].across || 0;
    MOVES.forEach(([a, b], i) => {
      const t = ramp(P, a, b), next = VIEWS[i + 1]; if (t === 0) return;
      for (const k of ['az', 'el', 'height', 'shift', 'across']) view[k] = mix(view[k], next[k] || 0, t);
      view.target.lerp(v.fromArray(next.target), t);
    });
    const c = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    const height = Math.max(view.height, view.across * s.height / Math.max(1, c.width));
    const az = view.az * Math.PI / 180, el = view.el * Math.PI / 180, dist = height / 2 / Math.tan(FOV * Math.PI / 360);
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(view.target);
    camera.lookAt(view.target);
    camera.aspect = s.width / s.height;
    camera.setViewOffset(s.width, s.height, c.left - s.left - view.shift * c.width, c.top - s.top, c.width, c.height);
    camera.updateMatrixWorld();
    canvas.style.setProperty('--sb', Math.round(s.bottom - c.top) + 'px');     // bottom of the robot box: the narrow layout fades the floor out there
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === cw && h === ch) return false;
    cw = w; ch = h; renderer.setSize(w, h, false); return true;
  }
  function placeNotes() {       // the notes point at marks in the model (anchor_tool, anchor_elbow, anchor_camera)
    if (!wide()) return;
    for (const name in joints) setJoint(name, 0);
    robot.position.set(0, 0, 0); robot.rotation.y = 0;
    placeCamera(0); scene.updateMatrixWorld(true);
    layoutNotes(name => {
      const a = anchors[name]; if (!a) return null;
      a.getWorldPosition(v).project(camera);
      return { x: (v.x * 0.5 + 0.5) * cw, y: (-v.y * 0.5 + 0.5) * ch };
    });
  }

  // The arm works in one upright plane that turns with the shoulder_pan joint. In that plane it is two links and a hand.
  // solve() gives the joint values (differences from the standby pose) that put the tip of the tool at a point:
  // r = distance in front of the pan axis, h = height above the floor, pitch = how far the tool points down (radians).
  const arm = { L1: 0.36, L2: 0.38, panZ: 0.08, rS: 0.08, hS: 0.65, tip: 0.2, a0: 0, b0: 0, pitch0: 0.1, rest: { r: 0.4, h: 1, pitch: 0.1 } };
  function angles(x, y) {
    const { L1, L2 } = arm, d = Math.max(Math.abs(L1 - L2) + 0.02, Math.min(L1 + L2 - 0.02, Math.hypot(x, y)));
    return [Math.atan2(y, x) + Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)), Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))];
  }
  function solve(r, h, pitch) {
    const [a, b] = angles(r - arm.tip * Math.cos(pitch) - arm.rS, h + arm.tip * Math.sin(pitch) - arm.hS);
    const lift = arm.a0 - a, elbow = arm.b0 - b;
    return { shoulder_lift: lift, elbow_flex: elbow, wrist_flex: pitch - arm.pitch0 - lift - elbow };
  }
  function measureArm() {       // reads the sizes of the arm from the model, in the standby pose
    for (const name in joints) setJoint(name, 0);
    scene.updateMatrixWorld(true);
    const at = o => o.getWorldPosition(new THREE.Vector3());
    const P = at(joints.shoulder_pan.node), S = at(joints.shoulder_lift.node), E = at(joints.elbow_flex.node), W = at(joints.wrist_flex.node), T = at(anchors.tool);
    arm.panZ = P.z; arm.rS = S.z - P.z; arm.hS = S.y; arm.L1 = S.distanceTo(E); arm.L2 = E.distanceTo(W);
    arm.tip = Math.hypot(T.z - W.z, T.y - W.y); arm.pitch0 = Math.atan2(W.y - T.y, T.z - W.z);
    [arm.a0, arm.b0] = angles(W.z - S.z, W.y - S.y);
    arm.rest = { r: T.z - P.z, h: T.y, pitch: arm.pitch0 };
    wheel.r = at(joints.wheel_front_left.node).y; wheel.half = Math.abs(at(joints.wheel_front_left.node).x);
  }
  const wheel = { r: 0.12, half: 0.18, left: 0, right: 0, x: 0, z: 0, th: 0 };

  // Puts the robot in a pose. tip = { r, h, pitch } of the tool, grip = 0 closed to 1 open, pan = turn of the arm,
  // fold = 1 for the start pose, then the place of the base on the floor and the way it faces. The wheels turn with the base.
  function place(tip, grip, pan, fold, bx, bz, bth) {
    const pose = solve(tip.r, tip.h, tip.pitch);
    pose.shoulder_pan = pan; pose.gripper = grip * 0.55;
    for (const name in joints) if (!name.startsWith('wheel')) setJoint(name, mix(pose[name] || 0, joints[name].start, fold));
    const step = (bx - wheel.x) * Math.sin(bth) + (bz - wheel.z) * Math.cos(bth), turn = bth - wheel.th;
    wheel.left += (step - turn * wheel.half) / wheel.r; wheel.right += (step + turn * wheel.half) / wheel.r; wheel.x = bx; wheel.z = bz; wheel.th = bth;
    for (const side of ['left', 'right']) for (const end of ['front', 'rear']) setJoint('wheel_' + end + '_' + side, wheel[side]);
    robot.position.set(bx, 0, bz); robot.rotation.y = bth;
  }
  let eyes = null, home = null; const plastics = [];
  function makeEyes(ledMaterial) {       // glow and a small light at each eye slot. power 0 to 1 sets all of it.
    const glow = glowTexture(), colour = new THREE.Color(NIGHT.eye), parts = [];
    ledMaterial.emissive = colour.clone(); ledMaterial.emissiveIntensity = 0;
    for (const name of ['eye_left', 'eye_right']) {
      const a = anchors[name]; if (!a) continue;
      const [len, wid] = a.userData.size || [0.0105, 0.0015];
      const flat = new THREE.Mesh(new THREE.PlaneGeometry(len * 2.4, wid * 8), new THREE.MeshBasicMaterial({ map: glow, color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      flat.position.z = 0.0012; a.add(flat);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.scale.setScalar(0.04); halo.position.z = 0.004; a.add(halo);
      const light = new THREE.PointLight(colour, 0, 0.6, 2); light.position.z = 0.02; a.add(light);
      parts.push({ flat, halo, light });
    }
    return power => {
      ledMaterial.emissiveIntensity = power * NIGHT.eyePower;
      for (const p of parts) { p.flat.material.opacity = power * NIGHT.eyeGlow; p.halo.material.opacity = power * NIGHT.eyeHalo; p.light.intensity = power * NIGHT.eyeLight; p.flat.visible = p.halo.visible = power > 0.001; }
    };
  }

  let ready = false, frames = 0, t0 = null, px = 0, py = 0, sx = 0, sy = 0, p = 0, last = '', then = 0;
  let dark = 0, eye = 0, spot = 0;
  let seq = null, stay = 0;              // seq: milliseconds of the scene 2 sequence played so far (null = not running), stay: ms the lamp has been fully on
  let fromAbove = false, still = 0, goalWas = -1;      // fromAbove: the picture came to scene 2 from the last scene, still: ms since the scroll last moved
  let seen = 0;                          // ms the text of scene 1 has been fully visible
  const trail = []; let clock = 0, lag = 0;            // trail: [seconds, scroll position] of the last moments, lag: seconds the picture is behind the scroll
  function before(goal) {                // where the scroll was `lag` seconds ago
    trail.push([clock, goal]);
    const at = clock - lag;
    while (trail.length > 2 && trail[1][0] <= at) trail.shift();
    const [a, b] = trail;
    return !b || at <= a[0] ? a[1] : at >= b[0] ? b[1] : mix(a[1], b[1], (at - a[0]) / (b[0] - a[0]));
  }
  const flickerEnd = NIGHT.flicker[NIGHT.flicker.length - 1][0];
  function night(real, want, hurry) {    // scene 2: sets dark, eye and spot (each 0 to 1). real = seconds since the last frame
    if (!want) {
      seq = null; stay = 0;
      if (calm) dark = eye = spot = 0;
      else { dark = Math.max(0, dark - real / 0.3); eye = Math.max(0, eye - real / 0.25); spot = Math.max(0, spot - real / 0.25); }
      return;
    }
    if (calm) { seq = stay = Infinity; dark = eye = spot = 1; return; }
    seq = seq === null ? 0 : seq + real * 1000 * (hurry && seq >= flickerEnd ? NIGHT.hurry : 1);
    let d = 0;
    for (const [at, value] of NIGHT.flicker) if (seq >= at) d = value;
    dark = d; eye = ramp(seq, NIGHT.eyesAt, NIGHT.eyesAt + NIGHT.eyesFor); spot = easeOut(clamp((seq - NIGHT.lampAt) / NIGHT.lampFor));
    if (spot >= 1) stay += real * 1000;
  }
  const nightOver = () => seq !== null && spot >= 1 && stay >= NIGHT.hold;      // the sequence has played and the lamp has stayed on long enough

  function frame(now) {
    requestAnimationFrame(frame);
    if (!ready || picture) return;
    if (++frames > 2) t0 ??= now;            // the clock starts after the first frames, when the model is on screen
    const real = Math.min(0.3, (now - then) / 1000 || 0), dt = Math.min(0.05, real); then = now;
    const toward = rate => 1 - Math.exp(-real * rate);              // the same easing at any frame rate
    const resized = resize();
    if (resized) placeNotes();
    const open = calm ? 1 : t0 === null ? 0 : easeOut(clamp((now - t0 - 250) / 1900));
    const goal = scrollGoal();
    still = goal === goalWas ? still + real * 1000 : 0; goalWas = goal; clock += real;
    if (calm || frames === 1) { p = goal; lag = 0; trail.length = 0; }       // a page that opens scrolled down starts there
    else {
      if (goal < p || still >= lag * 1000) lag = 0;        // scrolling back up, or the scroll has rested as long as the delay: follow it directly again
      const want = Math.min(before(goal), goal);           // the scroll as it was `lag` seconds ago, but not past where it is now
      let next = Math.abs(want - p) < 0.0005 ? want : mix(p, want, toward(7.7));
      const most = (next > p ? PACE.down : PACE.up) * real;
      next = Math.max(p - most, Math.min(p + most, next));
      if (next > p) {            // scrolling on does not cut a scene short: the picture waits in scene 1 and in scene 2
        const plays = seq !== null ? !nightOver() : !fromAbove;        // scene 2 is playing, or will play when the picture gets there
        const stop = seen < STAY.ms && p <= STAY.at ? STAY.at : plays && p < DARK[1] ? Math.max(p, NIGHT.gate) : null;
        if (stop !== null && next > stop) { next = stop; if (next === p) lag += real; }      // while it waits, it falls behind by that time
      }
      p = next;
    }
    seen = p >= TEXT1[1] && p <= TEXT1[2] ? seen + real * 1000 : p <= TEXT1[0] || p >= TEXT1[3] ? 0 : seen;
    sx = Math.abs(px - sx) < 0.0005 ? px : mix(sx, px, toward(4.4)); sy = Math.abs(py - sy) < 0.0005 ? py : mix(sy, py, toward(4.4));
    // scene 2 starts when the picture comes into its part of the scroll from scene 1. Coming back from the last scene it starts only when the scroll rests there.
    const inside = p >= DARK[0] && p < DARK[1];
    if (!inside) fromAbove = p >= DARK[1];
    const start = calm || seq !== null || !fromAbove || (still >= NIGHT.rest && goal >= DARK[0] && goal < DARK[1]);
    night(real, inside && start, goal >= DARK[1]);
    const room = home ? home.update(dt, p) : null, inRoom = room ? room.mix : 0;
    const top = Math.round(canvas.getBoundingClientRect().top);
    const key = [open, p, sx, sy, cw, ch, top, dark, eye, spot, inRoom, room ? room.time : 0, contactOn].map(n => (+n).toFixed(4)).join();
    if (key === last) return;
    last = key;

    // the arm: rises from the start pose, follows the pointer on the first screen, works in the room in the last scene
    const k = open * (1 - ramp(p, 0, 1)), fold = 1 - open, R = arm.rest;
    let tip = { r: R.r - sx * FOLLOW.reach * k, h: R.h - sy * FOLLOW.rise * k, pitch: R.pitch - sy * FOLLOW.tilt * k }, grip = 0;
    if (inRoom > 0) { tip = { r: mix(tip.r, room.r, inRoom), h: mix(tip.h, room.h, inRoom), pitch: mix(tip.pitch, room.pitch, inRoom) }; grip = room.grip * inRoom; }
    place(tip, grip, sx * FOLLOW.pan * k, fold, inRoom ? room.x * inRoom : 0, inRoom ? room.z * inRoom : 0, inRoom ? room.th * inRoom : 0);
    contact.position.y = inRoom > 0 ? 0.0125 : 0.0015;

    // light
    const day = 1 - dark;
    scene.environmentIntensity = mix(NIGHT.env, LIGHT.env, day); sun.intensity = LIGHT.sun * day;
    floor.material.opacity = LIGHT.shadow * day; contact.material.opacity = contactOn ? LIGHT.contact * day : 0;
    renderer.setClearColor(NIGHT.color, dark);
    lamp.intensity = NIGHT.lamp * spot; beam.visible = spot > 0.001; beam.material.uniforms.power.value = NIGHT.beam * spot;
    if (eyes) eyes(eye);
    for (const m of plastics) m.emissiveIntensity = m.userData.glow * day;        // the purple plastic only glows when there is light around it
    sunArea(inRoom > 0 ? 3.4 : 1.1);
    document.body.classList.toggle('dark', dark > 0.5);

    placeCamera(p);
    showScroll(p, spot);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  readModel().then(buffer => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(buffer, '', gltf => {
    const done = new Set(); let led = null;
    gltf.scene.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material, change = MATERIALS[m.name];
        if (!done.has(m)) {
          done.add(m); m.aoMapIntensity *= LIGHT.shade;
          for (const key in change || {}) { if (m[key] && m[key].isColor) m[key].set(change[key]); else m[key] = change[key]; }
        }
        if (m.name === 'led') led = m;
        if (m.name === 'accent' && !plastics.includes(m)) { plastics.push(m); m.userData.glow = m.emissiveIntensity; }
      }
      const j = o.userData.joint;
      if (j) joints[o.name] = { node: o, type: j.type, cad: j.cad, start: j.start || 0, axis: new THREE.Vector3(...j.axis), restQ: o.quaternion.clone(), restP: o.position.clone() };
      if (o.name.startsWith('anchor_')) anchors[o.name.slice(7)] = o;
    });
    robot.add(gltf.scene);
    measureArm(); resize(); placeNotes();
    if (led) eyes = makeEyes(led);
    if (createHome) try { home = createHome({ THREE, scene, arm, hand: joints.wrist_roll.node, calm, pose: s => { place(s, s.grip, 0, 0, s.x, s.z, s.th); scene.updateMatrixWorld(true); } }); } catch (e) { home = null; }
    loadNote.hidden = true; ready = true; screen.classList.add('ready');
    window.zip4 = { joints, anchors, setJoint, scene, camera, renderer, home, arm, place, solve };       // for trying things in the browser console
  }, fallback)).catch(fallback);

  if (!calm) addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; }
  });
  addEventListener('resize', () => { last = ''; });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });
}
