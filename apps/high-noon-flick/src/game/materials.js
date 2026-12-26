// 材質：モデルの材質名ごとに画像と質感を割り当てる。どの材質にも、砂ぼこりと空気遠近の計算を足す（PC版の写し）。
// スマホ向けに、むらの計算はノイズの画像を1回読むだけにし、地面と岩で読む画像の枚数を減らしてある
import * as THREE from 'three';

/** むらの画像。R = 4段重ねのむら、G = 1段のむら。16 で1周し、継ぎ目がない */
function noiseTex() {
  const N = 256, P = 16, d = new Uint8Array(N * N * 4), h = (x, y, k) => { const s = Math.sin(((x % k) * 127.1 + (y % k) * 311.7) + k * 7.3) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, k) => { const a = x * k / N, b = y * k / N, i = Math.floor(a), j = Math.floor(b); let f = a - i, g = b - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (h(i, j, k) * (1 - f) + h(i + 1, j, k) * f) * (1 - g) + (h(i, j + 1, k) * (1 - f) + h(i + 1, j + 1, k) * f) * g; };
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { const a = vn(x, y, P); d[o] = 255 * (a * .5 + vn(x, y, P * 2) * .27 + vn(x, y, P * 4) * .15 + vn(x, y, P * 8) * .08); d[o + 1] = 255 * a; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** 全部の材質で共有する値。setTime などで中身だけ書き換える */
export const U = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunFog: { value: new THREE.Color(0, 0, 0) }, uFogH: { value: .03 },
  uDust: { value: new THREE.Color('#b98a55') }, uTown: { value: 1 }, uTime: { value: 0 }, uWind: { value: 1 }, tNz: { value: noiseTex() },
};

// ---- 空気遠近：太陽の方向ほど明るく、高い所ほど薄い ----
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogV = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec3 vFogV; uniform vec3 uSunDir, uSunFog; uniform float uFogH;
#endif`;
C.fog_fragment = `#ifdef USE_FOG
{ float fd = length(vFogV); vec3 fdir = (vFogV / fd) * mat3(viewMatrix); float fy = max(0., cameraPosition.y + fdir.y * fd);
  float k = max(0., fd - fogNear) / (fogFar - fogNear); float ff = 1. - exp(-k * (1. + k) * 1.6 * exp(-fy * uFogH));
  float sg = max(dot(fdir, uSunDir), 0.); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uSunFog * (pow(sg, 5.) * .55 + pow(sg, 28.)), clamp(ff, 0., 1.)); }
#endif`;

// 画像は、描画を止めずに別の処理で展開する（古い Safari は不具合があるので、ふつうの読み方にする）
const ua = navigator.userAgent, oldSafari = /^((?!chrome|android).)*safari/i.test(ua) && +(ua.match(/Version\/(\d+)/)?.[1] || 0) < 17;
const bitmap = typeof createImageBitmap === 'function' && !oldSafari ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null, loader = new THREE.TextureLoader(), cache = {};
export function tex(name, srgb = false) {
  if (cache[name]) return cache[name];
  const url = `textures/${name}.webp`; let t; if (bitmap) { t = new THREE.Texture(); t.flipY = false; bitmap.load(url, i => { t.image = i; t.needsUpdate = true; }); } else t = loader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return cache[name] = t;
}
/** 画像を先に読み終えておく。戻り値は読み終わりを待つ Promise の列 */
export const preload = names => names.map(n => new Promise(ok => { const t = tex(n, n.endsWith('_c') && n !== 'paint_c' && n !== 'face_c'); if (t.image?.width) ok(); else { const id = setInterval(() => { if (t.image?.width) { clearInterval(id); ok(); } }, 30); setTimeout(() => { clearInterval(id); ok(); }, 15000); } }));

const NOISE = `
uniform sampler2D tNz;
#define fbm(p) texture2D(tNz, (p)*.0625).r
#define vn(p) texture2D(tNz, (p)*.0625).g
vec3 bumpN(vec3 N, vec3 vp, vec2 uv, vec2 n){ vec3 q0 = dFdx(vp), q1 = dFdy(vp); vec2 a = dFdx(uv), b = dFdy(uv); vec3 q1p = cross(q1, N), q0p = cross(N, q0); vec3 T = q1p*a.x + q0p*b.x, B = q1p*a.y + q0p*b.y; float d = max(dot(T,T), dot(B,B)); float s = d == 0. ? 0. : inversesqrt(d); return normalize((T*n.x + B*n.y)*s + N); }
`;
const HEAD = `uniform sampler2D tC, tN; uniform float uS, uB, uDst; uniform vec3 uDust; varying vec3 vWP; varying vec3 vWN;
${NOISE}
vec3 gN, gGlow; float gR; varying float vHt;`;
const DUST = `{ float up = smoothstep(.55, .95, vWN.y), low = smoothstep(1.1, 0., vWP.y); float dn = fbm(vWP.xz*1.7 + vWP.y*1.3);
  float du = clamp((low*(.35 + dn*.75) + up*(.12 + dn*.5)) * uDst, 0., .85); diffuseColor.rgb = mix(diffuseColor.rgb, uDust*(.75 + dn*.4), du); gR = mix(gR, 1., du); }`;

// 種類ごとの色の計算。gN に法線のずれ、gR にざらつきを入れる
const KIND = {
  // 画像の色を材質の色に掛ける
  map: `{ vec4 c = texture2D(tC, vUv*uS); vec3 n = texture2D(tN, vUv*uS).xyz; diffuseColor.rgb *= c.rgb*3.7; gN = vec3((n.xy*2.-1.)*uB, 1.); gR = clamp(roughness*.45 + n.z*.6, .05, 1.); }`,
  // 木に塗ったペンキ。所々はげて木地が見える
  paint: `{ vec2 u = vUv*uS; vec3 c = texture2D(tC, u).rgb; vec3 n = texture2D(tN, u).xyz; float w = fbm(vWP.xz*.9 + vWP.y*vec2(.7,.9)); float low = smoothstep(2.2, 0., vWP.y);
    float m = smoothstep(.0, .35, c.r + .80 - w*.55 - low*.28); vec3 wd = mix(vec3(.105,.075,.052), vec3(.30,.235,.175), c.b); vec3 pt = diffuseColor.rgb*(.62 + c.g*.75)*(.84 + .3*fbm(u*3.));
    diffuseColor.rgb = mix(wd, pt, m); gN = vec3((n.xy*2.-1.)*uB*mix(1.5, .75, m), 1.); gR = mix(.95, .62 + .3*c.g, m); }`,
  // 金属。まだらにさびる
  metal: `{ vec2 u = vUv*uS; vec3 c = texture2D(tC, u).rgb; vec3 n = texture2D(tN, u).xyz; float r = smoothstep(.45, .8, fbm(u*2.3) + (c.r - c.b)*.35);
    diffuseColor.rgb = mix(diffuseColor.rgb*(.7 + fbm(u*9.)*.5), vec3(.20,.085,.035)*(.6 + c.r), r*uB); gN = vec3((n.xy*2.-1.)*.35*r, 1.); gR = mix(roughness + (fbm(u*14.) - .5)*.25, .95, r*uB); }`,
  // 岩。3方向から貼り、地層の帯をつける
  rock: `{ vec3 q = vWP, b = pow(abs(vWN), vec3(4.)); b /= b.x + b.y + b.z; vec3 c = texture2D(tC, q.zy*uS).rgb*b.x + texture2D(tC2, q.xz*uS*1.3).rgb*b.y + texture2D(tC, q.xy*uS).rgb*b.z; c = mix(c, texture2D(tC, (q.xy + q.zy)*uS*.2).rgb, .4);
    vec2 nx = texture2D(tN, q.zy*uS).xy*2.-1., nz = texture2D(tN, q.xy*uS).xy*2.-1.;
    float st = fbm(vec2(q.y*uSt + fbm(q.xz*uSt*.12)*2.5, 3.)); diffuseColor.rgb *= mix(vec3(dot(c, vec3(.33))), c, .75)*2.3*(.66 + st*.75); gN = vec3(nz.x*b.z, nx.y*b.x + nz.y*b.z, nx.x*b.x); gR = .95; }`,
  // 地面。2種類の砂地をむらに混ぜ、通りには車輪のわだちをつける
  ground: `{ vec2 p = vWP.xz; float dist = length(vWP - cameraPosition); float a = fbm(p*.055), b2 = fbm(p*.21 + 40.), st = uTown*smoothstep(7.5, 4.2, abs(vWP.x))*smoothstep(-52., -40., vWP.z);
    vec2 pr = mat2(.8,.6,-.6,.8)*p; float far = smoothstep(9., 45., dist); vec3 s = mix(texture2D(tC, p*.34).rgb, texture2D(tC, pr*.061).rgb, far*.75), d = mix(texture2D(tC2, pr*.42).rgb, texture2D(tC2, p*.07).rgb, far*.75);
    float wd = smoothstep(.47, .60, a*.6 + b2*.45)*(1. - st*.75); vec3 c = mix(s, d, wd); vec2 n = (mix(texture2D(tN, p*.34).xy, texture2D(tN2, pr*.42).xy, wd)*2. - 1.)*(1. - far*.8);
    float wob = (vn(vec2(p.y*.23, 1.)) - .5)*.7, rut = 0.; for (int i = 0; i < 3; i++) { float o = float(i)*1.15 - 1.4 + wob*(1. + float(i)*.4); vec2 k = (vec2(vWP.x - o) + vec2(.78, -.78))/.085; rut += exp(-k.x*k.x) + exp(-k.y*k.y); } rut *= st*(.35 + .65*vn(p*vec2(.4, .9)));
    float mac = .80 + a*.42 + (b2 - .5)*.22; diffuseColor.rgb *= mix(vec3(dot(c, vec3(.333))), c, .8)*2.05*mac*(1. - rut*.26); diffuseColor.rgb = mix(diffuseColor.rgb, uDust, st*.22);
    n.x += rut*sign(sin(vWP.x*18.))*.35; gN = vec3(n.x*.9, 0., -n.y*.9); gR = .96; }`,
  // 布と革。体の材質に使う
  cloth: `{ vec2 u = vUv*uS; vec3 c = texture2D(tC, u).rgb, n = texture2D(tN, u).xyz; float w = fbm(vUv*uS*.12 + 3.); diffuseColor.rgb *= (.18 + c.g*2.9)*(.80 + w*.42); gN = vec3((n.xy*2.-1.)*uB, 1.); gR = clamp(roughness*.6 + n.z*.45, .2, 1.); }`,
  // 顔。画像には肌の色に掛ける値が 0.8 倍で入っている
  face: `{ vec3 c = texture2D(tC, vUv).rgb, n = texture2D(tN, vUv).xyz; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.33))), diffuseColor.rgb, .82)*c*1.30; gN = vec3((n.xy*2.-1.)*uB, 1.); gR = n.z; }`,
  skin: `{ diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.33))), diffuseColor.rgb, .85)*vec3(.84, .76, .70); gN = vec3(0.); gR = roughness; }`,
  // 毛。帯の長い向き（u）に細い筋を入れる
  hair: `{ float s = vn(vec2(vUv.x*22., vUv.y*1500.)); diffuseColor.rgb *= .62 + s*.85; gN = vec3(0., (s - .5)*.9, 1.); gR = roughness + (s - .5)*.25 + .16; }`,
  glass: `{ float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); float edge = pow(1. - nv, 1.6), fill = smoothstep(.150, .146, vHt); vec3 c = diffuseColor.rgb; float back = pow(nv, 1.5)*(.55 + .45*sin(vWN.x*7. + vWN.z*3.)); diffuseColor.rgb = c*mix(.55, .22, fill)*(1. - edge*.7); gGlow = c*c*mix(3.6, 1.25, fill)*(.25 + back) + c*edge*.10; gN = vec3(0.); gR = .07; }`,
  plain: `{ gN = vec3(0.); gR = roughness; }`,
};
const SKIN = { face: 1, skin: 1 };       // 光が肌の中でにじむ種類（明暗の境目を赤くぼかす）
const WORLDN = { rock: 1, ground: 1 };   // 法線を世界の向きで足す種類

/** 材質に種類を割り当てる。c は画像の組の名前、s は 1m あたりの繰り返し、b は凹凸の強さ、dust は砂ぼこりの量 */
export function dress(m, kind = 'plain', o = {}) {
  const u = m.du = { tC: { value: tex((o.c || 'wood') + '_c', o.c !== 'paint' && o.c !== 'face') }, tN: { value: tex((o.c || 'wood') + '_n') }, uS: { value: o.s || 1 }, uB: { value: o.b ?? 1 }, uDst: { value: o.dust ?? 1 }, uSt: { value: o.st ?? 1 } };
  if (o.c2) { u.tC2 = { value: tex(o.c2 + '_c', true) }; u.tN2 = { value: tex(o.c2 + '_n') }; }
  m.defines = { STANDARD: '', USE_UV: '' }; m.kind = kind; m.dressArgs = [kind, o];
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, m.du);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vHt; uniform float uTime, uWind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
      #endif
      vHt = position.y; vWP = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn); }`);
    const w = WORLDN[kind]; if (SKIN[kind]) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', C.lights_physical_pars_fragment.replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += dotNL * directLight.color *').replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 wr = vec3(.24, .10, .07); vec3 irradiance = clamp((dot(geometryNormal, directLight.direction) + wr) / (1. + wr), 0., 1.) * directLight.color;'));
    if (kind === 'glass') sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (w ? 'uniform sampler2D tC2, tN2; uniform float uSt, uTown;' : '') + HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${KIND[kind]}\n${kind === 'ground' ? '' : DUST}${o.frag || ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', w ? 'normal = normalize(normal + mat3(viewMatrix) * gN * uB);' : kind === 'plain' || kind === 'glass' || kind === 'skin' ? '' : 'normal = bumpN(normal, -vViewPosition, vUv, gN.xy);');
  };
  m.customProgramCacheKey = () => kind + (o.key || '') + (o.vert ? 'v' : '');
  return m;
}
/** 仕上げずみの材質を複製する（three.js の clone は独自の計算を引き継がない） */
export function cloneMat(m) { const c = m.clone(); if (m.dressArgs) dress(c, ...m.dressArgs); else if (m.kind === 'hook') hook(c, m.sway); return c; }
/** 材質名からの割り当て表 */
const TABLE = [
  [/^Wall_/, 'paint', { c: 'paint', s: .42, b: .9 }], [/^Trim$/, 'paint', { c: 'paint', s: .5, b: .7, dust: .8 }], [/^Door$/, 'paint', { c: 'paint', s: .45, b: .8 }],
  [/^Roof$/, 'map', { c: 'wood', s: .55, b: 1.2, dust: .9 }], [/^(Wood|WoodDark|WoodPale|DeadWood)$/, 'map', { c: 'wood', s: .7, b: 1.1 }],
  [/^Glass_bottle/, 'glass', { dust: 0 }], [/^Iron$/, 'metal', { c: 'rust', s: .8, b: .8 }], [/^Tin$/, 'metal', { c: 'rust', s: 5, b: .25, dust: .3 }], [/^Steel$/, 'metal', { c: 'rust', s: 1.2, b: .2, dust: .25 }], [/^(Curtain|Rope)$/, 'cloth', { c: 'hessian', s: 3, b: .6, dust: .3 }], [/^Brass$/, 'metal', { c: 'rust', s: 2, b: .12, dust: .2 }],
  [/^RedRock$/, 'rock', { c: 'rock', c2: 'rock', s: .45, b: .9, st: 1.4 }], [/^Mesa$/, 'rock', { c: 'cliff', c2: 'rock', s: .045, b: 1.0, st: .21, dust: 0 }],
  [/^Face$/, 'face', { c: 'face', b: 1, dust: 0 }], [/^Skin$/, 'skin', { c: 'leather', s: 6, dust: .12 }], [/^Hair$/, 'hair', { dust: .12 }],
  [/^Shirt$/, 'cloth', { c: 'linen', s: 3.4, b: .7, dust: .35 }], [/^Pants$/, 'cloth', { c: 'denim', s: 3.2, b: .8, dust: .45 }], [/^Vest$/, 'cloth', { c: 'denim', s: 4, b: .7, dust: .3 }], [/^Coat$/, 'cloth', { c: 'hessian', s: 4.5, b: .5, dust: .4 }], [/^Poncho(Stripe)?$/, 'cloth', { c: 'hessian', s: 3, b: .9, dust: .35 }], [/^Bandana$/, 'cloth', { c: 'linen', s: 5, b: .6, dust: .25 }],
  [/^Boots$/, 'cloth', { c: 'leather', s: 3.2, b: .9, dust: .22 }], [/^Hat$/, 'cloth', { c: 'leather', s: 2.6, b: .35, dust: .7 }], [/^(Glove|GloveDark)$/, 'cloth', { c: 'leather', s: 6, b: .9, dust: .15 }], [/^(Sleeve|Cuff)$/, 'cloth', { c: 'hessian', s: 6, b: .7, dust: .3 }],
  [/^Canvas$/, 'cloth', { c: 'hessian', s: 1.6, b: .6 }], [/^Leather$/, 'cloth', { c: 'leather', s: 3, b: .7, dust: .3 }],
];
/** 画像つきの既製モデル用：質感はそのままに、空気遠近の共有値だけつなぐ。sway で風に揺らす */
export function hook(m, sway = 0) {
  m.kind = 'hook'; m.sway = sway; m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); if (sway) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { float ph = 0.;
    #ifdef USE_INSTANCING
      ph = instanceMatrix[3].x*.7 + instanceMatrix[3].z*.4;
    #endif
    transformed.x += (sin(uTime*1.9*uWind + ph) + .5*sin(uTime*4.3*uWind + ph*2.)) * position.y*position.y * .022 * uWind; }`); }; m.customProgramCacheKey = () => 'hook' + (sway ? 's' : ''); return m;
}
/** モデル全体の材質をまとめて仕上げる */
export function dressAll(root) {
  root.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (m.kind) continue; if (m.transmission) { m.transmission = 0; m.thickness = 0; m.roughness = Math.min(m.roughness, .12); }   // 透ける計算は重いので、つやのある濃いガラスにする
    if (m.map) { hook(m, /shrub|bush|grass|rooibos/.test(m.name) ? 1 : 0); m.envMapIntensity = .8; continue; } const r = TABLE.find(([k]) => k.test(m.name)), p = { ...(r ? r[2] : { dust: /Glass|Window|Lamp|Eye|Label|Ember|Skin/.test(m.name) ? 0 : .5 }) }; dress(m, r ? r[1] : 'plain', p); } });
}
