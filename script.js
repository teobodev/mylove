/* Two Midnights, One Sky */
const C = window.CONFIG;
const $ = (id) => document.getElementById(id);
const KR = Date.parse(C.koreaMidnight), UZ = Date.parse(C.herMidnight);
const PREVIEW = new URLSearchParams(location.search).get('preview'); // locked | waiting | show

/* ---------- text helpers ---------- */
function say(el, text) {
  el.classList.remove('show');
  clearTimeout(el.timer);
  if (text) el.timer = setTimeout(() => { el.textContent = text; el.classList.add('show'); }, 350);
}
const title = (t) => say($('title'), t);
const caption = (t) => say($('caption'), t);

/* ---------- sound: soft music box, plus your voice ---------- */
const sound = (() => {
  let ac, out, timer, next = 0, step = 0, on = false;
  const voice = C.voiceFile ? new Audio(C.voiceFile) : null;
  let song = C.musicFile ? new Audio(C.musicFile) : null;
  if (song) {
    song.loop = true;
    song.onerror = () => { song = null; if (on) set(true); }; // file missing: use the built-in melody
  }
  const level = (v) => { if (song) song.volume = v; if (out) out.gain.value = v; };
  const notes = [60, 64, 67, 71, 67, 64, 57, 60, 64, 67, 64, 60, 53, 57, 60, 64, 60, 57, 55, 59, 62, 67, 62, 59];
  function schedule() {
    next = Math.max(next, ac.currentTime + 0.05);
    while (next < ac.currentTime + 0.8) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle';
      o.frequency.value = 440 * 2 ** ((notes[step++ % notes.length] + 12 - 69) / 12);
      g.gain.setValueAtTime(0.09, next);
      g.gain.exponentialRampToValueAtTime(0.001, next + 1.6);
      o.connect(g); g.connect(out);
      o.start(next); o.stop(next + 1.7);
      next += 0.48;
    }
  }
  function set(value) {
    on = value;
    $('sound').textContent = on ? '♪ Sound on' : '♪ Sound off';
    clearInterval(timer);
    if (!on) { ac?.suspend(); song?.pause(); voice?.pause(); talker?.cancel(); return; }
    if (song) { song.play().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ac) { ac = new AC(); out = ac.createGain(); out.connect(ac.destination); }
    ac.resume(); schedule(); timer = setInterval(schedule, 200);
  }
  return {
    set, toggle: () => set(!on),
    isOn: () => on,
    hasVoice: () => !!voice && !voice.error,
    quiet: (yes) => level(yes ? 0.15 : 1),
    unlockVoice() { // phones only allow audio that was started by a tap
      if (voice) voice.play().then(() => { voice.pause(); voice.currentTime = 0; }).catch(() => {});
    },
    speak() {
      if (!voice || !on) return Promise.resolve();
      level(0.2);
      voice.currentTime = 0;
      return new Promise((done) => {
        const finish = () => { level(1); done(); };
        voice.onended = voice.onerror = finish;
        voice.play().catch(finish);
      });
    },
  };
})();
$('sound').onclick = sound.toggle;

/* ---------- clocks ---------- */
const fmt = (zone) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fKr = fmt('Asia/Seoul'), fUz = fmt('Asia/Tashkent');
const left = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [s / 3600, (s / 60) % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');
};

/* ---------- photos ---------- */
function load(src) {
  return new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i); i.onerror = fail; i.src = src;
  });
}
function placeholder() {
  const c = document.createElement('canvas'); c.width = 600; c.height = 750;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 750);
  g.addColorStop(0, '#4a1b4d'); g.addColorStop(1, '#c2486b');
  x.fillStyle = g; x.fillRect(0, 0, 600, 750);
  x.fillStyle = '#ffe3ea'; x.textAlign = 'center';
  x.font = '330px serif'; x.fillText('♥', 300, 430);
  x.font = 'italic 64px Georgia'; x.fillText('her photo', 300, 590);
  return c.toDataURL();
}

/* =====================================================================
   Particle engine: every scene is just a list of targets to fly to
   ===================================================================== */
