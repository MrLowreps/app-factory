// 人物の見た目と動き、一人称の銃
import * as THREE from 'three';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { play } from './audio.js';
import { cloneMat } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rig, Ragdoll, addFeet, spring, go } from './body.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), one = a => a[Math.floor(Math.random() * a.length)];
const COAT = ['acc_coat', 'acc_coat2', 'acc_coat_foreL', 'acc_coat_foreR'], FACES = ['gaunt', 'heavy', 'nose', 'square'];
export function randomLook(kind = 'bandit') {
  if (kind === 'civil') return { acc: ['acc_hair', one(['acc_mustache', 'acc_vest', 'acc_neck']), Math.random() < .5 ? 'hat_bowler' : ''], col: { Shirt: one(['#e8e0cc', '#a9c0c8', '#d8c9a0']), Pants: '#6a6256', Vest: '#7a6a50', Hat: '#8a7a60', Hair: one(['#8a5a30', '#c9a86a', '#6a6a6a']), Bandana: '#4c7a74' } };
  const st = one(['vest', 'coat', 'poncho', 'plain']); const acc = [one(['hat_cowboy', 'hat_cowboy', 'hat_cowboy', 'hat_sombrero', 'hat_bowler']), one(['acc_hair', 'acc_longhair', 'acc_hair']), one(['acc_mustache', 'acc_beard', 'acc_mask', 'acc_mask', 'acc_cigar'])];
  if (st === 'vest') acc.push('acc_vest', 'acc_neck'); if (st === 'coat') acc.push(...COAT); if (st === 'poncho') acc.push('acc_poncho'); if (st === 'plain') acc.push('acc_neck');
  return { acc, col: { Shirt: one(['#8c3b2e', '#4a5a44', '#6a5a78', '#b08a4a', '#3d4a58', '#8a8272']), Pants: one(['#4a4d5c', '#3a3430', '#6a5842']), Vest: one(['#3d2f28', '#2a2a2e', '#5a3a22']), Hat: one(['#5a4030', '#2c2623', '#8a6a44', '#a08a68']), Hair: one(['#2b1b12', '#6b3a1a', '#1a1614', '#8a7a68']), Bandana: one(['#a52a24', '#2a4a6a', '#1f1d1c', '#4a6a3a']), Coat: one(['#54412f', '#2e2a28', '#6a5a48']), Poncho: one(['#7a5a36', '#7a2f28', '#2f5650']), Skin: one(['#c98d65', '#b07850', '#d9a27a', '#8f5f3e']) } };
}
export const coat = COAT;
const POSE = {   // [肩x, 肩z, 肘x] を左右、脚、胴
  idle: { aR: [.06, -.13, -.22], aL: [.04, .13, -.22] }, ready: { aR: [.10, -.30, -.55], aL: [.0, .24, -.35], w: .16 }, aim: { aR: [-1.54, .10, -.03], aL: [.12, .22, -.3], w: .16, ty: .12 }, hip: { aR: [.35, -.22, -1.75], aL: [-.5, .10, -1.35], w: .2 },
  hands: { aR: [-2.7, -.25, -.35], aL: [-2.7, .25, -.35] }, ride: { aR: [-.55, -.05, -1.0], aL: [-.55, .05, -1.0], w: .2 }, laugh: { aR: [.1, -.35, -1.5], aL: [.1, .35, -1.5], w: .1 }, win: { aR: [-.7, -.1, -1.9], aL: [0, .2, -.3], w: .08 },
};
/** 顔つき。指定がなければ、見た目の設定から決まった顔にする（同じ悪党はいつも同じ顔） */
function faceOf(look) { let h = 7; for (const c of JSON.stringify(look.col || {}) + look.acc) h = (h * 31 + c.charCodeAt(0)) >>> 0; const f = {}; for (const k of FACES) { h = (h * 1103515245 + 12345) >>> 0; f[k] = (h >>> 8) % 1000 / 1000 * (k === 'heavy' ? .7 : .9); } if (f.gaunt > .5) f.heavy *= .2; return Object.assign(f, look.face); }
/** 描く回数を減らすため、いつも見えている体の部品を材質ごとに1つへまとめ、骨の一覧を全部の部品で共有する（モデルを読んだあと1回だけ）。
 *  表情で変形する部品（顔・まゆ・ひげ）、着せ替えの部品、手に持つ銃は、別々に動かすのでまとめない */
