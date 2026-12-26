// 遊び方：決闘、防衛戦、射撃場、修行
import * as THREE from 'three';
import { Actor, coat, randomLook } from './actors.js';
import { FlickTyper, strokesOf } from './flick.js';
import { pick } from './words.js';
import { LESSONS, DRILLS, makeDrills } from './lessons.js';
import { save, DIFF, weakKana } from './store.js';
import { play, music, setWind } from './audio.js';
import { keyboard } from './keyboard.js';
import { panel, banner, noBanner, letterbox, flash, hud, Label, pop } from './ui.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), one = a => a[Math.floor(Math.random() * a.length)];

// spk は「ふつう」で1回のフリック（切り替えキーも1回）に使える秒数。PC版の1打ぶんの約2倍にしてある
export const OUTLAWS = [
  { name: '酔いどれジム', en: 'WHISKEY JIM', prize: 100, hp: 2, spk: 1.6, lv: ['short'], time: 'noon', say: 'ヒック…　三つに見えるぜ、お前さんが。', look: { face: { gaunt: .1, heavy: .75, nose: .9, square: .2 }, frown: -.1, acc: ['hat_bowler', 'acc_hair', 'acc_beard', 'acc_neck'], col: { Shirt: '#a88a5a', Hat: '#4a3a30', Hair: '#84482a', Bandana: '#4c7a74', Pants: '#5a4a3a' } } },
  { name: '陽気なペドロ', en: 'PEDRO THE FAST TALKER', prize: 250, hp: 3, spk: 1.28, lv: ['short', 'short', 'medium'], time: 'noon', say: 'アミーゴ、墓石に刻む言葉は決めたか？', look: { face: { gaunt: 0, heavy: .5, nose: .5, square: .3 }, frown: 0, acc: ['hat_sombrero', 'acc_hair', 'acc_mustache', 'acc_poncho'], col: { Hat: '#c4a468', Poncho: '#9a3a2a', Skin: '#a8744c', Hair: '#1a120e' } } },
  { name: '金庫破りのヴィンス', en: 'VAULT VINCE', prize: 500, hp: 3, spk: 1.05, lv: ['medium'], time: 'sunset', say: 'お前の命も、開けてみりゃ空っぽさ。', look: { face: { gaunt: .5, heavy: 0, nose: .3, square: .2 }, acc: ['hat_bowler', 'acc_hair', 'acc_mask', 'acc_vest'], col: { Shirt: '#d8d0bc', Vest: '#2a2a30', Hat: '#1e1c1e', Bandana: '#22222a', Pants: '#2e2c30' } } },
  { name: '片目のコール', en: 'ONE-EYE COLE', prize: 900, hp: 3, spk: .88, lv: ['medium'], time: 'storm', say: '片目で足りる。お前を見るにはな。', feint: .35, look: { face: { gaunt: .9, heavy: 0, nose: .7, square: .5 }, frown: .6, acc: ['hat_cowboy', 'acc_longhair', 'acc_patch', 'acc_mustache', 'acc_vest', 'acc_neck'], col: { Shirt: '#5a6a72', Vest: '#4a2e1c', Hat: '#2a211c', Hair: '#8a857c' } } },
  { name: '葬儀屋モーガン', en: 'UNDERTAKER MORGAN', prize: 1500, hp: 4, spk: .75, lv: ['medium', 'medium', 'long'], time: 'night', say: '寸法はもう測ってある。いい棺だぞ。', feint: .5, look: { face: { gaunt: 1.35, heavy: 0, nose: .8, square: 0 }, frown: .3, acc: ['hat_bowler', 'acc_longhair', ...coat], col: { Shirt: '#c8c0ae', Coat: '#1c1b1f', Hat: '#161518', Hair: '#c8c4b8', Pants: '#1e1d20', Skin: '#c9ab90' } } },
  { name: '赤髭のブロック', en: 'REDBEARD BROCK', prize: 2400, hp: 4, spk: .64, lv: ['medium', 'long'], time: 'sunset', say: 'ガハハ！　でかい的に当ててみな！', feint: .5, look: { face: { gaunt: 0, heavy: .9, nose: .8, square: .7 }, frown: .7, scale: 1.16, acc: ['hat_cowboy', 'acc_hair', 'acc_beard', 'acc_vest', 'acc_cigar'], col: { Shirt: '#4a5a44', Vest: '#5a3420', Hair: '#86381c', Hat: '#6a4a2e' } } },
  { name: '毒蛇のキャシディ', en: 'VIPER CASSIDY', prize: 4000, hp: 4, spk: .54, lv: ['long', 'medium'], time: 'storm', say: '噛まれたと気づく頃には、終わってる。', feint: .65, look: { face: { gaunt: .7, heavy: 0, nose: 0, square: .1 }, frown: .55, acc: ['hat_cowboy', 'acc_longhair', 'acc_mask', ...coat], col: { Shirt: '#3a4a34', Coat: '#3e4a36', Hat: '#2a3226', Bandana: '#4a5638', Hair: '#1c1612' } } },
  { name: '悪魔のディアブロ', en: 'EL DIABLO', prize: 8000, hp: 5, spk: .46, lv: ['long'], time: 'night', say: '……………。', feint: .7, look: { face: { gaunt: .8, heavy: 0, nose: .6, square: .45 }, frown: 1, scale: 1.05, acc: ['hat_sombrero', 'acc_longhair', 'acc_mustache', 'acc_poncho', 'acc_cigar'], col: { Hat: '#15120f', Poncho: '#17151a', PonchoStripe: '#a8261c', Shirt: '#1a1a1c', Pants: '#19181a', Hair: '#0e0b0a', Skin: '#b88a68' } } },
];

