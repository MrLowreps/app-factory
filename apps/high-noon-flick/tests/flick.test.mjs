// node tests/flick.test.mjs   フリック判定、全単語、修行の出題の確認
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEYS, FlickTyper, FlickInput, direction, info, strokesOf, TAP, LEFT, UP, RIGHT, DOWN } from '../src/game/flick.js';
import { WORDS } from '../src/game/words.js';
import { LESSONS, DRILLS, makeDrills } from '../src/game/lessons.js';
const s = (key, dir = TAP) => ({ key, dir }), M = s('mod');
const type = (kana, strokes) => { const t = new FlickTyper(kana); return strokes.every(q => t.press(q)) && t.done; };
const solve = kana => { const t = new FlickTyper(kana), out = []; while (!t.done) { const { key, dir } = t.next, left = t.strokesLeft; out.push({ key, dir }); assert.ok(t.press({ key, dir }), kana); assert.equal(t.strokesLeft, left - 1); } return out; };

test('清音は1回のフリックで入る', () => {
  assert.ok(type('さけ', [s('sa'), s('ka', RIGHT)])); assert.ok(type('うま', [s('a', UP), s('ma')])); assert.ok(type('よる', [s('ya', DOWN), s('ra', UP)]));
  assert.ok(type('をんー', [s('wa', LEFT), s('wa', UP), s('wa', RIGHT)])); assert.ok(type('、。？！', [s('pn'), s('pn', LEFT), s('pn', UP), s('pn', RIGHT)]));
});
test('濁点・半濁点・小文字は、かなのあとに切り替えキー', () => {
  assert.ok(type('が', [s('ka'), M])); assert.ok(type('ば', [s('ha'), M])); assert.ok(type('ぱ', [s('ha'), M, M])); assert.ok(type('っ', [s('ta', UP), M])); assert.ok(type('づ', [s('ta', UP), M, M])); assert.ok(type('しょ', [s('sa', LEFT), s('ya', DOWN), M]));
  assert.ok(type('ぅ', [s('a', UP), M])); assert.ok(type('ゔ', [s('a', UP), M, M]));
});
test('切り替えキーのフリックでも1回で決まる', () => {
  assert.ok(type('ぱ', [s('ha'), s('mod', RIGHT)])); assert.ok(type('づ', [s('ta', UP), s('mod', LEFT)])); assert.ok(type('っ', [s('ta', UP), s('mod', UP)])); assert.ok(!type('ぱ', [s('ha'), s('mod', LEFT)]));
});
test('違うキーは入らず、状態も変わらない', () => {
  const t = new FlickTyper('がむ'); assert.equal(t.press(s('ka', LEFT)), false); assert.equal(t.press(M), false); assert.equal(t.composing, '');
  assert.ok(t.press(s('ka'))); assert.equal(t.composing, 'か'); assert.equal(t.target, 'が'); assert.deepEqual(t.next, { key: 'mod', dir: TAP, left: 1 });
  assert.equal(t.press(s('ma', UP)), false); assert.equal(t.composing, 'か'); assert.ok(t.press(M)); assert.equal(t.target, 'む'); assert.equal(t.press(M), false); assert.ok(t.press(s('ma', UP))); assert.ok(t.done); assert.equal(t.press(M), false);
});
test('直す文字がないときの切り替えキーは、間違いに数えない', () => { const t = new FlickTyper('がむ'); assert.ok(t.idle(M)); t.press(s('ka')); assert.ok(!t.idle(M)); t.press(M); assert.ok(t.idle(s('mod', LEFT))); assert.ok(!t.idle(s('ka'))); assert.equal(t.i, 1); });
test('半濁点の途中は「ば」と表示される', () => { const t = new FlickTyper('ぱ'); t.press(s('ha')); assert.equal(t.next.left, 2); t.press(M); assert.equal(t.composing, 'ば'); assert.equal(t.next.left, 1); });
test('指の動きから向きを決める', () => {
  assert.equal(direction(5, -8, 20), TAP); assert.equal(direction(-30, 9, 20), LEFT); assert.equal(direction(6, -40, 20), UP); assert.equal(direction(25, 20, 20), RIGHT); assert.equal(direction(-10, 22, 20), DOWN);
});
const rec = () => { const out = []; const f = new FlickInput({ onStroke: q => out.push(`${q.key}${q.dir}`), }); return [f, out]; };
test('指を離したときに決まる。戻せばタップになる', () => {
  const [f, out] = rec(); f.down(1, 'ka', 100, 100); f.move(1, 60, 100); assert.deepEqual(out, []); f.up(1, 60, 100); f.down(1, 'ka', 100, 100); f.move(1, 60, 100); f.move(1, 98, 100); f.up(1, 98, 100); assert.deepEqual(out, ['ka1', 'ka0']);
});
test('両手で打っても押した順に入る', () => { const [f, out] = rec(); f.down(1, 'ka', 100, 100); f.move(1, 100, 60); f.down(2, 'ra', 300, 200); f.up(2, 300, 240); f.up(1, 100, 60); assert.deepEqual(out, ['ka2', 'ra4']); });
test('取り消しと、文字のない向きは何も起こさない', () => { const [f, out] = rec(); f.down(1, 'ka', 0, 0); f.cancel(1); f.up(1, 0, 0); f.down(1, 'ya', 100, 100); f.up(1, 60, 100); f.down(1, 'mod', 100, 100); f.up(1, 100, 160); assert.deepEqual(out, []); });
test('同じ文字が2か所にない', () => { const c = KEYS.flatMap(k => k.chars).filter(Boolean); assert.equal(new Set(c).size, c.length); assert.equal(KEYS.length, 12); });
test('全単語をお手本どおりに打てる', () => {
  let n = 0; for (const [lv, list] of Object.entries(WORDS)) { assert.equal(new Set(list.map(w => w.t)).size, list.length, `${lv} に重複`); for (const w of list) { for (const c of w.k) assert.ok(info(c), `${w.t}: ${c}`); assert.equal(solve(w.k).length, strokesOf(w.k)); n++; } } assert.ok(n > 200);
});
test('修行はどの行も最後まで出題できる', () => {
  for (const l of LESSONS) for (let i = 0; i < 20; i++) { const d = makeDrills(l.id, i % 2 ? [...'ぬへ'] : []); assert.equal(d.length, DRILLS); d.forEach(w => solve(w.k)); if (l.kana) assert.ok([...l.kana].slice(0, 5).every(c => d[0].k.includes(c)), l.name); }
});