const VS = `
attribute vec3 aFrom, aTo;
attribute vec4 cFrom, cTo, aRand;
attribute float sFrom, sTo;
uniform float uT, uTime, uScale, uVia, uSharpFrom, uSharpTo;
varying float vSharp;
uniform vec2 uHand;
varying vec4 vColor;
void main() {
  float spread = mix(0.35, 0.6, uVia);
  float p = clamp((uT - aRand.x * spread) / (1.0 - spread), 0.0, 1.0);
  float e = p * p * (3.0 - 2.0 * p);
  float arc = sin(e * 3.14159);
  vec3 pos = mix(aFrom, aTo, e);
  vec3 ctrl = vec3(uHand + (aRand.yz - 0.5) * 30.0, 90.0);
  vec3 stream = (1.0 - e) * (1.0 - e) * aFrom + 2.0 * (1.0 - e) * e * ctrl + e * e * aTo;
  pos = mix(pos + vec3((aRand.yz - 0.5) * arc * 160.0, (aRand.w - 0.3) * arc * 220.0), stream, uVia);
  vSharp = mix(uSharpFrom, uSharpTo, e);
  pos.xy += vec2(sin(uTime * 1.2 + aRand.y * 40.0), cos(uTime + aRand.z * 40.0)) * 0.45 * (1.0 - vSharp);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(mix(sFrom, sTo, e) * uScale / -mv.z, 1.0, 60.0);
  vColor = mix(cFrom, cTo, e);
  vColor.rgb += arc * uVia * vec3(0.35, 0.18, 0.2);
}`;
const FS = `
precision mediump float;
varying vec4 vColor;
varying float vSharp;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float dot_ = 1.0 - smoothstep(0.75, 1.18, d);
  float shape = mix(dot_, 1.0, step(0.95, vSharp)); // settled photo pixels become crisp squares
  if (shape < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * shape);
}`;

