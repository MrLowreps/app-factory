import * as THREE from 'three';
import { World } from './world.js';
import { Actor, FPGun, coat } from './actors.js';
import { MODES, OUTLAWS } from './modes.js';
import { WORDS } from './words.js';
import { LESSONS } from './lessons.js';
import { FlickTyper } from './flick.js';
import { initAudio, play, music, setVolume, setWind, pauseAudio } from './audio.js';
import { save, persist, resetAll, storageOK, DIFF, GUIDE, SENSE, rank, recordKey, weakKana, finish } from './store.js';
import { $, screen, toast, hud, panel } from './ui.js';
import { keyboard } from './keyboard.js';
const money = n => '$' + Math.round(n).toLocaleString();

/** 1回遊ぶ間の成績。chars=入れた文字、strokes=フリックの回数（切り替えキーを含む） */
class Session {
  constructor() { this.strokes = 0; this.chars = 0; this.miss = 0; this.active = 0; this.last = 0; this.combo = 0; this.maxCombo = 0; }
  gap() { this.last = 0; }                                     // 言葉の切れ目。考える時間は速さに数えない
  hit(now, char) { this.strokes++; if (char) this.chars++; this.active += this.last ? Math.min(2, now - this.last) : .3; this.last = now; this.maxCombo = Math.max(this.maxCombo, ++this.combo); }
  bad() { this.miss++; this.combo = 0; }
  get acc() { return this.strokes + this.miss ? this.strokes / (this.strokes + this.miss) : 1; } get cpm() { return this.active > 1 ? Math.round(this.chars / this.active * 60) : 0; }
}
class Game {
  constructor() { this.scale = 1; this.state = 'load'; this.mode = null; this.clock = 0; this.waits = []; this.frames = 0; }
  async boot() {
    const fail = t => { $('#load p').textContent = t; $('#load div').remove(); };
    if (!document.createElement('canvas').getContext('webgl2')) { fail('このブラウザでは3D表示（WebGL2）が使えません。Safari か Chrome を新しくしてから開いてください。'); return; }
    await Promise.all(['40px Rye', '800 40px "Kaisei Tokumin"', '700 20px "Zilla Slab"'].map(f => document.fonts.load(f, 'A早撃ち').catch(() => {})));
    this.world = new World($('#game')); try { await this.world.load(k => { $('#load i').style.transform = `scaleX(${k})`; }); } catch (e) { console.error(e); fail('モデルを読み込めませんでした。PCの黒い窓が開いているか確かめて、もう一度開いてください。'); return; }
    this.gun = new FPGun(this.world); await this.warm(); this.portraits(); setVolume(save.sfx, save.mus); screen.init(); keyboard.init(s => { if (this.state === 'pad') this.padStroke(s); if (this.state === 'play' && !this.mode.over && !this.mode.typer?.idle(s)) this.mode.stroke(s); }); this.listen(); $('#load').remove(); this.menu();
    let last = performance.now(); const loop = now => { const ms = Math.max(0, now - last), raw = Math.min(.05, ms / 1000);   /* 最初のコマの now は last より前のことがある */ last = now; this.frames++; this.step(raw); this.world.render(); if (this.state === 'play') this.world.adapt(ms); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    document.fonts.load('800 32px "Kaisei Tokumin"', Object.values(WORDS).flat().map(w => w.t + w.k).join('') + OUTLAWS.map(o => o.name + o.say).join('')).catch(() => {});   // 決闘の最中に字体が切り替わらないよう先に読む
  }
  listen() {
    for (const ev of ['pointerup', 'touchend', 'click']) addEventListener(ev, () => initAudio(), { passive: true });      // iPhone は指を離したときに初めて音を出せる
    for (const id of ['#stage', '#deck']) $(id).addEventListener('touchstart', e => { if (e.cancelable && !e.target.closest('button')) e.preventDefault(); }, { passive: false });   // 拡大・長押しメニューを止める
    addEventListener('contextmenu', e => e.preventDefault()); addEventListener('gesturestart', e => e.preventDefault());
    $('#stage').addEventListener('pointerdown', e => { if (this.state === 'play' && !e.target.closest('button')) this.mode.tap(); });
    $('#b-pause').addEventListener('click', () => this.pause()); $('#b-eye').addEventListener('click', () => { if (this.state === 'play') this.mode.deadeye?.(); }); $('#b-guide').addEventListener('click', () => { this.cycle('guide', GUIDE); keyboard.apply(); this.guideLabel(); play('ui'); });
    const away = () => { if (this.state === 'play' && !this.mode.over) this.pause(); }; document.addEventListener('visibilitychange', () => { if (document.hidden) { away(); pauseAudio(true); } else if (this.state !== 'pause' && !(this.state === 'pad' && this.mode)) pauseAudio(false); }); addEventListener('blur', away); matchMedia('(orientation:landscape) and (max-height:500px)').addEventListener('change', e => { if (e.matches) away(); });
    addEventListener('keydown', e => { if (e.key === 'Escape') { if (this.state === 'play') away(); else if (this.state === 'pause') this.resume(); } });
  }
  step(raw) { if (this.state === 'pause' || (this.state === 'pad' && this.mode)) return; const dt = raw * this.scale; this.raw = raw; this.clock += raw; const due = this.waits.filter(q => q.at <= this.clock); this.waits = this.waits.filter(q => q.at > this.clock); due.forEach(q => q.f()); if (this.state === 'play') this.mode.update(dt); else if (this.mode) for (const a of this.mode.actors) a.update(dt); this.hero?.update(raw); this.gun.update(raw); this.world.update(dt, raw); }
  /** 防衛戦の合間に装備を1つ選ぶ。選ぶまで時間は進まない */
  choose(list, f) { this.state = 'choose'; keyboard.input.cancelAll(); screen.open(`<div class="box"><h2>次の波に備える</h2><div class="list">${list.map((p, i) => `<button data-go="${i}"><b>${p.name}</b><span>${p.d}</span></button>`).join('')}</div></div>`, 'overlay', i => { screen.close(); this.state = 'play'; f(list[i]); }); }
  /** 実時間で s 秒後（スローの間も同じ速さで進む。一時停止中は止まる） */
  later(s, f) { this.waits.push({ at: this.clock + s, f }); }
  /** 初めて出す物で引っかからないよう、読み込み中に材質の準備をし、人物・瓶・缶・破片を一度描いておく */
  async warm() {
    const w = this.world, a = new Actor(w, { acc: [] }), extra = ['bottle_brown', 'bottle_green', 'bottle_gold', 'can'].map(n => w.get('world', n)); a.root.traverse(o => { o.visible = true; }); a.root.position.set(0, 0, -6); w.dyn.add(...extra); w.range.visible = true; extra.forEach((o, i) => o.position.set(i - 1.5, 1, -5)); w.sm.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 1, -6)); w.setCam([0, 1.6, .2], [0, 1, -7], 60); w.update(0, 0); this.gun.o.visible = true;
    await w.warm(); w.render(); a.remove(); w.dyn.clear(); w.show('town'); w.flash(new THREE.Vector3(0, 1, -5)); w.tracer(new THREE.Vector3(0, 1, -3), new THREE.Vector3(0, 1, -5)); w.update(.016, .016); w.render();
  }
  /** 手配書の写真：町の中で本人を撮る。まだ倒していない相手は影だけにする */
  portraits() {
    const w = this.world, r = w.renderer, c = w.camera, shade = new THREE.MeshBasicMaterial({ color: '#2a1a10', fog: false }); this.gun.o.visible = false; w.setTime('noon'); w.show('town'); w.setLift(0); c.clearViewOffset(); r.setPixelRatio(1); r.setSize(300, 360, false); c.aspect = 5 / 6; c.fov = 18; c.updateProjectionMatrix();
    this.pics = OUTLAWS.map((o, i) => {
      const a = new Actor(w, o.look), k = o.look.scale || 1, y = 1.655 * k; a.root.position.set(1.2, 0, -12); a.root.rotation.y = [.25, -.2, .3, -.32, .12, -.18, .36, 0][i]; for (let j = 0; j < 20; j++) a.update(.02); a.bl = 3; a.update(.001); c.position.set(1.0, y + .03, -12 + 2.75 * k); c.lookAt(1.2, y, -12); c.updateMatrixWorld(); w.sky.position.copy(c.position); w.closeShadow(a.root.position.clone().setY(1.4), 1.2); w.keyLight(new THREE.Vector3(.3, 2, -10.2), 1.6); r.toneMappingExposure = .82;
      const snap = () => { w.renderer.shadowMap.needsUpdate = true; r.render(w.scene, c); return r.domElement.toDataURL('image/jpeg', .85); }, u = snap(); a.m.traverse(q => { if (q.isMesh) q.material = shade; }); const v = snap(); a.remove(); return [u, v];
    }); w.keyLight(); w.resize();
  }
  buzz(ms) { if (save.vib) navigator.vibrate?.(ms); }           // iPhone は対応していないので何も起こらない
  cycle(k, table) { const ks = Object.keys(table), i = ks.indexOf(String(save[k])); const v = ks[(i + 1) % ks.length]; save[k] = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; persist(); }
  // ---- 入力 ----
  type(ty, s) {
    const c = ty.target, i = ty.i, ok = ty.press(s); if (ok) { if (ty.i > i) recordKey(c, true); this.ses.hit(this.clock, ty.i > i); play('key', this.ses.combo % 20); this.gun.click(); this.buzz(8); } else { recordKey(c, false); this.miss(); }
    panel.draw(); keyboard.hint(ty.next); this.combo(); return ok;
  }
  miss() { this.ses.bad(); play('miss'); panel.bad(); this.buzz(35); this.combo(); }
  combo() { const n = this.mode && !this.mode.over ? this.ses.combo : 0, e = $('#combo'); e.className = n >= 10 ? 'on' : ''; if (n >= 10) e.innerHTML = `<b>${n}</b>コンボ`; }
  guideLabel() { $('#b-guide').innerHTML = `お手本<b>${GUIDE[save.guide]}</b>`; }
  // ---- 進行 ----
  play(id, opt = {}) { this.leave(); screen.close(); this.ses = new Session(); this.again = [id, opt]; $('#app').classList.add('playing'); this.world.resize(); this.guideLabel(); this.mode = new MODES[id](this, opt); this.state = 'play'; this.mode.start(); }
  leave() { this.mode?.dispose(); this.mode = null; this.hero?.remove(); this.hero = null; this.scale = 1; this.waits = []; keyboard.input.cancelAll(); this.world.clearFx(); this.world.dyn.clear(); this.combo(); }
  pause() {
    if (this.state !== 'play' || this.mode.over) return; this.state = 'pause'; keyboard.input.cancelAll(); pauseAudio(true); this.pauseMenu();
  }
  pauseMenu() {
    screen.open(`<div class="box"><h2>ひと休み</h2><div class="list"><button data-go="res" class="main">続ける</button><button data-go="retry">最初からやり直す</button><button data-go="pad">キーパッド調整</button><button data-go="menu">メニューへ戻る</button></div></div>`, 'overlay', k => { if (k === 'pad') { this.padEdit(() => { this.state = 'pause'; this.pauseMenu(); }); return; } if (k === 'res') { this.resume(); return; } pauseAudio(false); if (k === 'retry') this.play(...this.again); else this.menu(); });
  }
  /** キーパッドの大きさと位置を決める画面。実際に打って試せる。終わったら back へ戻る */
  padEdit(back) {
    const p = $('#panel'), was = { w: panel.w, ty: panel.ty, cls: p.className, nx: keyboard.nx, playing: !!this.mode }; this.state = 'pad'; $('#app').classList.add('playing', 'padedit'); this.padN = 0; this.padWord();
    const draw = () => screen.open(`<h2>キーパッド調整</h2><p>金色のつまみを引くと、幅と高さが変わる。下のキーで試し打ちもできる</p><div class="pads"><button data-go="left">左寄せ</button><button data-go="wide">全幅</button><button data-go="right">右寄せ</button><button data-go="gap">下の余白<em>${['なし', '小', '大'][save.pad.b]}</em></button><button data-go="reset">元に戻す</button><button data-go="ok" class="main">完了</button></div>`, 'pad', k => {
      if (k === 'gap') keyboard.gap(); else if (k === 'reset') keyboard.reset(); else if (k !== 'ok') keyboard.side(k); if (k !== 'ok') { draw(); return; }
      keyboard.input.cancelAll(); $('#app').classList.remove('padedit'); if (!was.playing) $('#app').classList.remove('playing'); Object.assign(panel, { w: was.w, ty: was.ty }); p.className = was.cls; if (was.cls) panel.draw(); keyboard.hint(was.nx); back();
    }); draw();
  }
  padWord() { const w = [{ t: '早撃ち', k: 'はやうち' }, { t: '賞金首', k: 'しょうきんくび' }, { t: '荒野', k: 'こうや' }, { t: '夕暮れ', k: 'ゆうぐれ' }][this.padN++ % 4]; this.padTy = new FlickTyper(w.k); panel.show(w, this.padTy, false); keyboard.hint(this.padTy.next); }
  padStroke(s) { const ty = this.padTy; if (ty.idle(s)) return; if (!ty.press(s)) { play('miss'); panel.bad(); } else play('key'); if (ty.done) this.padWord(); else { panel.draw(); keyboard.hint(ty.next); } }
  resume() { pauseAudio(false); screen.close(); this.ses.gap(); this.state = 'play'; }
  finish(id, r) {
    const s = this.ses, o = finish(id, { ...r, cpm: s.cpm, acc: s.acc, chars: s.chars }), wk = weakKana(5); this.state = 'result'; this.scale = 1; this.combo(); const rows = [['速さ', `${s.cpm}<small>文字/分</small>`], ['正確さ', `${(s.acc * 100).toFixed(1)}<small>%</small>`], ['フリックした数', `${s.strokes}<small>回</small>`], ['最長コンボ', `${s.maxCombo}<small>回</small>`]];
    if (r.score != null) rows.unshift(['得点', r.score.toLocaleString()]);
    if (r.wave != null) rows.unshift(['守った波', `${r.wave}<small>波</small>`]);
    const nx = id === 'range' || id === 'defense' ? false : id === 'duel' ? r.clear && r.won + 1 < OUTLAWS.length : LESSONS.findIndex(l => l.id === r.lesson) + 1 < LESSONS.length;
    screen.open(`<div class="result"><div class="paper"><h2>${r.title}</h2><p class="sub">${r.sub}</p>${o.record ? '<div class="stamp">新記録</div>' : id === 'duel' && r.clear ? '<div class="stamp">捕縛</div>' : ''}<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="pay"><span>賞金</span><b>${money(o.pay)}</b></div>${o.promoted ? `<p class="note">「${o.promoted}」に昇格</p>` : ''}${wk.length && s.acc < .97 ? `<p class="weak">苦手な文字：${wk.join('、')}</p>` : ''}</div>
      <div class="list">${nx ? `<button data-go="next" class="main">${id === 'duel' ? '次の相手へ' : '次の修行へ'}</button>` : ''}<button data-go="again" class="${nx ? '' : 'main'}">もう一度</button><button data-go="menu">メニューへ</button></div></div>`, 'overlay', k => { if (k === 'again') this.play(...this.again); else if (k === 'menu') this.menu(); else if (id === 'duel') this.play('duel', { n: r.won + 1 }); else this.play('training', { lesson: LESSONS[LESSONS.findIndex(l => l.id === r.lesson) + 1].id }); });
    play('stamp'); if (o.pay) setTimeout(() => play('coin'), 350); if (!storageOK) toast('<b>記録を保存できません</b><span>ブラウザの設定で保存が止められています</span>');
  }
  // ---- メニュー ----
  stage() { this.leave(); $('#app').classList.remove('playing'); this.state = 'menu'; const w = this.world; w.resize(); w.setTime('sunset'); w.show('town'); this.gun.snap(false); const a = this.hero = new Actor(w, { acc: ['hat_cowboy', 'acc_longhair', 'acc_mustache', ...coat], col: { Coat: '#4a3626', Hat: '#3a2a20', Hair: '#2b1b12' } }); a.root.position.set(.55, 0, -1.6); a.root.rotation.y = Math.PI - .25; a.set('ready'); w.setCam([-.5, .8, 3.6], [.2, 1.1, -8], 50); w.toCam([0, 1.1, 3.1], [.15, 1.2, -8], 14, 50); music('title'); setWind(.1); }
  menu() {
    if (!this.hero) this.stage(); const best = Math.max(save.best.duel?.cpm || 0, save.best.training?.cpm || 0, save.best.range?.cpm || 0, save.best.defense?.cpm || 0);
    screen.open(`<div class="title"><header><h1>HIGH NOON<br>FLICK</h1><p>真昼の早打ち</p></header><div class="me"><b>${rank()}</b><span>賞金 ${money(save.earned)}</span><span>最速 ${best || '—'} 文字/分</span></div><div class="list big"><button data-go="duel" class="main"><b>決闘</b><span>合図と同時に抜け。賞金首8人との一対一</span></button><button data-go="defense"><b>防衛戦</b><span>次々に来る悪党から町を守る${save.best.defense?.wave ? `　最高 ${save.best.defense.wave}波` : ''}</span></button><button data-go="range"><b>射撃場</b><span>60秒の得点勝負${save.best.range?.score ? `　最高 ${save.best.range.score.toLocaleString()}点` : ''}</span></button><button data-go="train"><b>修行</b><span>行ごとにフリックを練習する</span></button></div><button class="plain" data-go="settings">設定</button></div>`, 'main', k => ({ duel: () => this.duelMenu(), defense: () => this.play('defense'), range: () => this.play('range'), train: () => this.trainMenu(), settings: () => this.settings() })[k]());
  }
  duelMenu() {
    const c = save.duel[save.diff]; screen.open(`<div class="page"><button class="back" data-go="back">戻る</button><h2>賞金首を選べ</h2><p class="lead">難しさ：${DIFF[save.diff].name}　合図の前に打つと反則</p><div class="posters">${OUTLAWS.map((o, i) => `<button data-go="${i}" class="poster ${i > c ? 'locked' : ''} ${i < c ? 'got' : ''}"><h3>WANTED</h3><img src="${this.pics[i][i > c ? 1 : 0]}" alt=""><strong>${i > c ? '？？？' : o.name}</strong><em>${money(o.prize)}</em>${i < c ? '<div class="stamp">捕縛</div>' : ''}</button>`).join('')}</div></div>`, 'sub', k => k === 'back' ? this.menu() : this.play('duel', { n: +k }));
  }
  trainMenu() { const wk = weakKana(5); screen.open(`<div class="page"><button class="back" data-go="back">戻る</button><h2>修行</h2><p class="lead">時間制限なし。押すキーと向きをお手本で示す</p><div class="list two">${LESSONS.map(l => { const d = save.lessons[l.id], sub = l.kana ? [...l.kana].slice(0, 5).join('') + (l.kana.length > 5 ? '…' : '') : l.id === 'weak' ? wk.join('') || '記録から出題' : 'すべての文字'; return `<button data-go="${l.id}"><b>${l.name}</b><span>${sub}</span>${d ? `<em>${Math.round(d.acc * 100)}%</em>` : ''}</button>`; }).join('')}</div></div>`, 'sub', k => k === 'back' ? this.menu() : this.play('training', { lesson: k })); }
  settings() {
    const names = t => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.name || v])), onoff = { true: '入', false: '切' }, opt = [['diff', '難しさ', names(DIFF)], ['guide', 'お手本', GUIDE], ['sense', 'フリックの感度', names(SENSE)], ['vib', '振動（Androidのみ）', onoff], ['sfx', '効果音', { 0: '切', '0.4': '小', '0.8': '中', '1.2': '大' }], ['mus', '音楽', { 0: '切', '0.3': '小', '0.55': '中', '0.9': '大' }], ['quality', '画質', { auto: '自動', low: '軽い', high: '高い' }]];
    const top = $('#screen').scrollTop; screen.open(`<div class="page"><button class="back" data-go="back">戻る</button><h2>設定</h2><p class="lead">押すたびに切りかわる</p><div class="list opts">${opt.map(([k, n, v]) => `<button data-go="${k}"><b>${n}</b><em>${v[save[k]]}</em></button>`).join('')}<button data-go="pad"><b>キーパッド調整</b><em>大きさと位置</em></button><button data-go="reset"><b>記録をすべて消す</b><em>${this.sure ? 'もう一度押すと消える' : ''}</em></button></div></div>`, 'sub', k => {
      if (k === 'back') { this.sure = false; this.menu(); return; } if (k === 'pad') { this.sure = false; this.padEdit(() => { this.state = 'menu'; this.settings(); }); return; } if (k === 'reset') { if (this.sure) { resetAll(); toast('<b>記録を消した</b>'); } this.sure = !this.sure; this.settings(); return; }
      this.sure = false; this.cycle(k, opt.find(q => q[0] === k)[2]); setVolume(save.sfx, save.mus); keyboard.apply(); if (k === 'quality') this.world.resize(); if (k === 'vib') this.buzz(35); if (k === 'sfx') play('shot'); this.settings();
    }); $('#screen').scrollTop = top;
  }
}
const g = window.__game = new Game(); g.boot();
