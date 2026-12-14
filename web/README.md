# ブラウザ版 待ち形分類器

[examples/irreducible_wait_classifier.py](../examples/irreducible_wait_classifier.py) の JavaScript 移植です。分類はブラウザ内で計算されます。入力中に通信は発生しませんが、共有URLを開くと牌姿を含むURLがホストに送られます。

## ローカルで試す

```sh
python3 -m http.server 8000 --directory web
# http://localhost:8000/ を開く
```

`index.html` はビルド不要の通常の `<script>` 構成なので、ファイルを直接ブラウザで開いても分類できます。共有URLの同期を試すには、上記のようにHTTPで開いてください。

牌姿は `1223m111z` のような形式(4 / 7 / 10 / 13 / 14 枚、`0` は赤5)で入力します。
入力するとURLの `hand` パラメータが更新され、共有URLを開くと牌姿と結果が復元されます。入力を消すと `hand` も削除されます。
待ち牌ごとに入力牌姿の分解を表示します。`/` は部品の区切りで、「待ち」は和了牌を加える部品です。
分類ID・病的プロファイル・待ち分解コードは既約形のものですが、表示する分解は面子を除く前の入力牌姿のものです。
13枚形では七対子の待ちも表示します。面子手と七対子の両方でテンパイする場合は併記し、分類ID・病的プロファイル・分解コードは面子手にのみ表示します。
14枚形では、テンパイするかどうかにかかわらず打牌を牌種ごとに列挙し、打牌後の13枚形のシャンテン数を表示します。面子手・七対子のテンパイでは待ちの情報も表示します。
赤5と通常の5は同じ牌種として扱います。切った牌が待ちに含まれる場合はフリテンと表示しますが、過去の捨て牌や見逃しによるフリテンは判定しません。
4・7・10・13枚形は、面子手・七対子のテンパイがない場合にシャンテン数を表示します。計算器は [mahjong-shanten-calculation の Go 実装](https://github.com/bgnori/mahjong-shanten-calculation/blob/5aeb60e/calculator.go)の移植です。国士無双はシャンテン数のみ対応し、待ちは表示しません。
13・14枚形では面子手・七対子・国士無双とその最小値を表示し、`0` はテンパイ、`-1` は和了形を表します。4・7・10枚形では固定面子の牌種が不明なので、その牌の占有を考慮せず、入力部分に必要な面子と雀頭までのシャンテン数だけを表示します。
全列挙レポートでも、代表牌姿などの「待ち分解を見る」から同じ表示を開けます。

## 検索エンジン向け設定

`sitemap.xml` はPagesビルドでプロジェクト直下に公開します。Google Search Consoleには
`https://bgnori.github.io/mahjong-wait-classification/sitemap.xml` を登録できます。
classifierの `hand` パラメータ付き共有URLは、パラメータなしのclassifierをcanonicalとして指定します。
検索エンジンによる正規URLの選択やインデックス登録を保証するものではありません。
`robots.txt` はドメイン共通の `https://bgnori.github.io/robots.txt` 用のひな形です。
プロジェクトのPagesからはドメイン直下に配置できないため、自動公開されません。
有効にするにはドメイン直下を管理するGitHub Pagesサイトで公開してください。

## 開発

- `classification-table.js` は生成物です。分類表を更新したら `python3 web/generate_table.py` で再生成します。
- テスト: `node web/test_classifier.js`(`reports/` の全代表牌姿が 967 分類に一致することなどを確認します)。
