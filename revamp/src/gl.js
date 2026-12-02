/* Three.js layer: one shader background and the granary ("the shared building") used in the hero and in How it works.
   Everything here is decoration over real HTML content: if WebGL or three.js is missing the page stays complete. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- global read by the other bundled scripts
var IGGL = (function () {
  var T = window.THREE, reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var scenes = [], running = false, last = 0;
  var pointer = { x: 0, y: 0 }, scrollP = 0, lightT = 0;

  function loop(now) {
    running = false;
    var t = now / 1000, dt = Math.min(.05, t - last || .016); last = t;
    var any = false;
    for (var i = 0; i < scenes.length; i++) { var s = scenes[i]; if (s.visible && !document.hidden) { s.frame(t, dt); any = any || s.live; } }
    if (any && !reduce.matches) kick();
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }
  function watch(s, el) {
    s.visible = true;
    if ('IntersectionObserver' in window) {
      s.visible = false;
      new IntersectionObserver(function (es) { s.visible = es[0].isIntersecting; if (s.visible) kick(); }, { rootMargin: '120px' }).observe(el);
    }
    scenes.push(s); kick();
  }
  window.addEventListener('pointermove', function (e) {
    pointer.x = e.clientX / window.innerWidth * 2 - 1; pointer.y = e.clientY / window.innerHeight * 2 - 1; kick();
  }, { passive: true });
  window.addEventListener('scroll', function () {
    scrollP = window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight); kick();
  }, { passive: true });
  document.addEventListener('visibilitychange', kick);

  /* ── 1. shader background: slow violet currents with a faint zellige lattice, a soft light under the pointer ── */
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse; uniform float uScroll; uniform float uLight;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<5;i++){ v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }',
    'float star(vec2 g){', // distance to the lines of an 8-fold star-and-cross lattice
    '  vec2 a = abs(fract(g) - 0.5);',
    '  vec2 r = vec2(g.x + g.y, g.x - g.y) * 0.70710678; vec2 b = abs(fract(r) - 0.5);',
    '  float d = min(min(a.x, a.y), min(b.x, b.y));',
    '  float o = abs(max(a.x, a.y) - 0.30); float o2 = abs(max(b.x, b.y) - 0.30);',
    '  return min(d, min(o, o2)); }',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;',
    '  vec2 p = (uv - 0.5) * vec2(asp, 1.0);',
    '  float t = uTime * 0.035;',
    '  vec2 q = p * 1.25 + vec2(0.0, -uScroll * 1.6);',
    '  float n1 = fbm(q + vec2(t, -t * 0.7));',
    '  float n2 = fbm(q * 1.6 - vec2(t * 0.6, t) + n1 * 1.4);',
    '  float band = smoothstep(0.38, 0.82, n2);',
    '  vec3 night = vec3(0.059, 0.047, 0.090), violet = vec3(0.365, 0.094, 0.914), saffron = vec3(0.925, 0.655, 0.173), teal = vec3(0.125, 0.498, 0.447);',
    '  vec3 col = night + violet * (0.17 * band + 0.06 * n1);',
    '  col += saffron * 0.055 * smoothstep(0.62, 0.95, fbm(q * 0.8 + vec2(-t, t * 0.5) + 3.1));',
    '  col += teal * 0.05 * smoothstep(0.60, 0.95, fbm(q * 0.9 + vec2(t * 0.8, -t * 0.3) + 7.7));',
    '  vec2 g = p * 8.0 + vec2(0.0, -uScroll * 9.0) + uMouse * 0.05;',
    '  float line = 1.0 - smoothstep(0.0, 0.03, star(g));',
    '  col += violet * line * (0.012 + 0.075 * band * band);',
    '  vec2 m = uMouse * vec2(asp, 1.0) * 0.5; float glow = exp(-dot(p - m, p - m) * 7.0);',
    '  col += violet * 0.10 * glow + vec3(0.65, 0.55, 0.98) * line * glow * 0.16;',
    '  col *= 1.0 - 0.35 * dot(p, p);',
    '  vec3 sand = vec3(0.969, 0.961, 0.937);', // light theme: the same currents as a faint violet wash on sand
    '  vec3 lc = mix(sand, violet, 0.085 * band + 0.035 * n1);',
    '  lc = mix(lc, saffron, 0.06 * smoothstep(0.62, 0.95, fbm(q * 0.8 + vec2(-t, t * 0.5) + 3.1)));',
    '  lc = mix(lc, violet, line * (0.035 + 0.085 * band * band) + 0.05 * glow);',
    '  col = mix(col, lc, uLight);',
    '  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.012;',
    '  gl_FragColor = vec4(col, 1.0); }'
  ].join('\n');

  function background(canvas) {
    if (!T) return false;
    var r;
    try { r = new T.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'low-power' }); } catch { return false; }
    var scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var u = { uRes: { value: new T.Vector2(1, 1) }, uTime: { value: 0 }, uMouse: { value: new T.Vector2(0, 0) }, uScroll: { value: 0 }, uLight: { value: 0 } };
    scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, fragmentShader: FRAG, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }' })));
    function size() {
      var s = window.innerWidth < 800 ? .5 : .6; // drawn small and stretched: it is a soft texture, and this keeps it cheap
      r.setPixelRatio(1); r.setSize(Math.ceil(window.innerWidth * s), Math.ceil(window.innerHeight * s), false);
      u.uRes.value.set(canvas.width, canvas.height);
    }
    size(); window.addEventListener('resize', size);
    var mx = 0, my = 0, sc = 0;
    watch({
      live: true,
      frame: function (t) {
        mx += (pointer.x - mx) * .05; my += (-pointer.y - my) * .05; sc += (scrollP - sc) * .08;
        u.uLight.value += (lightT - u.uLight.value) * (reduce.matches ? 1 : .12); u.uTime.value = reduce.matches ? 12 : t; u.uMouse.value.set(mx, my); u.uScroll.value = sc;
        r.render(scene, cam);
      }
    }, canvas);
    document.documentElement.classList.add('gl-bg');
    return true;
  }

  /* ── 2. the granary: 200 chambers = one building; a 25,000 MAD ticket is one chamber of a 5,000,000 MAD raise ── */
  function blocks() {
    var out = [], y = 0;
    [[6, 5, 3], [5, 4, 3], [4, 3, 3]].forEach(function (L) {
      for (var k = 0; k < L[2]; k++, y++) for (var x = 0; x < L[0]; x++) for (var z = 0; z < L[1]; z++)
        out.push({ x: x - (L[0] - 1) / 2, y: y, z: z - (L[1] - 1) / 2, front: z === L[1] - 1 });
    });
    for (var x2 = 0; x2 < 4; x2++) for (var z2 = 0; z2 < 3; z2++) {
      if (x2 > 0 && x2 < 3 && z2 === 1) continue; // crown: the ten blocks of the rim
      out.push({ x: x2 - 1.5, y: 9, z: z2 - 1, front: false });
      if ((x2 === 0 || x2 === 3) && z2 !== 1) out.push({ x: x2 - 1.5, y: 10, z: z2 - 1, front: false }); // corner pinnacles
    }
    return out; // 90 + 60 + 36 + 10 + 4 = 200
  }

  function studio(renderer) {
    var s = new T.Scene();
    function panel(hex, k, w, h, x, y, z) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    }
    panel(0xffffff, 2.4, 7, 4, 0, 7, 2); panel(0x5D18E9, 5, 5, 6, -7, 1, 1); panel(0xECA72C, 1.1, 3, 4, 7, 0, 2);
    panel(0x8B5CF6, 3, 7, 5, 0, 1, -8); panel(0x207F72, 2, 6, 2, 0, -6, 2); panel(0xffffff, 3.5, .5, 6, 2.5, 2, 8);
    var pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(s, .04).texture; pm.dispose(); return tex;
  }

  var VIEWS = { // camera position, look-at
    hero: [[7.65, 2.1, 12.48], [-1.05, -.3, 0]], // framed so the whole tower fits, with room for the pointer tilt
    0: [[8.2, 2.8, 12.6], [0, .15, 0]],
    1: [[3.6, .3, 7.6], [.5, -.3, .5]],
    2: [[1.2, -1.5, 8.2], [.25, -1.75, .6]],
    3: [[-5.2, 1, 11], [.3, -.2, 0]]
  };

  function granary(canvas, opts) {
    if (!T) return null;
    opts = opts || {};
    var r;
    try { r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true }); } catch { return null; }
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.08; r.outputEncoding = T.sRGBEncoding;
    var scene = new T.Scene(); scene.environment = studio(r);
    var cam = new T.PerspectiveCamera(30, 1, .1, 60);
    var view = VIEWS[opts.view != null ? opts.view : 'hero'];
    var cp = new T.Vector3().fromArray(view[0]), ct = new T.Vector3().fromArray(view[1]);
    var tp = cp.clone(), tt = ct.clone();
    var group = new T.Group(); scene.add(group);
    var U = .5, list = blocks(), dummy = new T.Object3D();
    var geo = new T.BoxGeometry(U * .9, U * .9, U * .9);
    var base = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0x6a45e0, metalness: .18, roughness: .46, envMapIntensity: .7 }), list.length);
    var lit = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0xE89A12, emissive: 0xD98200, emissiveIntensity: .7, metalness: 0, roughness: .5, envMapIntensity: .25 }), 24);
    group.add(base, lit); group.position.y = -2.45;
    // which chambers light up first: the front face, spreading from one chamber on the second tier
    var start = { x: .5, y: 4 };
    var order = list.map(function (b, i) { return { i: i, b: b }; }).filter(function (o) { return o.b.front; })
      .sort(function (a, b) { return (Math.abs(a.b.x - start.x) + Math.abs(a.b.y - start.y) * 1.1) - (Math.abs(b.b.x - start.x) + Math.abs(b.b.y - start.y) * 1.1); })
      .map(function (o) { return o.i; });
    var litN = 1, pop = new Float32Array(24), dim = 0, dimT = 0;
    function place() {
      var isLit = {}; for (var k = 0; k < litN; k++) isLit[order[k]] = k + 1;
      for (var i = 0; i < list.length; i++) {
        var b = list[i]; dummy.position.set(b.x * U, b.y * U, b.z * U);
        dummy.scale.setScalar(isLit[i] ? .0001 : 1); dummy.updateMatrix(); base.setMatrixAt(i, dummy.matrix);
      }
      for (var j = 0; j < 24; j++) {
        var bb = list[order[j]]; dummy.position.set(bb.x * U, bb.y * U, bb.z * U + .012);
        dummy.scale.setScalar(j < litN ? 1 + pop[j] * .35 : .0001); dummy.updateMatrix(); lit.setMatrixAt(j, dummy.matrix);
      }
      base.instanceMatrix.needsUpdate = true; lit.instanceMatrix.needsUpdate = true;
    }
    place();
    // lights: the studio gives the colour, one key light gives the faces their edges
    var key = new T.DirectionalLight(0xffffff, 1.15); key.position.set(5, 9, 7); scene.add(key);
    scene.add(new T.HemisphereLight(0xb49cff, 0x0f0c17, .55));
    // chamber doors on the two faces the camera sees, and the great gate at the foot of the tower
    function arch(w, h) { var sh = new T.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(-w / 2, h - w / 2); sh.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); sh.lineTo(w / 2, 0); sh.lineTo(-w / 2, 0); return new T.ShapeGeometry(sh, 16); }
    var doorList = [];
    [[6, 5, 0], [5, 4, 3], [4, 3, 6]].forEach(function (L) {
      for (var yy = L[2]; yy < L[2] + 3; yy++) {
        for (var xx = 0; xx < L[0]; xx++) doorList.push({ x: xx - (L[0] - 1) / 2, y: yy, z: (L[1] - 1) / 2, side: 0 });
        for (var zz = 0; zz < L[1]; zz++) doorList.push({ x: (L[0] - 1) / 2, y: yy, z: zz - (L[1] - 1) / 2, side: 1 });
      }
    });
    var doors = new T.InstancedMesh(arch(U * .34, U * .5), new T.MeshBasicMaterial({ color: 0x1a1233 }), doorList.length);
    doorList.forEach(function (d, i) {
      if (d.side === 0) { dummy.position.set(d.x * U, d.y * U - U * .3, d.z * U + U * .456); dummy.rotation.set(0, 0, 0); }
      else { dummy.position.set(d.x * U + U * .456, d.y * U - U * .3, d.z * U); dummy.rotation.set(0, Math.PI / 2, 0); }
      dummy.scale.setScalar(1); dummy.updateMatrix(); doors.setMatrixAt(i, dummy.matrix);
    });
    dummy.rotation.set(0, 0, 0); group.add(doors);
    var gate = new T.Mesh(arch(U * 1.5, U * 2.2), new T.MeshBasicMaterial({ color: 0x0F0C17 }));
    gate.position.set(0, -U * .45, 2 * U + U * .47); group.add(gate);
    // three dirham coins drifting around the building
    var coins = [], cg = new T.CylinderGeometry(.2, .2, .045, 48), cm = new T.MeshStandardMaterial({ color: 0xECA72C, emissive: 0x7a5200, emissiveIntensity: .9, metalness: .55, roughness: .32 });
    for (var c = 0; c < 3; c++) { var coin = new T.Mesh(cg, cm); coin.userData = { a: c * 2.1, r: 2.5 + c * .35, y: -1.2 + c * 1.5, s: .16 + c * .05 }; coins.push(coin); scene.add(coin); }
    // the keeper: a slow ring around the gate (step 3), and the written rules: a tablet (step 4)
    var ring = new T.Mesh(new T.TorusGeometry(.78, .035, 16, 96), new T.MeshStandardMaterial({ color: 0x58C7B4, emissive: 0x207F72, emissiveIntensity: 1.2, metalness: .6, roughness: .25 }));
    ring.position.set(0, -2.45 + U * .35, gate.position.z + .12); ring.scale.setScalar(.0001); scene.add(ring);
    var cv = document.createElement('canvas'); cv.width = 384; cv.height = 512; var g2 = cv.getContext('2d');
    g2.fillStyle = '#F7F5EF'; g2.fillRect(0, 0, 384, 512); g2.strokeStyle = '#5D18E9'; g2.lineWidth = 10; g2.strokeRect(22, 22, 340, 468);
    g2.lineCap = 'round'; g2.lineWidth = 12;
    for (var l = 0; l < 6; l++) { var ly = 96 + l * 62; g2.strokeStyle = '#5D18E9'; g2.beginPath(); g2.moveTo(62, ly); g2.lineTo(78, ly + 14); g2.lineTo(104, ly - 16); g2.stroke(); g2.strokeStyle = '#B7A7E6'; g2.beginPath(); g2.moveTo(138, ly); g2.lineTo(l % 3 === 2 ? 260 : 318, ly); g2.stroke(); }
    var tabTex = new T.CanvasTexture(cv); tabTex.encoding = T.sRGBEncoding;
    var tablet = new T.Mesh(new T.BoxGeometry(1.2, 1.6, .05), [0, 1, 2, 3, 4, 5].map(function (k) { return k === 4 ? new T.MeshBasicMaterial({ map: tabTex }) : new T.MeshStandardMaterial({ color: 0x5D18E9, metalness: .5, roughness: .3 }); }));
    tablet.position.set(.3, -.15, 2.3); tablet.rotation.y = -.5; tablet.scale.setScalar(.0001); scene.add(tablet);
    var ringT = 0, tabT = 0, ringS = 0, tabS = 0, rotY = -.52, rx = 0, ry = 0;

    function size() {
      var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); r.setSize(w, h, false);
      cam.aspect = w / h; cam.fov = w / h < .9 ? 38 : 30; cam.updateProjectionMatrix();
    }
    size(); window.addEventListener('resize', size);
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(canvas);

    var api = {
      live: true,
      setLit: function (n) {
        n = Math.max(1, Math.min(20, n));
        for (var k = Math.min(litN, n); k < n; k++) pop[k] = 1;
        litN = n; place(); kick();
      },
      setStep: function (i) {
        var v = VIEWS[i]; tp.fromArray(v[0]); tt.fromArray(v[1]);
        dimT = i === 1 ? 1 : 0; ringT = i === 2 ? 1 : 0; tabT = i === 3 ? 1 : 0; kick();
      },
      frame: function (t, dt) {
        var still = reduce.matches, k = still ? 1 : 1 - Math.pow(.0015, dt);
        cp.lerp(tp, k); ct.lerp(tt, k); cam.position.copy(cp); cam.lookAt(ct);
        rx += (pointer.x * .32 - rx) * (still ? 1 : .06); ry += (pointer.y * .1 - ry) * (still ? 1 : .06);
        group.rotation.y = rotY + rx; group.rotation.x = ry;
        group.position.y = -2.45 + (still ? 0 : Math.sin(t * .7) * .05);
        dim += (dimT - dim) * k; base.material.color.setRGB(lerp(.415, .17, dim), lerp(.27, .12, dim), lerp(.88, .36, dim));
        var again = false;
        for (var j = 0; j < 24; j++) if (pop[j] > .001) { pop[j] *= still ? 0 : .88; again = true; }
        if (again) place();
        ringS += (ringT - ringS) * k; tabS += (tabT - tabS) * k;
        ring.scale.setScalar(Math.max(.0001, ringS)); ring.rotation.z = still ? 0 : t * .5; ring.rotation.y = group.rotation.y;
        ring.position.x = Math.sin(group.rotation.y) * gate.position.z; ring.position.z = Math.cos(group.rotation.y) * gate.position.z + .12;
        tablet.scale.setScalar(Math.max(.0001, tabS)); tablet.position.y = -.15 + (still ? 0 : Math.sin(t * .9) * .04);
        coins.forEach(function (c) {
          var d = c.userData, a = d.a + (still ? 0 : t * d.s);
          c.position.set(Math.cos(a) * d.r, d.y + (still ? 0 : Math.sin(t * .6 + d.a) * .12), Math.sin(a) * d.r);
          c.rotation.set(1.2, a * 1.4, .3);
        });
        r.render(scene, cam);
      }
    };
    function lerp(a, b, t) { return a + (b - a) * t; }
    watch(api, canvas);
    canvas.classList.add('on');
    return api;
  }

  function setTheme(theme) { lightT = theme === 'light' ? 1 : 0; kick(); }
  return { background: background, granary: granary, setTheme: setTheme, ok: !!T };
})();
