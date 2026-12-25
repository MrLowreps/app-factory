// 画面の下のフリックキーボード。指の動きは flick.js の FlickInput に渡す
import { KEYS, KEY, FlickInput } from './flick.js';
import { save, SENSE } from './store.js';
import { $ } from './ui.js';
export const keyboard = {
  init(onStroke) {
    const root = this.root = $('#keys');
    root.innerHTML = KEYS.map(k => `<div class="key ${k.id === 'mod' ? 'mod' : ''}" data-k="${k.id}"><div class="kf">${k.chars.map((c, i) => c ? `<span class="p${i}">${i === 0 && k.id === 'mod' ? '小<small>゛゜</small>' : c}</span>` : '').join('')}<u></u></div></div>`).join('');
    this.el = Object.fromEntries([...root.children].map(e => [e.dataset.k, e]));
    const input = this.input = new FlickInput({ onStroke, onChange: s => this.bubble(s) }); this.apply();
    root.addEventListener('pointerdown', e => { const k = e.target.closest('.key'); if (!k || (e.pointerType === 'mouse' && e.button !== 0)) return; try { root.setPointerCapture(e.pointerId); } catch { /* もう離れている */ } input.down(e.pointerId, k.dataset.k, e.clientX, e.clientY); });
    root.addEventListener('pointermove', e => input.move(e.pointerId, e.clientX, e.clientY)); root.addEventListener('pointerup', e => input.up(e.pointerId, e.clientX, e.clientY)); root.addEventListener('pointercancel', e => input.cancel(e.pointerId));
  },
  apply() { this.input.threshold = SENSE[save.sense].px; $('#deck').className = 'g-' + save.guide; this.hint(this.nx); },
  /** 次に押すキーのお手本。next は FlickTyper の next */
  hint(next) {
    this.nx = next; this.root.querySelectorAll('.nx').forEach(e => { e.className = e.className.replace(/ nx| d\d/g, ''); e.querySelector('u').textContent = ''; });
    if (!next || save.guide !== 'full') return; const e = this.el[next.key]; e.className += ` nx d${next.dir}`; if (next.left > 1) e.querySelector('u').textContent = '×' + next.left;
  },
  /** 押している文字を指の上に出す */
  bubble(s) {
    const b = $('#bubble'); this.root.querySelectorAll('.hold').forEach(e => e.classList.remove('hold')); if (!s) { b.className = ''; return; }
    const e = this.el[s.key], r = e.getBoundingClientRect(), a = $('#app').getBoundingClientRect(); e.classList.add('hold'); b.textContent = KEY[s.key].chars[s.dir] || '・'; b.className = 'on'; b.style.left = r.left - a.left + r.width / 2 + 'px'; b.style.top = r.top - a.top + 'px';
  },
};
