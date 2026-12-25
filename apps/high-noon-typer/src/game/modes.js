// 5つの遊び方
import * as THREE from 'three';
import { Actor, randomLook, coat } from './actors.js';
import { Typer } from './romaji.js';
import { pick, WORDS, LESSONS } from './words.js';
import { save, DIFF, recordKey, weakKeys } from './store.js';
import { play, music, setWind } from './audio.js';
import { Label, placeLabels, panel, banner, noBanner, letterbox, flash, pop, hud, screen, keyboardHTML, applyCss, kbNext, $, h } from './ui.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a, b) => a + Math.random() * (b - a), one = a => a[Math.floor(Math.random() * a.length)];

export const OUTLAWS = [
  { name: '酔いどれジム', en: 'WHISKEY JIM', prize: 100, hp: 2, spk: .8, lv: ['short'], time: 'noon', say: 'ヒック…　三つに見えるぜ、お前さんが。', look: { acc: ['hat_bowler', 'acc_hair', 'acc_beard', 'acc_neck'], col: { Shirt: '#a88a5a', Hat: '#4a3a30', Hair: '#a8552a', Beard: '#a8552a', Bandana: '#4c7a74', Pants: '#5a4a3a' } } },
  { name: '陽気なペドロ', en: 'PEDRO THE FAST TALKER', prize: 250, hp: 3, spk: .64, lv: ['short', 'short', 'medium'], time: 'noon', say: 'アミーゴ、墓石に刻む言葉は決めたか？', look: { acc: ['hat_sombrero', 'acc_hair', 'acc_mustache', 'acc_poncho'], col: { Hat: '#b8915a', Poncho: '#9a3a2a', Skin: '#a8744c', Hair: '#1a120e' } } },
  { name: '金庫破りのヴィンス', en: 'VAULT VINCE', prize: 500, hp: 3, spk: .52, lv: ['medium'], time: 'sunset', say: 'お前の命も、開けてみりゃ空っぽさ。', look: { acc: ['hat_bowler', 'acc_hair', 'acc_mask', 'acc_vest'], col: { Shirt: '#d8d0bc', Vest: '#2a2a30', Hat: '#1e1c1e', Bandana: '#22222a', Pants: '#2e2c30' } } },
  { name: '片目のコール', en: 'ONE-EYE COLE', prize: 900, hp: 3, spk: .42, lv: ['medium'], time: 'storm', say: '片目で足りる。お前を見るにはな。', feint: .35, look: { acc: ['hat_cowboy', 'acc_longhair', 'acc_patch', 'acc_mustache', 'acc_vest', 'acc_neck'], col: { Shirt: '#5a6a72', Vest: '#4a2e1c', Hat: '#2a211c', Hair: '#8a857c' } } },
  { name: '葬儀屋モーガン', en: 'UNDERTAKER MORGAN', prize: 1500, hp: 4, spk: .35, lv: ['medium', 'medium', 'long'], time: 'night', say: '寸法はもう測ってある。いい棺だぞ。', feint: .5, look: { acc: ['hat_bowler', 'acc_longhair', ...coat], col: { Shirt: '#c8c0ae', Coat: '#1c1b1f', Hat: '#161518', Hair: '#c8c4b8', Pants: '#1e1d20', Skin: '#c9ab90' } } },
  { name: '赤髭のブロック', en: 'REDBEARD BROCK', prize: 2400, hp: 4, spk: .295, lv: ['medium', 'long'], time: 'sunset', say: 'ガハハ！　でかい的に当ててみな！', feint: .5, look: { scale: 1.16, acc: ['hat_cowboy', 'acc_hair', 'acc_beard', 'acc_vest', 'acc_cigar'], col: { Shirt: '#4a5a44', Vest: '#5a3420', Hair: '#b4431c', Hat: '#6a4a2e' } } },
  { name: '毒蛇のキャシディ', en: 'VIPER CASSIDY', prize: 4000, hp: 4, spk: .245, lv: ['long', 'medium'], time: 'storm', say: '噛まれたと気づく頃には、終わってる。', feint: .65, look: { acc: ['hat_cowboy', 'acc_longhair', 'acc_mask', ...coat], col: { Shirt: '#3a4a34', Coat: '#3e4a36', Hat: '#2a3226', Bandana: '#7a9a3a', Hair: '#1c1612' } } },
  { name: '悪魔のディアブロ', en: 'EL DIABLO', prize: 8000, hp: 5, spk: .205, lv: ['long'], time: 'night', say: '……………。', feint: .7, look: { scale: 1.05, acc: ['hat_sombrero', 'acc_longhair', 'acc_mustache', 'acc_poncho', 'acc_cigar'], col: { Hat: '#15120f', Poncho: '#17151a', PonchoStripe: '#a8261c', Shirt: '#1a1a1c', Pants: '#19181a', Hair: '#0e0b0a', Skin: '#b88a68' } } },
];

