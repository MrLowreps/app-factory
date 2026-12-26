// 設定と成績の保存（この端末のブラウザの中だけ）
const KEY = 'highnoon-flick.v1';
/** キーパッドの置き方。l・r は左右のあき（画面の幅に対する割合）、h は高さの倍率、b は下の余白の段（0〜2） */
export const PAD0 = { l: 0, r: 0, h: 1, b: 0 };
const base = () => ({ diff: 'normal', guide: 'full', sense: 'normal', vib: true, sfx: .8, mus: .55, quality: 'auto', pad: { ...PAD0 }, earned: 0, plays: 0, duel: { easy: 0, normal: 0, hard: 0 }, best: {}, lessons: {}, keys: {} });
export const save = base();
export let storageOK = true;
try { const old = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.assign(save, old, { duel: { ...save.duel, ...old.duel }, pad: { ...PAD0, ...old.pad } }); } catch { storageOK = false; }
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); storageOK = true; } catch { storageOK = false; } }
export function resetAll() { const { diff, guide, sense, vib, sfx, mus, quality, pad } = save; Object.assign(save, base(), { diff, guide, sense, vib, sfx, mus, quality, pad }); persist(); }

export const DIFF = { easy: { name: 'やさしい', time: 1.6, pay: .7 }, normal: { name: 'ふつう', time: 1, pay: 1 }, hard: { name: 'むずかしい', time: .72, pay: 1.6 } };
export const GUIDE = { full: '矢印つき', petal: '文字だけ', off: 'なし' };
export const SENSE = { high: { name: '高い', px: 13 }, normal: { name: 'ふつう', px: 20 }, low: { name: '低い', px: 30 } };
const RANKS = [[0, '新米'], [800, '流れ者'], [2500, '用心棒'], [6000, '賞金稼ぎ'], [12000, '保安官補佐'], [22000, '保安官'], [40000, '荒野の伝説']];
export const rank = () => RANKS.findLast(r => save.earned >= r[0])[1];

export function recordKey(c, ok) { const k = save.keys[c] ||= [0, 0]; k[ok ? 0 : 1]++; }
/** ミスの割合が高い文字。6回以上出たものだけを数える */
export const weakKana = (n = 8) => Object.entries(save.keys).filter(([, [h, m]]) => h + m >= 6 && m > 0).sort(([, a], [, b]) => b[1] / (b[0] + b[1]) - a[1] / (a[0] + a[1])).slice(0, n).map(([c]) => c);
/** 1回分の結果を保存する */
export function finish(mode, r) {
  const b = save.best[mode] ||= {}, old = b.wave || 0, pay = Math.round(r.money || 0), before = rank(); save.plays++; save.earned += pay;
  if (r.wave != null) b.wave = Math.max(old, r.wave); const record = r.wave != null ? old > 0 && r.wave > old : r.score != null ? !!b.score && r.score > b.score : r.chars >= 15 && !!b.cpm && r.cpm > b.cpm; if (r.score != null) b.score = Math.max(b.score || 0, r.score); if (r.chars >= 15) b.cpm = Math.max(b.cpm || 0, r.cpm);
  if (r.lesson) { const l = save.lessons[r.lesson] ||= { n: 0, acc: 0 }; l.n++; l.acc = Math.max(l.acc, r.acc); }
  if (r.won != null) save.duel[save.diff] = Math.max(save.duel[save.diff], r.won + 1);
  persist(); return { pay, record, promoted: rank() !== before ? rank() : null };
}
