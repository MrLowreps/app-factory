// フリック入力の判定。画面にも3Dにも依存しない（tests/flick.test.mjs で確かめる）
// 向き: 0=タップ 1=左 2=上 3=右 4=下
export const TAP = 0, LEFT = 1, UP = 2, RIGHT = 3, DOWN = 4;
export const DIR_NAME = ['タップ', '左', '上', '右', '下'];
/** 12キー。chars は [タップ, 左, 上, 右, 下]。空文字はその向きに文字がない */
export const KEYS = [
  { id: 'a', chars: [...'あいうえお'] }, { id: 'ka', chars: [...'かきくけこ'] }, { id: 'sa', chars: [...'さしすせそ'] },
  { id: 'ta', chars: [...'たちつてと'] }, { id: 'na', chars: [...'なにぬねの'] }, { id: 'ha', chars: [...'はひふへほ'] },
  { id: 'ma', chars: [...'まみむめも'] }, { id: 'ya', chars: ['や', '', 'ゆ', '', 'よ'] }, { id: 'ra', chars: [...'らりるれろ'] },
  { id: 'mod', chars: ['切替', '゛', '小', '゜', ''] }, { id: 'wa', chars: ['わ', 'を', 'ん', 'ー', ''] }, { id: 'pn', chars: ['、', '。', '？', '！', ''] },
];
export const KEY = Object.fromEntries(KEYS.map(k => [k.id, k]));
// 切り替えキーを続けてタップしたときの順番（iPhone・Android の標準キーボードと同じ並び）
const CYCLES = ['あぁ', 'いぃ', 'うぅゔ', 'えぇ', 'おぉ', 'かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つっづ', 'てで', 'とど', 'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ', 'やゃ', 'ゆゅ', 'よょ', 'わゎ'].map(s => [...s]);
const SMALL = 'ぁぃぅぇぉっゃゅょゎ', HANDAKU = 'ぱぴぷぺぽ';
const BASE = {};       // かな1文字 → もとのキーと向き、切り替えの回数と種類
for (const k of KEYS) if (k.id !== 'mod') k.chars.forEach((c, dir) => { if (c) BASE[c] = { base: c, key: k.id, dir, taps: 0, mark: '' }; });
for (const cyc of CYCLES) cyc.forEach((c, i) => { if (i) BASE[c] = { ...BASE[cyc[0]], taps: i, mark: SMALL.includes(c) ? '小' : HANDAKU.includes(c) ? '゜' : '゛' }; });
export const info = c => BASE[c] || null;
export const strokesOf = kana => [...kana].reduce((n, c) => n + 1 + (info(c)?.taps || 0), 0);

/** 1つの言葉を打つ間の状態。stroke は { key, dir } */
export class FlickTyper {
  constructor(kana) {
    this.chars = [...kana]; this.i = 0; this.taps = -1;                   // taps: -1=まだ打っていない 0以上=もとのかなを打ち、切り替えを何回押したか
    for (const c of this.chars) if (!info(c)) throw new Error(`打てない文字: ${c}`);
  }
  get done() { return this.i >= this.chars.length; }
  get target() { return this.chars[this.i] || ''; }
  /** 打ちかけの文字（「が」の途中なら「か」） */
  get composing() { if (this.taps < 0 || this.done) return ''; const b = info(this.target).base; return CYCLES.find(c => c[0] === b)[this.taps]; }
  /** 次に押すキー */
  get next() { if (this.done) return null; const t = info(this.target); return this.taps < 0 ? { key: t.key, dir: t.dir, left: 1 } : { key: 'mod', dir: TAP, left: t.taps - this.taps }; }
  /** 直す文字がないときの切り替えキー。間違いに数えず、何も起こさない */
  idle({ key }) { return key === 'mod' && this.taps < 0; }
  /** あと何回押すか */
  get strokesLeft() { return this.done ? 0 : strokesOf(this.chars.slice(this.i)) - (this.taps + 1); }
  /** 合っていれば true。違うキーは文字を入れずに false（消すキーはいらない） */
  press({ key, dir }) {
    if (this.done) return false; const t = info(this.target);
    if (this.taps < 0) { if (key !== t.key || dir !== t.dir) return false; if (t.taps) this.taps = 0; else this._advance(); return true; }
    if (key !== 'mod') return false;
    if (dir === TAP) { if (++this.taps === t.taps) this._advance(); return true; }
    if (KEY.mod.chars[dir] !== t.mark) return false;                      // 切り替えキーのフリックは「゛」「゜」「小」を1回で決める
    this._advance(); return true;
  }
  _advance() { this.i++; this.taps = -1; }
}

export function direction(dx, dy, threshold) {
  if (Math.hypot(dx, dy) < threshold) return TAP;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? LEFT : RIGHT) : (dy < 0 ? UP : DOWN);
}
/** 指の動きをキーと向きに直す。両手の親指で打つと次の指が先に触れることがあるので、そのとき前の指を確定して順番を守る */
export class FlickInput {
  constructor({ onStroke, onChange = () => {}, threshold = 12 }) { this.onStroke = onStroke; this.onChange = onChange; this.threshold = threshold; this.touches = new Map(); }
  down(id, key, x, y) { for (const old of [...this.touches.keys()]) this._commit(old); this.touches.set(id, { key, x, y, dir: TAP }); this.onChange({ key, dir: TAP }); }
  move(id, x, y) { const t = this.touches.get(id); if (!t) return; const dir = direction(x - t.x, y - t.y, this.threshold); if (dir !== t.dir) { t.dir = dir; this.onChange({ key: t.key, dir }); } }
  up(id, x, y) { if (!this.touches.has(id)) return; this.move(id, x, y); this._commit(id); }
  cancel(id) { if (this.touches.delete(id)) this.onChange(null); }
  cancelAll() { this.touches.clear(); this.onChange(null); }
  _commit(id) { const { key, dir } = this.touches.get(id); this.touches.delete(id); this.onChange(null); if (KEY[key].chars[dir]) this.onStroke({ key, dir }); }   // 文字のない向きは何も起こさない
}
