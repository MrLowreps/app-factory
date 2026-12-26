// PC版の写しに、ひざから崩れるときの股関節の曲がりの限り（limits の hip）、うつぶせの胸の厚み、腕の表裏が急に入れ替わらない arm を足したもの。体の重さ：ばねで遅れて動く関節、地面に固定した足と踏み直し、撃たれて崩れ落ちる体（物理計算）
// 骨は全部まっすぐ上向き・回転なし。ひざは shin.rotation.x が正、ひじは fore.rotation.x が負に曲がる。
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), cl = (v, a, b) => Math.min(b, Math.max(a, v)), sm = x => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const TH = .423, SH = .455, ANK = .086, HIP = [.099, .002, .006], X = V(1, 0, 0), Y = V(0, 1, 0), DN = V(0, -1, 0);   // 太もも、すね、足首の高さ、腰から股関節まで（m）
/** ばね。w = 速さ、z = 収まりやすさ（1より小さいと少し行き過ぎてから戻る）。大きな時間刻みでも暴れない解き方 */
export const spring = (x, w, z = .8) => ({ x, v: 0, w, z });
export function go(s, to, dt, w = s.w, z = s.z) { s.v = (s.v + w * w * dt * (to - s.x)) / (1 + 2 * z * w * dt + w * w * dt * dt); s.x += s.v * dt; return s.x; }

/** すねと足首で別々に動くよう、ブーツに足首の骨を足す（モデルを読んだあと1回だけ） */
export function addFeet(model) {
  model.updateMatrixWorld(true);
  for (const s of ['L', 'R']) {
    const shin = model.getObjectByName('shin' + s), boot = model.getObjectByName('boot' + s); if (!shin || !boot || model.getObjectByName('foot' + s)) continue;
    const foot = new THREE.Bone(); foot.name = 'foot' + s; foot.position.set(0, -SH, -.005); shin.add(foot); foot.updateMatrixWorld(true); const list = []; boot.traverse(o => { if (o.isMesh) list.push(o); }); const sk = new THREE.Skeleton([shin, foot]);
    for (const o of list) {
      const g = o.geometry.clone().applyMatrix4(shin.matrixWorld.clone().invert().multiply(o.matrixWorld)), p = g.attributes.position, I = new Uint8Array(p.count * 4), W = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) { const k = sm((-.385 - p.getY(i)) / .075); I[i * 4 + 1] = 1; W[i * 4] = 1 - k; W[i * 4 + 1] = k; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); const m = new THREE.SkinnedMesh(g, o.material); m.name = o.name + '_sk'; m.castShadow = m.receiveShadow = true; shin.add(m); m.bind(sk, shin.matrixWorld); o.removeFromParent();
    }
    boot.removeFromParent();
  }
}