async function createStage() {
  const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
  const renderer = new THREE.WebGLRenderer({ canvas: $('scene') });
  renderer.autoClear = false;
  const scene = new THREE.Scene(), front = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 1, 20000);
  const N = Math.min(screen.width, screen.height) < 700 ? 180000 : 270000;
  const geo = new THREE.BufferGeometry();
  const make = (name, size, Type = Float32Array) => {
    const a = new THREE.BufferAttribute(new Type(N * size), size, Type === Uint8Array);
    geo.setAttribute(name, a);
    return a;
  };
  make('position', 3);
  const from = make('aFrom', 3), to = make('aTo', 3), cf = make('cFrom', 4, Uint8Array), ct = make('cTo', 4, Uint8Array);
  const sf = make('sFrom', 1), st = make('sTo', 1), rand = make('aRand', 4);
  rand.array.forEach((_, i) => { rand.array[i] = Math.random(); });
  const u = { uT: { value: 1 }, uTime: { value: 0 }, uScale: { value: 1 }, uVia: { value: 0 }, uHand: { value: new THREE.Vector2() }, uSharpFrom: { value: 0 }, uSharpTo: { value: 0 } };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false }));
  points.frustumCulled = false;
  scene.add(points);
  const guy = buildGuy(THREE);
  front.add(guy.group, new THREE.HemisphereLight(0xfff0ea, 0x443355, 2.4));
  const lamp = new THREE.DirectionalLight(0xffffff, 1.4);
  lamp.position.set(1, 1, 2);
  front.add(lamp);

  const moonBall = buildMoon(THREE);
  front.add(moonBall.group);

  let talking = false, chatting = false, W, H, dpr = 1, sharp = false, current = () => stars(), duration = 1, celebrating = false;

  const put = (i, x, y, z, r, g, b, a, size) => {
    to.array[i * 3] = x; to.array[i * 3 + 1] = y; to.array[i * 3 + 2] = z;
    ct.array[i * 4] = r; ct.array[i * 4 + 1] = g; ct.array[i * 4 + 2] = b; ct.array[i * 4 + 3] = a;
    st.array[i] = size;
  };
  const star = (i) => {
    const gold = Math.random() < 0.5;
    put(i, (Math.random() - 0.5) * W * 1.3, (Math.random() - 0.5) * H * 1.2, -Math.random() * 500,
      255, gold ? 215 : 160, gold ? 170 : 190, i % 25 ? 0 : 150, 1 + Math.random() ** 6 * 6);
  };

  /* ----- targets ----- */
  function stars() { for (let i = 0; i < N; i++) star(i); }

  function photo(img, first, count, cx, cy, maxW, maxH) {
    sharp = true;
    const aspect = img.width / img.height;
    let fitH = maxH, fitW = fitH * aspect;
    if (fitW > maxW) { fitW = maxW; fitH = fitW / aspect; }
    // one particle = a whole number of screen pixels, so nothing smears
    let step = Math.max(1, Math.floor(Math.sqrt((fitW * fitH * dpr * dpr) / count)));
    let cols, rows;
    for (;; step++) {
      cols = Math.floor((fitW * dpr) / step); rows = Math.floor((fitH * dpr) / step);
      if (cols * rows <= count) break;
    }
    const d = sample(img, cols, rows), cell = step / dpr;
    const left = Math.round((W / 2 + cx) * dpr - (cols * step) / 2);
    const top = Math.round((H / 2 - cy) * dpr - (rows * step) / 2);
    for (let k = 0; k < count; k++) {
      if (k >= cols * rows) { put(first + k, 0, -H, 0, 0, 0, 0, 0, 1); continue; } // spare dots stay off the face
      const gx = k % cols, gy = Math.floor(k / cols), j = k * 4;
      put(first + k, (left + (gx + 0.5) * step) / dpr - W / 2, H / 2 - (top + (gy + 0.5) * step) / dpr, 0,
        d[j], d[j + 1], d[j + 2], d[j + 3], cell);
    }
    return { cx, cy, w: cols * cell, h: rows * cell };
  }

  // Downscale in halves, then sharpen a little so eyes and hair stay clear
  function sample(img, cols, rows) {
    const canvas = (w, h) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      return [c, x];
    };
    let src = img, w = img.width, h = img.height;
    while (w > cols * 2 && h > rows * 2) {
      w = Math.ceil(w / 2); h = Math.ceil(h / 2);
      const [c, x] = canvas(w, h);
      x.drawImage(src, 0, 0, w, h);
      src = c;
    }
    const [, x] = canvas(cols, rows);
    x.drawImage(src, 0, 0, cols, rows);
    const data = x.getImageData(0, 0, cols, rows).data, out = data.slice();
    const row = cols * 4;
    for (let y = 1; y < rows - 1; y++) {
      for (let i = y * row + 4; i < (y + 1) * row - 4; i++) {
        if (i % 4 === 3) continue;
        out[i] = data[i] + 0.3 * (data[i] - (data[i - 4] + data[i + 4] + data[i - row] + data[i + row]) / 4);
      }
    }
    return out;
  }

  function heart() {
    const r = Math.min(W * 0.42, H * 0.26, 300);
    for (let i = 0; i < N; i++) {
      if (i >= 16000) { star(i); continue; }
      const t = Math.random() * 6.283, k = (Math.random() < 0.5 ? 0.94 + Math.random() * 0.08 : Math.sqrt(Math.random())) * r / 16;
      put(i, 16 * Math.sin(t) ** 3 * k, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k + H * 0.1, 0,
        255, 70 + Math.random() * 120, 130 + Math.random() * 60, 220, 2.6);
    }
  }

  const frameH = () => Math.max(160, H - (H < 600 ? 230 : 270));
  const portrait = (img) => photo(img, 0, N, 0, 0, W * 0.96, frameH());

  function together(a, b) {
    const half = N >> 1, w = Math.min(W * 0.47, 460), h = Math.min(frameH(), w * 1.4);
    photo(a, 0, half, -w / 2 - 3, 0, w, h);
    photo(b, half, N - half, w / 2 + 3, 0, w, h);
  }

  function journey() { // her (left, west) <-- glowing arc <-- me (right, east)
    const span = Math.min(W * 0.36, 430), lift = Math.min(H * 0.2, 200);
    for (let i = 0; i < N; i++) {
      if (i < 9000) {
        const t = Math.random(), j = () => (Math.random() - 0.5) * 7;
        put(i, span - 2 * span * t + j(), Math.sin(t * Math.PI) * lift - 30 + j(), 0, 255, 150 + 80 * t, 180, 230, 2.2);
      } else if (i < 15000) {
        const side = i % 2 ? 1 : -1, a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 1.5;
        put(i, side * span + 16 * Math.sin(a) ** 3 * r,
          -30 + (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * r, 0, 255, 90, 130, 255, 2.6);
      } else star(i);
    }
    for (const [id, x] of [['labelUz', -span], ['labelKr', span]]) {
      $(id).style.left = `${W / 2 + x}px`;
      $(id).style.top = `${H / 2 + 68}px`;
    }
  }

  function words(text) {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 600;
    const x = c.getContext('2d', { willReadFrequently: true });
    const lines = text.split('\n');
    let size = 230;
    const font = () => { x.font = `italic bold ${size}px Georgia`; };
    font();
    size *= Math.min(1, 940 / Math.max(...lines.map((l) => x.measureText(l).width)));
    size = Math.min(size, 540 / (lines.length * 1.15));
    font();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    lines.forEach((l, i) => x.fillText(l, 500, 300 + (i - (lines.length - 1) / 2) * size * 1.15));
    const d = x.getImageData(0, 0, 1000, 600).data, hits = [];
    for (let i = 0; i < 600000; i++) if (d[i * 4 + 3] > 140) hits.push(i);
    const scale = Math.min(W * 0.94, 900, H * 0.7) / 1000, used = Math.min(N, Math.round(hits.length / 8));
    for (let i = 0; i < N; i++) {
      if (i >= used) { star(i); continue; }
      const h = hits[(Math.random() * hits.length) | 0];
      put(i, ((h % 1000) - 500) * scale, (300 - Math.floor(h / 1000)) * scale + H * 0.14, 0,
        255, 130 + Math.random() * 110, 170, 240, 2.6);
    }
  }

  function fall() { // everything drops like sand
    for (let i = 0; i < N; i++) {
      put(i, (Math.random() - 0.5) * W, -H / 2 + Math.random() ** 3 * 70, 0, 130, 120, 140, i % 8 ? 0 : 190, 2.2);
    }
  }

  function moon() {
    const r = Math.min(W * 0.34, H * 0.22, 230), cy = H * 0.08;
    const craters = [[-0.35, 0.3, 0.22], [0.25, -0.15, 0.3], [-0.1, -0.5, 0.15], [0.45, 0.42, 0.13], [-0.55, -0.15, 0.1]];
    for (let i = 0; i < N; i++) {
      if (i >= 45000) { star(i); continue; }
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()), x = Math.cos(a) * d, y = Math.sin(a) * d;
      let light = 1 - 0.25 * d * d;
      for (const [cx, ky, cr] of craters) if (Math.hypot(x - cx, y - ky) < cr) light *= 0.8;
      put(i, x * r, cy + y * r, 0, 255 * light, 240 * light, 205 * light, 255, 2.4);
    }
  }

  /* ----- transitions ----- */
  function snapshot() { // freeze where particles are now as the new start
    const t = u.uT.value;
    const mix = (a, b) => { for (let i = 0; i < a.array.length; i++) a.array[i] += (b.array[i] - a.array[i]) * t; };
    mix(from, to); mix(cf, ct); mix(sf, st);
  }
  function go(target, seconds, via) {
    snapshot();
    current = target;
    u.uSharpFrom.value = u.uSharpTo.value * u.uT.value;
    sharp = false;
    const result = target();
    u.uSharpTo.value = sharp ? 1 : 0;
    for (const a of [from, to, cf, ct, sf, st]) a.needsUpdate = true;
    u.uT.value = 0;
    u.uVia.value = via ? 1 : 0;
    if (via) u.uHand.value.set(via[0], via[1]);
    duration = seconds;
    return result;
  }

  function resize() {
    W = innerWidth; H = innerHeight;
    dpr = Math.min(devicePixelRatio, 3);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.z = H / 2 / Math.tan(Math.PI / 8);
    camera.updateProjectionMatrix();
    u.uScale.value = (H * renderer.getPixelRatio()) / (2 * Math.tan(Math.PI / 8));
    current();
    from.array.set(to.array); cf.array.set(ct.array); sf.array.set(st.array);
    for (const a of [from, to, cf, ct, sf, st]) a.needsUpdate = true;
  }
  addEventListener('resize', resize);
  resize();

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real);
    last = now;
    u.uTime.value += dt;
    // transitions follow the real clock, so slow phones stay in step with the words
    u.uT.value = Math.min(1, u.uT.value + Math.min(real, 0.5) / duration);
    guy.update(u.uTime.value, celebrating, chatting);
    const size = talking ? Math.min(H * 0.42, W * 0.85, 380) : celebrating ? Math.min(H * 0.28, W * 0.65, 260) : Math.min(H * 0.24, 190);
    guy.group.scale.setScalar(size / 4.4);
    guy.group.position.set(0, talking ? -size * 0.45 : celebrating ? -H / 2 + 120 : -size * 0.1, 0);
    // once the particles have gathered, the real moon appears in their place
    moonBall.update(u.uTime.value, dt, current === moon && u.uT.value >= 0.9, W, H);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(front, camera);
  });

  return {
    go, stars, portrait, together, journey, words, heart, fall, moon,
    showGuy(visible, party, talk = false) { guy.group.visible = visible; celebrating = party; talking = talk; chatting = false; },
    mouth(open) { chatting = open; },
  };
}