class Mode {
  constructor(g) { this.g = g; this.w = g.world; this.gun = g.gun; this.t = 0; this.timers = []; this.actors = []; this.money = 0; this.over = false; this.D = DIFF[save.diff]; this.w.setLift(48); }
  after(s, f) { this.timers.push({ at: this.t + s, f }); }
  update(dt) { this.t += dt; const due = this.timers.filter(q => q.at <= this.t); this.timers = this.timers.filter(q => q.at > this.t); due.forEach(q => q.f()); for (const a of this.actors) a.update(dt); this.tick(dt); }
  tap() {}
  dispose() { this.actors.forEach(a => a.remove()); this.actors = []; panel.hide(); noBanner(); letterbox(false); hud.show(false); document.querySelector('#labels').innerHTML = ''; keyboard.hint(null); this.gun.show(false); this.gun.aim(null); this.w.setLift(0); }
  end(r) { if (this.over) return; this.over = true; this.g.finish(this.id, { money: this.money, ...r }); }
}

// ---------- 決闘 ----------
const EX = .1, EZ = -7;     // 相手の立ち位置
export class Duel extends Mode {
  constructor(g, o) { super(g); this.id = 'duel'; this.n = o.n; this.o = OUTLAWS[o.n]; }
  start() {
    const w = this.w, o = this.o; w.setTime(o.time); w.show('town'); setWind(w.dust ? .3 : .12); music('duel'); this.life = 3; this.hp = o.hp; this.best = 99; this.phase = 'intro'; letterbox(true); hud.show(false); this.gun.snap(false);
    const e = this.e = new Actor(w, o.look), k = o.look.scale || 1, H = 1.68 * k; this.actors.push(e); e.root.position.set(EX, 0, EZ - .65); e.rig.plant(); e.set('ready', 4); e.stay = 99; e.stare = true; e.squint = .12; this.stepIn = true;
    const at = ([x, y, z]) => [EX + x, y, EZ + z], cut = (a, la, fa, b, lb, fb, s, key) => { w.setCam(at(a), at(la), fa); w.toCam(at(b), at(lb), s, fb); w.keyLight(V(...at(key))); }, on = (s, f) => this.after(s, () => { if (this.phase === 'intro') f(); });
    // 導入の3カット：歩み寄るブーツ → 腰の銃 → 顔と名前
    w.closeShadow(V(EX, 1, EZ)); play('bell'); cut([-.75, .12, 1.45], [-.03, .22, -.1], 30, [-.6, .13, 1.4], [0, .23, 0], 28, 1, [-1.4, 1, 1.2]); for (const s of [.18, .53, .88]) on(s, () => play('step'));
    on(.95, () => { this.stepIn = false; e.root.position.z = EZ; play('draw'); cut([-1.1, 1.02 * k, 1.25], [-.12, .9 * k, 0], 26, [-1, .98 * k, 1.2], [-.13, .9 * k, 0], 24, .85, [-1.6, 1.7, 1.2]); });
    on(1.75, () => { e.talk = 1.5; cut([-.4, H + .04, 1.5], [0, H - .06, 0], 30, [.32, H - .03, 1.42], [0, H - .06, 0], 27, 2.6, [-1, H + .35, 1.3]); banner(o.name, `${o.en}<br><q>${o.say}</q>`, 'name', 2.5); }); on(4.2, () => this.wide());
  }
  tap() { if (this.phase === 'intro' && this.t > .4) { this.timers = []; this.wide(); } }
  wide() { if (this.phase !== 'intro') return; this.phase = 'wide'; noBanner(); this.stepIn = false; this.e.root.position.z = EZ; this.w.closeShadow(); this.w.keyLight(); this.w.setCam([1.9, .6, 1.6], [EX, 1.1, EZ], 42); this.w.toCam([0, 1.6, .2], [EX, 1.02, EZ], 1.7, 36); this.after(1.5, () => { letterbox(false); hud.show(true); this.hudUp(); this.standoff(); }); }
  hudUp() { const hp = (n, max, c = '') => Array.from({ length: max }, (_, i) => `<i class="hp ${c} ${i < n ? '' : 'off'}"></i>`).join(''); hud.left(hp(this.life, 3)); hud.right(`<small>${this.o.name}</small><div>${hp(this.hp, this.o.hp, 'foe')}</div>`); hud.bar(null); }
  standoff() { this.phase = 'wait'; this.typer = null; panel.hide(); keyboard.hint(null); this.gun.show(false); this.gun.aim(null); this.e.set('ready', 5); this.beat = 0; this.wait = R(1.5, 4); this.g.scale = 1; this.fake = this.o.feint && Math.random() < this.o.feint ? this.wait * .55 : 0; banner('……', '合図を待て', 'quiet', 0); this.w.toCam([0, 1.6, .2], [EX, 1.02, EZ], .4, 36); }
  draw() {
    this.phase = 'draw'; const w = this.word = pick(one(this.o.lv)); this.typer = new FlickTyper(w.k); this.el = 0; this.react = 0; this.limit = (this.typer.strokesLeft * this.o.spk * this.D.time + 1.3) * (this.pen ? .75 : 1); this.pen = false;
    play('draw'); play('bell'); banner('抜け！', '', 'draw', .7); flash('white'); panel.show(w, this.typer); keyboard.hint(this.typer.next); this.gun.show(true); this.gun.aim(this.e.chest()); this.w.toCam([0, 1.6, 0], [EX, 1.05, EZ], .18, 33, 'out'); this.g.ses.gap();
  }
  tick(dt) {
    if (this.e.st === 'dead' && this.w.tw) this.w.tw.l1.lerp(this.e.chest(), 1 - Math.exp(-5 * dt));   // 倒れる体をカメラで追う
    if (this.stepIn) this.e.root.position.z = Math.min(EZ, this.e.root.position.z + dt * .68);
    if (this.phase === 'wait') { this.wait -= dt; this.beat -= dt; if (this.beat <= 0) { play('heart'); this.beat = .95; } if (this.fake && this.wait < this.fake) { this.fake = 0; this.wait += .9; banner(one(['まだだ！', '抜くな！', 'ぬるい！']), '', 'fake', .8); play('tick'); } if (this.wait <= 0) this.draw(); }
    else if (this.phase === 'draw') { this.el += dt; const k = this.el / this.limit; panel.time(1 - k); this.e.set(k < .4 ? 'ready' : k < .74 ? 'hip' : 'aim', 8); if (k >= 1) this.shot(); }
  }
  stroke(s) {
    if (this.phase === 'wait') { this.phase = 'foul'; this.pen = true; play('miss'); banner('早すぎる！', '次は持ち時間が減る', 'foul', 1.3); this.e.set('laugh'); this.g.ses.combo = 0; this.after(1.6, () => this.standoff()); return; }
    if (this.phase !== 'draw') return; const ok = this.g.type(this.typer, s); if (ok) this.react ||= this.el; else this.el += .15; if (this.typer.done) this.win();
  }
  win() {
    this.phase = 'hit'; panel.hide(); this.gun.fire(this.e.chest(), 1.3); this.hp--; this.best = Math.min(this.best, this.el); this.hudUp(); const tm = `${this.el.toFixed(2)}秒<br>最初の一打 ${this.react.toFixed(2)}秒`;
    if (this.hp > 0) { this.e.hit(one([-1, 1])); this.e.set('ready', 5); banner('命中', tm, 'good', 1.5); this.after(1.7, () => this.standoff()); return; }
    this.phase = 'end'; letterbox(true); hud.show(false); music(null); this.g.scale = .22; this.w.closeShadow(V(EX, .8, EZ - .3), 3.4); this.e.die(this.n % 2 ? 'knees' : 'back'); this.gun.show(false); this.w.setCam([-1.9, .7, EZ + 3.2], [EX, .95, EZ], 46); this.w.toCam([-2.3, 1.3, EZ + 3.4], [EX, .4, EZ - .8], 2.6, 48); this.g.later(1.5, () => { this.g.scale = 1; });
    this.after(.95, () => { play('fanfare'); banner('勝負あり', tm, 'good', 2.6); }); const first = save.duel[save.diff] <= this.n; this.money = Math.round(this.o.prize * this.D.pay * (first ? 1 : .35) + (this.life === 3 ? this.o.prize * .2 : 0));
    this.after(3.6, () => this.end({ clear: true, won: this.n, title: '捕らえた', sub: `${this.o.name} — 最速 ${this.best.toFixed(2)}秒` }));
  }
  shot() {
    this.phase = 'shot'; panel.hide(); keyboard.hint(null); this.e.set('aim', 30); this.e.update(.1); this.e.shoot(this.w.camera.getWorldPosition(V())); this.life--; flash('hurt'); play('hurt'); this.g.buzz(90); this.w.shake = 1.3; this.g.ses.combo = 0; this.hudUp(); const need = this.typer.chars.slice(this.typer.i).join('');
    if (this.life > 0) { banner('撃たれた', `あと「${need}」だった`, 'bad', 1.6); this.after(1.9, () => this.standoff()); return; }
    this.phase = 'end'; music(null); play('lose'); letterbox(true); hud.show(false); this.gun.show(false); this.w.toCam([.4, .25, .3], [EX, 1.4, EZ], .9, 42, 'out'); this.after(.6, () => { this.e.set('laugh', 5); banner('敗北', '', 'bad', 2.4); }); this.after(3, () => this.end({ clear: false, title: '土をなめた', sub: `${this.o.name} の残り体力 ${this.hp}` }));
  }
}