const PUFF = .014;
export function joinBody(model) {
  addFeet(model); fuse(model.getObjectByName('egun'), /^Gun/); model.updateMatrixWorld(true); const meshes = [], bones = [], invs = [], keys = [], own = new Map(), sets = new Map(), toModel = model.matrixWorld.clone().invert(); model.traverse(o => { if (o.isMesh) meshes.push(o); });
  // 服は腕と脚を開いた姿勢で作ってあり、骨との位置関係（inv）は部品ごとに違う。骨だけでなく inv も同じときだけ、同じ番号にする
  const bone = (b, inv) => { const k = b.uuid + inv.elements.map(v => Math.round(v * 1e4)); let i = keys.indexOf(k); if (i < 0) { i = keys.push(k) - 1; bones.push(b); invs.push(inv); } return i; };
  const convert = o => {   // 頂点をモデル全体の座標にし、骨の番号を共有の一覧に付け替える
    const g = o.geometry, n = g.attributes.position.count, c = new THREE.BufferGeometry(), I = new Uint8Array(n * 4), W = new Float32Array(n * 4), col = new Float32Array(n * 3).fill(1), uv = new Float32Array(n * 2);
    for (const k of ['position', 'normal']) c.setAttribute(k, g.attributes[k].clone()); c.applyMatrix4(toModel.clone().multiply(o.matrixWorld)); if (g.attributes.color) for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) col[i * 3 + e] = g.attributes.color.getComponent(i, e); if (g.attributes.uv) for (let i = 0; i < n; i++) { uv[i * 2] = g.attributes.uv.getX(i); uv[i * 2 + 1] = g.attributes.uv.getY(i); }
    const back = toModel.clone().multiply(o.matrixWorld).invert(), num = o.isSkinnedMesh ? o.skeleton.bones.map((b, i) => [b, o.skeleton.boneInverses[i].clone().multiply(o.bindMatrix).multiply(back)]) : null, rigid = num ? 0 : bone(o.parent, toModel.clone().multiply(o.parent.matrixWorld).invert()); for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) if (o.isSkinnedMesh) { const w = g.attributes.skinWeight.getComponent(i, e); if (w > 0) { I[i * 4 + e] = bone(...num[g.attributes.skinIndex.getComponent(i, e)]); W[i * 4 + e] = w; } } else if (!e) { I[i * 4] = rigid; W[i * 4] = 1; }
    c.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); c.setAttribute('color', new THREE.BufferAttribute(col, 3)); c.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); c.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); c.setIndex(g.index.clone()); return c;
  };
  for (const o of meshes) { let apart = !!o.morphTargetDictionary; for (let q = o; q && q !== model; q = q.parent) if (/^(acc_|hat_|egun|shirtfront)/.test(q.name)) apart = true; if (!apart) { const k = o.material.name; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); } else if (o.isSkinnedMesh) own.set(o, convert(o)); }
  // 三角形を減らしたので、体を曲げると下のシャツが上着から突き出す。上着を外へ少しふくらませる
  for (const [o, g] of own) if (/^acc_(vest|coat|poncho)/.test(o.name)) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * PUFF, p.getY(i) + n.getY(i) * PUFF, p.getZ(i) + n.getZ(i) * PUFF); }
  const made = []; for (const [name, l] of sets) { const m = (l.find(o => o.material.vertexColors) || l[0]).material, s = new THREE.SkinnedMesh(l.length > 1 ? mergeGeometries(l.map(convert)) : convert(l[0]), m); s.name = 'body_' + name; s.castShadow = s.receiveShadow = true; made.push(s); }
  const sk = new THREE.Skeleton(bones, invs); for (const l of sets.values()) for (const o of l) o.removeFromParent(); for (const s of made) { model.add(s); s.bind(sk, new THREE.Matrix4()); } for (const [o, g] of own) { o.geometry = g; o.bind(sk, new THREE.Matrix4()); }
}
/** node の下の、test に合う材質の部品を1つにまとめる。色の違いは頂点の色に移し、質感は最初の材質にそろえる。skip は別に動く部品 */
function fuse(node, test, skip = []) {
  node.updateWorldMatrix(true, true); const inv = node.matrixWorld.clone().invert(), l = []; node.traverse(o => { if (!o.isMesh || !test.test(o.material.name)) return; for (let q = o; q && q !== node; q = q.parent) if (skip.includes(q)) return; l.push(o); }); if (!l.length) return;
  const gs = l.map(o => { const g = o.geometry, n = g.attributes.position.count, c = new THREE.BufferGeometry(), f = new Float32Array(n * 3), q = g.attributes.color, m = o.material.color; for (const k of ['position', 'normal', 'uv']) c.setAttribute(k, g.attributes[k]?.clone() || new THREE.BufferAttribute(new Float32Array(n * 2), 2)); for (let i = 0; i < n; i++) { f[i * 3] = m.r * (q ? q.getX(i) : 1); f[i * 3 + 1] = m.g * (q ? q.getY(i) : 1); f[i * 3 + 2] = m.b * (q ? q.getZ(i) : 1); } c.setAttribute('color', new THREE.BufferAttribute(f, 3)); c.setIndex(g.index.clone()); return c.applyMatrix4(inv.clone().multiply(o.matrixWorld)); });
  const m = cloneMat(l[0].material); m.color.set('#fff'); m.vertexColors = true; l.forEach(o => { if (o === node) throw new Error('fuse'); o.removeFromParent(); }); const r = new THREE.Mesh(mergeGeometries(gs), m); r.name = node.name + '_fused'; node.add(r);
}
/** 影を落とさない小さな部品の材質（影の描画を減らす） */
const SMALL = /^(Brass|EyeWhite|Eye|Iris|Pupil|Cornea|HatBand|Gun|Ember|Cigar|Leather)/;
/** 人物の材質。同じ名前・同じ色は使い回す（作り直すと、敵が出るたびに描画の準備で引っかかる） */
const MATS = new Map(), BALL = new THREE.Sphere(V(0, 1, 0), 1.6);
function skinMat(m, c, o) { const k = [m.name, c || '', o.isSkinnedMesh ? 's' : '', o.morphTargetDictionary ? Object.keys(o.morphTargetDictionary).length : '', m.vertexColors ? 'c' : ''].join();   /* 骨つき・表情つきで材質を分ける。混ぜて使うと毎コマ準備がやり直しになる */ let r = MATS.get(k); if (!r) { r = cloneMat(m); if (c) r.color = new THREE.Color(c); MATS.set(k, r); } return r; }
export class Actor {
  constructor(world, look) {
    this.w = world; this.root = new THREE.Group(); const m = cloneRig(world.models.cowboy); this.morphs = []; const face = faceOf(look), acc = new Set(look.acc); if (acc.has('acc_vest')) acc.add('acc_vest2'); this.root.add(m); this.sk = null; m.traverse(o => { if (o.isSkinnedMesh) o.skeleton = this.sk ||= o.skeleton; }); this.j = {}; this.look = look;
    m.traverse(o => { this.j[o.name] ||= o; if (/^(acc_|hat_)/.test(o.name) && !/^(acc_|hat_)/.test(o.parent.name)) o.visible = acc.has(o.name); if (o.name === 'shirtfront' && acc.has('acc_poncho')) o.visible = false; if (o.isMesh) { if (o.morphTargetDictionary) { this.morphs.push(o); o.morphTargetInfluences = o.morphTargetInfluences.slice(); for (const k in face) if (k in o.morphTargetDictionary) o.morphTargetInfluences[o.morphTargetDictionary[k]] = face[k]; } const n = o.material.name; o.material = skinMat(o.material, look.col?.[n === 'Face' ? 'Skin' : n], o); o.castShadow = !SMALL.test(n) && o.name !== 'brows'; if (o.isSkinnedMesh) o.boundingSphere = BALL; o.frustumCulled = false; } });
    if (look.scale) m.scale.setScalar(look.scale); this.m = m; const hg = this.j.egun.clone(true); hg.position.set(-.211, .055, -.066); this.j.hips.add(hg); this.hg = hg; this.pose = 'idle'; this.t = R(0, 9); this.st = 'live'; this.crouch = 0; this.k = 9; this.rig = new Rig(this); this.bl = R(1, 4); this.ex = { frown: look.frown ?? .35, smirk: 0, jaw: 0 }; this.exc = { frown: .3, smirk: 0, jaw: 0 }; this.gz = [0, 0, 0]; world.dyn.add(this.root); this.update(.5);
  }
  headPos() { return this.j.head.getWorldPosition(V()).add(V(0, .12, 0)); }
  chest() { return this.j.torso.getWorldPosition(V()).add(V(0, .28, 0)); }
  muzzle() { return this.j.egun_muzzle.getWorldPosition(V()); }
  /** 遠くにしか立たない人物：見えないほど小さな部品を省く */
  distant() { for (const n of ['body_Iris', 'shirtfront_2', 'acc_vest2_1', 'hat_cowboy_3', 'hat_sombrero_3']) if (this.j[n]) this.j[n].visible = false; }
  /** 顔のアップでは影の粗さが目立つので、影を受けないようにする */
  receive(v) { this.m.traverse(o => { if (o.isMesh) o.receiveShadow = v; }); }
  set(p, k = 9) { this.pose = p; this.k = k; }
  shoot(target) { const p = this.muzzle(); this.rig.kick(); this.w.flash(p, .75); this.w.smoke(p, 6); if (target) this.w.tracer(p, target, '#ff9a6a'); play('enemyShot'); }
  /** 帽子を飛ばす */
  loseHat() { const h = this.look.acc.find(a => a?.startsWith('hat_')); if (this.hat || !h || !this.j[h]) return; const o = this.j[h]; this.w.dyn.attach(o); this.hat = { o, v: V(R(-1.4, 1.4), R(2.6, 4), R(-2.4, -.6)), w: V(R(-6, 6), R(-6, 6), R(-4, 4)) }; }
  hit(dir = 1) { this.hits = (this.hits || 0) + 1; if (this.hits === 2) this.loseHat(); this.bl = .16; this.rig.hit(dir); this.w.dustPuff(this.chest(), 5, .35); }
  die(kind = 'back') { this.st = 'dead'; this.dt = 0; this.kind = kind; this.rag = new Ragdoll(this, kind); this.w.dustPuff(this.chest(), 6, .4); this.loseHat(); }
  /** 体が地面に当たった：勢いに応じて砂ぼこりと音 */
  onFall(p, v, part) { const k = Math.min(1, v / 5); this.w.dustPuff(p, 3 + (k * 9 | 0), .35 + k * .5); if (part === 'h' || part === 's') { play('thud', .35 + k * .65); this.w.shake = Math.max(this.w.shake, k * .28); } }
  onStep(f, sp) { if (sp > .5 && Math.abs(f.p.y) < 1) this.w.dustPuff(new THREE.Vector3(f.p.x, this.root.position.y + .04, f.p.z), 2, .16 + sp * .03); }
  /** 表情：まばたき、視線、口。ex に入れた値へなめらかに近づく。talk の秒数だけ口を動かす */
  _face(dt) {
    const dead = this.st === 'dead', x = this.exc, e = 1 - Math.exp(-7 * dt); this.bl -= dt; if (this.bl < 0) this.bl = R(1.6, 5); const b = dead ? 1 : this.bl < .16 ? Math.sin(this.bl / .16 * Math.PI) : 0; this.talk = Math.max(0, (this.talk || 0) - dt);
    const w = { ...this.ex }; if (this.talk > 0) w.jaw = Math.max(0, Math.sin(this.t * 17) * .5 + Math.sin(this.t * 11.3) * .4) * .55; if (this.pose === 'laugh') { w.jaw = .75 + Math.sin(this.t * 22) * .25; w.smirk = 1; } if (this.pose === 'hands') { w.jaw = .5; w.frown = -.4; } if (dead) w.jaw = .45; for (const k in x) x[k] += (w[k] - x[k]) * (k === 'jaw' ? 1 - Math.exp(-22 * dt) : e);
    for (const o of this.morphs) { const d = o.morphTargetDictionary, i = o.morphTargetInfluences; if ('blink' in d) i[d.blink] = Math.max(b, this.squint || 0); for (const k in x) if (k in d) i[d[k]] = x[k]; }
    const g = this.gz; g[2] -= dt; if (g[2] < 0) { g[2] = R(.4, 2.2); g[0] = R(-.10, .10) * (this.stare ? .15 : 1); g[1] = R(-.05, .05) * (this.stare ? .15 : 1); } for (const k of ['eyeL', 'eyeR']) { const o = this.j[k]; if (o) { o.rotation.y += (g[0] - o.rotation.y) * (1 - Math.exp(-30 * dt)); o.rotation.x += (g[1] - this.j.head.rotation.x - o.rotation.x) * (1 - Math.exp(-30 * dt)); } }
  }
  update(dt) {
    this._face(dt); this.t += dt; const j = this.j;
    if (this.st === 'dead') { this.dt += dt; this.rag.update(dt); if (this.kind === 'train') { this.root.position.z += 0; } if (this.dt > (this.stay || 2.4)) this.gone = true; }
    else { const P = POSE[this.pose]; this.rig.update(dt, P, this.k); const g = this.gunOut ?? (this.pose === 'aim' || this.pose === 'hip' || this.pose === 'win'); j.egun.visible = g && this.pose !== 'hands'; this.hg.visible = !j.egun.visible && !this.noGun; }
    if (this.hat) { const h = this.hat; h.v.y -= 9 * dt; h.o.position.addScaledVector(h.v, dt); h.o.rotation.x += h.w.x * dt; h.o.rotation.z += h.w.z * dt; if (h.o.position.y < .05) { h.o.position.y = .05; if (h.v.y < -1.2) { h.v.set(h.v.x * .5, -h.v.y * .28, h.v.z * .5); h.w.multiplyScalar(.35); } else { const e = Math.exp(-14 * dt); h.v.set(h.v.x * e, 0, h.v.z * e); h.w.multiplyScalar(e); for (const k of ['x', 'z']) h.o.rotation[k] += (Math.round(h.o.rotation[k] / 6.2832) * 6.2832 - h.o.rotation[k]) * (1 - e); } } }
  }
  remove() { this.sk.dispose(); this.root.removeFromParent(); this.hat?.o.removeFromParent(); }
}
export class FPGun {
  constructor(world) { this.w = world; this.o = new THREE.Group(); const g = this.g = world.models.fpgun; this.skin(g); g.rotation.y = Math.PI; this.o.add(g); world.camera.add(this.o); this.cyl = g.getObjectByName('gun_cylinder'); this.ham = g.getObjectByName('gun_hammer'); this.mz = g.getObjectByName('gun_muzzle'); const move = [this.cyl, this.ham]; for (const o of move) fuse(o, /^Gun/); fuse(g, /^Gun/, move); fuse(g, /^Glove/); fuse(g, /^(Sleeve|Cuff)/); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = o.frustumCulled = false; }); this.up = 0; this.want = 0; this.us = spring(0, 15, .66); this.rs = spring(0, 10.5, .48); this.ang = 0; this.cylT = 0; this.q = new THREE.Quaternion(); this.aimP = null; this.t = 0; }
  skin(g) { g.traverse(o => { const c = { GunSteel: '#8d9299', GunGrip: '#6b3a1e' }[o.material?.name]; if (c) o.material.color.set(c); }); }
  show(v) { this.want = v ? 1 : 0; } snap(v) { this.want = this.up = this.us.x = v ? 1 : 0; this.us.v = 0; }
  aim(p) { this.aimP = p ? p.clone() : null; }
  click(n) { this.cylT += Math.PI / 3 / Math.max(3, n || 6); this.kick = .25; }
  muzzle() { return this.mz.getWorldPosition(V()); }
  fire(target, big = 1) { this.aim(target); this._pose(1); this.o.updateWorldMatrix(true, true); const p = this.muzzle(); this.w.flash(p, .34 * big); this.w.smoke(p, 7, { s0: .03, s1: .3, k: .35, a: .26 }); this.w.tracer(p, target); this.rs.x = .55 * big; this.rs.v = 9 * big; this.cylT += Math.PI / 3; this.w.shake = Math.max(this.w.shake, .5 * big); this.hot = .9; play('shot'); }
  _pose(e) { const q = new THREE.Quaternion(); if (this.aimP) { const c = this.w.camera; c.updateMatrixWorld(); const l = c.worldToLocal(this.aimP.clone()).sub(V(.245, -.15, -.5)); if (l.z < 0) { const d = l.normalize(); q.setFromUnitVectors(V(0, 0, -1), d); } } this.q.slerp(q, e); }
  update(dt) { if (this.hot > 0) { this.hot -= dt; if (this.up > .6 && Math.random() < dt * 20) this.w.part(this.muzzle(), V(R(-.03, .03), R(.12, .28), R(-.03, .03)), { life: R(.6, 1.1), s0: .012, s1: R(.05, .11), color: '#e8e2d8', a: .20 * Math.min(1, this.hot * 1.5) }); } this.t += dt; this.up = go(this.us, this.want, dt, this.want ? 17 : 8, this.want ? .62 : 1); go(this.rs, 0, dt); this.kick = (this.kick || 0) * Math.exp(-16 * dt); this._pose(1 - Math.exp(-14 * dt)); const u = 1 - this.up, r = this.rs.x; const z = .49 / Math.tan(this.w.camera.fov * Math.PI / 360); const a = Math.min(1, this.w.camera.aspect / 1.1); this.o.position.set((.245 + u * .06) * a, -.2 - u * .42 + r * .035 + Math.sin(this.t * 1.6) * .0025, -.52 * z + r * .075); this.o.quaternion.copy(this.q); this.o.rotateX(r * .42 - u * 1.1 + this.kick * .04); this.o.visible = this.up > .02; this.cyl.rotation.z += (this.cylT - this.cyl.rotation.z) * (1 - Math.exp(-20 * dt)); this.ham.rotation.x = -(this.kick * 1.4) + r * .2; }
}