/* ---------- a realistic 3D moon ---------- */
function buildMoon(THREE) {
  const group = new THREE.Group();
  group.visible = false;
  const fade = { value: 0 };
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({
    uniforms: { fade }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float fade; varying vec2 p; void main(){ float d = length(p); float a = exp(-max(d - 1.0, 0.0) * 4.0) * (1.0 - smoothstep(1.5, 2.0, d)); gl_FragColor = vec4(1.0, 0.91, 0.75, a * 0.3 * fade); }',
  }));
  group.add(glow);
  let ball = null;
  const script = document.createElement('script');
  script.src = 'moon.js';
  script.onload = () => new THREE.TextureLoader().load(window.MOON, (map) => {
    map.anisotropy = 8;
    ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, fade }, transparent: true,
      vertexShader: 'varying vec2 vUv; varying vec3 n; void main(){ vUv = uv; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float fade; varying vec2 vUv; varying vec3 n;
        void main(){
          vec3 c = pow(texture2D(map, vUv).rgb, vec3(1.15)) * 1.3;
          float light = smoothstep(-0.15, 0.85, dot(normalize(n), normalize(vec3(-0.35, 0.25, 0.9))));
          float limb = 0.72 + 0.28 * max(n.z, 0.0);
          gl_FragColor = vec4(c * vec3(1.06, 1.0, 0.9) * light * limb, fade);
        }`,
    }));
    group.add(ball);
  });
  document.head.append(script);
  return {
    group,
    update(t, dt, wanted, W, H) {
      const goal = wanted && ball ? 1 : 0;
      fade.value = Math.max(0, Math.min(1, fade.value + (goal ? dt / 2 : -dt * 2.5)));
      group.visible = fade.value > 0;
      group.scale.setScalar(Math.min(W * 0.34, H * 0.22, 230) * 1.01);
      group.position.set(0, H * 0.08, 0);
      glow.position.z = -1;
      if (ball) ball.rotation.y = -Math.PI / 2 + Math.sin(t * 0.15) * 0.08; // near side faces us
    },
  };
}

/* ---------- a little 3D cartoon of you ---------- */
function buildGuy(THREE) {
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const skin = mat(0xe9b08a), hair = mat(0x14100f), shirt = mat(0x1d1b20), white = mat(0xf2f2ee), pink = mat(0xff6f91), gold = mat(0xffcf70);
  const add = (geo, material, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const ball = (r) => new THREE.SphereGeometry(r, 24, 18);
  const tube = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 14);

  add(ball(0.82), skin, 0, 2.9, 0);                                   // head
  add(ball(0.17), skin, -0.82, 2.85, 0); add(ball(0.17), skin, 0.82, 2.85, 0);
  add(new THREE.SphereGeometry(0.89, 24, 16, 0, Math.PI * 2, 0, 1.15), hair, 0, 2.95, -0.04).rotation.x = -0.25;
  [[-0.55, 3.45, 0.45], [-0.2, 3.55, 0.6], [0.18, 3.55, 0.6], [0.52, 3.43, 0.46], [-0.65, 3.2, -0.2], [0.65, 3.2, -0.2], [0, 3.3, -0.55]]
    .forEach(([x, y, z]) => add(ball(0.34), hair, x, y, z));
  for (const s of [-1, 1]) {
    add(ball(0.085), hair, s * 0.28, 2.92, 0.77);                     // eyes
    add(ball(0.026), white, s * 0.28 + 0.03, 2.95, 0.85);
    add(tube(0.03, 0.2), hair, s * 0.29, 3.12, 0.77).rotation.z = Math.PI / 2 + s * -0.1;
    add(ball(0.11), pink, s * 0.47, 2.65, 0.64).scale.set(1, 0.6, 0.4); // cheeks
  }
  const smile = add(new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI), mat(0x7a2b35), 0, 2.64, 0.77);
  smile.rotation.z = Math.PI;
  const lips = add(ball(0.15), mat(0x5a1620), 0, 2.55, 0.73);        // open mouth, for talking
  add(new THREE.ConeGeometry(0.36, 0.85, 24), pink, 0.3, 4.02, 0).rotation.z = -0.25;  // party hat
  add(ball(0.13), gold, 0.41, 4.46, 0);

  add(tube(0.55, 0.65), shirt, 0, 1.55, 0).scale.z = 0.75;             // shirt
  add(new THREE.BoxGeometry(0.03, 1.1, 0.03), white, 0, 1.55, 0.43);   // zip
  for (const s of [-1, 1]) {
    add(tube(0.25, 0.3), white, s * 0.28, 0.72, 0);                    // shorts
    add(tube(0.16, 0.35), skin, s * 0.28, 0.25, 0);
    add(ball(0.23), white, s * 0.3, -0.08, 0.1).scale.set(1, 0.65, 1.4);
  }
  const arms = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.62, 1.95, 0);
    body.add(arm);
    add(tube(0.21, 0.2), shirt, 0, -0.18, 0, arm);
    add(tube(0.13, 0.55), skin, 0, -0.65, 0, arm);
    add(ball(0.18), skin, 0, -1.08, 0, arm);
    return arm;
  });
  const sparkler = new THREE.Group();                                  // in his left hand
  sparkler.position.set(0, -1.1, 0);
  arms[0].add(sparkler);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.8), gold, 0, -0.35, 0, sparkler);
  const sparks = Array.from({ length: 14 }, () => add(ball(0.045), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }), 0, -0.8, 0, sparkler));

  return {
    group,
    update(t, party, chat) {
      smile.visible = !chat;
      lips.visible = chat;
      lips.scale.set(1, 0.2 + Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3)) * 0.8, 0.5);
      body.position.y = party ? Math.abs(Math.sin(t * 4)) * 0.35 : Math.sin(t * 2) * 0.05;
      body.rotation.y = Math.sin(t * 1.3) * (party ? 0.35 : 0.15);
      arms[0].rotation.z = party ? -2.35 + Math.sin(t * 8) * 0.25 : -0.3;
      arms[1].rotation.z = 2.4 + Math.sin(t * (party ? 8 : 5)) * 0.35;    // waving
      sparks.forEach((s, i) => {
        const a = i * 2.4 + t * 9, r = ((t * 2 + i / 14) % 1) * 0.4;
        s.position.set(Math.cos(a) * r, -0.8 + Math.sin(a * 1.7) * r, Math.sin(a) * r);
        s.visible = party;
      });
    },
  };
}

/* ---------- fireworks and confetti (simple 2D layer) ---------- */
const fireworks = (() => {
  const canvas = $('fx'), x = canvas.getContext('2d');
  let bits = [], mode = null, clock = 0;
  const size = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  addEventListener('resize', size); size();
  function burst() {
    const w = canvas.width, h = canvas.height;
    const cx = mode === 'mine' ? w * (0.62 + Math.random() * 0.3) : w * (0.1 + Math.random() * 0.8);
    const cy = h * (0.12 + Math.random() * 0.35), hue = [340, 45, 200, 280][(Math.random() * 4) | 0];
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.283, v = 40 + Math.random() * 130;
      bits.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.6, hue });
    }
  }
  let last = performance.now();
  (function frame(now = last) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    x.clearRect(0, 0, canvas.width, canvas.height);
    if (mode && (clock -= dt) < 0) { burst(); clock = mode === 'all' ? 0.4 : 1; }
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 60 * dt;
      x.fillStyle = `hsla(${b.hue},100%,70%,${Math.min(1, b.life)})`;
      x.fillRect(b.x, b.y, 3, 3);
    }
    requestAnimationFrame(frame);
  })();
  return (m) => { mode = m; clock = 0; };
})();

/* ---------- cartoon you talks to her ---------- */
// Settings can be added to config.js; these are used if they are missing
const talkLines = C.talkLines || [
  `Hi ${C.herName}. It's me.`,
  'I wish I could be next to you tonight.',
  'Thank you for waiting for me, across every kilometre.',
  'Happy New Year. I love you.',
];
const video = C.talkingVideo ? document.createElement('video') : null;
if (video) {
  video.src = C.talkingVideo;
  video.playsInline = true;
  video.preload = 'auto';
  video.hidden = true;
  video.style.cssText = 'position:fixed;left:50%;top:48%;transform:translate(-50%,-50%);max-width:92vw;max-height:62vh;border-radius:20px;box-shadow:0 0 40px rgba(255,143,168,.6)';
  document.body.append(video);
}
const talker = window.speechSynthesis;
talker?.getVoices(); // voices load in the background