// ---------- 射撃場と防衛戦の共通部分：複数の的から、最初の1文字で狙いを選ぶ ----------
class Gallery extends Mode {
  constructor(g) { super(g); this.foes = []; this.cur = null; this.lock = false; }
  get typer() { return this.cur?.typer; }
  /** 最初のフリックがほかの的と重ならない言葉を選ぶ */
  word(levels, max = 7) { const used = this.foes.map(f => new FlickTyper(f.w.k).next), ok = w => { if (w.k.length > max) return false; const n = new FlickTyper(w.k).next; return !used.some(u => u.key === n.key && u.dir === n.dir); }; return pick(one(levels), ok) || pick('short', ok); }
  addFoe(f, cls, timed) { f.label = new Label(f.w, cls, () => { if (this.live) this.pick(f, true); }, timed); this.foes.push(f); f.label.draw(f.typer, false); }
  /** 狙いを決める。hard は自分で選んだとき（打ちかけの的は最初からになる） */
  pick(f, hard = false) { const old = this.cur; if (old && old !== f && this.foes.includes(old)) { if (hard) old.typer = new FlickTyper(old.w.k); old.label.draw(old.typer, false); } this.cur = f; this.lock = hard; if (!f) { panel.hide(); keyboard.hint(null); this.gun.aim(null); return; } if (f !== old) this.g.ses.gap(); f.label.draw(f.typer, true); panel.show(f.w, f.typer, false); keyboard.hint(f.typer.next); this.gun.aim(this.aimOf(f)); }
  suggest() { this.pick(this.foes.filter(f => !f.civil).sort((a, b) => this.order(a, b))[0] || null); }
  drop(f) { f.label.remove(); this.foes = this.foes.filter(q => q !== f); if (this.cur === f) this.suggest(); }
  stroke(s) {
    if (!this.live || !this.foes.length) return;
    if (!this.lock) { const f = this.foes.find(q => q.typer.next.key === s.key && q.typer.next.dir === s.dir); if (!f) { this.g.miss(); this.missed(); return; } this.pick(f, true); }
    const f = this.cur, ok = this.g.type(f.typer, s); f.label.draw(f.typer, true); if (!ok) this.missed(); else this.good(); if (f.typer.done) this.hit(f); this.hudUp();
  }
  missed() {} good() {}
}

