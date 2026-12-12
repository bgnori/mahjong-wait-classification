# ブラウザ版 待ち形分類器

[examples/irreducible_wait_classifier.py](../examples/irreducible_wait_classifier.py) の JavaScript 移植です。入力した牌姿はブラウザ内だけで処理され、サーバには送信されません。

## ローカルで試す

```sh
python3 -m http.server 8000 --directory web
# http://localhost:8000/ を開く
```

`index.html` はビルド不要の通常の `<script>` 構成なので、ファイルを直接ブラウザで開いても動きます。

牌姿は `1223m111z` のような形式(4 / 7 / 10 / 13 枚、`0` は赤5)で入力します。
待ち牌ごとに入力牌姿の分解を表示します。`/` は部品の区切りで、「待ち」は和了牌を加える部品です。
分類ID・病的プロファイル・待ち分解コードは既約形のものですが、表示する分解は面子を除く前の入力牌姿のものです。
全列挙レポートでも、代表牌姿などの「待ち分解を見る」から同じ表示を開けます。

## 開発

- `classification-table.js` は生成物です。分類表を更新したら `python3 web/generate_table.py` で再生成します。
- テスト: `node web/test_classifier.js`(`reports/` の全代表牌姿が 967 分類に一致することなどを確認します)。