class Mode {
  constructor(g) { this.g = g; this.w = g.world; this.gun = g.gun; this.t = 0; this.timers = []; this.actors = []; this.kills = 0; this.money = 0; this.score = 0; this.over = false; this.D = DIFF[save.diff]; }
  after(s, f) { this.timers.push({ at: this.t + s, f }); }
  actor(look, x, y, z, ry = 0) { const a = new Actor(this.w, look); a.root.position.set(x, y, z); a.root.rotation.y = ry; this.actors.push(a); return a; }
  update(dt) { this.t += dt; const due = this.timers.filter(q => q.at <= this.t); if (due.length) { this.timers = this.timers.filter(q => q.at > this.t); due.forEach(q => q.f()); } for (const a of this.actors) a.update(dt); this.actors = this.actors.filter(a => { if (a.gone) a.remove(); return !a.gone; }); this.tick(dt); }
  tick() {} key() {} special() {} result() { return {}; }
  dispose() { this.actors.forEach(a => a.remove()); this.actors = []; panel.hide(); noBanner(); letterbox(false); hud.show(false); $('#labels').innerHTML = ''; $('#kbwrap').innerHTML = ''; document.body.classList.remove('deadeye'); this.g.scale = 1; this.gun.show(false); this.gun.aim(null); }
  hurt() { flash('hurt'); play('hurt'); this.w.shake = 1.3; this.g.ses.combo = 0; }
  end(r) { if (this.over) return; this.over = true; this.g.finish(this.id, { kills: this.kills, money: this.money, score: this.score, ...r }); }
}

// ---------- 決闘 ----------
export class Duel extends Mode {
  constructor(g, o) { super(g); this.id = 'duel'; this.n = o.n; this.o = OUTLAWS[o.n]; }
  start() {
    const w = this.w, o = this.o; w.show('town'); w.setTime(o.time); setWind(w.dust ? .3 : .12); music('duel'); this.life = 3; this.hp = o.hp; this.hits = 0; this.best = 9; this.phase = 'intro';
    const e = this.e = this.actor(o.look, .25, 0, -7.6); e.set('ready', 4); e.stay = 99; e.receive(false); this.H = 1.68 * (o.look.scale || 1); letterbox(true); hud.show(false); this.gun.snap(false);
    w.setCam([-.25, this.H + .03, -6.35], [.22, this.H, -7.6], 27); w.toCam([.62, this.H - .04, -6.3], [.28, this.H, -7.6], 3.2, 23); banner(o.name, `${o.en}<br><q>${o.say}</q>`, 'name', 3.1); play('bell');
    this.after(3.1, () => this.wide());
  }
  wide() { if (this.phase !== 'intro') return; this.phase = 'wide'; noBanner(); this.e.receive(true); this.w.setCam([2.4, .55, 1.9], [.1, 1.15, -7], 46); this.w.toCam([0, 1.62, .4], [.2, 1.0, -7.6], 1.7, 42); this.after(1.5, () => { letterbox(false); hud.show(true); this.hudUp(); this.standoff(); }); }
  hudUp() { hud.lives(this.life, 3); hud.set({ right: `<small>${this.o.name}</small>` + Array.from({ length: this.o.hp }, (_, i) => `<i class="hp foe ${i < this.hp ? '' : 'off'}"></i>`).join(''), center: '' }); hud.bar(null); }
  standoff() { this.phase = 'wait'; this.typer = null; panel.hide(); this.gun.show(false); this.gun.aim(null); this.e.set('ready', 5); this.beat = 0; this.wait = R(1.5, 4.2); this.g.scale = 1; this.fake = this.o.feint && Math.random() < this.o.feint ? this.wait * .55 : 0; banner('……', '合図を待て', 'quiet', 0); }
  draw() {
    this.phase = 'draw'; const lv = one(this.o.lv), w = pick(save.lang, lv) || pick(save.lang, 'short'); this.word = w; this.typer = new Typer(w.k); this.el = 0; this.react = 0; const n = this.typer.rest.length; this.limit = (n * this.o.spk * this.D.time + .95) * (this.pen ? .75 : 1); this.pen = false;
    play('draw'); play('bell'); banner('抜け！', '', 'draw', .75); flash('white'); panel.show(w, this.typer); this.gun.show(true); this.gun.aim(this.e.chest()); this.w.toCam([0, 1.62, .1], [.2, 1.05, -7.6], .18, 39, 'out'); this.g.ses.gap();
  }
  tick(dt) {
    if (this.phase === 'wait') { this.wait -= dt; this.beat -= dt; if (this.beat <= 0) { play('heart'); this.beat = .95; } if (this.fake && this.wait < this.fake) { this.fake = 0; this.wait += .9; banner(one(['まだだ！', '抜くな！', 'ぬるい！', '抜けた…歯が']), '', 'fake', .8); play('tick'); } if (this.wait <= 0) this.draw(); }
    if (this.phase === 'draw') { this.el += dt; const k = this.el / this.limit; panel.time(1 - k); this.e.set(k < .4 ? 'ready' : k < .74 ? 'hip' : 'aim', 8); if (k >= 1) this.shot(); }
  }
  key(ch) {
    if (this.phase === 'wait') { if (/[a-z0-9]/.test(ch)) { this.phase = 'foul'; this.pen = true; play('miss'); banner('早すぎる！', '次は持ち時間が減る', 'foul', 1.3); this.e.set('laugh'); this.g.ses.combo = 0; this.after(1.6, () => this.standoff()); } return; }
    if (this.phase !== 'draw') return; if (!this.react && this.typer.accepts(ch)) this.react = this.el;
    const ok = this.g.type(this.typer, ch); panel.draw(); if (!ok) { panel.bad(); this.el += .12; return; } if (this.typer.done) this.win();
  }
  special(k) { if (k === 'Enter' && this.phase === 'intro') { this.timers = []; this.wide(); } }
  win() {
    this.phase = 'hit'; panel.hide(); const c = this.e.chest(); this.gun.fire(c, 1.3); this.hp--; this.hits++; this.best = Math.min(this.best, this.el); this.hudUp(); const tm = `${this.el.toFixed(2)}秒　最初の一打 ${this.react.toFixed(2)}秒`;
    if (this.hp > 0) { this.e.hit(one([-1, 1])); this.e.set('ready', 5); banner('命中', tm, 'good', 1.5); this.after(1.7, () => this.standoff()); return; }
    this.phase = 'end'; this.kills = 1; letterbox(true); hud.show(false); music(null); this.g.scale = .22; this.e.die('back'); this.gun.show(false); this.w.setCam([-2.1, .7, -4.6], [.2, 1.1, -7.6], 40); this.w.toCam([-2.7, 1.2, -4.2], [.2, .5, -8.4], 2.6, 42); setTimeout(() => { this.g.scale = 1; }, 1500);
    this.after(.95, () => { play('fanfare'); banner('勝負あり', tm, 'good', 2.6); }); const first = save.duel[save.diff] <= this.n; this.money = Math.round(this.o.prize * this.D.pay * (first ? 1 : .35) + (this.life === 3 ? this.o.prize * .2 : 0));
    this.after(3.6, () => { save.duel[save.diff] = Math.max(save.duel[save.diff], this.n + 1); this.end({ clear: true, noHit: this.life === 3, title: '捕らえた', sub: `${this.o.name} — 最速 ${this.best.toFixed(2)}秒`, best: this.best, n: this.n }); });
  }
  shot() {
    this.phase = 'shot'; panel.hide(); this.e.set('aim', 30); this.e.update(.1); this.e.shoot(this.w.camera.getWorldPosition(V())); this.life--; this.hurt(); this.hudUp(); const need = this.typer.rest;
    if (this.life > 0) { banner('撃たれた', `あと「${need}」だった`, 'bad', 1.6); this.after(1.9, () => this.standoff()); return; }
    this.phase = 'end'; music(null); play('lose'); letterbox(true); hud.show(false); this.gun.show(false); this.w.toCam([.5, .22, .3], [.3, 1.5, -7.6], .9, 46, 'out'); this.after(.6, () => { this.e.set('laugh', 5); banner('敗北', '', 'bad', 2.4); }); this.after(3, () => this.end({ clear: false, title: '土をなめた', sub: `${this.o.name} の残り体力 ${this.hp}`, n: this.n }));
  }
}