// ---------- 射撃場 ----------
const GLASS = { brown: '#9a5a20', green: '#3f9a5a', gold: '#ffc23a' }, SHELF = -8.02;
export class Range extends Gallery {
  constructor(g) { super(g); this.id = 'range'; this.left = 60; this.score = 0; this.broken = 0; this.slots = [-1, 0, 1].map(i => ({ i, f: null, cool: (i + 1) * .15 })); this.fly = 6; this.phase = 'ready'; }
  get live() { return this.phase === 'play'; }
  start() {
    const w = this.w; w.setTime(one(['noon', 'sunset'])); w.show('range'); w.setCam([0, 1.75, .6], [0, 1.92, -8], 38); music('range'); setWind(.05); hud.show(true); this.gun.snap(false); this.gun.show(true);
    banner('60秒', 'どの瓶からでもいい。<br>金の瓶は3秒のびる', 'wave', 1.9); this.after(1.9, () => { this.phase = 'play'; play('bell'); }); this.hudUp();
  }
  get mult() { return Math.min(5, 1 + Math.floor(this.g.ses.combo / 15)); }
  hudUp() { const s = Math.ceil(this.left); hud.left(`<b class="${s <= 10 ? 'hot' : ''}">${s}</b><small>秒</small>`); hud.right(`<b>${this.score.toLocaleString()}</b> <small>点　×${this.mult}</small>`); hud.bar(this.left / 60); }
  /** 画面の端から端までの半分の長さ（棚の奥行きで測ったメートル） */
  get half() { return 8.6 * Math.tan(19 * Math.PI / 180) * this.w.camera.aspect; }
  add(kind, slot) {
    const w = this.word(kind === 'gold' ? ['medium'] : kind === 'green' ? ['short', 'medium'] : ['short']); if (!w) return; const o = this.w.get('world', 'bottle_' + kind); o.scale.setScalar(2); this.w.dyn.add(o);
    const f = { o, kind, w, slot, typer: new FlickTyper(w.k), el: 0, limit: slot ? (kind === 'gold' ? 10 * this.D.time : Infinity) : 6 * this.D.time, dir: one([-1, 1]) }; if (slot) slot.f = f; this.addFoe(f, slot ? kind : 'fly', false); this.move(f); if (!this.cur) this.pick(f);
  }
  move(f) { if (f.slot) f.o.position.set(f.slot.i * this.half * .66, 1.295 + Math.max(0, .25 - f.el) * 1.6, SHELF); else { const k = f.el / f.limit; f.o.position.set(f.dir * this.half * (-1 + 2 * k) * .95, .1 + 1.4 * k * (1 - k), -7.4); f.o.rotation.z = Math.sin(f.el * 5) * .5; } f.label.place(this.w.project(f.o.position.clone().add(V(0, .8, 0))), this.w.W); }
  aimOf(f) { return f.o.position.clone().add(V(0, .34, 0)); }
  /** おすすめの順。金、飛んでいる瓶、古い瓶 */
  order(a, b) { return (b.kind === 'gold') - (a.kind === 'gold') || !!a.slot - !!b.slot || b.el - a.el; }
  drop(f) { f.o.removeFromParent(); if (f.slot) { f.slot.f = null; f.slot.cool = R(.15, .45); } super.drop(f); }
  hit(f) {
    const p = this.aimOf(f), pts = Math.round(strokesOf(f.w.k) * 20 * this.mult * (f.kind === 'gold' ? 3 : f.slot ? 1 : 2)); this.gun.fire(p); this.w.shatter(p, GLASS[f.kind], 14); play('glass'); this.score += pts; this.broken++; pop(this.w.project(p), `+${pts}`, f.kind);
    if (f.kind === 'gold') { this.left = Math.min(60, this.left + 3); play('coin'); } this.drop(f);
  }
  tick(dt) {
    if (this.phase !== 'play') return; const b = Math.ceil(this.left); this.left = Math.max(0, this.left - dt); if (this.left < 5 && Math.ceil(this.left) < b) play('tick'); if (this.left <= 0) { this.finish(); return; }
    for (const s of this.slots) if (!s.f && (s.cool -= dt) <= 0) { const r = Math.random(); this.add(r < .1 && !this.foes.some(f => f.kind === 'gold') ? 'gold' : r < .45 ? 'green' : 'brown', s); }
    if ((this.fly -= dt) <= 0) { this.fly = R(7, 11); if (this.foes.every(f => f.slot)) this.add('green', null); }
    for (const f of [...this.foes]) { f.el += dt; if (f.el >= f.limit) { this.w.dustPuff(f.o.position, 4, .3); this.drop(f); } else this.move(f); } if (this.cur) this.gun.aim(this.aimOf(this.cur)); this.hudUp();
  }
  finish() { this.phase = 'end'; this.pick(null); for (const f of this.foes) { f.label.remove(); f.o.removeFromParent(); } this.foes = []; music(null); play('bell'); this.hudUp(); banner('そこまで', '', 'wave', 1.6); this.after(1.8, () => { this.money = this.score / 15 * this.D.pay; this.end({ score: this.score, title: '射撃場の記録', sub: `瓶を${this.broken}本割った` }); }); }
}

