// 画面表示：HUD、単語パネル、頭上のラベル、メニュー
import { save } from './store.js';
import { play } from './audio.js';
export const $ = s => document.querySelector(s);
/** style 属性は CSP で止まるので、data-css に書いて JS から当てる */
export const applyCss = root => root.querySelectorAll('[data-css]').forEach(e => { e.style.cssText = e.dataset.css; });
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), sp = s => esc(s).replace(/ /g, '<i class="sp">␣</i>');
export function wordHTML(w, ty) {
  const r = ty.rest, same = w.t === w.k; const kana = !same && save.kana ? `<div class="wk"><b>${esc(ty.kanaDone)}</b>${esc(ty.kanaRest)}</div>` : '';
  return `${same ? '' : `<div class="wt">${esc(w.t)}</div>`}${kana}<div class="wr"><s>${sp(ty.typed)}</s><em>${sp(r[0] || '')}</em>${sp(r.slice(1))}</div>`;
}
export class Label {
  constructor(w, ty, cls = '') { this.w = w; this.ty = ty; this.el = h(`<div class="label ${cls}"><div class="lw"></div><div class="lt"><i></i></div></div>`); this.in = this.el.firstChild; this.bar = this.el.querySelector('i'); $('#labels').append(this.el); this.draw(); this.x = this.y = 0; }
  draw() { this.in.innerHTML = wordHTML(this.w, this.ty); this.sz = null; }
  time(k) { this.bar.style.transform = `scaleX(${Math.max(0, k)})`; this.el.classList.toggle('danger', k < .35); }
  size() { return this.sz ||= [this.el.offsetWidth, this.el.offsetHeight]; }
  lock(v) { this.el.classList.toggle('lock', v); }
  bad() { this.el.classList.remove('bad'); void this.el.offsetWidth; this.el.classList.add('bad'); }
  remove() { this.el.remove(); }
}
/** ラベルが重ならないように少しずつずらして置く */
export function placeLabels(items) {
  const done = []; items.sort((a, b) => b.p.y - a.p.y);
  for (const { l, p } of items) {
    const [w, hh] = l.size(); let x = Math.min(innerWidth - w / 2 - 12, Math.max(w / 2 + 12, p.x)), y = Math.max(hh + 78, Math.min(innerHeight - 130, p.y));
    for (let n = 0; n < 8; n++) { const c = done.find(d => Math.abs(d.x - x) < (d.w + w) / 2 + 8 && y > d.y - d.h - 8 && y - hh < d.y + 8); if (!c) break; y = c.y - c.h - 10; if (y - hh < 74) { y = c.y + hh + 10; x += (x < c.x ? -1 : 1) * 60; } }
    done.push({ x, y, w, h: hh }); const f = l.placed ? .25 : 1; l.placed = true; l.x += (x - l.x) * f; l.y += (y - l.y) * f; l.el.style.transform = `translate(${l.x}px,${l.y}px) translate(-50%,-100%)`; l.el.style.visibility = p.behind ? 'hidden' : '';
  }
}
export const panel = {
  show(w, ty, cls = '') { this.w = w; this.ty = ty; const p = $('#panel'); p.className = 'on ' + cls; this.draw(); this.time(1); }, draw() { $('#panel .pw').innerHTML = wordHTML(this.w, this.ty); $('#panel').classList.toggle('longtext', this.w.t.length > 14 || this.ty.text.length > 20); },
  hide() { $('#panel').className = ''; }, time(k) { $('#panel .pt i').style.transform = `scaleX(${Math.max(0, k)})`; $('#panel').classList.toggle('danger', k < .35); }, bad() { const p = $('#panel'); p.classList.remove('bad'); void p.offsetWidth; p.classList.add('bad'); },
};
let bt; export function banner(big, small = '', cls = '', dur = 1.3) { const b = $('#banner'); b.className = ''; void b.offsetWidth; b.innerHTML = `<div class="bb">${big}</div>${small ? `<div class="bs">${small}</div>` : ''}`; b.className = 'on ' + cls; clearTimeout(bt); if (dur) bt = setTimeout(() => { b.className = ''; }, dur * 1000); }
export const noBanner = () => { clearTimeout(bt); $('#banner').className = ''; };
export const letterbox = v => document.body.classList.toggle('letterbox', v);
export function flash(cls) { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = cls; }
export function toast(html) { const t = h(`<div class="toast">${html}</div>`); $('#toasts').append(t); setTimeout(() => t.remove(), 4200); }
export function pop(x, y, text, cls = '') { const e = h(`<div class="pop ${cls}">${text}</div>`); e.style.left = x + 'px'; e.style.top = y + 'px'; $('#labels').append(e); setTimeout(() => e.remove(), 900); }
export const hud = {
  set(o) { const c = this.c ||= {}; for (const k in o) if (c[k] !== o[k]) { c[k] = o[k]; const e = $('#h-' + k); if (e) { e.innerHTML = o[k]; e.parentElement.classList.toggle('empty', o[k] === '' || o[k] == null); } } },
  lives(n, max, shield = 0) { this.set({ lives: Array.from({ length: max }, (_, i) => `<i class="hp ${i < n ? '' : 'off'}"></i>`).join('') + '<i class="hp sh"></i>'.repeat(shield) }); },
  gauge(v, on, active) { $('#gauge').style.setProperty('--g', v); $('#gauge').classList.toggle('full', on); $('#gauge').classList.toggle('active', active); const n = Math.floor(v * 6 + 1e-6); if (this.gn !== n) { this.gn = n; document.querySelectorAll('#gauge circle.ch').forEach((c, i) => c.classList.toggle('on', i < n)); } },
  show(v, gauge = false) { $('#hud').classList.toggle('on', v); $('#gauge').classList.toggle('on', v && gauge); this.c = {}; }, bar(v) { $('#h-bar').parentElement.style.display = v == null ? 'none' : ''; if (v != null) $('#h-bar').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; },
};
const FINGER = { '1qaz': 0, '2wsx': 1, '3edc': 2, '4rfv5tgb': 3, '6yhn7ujm': 4, '8ik,': 5, '9ol.': 6, '0p;/-': 7 }, FN = ['左小指', '左薬指', '左中指', '左人差し指', '右人差し指', '右中指', '右薬指', '右小指'];
export const finger = c => { for (const k in FINGER) if (k.includes(c)) return FINGER[k]; return -1; };
export function keyboardHTML(heat) {
  return `<div class="kb ${heat ? 'heat' : ''}">` + ['1234567890-', 'qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'].map((r, i) => `<div class="kr" data-css="margin-left:${[0, 1.1, 1.5, 2.2][i]}em">` + [...r].map(c => { let st = '', ti = ''; if (heat) { const [a, m] = heat[c] || [0, 0], n = a + m; if (n >= 5) { const e = m / n; st = `data-css="--e:${Math.min(1, e / .15).toFixed(2)}"`; ti = `title="${c.toUpperCase()}：${n}打、ミス${(e * 100).toFixed(1)}%"`; } else st = 'class="nd"'; } return `<kbd data-k="${c}" data-f="${finger(c)}" ${st} ${ti}>${c.toUpperCase()}</kbd>`; }).join('') + '</div>').join('') + (heat ? '' : '<div class="fn"></div>') + '</div>';
}
export function kbNext(root, c) { root.querySelectorAll('kbd.nx').forEach(k => k.classList.remove('nx')); const k = c && root.querySelector(`kbd[data-k="${CSS.escape(c)}"]`); if (k) k.classList.add('nx'); root.querySelector('.fn').textContent = c ? FN[finger(c)] || '' : ''; }

