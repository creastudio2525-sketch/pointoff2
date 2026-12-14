# Pointoff2

LandXMLの設計面とLAS点群を比較し、出来形ヒートマップの確認・高さ補正・ケース別LAS保存を行うブラウザーアプリです。現在の版は `1031-r14` です。

## 起動

公開サイト：**https://creastudio2525-sketch.github.io/pointoff2/**

PC版ChromeまたはEdgeで上記URLを開いて使用できます。GitHubのリポジトリ画面はソースコードの閲覧用です。

`pointoff/index.html` をPC版ChromeまたはEdgeで開いてください。ローカルサーバーを使う場合は、プロジェクトのルートで次を実行します。

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

その後 `http://127.0.0.1:8000/pointoff/` を開きます。詳細は [使い方](pointoff/使い方.txt) を参照してください。

## 主な機能

- LandXML、非圧縮LAS（Point Format 0〜3・6〜8）、SIMAを取り込み
- 設計面への符号付き垂直距離による点群・1mグリッドのヒートマップ
- グリッド内の全点から最下値を集計。整数座標境界で区画を生成
- ケース0（補正なし）とケース1〜5の補正結果を切り替え、戻る・進むに対応
- LASのX・Y入替は初期OFF
- 個別保存、および年月日・時分秒の子フォルダーへのケース1〜5一括保存

一括保存先の例：

```text
選択したフォルダー/
  20261031_232705/
    7-2 計測点群データ_出来形_ケース1.las
    7-2 計測点群データ_出来形_ケース2.las
    …
    7-2 計測点群データ_出来形_ケース5.las
```

## 大容量処理

LASは8MiB単位で読み込み、グリッド集計は25万区画を超えるとIndexedDBへ退避します。5,000万点以上では表示を点群5万点・グリッド10万区画までに抑えます。集計・分類・保存は全点が対象です。

3億レコード・約6GB相当の合成LASで全点走査と最下値集計を検証しています。実測3億点LASの処理時間や必要ディスク容量は未確認で、点群の広がり・TIN面数・PC性能に依存します。試験記録は `tests/300m-report.json` と `tests/VALIDATION_1029r12.txt` を参照してください。

## 検証

Node.js 18以降で、追加パッケージなしで実行できます。

```powershell
npm test
```

3億レコードの合成入力試験は別に実行します。

```powershell
node --max-old-space-size=256 tests/300m.mjs
```

ローカルサーバーを起動後、`/tests/cases.html` でケース別保存を含むブラウザー試験、`/tests/storage.html` でIndexedDBの集計試験を実行できます。保存ダイアログと書込先は試験用の模擬実装を使用します。

`tests/sample.las` と `tests/sample.xml` は合成の検証用データです。

## 公開設定

GitHub Pagesで `main` ブランチのルートを公開します。ルートの `index.html` からアプリの `pointoff/` へ移動し、`.nojekyll` によりファイルをそのまま配信します。