// ---------- 防衛戦 ----------
const LANES = [-1, 0, 1], DEPTH = [[-7.6, -10], [-10.5, -13.5], [-8.4, -11]];   // 左・中・右の3列。1列に1人だけ立つので札が重ならない
export const PERKS = [
  { id: 'time', name: '早撃ちの手袋', d: '敵が撃つまでの時間が15%のびる', f: m => { m.slow *= 1.15; } }, { id: 'heal', name: 'ウイスキー', d: '体力を2つ回復する', f: m => { m.life = Math.min(5, m.life + 2); } }, { id: 'shield', name: '鉄の胸当て', d: '次の銃弾を2発まで防ぐ', f: m => { m.shield += 2; } },
  { id: 'split', name: '跳弾', d: '1人倒すたび、35%の確率で近くの敵も倒す', f: m => { m.split += .35; } }, { id: 'pay', name: '賞金倍増の手配書', d: 'もらえる賞金が50%増える', f: m => { m.pay *= 1.5; } }, { id: 'gauge', name: '鷹の目', d: 'デッドアイが1.5倍早くたまる', f: m => { m.gk *= 1.5; } }, { id: 'long', name: '静かな呼吸', d: 'デッドアイが3秒長く続く', f: m => { m.eyeLen += 3; } },
];
export class Defense extends Gallery {
  constructor(g) { super(g); this.id = 'defense'; this.life = 5; this.shield = 0; this.slow = 1; this.split = 0; this.pay = 1; this.gk = 1; this.eyeLen = 6; this.eye = 0; this.gauge = 0; this.wave = 0; this.kills = 0; this.phase = 'ready'; }
  get live() { return this.phase === 'fight'; }
  start() { const w = this.w; w.setTime('noon'); w.show('town'); w.setCam([0, 2.4, 4], [0, 1.9, -12], 46); w.toCam([0, 1.95, 1.4], [0, 1.95, -12], 1.4, 46); music('fight'); hud.show(true); hud.eye(0); this.gun.snap(false); this.gun.show(true); this.nextWave(); }
  nextWave() {
    const n = ++this.wave; this.ev = n >= 3 && n % 5 ? one(['storm', 'gold', null, 'rush']) : null; this.boss = n % 5 === 0; const tm = this.ev === 'storm' ? 'storm' : ['noon', 'noon', 'sunset', 'sunset', 'night', 'night'][(n - 1) % 6], txt = this.boss ? '親玉が来る' : { storm: '砂嵐：見通しが悪い', gold: '大物の群れ：賞金2倍', rush: '奇襲：短い言葉が次々と' }[this.ev] || '';
    if (this.w.time !== tm) { this.w.setTime(tm); this.w.show('town'); } setWind(tm === 'storm' ? .3 : .06); this.left = Math.min(20, 4 + Math.floor(n * 1.4) + (this.ev === 'rush' ? 3 : 0)); this.max = n < 3 ? 2 : 3; this.cool = 1.5; this.phase = 'fight'; banner(`第${n}波`, txt, 'wave', 1.6); play('bell'); this.hudUp();
  }
  hudUp() { hud.left(Array.from({ length: 5 }, (_, i) => `<i class="hp ${i < this.life ? '' : 'off'}"></i>`).join('') + '<i class="hp sh"></i>'.repeat(this.shield)); hud.right(`<b>$${this.money.toLocaleString()}</b><div><small>第${this.wave}波　残り${this.left + this.foes.filter(f => !f.civil).length}</small></div>`); hud.bar(null); }
  spawn(force = {}) {
    const lanes = LANES.filter(l => !this.foes.some(f => f.lane === l)), last = this.boss && this.left === 1; if (!lanes.length || (last && this.foes.length)) return; const n = this.wave, civil = force.civil ?? (n >= 2 && this.left > 1 && Math.random() < .13 && !this.foes.some(f => f.civil)), boss = last && !civil, lane = boss ? 0 : one(lanes);
    const w = this.word(boss ? ['long'] : civil || this.ev === 'rush' || Math.random() > (n - 1) * .13 ? ['short'] : ['medium'], boss ? 16 : 7); if (!w) return; const look = randomLook(civil ? 'civil' : 'bandit'); if (boss) look.scale = 1.2;
    const z = R(...DEPTH[lane + 1]), x = lane * (1.4 - z) * Math.tan(23 * Math.PI / 180) * this.w.camera.aspect * .62, a = new Actor(this.w, look); this.actors.push(a); a.stay = 2.2; a.distant(); if (civil) { a.noGun = true; a.set('hands'); }
    const ty = new FlickTyper(w.k), spk = Math.max(.5, 1.95 - .1 * n) * this.D.time, f = { a, w, typer: ty, lane, x, z, ry: Math.atan2(-x, 1.4 - z), from: x + (lane || one([-1, 1])) * 2.6, civil, boss, hp: boss ? 3 : 1, el: 0, in: 0, limit: civil ? 5.5 : (ty.strokesLeft * spk + 4.2) * this.slow }; this.addFoe(f, civil ? 'civil' : boss ? 'boss' : 'foe', true); if (!civil) this.left--; this.move(f); if (!this.cur && !civil) this.pick(f); this.hudUp();
  }
  move(f) { const k = 1 - (1 - f.in) ** 2; f.a.root.position.set(f.from + (f.x - f.from) * k, 0, f.z); f.a.root.rotation.y = f.ry + Math.sign(f.x - f.from) * 1.1 * (1 - f.in); f.label.place(this.w.project(f.a.headPos().add(V(0, .3, 0)).setX(f.x)), this.w.W); f.label.time(1 - f.el / f.limit); }
  aimOf(f) { return f.a.chest(); }
  order(a, b) { return (a.limit - a.el) - (b.limit - b.el); }    // 撃ってくるのが近い順
  tick(dt) {
    if (this.eye > 0) { this.eye = Math.max(0, this.eye - this.g.raw); this.gauge = this.eye / this.eyeMax; if (!this.eye) this.eyeOff(); } hud.eye(this.gauge, this.gauge >= 1 && !this.eye, this.eye > 0); if (!this.live) return;
    this.cool -= dt; if (this.left > 0 && this.foes.length < this.max && this.cool <= 0) { this.spawn(); this.cool = Math.max(.5, 1.5 - this.wave * .1) * (this.ev === 'rush' ? .6 : 1); }
    for (const f of [...this.foes]) {
      f.in = Math.min(1, f.in + dt / .9); f.el += dt; const q = f.el / f.limit; if (!f.civil) f.a.set(q < .25 ? 'ready' : q < .65 ? 'hip' : 'aim', 6); this.move(f); if (q < 1) continue;
      if (f.civil) { pop(this.w.project(f.a.headPos()), '見逃した +$30', 'green'); this.money += 30; this.drop(f); f.a.root.visible = false; f.a.gone = true; this.w.dustPuff(f.a.root.position, 6); } else { f.a.shoot(this.w.camera.getWorldPosition(V())); f.el = f.limit * .45; this.shot(); if (!this.live) return; }
    }
    if (this.cur) this.gun.aim(this.aimOf(this.cur)); if (this.left <= 0 && !this.foes.some(f => !f.civil)) this.cleared();
  }
  update(dt) { super.update(dt); this.actors = this.actors.filter(a => { if (a.gone) a.remove(); return !a.gone; }); }
  good() { if (!this.eye) { const full = this.gauge >= 1; this.gauge = Math.min(1, this.gauge + .022 * this.gk); if (!full && this.gauge >= 1) play('gauge'); } } missed() { if (!this.eye) this.gauge = Math.max(0, this.gauge - .08); }
  /** デッドアイ：しばらく敵の動きが遅くなる */
  deadeye() { if (!this.live || this.eye || this.gauge < 1) return; this.eye = this.eyeMax = this.eyeLen; this.g.scale = .35; play('deadeye'); banner('DEAD EYE', '', 'eye', 1); document.querySelector('#stage').classList.add('deadeye'); }
  eyeOff() { this.eye = 0; this.gauge = 0; this.g.scale = 1; document.querySelector('#stage').classList.remove('deadeye'); }
  shot() {
    if (this.shield > 0) { this.shield--; play('ricochet'); this.w.shake = .6; flash('white'); } else { this.life--; flash('hurt'); play('hurt'); this.g.buzz(90); this.w.shake = 1.3; this.g.ses.combo = 0; this.g.combo(); } this.hudUp(); if (this.life > 0) return;
    this.phase = 'dead'; this.pick(null); for (const f of this.foes) { f.label.remove(); f.a.set('laugh'); } this.foes = []; this.eyeOff(); music(null); play('lose'); this.gun.show(false); this.w.toCam([.2, .3, 1.4], [0, 2.4, -12], 1, 46, 'out'); banner('町は落ちた', '', 'bad', 2.4); this.after(2.6, () => this.end({ wave: this.wave - 1, title: '力尽きた', sub: `第${this.wave}波で倒れた。${this.kills}人を倒した` }));
  }
  hit(f, chain) {
    const c = f.a.chest(); if (chain) { this.w.tracer(chain, c); play('ricochet'); } else this.gun.fire(c);
    if (f.civil) { f.a.die('back'); this.drop(f); this.money = Math.max(0, this.money - 200); this.g.ses.combo = 0; pop(this.w.project(c), '市民を撃った −$200', 'bad'); flash('hurt'); play('miss'); return; }
    if (--f.hp > 0) { f.a.hit(1); f.w = this.word(['medium'], 10); f.typer = new FlickTyper(f.w.k); f.label.w = f.w; f.el = 0; f.limit = (f.typer.strokesLeft * .8 * this.D.time + 3) * this.slow; this.pick(f); return; }
    f.a.die(one(['back', 'back', 'knees'])); this.kills++; const m = Math.round((12 + strokesOf(f.w.k) * 4) * (f.boss ? 8 : 1) * this.D.pay * this.pay * (this.ev === 'gold' ? 2 : 1) * (1 + Math.min(1, this.g.ses.combo / 60))); this.money += m; pop(this.w.project(c), `+$${m}`); this.drop(f);
    if (this.split && !chain && Math.random() < this.split) { const o = this.foes.find(q => !q.civil && !q.boss); if (o) this.hit(o, c); }
  }
  cleared() {
    this.phase = 'perk'; for (const f of [...this.foes]) { this.drop(f); f.a.root.visible = false; f.a.gone = true; } this.pick(null); if (this.eye) this.eyeOff(); const bonus = Math.round(this.wave * 25 * this.D.pay * this.pay); this.money += bonus; this.hudUp(); play('fanfare'); banner('守りきった', `ボーナス $${bonus}`, 'good', 1.3);
    this.after(1.5, () => this.g.choose(PERKS.filter(p => !(p.id === 'heal' && this.life >= 5)).sort(() => Math.random() - .5).slice(0, 3), p => { p.f(this); this.hudUp(); this.nextWave(); }));
  }
  dispose() { this.eyeOff(); hud.eye(null); super.dispose(); }
}

