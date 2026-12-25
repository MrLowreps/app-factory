// 3Dの舞台：描画、空と光、町・射撃場・線路、煙や破片
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { save } from './store.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), R = (a, b) => a + Math.random() * (b - a);
const TIMES = {
  noon: { top: '#3f86bd', mid: '#9cc6d4', hor: '#f0dcae', sun: [.12, .8, .5], sunC: '#fff1d2', sunI: 3.3, hemi: ['#cfe4ee', '#b98a58', 1.25], fog: '#e6cfa0', fd: [45, 230], exp: 1.0, star: 0, dust: 0, win: 0 },
  sunset: { top: '#3b3763', mid: '#d0623f', hor: '#ffc066', sun: [-.35, .22, -.9], sunC: '#ffae62', sunI: 3.4, hemi: ['#d98a72', '#7a4a38', 1.35], fog: '#e08a52', fd: [38, 210], exp: 1.02, star: .15, dust: 0, win: .9 },
  night: { top: '#0a1226', mid: '#1c2e4d', hor: '#4a5f78', sun: [.4, .62, .3], sunC: '#a9c4ee', sunI: 1.5, hemi: ['#5a78a8', '#3a3038', 1.0], fog: '#22344c', fd: [28, 170], exp: 1.12, star: 1, dust: 0, win: 2.2 },
  storm: { top: '#8a6a42', mid: '#b98d58', hor: '#d0a468', sun: [.2, .8, .4], sunC: '#ffdf9f', sunI: 1.5, hemi: ['#d8b27c', '#8c6238', 1.6], fog: '#c09659', fd: [8, 62], exp: .98, star: 0, dust: 1, win: .6 },
};
export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.ACESFilmicToneMapping }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(52, 1, .03, 600); this.scene.add(this.camera);
    this.t = 0; this.shake = 0; this.cam = { pos: V(0, 2, 8), look: V(0, 1.5, -10), fov: 52 }; this.tw = null; this.models = {}; this.place = null; this.speed = 0; this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() { const w = innerWidth, h = innerHeight, q = save.quality === 'high'; this.renderer.setPixelRatio(q ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1) * .8); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.sunL) { this.sunL.castShadow = q; } }
  async load(onP) {
    const L = new GLTFLoader(), names = ['cowboy', 'fpgun', 'horse', 'world', 'train']; let n = 0;
    await Promise.all(names.map(async k => { this.models[k] = (await L.loadAsync(`models/${k}.glb`)).scene; onP(++n / names.length); }));
    for (const k in this.models) this.models[k].traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    this.build();
  }
  get(file, name) { const o = this.models[file].getObjectByName(name).clone(true); o.position.set(0, 0, 0); return o; }
  prop(name, x, z, ry = 0, s = 1, parent = this.town, y = 0) { const o = this.get('world', name); o.position.set(x, y, z); o.rotation.y = ry; o.scale.multiplyScalar(s); parent.add(o); return o; }
  build() {
    const s = this.scene; s.fog = new THREE.Fog('#e6cfa0', 40, 200);
    this.skyU = { top: { value: C('#000') }, mid: { value: C('#000') }, hor: { value: C('#000') }, sun: { value: V(0, 1, 0) }, sunC: { value: C('#fff') }, star: { value: 0 }, dust: { value: 0 }, time: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,mid,hor,sun,sunC;uniform float star,dust,time;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.7)*.08;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.20,y));c=mix(c,top,smoothstep(.14,.75,y));
      float s=max(dot(v,normalize(sun)),0.);c+=sunC*(smoothstep(.9988,.9994,s)*1.6+pow(s,60.)*.35+pow(s,7.)*.13)*(1.-dust*.7);
      vec2 q=v.xz/(y+.16);float cl=smoothstep(.52,.80,fb(q*vec2(.8,1.9)+vec2(time*.006,0.)));c=mix(c,mix(hor,vec3(1.),.35)*(1.-star*.72),cl*.62*smoothstep(.02,.22,y));
      vec2 g=floor(v.xz/(abs(v.y)+.35)*150.);float st=step(.9972,h(g))*h(g+3.);c+=st*star*(1.-cl)*smoothstep(.03,.3,y)*(.75+.25*sin(time*2.+h(g)*40.));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); this.sky.renderOrder = -1; s.add(this.sky);
    this.hemi = new THREE.HemisphereLight('#fff', '#a86', 1); s.add(this.hemi);
    const L = this.sunL = new THREE.DirectionalLight('#fff', 3); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); Object.assign(L.shadow.camera, { left: -24, right: 24, top: 26, bottom: -26, near: 1, far: 140 }); L.shadow.bias = -.0004; L.shadow.normalBias = .03; s.add(L, L.target);
    this.flashL = new THREE.PointLight('#ffb85a', 0, 14, 1.6); s.add(this.flashL);
    this.pm = new THREE.PMREMGenerator(this.renderer);
    this.town = new THREE.Group(); this.range = new THREE.Group(); this.rail = new THREE.Group(); s.add(this.town, this.range, this.rail);
    this.dyn = new THREE.Group(); s.add(this.dyn); this._ground(); this._town(); this._range(); this._rail(); this._fx();
    // 遠景の岩山は全部の舞台で共通
    this.far = new THREE.Group(); s.add(this.far);
    [['mesa1', -95, -165, 27], ['mesa2', 55, -185, 21], ['mesa3', 130, -150, 34], ['mesa2', -165, -110, 26], ['mesa3', -20, -230, 40], ['mesa1', 175, -60, 30], ['mesa1', -190, -10, 30], ['mesa3', 90, 150, 40], ['mesa2', -90, 160, 26]].forEach(([n, x, z, k], i) => { const o = this.prop(n, x, z, i * 1.3, k, this.far, -1); o.traverse(q => { q.castShadow = false; }); });
    this.setTime('noon'); this.show('town');
  }
  _ground() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); g.fillStyle = '#c99a62'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { const r = R(2, 26), x = R(0, 512), y = R(0, 512); g.fillStyle = Math.random() < .5 ? `rgba(228,184,124,${R(.02, .09)})` : `rgba(140,92,52,${R(.02, .08)})`; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.beginPath(); g.ellipse(x + dx, y + dy, r * 1.7, r * .7, 0, 0, 7); g.fill(); } }
    for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < .6 ? 'rgba(98,62,36,.4)' : 'rgba(246,216,168,.4)'; g.fillRect(R(0, 512), R(0, 512), R(1, 3), R(1, 2.4)); }
    const t = this.gtex = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(80, 80); t.anisotropy = 8;
    const geo = new THREE.PlaneGeometry(640, 640, 100, 100); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.max(0, Math.hypot(x, z + 20) - 62); p.setY(i, Math.min(5, d * .035) * (Math.sin(x * .05) * Math.cos(z * .043) + .35 * Math.sin(x * .13 + z * .1))); } geo.computeVertexNormals();
    this.ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); this.ground.receiveShadow = true; this.scene.add(this.ground);
  }
  sign(b, name, text, bg = '#3b2416', fg = '#f0ddb0') {
    const e = b.getObjectByName('sign_' + name); if (!e) return; const w = e.scale.x, cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * .9 / w); const g = cv.getContext('2d'), H = cv.height;
    g.fillStyle = bg; g.fillRect(0, 0, 1024, H); g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(20, 18, 984, H - 36); let f = H * .62; g.font = `${f}px Rye`; const m = g.measureText(text).width; if (m > 900) f *= 900 / m; g.font = `${f}px Rye`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, H * .53);
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(40,22,12,${R(.05, .28)})`; g.fillRect(R(0, 1024), R(0, H), R(20, 160), R(1, 2.5)); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const q = new THREE.Mesh(new THREE.PlaneGeometry(w, .9), new THREE.MeshStandardMaterial({ map: t, roughness: .9 })); q.position.copy(e.position); q.position.z += .02; b.add(q);
  }
  _town() {
    const H = Math.PI / 2, P = (...a) => this.prop(...a); const put = (n, txt, x, z, r, bg, fg) => { const b = P(n, x, z, r); this.sign(b, n, txt, bg, fg); return b; };
    put('saloon', 'SALOON', -8.5, -8, H, '#5a1f16'); put('store', 'GENERAL STORE', -8.5, -18, H, '#23413c'); put('bank', 'BANK', -8.5, -27, H); put('barn', 'LIVERY', -8.5, -36.5, H);
    put('sheriff', 'SHERIFF', 8.5, -4, -H, '#4a2f14', '#f5cf6a'); put('hotel', 'HOTEL', 8.5, -13, -H, '#3b2416'); put('gunsmith', 'GUNS', 8.5, -22, -H);
    const ch = P('church', 1.5, -50, 0); this.bell = ch.getObjectByName('bell'); P('watertower', 13, -31); const wm = P('windmill', -17, -50, .5, 1.25); this.fan = wm.getObjectByName('windmill_fan');
    // 手前側（カメラの後ろ・横）
    P('barrel', -5.4, -3.4); P('barrel', -5.2, -4.2, 1); P('crate', 5.4, -7.8, .3); P('barrel', 5.3, -.6);
    for (const [n, x, z, r = 0] of [['barrel', -2.7, -10], ['barrel', -3.4, -10.2], ['crate', 3.1, -12, .3], ['crate', 3.9, -12.3, .1], ['barrel', 4.8, -21], ['barrel', 4.1, -21.3], ['hitch', -5.4, -14, H], ['hitch', 5.4, -17.6, H], ['lamp', -5.7, -13.2, H], ['lamp', 5.7, -8.6, -H], ['lamp', 5.7, -26, -H], ['lamp', -5.7, -31.6, H]]) P(n, x, z, r);
    P('wagon', -4.4, -23, .5); P('rock2', 8, -39, 0, 1.4); P('cactus1', 12, -42, .4, 1.2); P('cactus1', -14, -46, 2, 1.1); P('cactus2', 9.5, -35, .3, 1.2); P('deadtree', 9, -56, 0, 1.6); P('deadtree', -8, -58, 2, 1.3); P('rock1', -12, -52, 1, 2);
    for (let i = 0; i < 26; i++) { const a = R(-1.4, 1.4), d = R(64, 130); P(Math.random() < .6 ? 'cactus1' : 'rock' + (1 + (i % 3)), Math.sin(a) * d, -Math.cos(a) * d - 10, R(0, 6), R(1, 2)); }
    for (const o of this.town.children) o.updateMatrixWorld(true);
    this.lampL = []; for (const [x, z] of [[-5.1, -13.2], [5.1, -8.6]]) { const l = new THREE.PointLight('#ffb050', 0, 12, 1.5); l.position.set(x, 2.4, z); this.town.add(l); this.lampL.push(l); }
    this.weeds = [0, 1].map(i => { const o = P('tumbleweed', -20 - i * 16, -13 - i * 9, 0, 1.15); o.userData = { v: 2.6 + i * .8, z: -13 - i * 9, t: i * 3 }; return o; });
  }
  _range() {
    const P = (n, x, z, r = 0, s = 1, y = 0) => this.prop(n, x, z, r, s, this.range, y);
    P('fence', 0, -8); P('fence', -8.3, -9.5, .32); P('fence', 8.3, -9.5, -.32); P('barrel', -5.1, -6.8); P('barrel', 5.2, -7); P('crate', -5.9, -7.6, .3); P('wagon', 9.5, -15, -.8); P('target', -4.2, -13, .15, 1.25); P('target', 0, -15, 0, 1.25); P('target', 4.4, -13, -.15, 1.25);
    P('windmill', -19, -32, .4, 1.3); P('barn', 20, -36, -.6); P('watertower', -27, -42); P('cactus1', -10, -18, 0, 1.3); P('cactus1', 14, -24, 2, 1.5); P('cactus2', 7.5, -12, 1, 1.3); P('cactus2', -8, -13, 0, 1.2); P('rock1', -13, -14, 0, 1.8); P('rock3', 3, -26, 0, 2.4); P('deadtree', -6, -27, 0, 1.6);
    for (let i = 0; i < 24; i++) { const a = R(-1.3, 1.3), d = R(45, 120); P(['cactus1', 'cactus1', 'rock1', 'rock2', 'deadtree'][i % 5], Math.sin(a) * d, -Math.cos(a) * d, R(0, 6), R(1, 2.2)); }
  }
  _rail() {
    const T = this.train = new THREE.Group(); this.rail.add(T); this.cars = [];
    const loco = this.get('train', 'loco'); loco.rotation.y = Math.PI; T.add(loco); this.loco = loco;
    ['mailcar', 'flatcar', 'boxcar', 'flatcar', 'boxcar'].forEach((n, i) => { const c = this.get('train', n); c.position.z = 7.4 + 8.6 * i; c.rotation.y = i % 2 ? Math.PI : 0; T.add(c); this.cars.push({ o: c, kind: n, z: c.position.z, y: n === 'flatcar' ? 1.2 : 3.82 }); });
    this.wheels = []; T.traverse(o => { if (/^wheel/.test(o.name) && !/^wheel/.test(o.parent.name)) this.wheels.push(o); });
    this.tracks = []; for (let i = 0; i < 12; i++) { const t = this.get('train', 'track'); t.position.z = -120 + i * 20; this.rail.add(t); this.tracks.push(t); }
    this.scroll = []; const add = (n, x, s, z) => { const o = this.prop(n, x, z, R(0, 6), s, this.rail); this.scroll.push(o); };
    for (let i = 0; i < 34; i++) { const side = Math.random() < .72 ? -1 : 1; add(['cactus1', 'cactus2', 'rock1', 'rock2', 'rock3', 'deadtree', 'cactus1'][i % 7], side * (side < 0 ? R(5, 48) : R(13, 40)), R(.9, 1.9), R(-130, 60)); }
    const pm = new THREE.MeshStandardMaterial({ color: '#4b3221', roughness: 1 }), pg = new THREE.CylinderGeometry(.1, .13, 6.4, 8), bg = new THREE.BoxGeometry(1.7, .12, .12);
    for (let i = 0; i < 8; i++) { const o = new THREE.Group(), a = new THREE.Mesh(pg, pm), b = new THREE.Mesh(bg, pm); a.position.y = 3.1; b.position.y = 5.7; a.castShadow = b.castShadow = true; o.add(a, b); o.position.set(-4.2, 0, -130 + i * 24); this.rail.add(o); this.scroll.push(o); }
    this.horse = this.get('horse', 'horse'); this.horse.rotation.y = Math.PI; this.rail.add(this.horse); this.hj = {}; this.horse.traverse(o => { this.hj[o.name] = o; });
  }
  _fx() {
    const N = this.pN = 700; this.pi = 0; this.parts = Array.from({ length: N }, () => ({ life: 0 })); const g = this.pg = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['col', 4], ['size', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute vec4 col;attribute float size;varying vec4 c;uniform float h;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*h/max(-m.z,.2),420.);}',
      fragmentShader: 'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,r);gl_FragColor=vec4(c.rgb,c.a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); pts.frustumCulled = false; pts.renderOrder = 5; this.scene.add(pts); this.pu = pts.material.uniforms.h;
    const M = 160; this.shards = Array.from({ length: M }, () => ({ life: 0, p: V(), v: V(), r: V(), w: V(), s: 0 })); this.si = 0; this.sm = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: .2, metalness: .2 }), M); this.sm.frustumCulled = false; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < M; i++) { this.sm.setMatrixAt(i, z); this.sm.setColorAt(i, C('#fff')); } this.scene.add(this.sm);
    this.tracers = []; const tg = new THREE.CylinderGeometry(1, 1, 1, 6); tg.rotateX(Math.PI / 2); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; this.scene.add(m); this.tracers.push(m); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(.25, 'rgba(255,214,120,.95)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = gr; x.translate(64, 64); for (let i = 0; i < 9; i++) { x.rotate(.698); x.beginPath(); x.moveTo(-11, 0); x.lineTo(0, i % 2 ? 62 : 40); x.lineTo(11, 0); x.fill(); } x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill();
    this.flashT = new THREE.CanvasTexture(cv); this.flashes = Array.from({ length: 5 }, () => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); f.visible = false; this.scene.add(f); return f; });
  }
  setTime(name) {
    const p = TIMES[name]; this.time = name; const u = this.skyU; u.top.value.set(p.top); u.mid.value.set(p.mid); u.hor.value.set(p.hor); u.sun.value.set(...p.sun); u.sunC.value.set(p.sunC); u.star.value = p.star; u.dust.value = p.dust;
    this.sunDir = V(...p.sun).normalize(); const sd = this.sunDir.clone(); if (sd.y < .3) { sd.y = .34; sd.normalize(); } this.lightDir = sd; this.sunL.color.set(p.sunC); this.sunL.intensity = p.sunI; this.hemi.color.set(p.hemi[0]); this.hemi.groundColor.set(p.hemi[1]); this.hemi.intensity = p.hemi[2];
    this.scene.fog.color.set(p.fog); this.scene.fog.near = p.fd[0]; this.scene.fog.far = p.fd[1]; this.renderer.toneMappingExposure = p.exp; this.dust = p.dust; for (const l of this.lampL) l.intensity = p.win * 9;
    const es = new THREE.Scene(); const sk = this.sky.clone(); es.add(sk); const gd = new THREE.Mesh(new THREE.CircleGeometry(400, 20), new THREE.MeshBasicMaterial({ color: p.hemi[1] })); gd.rotation.x = -Math.PI / 2; gd.position.y = -5; es.add(gd); this.envRT?.dispose(); this.envRT = this.pm.fromScene(es, .03, 1, 900); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = name === 'night' ? .5 : .32;
    this.models.world.traverse(o => { if (o.isMesh && o.material.name === 'Window') { o.material.emissive.set('#ff9a3a'); o.material.emissiveIntensity = p.win * .55; } });
  }
  show(place) { this.place = place; for (const k of ['town', 'range', 'rail']) this[k].visible = k === place; this.speed = 0; this.gtex.offset.set(0, 0); const c = { town: [0, -14], range: [0, -9], rail: [2, 12] }[place]; this.sunL.target.position.set(c[0], 0, c[1]); this.sunL.position.copy(this.sunL.target.position).addScaledVector(this.lightDir, 60); this.clearFx(); }
  clearFx() { this.parts.forEach(p => { p.life = 0; }); this.shards.forEach(p => { p.life = 0; }); }
  // ---- カメラ ----
  setCam(pos, look, fov = 52) { this.tw = null; this.cam.pos.set(...pos); this.cam.look.set(...look); this.cam.fov = fov; }
  toCam(pos, look, dur, fov = 52, ease = 'io') { this.tw = { p0: this.cam.pos.clone(), l0: this.cam.look.clone(), f0: this.cam.fov, p1: V(...pos), l1: V(...look), f1: fov, t: 0, dur, ease }; }
  project(v) { const p = v.clone().project(this.camera); return { x: (p.x * .5 + .5) * innerWidth, y: (-p.y * .5 + .5) * innerHeight, behind: p.z > 1 }; }
  // ---- 効果 ----
  part(p, v, o = {}) { const q = this.parts[this.pi = (this.pi + 1) % this.pN]; Object.assign(q, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: o.life || 1, max: o.life || 1, s0: o.s0 || .1, s1: o.s1 || .5, c: C(o.color || '#d8c4a0'), a: o.a ?? .5, drag: o.drag ?? 1.5, g: o.g || 0 }); }
  smoke(p, n = 8, o = {}) { for (let i = 0; i < n; i++) this.part(p, V(R(-.4, .4), R(.1, .8), R(-.4, .4)).multiplyScalar(o.k || 1), { life: R(.6, 1.5), s0: .08, s1: R(.4, .9), color: '#d9d2c6', a: .34, ...o }); }
  dustPuff(p, n = 12, k = 1) { for (let i = 0; i < n; i++) this.part(p, V(R(-1.6, 1.6) * k, R(.2, 1.4) * k, R(-1.6, 1.6) * k), { life: R(.5, 1.3), s0: .15, s1: R(.6, 1.3) * k, color: this.time === 'night' ? '#6b6a70' : '#cfa670', a: .42, drag: 2.6 }); }
  sparks(p, n = 10, color = '#ffc860') { for (let i = 0; i < n; i++) this.part(p, V(R(-3, 3), R(-1, 4), R(-3, 3)), { life: R(.2, .5), s0: .06, s1: .015, color, a: 1, g: 9, drag: .5 }); }
  shatter(p, color, n = 16) { const c = C(color); for (let i = 0; i < n; i++) { const k = this.si = (this.si + 1) % this.shards.length, q = this.shards[k]; q.life = R(.9, 1.6); q.p.set(p.x + R(-.05, .05), p.y + R(-.12, .14), p.z + R(-.05, .05)); q.v.set(R(-2.4, 2.4), R(.4, 4), R(-3.6, .8)); q.r.set(R(0, 6), R(0, 6), 0); q.w.set(R(-14, 14), R(-14, 14), 0); q.s = R(.014, .042); this.sm.setColorAt(k, c); } this.sm.instanceColor.needsUpdate = true; }
  flash(p, s = .6, color = '#ffffff') { const f = this.flashes.find(q => !q.visible) || this.flashes[0]; f.position.copy(p); f.scale.setScalar(s); f.material.rotation = R(0, 6); f.material.color.set(color); f.material.opacity = 1; f.visible = true; f.userData.t = .07; this.flashL.position.copy(p); this.flashL.color.set('#ffb85a'); this.flashL.intensity = 26; }
  tracer(a, b, color = '#ffe2a0') { const t = this.tracers.find(q => !q.visible) || this.tracers[0]; t.position.copy(a).lerp(b, .5); t.lookAt(b); t.scale.set(.012, .012, a.distanceTo(b)); t.material.opacity = .85; t.material.color.set(color); t.visible = true; }
  update(dt, raw) {
    this.t += dt; const t = this.t; this.skyU.time.value = t; this.fan.rotation.z += dt * (this.dust ? 5 : 1.3); this.range.children.length;
    if (this.tw) { const w = this.tw; w.t = Math.min(1, w.t + raw / w.dur); const k = w.ease === 'out' ? 1 - (1 - w.t) ** 3 : w.t * w.t * (3 - 2 * w.t); this.cam.pos.lerpVectors(w.p0, w.p1, k); this.cam.look.lerpVectors(w.l0, w.l1, k); this.cam.fov = w.f0 + (w.f1 - w.f0) * k; if (w.t >= 1) this.tw = null; }
    const cam = this.camera, s = this.shake; this.shake = Math.max(0, s - raw * 2.4 * Math.max(.3, s)); const bob = this.place === 'rail' ? .045 : .008;
    cam.position.copy(this.cam.pos); cam.position.x += Math.sin(t * .7) * .012 + R(-1, 1) * s * .06; cam.position.y += Math.sin(t * (this.place === 'rail' ? 11 : 1.4)) * bob + R(-1, 1) * s * .06; cam.lookAt(this.cam.look); cam.rotateZ(R(-1, 1) * s * .012); if (Math.abs(cam.fov - this.cam.fov) > .01) { cam.fov = this.cam.fov; cam.updateProjectionMatrix(); } this.sky.position.copy(cam.position);
    if (this.place === 'town') { for (const w of this.weeds) { const u = w.userData; w.position.x += u.v * (this.dust ? 2.4 : 1) * dt; w.position.y = .36 + Math.abs(Math.sin(t * 2.1 + u.t)) * .4; w.rotation.z -= u.v * dt * 2.4; w.position.z = u.z; if (w.position.x > 24) { w.position.x = -22; u.z = R(-30, -11); } } }
    if (this.dust) for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) this.part(V(cam.position.x + R(-13, -4), R(0, 4.5), cam.position.z - R(3, 18)), V(R(7, 12), R(-.3, .5), R(-.5, .5)), { life: R(.9, 1.6), s0: R(.7, 1.4), s1: R(1.6, 3), color: '#c99c5e', a: .11, drag: 0 });
    if (this.place === 'rail') this._railUpdate(dt);
    this._fxUpdate(dt);
  }
  _railUpdate(dt) {
    const v = this.speed, d = v * dt, t = this.t; this.gtex.offset.y = (this.gtex.offset.y + d / 8) % 1;
    for (const o of this.tracks) { o.position.z += d; if (o.position.z > 110) o.position.z -= 240; } for (const o of this.scroll) { o.position.z += d; if (o.position.z > 62) o.position.z -= 192; }
    for (const w of this.wheels) w.rotation.x += d / (/wheel_\d\d$/.test(w.name) ? .78 : .4) * (w.parent.rotation.y > 1 ? 1 : -1);
    this.loco.position.y = Math.sin(t * 17) * .012; this.chT = (this.chT || 0) + dt; if (v > 1 && this.chT > .11) { this.chT = 0; this.part(V(R(-.1, .1), 4.2, 3.55 * -1 - 0 + this.train.position.z), V(R(-.3, .3), R(3, 4.4), v * .55), { life: R(1.6, 2.6), s0: .5, s1: R(2.4, 3.8), color: '#5c5650', a: .36, drag: .5 }); }
    const j = this.hj, a = t * 13, sp = Math.min(1, v / 12); this.horse.position.y = Math.abs(Math.sin(a / 2)) * .10 * sp; j.hbody.rotation.x = Math.sin(a) * .05 * sp; j.neck.rotation.x = Math.sin(a + .8) * .09 * sp; j.hhead.rotation.x = Math.sin(a + 1.6) * .06; j.tail.rotation.x = -.5 * sp + Math.sin(a) * .15;
    for (const [n, ph] of [['FL', 0], ['FR', .7], ['BL', 3], ['BR', 3.7]]) { const q = Math.sin(a + ph); j['leg' + n].rotation.x = q * .75 * sp; j['shin' + n].rotation.x = Math.max(0, Math.sin(a + ph + 1.5)) * 1.1 * sp; }
    if (v > 1 && Math.random() < dt * 26) this.part(V(this.horse.position.x + R(-.4, .4), .1, this.horse.position.z + .6), V(R(-.8, .8), R(.4, 1.4), v * .5), { life: .9, s0: .25, s1: 1.1, color: '#cfa670', a: .3 });
  }
  _fxUpdate(dt) {
    const P = this.pg.attributes.position.array, K = this.pg.attributes.col.array, S = this.pg.attributes.size.array; this.pu.value = innerHeight * this.renderer.getPixelRatio() * .95;
    for (let i = 0; i < this.pN; i++) { const q = this.parts[i]; if (q.life <= 0) { S[i] = 0; K[i * 4 + 3] = 0; continue; } q.life -= dt; const e = Math.exp(-q.drag * dt); q.vx *= e; q.vy = q.vy * e - q.g * dt; q.vz *= e; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = 1 - Math.max(0, q.life) / q.max; P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; S[i] = q.s0 + (q.s1 - q.s0) * Math.sqrt(k); K[i * 4] = q.c.r; K[i * 4 + 1] = q.c.g; K[i * 4 + 2] = q.c.b; K[i * 4 + 3] = q.a * (1 - k) * Math.min(1, k * 12 + .2); }
    for (const a of Object.values(this.pg.attributes)) a.needsUpdate = true;
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(); this.shards.forEach((q, i) => { if (q.life > -1) { q.life -= dt; if (q.life <= 0) { q.life = -2; sc.setScalar(0); } else { q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .02) { q.p.y = .02; q.v.set(q.v.x * .4, -q.v.y * .3, q.v.z * .4); q.w.multiplyScalar(.5); } q.r.addScaledVector(q.w, dt); sc.setScalar(q.s * Math.min(1, q.life * 4)); } m.compose(q.p, qt.setFromEuler(e.set(q.r.x, q.r.y, 0)), sc); this.sm.setMatrixAt(i, m); this.sm.instanceMatrix.needsUpdate = true; } });
    for (const x of this.tracers) if (x.visible) { x.material.opacity -= dt * 8; if (x.material.opacity <= 0) x.visible = false; } for (const f of this.flashes) if (f.visible) { f.userData.t -= dt; f.material.opacity = Math.max(0, f.userData.t / .07); if (f.userData.t <= 0) f.visible = false; } this.flashL.intensity = Math.max(0, this.flashL.intensity - dt * 260);
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
