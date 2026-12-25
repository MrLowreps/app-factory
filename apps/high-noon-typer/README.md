# HIGH NOON TYPER — 真昼の早打ち

西部劇の3D早打ちタイピングゲーム。PC・キーボード専用で、Chrome か Edge の最新版で遊ぶ。

| モード | 内容 |
| --- | --- |
| 決闘 | 「抜け！」の合図で言葉を打つ。合図の前に打つと反則。賞金首は8人 |
| 防衛戦 | 頭文字で狙う相手を選ぶ。波を守りきるたびに装備を1つ選べる |
| 射撃場 | 60秒の得点勝負 |
| 列車追跡 | 長い文を打って馬を走らせる |
| 修行 | 段ごとの練習と、苦手キーの特訓 |

## 作り

- React は使わず、素の JavaScript と three.js で作っている。ゲーム本体は `src/game/`
- 色とフォントは `src/theme.css`、画面の配置は `src/style.css`。3D の色は `src/game/` の中にある
- 本番の CSP で `style` 属性は使えない。HTML 文字列に書くときは `data-css` に書き、`applyCss()` で当てる
- 言葉は `src/game/words.js` に `表示|よみ` の形で足し、`pnpm --filter high-noon-typer test` で確かめる
- 3D モデル (`public/models/*.glb`) は Blender で自作。作成用スクリプトはこのリポジトリには入れていない

## データの扱い

成績と設定は、遊ぶ人のブラウザの localStorage (`highnoon.v1`) にだけ保存する。外部には送らない。

## 素材とライセンス

- three.js: MIT
- フォント Rye / Zilla Slab / Kaisei Tokumin: SIL Open Font License (`public/fonts/LICENSE-*`)
- 3D モデル・音・曲: 自作
