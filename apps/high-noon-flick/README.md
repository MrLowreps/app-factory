# HIGH NOON FLICK — 真昼の早打ち

スマホのフリック入力で遊ぶ、西部劇の3D早打ちゲーム。縦画面専用。HIGH NOON TYPER（PC・キーボード版）のスマホ版。

| モード | 内容 |
| --- | --- |
| 決闘 | 「抜け！」の合図で言葉を打つ。合図の前に打つと反則。賞金首は8人 |
| 防衛戦 | 最初の1文字か札で狙う相手を選ぶ。波を守りきるたびに装備を1つ選べる |
| 射撃場 | 60秒の得点勝負 |
| 修行 | 行ごとのフリック練習と、苦手な文字の特訓 |

## 作り

- スマホのキーボードは出さず、画面に自前の12キーを表示する。判定は `src/game/flick.js`
- React は使わず、素の JavaScript と three.js で作っている
- 色とフォントは `src/theme.css`、画面の配置は `src/style.css`。3D の色は `src/game/` の中にある
- 本番の CSP で `style` 属性は使えない。JavaScript から `element.style` で当てる
- 元のソースは作者の手元にあり、このフォルダは書き出しスクリプトで作っている。ここを直接直すと次の書き出しで上書きされる
- 言葉を足したら `pnpm --filter high-noon-flick test` で確かめる

## データの扱い

成績と設定は、遊ぶ人のブラウザの localStorage (`highnoon-flick.v1`) にだけ保存する。外部には送らない。

## 素材とライセンス

- three.js: MIT
- フォント Rye / Zilla Slab / Kaisei Tokumin: SIL Open Font License (`public/fonts/LICENSE-*`)
- 町・銃・服の 3D モデル・音・曲: 自作
- 人物の体: [Human Base Meshes](https://www.blender.org/download/demo-files/)（Blender Studio、CC0）をもとに作成
- 小物の一部・材質・空の画像: [Poly Haven](https://polyhaven.com)（CC0）
