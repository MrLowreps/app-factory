// 3Dの舞台：描画、空と光、町・射撃場、煙や破片（PC版 world.js をスマホ向けに軽くしたもの）
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { save } from './store.js';
import { fetchModel } from './unpack.js';
import { joinBody } from './actors.js';
import { U, cloneMat, dress, dressAll, preload, tex } from './materials.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), R = (a, b) => a + Math.random() * (b - a);
/** 時刻ごとの光。sun=太陽の向き、sky=空の画像、k=空の明るさ、env=空からの光の強さ、fd=かすみ始める距離と濃くなる距離 */
const TIMES = {
  noon: { sky: 'noon', k: 1.0, tint: '#fff6e6', sun: [-.40, .80, .46], sunC: '#ffedcf', sunI: 5.0, hemi: ['#c8dcea', '#d09a64', .9], fog: '#d9c3a0', sunFog: '#3a2a14', fd: [30, 330], env: .9, win: 0, dustC: '#c79a66', exp: .94 },
  sunset: { sky: 'sunset', k: 1.15, tint: '#fff0e0', sun: [-.36, .155, -.92], sunC: '#ffa865', sunI: 4.6, hemi: ['#b0a0c0', '#8a6450', 1.0], fog: '#b98a78', sunFog: '#d88a45', fd: [16, 260], env: 1.15, win: 1, dustC: '#b0825c', exp: .92 },
  night: { sky: 'night', k: .10, tint: '#7ea6e8', sun: [.46, .56, .34], sunC: '#9dbdf5', sunI: 1.9, hemi: ['#5f80b8', '#2c2a34', .55], fog: '#152238', sunFog: '#101c30', fd: [14, 190], env: 2.6, win: 2.4, moon: 1, dustC: '#8a7a68', exp: 1.45 },
  storm: { sky: null, k: 1, top: '#6e5030', mid: '#a87c48', hor: '#c89a5c', tint: '#ffffff', sun: [.42, .60, -.42], sunC: '#ffd08a', sunI: 1.7, hemi: ['#d0a468', '#7c5630', 1.1], fog: '#bd9660', sunFog: '#7a5a30', fd: [4, 62], env: 1.1, win: .8, dust: 1, dustC: '#b08a58', exp: 1.0 },
};
const TEXTURES = ['wood', 'paint', 'rust', 'cliff', 'rock', 'sand', 'dirt', 'hessian', 'leather', 'linen', 'denim', 'face'].flatMap(n => [n + '_c', n + '_n']).concat('sky_noon', 'sky_sunset', 'sky_night');
/** 画質の段階。pr=描画の細かさの上限、sh=影を何フレームごとに描き直すか、veg=草や小石を置くか */
const LEVELS = [{ pr: 2, sh: 1, veg: true }, { pr: 1.5, sh: 2, veg: true }, { pr: 1.2, sh: 3, veg: false }, { pr: 1, sh: 3, veg: false }];
export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.ACESFilmicToneMapping }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(52, 1, .03, 600); this.scene.add(this.camera);
    this.t = 0; this.shake = 0; this.cam = { pos: V(0, 2, 8), look: V(0, 1.5, -10), fov: 52 }; this.tw = null; this.models = {}; this.place = null; this.lift = 0; this.level = 1; this.frame = 0; this.slow = 0; this.canvas = canvas; this.plants = [];
    this.renderer.shadowMap.autoUpdate = false; this.renderer.info.autoReset = true; this.resize(); new ResizeObserver(() => { this.resize(); this.render(); /* 大きさを変えると絵が消えるので、すぐ描き直す */ }).observe(canvas.parentElement);
  }
  resize() {
    const p = this.canvas.parentElement, w = this.W = p.clientWidth || 1, h = this.H = p.clientHeight || 1, L = this.cfg = save.quality === 'high' ? LEVELS[0] : save.quality === 'low' ? LEVELS[3] : LEVELS[this.level];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, L.pr)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.setLift(this.lift); if (this.sunL) this.sunL.castShadow = save.quality !== 'low'; for (const o of this.plants) o.visible = L.veg;
  }
  /** 下に言葉の板が重なるぶん、絵の中心を上へずらす（ピクセル） */
  setLift(px) { this.lift = px; this.camera.setViewOffset(this.W, this.H, 0, px, this.W, this.H); }
  /** 画質「自動」：重い状態が続いたら1段ずつ軽くする */
  adapt(ms) { if (save.quality !== 'auto' || document.hidden) return; this.slow = ms > 24 ? this.slow + 1 : Math.max(0, this.slow - 2); if (this.slow > 60 && this.level < LEVELS.length - 1) { this.level++; this.slow = 0; this.resize(); } }
  async load(onP) {
    const L = new GLTFLoader(), names = ['cowboy', 'fpgun', 'world', 'props'], all = names.length + TEXTURES.length; let n = 0; const tick = () => onP(++n / all);
    await Promise.all([...names.map(async k => { this.models[k] = (await L.parseAsync(await fetchModel(`models/${k}.glbz`), '')).scene; tick(); }), ...preload(TEXTURES).map(p => p.then(tick))]);
    for (const k in this.models) { this.models[k].traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; if (m.alphaTest || m.transparent) { m.transparent = false; m.alphaTest = .4; m.alphaToCoverage = true; m.side = THREE.DoubleSide; } } }); dressAll(this.models[k]); }
    joinBody(this.models.cowboy); this.build();
  }
  get(file, name) { const o = this.models[file].getObjectByName(name).clone(true); o.position.set(0, 0, 0); return o; }
  prop(name, x, z, ry = 0, s = 1, parent = this.town, y = 0) { const o = this.get(this.models.world.getObjectByName(name) ? 'world' : 'props', name); o.position.set(x, y, z); o.rotation.y = ry; o.scale.multiplyScalar(s); parent.add(o); return o; }
  /** 同じ小物をまとめて大量に置く。list=[[x, z, 大きさ, 向き, 高さ], …] */
  scatter(name, list, parent) {
    const src = this.models.props.getObjectByName(name); src.updateMatrixWorld(true); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    src.traverse(o => { if (!o.isMesh || o.geometry.index.count < 60) return; const im = this.im ||= new Map(); if (!im.has(o.material)) im.set(o.material, cloneMat(o.material));   /* ばらまく物は材質を分ける（1個ずつ置く物と混ぜると毎コマ準備がやり直しになる） */ const I = new THREE.InstancedMesh(o.geometry, im.get(o.material), list.length); list.forEach(([x, z, s, r, y = 0], i) => { m.compose(V(x, y, z), q.setFromEuler(e.set(0, r, 0)), V(s, s, s)); I.setMatrixAt(i, m); }); I.receiveShadow = true; I.frustumCulled = false; this.plants.push(I); parent.add(I); });
  }
  build() {
    const s = this.scene; s.fog = new THREE.Fog('#e6cfa0', 40, 200);
    this.skyU = { tS: { value: null }, useT: { value: 1 }, k: { value: 1 }, az: { value: 0 }, tint: { value: C('#fff') }, top: { value: C('#000') }, mid: { value: C('#000') }, hor: { value: C('#000') }, sun: { value: V(0, 1, 0) }, sunC: { value: C('#fff') }, moon: { value: 0 }, time: { value: 0 }, fogC: { value: C('#fff') }, disc: { value: 1 } };
    for (const n of ['noon', 'sunset', 'night']) { const t = tex('sky_' + n); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d; uniform sampler2D tS; uniform vec3 tint, top, mid, hor, sun, sunC, fogC; uniform float useT, k, az, moon, time, disc;
      float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3+7.)*.15+n(p*8.7)*.08; }
      vec3 dec(vec3 c){ c = pow(c, vec3(2.2)); return c/max(vec3(.02), 1.-c); }
      // 拡大しても角ばらないよう、なめらかに補間して読む
      vec3 bic(vec2 uv){ vec2 s = vec2(2048.,512.), p = uv*s-.5, i = floor(p), f = p-i, a = f*f, b = a*f; vec2 w0 = (1.-f)*(1.-f)*(1.-f)/6., w1 = (4.-6.*a+3.*b)/6., w2 = (1.+3.*f+3.*a-3.*b)/6., w3 = b/6., g0 = w0+w1, g1 = w2+w3, h0 = (i-.5+w1/g0+.0)/s, h1 = (i+1.5+w3/g1)/s;
        return (texture2D(tS,h0).rgb*g0.x + texture2D(tS,vec2(h1.x,h0.y)).rgb*g1.x)*g0.y + (texture2D(tS,vec2(h0.x,h1.y)).rgb*g0.x + texture2D(tS,h1).rgb*g1.x)*g1.y; }
      void main(){ vec3 v = normalize(d); float y = max(v.y,0.); vec3 c; float cl = 0.;
        if (useT > .5) { vec2 uv = vec2(.5 + (atan(v.x,v.z)-az)/6.28318, (degrees(asin(clamp(v.y,-1.,1.)))+6.)/96.); uv.y = max(uv.y, .068); c = dec(bic(uv))*k*tint; float l = dot(c,vec3(.33)); c *= 1. + (fb(uv*vec2(120.,60.))-.5)*.10*smoothstep(.2,.9,l); }
        else { c = mix(hor,mid,smoothstep(0.,.2,y)); c = mix(c,top,smoothstep(.12,.8,y)); vec2 q = v.xz/(y+.2); c *= .72 + fb(q*vec2(1.2,2.6)+vec2(time*.05,0.))*.62; }
        float s = max(dot(v,sun),0.); 
        if (moon > .5) { vec2 g = v.xz/(abs(v.y)+.35)*170.; vec2 gi = floor(g); float r = h(gi); float st = smoothstep(.45,.05,length(fract(g)-.5-(vec2(h(gi+7.),h(gi+9.))-.5)*.5))*step(.984,r); c += st*pow(h(gi+3.),5.)*3.2*smoothstep(.02,.3,y)*(.7+.3*sin(time*3.+r*400.))*vec3(.85,.93,1.1);
          float m = smoothstep(.99962,.99970,s); vec2 mu = (v.xz-sun.xz)*60.; c = mix(c, vec3(2.6,2.7,2.5)*(.62+.5*fb(mu*1.6)), m*disc); c += sunC*(pow(s,900.)*.32+pow(s,60.)*.06); }
        else c += sunC*(smoothstep(.99985,.99993,s)*26.*disc + pow(s,1400.)*2.2*disc + pow(s,160.)*.42 + pow(s,14.)*.10);
        c = mix(c, fogC + sunC*pow(s,8.)*.16, smoothstep(.13,.0,v.y)*.82); gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.sky.renderOrder = -1; s.add(this.sky);
    this.hemi = new THREE.HemisphereLight('#fff', '#a86', 1); s.add(this.hemi); this.keyL = new THREE.PointLight('#ffe0b8', 0, 12, 1.5); s.add(this.keyL);
    const L = this.sunL = new THREE.DirectionalLight('#fff', 3); L.castShadow = true; L.shadow.mapSize.set(1024, 1024); Object.assign(L.shadow.camera, { left: -13, right: 13, top: 15, bottom: -15, near: 1, far: 140 }); L.shadow.bias = -.0004; L.shadow.normalBias = .03; s.add(L, L.target);
    this.flashL = new THREE.PointLight('#ffb85a', 0, 14, 1.6); s.add(this.flashL);
    this.pm = new THREE.PMREMGenerator(this.renderer);
    this.town = new THREE.Group(); this.range = new THREE.Group(); s.add(this.town, this.range);
    this.dyn = new THREE.Group(); s.add(this.dyn); this._ground(); this._town(); this._range(); this._fx(); this._birds();
    // 遠景の岩山は全部の舞台で共通
    this.far = new THREE.Group(); s.add(this.far);
    [['mesa1', -95, -165, 27], ['mesa2', 55, -185, 21], ['mesa3', 130, -150, 34], ['mesa2', -165, -110, 26], ['mesa3', -20, -230, 40], ['mesa1', 175, -60, 30], ['mesa1', -190, -10, 30], ['mesa3', 90, 150, 40], ['mesa2', -90, 160, 26]].forEach(([n, x, z, k], i) => { const o = this.prop(n, x, z, i * 1.3, k, this.far, -1); o.traverse(q => { q.castShadow = false; }); });
    this.bake(this.town, -20, [this.fan, ...this.weeds]); this.bake(this.range, -20); this.bake(this.far, 1e9); this.setTime('noon'); this.show('town'); this.resize();
  }
  /** 動かない物を材質ごとに1つにまとめ、描画の命令を減らす。色だけが違う材質は、色を頂点に移して1つにする。zNear より奥の物は影を落とさない。keep は動かす物 */
  bake(group, zNear, keep = []) {
    group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), r1 = v => Math.round(v * 6), own = m => m.dressArgs && !/^(Window|LampGlass)$/.test(m.name), kin = m => own(m) ? JSON.stringify(m.dressArgs) + r1(m.kind === 'plain' ? m.roughness : 0) + r1(m.metalness) + m.side + m.emissive.getHex() : m.uuid, sets = new Map(), used = [], p = V();
    for (const top of group.children) { if (keep.includes(top)) continue; const near = top.getWorldPosition(p).z > zNear ? 1 : 0;
      top.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; for (let q = o; q !== group; q = q.parent) if (keep.includes(q)) return; const g = o.geometry, at = ['position', 'normal', 'uv', 'color'].filter(k => g.attributes[k]), key = [kin(o.material), near, !!g.index, ...at.filter(k => k !== 'color' || !own(o.material)).map(k => k + g.attributes[k].array.constructor.name + g.attributes[k].itemSize)].join(); if (!sets.has(key)) sets.set(key, { m: o.material, near, g: [] }); const c = new THREE.BufferGeometry(); for (const k of at) c.setAttribute(k, g.attributes[k].clone()); if (own(o.material)) { const n = g.attributes.position.count, f = new Float32Array(n * 3), q = g.attributes.color, m = o.material.color; for (let i = 0; i < n; i++) { f[i * 3] = m.r * (q ? q.getX(i) : 1); f[i * 3 + 1] = m.g * (q ? q.getY(i) : 1); f[i * 3 + 2] = m.b * (q ? q.getZ(i) : 1); } c.setAttribute('color', new THREE.BufferAttribute(f, 3)); } if (g.index) c.setIndex(g.index.clone()); sets.get(key).g.push(c.applyMatrix4(inv.clone().multiply(o.matrixWorld))); used.push(o); }); }
    used.forEach(o => o.removeFromParent()); for (const top of [...group.children]) if (!keep.includes(top)) { let live = false; top.traverse(o => { live ||= o.isMesh || o.isSprite || keep.includes(o); }); if (!live) top.removeFromParent(); }   // 中身がなくなった入れ物は、毎コマの位置の計算から外す
    for (const { m, near, g } of sets.values()) { let mm = m; if (own(m)) { mm = cloneMat(m); mm.color.set('#fff'); mm.vertexColors = true; } const o = new THREE.Mesh(g.length > 1 ? mergeGeometries(g) : g[0], mm); o.receiveShadow = true; o.castShadow = !!near; group.add(o); if (g.length > 1) g.forEach(q => q.dispose()); }
  }
  /** 起伏の高さ。舞台の中央は平ら */
  height(x, z) { const d = Math.max(0, Math.hypot(x, z + 20) - 62); return Math.min(5, d * .035) * (Math.sin(x * .05) * Math.cos(z * .043) + .35 * Math.sin(x * .13 + z * .1)); }
  _ground() {
    const geo = new THREE.PlaneGeometry(720, 720, 56, 56); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, this.height(p.getX(i), p.getZ(i))); geo.computeVertexNormals();
    this.ground = new THREE.Mesh(geo, dress(new THREE.MeshStandardMaterial({ color: '#f3dcc0', roughness: 1, envMapIntensity: .8 }), 'ground', { c: 'sand', c2: 'dirt' })); this.ground.receiveShadow = true; this.scene.add(this.ground);
  }
  _birds() {   // 空を舞うハゲワシ
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -.35, 0, 0, .4, -1.3, 0, .05, 0, 0, -.35, 1.3, 0, .05, 0, 0, .4, -1.3, 0, .05, 0, 0, .3, -2.1, 0, .35, 1.3, 0, .05, 2.1, 0, .35, 0, 0, .3]), 3)); g.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ color: '#1a1410', side: THREE.DoubleSide }); this.birds = [0, 1, 2, 3].map(i => { const b = new THREE.Mesh(g, m); b.userData = { r: 16 + i * 7, h: 34 + i * 4, s: .13 + i * .02, p: i * 1.9 }; b.scale.setScalar(1.1); this.scene.add(b); return b; });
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
    this.dress_town(P);
    for (const [n, x, z, r = 0] of [['pbarrel', -2.7, -10], ['pbarrel', -3.4, -10.3, 2], ['crate', 3.1, -12, .3], ['crate', 3.9, -12.3, .1], ['pbarrel', 4.8, -21], ['pbarrel', 4.0, -21.3, 1], ['hitch', -5.4, -14, H], ['hitch', 5.4, -17.6, H], ['lamp', -5.7, -13.2, H], ['lamp', 5.7, -8.6, -H], ['lamp', 5.7, -26, -H], ['lamp', -5.7, -31.6, H]]) P(n, x, z, r);
    P('wagon', -4.4, -23, .5); P('rock2', 8, -39, 0, 1.4); P('cactus1', 12, -42, .4, 1.2); P('cactus3', -14, -46, 2, 1.0); P('cactus2', 9.5, -35, .3, 1.2); P('deadtree', 9, -56, 0, 1.6); P('deadtree', -8, -58, 2, 1.3); P('rock1', -12, -52, 1, 2);
    for (let i = 0; i < 14; i++) { const a = R(-1.0, 1.0), d = R(64, 130); P(Math.random() < .6 ? 'cactusF' : 'rock' + (1 + (i % 3)), Math.sin(a) * d, -Math.cos(a) * d - 10, R(0, 6), R(1, 2)); }
    this.weeds = [0, 1].map(i => { const o = P('tumbleweed', -20 - i * 16, -13 - i * 9, 0, 1.15); o.userData = { v: 2.6 + i * .8, z: -13 - i * 9, t: i * 3 }; return o; });
  }
  /** 町の細かい置き物。ポーチの床の高さは .26 */
  dress_town(P) {
    P('pbarrel', -5.4, -3.4, .4, 1.05); P('pbarrel', -5.15, -4.3, 2, 1.05); P('bucket', -4.7, -3.7, .6); P('crate', 5.4, -7.8, .3); P('pbarrel', 5.35, -.6, 1, 1.05); P('pcrateA', 5.2, 0.5, 1.4, 1.3); P('pcrateA', 5.3, .45, 1.1, 1.1, this.town, .46);
    P('rocking', -7.3, -10.6, 1.1, 1, this.town, .26); P('rocking', 7.3, -15.6, -1.3, 1, this.town, .26); P('pcrateA', 7.3, -20.4, 1.5, 1.2, this.town, .26); P('pcrateA', -7.4, -19.4, 1.6, 1.3, this.town, .26); P('pbarrel', -7.4, -16.6, 1, .95, this.town, .26); P('boulderA', 9.6, -45, 1, 1.6, this.town, -.1); P('boulderB', -10.5, -48, 2, 2, this.town, -.05);
    this.glow = []; const gt = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 128, height: 128 })); { const x = gt.image.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,100,1)'); g.addColorStop(.2, 'rgba(255,150,60,.42)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const gm = this.glowM = new THREE.SpriteMaterial({ map: gt, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }), glow = (x, y, z, s) => { const g = new THREE.Sprite(gm); g.position.set(x, y, z); g.scale.setScalar(s); this.town.add(g); this.glow.push(g); };
    for (const [x, y, z] of [[-6.4, 2.62, -8], [-6.4, 2.62, -18], [6.4, 2.62, -13], [6.4, 2.62, -22], [-6.4, 2.62, -27]]) { P('lantern', x, z, 1.57, 1.35, this.town, y); glow(x, y + .14, z, 2.2); } for (const [x, z] of [[-5.1, -13.2], [5.1, -8.6], [5.1, -26], [-5.1, -31.6]]) glow(x, 2.45, z, 2.8);
    const side = () => (Math.random() < .5 ? -1 : 1), edge = (n, s0, s1) => Array.from({ length: n }, () => [side() * R(4.6, 6.1), R(-38, 1), R(s0, s1), R(0, 6)]); this.scatter('grassB', edge(46, .6, 1.5), this.town); this.scatter('grassA', edge(34, .8, 1.8), this.town); this.scatter('shrubD', edge(14, .7, 1.5), this.town);
    this.wild(this.town, -.9, .9, 38, 120, .4); this.pebbles(this.town, 200, -5, 5, -30, 1);
  }
  /** 荒野の草木をばらまく（正面の扇形の範囲） */
  wild(parent, a0, a1, d0, d1, k) {
    const mk = (n, s0, s1) => Array.from({ length: Math.round(n * k) }, () => { const a = R(a0, a1), d = d0 + (d1 - d0) * Math.random() ** 1.5, x = Math.sin(a) * d, z = -Math.cos(a) * d - 8; return [x, z, R(s0, s1), R(0, 6), this.height(x, z) - .04]; }).filter(([x, z]) => !(Math.abs(x) < 11 && z > -48 && parent === this.town));
    this.scatter('shrubA', mk(40, .5, 1.1), parent); this.scatter('bush', mk(64, .8, 2.0), parent); this.scatter('grassB', mk(130, 1.4, 3.2), parent); this.scatter('stoneB', mk(50, .5, 2.4), parent);
  }
  pebbles(parent, n, x0, x1, z0, z1) {
    const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .28 * Math.sin(p.getX(i) * 5 + 1) * Math.cos(p.getY(i) * 4) * Math.sin(p.getZ(i) * 6); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .62, p.getZ(i) * k * .85); } g.computeVertexNormals();
    const I = new THREE.InstancedMesh(g, dress(new THREE.MeshStandardMaterial({ color: '#b98d64', roughness: 1 }), 'rock', { c: 'rock', c2: 'rock', s: 2.2, b: .6, st: 3 }), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0; i < n; i++) { const s = .012 + .07 * Math.random() ** 4; m.compose(V(R(x0, x1), s * .2, R(z0, z1)), q.setFromEuler(e.set(0, R(0, 6), 0)), V(s, s, s)); I.setMatrixAt(i, m); } I.receiveShadow = true; I.frustumCulled = false; this.plants.push(I); parent.add(I);
  }
  _range() {
    const P = (n, x, z, r = 0, s = 1, y = 0) => this.prop(n, x, z, r, s, this.range, y);
    P('fence', 0, -8); P('fence', -8.3, -9.5, .32); P('fence', 8.3, -9.5, -.32); P('pbarrel', -5.1, -6.8, 0, 1.05); P('pbarrel', 5.2, -7, 1, 1.05); P('crate', -5.9, -7.6, .3); P('pcrateA', 5.1, -6.1, .4, 1.4); P('boulderB', 6.4, -10.5, 2, 1.4, -.05); P('log', 2.4, -18, .4); P('stump', -3.2, -17.5); P('wagon', 9.5, -15, -.8); P('target', -4.2, -13, .15, 1.25); P('target', 0, -15, 0, 1.25); P('target', 4.4, -13, -.15, 1.25);
    this.wild(this.range, -.8, .8, 14, 100, .5); this.pebbles(this.range, 160, -5, 5, -14, 0);
    P('windmill', -19, -32, .4, 1.3); P('barn', 20, -36, -.6); P('watertower', -27, -42); P('cactus1', -10, -18, 0, 1.3); P('cactus3', 14, -24, 2, 1.15); P('cactus2', 7.5, -12, 1, 1.3); P('cactus2', -8, -13, 0, 1.2); P('rock1', -13, -14, 0, 1.8); P('rock3', 3, -26, 0, 2.4); P('deadtree', -6, -27, 0, 1.6);
    for (let i = 0; i < 14; i++) { const a = R(-1.3, 1.3), d = R(45, 120); P(['cactusF', 'cactusF', 'rock1', 'rock2', 'deadtree'][i % 5], Math.sin(a) * d, -Math.cos(a) * d, R(0, 6), R(1, 2.2)); }
  }
  _fx() {
    const N = this.pN = 320; this.pi = 0; this.parts = Array.from({ length: N }, () => ({ life: 0 })); const g = this.pg = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['col', 4], ['size', 1]]) { const a = new THREE.BufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute vec4 col;attribute float size;varying vec4 c;uniform float h;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size*h/max(-m.z,.2),420.);}',
      fragmentShader: 'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,r);gl_FragColor=vec4(c.rgb,c.a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); pts.frustumCulled = false; pts.renderOrder = 5; this.scene.add(pts); this.pu = pts.material.uniforms.h;
    const M = 40; this.shards = Array.from({ length: M }, () => ({ life: 0, p: V(), v: V(), r: V(), w: V(), s: 0 })); this.si = 0; this.sm = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: .2, metalness: .2 }), M); this.sm.frustumCulled = false; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < M; i++) { this.sm.setMatrixAt(i, z); this.sm.setColorAt(i, C('#fff')); } this.scene.add(this.sm);
    this.tracers = []; const tg = new THREE.CylinderGeometry(1, 1, 1, 6); tg.rotateX(Math.PI / 2); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; this.scene.add(m); this.tracers.push(m); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(.25, 'rgba(255,214,120,.95)'); gr.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = gr; x.translate(64, 64); for (let i = 0; i < 9; i++) { x.rotate(.698); x.beginPath(); x.moveTo(-11, 0); x.lineTo(0, i % 2 ? 62 : 40); x.lineTo(11, 0); x.fill(); } x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill();
    this.flashT = new THREE.CanvasTexture(cv); this.flashes = Array.from({ length: 5 }, () => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); f.visible = false; this.scene.add(f); return f; });
  }
  setTime(name) {
    const p = TIMES[name], u = this.skyU; this.time = name; this.dust = p.dust || 0; this.sunDir = V(...p.sun).normalize(); const sd = this.lightDir = this.sunDir.clone(); if (sd.y < .3) { sd.y = .3; sd.normalize(); }
    u.useT.value = p.sky ? 1 : 0; if (p.sky) u.tS.value = tex('sky_' + p.sky); u.k.value = p.k; u.az.value = Math.atan2(this.sunDir.x, this.sunDir.z); u.tint.value.set(p.tint); for (const k of ['top', 'mid', 'hor']) if (p[k]) u[k].value.set(p[k]); u.sun.value.copy(this.sunDir); u.sunC.value.set(p.sunC); u.moon.value = p.moon || 0; u.fogC.value.set(p.fog);
    this.sunL.color.set(p.sunC); this.sunL.intensity = p.sunI; this.hemi.color.set(p.hemi[0]); this.hemi.groundColor.set(p.hemi[1]); this.hemi.intensity = p.hemi[2]; this.renderer.toneMappingExposure = p.exp; this.lampI = p.win * 7;
    const f = this.scene.fog; f.color.set(p.fog); [f.near, f.far] = p.fd; U.uSunDir.value.copy(this.sunDir); U.uSunFog.value.set(p.sunFog); U.uDust.value.set(p.dustC); U.uFogH.value = p.dust ? .004 : .016; U.uWind.value = p.dust ? 3 : 1;
    const es = new THREE.Scene(), sk = this.sky.clone(); sk.position.set(0, 0, 0); es.add(sk); const gd = new THREE.Mesh(new THREE.CircleGeometry(400, 20), new THREE.MeshBasicMaterial({ color: C(p.hemi[1]).multiplyScalar(name === 'night' ? .12 : .8) })); gd.rotation.x = -Math.PI / 2; gd.position.y = -6; es.add(gd); u.disc.value = 0; this.envRT?.dispose(); this.envRT = this.pm.fromScene(es, .02, 1, 900); u.disc.value = 1; this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = p.env;
    for (const k of ['world', 'props']) this.models[k].traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.name === 'Window') { m.emissive.set('#ff9a3a'); m.emissiveIntensity = p.win * .5; } if (m.name === 'LampGlass') { m.emissive.set('#ffb050'); m.emissiveIntensity = .6 + p.win * 3; } }); this.glowM.opacity = .2 + p.win * .2; for (const g of this.glow) g.visible = p.win > 0; for (const b of this.birds) b.visible = !p.dust && !p.moon;
  }
  /** 材質の準備を先に済ませる（遊んでいる途中の引っかかりをなくす） */
  async warm() { await Promise.race([this.renderer.compileAsync(this.scene, this.camera), new Promise(ok => setTimeout(ok, 20000))]); }
  show(place) { this.place = place; for (const k of ['town', 'range']) this[k].visible = k === place; U.uTown.value = place === 'town' ? 1 : 0; this.closeShadow(); this.keyLight(); this.clearFx(); }
  /** 寄りの場面では、影を狭い範囲に集めて細かくする。引数なしで元に戻す */
  closeShadow(p = null, r = 2.6) { const L = this.sunL, c = L.shadow.camera; L.target.position.copy(p || V(0, 0, this.place === 'town' ? -10 : -9)); L.position.copy(L.target.position).addScaledVector(this.lightDir, 60); Object.assign(c, p ? { left: -r, right: r, top: r, bottom: -r } : { left: -13, right: 13, top: 15, bottom: -15 }); c.updateProjectionMatrix(); L.shadow.normalBias = p ? .008 : .03; this.renderer.shadowMap.needsUpdate = true; }
  /** 寄りの場面で顔や手元を照らす補助の光。引数なしなら、町の街灯として使う（灯りの数を増やさないため兼用） */
  keyLight(p = null, k = 1) { const l = this.keyL; if (p) { l.position.copy(p); l.color.set(this.time === 'night' ? '#ffc890' : '#ffe0b8'); l.intensity = k * { noon: 1.2, sunset: 4.2, night: 1.5, storm: 4.5 }[this.time]; } else { l.position.set(-4.6, 2.5, -9.5); l.color.set('#ffb050'); l.intensity = this.place === 'town' ? this.lampI : 0; } }
  clearFx() { this.parts.forEach(p => { p.life = 0; }); this.shards.forEach(p => { p.life = 0; }); }
  // ---- カメラ ----
  setCam(pos, look, fov = 52) { this.tw = null; this.cam.pos.set(...pos); this.cam.look.set(...look); this.cam.fov = fov; }
  toCam(pos, look, dur, fov = 52, ease = 'io') { this.tw = { p0: this.cam.pos.clone(), l0: this.cam.look.clone(), f0: this.cam.fov, p1: V(...pos), l1: V(...look), f1: fov, t: 0, dur, ease }; }
  project(v) { const p = v.clone().project(this.camera); return { x: (p.x * .5 + .5) * this.W, y: (-p.y * .5 + .5) * this.H, behind: p.z > 1 }; }
  // ---- 効果 ----
  part(p, v, o = {}) { const q = this.parts[this.pi = (this.pi + 1) % this.pN]; Object.assign(q, { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: o.life || 1, max: o.life || 1, s0: o.s0 || .1, s1: o.s1 || .5, c: C(o.color || '#d8c4a0'), a: o.a ?? .5, drag: o.drag ?? 1.5, g: o.g || 0 }); }
  smoke(p, n = 8, o = {}) { for (let i = 0; i < n; i++) this.part(p, V(R(-.4, .4), R(.1, .8), R(-.4, .4)).multiplyScalar(o.k || 1), { life: R(.6, 1.5), s0: .08, s1: R(.4, .9), color: '#d9d2c6', a: .34, ...o }); }
  dustPuff(p, n = 12, k = 1) { for (let i = 0; i < n; i++) this.part(p, V(R(-1.6, 1.6) * k, R(.2, 1.4) * k, R(-1.6, 1.6) * k), { life: R(.5, 1.3), s0: .15, s1: R(.6, 1.3) * k, color: this.time === 'night' ? '#6b6a70' : '#cfa670', a: .42, drag: 2.6 }); }
  sparks(p, n = 10, color = '#ffc860') { for (let i = 0; i < n; i++) this.part(p, V(R(-3, 3), R(-1, 4), R(-3, 3)), { life: R(.2, .5), s0: .06, s1: .015, color, a: 1, g: 9, drag: .5 }); }
  shatter(p, color, n = 16) { const c = C(color); for (let i = 0; i < n; i++) { const k = this.si = (this.si + 1) % this.shards.length, q = this.shards[k]; q.life = R(.9, 1.6); q.p.set(p.x + R(-.05, .05), p.y + R(-.12, .14), p.z + R(-.05, .05)); q.v.set(R(-2.4, 2.4), R(.4, 4), R(-3.6, .8)); q.r.set(R(0, 6), R(0, 6), 0); q.w.set(R(-14, 14), R(-14, 14), 0); q.s = R(.014, .042); this.sm.setColorAt(k, c); } this.sm.instanceColor.needsUpdate = true; }
  flash(p, s = .6, color = '#ffffff') { const f = this.flashes.find(q => !q.visible) || this.flashes[0]; f.position.copy(p); f.scale.setScalar(s); f.material.rotation = R(0, 6); f.material.color.set(color); f.material.opacity = 1; f.visible = true; f.userData.t = .07; this.flashL.position.copy(p); this.flashL.color.set('#ffb85a'); this.flashL.intensity = 26; }
  tracer(a, b, color = '#ffe2a0') { const t = this.tracers.find(q => !q.visible) || this.tracers[0]; t.position.copy(a).lerp(b, .5); t.lookAt(b); t.scale.set(.012, .012, a.distanceTo(b)); t.material.opacity = .85; t.material.color.set(color); t.visible = true; }
  update(dt, raw) {
    this.t += dt; const t = this.t; this.skyU.time.value = t; U.uTime.value = t % 1000; for (const b of this.birds) { const u = b.userData, a = u.p + t * u.s; b.position.set(Math.cos(a) * u.r - 10, u.h + Math.sin(t * .3 + u.p) * 2, Math.sin(a) * u.r - 75); b.rotation.set(0, -a, .28); } this.fan.rotation.z += dt * (this.dust ? 5 : 1.3);
    if (this.tw) { const w = this.tw; w.t = Math.min(1, w.t + raw / w.dur); const k = w.ease === 'out' ? 1 - (1 - w.t) ** 3 : w.t * w.t * (3 - 2 * w.t); this.cam.pos.lerpVectors(w.p0, w.p1, k); this.cam.look.lerpVectors(w.l0, w.l1, k); this.cam.fov = w.f0 + (w.f1 - w.f0) * k; if (w.t >= 1) this.tw = null; }
    const cam = this.camera, s = this.shake; this.shake = Math.max(0, s - raw * 2.4 * Math.max(.3, s)); 
    cam.position.copy(this.cam.pos); cam.position.x += Math.sin(t * .7) * .012 + R(-1, 1) * s * .06; cam.position.y += Math.sin(t * 1.4) * .008 + R(-1, 1) * s * .06; cam.lookAt(this.cam.look); cam.rotateZ(R(-1, 1) * s * .012); if (Math.abs(cam.fov - this.cam.fov) > .01) { cam.fov = this.cam.fov; cam.updateProjectionMatrix(); } this.sky.position.copy(cam.position);
    if (this.place === 'town') { for (const w of this.weeds) { const u = w.userData; w.position.x += u.v * (this.dust ? 2.4 : 1) * dt; w.position.y = .36 + Math.abs(Math.sin(t * 2.1 + u.t)) * .4; w.rotation.z -= u.v * dt * 2.4; w.position.z = u.z; if (w.position.x > 24) { w.position.x = -22; u.z = R(-30, -11); } } }
    if (this.dust) if (Math.random() < dt * 40) this.part(V(cam.position.x + R(-13, -4), R(0, 4.5), cam.position.z - R(3, 18)), V(R(7, 12), R(-.3, .5), R(-.5, .5)), { life: R(.9, 1.6), s0: R(.7, 1.4), s1: R(1.6, 3), color: '#c99c5e', a: .11, drag: 0 });
    this._fxUpdate(dt);
  }
  _fxUpdate(dt) {
    const P = this.pg.attributes.position.array, K = this.pg.attributes.col.array, S = this.pg.attributes.size.array; this.pu.value = this.H * this.renderer.getPixelRatio() * .95;
    for (let i = 0; i < this.pN; i++) { const q = this.parts[i]; if (q.life <= 0) { S[i] = 0; K[i * 4 + 3] = 0; continue; } q.life -= dt; const e = Math.exp(-q.drag * dt); q.vx *= e; q.vy = q.vy * e - q.g * dt; q.vz *= e; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = 1 - Math.max(0, q.life) / q.max; P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; S[i] = q.s0 + (q.s1 - q.s0) * Math.sqrt(k); K[i * 4] = q.c.r; K[i * 4 + 1] = q.c.g; K[i * 4 + 2] = q.c.b; K[i * 4 + 3] = q.a * (1 - k) * Math.min(1, k * 12 + .2); }
    for (const a of Object.values(this.pg.attributes)) a.needsUpdate = true;
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(); this.shards.forEach((q, i) => { if (q.life > -1) { q.life -= dt; if (q.life <= 0) { q.life = -2; sc.setScalar(0); } else { q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .02) { q.p.y = .02; q.v.set(q.v.x * .4, -q.v.y * .3, q.v.z * .4); q.w.multiplyScalar(.5); } q.r.addScaledVector(q.w, dt); sc.setScalar(q.s * Math.min(1, q.life * 4)); } m.compose(q.p, qt.setFromEuler(e.set(q.r.x, q.r.y, 0)), sc); this.sm.setMatrixAt(i, m); this.sm.instanceMatrix.needsUpdate = true; } });
    for (const x of this.tracers) if (x.visible) { x.material.opacity -= dt * 8; if (x.material.opacity <= 0) x.visible = false; } for (const f of this.flashes) if (f.visible) { f.userData.t -= dt; f.material.opacity = Math.max(0, f.userData.t / .07); if (f.userData.t <= 0) f.visible = false; } this.flashL.intensity = Math.max(0, this.flashL.intensity - dt * 260);
  }
  render() { if (this.frame++ % this.cfg.sh === 0) this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); }
}
