// pnpm --filter high-noon-typer test   入力判定と単語データの確認
import assert from 'node:assert/strict';
import { Typer, chunks } from '../src/game/romaji.js';
import { WORDS } from '../src/game/words.js';
const run = (kana, keys) => { const t = new Typer(kana); for (const c of keys) if (!t.press(c)) return false; return t.done; };
for (const [k, ...ok] of [['しゃしん', 'shashinn', 'syasinn', 'sixyasixn'], ['けっとう', 'kettou', 'kextutou', 'keltutou'], ['まっちゃ', 'maccha', 'mattya', 'matcha'],
  ['ほんや', 'honnya', 'hoxnya'], ['はんこ', 'hanko', 'hannko'], ['はんのう', 'hannnou'], ['ちず', 'chizu', 'tizu'], ['うぃーど', 'wi-do', 'uli-do'], ['じゅう', 'juu', 'zyuu', 'jyuu'], ['ふぁん', 'fann', 'huxann'],
  ['こんにちは', 'konnnichiha', 'konnnitiha'], ['あ！', 'a!'], ['つづく', 'tsuduku', 'tuduku'], ['ばっふぁろー', 'baffaro-'], ['いっぱい', 'ippai'], ['せんろ', 'senro', 'sennro']])
  for (const o of ok) assert.ok(run(k, o), `${k} を ${o} で打てる`);
assert.ok(!run('ほんや', 'honya')); assert.ok(!run('さん', 'san'));
{ const t = new Typer('かい'); assert.equal(t.press('x'), false); assert.equal(t.press('k'), true); assert.equal(t.press('i'), false); assert.equal(t.press('a'), true); }
{ for (const c of 'shi') { globalThis.t0 ??= new Typer('し'); globalThis.t0.press(c); } assert.equal(new Typer('しゅじん').rest, 'shujinn'); }   // 打ちぐせを覚えても拗音のガイドが崩れない
{ const a = new Typer('し'); a.press('s'); a.press('i'); assert.equal(new Typer('しか').rest, 'sika'); }
let n = 0;
for (const lang of ['ja', 'en']) for (const [lv, list] of Object.entries(WORDS[lang])) {
  assert.equal(new Set(list.map(w => w.t)).size, list.length, `${lang}/${lv} に重複`);
  for (const w of list) {
    if (lang === 'ja') assert.match(w.k, /^[ぁ-んゔー、。！？]+$/, w.t);
    for (let i = 0; i < w.k.length; i++) assert.ok(chunks(w.k, i).length, `${w.t}: ${w.k[i]}`);
    const t = new Typer(w.k), g = t.rest; for (const c of g) assert.ok(t.press(c), `${w.t} ガイド ${g} の ${c}`);
    assert.ok(t.done, w.t); n++;
    const u = new Typer(w.k); let s = 0; while (!u.done) { const r = u.rest; assert.ok(u.press(r[0]), w.t); assert.ok(++s < 200); }  // 途中のガイドも常に正しい
  }
}
console.log(`OK 単語 ${n} 件`);