function unlockTalk() { // phones only allow speech and video that a tap has started
  talker?.speak(new SpeechSynthesisUtterance(' '));
  video?.play().then(() => { video.pause(); video.currentTime = 0; }).catch(() => {});
}

function sayAloud(text) { // resolves when the line is finished
  const readTime = Math.max(2500, text.length * 80);
  return new Promise((done) => {
    const voices = talker?.getVoices() || [];
    if (!sound.isOn() || !voices.length) return setTimeout(done, readTime);
    const line = new SpeechSynthesisUtterance(text);
    const english = voices.filter((v) => v.lang.startsWith('en'));
    line.voice = english.find((v) => /\b(male|daniel|alex|aaron|arthur|david|guy)\b/i.test(v.name)) || english[0] || null;
    line.rate = 0.9;
    const finish = () => { clearTimeout(timer); done(); };
    const timer = setTimeout(finish, readTime * 2.5); // some phones never report the end
    line.onend = line.onerror = finish;
    talker.speak(line);
  });
}

async function talk(me) {
  if (video) {
    title('A message from me'); caption('');
    stage.showGuy(false, false);
    video.hidden = false;
    video.currentTime = 0;
    sound.quiet(true);
    const played = await new Promise((done) => {
      video.onended = () => done(true);
      video.onerror = () => done(false);
      video.play().catch(() => { video.controls = true; }); // she can press play herself
      if (video.error) done(false);
    });
    video.hidden = true;
    sound.quiet(false);
    if (played) return;
  }
  if (me !== run) return;
  title('A message from me');
  stage.showGuy(true, false, true);
  if (sound.hasVoice() && sound.isOn()) { // your real recording
    caption('Listen…');
    stage.mouth(true);
    await sound.speak();
    stage.mouth(false);
  } else {
    for (const line of talkLines) {
      if (me !== run) return;
      caption(line);
      await new Promise((r) => setTimeout(r, 450));
      stage.mouth(true);
      await sayAloud(line);
      stage.mouth(false);
    }
  }
  stage.showGuy(false, false);
}

