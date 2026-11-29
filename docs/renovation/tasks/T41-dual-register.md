# T41 登録ティッカーと登録銘柄の同時追加

共通ルール: `docs/renovation/AGENT_RULES.md` を読んで必ず守ること。
作業ブランチは `feature/app-shell-improvements`（チェックアウト済み）。**Git 操作はしないこと**。

## 要望
いま「登録ティッカー（候補リスト）」と「登録銘柄（ウォッチリスト）」は別々に登録する必要があります。
**どちらの画面からでも、一度の操作で両方に入れられるようにします。**

- 設定画面でティッカーを登録するとき →「登録銘柄にも追加する」を選べる（追加先リストも選べる）
- 登録銘柄に追加するとき →「ティッカー候補にも登録する」を選べる

## 前提（既にあるもの。作り直さない）

| 使うもの | 場所 |
|---|---|
| ティッカー登録フォーム（追加・削除） | `src/app/settings/page.tsx` |
| 登録銘柄の追加フォーム | `src/components/watchlist/add-watch-item-form.tsx` |
| 登録銘柄の追加処理 `handleAddWatchItem` | `src/hooks/use-watchlist.ts` |
| ティッカーAPI | `POST /api/tickers`（body: `{ symbol, market, name }`） |
| 登録銘柄API | `POST /api/watchlist`（body: `{ symbol, name, market, list_key, sector, target_price, memo }`） |
| リスト名の定数 `WATCHLIST_TABS` | `src/components/watchlist/constants.ts` |
| 入力部品 `Input` / `Select` | `src/components/ui/input.tsx` |

どちらのAPIも「同じ銘柄・市場が既にある」場合は **409** を返します。これを「エラー」ではなく「もう入っているのでスキップした」として扱ってください。

## 1. 共通の処理を純粋関数に切り出す

`src/lib/dual-register.ts`（新規）に、**fetch をしない純粋な関数**を作ります。UIから渡された入力と、2つのAPIの結果から「ユーザーに出すメッセージ」を組み立てる部分です。

```ts
export type DualRegisterResult = {
  ticker: 'added' | 'exists' | 'skipped' | 'failed';
  watchlist: 'added' | 'exists' | 'skipped' | 'failed';
};

/** 画面に出す結果メッセージを組み立てる */
export function dualRegisterMessage(result: DualRegisterResult, listLabel: string): {
  tone: 'ok' | 'warn' | 'error';
  text: string;
}
```

メッセージの決め方（`listLabel` は「メイン」「サブ1」などのリスト名）:

| ticker | watchlist | tone | text |
|---|---|---|---|
| added | added | ok | `ティッカー候補と<listLabel>に追加しました。` |
| added | exists | ok | `ティッカー候補に追加しました。<listLabel>には既に登録済みです。` |
| added | skipped | ok | `ティッカー候補に追加しました。` |
| exists | added | ok | `<listLabel>に追加しました。ティッカー候補には既に登録済みです。` |
| exists | exists | warn | `ティッカー候補と<listLabel>のどちらにも既に登録済みです。` |
| exists | skipped | warn | `ティッカー候補には既に登録済みです。` |
| skipped | added | ok | `<listLabel>に追加しました。` |
| skipped | exists | warn | `<listLabel>には既に登録済みです。` |
| failed が1つでもある | | error | 下記 |

`failed` が混ざる場合は、成功した方を先に伝えてから失敗を伝える。
- ticker=failed かつ watchlist=added → `<listLabel>には追加しましたが、ティッカー候補への登録に失敗しました。`
- ticker=added かつ watchlist=failed → `ティッカー候補には追加しましたが、<listLabel>への追加に失敗しました。`
- 両方 failed → `ティッカー候補と<listLabel>のどちらにも追加できませんでした。`
- それ以外の failed の組み合わせも、同じ調子で「できたこと」→「できなかったこと」の順に書く。

### テスト `src/lib/dual-register.test.ts`（新規）
`vitest` で書く（`import { describe, expect, it } from 'vitest';`）。DBには触らないこと。
上の表の組み合わせを一通り（最低10ケース）検証してください。`tone` と `text` の両方を確認すること。

## 2. 設定画面（ティッカー登録 → 登録銘柄にも追加）

`src/app/settings/page.tsx` のティッカー追加フォームに次を足します。

- チェックボックス **「登録銘柄にも追加する」**（既定はオフ）
- チェックを入れたときだけ出る **リスト選択**（`WATCHLIST_TABS` から メイン／サブ1〜4。既定は「メイン」）
- 送信したら `POST /api/tickers` → チェックが入っていれば `POST /api/watchlist` も実行し、`dualRegisterMessage` で作った文言を画面に表示する（`tone` が `error` なら `role="alert"`、それ以外は `role="status"`）
- 日本株（market が JP）のときは会社名が必須です。`POST /api/watchlist` は会社名が無いと 400 を返すので、**チェックが入っていて market が JP で会社名が空のときは送信を止めて、その場で理由を表示する**こと。
- `window.alert` は使わないこと。

## 3. 登録銘柄の追加フォーム（登録銘柄 → ティッカー候補にも登録）

`src/components/watchlist/add-watch-item-form.tsx` に次を足します。

- チェックボックス **「ティッカー候補にも登録する」**（既定は**オン**。候補に入っていた方が次から選びやすいため）
- `src/hooks/use-watchlist.ts` の `handleAddWatchItem` を、このチェックに応じて `POST /api/tickers` も呼ぶように変更する。順番は **登録銘柄 → ティッカー候補**（登録銘柄の追加が主目的のため）。
- 結果は `dualRegisterMessage` で作った文言を、フォームの近くに表示する。`window.alert` は使わないこと（既存の `alert` を使っている箇所のうち、**この追加処理に関係する部分だけ**を置き換えてよい。他の `alert` は今回触らない）。
- ティッカー候補への登録が失敗しても、**登録銘柄への追加は成功として扱う**（巻き戻さない）。
- 追加に成功したら、候補リストの再取得（`useTickerPresets` の `reloadTickerPresets` 相当）を行い、プルダウンにすぐ出るようにする。

## 4. 壊してはいけないもの
- 既存のティッカー削除、登録銘柄の編集・削除・並べ替え・右クリックメニュー。
- チェックを**外した**ときは、今までと完全に同じ動き（片方だけ登録）になること。
- FX（6文字・JPY/USD クォート）の既存バリデーション。

## 変更してよいファイル
- `src/lib/dual-register.ts`（新規）、`src/lib/dual-register.test.ts`（新規）
- `src/app/settings/page.tsx`
- `src/components/watchlist/add-watch-item-form.tsx`
- `src/hooks/use-watchlist.ts`
- `src/hooks/use-ticker-presets.ts`（再取得のために必要な場合のみ）
- `docs/renovation/reports/T41.md`（新規）

**これ以外は変更しないこと。** API・DB・`src/components/shell/**`・`src/components/watchlist/` の他のファイルは変更禁止。

## 確認（必ず全部実行して結果をレポートに書く）
- `npx tsc --noEmit`
- `npm run lint`
- `npm test`
- **`npm run build` / `next start` / `npm run desktop*` は実行しないこと**（ユーザーがアプリ使用中）。

## レポート
`docs/renovation/reports/T41.md` を新規作成し、日本語で次を書く。
- 変更・追加したファイルの一覧（1〜2行の説明つき）
- 2つの画面にどういうUIを足したか
- 409（既に登録済み）やエラーをどう扱ったか
- 指示書になかった細部をどう判断したか
- 確認コマンド3つの結果
- 未対応・相談事項
