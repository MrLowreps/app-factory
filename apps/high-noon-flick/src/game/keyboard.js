// 画面の下のフリックキーボード。指の動きは flick.js の FlickInput に渡す
import { KEYS, KEY, FlickInput } from './flick.js';
import { save, persist, SENSE, PAD0 } from './store.js';
import { $ } from './ui.js';
const lim = (v, a, b) => Math.min(b, Math.max(a, v)), NARROW = .28, WMIN = .66, HMIN = .85, HMAX = 1.35, HOLD = 300;
export const keyboard = {
  init(onStroke) {
    const root = this.root = $('#keys');
    root.innerHTML = KEYS.map(k => `<div class="key ${k.id === 'mod' ? 'mod' : ''}" data-k="${k.id}"><div class="kf">${k.chars.map((c, i) => c ? `<span class="p${i}">${i === 0 && k.id === 'mod' ? '小<small>゛゜</small>' : c}</span>` : '').join('')}<u></u></div></div>`).join('');
    this.el = Object.fromEntries([...root.children].map(e => [e.dataset.k, e]));
    $('#bubble').innerHTML = '<b></b>'.repeat(5); const input = this.input = new FlickInput({ onStroke, onChange: s => this.bubble(s) }); this.apply(); this.place(); this.grips();
    root.addEventListener('pointerdown', e => { const k = e.target.closest('.key'); if (!k || (e.pointerType === 'mouse' && e.button !== 0)) return; try { root.setPointerCapture(e.pointerId); } catch { /* もう離れている */ } input.down(e.pointerId, k.dataset.k, e.clientX, e.clientY); });
    root.addEventListener('pointermove', e => input.move(e.pointerId, e.clientX, e.clientY)); root.addEventListener('pointerup', e => input.up(e.pointerId, e.clientX, e.clientY)); root.addEventListener('pointercancel', e => input.cancel(e.pointerId));
    // スマホでは、離した知らせ（pointerup）が届かずに十字の文字が残ることがある。別の知らせ（touchend）でも見張り、残っていれば打ったことにして片づける
    const clear = () => { if (input.touches.size || $('#bubble').className) input.cancelAll(); };
    document.addEventListener('touchend', e => { for (const c of e.changedTouches) { const k = c.target.closest?.('.key')?.dataset.k; for (const [id, t] of [...input.touches]) if (t.key === k) input.up(id, c.clientX, c.clientY); } if (!e.touches.length) clear(); });
    document.addEventListener('touchcancel', e => { if (!e.touches.length) clear(); }); for (const t of ['blur', 'pagehide']) window.addEventListener(t, clear);
  },
  /** キーパッドの大きさと位置を画面に当てる */
  place() { const p = save.pad, s = document.documentElement.style; s.setProperty('--pl', p.l); s.setProperty('--pr', p.r); s.setProperty('--ks', p.h); s.setProperty('--pb', p.b); },
  /** 左寄せ・全幅・右寄せ */
  side(k) { const p = save.pad; p.l = k === 'right' ? NARROW : 0; p.r = k === 'left' ? NARROW : 0; this.place(); persist(); },
  gap() { save.pad.b = (save.pad.b + 1) % 3; this.place(); persist(); },
  reset() { Object.assign(save.pad, PAD0); this.place(); persist(); },
  /** 調整中だけ出る左右のつまみ。横に引くと幅、縦に引くと高さが変わる */
  grips() {
    for (const [id, k, o, sign] of [['#grip-l', 'l', 'r', 1], ['#grip-r', 'r', 'l', -1]]) {
      const e = $(id); let d = null;
      e.addEventListener('pointerdown', v => { e.setPointerCapture(v.pointerId); d = { id: v.pointerId, x: v.clientX, y: v.clientY, w: save.pad[k], h: save.pad.h, u: $('#keys').offsetHeight / save.pad.h }; });
      e.addEventListener('pointermove', v => { if (!d || v.pointerId !== d.id) return; const p = save.pad; p[k] = lim(d.w + sign * (v.clientX - d.x) / $('#app').clientWidth, 0, 1 - WMIN - p[o]); if (p[k] < .02) p[k] = 0; p.h = lim(d.h + (d.y - v.clientY) / d.u, HMIN, HMAX); if (Math.abs(p.h - 1) < .02) p.h = 1; this.place(); });
      const end = v => { if (d && v.pointerId === d.id) { d = null; persist(); } }; e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
    }
  },
  apply() { this.input.threshold = SENSE[save.sense].px; $('#deck').className = 'g-' + save.guide; this.hint(this.nx); },
  /** 次に押すキーのお手本。next は FlickTyper の next */
  hint(next) {
    this.nx = next; this.root.querySelectorAll('.nx').forEach(e => { e.className = e.className.replace(/ nx| d\d/g, ''); e.querySelector('u').textContent = ''; });
    if (!next || save.guide !== 'full') return; const e = this.el[next.key]; e.className += ` nx d${next.dir}`; if (next.left > 1) e.querySelector('u').textContent = '×' + next.left;
  },
  /** 押している文字を赤く出す。すばやいタップやフリックでは、その1文字だけ。ずらさずに長押ししたときだけ、周りの文字も十字で並べる。お手本が「矢印つき」なら打つ文字に枠をつける */
  bubble(s, all = false) {
    clearTimeout(this.wait); if (s && !s.dir && !all) this.wait = setTimeout(() => this.bubble(s, true), HOLD);
    const b = $('#bubble'); this.root.querySelectorAll('.hold').forEach(e => e.classList.remove('hold')); if (!s) { b.className = ''; return; }
    const e = this.el[s.key], r = e.getBoundingClientRect(), a = $('#app').getBoundingClientRect(), want = save.guide === 'full' && this.nx?.key === s.key ? this.nx.dir : -1; e.classList.add('hold'); b.className = 'on';
    [...b.children].forEach((c, i) => { const t = KEY[s.key].chars[i]; c.textContent = t; c.className = `c${i}${t && (all || i === s.dir) ? '' : ' no'}${t.length > 1 ? ' long' : '゛゜。、'.includes(t || 'x') ? ' mark' : ''}${i === s.dir ? ' hit' : i === want ? ' want' : ''}`; });
    b.style.left = lim(r.left - a.left + r.width / 2, 74, a.width - 74) + 'px'; b.style.top = r.top - a.top + r.height / 2 + 'px';
  },
};