/** 立つ・歩く・こらえる。足は世界の1点に置いたまま、離れすぎたら踏み直す */
export class Rig {
  constructor(a) {
    this.a = a; const s = this.s = { hx: spring(0, 8, .85), hy: spring(.94, 13, .6), hz: spring(0, 8, .8), px: spring(0, 8, .62), rz: spring(0, 7, .75), ty: spring(0, 7.5, .7), kx: spring(0, 12, .55), ky: spring(0, 10, .7), ox: spring(0, 5, .8), oz: spring(0, 5, .8), cr: spring(0, 6.5, .72), w: spring(.03, 6, .9), yw: spring(0, 9, .8) };
    this.r = [0, 1, 2].map(i => spring(0, 9, [.62, .8, .55][i])); this.l = [0, 1, 2].map(i => spring(0, 9, [.62, .8, .55][i])); this.vel = V(); this.acc = V(); this.last = null; this.side = Math.random() < .5 ? 1 : -1; this.sT = 1 + Math.random() * 3; this.pain = 0; this.land = 0; this.feet = [1, -1].map(k => ({ k, p: V(), f: V(), to: V(), t: 1, d: .4, h: 0, yaw: 0, pit: 0 })); s.cr.x = a.crouch || 0;
  }
  /** 足を今の立ち位置へ置き直す（出てきたとき、瞬間移動したとき） */
  plant() { const r = this.a.root; for (const f of this.feet) { this.home(f, 0); f.p.copy(f.to); f.t = 1; f.h = 0; f.yaw = r.rotation.y; } this.last = r.position.clone(); this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); }
  home(f, lead) {
    const a = this.a, r = a.root, k = a.m.scale.x, s = this.s, aim = a.pose === 'aim' || a.pose === 'hip', st = Math.hypot(this.vel.x, this.vel.z) > .35 ? 0 : aim ? f.k * .13 : a.pose === 'ready' ? f.k * .05 : f.k * -.03;
    f.to.set((f.k * (.098 + s.w.x * .62 + s.cr.x * .07) + s.ox.x) * k, 0, (st + s.oz.x + (s.cr.x > .3 ? f.k * .16 : 0)) * k).applyAxisAngle(Y, r.rotation.y).addScaledVector(this.vel, lead).add(r.position); f.to.y = 0; return f.to;
  }
  hit(dir = 1, k = 1) { const s = this.s; s.px.v -= 4.2 * k; s.ty.v += 5.5 * dir * k; s.rz.v += 1.4 * dir * k; s.oz.v -= 2.5 * k; s.ox.v -= .5 * dir * k; s.hz.v -= 1.0 * k; s.hy.v -= .75 * k; s.kx.v += 7 * k; s.ky.v -= 4 * dir * k; this.r[0].v -= 4 * k; this.r[1].v -= 4.5 * k; this.l[0].v -= 7 * k; this.l[1].v += 6 * k; this.l[2].v -= 5 * k; this.pain = 1.15; }
  kick() { const s = this.s; this.r[0].v -= 4.2; this.r[2].v -= 4.6; s.px.v -= 1.3; s.ty.v -= 1.5; s.hz.v -= .35; s.kx.v += 1.4; s.hy.v -= .25; }
  update(dt, P, k) {
    const a = this.a, r = a.root; if (!this.last || this.last.distanceTo(r.position) > 1.3) this.plant();
    if (dt > 0) { const v = r.position.clone().sub(this.last).divideScalar(dt); v.y = 0; const e = 1 - Math.exp(-14 * dt), o = this.vel.clone(); this.vel.lerp(v, e); this.acc.lerp(this.vel.clone().sub(o).divideScalar(dt), .3).clampLength(0, 14); this.last.copy(r.position); }
    const n = Math.max(1, Math.ceil(dt / .017)); for (let i = 0; i < n; i++) this.sub(dt / n, P, k); this.write();
  }
  sub(h, P, k) {
    const a = this.a, s = this.s, ry = a.root.rotation.y, sc = a.m.scale.x, sp = Math.hypot(this.vel.x, this.vel.z), lv = this.vel.clone().applyAxisAngle(Y, -ry), la = this.acc.clone().applyAxisAngle(Y, -ry), W = k * 1.3, aim = a.pose === 'aim', calm = sp < .3 && this.pain <= 0;
    this.pain = Math.max(0, this.pain - h); this.sT -= h; if (this.sT < 0) { this.sT = 2.4 + Math.random() * 3.6; this.side *= -1; } const pa = sm(this.pain / .7), wound = Math.min(3, a.hits || 0);
    go(s.cr, a.crouch || 0, h); go(s.w, P.w || .03, h); go(s.ox, 0, h); go(s.oz, 0, h);
    // 足：大きくずれた方から1歩ずつ
    const L = this.feet, busy = L.filter(f => f.t < 1).length; let pick = null, worst = sp > .3 ? .13 + sp * .035 : .075; if (busy < (sp > 2.6 ? 2 : 1)) for (const f of L) if (f.t >= 1) { this.home(f, sp > .3 ? .12 : 0); const e = f.to.distanceTo(V(f.p.x, 0, f.p.z)) / sc; if (e > worst) { worst = e; pick = f; } }
    if (pick) { pick.t = 0; pick.f.copy(pick.p); pick.y0 = pick.yaw; pick.d = sp > .3 ? cl(.46 - sp * .055, .21, .46) : this.pain > 0 ? .20 : .34; }
    for (const f of L) if (f.t < 1) { f.t = Math.min(1, f.t + h / f.d); this.home(f, sp > .3 ? f.d * (1 - f.t) + .16 : 0); const u = f.t, q = sm(u); f.p.lerpVectors(f.f, f.to, q); f.h = Math.sin(Math.PI * u ** .85) * (.045 + Math.min(.13, sp * .035)); f.yaw = f.y0 + (ry - f.k * -.12 - f.y0) * q; f.pit = sp > .3 ? (u < .5 ? Math.sin(u * 2 * Math.PI) * .45 : -Math.sin((u - .5) * 2 * Math.PI) * .28) : Math.sin(u * Math.PI) * .12; if (f.t >= 1) { f.h = f.pit = 0; const g = .32 + sp * .16; s.hy.v -= g; s.px.v += g * .7; s.kx.v += g * .5; this.land = g; a.onStep?.(f, sp); } }
    // 腰：体重の乗った足の上へ
    const f2 = L.map(f => V(f.p.x, 0, f.p.z).sub(V(a.root.position.x, 0, a.root.position.z)).applyAxisAngle(Y, -ry).divideScalar(sc)), [A, B] = f2, sw = L[0].t < 1 ? -1 : L[1].t < 1 ? 1 : 0, wL = sw ? .5 + sw * -.30 * -1 * (sp > 2.6 ? .4 : 1) : .5 + (calm ? this.side * (a.pose === 'idle' ? .30 : .13) : 0);
    const mx = A.x * wL + B.x * (1 - wL), mz = A.z * wL + B.z * (1 - wL); go(s.hx, mx * .92, h, sw ? 11 : 4.2); go(s.hz, cl(mz * (sp > .3 ? .55 : .95) + lv.z * .02 - la.z * .004 + pa * .02, -.4, .4), h);
    let top = 9; L.forEach((f, i) => { if (f.t < 1 && sp < 2.6) return; const d = Math.hypot(f2[i].x - f.k * HIP[0] - s.hx.x, f2[i].z - s.hz.x); top = Math.min(top, Math.sqrt(Math.max(.09, (TH + SH) ** 2 - d * d)) + ANK); }); if (top > 8) top = .94; top = Math.max(top, .86);
    this.t = (this.t || 0) + h; const br = Math.sin(a.t * 1.75), tr = a.pose === 'hands' ? Math.sin(a.t * 31) : 0, lau = a.pose === 'laugh' ? 1 : 0, lx = lau * Math.max(0, Math.sin(a.t * 19)) * (.6 + .4 * Math.sin(a.t * 3.1));
    go(s.hy, Math.min(.956, top - .005) - s.cr.x * .43 - s.w.x * .02 - pa * .055 - lx * .012 + br * .002, h); if (s.hy.x > top - .002) { s.hy.x = top - .002; s.hy.v = Math.min(0, s.hy.v); }
    const run = cl(sp * .045, 0, .24); go(s.rz, (sw ? -sw * .05 : calm ? -this.side * .045 : 0) - la.x * .006, h); go(s.yw, cl((B.z - A.z) * .55, -.4, .4) * (aim ? .5 : 1), h);
    go(s.px, -.015 + run + s.cr.x * .55 + pa * .30 + wound * .022 - la.z * .014 + br * .010 - lau * .13 + lx * .07 + (aim ? -.03 : a.sit ? .16 + Math.sin(a.t * 13) * .05 : 0), h); go(s.ty, (P.ty || 0) - s.yw.x * 1.5, h);
    go(s.kx, -(s.px.x * .85) + (a.pose === 'ready' ? .05 : aim ? .03 : 0) + pa * .22 - lau * .20, h); go(s.ky, -(s.ty.x + s.yw.x) * .9, h);
    // 腕：狙うときは胴の傾きを打ち消し、それ以外は体に遅れてぶら下がる
    const g = cl((A.z - B.z) * (sp > .3 ? 1.15 : 0), -.8, .8), hang = aim || a.pose === 'hands' || a.pose === 'ride' ? 1 : .55, lean = s.px.x * hang, T = pa > .02 && !aim ? [P.aL[0] + (.02 - P.aL[0]) * pa, P.aL[1] + (.10 - P.aL[1]) * pa, P.aL[2] + (-1.62 - P.aL[2]) * pa] : P.aL;
    const rb = sp > 1.6 ? -.5 : 0; go(this.r[0], P.aR[0] - lean + (aim ? br * .008 : g + la.z * .012 + br * .012), h, W); go(this.r[1], P.aR[1] - s.rz.x * .6, h, W); go(this.r[2], P.aR[2] + (aim ? 0 : rb - Math.max(0, -g) * .5), h, W * .85); go(this.l[0], T[0] - lean - g + la.z * .012 + tr * .03 + lx * .06, h, W); go(this.l[1], T[1] - s.rz.x * .6, h, W); go(this.l[2], T[2] + rb - Math.max(0, g) * .5 + tr * .03, h, W * .85); if (tr) this.r[0].x += tr * .004;
    for (const q of [this.r[2], this.l[2]]) if (q.x > -.02) { q.x = -.02; q.v = Math.min(0, q.v); }
  }
  write() {
    const a = this.a, j = a.j, s = this.s, r = this.r, l = this.l; j.hips.position.set(s.hx.x, a.sit ? .96 : s.hy.x, s.hz.x); j.hips.rotation.set(s.px.x * .28, s.yw.x, s.rz.x); j.torso.rotation.set(s.px.x * .72, s.ty.x, -s.rz.x * 1.35, 'YXZ'); j.head.rotation.set(s.kx.x, s.ky.x, s.rz.x * .4); j.armR.rotation.set(r[0].x, 0, r[1].x); j.foreR.rotation.x = r[2].x; j.armL.rotation.set(l[0].x, -1.0 * sm(this.pain / .7) * (a.pose === 'aim' ? 0 : 1), l[1].x); j.foreL.rotation.x = l[2].x;
    if (a.sit) { for (const [q, k] of [['L', 1], ['R', -1]]) { j['leg' + q].rotation.set(-1.0, 0, k * .42); j['shin' + q].rotation.x = 1.05; j['foot' + q]?.rotation.set(-.15, 0, 0); } return; }
    const R = j.hips.quaternion, Ri = R.clone().invert(), ry = a.root.rotation.y, sc = a.m.scale.x; for (const f of this.feet) {
      const n = f.k > 0 ? 'L' : 'R', F = V(f.p.x - a.root.position.x, 0, f.p.z - a.root.position.z).applyAxisAngle(Y, -ry).divideScalar(sc); F.y = ANK + f.h; if (f.pit > 0) F.y += f.pit * .10; const d = F.sub(V(f.k * HIP[0], HIP[1], HIP[2]).applyQuaternion(R).add(j.hips.position)).applyQuaternion(Ri), D = cl(d.length(), .22, TH + SH - .0015), bend = Math.PI - Math.acos(cl((TH * TH + SH * SH - D * D) / (2 * TH * SH), -1, 1)), al = Math.atan2(SH * Math.sin(bend), TH + SH * Math.cos(bend)), yaw = f.yaw - ry + f.k * .10;
      j['leg' + n].quaternion.setFromUnitVectors(DN, d.normalize()).multiply(Q().setFromAxisAngle(Y, yaw - s.yw.x + f.k * bend * .10)).multiply(Q().setFromAxisAngle(X, -al)); j['shin' + n].rotation.set(bend, 0, 0); const ft = j['foot' + n]; if (ft) ft.quaternion.copy(R).multiply(j['leg' + n].quaternion).multiply(j['shin' + n].quaternion).invert().multiply(Q().setFromAxisAngle(Y, yaw)).multiply(Q().setFromAxisAngle(X, f.pit));
    }
  }
}

