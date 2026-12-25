// 成績や設定の保存（このPCのブラウザ内だけ）
import { loadPref, getPref } from './romaji.js';
const KEY = 'highnoon.v1';
const base = () => ({ money: 0, earned: 0, lang: 'ja', diff: 'normal', sfx: .8, mus: .55, quality: 'high', kana: true, gun: 'iron', owned: ['iron'], best: {}, duel: { easy: 0, normal: 0, hard: 0 }, keys: {}, history: [], ach: {}, daily: {}, kills: 0, plays: 0, pref: {} });
export const save = base();
export let storageOK = true;
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { storageOK = false; }
loadPref(save.pref);
export function persist() { save.pref = getPref(); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { storageOK = false; } }
export function resetAll() { const k = { sfx: save.sfx, mus: save.mus, quality: save.quality }; for (const p in save) delete save[p]; Object.assign(save, base(), k); persist(); }

export const DIFF = { easy: { name: 'やさしい', time: 1.7, pay: .7 }, normal: { name: 'ふつう', time: 1, pay: 1 }, hard: { name: 'むずかしい', time: .68, pay: 1.6 } };
export const GUNS = [
  { id: 'iron', name: '使い古しの鉄', price: 0, steel: '#8d9299', grip: '#6b3a1e', pitch: 1, note: '相棒はいつもこれから' },
  { id: 'brass', name: '真鍮のガラガラヘビ', price: 1500, steel: '#c08a3a', grip: '#2f4a3a', pitch: 1.12, note: '乾いた高い銃声' },
  { id: 'blue', name: '蒼い月', price: 4000, steel: '#3a5678', grip: '#d9d2c0', pitch: .9, note: '夜の色に焼いた鋼' },
  { id: 'red', name: '紅のサボテン', price: 8000, steel: '#7a2a28', grip: '#1c1412', pitch: 1.05, note: '赤く染めた無法者の銃' },
  { id: 'black', name: '葬儀屋', price: 15000, steel: '#1d1e22', grip: '#e8e0cf', pitch: .74, note: '低く腹に響く銃声' },
  { id: 'gold', name: '黄金郷', price: 30000, steel: '#f0b93a', grip: '#f4eee0', pitch: 1, note: '伝説の銃。撃つと金色に光る' },
];
export const ACH = [
  ['first', '最初の一発', 'どれかのモードを1回遊ぶ', s => s.plays >= 1], ['boss1', '賞金稼ぎ', '決闘で賞金首を1人倒す', s => Math.max(...Object.values(s.duel)) >= 1], ['boss8', '荒野の伝説', '賞金首を8人すべて倒す', s => Math.max(...Object.values(s.duel)) >= 8],
  ['boss8h', '真昼の死神', '「むずかしい」で8人すべて倒す', s => s.duel.hard >= 8], ['wave5', '町の用心棒', '防衛戦で第5波を守りきる', s => (s.best.defense?.wave || 0) >= 5], ['wave10', '生ける砦', '防衛戦で第10波を守りきる', s => (s.best.defense?.wave || 0) >= 10],
  ['range5k', '射撃場の常連', '射撃場で5,000点', s => (s.best.range?.score || 0) >= 5000], ['range12k', '早撃ち王', '射撃場で12,000点', s => (s.best.range?.score || 0) >= 12000], ['train', '列車を止めた男たち', '列車追跡をやりとげる', s => !!s.best.chase?.clear],
  ['kpm200', '軽い指', '1回の平均で毎分200打', s => s.history.some(h => h.kpm >= 200)], ['kpm350', '稲妻の指', '1回の平均で毎分350打', s => s.history.some(h => h.kpm >= 350)], ['perfect', '百発百中', '50打以上をミスなしで終える', s => s.history.some(h => h.acc >= 1 && h.keys >= 50)],
  ['kill100', '百人斬り', '合計100人倒す', s => s.kills >= 100], ['rich', '大金持ち', '賞金を合計20,000ドル稼ぐ', s => s.earned >= 20000],
].map(([id, name, desc, ok]) => ({ id, name, desc, ok }));
const RANKS = [[0, '新米'], [1000, '流れ者'], [3000, '用心棒'], [7000, '賞金稼ぎ'], [14000, '保安官補佐'], [25000, '保安官'], [45000, '連邦保安官'], [80000, '荒野の伝説']];
export const rank = () => { let i = 0; while (i + 1 < RANKS.length && save.earned >= RANKS[i + 1][0]) i++; return { name: RANKS[i][1], next: RANKS[i + 1]?.[0], from: RANKS[i][0] }; };
const DAILY = [
  { mode: 'range', text: '射撃場で3,000点を取る', ok: r => r.score >= 3000 }, { mode: 'defense', text: '防衛戦で第3波を守りきる', ok: r => r.wave >= 3 }, { mode: 'chase', text: '列車追跡をやりとげる', ok: r => r.clear },
  { mode: 'duel', text: '決闘に1つ勝つ', ok: r => r.clear }, { mode: 'range', text: '射撃場で正確さ95%以上', ok: r => r.acc >= .95 && r.keys >= 60 }, { mode: 'defense', text: '防衛戦で15人倒す', ok: r => r.kills >= 15 }, { mode: 'duel', text: '決闘に無傷で勝つ', ok: r => r.clear && r.noHit },
];
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export function daily() { const t = today(); const d = new Date(), n = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); return { ...DAILY[n % DAILY.length], done: save.daily.date === t, bonus: 500 }; }

export function recordKey(ch, ok) { const k = save.keys[ch] ||= [0, 0]; k[ok ? 0 : 1]++; }
export function weakKeys(n = 6) { return Object.entries(save.keys).filter(([k, [h, m]]) => /[a-z]/.test(k) && h + m >= 8 && m > 0).map(([k, [h, m]]) => [k, m / (h + m)]).sort((a, b) => b[1] - a[1]).slice(0, n); }
/** 1回分の結果を保存し、新記録・実績・賞金をまとめて返す */
export function finish(mode, r) {
  const out = { ach: [], best: false, daily: false }, b = save.best[mode] || {};
  save.plays++; save.kills += r.kills || 0;
  if ((r.score || 0) > (b.score || 0)) { out.best = !!b.score; b.score = r.score; }
  if ((r.wave || 0) > (b.wave || 0)) b.wave = r.wave; if (r.clear) b.clear = true;
  if (r.keys >= 20) { b.kpm = Math.max(b.kpm || 0, r.kpm); save.history.push({ d: Date.now(), mode, kpm: r.kpm, acc: r.acc, keys: r.keys }); if (save.history.length > 200) save.history.shift(); }
  save.best[mode] = b; const dl = daily(); let pay = Math.round(r.money || 0);
  if (dl.mode === mode && !dl.done && dl.ok(r)) { save.daily = { date: today() }; pay += dl.bonus; out.daily = true; }
  save.money += pay; save.earned += pay; out.pay = pay;
  for (const a of ACH) if (!save.ach[a.id] && a.ok(save)) { save.ach[a.id] = Date.now(); out.ach.push(a); }
  persist(); return out;
}
