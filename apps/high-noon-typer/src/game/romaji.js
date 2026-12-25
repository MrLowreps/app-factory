// かな → ローマ字の入力判定。shi/si、tsu/tu、ja/zya、nn/n など複数の打ち方を受け付ける。
const T = {};
const def = (kana, ...r) => { T[kana] = r; };
const row = (ks, ...rs) => [...ks].forEach((k, i) => def(k, ...rs.map(r => r + 'aiueo'[i])));
row('あいうえお', ''); row('かきくけこ', 'k'); row('さしすせそ', 's'); row('たちつてと', 't'); row('なにぬねの', 'n');
row('はひふへほ', 'h'); row('まみむめも', 'm'); row('らりるれろ', 'r'); row('がぎぐげご', 'g'); row('ざじずぜぞ', 'z');
row('だぢづでど', 'd'); row('ばびぶべぼ', 'b'); row('ぱぴぷぺぽ', 'p'); row('ぁぃぅぇぉ', 'l', 'x');
def('し', 'shi', 'si', 'ci'); def('ち', 'chi', 'ti'); def('つ', 'tsu', 'tu'); def('ふ', 'fu', 'hu'); def('じ', 'ji', 'zi');
def('か', 'ka', 'ca'); def('く', 'ku', 'cu', 'qu'); def('こ', 'ko', 'co'); def('う', 'u', 'wu');
def('や', 'ya'); def('ゆ', 'yu'); def('よ', 'yo'); def('わ', 'wa'); def('を', 'wo'); def('ゔ', 'vu');
def('ゃ', 'lya', 'xya'); def('ゅ', 'lyu', 'xyu'); def('ょ', 'lyo', 'xyo'); def('っ', 'ltu', 'xtu', 'ltsu');
def('ー', '-'); def('、', ','); def('。', '.'); def('！', '!'); def('？', '?'); def('・', '/');
const you = (k, ...rs) => ['ゃ', 'ゅ', 'ょ', 'ぇ', 'ぃ'].forEach((y, i) => def(k + y, ...rs.map(r => r + 'auoei'[i])));
you('き', 'ky'); you('ぎ', 'gy'); you('に', 'ny'); you('ひ', 'hy'); you('び', 'by'); you('ぴ', 'py'); you('み', 'my'); you('り', 'ry'); you('ぢ', 'dy');
['ゃ', 'ゅ', 'ょ', 'ぇ'].forEach((y, i) => { const v = 'auoe'[i];
  def('し' + y, 'sh' + v, 'sy' + v); def('ち' + y, 'ch' + v, 'ty' + v, 'cy' + v); def('じ' + y, 'j' + v, 'zy' + v, 'jy' + v); });
['ぁ', 'ぃ', 'ぇ', 'ぉ'].forEach((y, i) => { const v = 'aieo'[i]; def('ふ' + y, 'f' + v); def('ゔ' + y, 'v' + v); });
def('てぃ', 'thi'); def('でぃ', 'dhi'); def('でゅ', 'dhu'); def('とぅ', 'twu'); def('どぅ', 'dwu'); def('うぃ', 'wi'); def('うぇ', 'we'); def('うぉ', 'who');
def('つぁ', 'tsa'); def('つぇ', 'tse'); def('つぉ', 'tso'); def('くぁ', 'qa', 'kwa'); def('くぉ', 'qo');

const pref = {};   // プレイヤーの打ちぐせ（ガイド表示を合わせる）
export const loadPref = o => Object.assign(pref, o || {});
export const getPref = () => pref;

export function chunks(k, i) {
  const out = [], one = k[i], two = k.slice(i, i + 2);
  if (one === 'ん') {
    const nx = k[i + 1];
    if (nx && !'あいうえおなにぬねのやゆよん'.includes(nx) && !'ー'.includes(nx)) out.push({ len: 1, rom: 'n', key: 'ん', softN: true });
    out.push({ len: 1, rom: 'nn', key: 'ん' }, { len: 1, rom: 'xn', key: 'ん' });
    return out;
  }
  if (one === 'っ' && i + 1 < k.length) {
    for (const c of chunks(k, i + 1)) if (!'aiueon-,.!?/lx'.includes(c.rom[0])) {
      out.push({ len: 1 + c.len, rom: c.rom[0] + c.rom, key: c.key });
      if (c.rom.startsWith('ch')) out.push({ len: 1 + c.len, rom: 't' + c.rom, key: c.key });
    }
  }
  if (two.length === 2 && T[two]) for (const r of T[two]) out.push({ len: 2, rom: r, key: two });
  if (T[one]) for (const r of T[one]) out.push({ len: 1, rom: r, key: one });
  else if (/[ -~]/.test(one)) out.push({ len: 1, rom: one.toLowerCase(), key: one });
  return out;
}
const best = (list) => list.find(c => c.key === list[0].key && pref[c.key] && c.rom.endsWith(pref[c.key])) || list[0];

export class Typer {
  constructor(text) { this.text = text; this.reset(); }
  reset() { this.pos = 0; this.buf = ''; this.typed = ''; this.softN = false; this.done = this.text.length === 0; }
  _match(b) { return chunks(this.text, this.pos).filter(c => c.rom.startsWith(b)); }
  accepts(ch) { return !this.done && (this._match(this.buf + ch).length > 0 || (this.softN && !this.buf && ch === 'n')); }
  press(ch) {
    if (this.done) return false;
    const b = this.buf + ch, m = this._match(b);
    if (!m.length) {
      if (this.softN && !this.buf && ch === 'n') { this.softN = false; this.typed += ch; return true; }  // 「んk」の n を2回打った場合
      return false;
    }
    this.buf = b; this.typed += ch; this.softN = false;
    const hit = m.find(c => c.rom === b);
    if (hit) {
      const opts = chunks(this.text, this.pos).filter(c => c.key === hit.key);
      if (opts.length > 1 && !hit.softN && T[hit.key]) { const r = T[hit.key].find(x => b.endsWith(x) && (b.length - x.length) <= 1); if (r) pref[hit.key] = r; }
      this.pos += hit.len; this.buf = ''; this.softN = !!hit.softN;
      if (this.pos >= this.text.length) this.done = true;
    }
    return true;
  }
  get rest() {
    if (this.done) return '';
    let p = this.pos, s = '', m = this._match(this.buf), c = best(m);
    s += c.rom.slice(this.buf.length); p += c.len;
    while (p < this.text.length) { const cs = chunks(this.text, p); if (!cs.length) break; c = best(cs); s += c.rom; p += c.len; }
    return s;
  }
  get kanaDone() { return this.text.slice(0, this.pos); }
  get kanaRest() { return this.text.slice(this.pos); }
  get progress() { const r = this.rest.length, t = this.typed.length; return t / (t + r || 1); }
  firstKeys() { return new Set(chunks(this.text, 0).map(c => c.rom[0])); }
}

// 日本語入力がオンのままでも物理キーから文字を拾う（JIS配列）
const SH = { Digit1: '!', Slash: '?' }, NM = { Minus: '-', Comma: ',', Period: '.', Slash: '/', Space: ' ' };
export function keyChar(e) {
  if (e.key && e.key.length === 1 && e.key.charCodeAt(0) < 127) return e.key.toLowerCase();
  const c = e.code || '';
  if (/^Key[A-Z]$/.test(c)) return c[3].toLowerCase();
  if (e.shiftKey && SH[c]) return SH[c];
  if (NM[c]) return NM[c];
  if (/^(Digit|Numpad)\d$/.test(c)) return c.slice(-1);
  return null;
}
