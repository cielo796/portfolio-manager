# T37 登録銘柄（ウォッチリスト）の右クリックメニュー

共通ルール: `docs/renovation/AGENT_RULES.md`、`docs/renovation/PLAN.md`、デザインは `docs/renovation/design/README.md` を読むこと。
作業ブランチは `feature/context-menus`（チェックアウト済み）。**Git 操作はしないこと**。

## 要望
登録銘柄画面（`/watchlist`、`src/components/watchlist/watchlist-table.tsx`）の一覧でも、保有銘柄画面（T35）と同じ水準の右クリックメニューを使えるようにする。

## 前提（既にあるもの。作り直さず再利用する）
- 共通メニュー部品：`src/components/shell/context-menu.tsx` の `ContextMenu` / `ContextMenuItem`
- 確認ダイアログ：`src/components/shell/confirm-dialog.tsx` の `ConfirmDialog`
- Yahoo シンボル変換：`src/components/holdings/context-menu-items.ts` の `toYahooSymbol`（import して使う。コピーしない）
- 参考実装：`src/components/holdings/context-menu-items.ts` と `src/components/holdings/use-holding-context-menu.tsx`。**同じ構造（純粋関数のメニュー組み立て + フック）に揃えること。**
- 保有追加・取引追加のモーダル：`src/components/add-holding-modal.tsx` の `AddHoldingModal`、`src/components/add-transaction-modal.tsx` の `AddTransactionModal`。どちらも `initial` prop で初期値を渡せる（`src/components/holdings/action-modal.tsx` の使い方を参照）。**これらのモーダル本体は変更しないこと。**

## 1. 行の右クリックメニュー（株式・FX）
行を右クリック、または行にフォーカスして Shift+F10 / アプリケーションキーで開く。右クリックした行をハイライトする。

1. 銘柄詳細を開く（Enter）
2. 銘柄メモを書く
─
3. 編集…（既存の `startEdit`。編集行が開く）
4. 別のリストへ移動 ▶ メイン／サブ1〜4（今いるリストはチェック付きで無効。移動先の末尾に入れる）
5. 保有に追加…（`AddHoldingModal` を銘柄・市場・銘柄名・セクターを入れた状態で開く）
6. 売買を記録 ▶ 購入／配当（`AddTransactionModal`。銘柄・市場・銘柄名・種別を入れて開く。**売却は出さない**＝保有していない前提のため）
─
7. トップピックに追加（`POST /api/top-picks`。既にピック済み・現在のピックが10件・保存済み現在値がない場合は無効にし、理由を `disabledReason` に入れる。T35 の `buildHoldingMenuItems` の `pickReason` と同じ文面に揃える）
8. 価格を更新（この銘柄だけ `POST /api/prices`。成功したら一覧の価格を更新する。`window.location.reload()` は使わず、既存の `refreshWatchPrices` 相当の更新経路に寄せる。難しければ取得した価格だけを反映する）
─
9. コードをコピー／銘柄名をコピー
10. Yahoo Finance で開く（`https://finance.yahoo.com/quote/<toYahooSymbol の結果>`、`_blank` + `noopener,noreferrer`）
─
11. 登録を解除…（危険操作。赤字）

## 2. 行以外の右クリック
- 一覧の空白部分：銘柄を追加…（`showAddForm` を true にする）／このリストをセクター順に整列（既存 `sortActiveListBySector`）／絞り込みを解除（検索語・セクター絞り込みが無ければ無効）
- セクター見出し行：上の3項目に加えて先頭に「このセクターだけ表示」（既存 `setSectorFilter`）を出す。

## 3. 登録解除（削除）の扱い
- `window.confirm` / `window.alert` は使わない。`ConfirmDialog` で「<銘柄名>（<リスト名>）の登録を解除します。」と表示して実行する。
- その銘柄が現在のトップピックに入っている場合は、ダイアログに「この銘柄はトップピックに登録されています。登録を解除してもピックは残ります。」と**注意書きを出すだけ**（削除は止めない）。
- 既存の `src/hooks/use-watchlist.ts` の `handleDelete` は `confirm()` を使っているので、**確認なしで削除だけ行う関数に変える**（例：`deleteWatchItem(id)` を追加し、`handleDelete` は後方互換のため残さず置き換える）。一覧右端のゴミ箱ボタンも同じ確認ダイアログを通すように直す。失敗時は `alert` ではなく画面内にエラー表示する。
- 削除後は一覧を更新し、編集中だった場合は編集を閉じる。

## 4. メニュー項目の組み立てはテスト可能な純粋関数にする
- `src/components/watchlist/context-menu-items.ts`：`buildWatchlistMenuItems({ item, listKey, picks, filters, actions })` のような形で、行の有無・現在のリスト・ピック状況・絞り込み状態から項目と無効状態を決める。
- `src/components/watchlist/context-menu-items.test.ts`：最低でも次を検証する。
  - 行なし（空白部分）のときの項目
  - セクター見出しのときに「このセクターだけ表示」が先頭に出る
  - 今いるリストが「別のリストへ移動」でチェック付き＋無効になる
  - 既にピック済み／10件満杯／現在値なしで「トップピックに追加」が無効になり、理由が入る
  - 絞り込みが無いとき「絞り込みを解除」が無効になる

## 5. 壊してはいけないもの
- 既存のドラッグ並べ替え・リスト間移動、ダブルクリックで編集、Enter で編集、行内の編集／削除ボタン、列幅リサイズ、列設定。
- 右クリックしてもブラウザ標準メニューが出ないこと。メニュー表示中にスクロール・リサイズ・外側クリックで閉じること（`ContextMenu` が面倒を見るので、独自に実装しない）。

## 変更してよいファイル
- `src/components/watchlist/**`（`context-menu-items.ts` / `.test.ts` / `use-watchlist-context-menu.tsx` / `delete-dialog.tsx` の新規追加を含む）
- `src/hooks/use-watchlist.ts`（削除の確認を外に出すための変更のみ）
- `docs/renovation/reports/T37.md`（新規）

上記以外は変更しない。`src/components/shell/**`、`src/components/holdings/**`、`src/components/add-*-modal.tsx`、API、DB は**変更禁止**。足りないと判断したらレポートの「未対応・相談事項」に書く。

## 確認
- `npx tsc --noEmit`
- `npm run lint`
- `npm test`
- **`npm run build` / `next start` / `npm run desktop*` は実行しないこと**（ユーザーが本番DBでアプリを使用中。画面確認はレビュー担当が行う）。

## レポート
`docs/renovation/reports/T37.md` に、メニュー構成、削除の扱い、判断したこと、確認コマンドの結果、未対応・相談事項を書く。