/* ---------- memories: more photos inside the story ---------- */
// story-photos.js is made with make-story-photos.html; the story works without it
const memoryScript = document.createElement('script');
memoryScript.src = 'story-photos.js';
document.head.append(memoryScript);

async function memories(me, wait) {
  const list = window.STORY_PHOTOS || [];
  if (!list.length) return;
  title('Do you remember…'); caption('');
  stage.go(stage.stars, 2.5);
  await wait(3);
  for (const item of list) {
    let img;
    try { img = await load(item.src); } catch { continue; } // skip a damaged photo
    if (me !== run) return;
    title(''); caption('');
    stage.go(() => stage.portrait(img), 5);
    await wait(4);
    caption(item.text || '');
    await wait(5.5);
  }
  caption('And I want a thousand more with you.');
  await wait(4.5);
}

/* ---------- the two surprises ---------- */
function holdHug(me) {
  const button = $('hug');
  button.hidden = false;
  return new Promise((done) => {
    let held = 0, holding = false, last = performance.now();
    button.onpointerdown = (e) => { button.setPointerCapture(e.pointerId); holding = true; };
    button.onpointerup = button.onpointercancel = () => { holding = false; };
    button.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); holding = true; } };
    button.onkeyup = () => { holding = false; };
    requestAnimationFrame(function fill(now) {
      if (me !== run) return;
      const dt = Math.max(0, (now - last) / 1000); last = now;
      held = Math.max(0, held + (holding ? dt : -dt * 2));
      button.style.setProperty('--fill', `${Math.min(100, (held / 4) * 100)}%`);
      if (held < 4) return requestAnimationFrame(fill);
      button.hidden = true;
      done();
    });
  });
}