// ---------- 防衛戦 ----------
const SPOTS = [ // 位置、登場時のずれ、向き
  { p: [-2.9, 0, -10.7], f: [0, -1.5, 0] }, { p: [3.4, 0, -12.9], f: [0, -1.5, 0] }, { p: [.3, 0, -15], f: [-5.5, 0, -1], walk: 1 }, { p: [4.4, 0, -21.9], f: [0, -1.5, 0] }, { p: [-3.2, 0, -19.5], f: [-2.6, 0, 0], walk: 1 }, { p: [1.4, 0, -25], f: [4, 0, 0], walk: 1 },
  { p: [-6.75, 3.32, -9.4], f: [-1.7, 0, 0], hi: 1, walk: 1 }, { p: [6.75, 3.32, -14.4], f: [1.7, 0, 0], hi: 1, walk: 1 }, { p: [-6.9, 3.4, -18], f: [-1.4, -1.2, 0], hi: 1 }, { p: [6.9, 3.4, -21.6], f: [1.4, -1.2, 0], hi: 1 },
];
const PERKS = [
  { id: 'time', name: '早撃ちの手袋', d: '敵が撃つまでの時間が15%のびる', f: m => { m.slow *= 1.15; } }, { id: 'heal', name: 'ウイスキー', d: '体力を2つ回復する', f: m => { m.life = Math.min(5, m.life + 2); } }, { id: 'shield', name: '鉄の胸当て', d: '次の銃弾を2発まで防ぐ', f: m => { m.shield += 2; } },
  { id: 'split', name: '跳弾', d: '1人倒すたび、35%の確率で近くの敵も倒す', f: m => { m.split += .35; } }, { id: 'pay', name: '賞金倍増の手配書', d: 'もらえる賞金が50%増える', f: m => { m.pay *= 1.5; } }, { id: 'gauge', name: '鷹の目', d: 'デッドアイが1.5倍早くたまる', f: m => { m.gk *= 1.5; } }, { id: 'long', name: '静かな呼吸', d: 'デッドアイが3秒長く続く', f: m => { m.eyeLen += 3; } },
];
class Gallery extends Mode { // 複数の的から頭文字で狙いを選ぶ共通部分
  constructor(g) { super(g); this.foes = []; this.cur = null; this.eye = 0; this.gauge = 0; this.gk = 1; this.eyeLen = 6; }
  freeWord(lv) { const used = new Set(); this.foes.forEach(f => f.typer.firstKeys().forEach(k => used.add(k))); const free = w => ![...new Typer(w.k).firstKeys()].some(k => used.has(k)); return pick(save.lang, lv, free) || pick(save.lang, 'short', free) || pick(save.lang, 'medium', free); }
  key(ch) {
    if (this.lockKeys) return; let c = this.cur; if (!c) { c = this.foes.find(f => !f.dead && f.typer.accepts(ch)); if (!c) { this.g.missKey(null); this.gauge = Math.max(0, this.gauge - .06); return; } this.cur = c; c.label.lock(true); this.g.ses.gap(); }
    const ok = this.g.type(c.typer, ch); c.label.draw(); this.gun.aim(this.aimOf(c)); if (!ok) { c.label.bad(); this.gauge = Math.max(0, this.gauge - .08); return; } if (!this.eye) this.gauge = Math.min(1, this.gauge + .013 * this.gk); if (!this.full && this.gauge >= 1) { this.full = true; play('gauge'); } if (c.typer.done) { this.cur = null; this.down(c); }
  }
  special(k) { if (k === 'Backspace' && this.cur) { this.cur.label.lock(false); this.cur.typer.reset(); this.cur.label.draw(); this.cur = null; play('ui'); } if (k === 'Enter' && this.gauge >= 1 && !this.eye) { this.eye = this.eyeLen; this.eyeMax = this.eyeLen; this.full = false; play('deadeye'); document.body.classList.add('deadeye'); banner('DEAD EYE', '', 'eye', 1); } }
  eyeTick(raw) { if (this.eye > 0) { this.eye = Math.max(0, this.eye - raw); this.gauge = this.eye / this.eyeMax; this.g.scale = .35; if (!this.eye) { this.g.scale = 1; this.gauge = 0; document.body.classList.remove('deadeye'); } } hud.gauge(this.gauge, this.gauge >= 1 && !this.eye, this.eye > 0); }
  drop(f) { f.label.remove(); f.dead = true; this.foes = this.foes.filter(q => q !== f); if (this.cur === f) this.cur = null; }
}
export class Defense extends Gallery {
  constructor(g) { super(g); this.id = 'defense'; this.life = 5; this.shield = 0; this.slow = 1; this.split = 0; this.pay = 1; this.wave = 0; this.perks = []; }
  start() { this.w.show('town'); this.w.setTime('noon'); this.w.setCam([0, 2.3, 6], [0, 2, -12], 54); this.w.toCam([0, 1.95, 2.2], [0, 1.75, -12], 1.6, 54); music('fight'); setWind(.05); hud.show(true, true); this.gun.snap(false); this.gun.show(true); this.nextWave(); }
  nextWave() {
    const n = ++this.wave; this.ev = null; let tm = ['noon', 'noon', 'sunset', 'sunset', 'night', 'night'][(n - 1) % 6], txt = ''; if (n >= 3 && n % 5 !== 0) { this.ev = one(['storm', 'gold', null, 'rush']); } if (this.ev === 'storm') { tm = 'storm'; txt = '砂嵐：見通しが悪い'; } if (this.ev === 'gold') txt = '大物の群れ：賞金2倍'; if (this.ev === 'rush') txt = '奇襲：短い単語が次々と'; this.boss = n % 5 === 0; if (this.boss) txt = '親玉が来る';
    if (this.w.time !== tm) this.w.setTime(tm); setWind(tm === 'storm' ? .3 : .06); this.left = Math.min(24, 4 + Math.floor(n * 1.6) + (this.ev === 'rush' ? 4 : 0)); this.max = Math.min(5, 2 + Math.floor((n - 1) / 3)); this.cool = 1.6; this.phase = 'fight'; this.lockKeys = false; banner(`第${n}波`, txt, 'wave', 1.7); play('bell'); this.hudUp();
  }
  hudUp() { hud.lives(this.life, 5, this.shield); hud.set({ center: `第${this.wave}波　残り ${this.left + this.foes.filter(f => !f.civil).length}`, right: `<b>$${this.money}</b>` }); hud.bar(null); }
  spawn() {
    const used = this.foes.map(f => f.s), s = one(SPOTS.filter(q => !used.includes(q))); if (!s) return; const n = this.wave, civ = n >= 2 && Math.random() < .13 && !this.foes.some(f => f.civil) && this.left > 1, boss = this.boss && this.left === 1; if (boss && this.foes.length) return;
    const lv = civ ? 'short' : boss ? 'long' : this.ev === 'rush' ? 'short' : Math.random() < Math.min(.75, (n - 1) * .13) ? (n >= 6 && Math.random() < .25 ? 'long' : 'medium') : 'short', w = this.freeWord(lv); if (!w) return;
    const look = randomLook(civ ? 'civil' : 'bandit'); if (boss) look.scale = 1.2; const sp = boss ? SPOTS[2] : s, a = this.actor(look, ...sp.p); a.root.rotation.y = Math.atan2(0 - sp.p[0], 2 - sp.p[2]); if (civ) { a.noGun = true; a.set('hands'); }
    const ty = new Typer(w.k), spk = Math.max(.24, .98 - .05 * n) * this.D.time, f = { a, w, typer: ty, s: sp, civil: civ, el: 0, in: 0, hp: boss ? 3 : 1, boss, limit: civ ? 4.8 : (ty.rest.length * spk + 3.2) * this.slow }; f.label = new Label(w, ty, civ ? 'civil' : boss ? 'boss' : ''); f.label.el.classList.add('new'); this.foes.push(f); if (!civ) this.left--; this.hudUp();
  }
  aimOf(f) { return f.a.chest(); }
  tick(dt) {
    this.eyeTick(this.g.raw); const items = [];
    if (this.phase === 'fight') { this.cool -= dt; if (this.left > 0 && this.foes.length < this.max && this.cool <= 0) { this.spawn(); this.cool = Math.max(.35, 1.5 - this.wave * .1) * (this.ev === 'rush' ? .6 : 1); } if (this.left <= 0 && !this.foes.length) this.cleared(); }
    for (const f of [...this.foes]) {
      f.in = Math.min(1, f.in + dt / .55); const k = 1 - (1 - f.in) ** 3, s = f.s; f.a.root.position.set(s.p[0] + s.f[0] * (1 - k), s.p[1] + s.f[1] * (1 - k), s.p[2] + s.f[2] * (1 - k)); f.a.walk = s.walk ? 1 - f.in : 0; f.el += dt; const q = f.el / f.limit; if (!f.civil) f.a.set(q < .25 ? 'ready' : q < .6 ? 'hip' : 'aim', 6); f.label.time(1 - q);
      if (q >= 1) { if (f.civil) { const p = this.w.project(f.a.headPos()); pop(p.x, p.y, '見逃した +$30', 'good'); this.money += 30; this.drop(f); f.a.root.visible = false; this.w.dustPuff(f.a.root.position, 8); f.a.gone = true; } else { f.a.shoot(this.w.camera.getWorldPosition(V())); f.el = f.limit * .45; this.gotShot(); if (this.over || this.phase === 'dead') return; } }
      else items.push({ l: f.label, p: this.w.project(f.a.headPos().add(V(0, .42, 0))) });
    } placeLabels(items);
  }
  gotShot() { if (this.shield > 0) { this.shield--; play('ricochet'); this.w.shake = .6; flash('white'); } else { this.life--; this.hurt(); } this.hudUp(); if (this.life <= 0) { this.phase = 'dead'; this.lockKeys = true; this.foes.forEach(f => { f.label.remove(); f.a.set('laugh'); }); this.foes = []; this.eye = 0; this.g.scale = 1; document.body.classList.remove('deadeye'); music(null); play('lose'); this.gun.show(false); this.w.toCam([.3, .3, 2.2], [0, 2.4, -12], 1, 54, 'out'); banner('町は落ちた', '', 'bad', 2.4); this.after(2.8, () => this.end({ wave: this.wave - 1, title: `第${this.wave}波で力尽きた`, sub: `${this.kills}人を倒した`, score: this.money })); } }
  down(f, chain) {
    const c = f.a.chest(); if (!chain) this.gun.fire(c); else { this.w.tracer(chain, c); play('ricochet'); }
    if (f.civil) { this.drop(f); f.a.die('back'); this.money = Math.max(0, this.money - 200); this.g.ses.combo = 0; const p = this.w.project(c); pop(p.x, p.y, '市民を撃った −$200', 'bad'); flash('hurt'); play('miss'); this.hudUp(); return; }
    if (--f.hp > 0) { f.a.hit(1); const w = this.freeWord('medium') || f.w; f.w = w; f.typer = new Typer(w.k); f.label.w = w; f.label.ty = f.typer; f.label.lock(false); f.label.draw(); f.el = 0; f.limit = (f.typer.rest.length * .4 * this.D.time + 2.4) * this.slow; return; }
    this.drop(f); if (f.s.hi) f.a.die('fall'); else f.a.die('back'); this.kills++; const m = Math.round((12 + f.typer.typed.length * 2.2) * (f.boss ? 8 : 1) * this.D.pay * this.pay * (this.ev === 'gold' ? 2 : 1) * (1 + Math.min(1, this.g.ses.combo / 100))); this.money += m; const p = this.w.project(c); pop(p.x, p.y, `+$${m}`, 'good');
    if (this.split && !chain && Math.random() < this.split) { const o = this.foes.filter(q => !q.civil && !q.boss && q !== this.cur).sort((a, b) => a.a.root.position.distanceTo(f.a.root.position) - b.a.root.position.distanceTo(f.a.root.position))[0]; if (o) this.down(o, c); } this.hudUp();
  }
  cleared() {
    this.phase = 'perk'; this.lockKeys = true; const bonus = Math.round(this.wave * 25 * this.D.pay * this.pay); this.money += bonus; this.hudUp(); play('fanfare'); banner('守りきった', `ボーナス $${bonus}`, 'good', 1.3);
    this.after(1.5, () => { const c = PERKS.filter(p => !(p.id === 'heal' && this.life >= 5)).sort(() => Math.random() - .5).slice(0, 3); this.g.hold = true; screen.open(`<div class="perks"><h2>次の波に備える</h2><div class="pk">${c.map((p, i) => `<button data-go="${p.id}" data-n="${i + 1}"><b>${i + 1}</b><strong>${p.name}</strong><span>${p.d}</span></button>`).join('')}</div><p class="hint">数字キーで選ぶ</p></div>`, 'overlay', { go: id => { const p = PERKS.find(q => q.id === id); p.f(this); screen.close(); this.g.hold = false; this.g.clearInput(); this.hudUp(); this.nextWave(); }, back: () => {} }); });
  }
}

