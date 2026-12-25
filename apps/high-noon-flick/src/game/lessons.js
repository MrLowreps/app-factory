// 修行で練習する行と、出題の作り方
import { info } from './flick.js';
import { WORDS } from './words.js';
export const LESSONS = [
  { id: 'a', name: 'あ行', kana: 'あいうえお' }, { id: 'ka', name: 'か行', kana: 'かきくけこ' }, { id: 'sa', name: 'さ行', kana: 'さしすせそ' }, { id: 'ta', name: 'た行', kana: 'たちつてと' }, { id: 'na', name: 'な行', kana: 'なにぬねの' },
  { id: 'ha', name: 'は行', kana: 'はひふへほ' }, { id: 'ma', name: 'ま行', kana: 'まみむめも' }, { id: 'ya', name: 'や行・わ行', kana: 'やゆよわをんー' }, { id: 'ra', name: 'ら行', kana: 'らりるれろ' },
  { id: 'daku', name: '濁点', kana: 'がぎぐげござじずぜぞだぢづでどばびぶべぼ' }, { id: 'handaku', name: '半濁点', kana: 'ぱぴぷぺぽ' }, { id: 'small', name: '小さい文字', kana: 'っゃゅょぁぃぅぇぉ' }, { id: 'mark', name: '記号', kana: 'ー、。？！' },
  { id: 'all', name: '全部まぜて', kana: null }, { id: 'weak', name: '苦手な文字', kana: null },
];
export const DRILLS = 12;
const one = a => a[Math.floor(Math.random() * a.length)], ALL = [...LESSONS.slice(0, 12).map(l => l.kana).join('')];
const spell = (kana, n) => { let s = ''; while (s.length < n) { const c = one(kana); if (c !== s.at(-1)) s += c; } return { t: s, k: s }; };
/** 1つの修行の全問。はじめは順番どおり、次にばらばら、最後はその行を含む本物の言葉 */
export function makeDrills(id, weak = []) {
  const L = LESSONS.find(l => l.id === id); if (!L) throw new Error(`知らない修行: ${id}`);
  const kana = id === 'weak' && weak.length >= 2 ? weak : L.kana ? [...L.kana] : ALL, out = [];
  if (L.kana) for (let i = 0; i < Math.min(kana.length, 15); i += 5) { const k = kana.slice(i, i + 5).join(''); out.push({ t: k, k }); }
  while (out.length < 7) out.push(spell(kana, id === 'mark' ? 4 : 5));
  const count = w => [...w.k].filter(c => kana.includes(c)).length, pool = [...WORDS.short, ...WORDS.medium].filter(w => w.k.length <= 9 && count(w) > 0).map(w => ({ w, r: count(w) / w.k.length + Math.random() * .35 })).sort((a, b) => b.r - a.r);
  for (const { w } of pool) { if (out.length >= DRILLS) break; out.push(w); }
  while (out.length < DRILLS) out.push(spell(kana, 5));
  for (const d of out) for (const c of d.k) if (!info(c)) throw new Error(`打てない文字: ${c}`);
  return out;
}