// ---------- 修行 ----------
const CANX = i => (i - 2) * .78;
export class Training extends Mode {
  constructor(g, o) { super(g); this.id = 'training'; this.L = LESSONS.find(l => l.id === o.lesson); this.i = 0; this.cans = []; this.fall = []; }
  start() {
    const w = this.w; w.setTime('noon'); w.show('range'); w.setCam([0, 1.75, .6], [0, 1.15, -8], 38); music('calm'); setWind(.05); hud.show(true); this.gun.snap(false); this.gun.show(true); for (let i = 0; i < 5; i++) this.can(i);
    const wk = this.L.id === 'weak' ? weakKana() : []; this.drills = makeDrills(this.L.id, wk); banner(this.L.name, this.L.id === 'weak' ? (wk.length >= 2 ? `今日の相手は ${wk.join(' ')}` : 'まだ記録が少ないので全部の文字から出題') : '時間制限なし。正確さを大事に', 'wave', 1.7); this.next();
  }
  can(i) { const o = this.w.get('world', 'can'); o.scale.setScalar(2.2); o.position.set(CANX(i), 1.295, -8.02); this.w.dyn.add(o); this.cans[i] = o; }
  target() { return this.cans[this.i % 5].getWorldPosition(V()).add(V(0, .2, 0)); }
  next() { const w = this.word = this.drills[this.i]; this.typer = new FlickTyper(w.k); panel.show(w, this.typer, false); keyboard.hint(this.typer.next); this.g.ses.gap(); this.gun.aim(this.target()); this.hudUp(); }
  hudUp() { hud.left(`<b>${Math.min(DRILLS, this.i + 1)}</b><small>/ ${DRILLS}</small>`); hud.right(`<small>正確さ</small> <b>${Math.round(this.g.ses.acc * 100)}%</b>`); hud.bar(this.i / DRILLS); }
  stroke(s) {
    if (this.over || this.fin) return; this.g.type(this.typer, s); this.hudUp(); if (!this.typer.done) return;
    const p = this.target(), k = this.i % 5; this.gun.fire(p, .8); play('can'); this.w.sparks(p, 8); this.fall.push({ o: this.cans[k], v: V(R(-1, 1), R(3, 4.5), -4), t: 0 }); this.after(.8, () => { if (!this.fin) this.can(k); }); this.i++; this.money += 4 * this.g.ses.acc;
    if (this.i >= DRILLS) { this.fin = true; panel.hide(); play('fanfare'); this.hudUp(); this.after(1, () => this.end({ title: '修行おわり', sub: this.L.name, lesson: this.L.id })); } else this.next();
  }
  tick(dt) { for (const f of this.fall) { f.t += dt; f.v.y -= 9 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x -= 9 * dt; f.o.rotation.z += 5 * dt; if (f.t > 1.5) f.o.removeFromParent(); } this.fall = this.fall.filter(f => f.t <= 1.5); }
}
export const MODES = { duel: Duel, defense: Defense, range: Range, training: Training };