// ---------- 射撃場 ----------
export class Range extends Gallery {
  constructor(g) { super(g); this.id = 'range'; this.left = 60; this.slots = [-3.7, -1.85, 0, 1.85, 3.7].map((x, i) => ({ x, i, f: null, cool: i * .12 })); this.fly = 5; }
  start() { this.w.show('range'); this.w.setTime(one(['noon', 'sunset'])); this.w.setCam([0, 2.6, 4], [0, 1.6, -9], 48); this.w.toCam([0, 1.75, .2], [0, 1.62, -8], 1.3, 46); music('range'); setWind(.05); hud.show(true, true); this.gun.snap(false); this.gun.show(true); this.ready = 2.2; this.lockKeys = true; banner('60秒', '瓶を撃ちまくれ。金の瓶は残り時間が3秒のびる', 'wave', 1.9); this.hudUp(); }
  hudUp() { hud.set({ lives: '', center: `<b class="${this.left < 10 ? 'hot' : ''}">${Math.ceil(this.left)}</b>`, right: `<b>${this.score.toLocaleString()}</b><small>点　×${this.mult}</small>` }); hud.bar(this.left / 60); }
  get mult() { return Math.min(5, 1 + Math.floor(this.g.ses.combo / 20)); }
  aimOf(f) { return f.o.getWorldPosition(V()).add(V(0, .36, 0)); }
  add(kind, slot) { const lv = kind === 'gold' ? 'medium' : kind === 'green' ? (Math.random() < .45 ? 'medium' : 'short') : 'short', w = this.freeWord(lv); if (!w) return; const o = this.w.get('world', 'bottle_' + kind); o.scale.setScalar(2.1); this.w.dyn.add(o); const ty = new Typer(w.k), f = { o, kind, w, typer: ty, slot, el: 0, limit: slot ? (kind === 'gold' ? 7 * this.D.time : 1e9) : 4.4 * Math.min(1.4, this.D.time) }; if (slot) { slot.f = f; o.position.set(slot.x, 1.295, -8.02); } else { f.dir = Math.random() < .5 ? 1 : -1; } f.label = new Label(w, ty, kind === 'gold' ? 'gold' : !slot ? 'fly' : ''); this.foes.push(f); }
  rm(f) { this.drop(f); f.o.removeFromParent(); if (f.slot) { f.slot.f = null; f.slot.cool = R(.15, .5); } }
  tick(dt) {
    this.eyeTick(this.g.raw); if (this.ready > 0) { this.ready -= dt; if (this.ready <= 0) { this.lockKeys = false; play('bell'); } } else if (!this.over && this.left > 0) { const b = Math.ceil(this.left); this.left -= dt; if (this.left < 5 && Math.ceil(this.left) < b) play('tick'); if (this.left <= 0) { this.left = 0; this.lockKeys = true; [...this.foes].forEach(f => this.rm(f)); this.eye = 0; this.g.scale = 1; document.body.classList.remove('deadeye'); music(null); play('bell'); banner('そこまで', '', 'wave', 1.6); this.after(1.8, () => { this.money = Math.round(this.score / 12 * this.D.pay); this.end({ title: '射撃場の記録', sub: `瓶を${this.kills}本割った`, kills: 0, bottles: this.kills }); }); } }
    if (this.left > 0 && this.ready < 1.2) { for (const s of this.slots) if (!s.f && (s.cool -= dt) <= 0) { const r = Math.random(); this.add(r < .09 && !this.foes.some(f => f.kind === 'gold') ? 'gold' : r < .45 ? 'green' : 'brown', s); } if (this.ready <= 0 && (this.fly -= dt) <= 0) { this.fly = R(4, 7); this.add('green', null); } }
    const items = []; for (const f of [...this.foes]) { f.el += dt; const k = f.el / f.limit; if (k >= 1) { this.w.dustPuff(f.o.position, 4, .3); this.rm(f); continue; } if (!f.slot) { f.o.position.set(f.dir * (-5 + 10 * k), 1.1 + 4 * 2.1 * k * (1 - k), -8.6); f.o.rotation.z = f.el * 4 * f.dir; } else f.o.position.y = 1.295 + Math.max(0, .25 - f.el) * 1.6; f.label.time(f.limit > 1e8 ? 1 : 1 - k); const p = this.w.project(f.o.position.clone().add(V(0, f.slot ? .84 : .9, 0))); if (f.slot && f.slot.i % 2) p.y -= 74; items.push({ l: f.label, p }); } placeLabels(items); this.hudUp();
  }
  down(f) { const p = this.aimOf(f); this.gun.fire(p); this.w.shatter(p, { brown: '#9a5a20', green: '#3f9a5a', gold: '#ffc23a' }[f.kind], 20); play('glass'); const s = Math.round(f.typer.typed.length * 14 * this.mult * (f.kind === 'gold' ? 3 : f.slot ? 1 : 2) * (this.eye ? 2 : 1)); this.score += s; this.kills++; const q = this.w.project(p); pop(q.x, q.y, `+${s}`, f.kind === 'gold' ? 'gold' : 'good'); if (f.kind === 'gold') { this.left = Math.min(60, this.left + 3); play('coin'); } this.rm(f); this.hudUp(); }
}

