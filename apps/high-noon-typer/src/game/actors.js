// 人物の見た目と動き、一人称の銃
import * as THREE from 'three';
import { GUNS, save } from './store.js';
import { play } from './audio.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), one = a => a[Math.floor(Math.random() * a.length)];
const COAT = ['acc_coat', 'acc_coat_upperL', 'acc_coat_upperR', 'acc_coat_foreL', 'acc_coat_foreR'];
export function randomLook(kind = 'bandit') {
  if (kind === 'civil') return { acc: ['acc_hair', one(['acc_mustache', 'acc_vest', 'acc_neck']), Math.random() < .5 ? 'hat_bowler' : ''], col: { Shirt: one(['#e8e0cc', '#a9c0c8', '#d8c9a0']), Pants: '#6a6256', Vest: '#7a6a50', Hat: '#8a7a60', Hair: one(['#8a5a30', '#c9a86a', '#6a6a6a']), Bandana: '#4c7a74' } };
  const st = one(['vest', 'coat', 'poncho', 'plain']); const acc = [one(['hat_cowboy', 'hat_cowboy', 'hat_cowboy', 'hat_sombrero', 'hat_bowler']), one(['acc_hair', 'acc_longhair', 'acc_hair']), one(['acc_mustache', 'acc_beard', 'acc_mask', 'acc_mask', 'acc_cigar'])];
  if (st === 'vest') acc.push('acc_vest', 'acc_neck'); if (st === 'coat') acc.push(...COAT); if (st === 'poncho') acc.push('acc_poncho'); if (st === 'plain') acc.push('acc_neck');
  return { acc, col: { Shirt: one(['#8c3b2e', '#4a5a44', '#6a5a78', '#b08a4a', '#3d4a58', '#8a8272']), Pants: one(['#4a4d5c', '#3a3430', '#6a5842']), Vest: one(['#3d2f28', '#2a2a2e', '#5a3a22']), Hat: one(['#5a4030', '#2c2623', '#8a6a44', '#a08a68']), Hair: one(['#2b1b12', '#6b3a1a', '#1a1614', '#8a7a68']), Bandana: one(['#a52a24', '#2a4a6a', '#1f1d1c', '#4a6a3a']), Coat: one(['#54412f', '#2e2a28', '#6a5a48']), Poncho: one(['#7a5a36', '#7a2f28', '#2f5650']), Skin: one(['#c98d65', '#b07850', '#d9a27a', '#8f5f3e']) } };
}
export const coat = COAT;
const POSE = {   // [肩x, 肩z, 肘x] を左右、脚、胴
  idle: { aR: [.06, -.13, -.22], aL: [.04, .13, -.22] }, ready: { aR: [.10, -.30, -.55], aL: [.0, .24, -.35], w: .16 }, aim: { aR: [-1.54, .10, -.03], aL: [.12, .22, -.3], w: .16, ty: .12 }, hip: { aR: [.35, -.22, -1.75], aL: [-.5, .10, -1.35], w: .2 },
  hands: { aR: [-2.7, -.25, -.35], aL: [-2.7, .25, -.35] }, ride: { aR: [-1.5, .1, 0], aL: [-.4, .2, -1], w: .2 }, laugh: { aR: [.1, -.35, -1.5], aL: [.1, .35, -1.5], w: .1 }, win: { aR: [-.7, -.1, -1.9], aL: [0, .2, -.3], w: .08 },
};
export class Actor {
  constructor(world, look) {
    this.w = world; this.root = new THREE.Group(); const m = world.models.cowboy.clone(true); this.root.add(m); this.j = {}; this.look = look; const mats = {}; this.mats = mats;
    m.traverse(o => { this.j[o.name] ||= o; if (/^(acc_|hat_)/.test(o.name) && !/^(acc_|hat_)/.test(o.parent.name)) o.visible = look.acc.includes(o.name); if (o.isMesh) { const n = o.material.name; mats[n] ||= Object.assign(o.material.clone(), look.col?.[n] ? { color: new THREE.Color(look.col[n]) } : {}); o.material = mats[n]; o.frustumCulled = false; } });
    if (look.scale) m.scale.setScalar(look.scale); this.m = m; const hg = this.j.egun.clone(true); hg.position.set(-.208, -.03, -.005); this.j.hips.add(hg); this.hg = hg; this.pose = 'idle'; this.cur = { aR: [0, 0, 0], aL: [0, 0, 0], w: .03, ty: 0 }; this.t = R(0, 9); this.st = 'live'; this.walk = 0; this.recoil = 0; this.k = 9; world.dyn.add(this.root); this.update(.5);
  }
  headPos() { return this.j.head.getWorldPosition(V()).add(V(0, .12, 0)); }
  chest() { return this.j.torso.getWorldPosition(V()).add(V(0, .28, 0)); }
  muzzle() { return this.j.egun_muzzle.getWorldPosition(V()); }
  /** 顔のアップでは影の粗さが目立つので、影を受けないようにする */
  receive(v) { this.m.traverse(o => { if (o.isMesh) o.receiveShadow = v; }); }
  set(p, k = 9) { this.pose = p; this.k = k; }
  shoot(target) { this.recoil = 1; const p = this.muzzle(); this.w.flash(p, .75); this.w.smoke(p, 6); if (target) this.w.tracer(p, target, '#ff9a6a'); play('enemyShot'); }
  hit(dir = 1) { this.stag = 1; this.stagD = dir; this.w.dustPuff(this.chest(), 5, .35); }
  die(kind = 'back') { this.st = 'dead'; this.dt = 0; this.kind = kind; this.y0 = this.root.position.y; this.spin = R(-.5, .5); this.w.dustPuff(this.chest(), 6, .4); const h = this.look.acc.find(a => a?.startsWith('hat_')); if (h && this.j[h]) { const o = this.j[h]; this.w.dyn.attach(o); this.hat = { o, v: V(R(-1.4, 1.4), R(2.6, 4), R(-2.4, -.6)), w: V(R(-6, 6), R(-6, 6), R(-4, 4)) }; } }
  update(dt) {
    this.t += dt; const P = POSE[this.pose], c = this.cur, e = 1 - Math.exp(-this.k * dt), j = this.j; for (const a of ['aR', 'aL']) for (let i = 0; i < 3; i++) c[a][i] += (P[a][i] - c[a][i]) * e; c.w += ((P.w || .03) - c.w) * e; c.ty += ((P.ty || 0) - c.ty) * e;
    const br = Math.sin(this.t * 1.7) * .02, wk = Math.sin(this.t * 9) * this.walk, sh = this.pose === 'hands' ? Math.sin(this.t * 30) * .03 : this.pose === 'laugh' ? Math.sin(this.t * 22) * .05 : 0; this.recoil *= Math.exp(-9 * dt); this.stag = (this.stag || 0) * Math.exp(-4 * dt); const s = this.stag;
    const aim = this.pose === 'aim' || this.pose === 'ride'; j.armR.rotation.set(c.aR[0] - this.recoil * .5 + (aim ? br * .4 : br) - s * .5 + (aim ? 0 : wk * .4), 0, c.aR[1] - s * .6); j.foreR.rotation.x = c.aR[2] - this.recoil * .25; j.armL.rotation.set(c.aL[0] + br - s * .3 - wk * .4 + sh, 0, c.aL[1] + s * .8); j.foreL.rotation.x = c.aL[2] + sh;
    j.legL.rotation.set(-wk * .6 - s * .25, 0, c.w); j.legR.rotation.set(wk * .6, 0, -c.w); j.shinL.rotation.x = Math.max(0, wk) * .8 + s * .5; j.shinR.rotation.x = Math.max(0, -wk) * .8; j.torso.rotation.set(-.02 + br * .5 - s * .45 + (this.pose === 'laugh' ? -.12 + sh : 0), c.ty + s * .4 * (this.stagD || 1), 0); j.head.rotation.set(-c.w * .4 + s * .35 + (this.pose === 'laugh' ? -.2 : 0), -c.ty * .9, 0); j.hips.position.y = .96 - Math.abs(wk) * .03 - c.w * .06 + br * .1;
    const drawn = this.gunOut ?? (aim || this.pose === 'hip' || this.pose === 'win'); j.egun.visible = drawn && this.pose !== 'hands'; this.hg.visible = !j.egun.visible && !this.noGun;
    if (this.st === 'dead') { const o = this.dt; this.dt += dt; const k = Math.min(1, this.dt / .75), q = k * k * (3 - 2 * k); if (this.kind === 'fall') { this.m.rotation.x = q * 1.5; const u = Math.min(1, this.dt / 1.15); this.m.position.set(0, 0, u * 1.9 * (this.out || 1)); this.root.position.y = Math.max(.15, this.y0 - 7.5 * Math.max(0, this.dt - .22) ** 2); if (this.root.position.y <= .15 && !this.th) { this.th = 1; this.w.dustPuff(this.root.localToWorld(V(0, .1, 2)), 16); } } else if (this.kind === 'train') { this.m.rotation.x = -q * 1.3; this.root.position.x += dt * 2.4 * -1; this.root.position.z += dt * this.w.speed * .7; this.root.position.y = this.y0 + 1.6 * this.dt - 6 * this.dt ** 2; } else { this.m.rotation.set(-q * 1.5, this.spin * q, 0); this.m.position.y = q * .13; j.shinL.rotation.x += .7 * Math.sin(k * 3); j.armL.rotation.z += q * 1.0; j.armR.rotation.z -= q * .8; if (o < .7 && this.dt >= .7) this.w.dustPuff(this.root.localToWorld(V(0, .1, -1)), 12); }
      if (this.hat) { const h = this.hat; h.v.y -= 9 * dt; h.o.position.addScaledVector(h.v, dt); h.o.rotation.x += h.w.x * dt; h.o.rotation.z += h.w.z * dt; if (h.o.position.y < .05) { h.o.position.y = .05; h.v.set(0, 0, 0); h.w.set(0, 0, 0); h.o.rotation.x = 0; h.o.rotation.z = 0; } } if (this.dt > (this.stay || 2.4)) this.gone = true; }
  }
  remove() { this.root.removeFromParent(); this.hat?.o.removeFromParent(); for (const m of Object.values(this.mats)) m.dispose(); }
}
export class FPGun {
  constructor(world) { this.w = world; this.o = new THREE.Group(); const g = this.g = world.models.fpgun.clone(true); g.rotation.y = Math.PI; this.o.add(g); world.camera.add(this.o); this.cyl = g.getObjectByName('gun_cylinder'); this.ham = g.getObjectByName('gun_hammer'); this.mz = g.getObjectByName('gun_muzzle'); this.mats = {}; g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.material = this.mats[o.material.name] ||= o.material.clone(); } }); this.up = 0; this.want = 0; this.rec = 0; this.ang = 0; this.cylT = 0; this.q = new THREE.Quaternion(); this.aimP = null; this.skin(); this.t = 0; }
  skin() { const s = GUNS.find(g => g.id === save.gun) || GUNS[0]; this.s = s; this.mats.GunSteel.color.set(s.steel); this.mats.GunGrip.color.set(s.grip); }
  show(v) { this.want = v ? 1 : 0; } snap(v) { this.want = this.up = v ? 1 : 0; }
  aim(p) { this.aimP = p ? p.clone() : null; }
  click(n) { this.cylT += Math.PI / 3 / Math.max(3, n || 6); this.kick = .25; }
  muzzle() { return this.mz.getWorldPosition(V()); }
  fire(target, big = 1) { this.aim(target); this._pose(1); this.o.updateWorldMatrix(true, true); const p = this.muzzle(); const gold = this.s.id === 'gold'; this.w.flash(p, .34 * big, gold ? '#ffd040' : '#ffffff'); this.w.smoke(p, 7, { s0: .03, s1: .3, k: .35, a: .26 }); this.w.tracer(p, target, gold ? '#ffcf3a' : '#ffe2a0'); if (gold) this.w.sparks(target, 12, '#ffd040'); this.rec = big; this.cylT += Math.PI / 3; this.w.shake = Math.max(this.w.shake, .5 * big); play('shot', this.s.pitch); }
  _pose(e) { const q = new THREE.Quaternion(); if (this.aimP) { const c = this.w.camera; c.updateMatrixWorld(); const l = c.worldToLocal(this.aimP.clone()).sub(V(.245, -.15, -.5)); if (l.z < 0) { const d = l.normalize(); q.setFromUnitVectors(V(0, 0, -1), d); } } this.q.slerp(q, e); }
  update(dt) { this.t += dt; this.up += (this.want - this.up) * (1 - Math.exp(-(this.want ? 22 : 8) * dt)); this.rec *= Math.exp(-8 * dt); this.kick = (this.kick || 0) * Math.exp(-16 * dt); this._pose(1 - Math.exp(-14 * dt)); const u = 1 - this.up, r = this.rec; const z = .49 / Math.tan(this.w.camera.fov * Math.PI / 360); this.o.position.set(.245 + u * .06, -.215 - u * .42 + r * .035 + Math.sin(this.t * 1.6) * .0025, -.52 * z + r * .075); this.o.quaternion.copy(this.q); this.o.rotateX(r * .42 - u * 1.1 + this.kick * .04); this.o.visible = this.up > .02; this.cyl.rotation.z += (this.cylT - this.cyl.rotation.z) * (1 - Math.exp(-20 * dt)); this.ham.rotation.x = -(this.kick * 1.4) + r * .2; }
}