function answer(me) {
  const box = $('ask'), no = $('no');
  box.hidden = false;
  no.style.transform = '';
  const flee = (e) => { // “No” can never be caught
    e.preventDefault();
    const x = (Math.random() - 0.5) * Math.min(innerWidth * 0.6, 320), y = -40 - Math.random() * 120;
    no.style.transform = `translate(${x}px, ${y}px)`;
  };
  no.onpointerenter = no.onpointerdown = no.onclick = flee;
  return new Promise((done) => {
    $('yes').onclick = () => { if (me === run) { box.hidden = true; done(); } };
  });
}

/* =====================================================================
   The story
   ===================================================================== */
let stage, him, her, phase = '', run = 0;
const stars = $('stars');
C.reasons.slice(0, 4).forEach((reason, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = '★'; b.setAttribute('aria-label', `Star ${i + 1}`);
  b.onclick = () => {
    const at = KR + i * ((UZ - KR) / 4);
    const open = PREVIEW === 'waiting' ? i < 2 : Date.now() >= at;
    caption(''); $('count').dataset.note = open ? reason : `This star opens at ${fUz.format(at).slice(0, 5)} your time.`;
    tick();
  };
  stars.append(b);
});

function setPhase(next) {
  phase = next;
  run++;
  fireworks(next === 'waiting' ? 'mine' : null);
  $('open').hidden = next !== 'ready';
  stars.hidden = next !== 'waiting';
  $('panel').hidden = next === 'show';
  $('again').hidden = true;
  $('giftLink')?.remove();
  delete $('count').dataset.note;
  stage.showGuy(next !== 'show', false);
  if (next === 'locked') { title(`${C.herName}, something is waiting for you.`); caption('It opens when midnight reaches me.'); }
  if (next === 'waiting') { title("It's 2027 here. It doesn't feel new without you."); caption(''); }
  if (next === 'ready') { title(`It's your midnight, ${C.herName}.`); caption(''); }
}

function tick() {
  const now = Date.now();
  $('clockKr').textContent = fKr.format(now);
  $('clockUz').textContent = fUz.format(now);
  if (!stage || phase === 'show') return;
  const real = PREVIEW === 'show' ? 'ready' : PREVIEW || (now >= UZ ? 'ready' : now >= KR ? 'waiting' : 'locked');
  if (real !== phase) setPhase(real);
  const count = $('count');
  if (phase === 'locked') count.textContent = `Opens in ${left(KR - now)}`;
  else if (phase === 'waiting') {
    count.textContent = count.dataset.note || `Your midnight in ${left(UZ - now)}. Tap a star.`;
    [...stars.children].forEach((b, i) => b.classList.toggle('open', PREVIEW ? i < 2 : now >= KR + i * ((UZ - KR) / 4)));
  } else count.textContent = '';
}