// ---------- 列車追跡 ----------
export class Chase extends Mode {
  constructor(g) { super(g); this.id = 'chase'; this.stage = 0; this.gap = 26; this.MAX = 60; }
  start() {
    const w = this.w; w.show('rail'); w.setTime(one(['noon', 'sunset', 'sunset'])); w.speed = 17; music('chase'); setWind(.22); play('whistle'); this.cars = [...w.cars].reverse(); this.stops = [...this.cars.map(c => ({ z: c.z, y: c.y })), { z: 1.75, y: 3.44, loco: true }]; this.foes = this.stops.map((s, i) => { const a = this.actor(randomLook(), R(-.5, .3), s.y, s.z + R(-.6, .6), Math.PI / 2 - .5); a.set('ready'); a.stay = 1.6; return a; });
    this.zc = this.stops[0].z + 16; this.lx = 0; this.place(1); w.setCam([13, 5.5, this.zc + 12], [0, 2.2, this.zc - 14], 50); hud.show(true); this.gun.snap(false); this.phase = 'in'; banner('列車を止めろ', '文を打つほど馬が速くなる。離されたら終わり', 'wave', 2.6); this.after(1.2, () => { this.phase = 'go0'; }); this.after(2.6, () => { this.gun.show(true); this.phrase(); }); this.hudUp();
  }
  place(e) { const s = this.stops[Math.min(this.stage, 5)], want = s.z + 3.2 + this.gap * .26; this.zc += (want - this.zc) * e; const w = this.w; w.horse.position.x = 5.2; w.horse.position.z = this.zc - .15; }
  phrase() { const w = pick(save.lang, this.stage < 2 ? 'long' : 'sentence'); this.word = w; this.typer = new Typer(w.k); panel.show(w, this.typer, 'chase'); this.phase = 'type'; this.g.ses.gap(); this.foes[this.stage]?.set('aim', 3); this.shotT = R(3, 5); }
  duck() { this.phase = 'duck'; const w = pick(save.lang, 'short'); this.typer = new Typer(w.k); this.word = w; this.dk = 0; this.dl = (this.typer.rest.length * .42 + 1.5) * this.D.time; panel.show(w, this.typer, 'duck'); banner('伏せろ！', '低い枝だ', 'draw', .9); play('draw'); this.g.ses.gap(); }
  hudUp() { hud.set({ lives: `<small>車両</small><b>${Math.min(6, this.stage + 1)}</b><small>/ 6</small>`, center: `<small>列車との距離</small>`, right: `<b>$${this.money}</b>` }); hud.bar(1 - this.gap / this.MAX); }
  tick(dt) {
    const w = this.w; this.hoofT = (this.hoofT || 0) - dt; if (w.speed > 3 && this.hoofT <= 0) { this.hc = ((this.hc || 0) + 1) % 4; this.hoofT = [.075, .075, .15, .19][this.hc]; play('hoof', .5); if (this.hc % 2 === 0) play('chuff'); }
    if (this.phase === 'type') { this.gap += dt * (1.75 + this.stage * .16) / this.D.time; panel.time(1 - this.gap / this.MAX); this.shotT -= dt; if (this.shotT <= 0) { this.shotT = R(3, 5.5); const f = this.foes[this.stage]; if (f?.st === 'live') { f.shoot(w.horse.position.clone().add(V(R(-1.5, 1.5), R(.6, 3), -2))); play('ricochet'); } } if (this.gap >= this.MAX) this.lost(); }
    if (this.phase === 'duck') { this.dk += dt; panel.time(1 - this.dk / this.dl); if (this.dk >= this.dl) { panel.hide(); this.hurt(); this.gap = Math.min(this.MAX - 6, this.gap + 13); banner('ぶつかった', '距離が開いた', 'bad', 1); this.phase = 'gap'; this.after(.9, () => this.phrase()); } }
    if (!this.done && this.phase !== 'in') { this.place(1 - Math.exp(-2.6 * dt)); const s = this.stops[Math.min(this.stage, 5)], c = w.cam, dk = this.phase === 'duck' ? -.35 : 0, e = 1 - Math.exp(-(this.phase === 'go0' ? 2.4 : 6) * dt); this.ff = Math.min(1, (this.ff || 0) + dt * .6); const m = Math.max(e, this.ff >= 1 ? 1 : e); c.pos.lerp(V(5.25, 2.95 + dk, this.zc + .75), m); c.look.lerp(V(.6, 2.55, Math.min(this.zc - 6, s.z - 1)), 1 - Math.exp(-3 * dt)); c.fov += (54 - c.fov) * e; }
    const f = this.foes[this.stage]; if (f && this.phase === 'type') this.gun.aim(f.chest()); this.hudUp();
  }
  key(ch) {
    if (this.phase !== 'type' && this.phase !== 'duck') return; const ok = this.g.type(this.typer, ch); panel.draw(); if (this.phase === 'duck') { if (!ok) panel.bad(); else if (this.typer.done) { panel.hide(); this.gap = Math.max(4, this.gap - 6); banner('かわした', '', 'good', .8); play('ricochet'); this.phase = 'gap'; this.after(.8, () => this.phrase()); } return; }
    if (!ok) { panel.bad(); this.gap += 1.3; return; } this.gap = Math.max(3, this.gap - 1.02); if (this.typer.done) this.kill();
  }
  kill() {
    panel.hide(); const f = this.foes[this.stage]; this.gun.fire(f.chest(), 1.1); f.die('train'); this.kills++; this.money += Math.round((60 + this.stage * 35) * this.D.pay); this.stage++; this.phase = 'gap'; if (this.stage >= 6) { this.win(); return; } this.gap = Math.min(this.gap + 9, 34); banner(['見張りを倒した', '次の車両へ', '半分まで来た', '機関車が見えた', '残るは親玉だけ'][this.stage - 1], '', 'good', 1.1); if (this.stage === 2 || this.stage === 4) this.after(1.3, () => this.duck()); else this.after(1.3, () => this.phrase());
  }
  win() { this.done = true; const w = this.w; this.money += Math.round(300 * this.D.pay); music(null); play('whistle'); play('fanfare'); letterbox(true); this.gun.show(false); hud.show(false); w.toCam([10, 3.4, -15], [0, 2, 0], 2.6, 46); banner('列車を止めた', '', 'good', 3); const s0 = w.speed; for (let i = 1; i <= 30; i++) this.after(i * .1, () => { w.speed = s0 * (1 - i / 30); if (i % 3 === 0) w.smoke(V(1.2, .4, -2 - i % 5), 5, { s1: 1.6, k: 2 }); }); this.after(4, () => this.end({ clear: true, title: '列車を止めた', sub: '町の金は守られた', score: this.money })); }
  lost() { this.phase = 'end'; this.done = true; panel.hide(); music(null); play('lose'); play('whistle'); letterbox(true); this.gun.show(false); this.w.toCam([6, 3, this.zc + 6], [0, 2, this.zc - 30], 2, 46); banner('逃げられた', '', 'bad', 2.4); for (let i = 1; i < 60; i++) this.after(i * .045, () => { this.w.train.position.z -= i * .05; }); this.after(3, () => this.end({ clear: false, title: '列車は地平線の向こう', sub: `${this.stage}両目まで進んだ`, score: this.money })); }
  dispose() { super.dispose(); this.w.train.position.z = 0; this.w.speed = 0; }
}

