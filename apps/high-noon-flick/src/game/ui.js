// 画面表示：言葉の板、HUD、大きな文字、メニュー
import { play } from './audio.js';
import { info } from './flick.js';
export const $ = s => document.querySelector(s);
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };

export const panel = {
  show(w, ty, timed = true) { this.w = w; this.ty = ty; const p = $('#panel'); p.className = 'on' + (timed ? ' timed' : ''); this.time(1); this.draw(); },
  draw() {
    const { w, ty } = this, c = ty.chars, room = Math.min(innerWidth, 480) - 36, fit = (n, max, min) => Math.max(min, Math.min(max, room / n)) + 'px';
    const mark = ty.composing ? ` data-mark="${info(ty.target).mark}"` : '';
    $('#panel .pw').innerHTML = `${w.t === w.k ? '' : `<div class="wt">${w.t}</div>`}<div class="wk"><s>${c.slice(0, ty.i).join('')}</s><em class="${ty.composing ? 'comp' : ''}"${mark}>${ty.target}</em>${c.slice(ty.i + 1).join('')}</div>`;
    // 公開版の CSP では HTML 文字列の style 属性が使えないので、ここで当てる
    const t = $('#panel .wt'); if (t) t.style.fontSize = fit([...w.t].length, 32, 20); $('#panel .wk').style.fontSize = fit(c.length + .6, 32, 20);
  },
  hide() { $('#panel').className = ''; }, time(k) { $('#panel .pt i').style.transform = `scaleX(${Math.max(0, k)})`; $('#panel').classList.toggle('danger', k < .35); }, bad() { again($('#panel'), 'bad'); },
};
/** 的の上に出す言葉の札。触るとその的に狙いを移せる */
export class Label {
  constructor(w, cls, onPick, timed) { this.w = w; this.el = el(`<div class="label ${cls} ${timed ? 'timed' : ''}"><div></div><i></i></div>`); this.bar = this.el.lastChild; this.el.addEventListener('pointerdown', onPick); $('#labels').append(this.el); }
  draw(ty, on) { this.el.firstChild.innerHTML = `${this.w.t === this.w.k ? '' : `<b>${this.w.t}</b>`}<span><s>${ty.chars.slice(0, ty.i).join('')}</s>${ty.chars.slice(ty.i).join('')}</span>`; this.el.classList.toggle('on', on); this.half = this.el.offsetWidth / 2; }
  time(k) { this.bar.style.transform = `scaleX(${Math.max(0, k)})`; this.el.classList.toggle('danger', k < .35); }
  place(p, W) { const x = Math.min(W - this.half - 3, Math.max(this.half + 3, p.x)); this.el.style.transform = `translate(${x}px,${p.y}px) translate(-50%,-100%)`; }
  remove() { this.el.remove(); }
}
export function pop(p, text, cls = '') { const e = el(`<div class="pop ${cls}">${text}</div>`); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; $('#labels').append(e); setTimeout(() => e.remove(), 900); }
let bt;
export function banner(big, small = '', cls = '', dur = 1.3) { const b = $('#banner'); b.className = ''; void b.offsetWidth; b.innerHTML = `<div class="bb">${big}</div>${small ? `<div class="bs">${small}</div>` : ''}`; b.className = 'on ' + cls; clearTimeout(bt); if (dur) bt = setTimeout(() => { b.className = ''; }, dur * 1000); }
export const noBanner = () => { clearTimeout(bt); $('#banner').className = ''; };
export const letterbox = v => $('#stage').classList.toggle('letterbox', v);
export function flash(cls) { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = cls; }
export function toast(html) { const t = el(`<div class="toast">${html}</div>`); $('#toasts').append(t); setTimeout(() => t.remove(), 3600); }
export const hud = {
  show(v) { $('#hud').classList.toggle('on', v); }, left(h) { $('#h-left').innerHTML = h; }, right(h) { $('#h-right').innerHTML = h; },
  eye(v, full, active) { const b = $('#b-eye'); b.className = v == null ? '' : 'on' + (full ? ' full' : '') + (active ? ' active' : ''); if (v != null) b.style.setProperty('--g', v); },
  bar(v) { $('#h-bar').style.display = v == null ? 'none' : ''; if (v != null) $('#h-bar i').style.transform = `scaleX(${v})`; },
};
/** メニュー類。data-go を持つボタンを押すと on.go(値) を呼ぶ */
export const screen = {
  open(html, cls, go) { const s = $('#screen'); s.innerHTML = html; s.className = 'on ' + cls; s.scrollTop = 0; this.go = go; },
  close() { const s = $('#screen'); s.className = ''; s.innerHTML = ''; this.go = null; },
  init() { $('#screen').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b || !this.go) return; if (b.classList.contains('locked')) { play('miss'); return; } play('cock'); this.go(b.dataset.go); }); },
};