// ---- 倒れる体：関節を点、骨を長さの決まった棒として、重力と床で動かす ----
const NM = ['hL', 'hR', 'sL', 'sR', 'hd', 'eL', 'eR', 'wL', 'wR', 'kL', 'kR', 'aL', 'aR'], RAD = { hL: .115, hR: .115, sL: .105, sR: .105, hd: .115, eL: .05, eR: .05, wL: .045, wR: .045, kL: .065, kR: .065, aL: .062, aR: .062 }, MASS = { hL: 6, hR: 6, sL: 7, sR: 7, hd: 3, eL: 1, eR: 1, wL: .8, wR: .8, kL: 2.4, kR: 2.4, aL: 1.6, aR: 1.6 };
export class Ragdoll {
  /** kind: back のけぞる / knees ひざから崩れる / fall 屋根から落ちる / train 列車から落ちる */
  constructor(a, kind) {
    this.a = a; this.kind = kind; this.t = 0; this.acc = 0; const j = a.j, k = this.k = a.m.scale.x; a.m.updateWorldMatrix(true, true); const P = this.P = {}, at = (o, x, y, z) => o.localToWorld(V(x, y, z)); this.y0 = a.root.position.y; this.fw = V(0, 0, 1).applyAxisAngle(Y, a.root.rotation.y); this.rt = V(1, 0, 0).applyAxisAngle(Y, a.root.rotation.y); this.o0 = a.root.position.clone();
    const pos = { hL: j.legL, hR: j.legR, sL: j.armL, sR: j.armR, eL: j.foreL, eR: j.foreR, kL: j.shinL, kR: j.shinR }; for (const n in pos) P[n] = at(pos[n], 0, 0, 0); P.hd = at(j.head, 0, .13, .01); P.wL = at(j.foreL, 0, -.25, 0); P.wR = at(j.foreR, 0, -.25, 0); P.aL = at(j.shinL, 0, -SH, 0); P.aR = at(j.shinR, 0, -SH, 0);
    this.w = {}; this.V0 = {}; this.O = {}; this.hitG = {}; for (const n of NM) { this.w[n] = 1 / MASS[n]; }
    const C = this.C = [], add = (p, q, s = 1) => C.push([p, q, P[p].distanceTo(P[q]), s]); for (const [p, q] of [['hL', 'hR'], ['sL', 'sR'], ['hL', 'sL'], ['hR', 'sR'], ['hL', 'sR'], ['hR', 'sL'], ['hd', 'sL'], ['hd', 'sR'], ['sL', 'eL'], ['sR', 'eR'], ['hL', 'kL'], ['hR', 'kR']]) add(p, q); C.push(['eL', 'wL', .25 * k, 1], ['eR', 'wR', .25 * k, 1], ['kL', 'aL', SH * k, 1], ['kR', 'aR', SH * k, 1]);
    this.neck = .5 * (P.hd.distanceTo(P.hL) + P.hd.distanceTo(P.hR)); this.q0 = {}; for (const n of ['hips', 'torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR']) if (j[n]) this.q0[n] = j[n].quaternion.clone(); this.p0 = j.hips.position.clone(); const b = this.basis(); this.cH = b.H.clone().invert().multiply(j.hips.getWorldQuaternion(Q())); this.cT = b.T.clone().invert().multiply(j.torso.getWorldQuaternion(Q())); this.cN = b.N.clone().invert().multiply(j.head.getWorldQuaternion(Q()));
    // 弾の勢い。胸がいちばん強く押され、足は残る
    const f = this.fw, sd = Math.random() < .5 ? 1 : -1, v = (n, z, y = 0, x = 0) => { this.O[n] = P[n].clone().addScaledVector(f, -z * H).addScaledVector(Y, -y * H).addScaledVector(this.rt, -x * H).addScaledVector(a.rig.vel, -.6 * H); }; for (const n of NM) v(n, 0);
    if (kind === 'back') { v('sL', -2.5 - sd * .7, .3); v('sR', -2.5 + sd * .7, .3); v('hd', -1.6, .2); v('hL', -1.5, .1); v('hR', -1.5, .1); v('kL', sd > 0 ? .3 : -.6); v('kR', sd > 0 ? -.6 : .3); v('eL', -1.6, .8, .9); v('eR', -1.6, .8, -.9); v('wL', -.8, 1.6, 1.4); v('wR', -.8, 1.6, -1.4); }
    if (kind === 'knees') { v('sL', -1.0 - sd * .25, 0); v('sR', -1.0 + sd * .25, 0); v('hd', -.5, 0); v('hL', .25, -.2); v('hR', .25, -.2); v('kL', 1.5); v('kR', 1.3); v('wL', .5, .2); }
    if (kind === 'fall') { for (const n of NM) v(n, .8, .1); v('sL', 1.7 + sd * .4, .2); v('sR', 1.7 - sd * .4, .2); v('hd', 1.9, .1); v('hL', 1.05, .5); v('hR', 1.05, .5); v('aL', .1); v('aR', .1); }
    if (kind === 'train') { const s = -1; for (const n of NM) { const e = { sL: 1.25, sR: 1.25, hd: 1.35, hL: 1, hR: 1, kL: .7, kR: .7, aL: .25, aR: .25 }[n] || 1.1; this.O[n] = P[n].clone().add(V(-s * 2.9 * e * H, -1.1 * e * H, (Math.random() - .5) * .8 * H)); } }
  }
  basis() { const P = this.P, hm = P.hL.clone().add(P.hR).multiplyScalar(.5), sm2 = P.sL.clone().add(P.sR).multiplyScalar(.5), y = sm2.clone().sub(hm).normalize(), mk = (x, up) => { const z = x.clone().cross(up).normalize(), xx = up.clone().cross(z).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, up, z)); }, xh = P.hL.clone().sub(P.hR), xs = P.sL.clone().sub(P.sR), xm = xh.clone().normalize().add(xs.clone().normalize()); const H2 = mk(xh.clone().normalize().multiplyScalar(.6).add(xm.clone().multiplyScalar(.2)), y), T = mk(xs, y), n = P.hd.clone().sub(sm2).normalize(); return { hm, sm: sm2, y, H: H2, T, N: mk(xs, n), z: V(0, 0, 1).applyQuaternion(T) }; }
  /** その点の下の床の高さ。屋根や車両の外では地面まで落ちる */
  floor(p) { const d = p.clone().sub(this.o0); if (this.kind === 'fall') return this.off ? 0 : this.y0; if (this.kind === 'train') return Math.abs(p.x) < 1.05 && this.y0 > 1 ? this.y0 : .08; return this.y0; }
  step() {
    const P = this.P, O = this.O, k = this.k, t = this.t += H, kind = this.kind, D = V(); if (kind === 'fall' && !this.off && (t > .55 || P.hL.clone().add(P.hR).multiplyScalar(.5).sub(this.o0).dot(this.fw) > .36 * k)) this.off = true;   // 腰が縁を越えたら屋根は支えない
    const carry = kind === 'train' ? this.a.w.speed : 0;
    const av = V(); let ms = 0; for (const n of NM) { av.addScaledVector(D.copy(P[n]).sub(O[n]), MASS[n]); ms += MASS[n]; } av.divideScalar(ms); const down = this.hitG.h || this.hitG.s;   // 暴れ止め：体の中での揺れを減らし、速さに上限をつける
    for (const n of NM) { const p = P[n], v = D.copy(p).sub(O[n]).lerp(av, .022).clampLength(0, 9 * H); if (n[0] === 'e' || n[0] === 'w') v.sub(av).multiplyScalar(.985).clampLength(0, (n[0] === 'e' ? 2.2 : 3.2) * H).add(av); if (v.y > 0 && down) v.y *= .90; O[n].copy(p); p.add(v); p.y -= 9.8 * H * H; }
    // 力が抜けるまでの短い間、まだ立とうとする
    const hold = kind === 'knees' ? Math.max(0, 1 - t / .34) * .72 : kind === 'back' ? Math.max(0, 1 - t / .30) * .8 : 0; if (hold) for (const n of ['hL', 'hR', 'sL', 'sR', 'hd']) P[n].y += 9.8 * H * H * hold;
    if (kind === 'knees') { const b = this.basis(), up = t < .6 ? 1 : 0; if (t < .55) { const c = P.aL.clone().add(P.aR).multiplyScalar(.5); for (const n of ['kL', 'kR']) { const g = .40 * k - P[n].clone().sub(c).dot(this.fw); if (g > 0) P[n].addScaledVector(this.fw, Math.min(g, .3) * 95 * H * H); P[n].y -= 5 * H * H; } for (const n of ['hL', 'hR', 'sL', 'sR', 'hd']) { const g = .34 * k - P[n].clone().sub(c).dot(this.fw); if (g > 0) P[n].addScaledVector(this.fw, g * 26 * H * H); } } if (up) { const e = b.sm.clone().sub(b.hm); e.y = 0; e.addScaledVector(this.fw, -.10 * k); for (const n of ['sL', 'sR', 'hd']) P[n].addScaledVector(e, -70 * H * H); for (const n of ['hL', 'hR']) P[n].addScaledVector(e, 70 * H * H); } else if (t < 1.8) {   // ひざを軸に前へ倒れる：腰をひざより前へ、胸を腰より前へ
        const kn = P.kL.clone().add(P.kR).multiplyScalar(.5), gh = cl(.40 * k - b.hm.clone().sub(kn).dot(this.fw), 0, .4), gs = cl(.52 * k - b.sm.clone().sub(b.hm).dot(this.fw), 0, .4); for (const n of ['hL', 'hR']) P[n].addScaledVector(this.fw, gh * 70 * H * H); for (const n of ['sL', 'sR', 'hd']) P[n].addScaledVector(this.fw, (gh * 70 + gs * 25) * H * H);
      } }
    if (t < 1.1 && (kind === 'knees' || kind === 'back' && t < .5)) { const b = this.basis(), c = b.hm.clone().lerp(b.sm, .62).addScaledVector(b.z, .17 * k); for (const [n, f] of [['wL', 60], ['wR', kind === 'knees' ? 34 : 0]]) { const e = c.clone().sub(P[n]); P[n].addScaledVector(e, f * H * H); for (const m of ['sL', 'sR', 'hL', 'hR']) P[m].addScaledVector(e, -f * H * H * MASS[n] / 26); } }   // 撃たれた胸を手で押さえる
    this.prone = sm(-this.basis().z.y); this.con = {}; for (const n of NM) this.V0[n] = (P[n].y - O[n].y) / H;
    for (let i = 0; i < 9; i++) {
      for (const [a, b, L, s] of this.C) { const p = P[a], q = P[b], wa = this.w[a], wb = this.w[b]; D.copy(q).sub(p); const l = D.length() || 1e-6; D.multiplyScalar((l - L) / l * s / (wa + wb)); p.addScaledVector(D, wa); q.addScaledVector(D, -wb); }
      this.limits(); for (const n of NM) this.ground(n);
    }
    for (const n of NM) if (this.con[n]) this.rub(n, carry);
    // 床や関節に押し返された勢いで跳ねないよう、増えた上向きの速さを捨てる
    if (this.con.any) { let u = 0; for (const n of NM) u += (P[n].y - O[n].y) * MASS[n]; u /= ms; if (u > 0) for (const n of NM) O[n].y += u; }
  }
  far(a, b, min) { const P = this.P, d = P[b].clone().sub(P[a]), l = d.length() || 1e-6; if (l < min) { const wa = this.w[a], wb = this.w[b]; d.multiplyScalar((l - min) / l / (wa + wb)); P[a].addScaledVector(d, wa); P[b].addScaledVector(d, -wb); } }
  near(a, b, max) { const P = this.P, d = P[b].clone().sub(P[a]), l = d.length() || 1e-6; if (l > max) { const wa = this.w[a], wb = this.w[b]; d.multiplyScalar((l - max) / l / (wa + wb)); P[a].addScaledVector(d, wa); P[b].addScaledVector(d, -wb); } }
  /** 関節が曲がらない向きへ行かないようにする */
  limits() {
    const P = this.P, k = this.k, b = this.basis(), z = b.z, x = P.hL.clone().sub(P.hR).normalize(), nk = this.neck; for (const n of ['hL', 'hR']) { this.far(n, 'hd', nk * .90); this.near(n, 'hd', nk * 1.035); }
    for (const [s, e] of [['L', 1], ['R', -1]]) {
      const h = P['h' + s], kn = P['k' + s], an = P['a' + s], el = P['e' + s], wr = P['w' + s], sh = P['s' + s];
      // 太もも：後ろへ反りすぎない、横へ開きすぎない・交差しない
      const th = kn.clone().sub(h), f = th.dot(z) / (TH * k), o = th.dot(x) * e / (TH * k); if (f < -.28) { kn.addScaledVector(z, (-.28 - f) * TH * k * .5); h.addScaledVector(z, -(-.28 - f) * TH * k * .1); } if (o < -.10) kn.addScaledVector(x, e * (-.10 - o) * TH * k * .5); if (o > .55) kn.addScaledVector(x, e * (.55 - o) * TH * k * .5);
      // ひざは前へだけ曲がる
      const d = an.clone().sub(h), l = d.length(), u = d.clone().multiplyScalar(1 / (l || 1)), g = z.clone().addScaledVector(u, -z.dot(u)); if (g.lengthSq() < .02) g.copy(b.y).addScaledVector(u, -b.y.dot(u)); g.normalize(); const m = kn.clone().sub(h.clone().add(an).multiplyScalar(.5)), q = m.dot(g); if (q < .02 * k) { const c = (.02 * k - q) * .4; kn.addScaledVector(g, c); h.addScaledVector(g, -c * .25); an.addScaledVector(g, -c * .6); } const sd = m.dot(x); if (Math.abs(sd) > .12 * k) kn.addScaledVector(x, -(sd - Math.sign(sd) * .12 * k) * .4);
      this.far('h' + s, 'a' + s, .36 * k); this.far('s' + s, 'w' + s, .22 * k);
      // ひじは後ろへ、腕は胴の外へ
      const c = sh.clone().add(wr).multiplyScalar(.5), r = el.clone().sub(c).dot(z); if (r > .01 * k) { el.addScaledVector(z, -(r - .01 * k) * .4); wr.addScaledVector(z, (r - .01 * k) * .4); }
      for (const [p, R] of [[el, .20], [wr, .19]]) { const q2 = p.clone().sub(b.hm), y = q2.dot(b.y); if (y > -.12 * k && y < .52 * k) { const o2 = q2.dot(x), zz = q2.dot(z), dd = Math.hypot(o2 * .82, zz * 1.25); if (dd < R * k) { const c2 = Math.min((R * k - dd) * .5, .0014 * k); if (Math.abs(zz) > .11 * k) p.addScaledVector(z, Math.sign(zz) * c2); else p.addScaledVector(x, e * c2); } } }
      // 上腕は背中側へ回りすぎない
      const bk = -el.clone().sub(sh).dot(z) / (el.distanceTo(sh) || 1); if (bk > .5) { const c3 = Math.min((bk - .5) * .06, .0016) * k; el.addScaledVector(z, c3); wr.addScaledVector(z, c3); }
    }
    // 股関節：太ももが胸へ折りたたまれて体が潰れないようにする。ひざをついたあとは曲がりの限りをゆるやかに伸ばし、前へまっすぐ倒す
    const hip = this.kind === 'knees' ? 75 + 85 * sm((this.t - .65) / .8) : this.kind === 'back' ? 65 + 75 * sm((this.t - .35) / .8) : 65, tr = P.sL.distanceTo(P.hL), th2 = TH * k, dm = Math.sqrt(tr * tr + th2 * th2 - 2 * tr * th2 * Math.cos(hip / 57.3)); for (const s of ['L', 'R']) this.far('k' + s, 's' + s, dm);
    this.far('kL', 'kR', .13 * k); this.far('aL', 'aR', .13 * k);
  }
  ground(n) { const p = this.P[n], y = this.floor(p) + (RAD[n] + (n === 'sL' || n === 'sR' ? .05 * this.prone : n === 'hL' || n === 'hR' ? .015 * this.prone : 0)) * this.k; if (p.y < y) { p.y = y; this.con[n] = this.con.any = 1; } }
  /** 床に触れた点：落ちる勢いを消し、こすれて止まる。carry は走る列車から見て地面が流れる速さ */
  rub(n, carry) {
    const p = this.P[n], o = this.O[n], foot = n[0] === 'a', low = this.kind === 'train' && p.y < 1, fr = foot ? (this.t < .5 ? .5 : .12) : n === 'hd' ? .10 : n[0] === 'k' ? .45 : .22, vy = -this.V0[n]; o.y = p.y; o.x += (p.x - o.x) * fr; o.z += (p.z - (low ? carry * H : 0) - o.z) * (low ? .05 : fr);
    if (!foot && vy > .8 && !(this.hitG[n[0]] > this.t - .5)) { this.hitG[n[0]] = this.t; this.a.onFall?.(p, vy, n[0]); }
  }
  update(dt) {
    this.acc += Math.min(dt, .12); if (this.t < 6) while (this.acc >= H) { this.acc -= H; this.step(); if (this.t > 2.0 && this.kind !== 'train') for (const n of NM) this.O[n].lerp(this.P[n], .06); }
    const a = this.a, j = a.j, b = this.basis(), k = sm(this.t / .14), q = this.q0, iM = a.m.getWorldQuaternion(Q()).invert(), P = this.P; a.m.updateWorldMatrix(true, false);
    const H1 = b.H.clone().multiply(this.cH), T1 = b.T.clone().multiply(this.cT), set = (n, w, par) => { j[n].quaternion.copy(q[n]).slerp(par.clone().invert().multiply(w), k); return par.clone().multiply(j[n].quaternion); };
    const M = a.m.getWorldQuaternion(Q()); const Hw = set('hips', H1, M); const hp = b.hm.clone().sub(V(0, HIP[1], HIP[2]).multiplyScalar(this.k).applyQuaternion(Hw)); j.hips.position.lerpVectors(this.p0, a.m.worldToLocal(hp), k); const Tw = set('torso', T1, Hw); set('head', b.N.clone().multiply(this.cN), Tw);
    const limb = (up, lo, s, e, w, par, dir, z0) => { const u = P[e].clone().sub(P[s]).normalize(), d = P[w].clone().sub(P[e]).normalize(), z = d.clone().addScaledVector(u, -d.dot(u)).multiplyScalar(-dir); const f = z0.clone().addScaledVector(u, -z0.dot(u)); z.add(f.multiplyScalar(.12)); if (z.lengthSq() < 1e-5) z.copy(b.y); z.normalize(); const y = u.clone().negate(), x = y.clone().cross(z).normalize(), W = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))), g = set(up, W, par), an = Math.acos(cl(u.dot(d), -1, 1)); j[lo].quaternion.copy(q[lo]).slerp(Q().setFromAxisAngle(X, dir * an), k); return g.multiply(j[lo].quaternion); };
    // 腕：ひじがまっすぐに近いと曲がりの向きが定まらず、表裏が一瞬で入れ替わる。前のコマの向きを引き継ぎ、曲がりが大きいときほど早く、決まった速さまでで回す
    const arm = e => { const P0 = P['s' + e], P1 = P['e' + e], up = 'arm' + e, lo = 'fore' + e, u = P1.clone().sub(P0).normalize(), d = P['w' + e].clone().sub(P1).normalize(), flat = v => v.addScaledVector(u, -v.dot(u)), want = flat(d.clone()), bend = want.length(); want.add(flat(b.z.clone()).multiplyScalar(.12));
      const z = this['z' + e] ||= V(0, 0, 1).applyQuaternion(Tw.clone().multiply(q[up])); flat(z); if (z.lengthSq() < 1e-4) z.copy(flat(b.y.clone())); z.normalize(); if (want.lengthSq() > 1e-4) { want.normalize(); const a = Math.atan2(z.clone().cross(want).dot(u), z.dot(want)), m = (1.5 + 6 * bend) * dt; z.applyAxisAngle(u, cl(a, -m, m)); }
      const y = u.clone().negate(), x = y.clone().cross(z).normalize(), W = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))), g = set(up, W, Tw); j[lo].quaternion.copy(q[lo]).slerp(Q().setFromUnitVectors(DN, d.applyQuaternion(g.clone().invert())), k); };
    arm('L'); arm('R'); for (const s of ['L', 'R']) { const g = limb('leg' + s, 'shin' + s, 'h' + s, 'k' + s, 'a' + s, Hw, 1, b.z), f = j['foot' + s]; if (f) { const toe = V(0, 0, 1).applyQuaternion(g), sole = V(0, -1, 0).applyQuaternion(g), h = P['a' + s].y - this.floor(P['a' + s]), want = h < .16 * this.k ? cl(Math.atan2(-toe.y, Math.max(.15, -sole.y)) * -1, -.5, 1.05) : .35; this['f' + s] = (this['f' + s] ?? 0) + (want - (this['f' + s] ?? 0)) * (1 - Math.exp(-14 * dt)); f.quaternion.copy(q['foot' + s]).slerp(Q().setFromAxisAngle(X, this['f' + s]), k); } }
  }
}
const H = 1 / 200;