// ---------- 修行 ----------
export class Training extends Mode {
  constructor(g, o) { super(g); this.id = 'training'; this.L = LESSONS.find(l => l.id === o.lesson); this.N = 20; this.i = 0; }
  start() {
    this.w.show('range'); this.w.setTime('noon'); this.w.setCam([0, 1.75, .6], [0, 1.0, -8], 44); music('calm'); setWind(.05); hud.show(true); this.gun.snap(false); this.gun.show(true); $('#kbwrap').innerHTML = keyboardHTML(); applyCss($('#kbwrap')); const wk = weakKeys(); this.wk = wk.map(k => k[0]); this.cans = []; for (let i = 0; i < 5; i++) this.can(i); banner(this.L.name, this.L.id === 'weak' ? (this.wk.length ? `今日の相手は ${this.wk.join(' ').toUpperCase()}` : 'まだ記録が少ないので、全部のキーから出題') : '時間制限なし。正確さを大事に', 'wave', 1.6); this.next();
  }
  can(i) { const o = this.w.get('world', 'can'); o.scale.setScalar(2.2); o.position.set(-2.6 + i * 1.3, 1.295, -8.02); this.w.dyn.add(o); this.cans[i] = o; }
  drill() { const ks = this.L.keys || (this.wk.length ? this.wk.join('') : 'abcdefghijklmnopqrstuvwxyz'); if (this.L.id === 'weak' && this.wk.length && Math.random() < .6) { const w = pick(save.lang, one(['short', 'medium']), q => { const r = new Typer(q.k).rest; return this.wk.some(k => r.includes(k)); }); if (w) return w; } let s = ''; const n = 5 + Math.floor(Math.random() * 3); while (s.length < n) { const c = ks[Math.floor(Math.random() * ks.length)]; if (c !== s.at(-1) || ks.length < 3) s += c; } return { t: s, k: s }; }
  next() { const w = this.drill(); this.word = w; this.typer = new Typer(w.k); panel.show(w, this.typer, 'train'); this.g.ses.gap(); kbNext($('#kbwrap'), this.typer.rest[0]); this.gun.aim(this.target()); this.hudUp(); }
  target() { return this.cans[this.i % 5].getWorldPosition(V()).add(V(0, .2, 0)); }
  hudUp() { const s = this.g.ses; hud.set({ lives: `<b>${Math.min(this.N, this.i + 1)}</b><small>/ ${this.N}</small>`, center: '', right: `<small>正確さ</small><b>${Math.round(s.acc * 100)}%</b>` }); hud.bar(this.i / this.N); }
  key(ch) { if (this.over || this.fin) return; const ok = this.g.type(this.typer, ch); panel.draw(); if (!ok) panel.bad(); kbNext($('#kbwrap'), this.typer.rest[0]); this.hudUp(); if (this.typer.done) { const p = this.target(), k = this.i % 5; this.gun.fire(p, .8); play('can'); this.w.sparks(p, 8); const o = this.cans[k]; this.fall = this.fall || []; this.fall.push({ o, v: V(R(-1, 1), R(3, 4.5), -4), t: 0 }); this.after(.8, () => { if (!this.fin) this.can(k); }); this.i++; this.money += Math.round(4 * this.g.ses.acc); if (this.i >= this.N) { this.fin = true; panel.hide(); play('fanfare'); this.after(1, () => this.end({ title: '修行おわり', sub: this.L.name })); } else this.next(); } }
  tick(dt) { for (const f of this.fall || []) { f.t += dt; f.v.y -= 9 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x -= 9 * dt; f.o.rotation.z += 5 * dt; if (f.t > 1.5) f.o.removeFromParent(); } this.fall = (this.fall || []).filter(f => f.t <= 1.5); }
}
export const MODES = { duel: Duel, defense: Defense, range: Range, chase: Chase, training: Training };