// ---- メニュー画面（マウスでもキーボードでも選べる） ----
export const screen = {
  open(html, cls, on = {}) {
    const s = $('#screen'); s.innerHTML = html; applyCss(s); s.className = 'on ' + cls; s.scrollTop = 0; this.on = on; this.items = [...s.querySelectorAll('[data-go]')]; this.i = Math.max(0, this.items.findIndex(e => e.hasAttribute('data-first'))); this.mark(false); this.t0 = performance.now();
    this.items.forEach((e, i) => { e.addEventListener('mousemove', () => { if (this.i !== i) { this.i = i; this.mark(false); } }); e.addEventListener('click', () => { this.i = i; this.go(); }); });
  },
  close() { const s = $('#screen'); s.className = ''; s.innerHTML = ''; this.items = []; this.on = null; }, get active() { return !!this.on; },
  mark(snd = true) { this.items.forEach((e, i) => e.classList.toggle('sel', i === this.i)); const e = this.items[this.i]; if (snd) { play('ui'); e?.scrollIntoView({ block: 'nearest' }); } if (e) this.on?.focus?.(e.dataset.go); },
  go() { const e = this.items[this.i]; if (!e || e.classList.contains('locked')) { play('miss'); return; } play('cock'); this.on.go?.(e.dataset.go, e); },
  move(dx, dy) {   // 見た目の位置関係で次の項目を探す
    const c = this.items[this.i]?.getBoundingClientRect(); if (!c) return; let b = -1, bd = 1e9; const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
    this.items.forEach((e, i) => { if (i === this.i) return; const r = e.getBoundingClientRect(), x = r.x + r.width / 2 - cx, y = r.y + r.height / 2 - cy, f = dx ? x * dx : y * dy, o = dx ? Math.abs(y) : Math.abs(x); if (f < 6) return; const d = f + o * 2.4; if (d < bd) { bd = d; b = i; } });
    if (b < 0 && dy) b = dy > 0 ? 0 : this.items.length - 1; if (b >= 0) { this.i = b; this.mark(); }
  },
  key(e) {
    if (performance.now() - this.t0 < 180) return; const k = e.key; if (k === 'ArrowDown') this.move(0, 1); else if (k === 'ArrowUp') this.move(0, -1); else if (k === 'ArrowRight') this.move(1, 0); else if (k === 'ArrowLeft') this.move(-1, 0); else if (k === 'Enter' || k === ' ') { if (!e.repeat) this.go(); } else if (k === 'Escape') { play('ui'); this.on.back?.(); }
    else if (/^[1-9]$/.test(k)) { const i = this.items.findIndex(q => q.dataset.n === k); if (i >= 0) { this.i = i; this.mark(false); this.go(); } } else return; e.preventDefault();
  },
};
