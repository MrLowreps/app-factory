import * as THREE from 'three';
import { World } from './world.js';
import { Actor, FPGun, coat } from './actors.js';
import { MODES, OUTLAWS } from './modes.js';
import { LESSONS } from './words.js';
import { keyChar } from './romaji.js';
import { initAudio, play, music, setVolume, setWind, pauseAudio } from './audio.js';
import { save, persist, resetAll, storageOK, DIFF, GUNS, ACH, rank, daily, recordKey, weakKeys, finish } from './store.js';
import { $, h, screen, toast, hud, keyboardHTML } from './ui.js';
const money = n => '$' + Math.round(n).toLocaleString();

class Session {
  constructor() { this.keys = 0; this.miss = 0; this.active = 0; this.last = 0; this.combo = 0; this.maxCombo = 0; }
  gap() { this.last = 0; }                                     // 単語の切れ目。考える時間は速さに数えない
  hit(now) { this.keys++; this.active += this.last ? Math.min(1.5, now - this.last) : .18; this.last = now; this.maxCombo = Math.max(this.maxCombo, ++this.combo); }
  bad() { this.miss++; this.combo = 0; }
  get acc() { return this.keys + this.miss ? this.keys / (this.keys + this.miss) : 1; } get kpm() { return this.active > 1 ? Math.round(this.keys / this.active * 60) : 0; }
}
class Game {
  constructor() { this.scale = 1; this.raw = 0; this.state = 'load'; this.mode = null; this.hold = false; this.queue = []; this.clock = 0; }
  async boot() {
    if (!document.createElement('canvas').getContext('webgl2')) { $('#load p').textContent = 'このブラウザでは3D表示（WebGL2）が使えません。Chrome か Edge の最新版で開いてください。'; return; }
    await Promise.all(['40px Rye', '800 40px "Kaisei Tokumin"', '700 20px "Zilla Slab"'].map(f => document.fonts.load(f, 'A早撃ち').catch(() => {})));
    this.world = new World($('#game')); try { await this.world.load(k => { $('#load i').style.transform = `scaleX(${k})`; }); } catch (e) { console.error(e); $('#load p').textContent = 'モデルを読み込めませんでした。通信を確かめて、ページを再読み込みしてください。'; return; }
    this.gun = new FPGun(this.world); this.portraits(); setVolume(save.sfx, save.mus); $('#load').remove(); this.state = 'menu'; this.menu();
    addEventListener('keydown', e => this.onKey(e)); addEventListener('pointerdown', () => { initAudio(); }); addEventListener('blur', () => { if (this.state === 'play' && !this.hold && !this.mode.over) this.pause(); });
    let last = performance.now(); const loop = now => { const raw = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; this.step(raw); this.world.render(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  step(raw) { this.raw = raw; if (this.state === 'pause') return; const dt = raw * this.scale; this.clock += raw; if (this.state === 'play' && !this.hold) this.mode.update(dt); if (this.hero) this.hero.update(raw); this.gun.update(raw); this.world.update(this.hold ? raw * .3 : dt, raw); }
  portraits() {
    const w = this.world, r = w.renderer, sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 5 / 6, .1, 20); w.setTime('noon'); sc.environment = w.scene.environment; sc.environmentIntensity = .4; sc.background = new THREE.Color('#cdb182'); sc.add(new THREE.HemisphereLight('#fff4dc', '#9a7048', 1.5)); const l = new THREE.DirectionalLight('#fff', 3.2); l.position.set(-3, 4, 5); sc.add(l); const pr = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(300, 360, false);
    const shade = new THREE.MeshBasicMaterial({ color: '#2a1a10' }); this.pics = OUTLAWS.map(o => { const a = new Actor(w, o.look); a.root.removeFromParent(); sc.add(a.root); a.root.rotation.y = .22; a.update(.01); const y = 1.62 * (o.look.scale || 1); cam.position.set(0, y, 2.9); cam.lookAt(0, y, 0); const snap = () => { r.render(sc, cam); return r.domElement.toDataURL('image/jpeg', .88); }; const u = snap(); sc.overrideMaterial = shade; const v = snap(); sc.overrideMaterial = null; a.remove(); return [u, v]; }); r.setPixelRatio(pr); w.resize();
  }
  // ---- 入力 ----
  onKey(e) {
    initAudio(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.state !== 'play' || this.hold) { screen.key(e); return; } if (e.key === 'Escape') { e.preventDefault(); if (!this.mode.over) this.pause(); return; }
    if (e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Tab') { e.preventDefault(); this.mode.special(e.key); return; } if (e.repeat) return; const c = keyChar(e); if (c) { e.preventDefault(); this.mode.key(c); }
  }
  clearInput() {}
  type(ty, ch) { const exp = ty.rest[0], ok = ty.press(ch); if (ok) { recordKey(ch, true); this.ses.hit(this.clock); play('key', Math.min(20, this.ses.combo % 24)); this.gun.click(); } else this.missKey(exp); this.combo(); return ok; }
  missKey(exp) { if (exp) recordKey(exp, false); this.ses.bad(); play('miss'); this.combo(); }
  // ---- 進行 ----
  play(id, opt = {}) { this.leave(); screen.close(); this.ses = new Session(); this.last = [id, opt]; this.scale = 1; this.mode = new MODES[id](this, opt); this.state = 'play'; this.gun.skin(); this.mode.start(); }
  leave() { this.mode?.dispose(); this.mode = null; this.hero?.remove(); this.hero = null; this.hold = false; this.scale = 1; this.world.clearFx(); this.world.dyn.clear(); this.combo(); }
  combo() { const n = this.mode && !this.mode.over ? this.ses.combo : 0, e = $('#combo'); if (n >= 10) { e.innerHTML = `<b>${n}</b>コンボ`; e.className = 'on'; } else e.className = ''; }
  pause() { this.state = 'pause'; pauseAudio(true); screen.open(`<div class="box"><h2>ひと休み</h2><div class="list"><button data-go="res">続ける</button><button data-go="retry">最初からやり直す</button><button data-go="menu">メニューへ戻る</button></div></div>`, 'overlay', { go: k => { pauseAudio(false); if (k === 'res') { screen.close(); this.ses.gap(); this.state = 'play'; } else if (k === 'retry') this.play(...this.last); else this.menu(); }, back: () => { pauseAudio(false); screen.close(); this.ses.gap(); this.state = 'play'; } }); }
  finish(id, r) {
    const s = this.ses, before = rank().name; Object.assign(r, { keys: s.keys, kpm: s.kpm, acc: s.acc }); const o = finish(id, r), rk = rank(); this.state = 'result'; $('#combo').className = ''; const wk = weakKeys(3).map(k => k[0].toUpperCase());
    const rows = [['打鍵の速さ', `${s.kpm}<small>打/分</small>`], ['正確さ', `${(s.acc * 100).toFixed(1)}<small>%</small>`], ['打った数', `${s.keys}<small>打</small>`], ['最長コンボ', `${s.maxCombo}<small>打</small>`]]; if (id === 'range') rows.unshift(['得点', r.score.toLocaleString()]); if (id === 'defense') rows.unshift(['守った波', r.wave]);
    const nx = id === 'duel' && r.clear && r.n + 1 < OUTLAWS.length; this.scale = 1;
    screen.open(`<div class="result"><div class="paper"><h2>${r.title}</h2><p class="sub">${r.sub || ''}</p>${o.best ? '<div class="stamp">新記録</div>' : id === 'duel' && r.clear ? '<div class="stamp">捕縛</div>' : ''}<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="pay"><span>賞金</span><b>${money(o.pay)}</b></div>${o.daily ? '<p class="note">本日の手配を達成。$500 を上乗せ</p>' : ''}${rk.name !== before ? `<p class="note">昇格：${before} → ${rk.name}</p>` : ''}${wk.length && s.acc < .97 ? `<p class="weak">苦手なキー：${wk.join('、')}</p>` : ''}</div>
      <div class="acts">${nx ? '<button data-go="next" data-first>次の相手へ</button>' : ''}<button data-go="again">もう一度</button><button data-go="menu">メニューへ</button></div></div>`, 'overlay', { go: k => { if (k === 'next') this.play('duel', { n: r.n + 1 }); else if (k === 'again') this.play(...this.last); else this.menu(); }, back: () => this.menu() });
    play('stamp'); if (o.pay) setTimeout(() => play('coin'), 350); o.ach.forEach((a, i) => setTimeout(() => { toast(`<small>実績を解除</small><b>${a.name}</b><span>${a.desc}</span>`); play('gauge'); }, 800 + i * 700)); if (!storageOK) toast('<b>記録を保存できません</b><span>ブラウザの設定で保存が止められています</span>');
  }
  // ---- メニュー ----
  stage() { this.leave(); hud.show(false); this.state = 'menu'; const w = this.world; if (w.place !== 'town' || w.time !== 'sunset') { w.show('town'); w.setTime('sunset'); w.show('town'); } this.gun.snap(false); const a = this.hero = new Actor(w, { acc: ['hat_cowboy', 'acc_longhair', 'acc_mustache', ...coat], col: { Coat: '#4a3626', Hat: '#3a2a20', Hair: '#2b1b12' } }); a.root.position.set(1.7, 0, -1.6); a.root.rotation.y = Math.PI - .25; a.set('ready'); w.setCam([1.3, .8, 3.4], [-.3, 1.75, -8], 46); w.toCam([.2, 1.05, 2.9], [-.5, 1.85, -8], 14, 46); music('title'); setWind(.1); }
  menu(first = 'duel') {
    if (!this.hero || this.mode) this.stage(); const rk = rank(), d = daily(), p = rk.next ? (save.earned - rk.from) / (rk.next - rk.from) : 1, it = [['duel', '決闘', '合図と同時に抜け。賞金首8人との一対一'], ['defense', '防衛戦', '次々に現れる悪党から町を守る。波ごとに装備を選べる'], ['range', '射撃場', '60秒でどれだけ瓶を割れるか。得点に挑戦'], ['chase', '列車追跡', '長い文を打って馬を走らせ、列車強盗を追う'], ['training', '修行', 'キーの場所から練習。苦手キーの特訓もできる']];
    screen.open(`<div class="title"><header><h1>HIGH NOON<br>TYPER</h1><p>真昼の早打ち</p></header><nav>${it.map(([k, n, t], i) => `<button data-go="${k}" data-n="${i + 1}" ${k === first ? 'data-first' : ''}><b>${n}</b><span>${t}</span></button>`).join('')}</nav><div class="subnav"><button data-go="shop" data-n="6">銃器店</button><button data-go="records" data-n="7">記録</button><button data-go="settings" data-n="8">設定</button></div>
      <aside><div class="me"><small>${DIFF[save.diff].name}・${save.lang === 'ja' ? '日本語' : '英語'}</small><strong>${rk.name}</strong><div class="rb"><i data-css="transform:scaleX(${p})"></i></div><span>所持金 ${money(save.money)}</span></div><button class="daily ${d.done ? 'done' : ''}" data-go="daily"><small>本日の手配</small><b>${d.text}</b><span>${d.done ? '達成ずみ。また明日' : `ほうび ${money(d.bonus)}`}</span></button></aside><footer>矢印キーと Enter、またはマウスで選ぶ</footer></div>`, 'main', { go: k => { if (k === 'daily') k = d.mode; ({ duel: () => this.duelMenu(), training: () => this.trainMenu(), shop: () => this.shop(), records: () => this.records(), settings: () => this.settings() }[k] || (() => this.play(k)))(); }, back: () => {} });
  }
  duelMenu() {
    const c = save.duel[save.diff]; screen.open(`<div class="page"><h2>賞金首を選べ</h2><p class="lead">難しさ：${DIFF[save.diff].name}　合図の前にキーを押すと反則</p><div class="posters">${OUTLAWS.map((o, i) => `<button data-go="${i}" data-n="${i + 1}" class="poster ${i > c ? 'locked' : ''} ${i < c ? 'got' : ''}" ${i === Math.min(c, 7) ? 'data-first' : ''}><h3>WANTED</h3><img src="${this.pics[i][i > c ? 1 : 0]}" alt=""><strong>${i > c ? '？？？' : o.name}</strong><em>${money(o.prize)}</em>${i < c ? '<div class="stamp">捕縛</div>' : ''}</button>`).join('')}</div><p class="hint">Esc で戻る</p></div>`, 'sub', { go: i => this.play('duel', { n: +i }), back: () => this.menu('duel') });
  }
  trainMenu() { const wk = weakKeys().map(k => k[0].toUpperCase()); screen.open(`<div class="page narrow"><h2>修行</h2><p class="lead">時間制限なし。どの指で打つかを画面で案内する</p><div class="list two">${LESSONS.map((l, i) => `<button data-go="${l.id}" data-n="${i + 1}"><b>${l.name}</b><span>${l.id === 'weak' && wk.length ? wk.join(' ') : l.sub}</span></button>`).join('')}</div><p class="hint">Esc で戻る</p></div>`, 'sub', { go: id => this.play('training', { lesson: id }), back: () => this.menu('training') }); }
  shop(sel) {
    screen.open(`<div class="page shop"><h2>銃器店</h2><p class="lead">所持金 <b>${money(save.money)}</b>　見た目と銃声が変わる。強さは同じ</p><div class="list guns">${GUNS.map(g => { const own = save.owned.includes(g.id); return `<button data-go="${g.id}" ${g.id === (sel || save.gun) ? 'data-first' : ''} class="${!own && save.money < g.price ? 'poor' : ''}"><i data-css="background:linear-gradient(120deg,${g.steel} 62%,${g.grip} 62%)"></i><b>${g.name}</b><span>${g.note}</span><em>${save.gun === g.id ? '使用中' : own ? '持っている' : money(g.price)}</em></button>`; }).join('')}</div><p class="hint">Enter で買う・持ちかえる　Esc で戻る</p></div>`, 'sub shopbg', {
      focus: id => { const k = save.gun; save.gun = id; this.gun.skin(); save.gun = k; this.gun.show(true); this.gun.aim(null); }, go: id => { const g = GUNS.find(q => q.id === id); if (!save.owned.includes(id)) { if (save.money < g.price) { play('miss'); toast(`<b>賞金が足りない</b><span>あと ${money(g.price - save.money)}</span>`); return; } save.money -= g.price; save.owned.push(id); play('coin'); } save.gun = id; persist(); this.gun.skin(); this.gun.rec = 1; play('shot', g.pitch); this.shop(id); }, back: () => { this.gun.skin(); this.gun.show(false); this.menu(); } });
  }
  records() {
    const hs = save.history.slice(-40), b = save.best; let g = '<p class="none">遊ぶと、ここに速さの移り変わりが出る</p>';
    if (hs.length > 1) { const mx = Math.max(100, Math.ceil(Math.max(...hs.map(q => q.kpm)) / 100) * 100), X = i => 44 + i * (540 / (hs.length - 1)), Y = v => 130 - v / mx * 112; g = `<svg viewBox="0 0 600 150" role="img" aria-label="打鍵の速さの推移">${[0, .5, 1].map(k => `<line x1="44" x2="590" y1="${Y(mx * k)}" y2="${Y(mx * k)}"/><text x="38" y="${Y(mx * k) + 4}" text-anchor="end">${mx * k}</text>`).join('')}<polyline points="${hs.map((q, i) => X(i) + ',' + Y(q.kpm)).join(' ')}"/>${hs.map((q, i) => `<circle cx="${X(i)}" cy="${Y(q.kpm)}" r="3.5"><title>${new Date(q.d).toLocaleDateString('ja')} ${q.kpm}打/分 正確さ${(q.acc * 100).toFixed(1)}%</title></circle>`).join('')}</svg>`; }
    screen.open(`<div class="page rec"><h2>記録</h2><div class="cols"><section><h3>最高記録</h3><dl><div><dt>決闘</dt><dd>${Object.entries(DIFF).map(([k, d]) => `${d.name} ${save.duel[k]}/8`).join('　')}</dd></div><div><dt>防衛戦</dt><dd>${b.defense?.wave || 0}波・${money(b.defense?.score || 0)}</dd></div><div><dt>射撃場</dt><dd>${(b.range?.score || 0).toLocaleString()}点</dd></div><div><dt>列車追跡</dt><dd>${b.chase?.clear ? '達成' : '未達成'}・${money(b.chase?.score || 0)}</dd></div><div><dt>倒した数</dt><dd>${save.kills}人</dd></div></dl><h3>打鍵の速さ（打/分）</h3>${g}</section><section><h3>キーごとのミスの多さ</h3>${keyboardHTML(save.keys)}<h3>実績 ${Object.keys(save.ach).length}/${ACH.length}</h3><ul class="ach">${ACH.map(a => `<li class="${save.ach[a.id] ? 'on' : ''}"><b>${a.name}</b><span>${a.desc}</span></li>`).join('')}</ul></section></div><div class="acts"><button data-go="back">戻る</button></div></div>`, 'sub', { go: () => this.menu(), back: () => this.menu() });
  }
  settings(sel) {
    const opt = [['lang', '言葉', { ja: '日本語（ローマ字）', en: '英語' }], ['diff', '難しさ', { easy: 'やさしい', normal: 'ふつう', hard: 'むずかしい' }], ['kana', 'ふりがな', { true: '出す', false: '出さない' }], ['sfx', '効果音', { 0: '切', .4: '小', .8: '中', 1.2: '大' }], ['mus', '音楽', { 0: '切', .3: '小', .55: '中', .9: '大' }], ['quality', '画質', { high: '高い', low: '軽い' }]];
    screen.open(`<div class="page narrow"><h2>設定</h2><div class="list opts">${opt.map(([k, n, v]) => `<button data-go="${k}" ${k === sel ? 'data-first' : ''}><b>${n}</b><em>${v[save[k]]}</em></button>`).join('')}<button data-go="reset" ${sel === 'reset' ? 'data-first' : ''}><b>記録をすべて消す</b><em>${this.sure ? 'もう一度押すと消える' : ''}</em></button></div><div class="acts"><button data-go="back">戻る</button></div><p class="hint">Enter で切りかえ　Esc で戻る</p></div>`, 'sub', { go: k => { if (k === 'back') { this.sure = false; this.menu(); return; } if (k === 'reset') { if (this.sure) { resetAll(); this.sure = false; this.gun.skin(); toast('<b>記録を消した</b>'); } else this.sure = true; this.settings(k); return; } this.sure = false; const o = opt.find(q => q[0] === k), ks = Object.keys(o[2]), i = ks.findIndex(q => q === String(save[k])), n = ks[(i + 1) % ks.length]; save[k] = k === 'kana' ? n === 'true' : k === 'sfx' || k === 'mus' ? +n : n; persist(); setVolume(save.sfx, save.mus); if (k === 'quality') this.world.resize(); if (k === 'sfx') play('shot'); this.settings(k); }, back: () => { this.sure = false; this.menu(); } });
  }
}
const g = window.__game = new Game();
// スマホ・タブレットにはキーボードが要ることを先に伝え、重いモデルはまだ読み込まない
if (matchMedia('(hover: none) and (pointer: coarse)').matches) {
  const l = $('#load'); l.classList.add('touch'); $('#load p').innerHTML = 'このゲームはキーボードで遊びます。<br>PC の Chrome か Edge で開いてください。';
  const b = h('<button type="button">キーボードをつないでいる場合はこのまま始める</button>'); l.append(b);
  b.addEventListener('click', () => { b.remove(); l.classList.remove('touch'); $('#load p').textContent = '町に馬を走らせている…'; initAudio(); g.boot(); });
} else g.boot();