async function show() {
  setPhase('show');
  const me = run;
  $('hug').hidden = $('ask').hidden = true;
  const wait = (s) => new Promise((ok, stop) => setTimeout(() => (me === run ? ok() : stop(new Error('stopped'))), s * 1000));
  const city = (on) => ['labelUz', 'labelKr'].forEach((id) => $(id).classList.toggle('show', on));
  try {
    title(''); caption('');
    for (const n of ['3', '2', '1']) {
      stage.go(() => stage.words(n), 0.9);
      await wait(1.3);
    }
    caption('I wrote your name in the stars.');
    stage.go(() => stage.words(C.herName), 4);
    await wait(6.5);
    title('I have a thousands of reasons to love you...'); caption('');
    const f = stage.go(() => stage.portrait(him), 6);
    await wait(9);
    title('But wait. This is not you right?'); caption('');
    await wait(3.5);
    title('');
    // the stream passes through the raised hand (upper right of your photo)
    stage.go(() => stage.portrait(her), 8, [f.w * 0.42, f.h * 0.31]);
    await wait(9);
    title(`It’s you, ${C.herName}.`);
    caption('And every single one of them is you. ❤️');
    await wait(7);
    await memories(me, wait);
    title('About 5,000 km between us.'); caption('');
    stage.go(stage.journey, 4.5); city(true);
    await wait(5);
    caption("And you're still the closest to my heart.");
    await wait(5);
    city(false); title(''); caption(C.greeting);
    stage.go(() => stage.words(`Happy\nNew Year\n2027`), 4);
    fireworks('all'); stage.showGuy(true, true);
    await wait(12);
    stage.showGuy(false, false); fireworks('mine');
    stage.go(() => stage.together(him, her), 6);
    title(C.finalLine); caption('');
    await wait(5);
    const days = Math.ceil((Date.parse(C.meetDate) - Date.now()) / 864e5);
    if (days > 0) caption(`${days} days until I see you.`);
    await wait(5);

    // Surprise 1: hold to hug
    title('One more thing. I can’t hug you tonight…'); caption('So hold this, as long as you would hug me.');
    stage.go(stage.heart, 3.5);
    await holdHug(me);
    title('I felt that.'); caption('Now tell me, so I know it was real.');
    navigator.vibrate?.([120, 100, 120]);
    fireworks('all');
    await wait(5);

    // Surprise 2: the question
    fireworks('mine'); title(C.question); caption('');
    await answer(me);
    title(''); caption(C.yesReply);
    stage.go(() => stage.words('I knew it\n♥'), 3.5);
    fireworks('all'); stage.showGuy(true, true);
    await wait(10);
    stage.showGuy(false, false); fireworks('mine'); caption(`I love you, ${C.herName}.`);
    stage.go(() => stage.together(him, her), 5);
    title(C.finalLine); caption('');
    await wait(8);

    // Cartoon you says your message
    stage.go(stage.stars, 3); fireworks(null);
    await talk(me);
    await wait(1);

    // Surprise 3: the fake ending
    title('The End.'); caption('');
    await wait(3.5);
    title('Connection lost…'); caption('Korea is too far away.');
    stage.go(stage.fall, 2.5); fireworks(null);
    await wait(5);
    title(''); caption('…did you really think 5,000 km could stop me?');
    await wait(4.5);
    stage.go(stage.moon, 5);
    title('We can’t share a table tonight.'); caption('But we share the same moon.');
    await wait(9);
    stage.go(() => stage.portrait(her), 6);
    fireworks('mine'); title(`Happy New Year, ${C.herName}.`); caption('My favorite person, in every time zone.');
    $('again').hidden = false;
    if (!$('giftLink')) {
      const link = document.createElement('a');
      link.id = 'giftLink'; link.className = 'btn big'; link.href = 'gift.html';
      link.textContent = 'One last gift 🎁';
      link.style.cssText = 'pointer-events:auto;text-decoration:none;font-size:1.05rem;padding:10px 18px';
      $('again').after(link);
    }
  } catch (err) {
    if (err.message !== 'stopped') throw err;
  }
}

$('open').onclick = () => { sound.set(true); sound.unlockVoice(); unlockTalk(); show(); };
$('again').onclick = () => { $('giftLink')?.remove(); ['labelUz', 'labelKr'].forEach((id) => $(id).classList.remove('show')); stage.stars(); show(); };

(async () => {
  try {
    him = await load(window.HIS_PHOTO);
    her = await load(window.HER_PHOTO || placeholder());
    stage = await createStage();
  } catch (err) {
    console.error(err);
    $('count').textContent = 'Could not start. Check your internet connection and reload.';
    return;
  }
  stage.go(stage.stars, 2);
  tick();
  setInterval(tick, 500);
})();
