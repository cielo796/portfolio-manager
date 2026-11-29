# T38 トップピックの右クリックメニュー

共通ルール: `docs/renovation/AGENT_RULES.md` を読んで必ず守ること。
作業ブランチは `feature/context-menus`（チェックアウト済み）。**Git 操作はしないこと**。

## 要望
トップピック画面（`/top-picks`、`src/components/top-picks/top-picks-workspace.tsx`）の一覧の行で、右クリックメニューを使えるようにする。

## 前提（既にあるものを再利用する。作り直さない）
| 使うもの | 場所 |
|---|---|
| メニュー部品 `ContextMenu` と型 `ContextMenuItem` | `src/components/shell/context-menu.tsx` |
| 確認ダイアログ `ConfirmDialog` | `src/components/shell/confirm-dialog.tsx` |
| Yahoo シンボル変換 `toYahooSymbol(symbol, market)` | `src/components/holdings/context-menu-items.ts` |
| 詳細画面へのリンク `detailHref(symbol)` | `src/components/detail/data.ts` |
| API 呼び出し `pickRequest(url, method?, body?)` | `src/components/top-picks/shared.ts` |

**手本になる実装が既にあります。必ず先に読んでから書いてください。**
- `src/components/holdings/context-menu-items.ts`（メニュー項目を組み立てる純粋関数）
- `src/components/holdings/use-holding-context-menu.tsx`（メニューの状態とアクションを持つフック）
- `src/components/watchlist/context-menu-items.ts`（T37 で追加済み。登録銘柄版。これに一番近い形で作る）

## 作るファイル（この3つ＋1つの編集だけ）
1. `src/components/top-picks/context-menu-items.ts`（新規）… 純粋関数
2. `src/components/top-picks/context-menu-items.test.ts`（新規）… 上のテスト
3. `src/components/top-picks/use-top-pick-context-menu.tsx`（新規）… フック
4. `src/components/top-picks/top-picks-workspace.tsx`（編集）… 行に `onContextMenu` を付けてフックを使う

**これ以外のファイルは変更しないこと。**（`shared.ts`、`pick-detail.tsx`、`add-pick-dialog.tsx`、API、DB、`src/components/shell/**` は変更禁止）

## 1. 純粋関数 `buildTopPickMenuItems`

```ts
// src/components/top-picks/context-menu-items.ts
import type { ContextMenuItem } from '@/components/shell/context-menu';
import type { TopPickView } from '@/types';

export type TopPickMenuActions = {
  detail: () => void;        // 銘柄詳細ページへ
  memo: () => void;          // 銘柄メモ作成へ
  select: () => void;        // 右ペインでこのピックを開く
  moveUp: () => void;        // 順位を1つ上げる
  moveDown: () => void;      // 順位を1つ下げる
  refresh: () => void;       // この銘柄だけ価格更新
  copyCode: () => void;
  copyName: () => void;
  yahoo: () => void;
  remove: () => void;        // ピックから外す（確認ダイアログを出す）
  add: () => void;           // ピックを追加（行以外の右クリック用）
};

export function buildTopPickMenuItems({ pick, index, total, tab, pickCount, actions }: {
  pick?: TopPickView;         // 行以外を右クリックしたときは undefined
  index: number;              // 一覧の中での位置（0始まり）
  total: number;              // 一覧の件数
  tab: 'current' | 'removed';
  pickCount: number;          // 現在のピック件数（追加の可否判定に使う）
  actions: TopPickMenuActions;
}): ContextMenuItem[]
```

### 返す内容

**(a) `pick` が undefined のとき（行以外の右クリック）**
```
[ ＋ ピックを追加…  ]   ← pickCount >= 10 なら disabled、disabledReason は 'トップピックは最大10件です。'
```

**(b) `tab === 'removed'` のとき（外したピックの行）**
```
銘柄詳細を開く
銘柄メモを書く
──────────
コードをコピー
銘柄名をコピー
Yahoo Finance で開く
```

**(c) `tab === 'current'` のとき（現在のピックの行）**
```
銘柄詳細を開く          shortcut: 'Enter'
ピックの詳細を開く
銘柄メモを書く
──────────
順位を上げる            shortcut: 'Alt+↑'   index === 0 なら disabled（理由: '既に最上位です。'）
順位を下げる            shortcut: 'Alt+↓'   index === total - 1 なら disabled（理由: '既に最下位です。'）
──────────
価格を更新
コードをコピー
銘柄名をコピー
Yahoo Finance で開く
──────────
ピックから外す…         danger: true
```

区切り線は文字列 `'separator'` を配列に入れる。各項目の `id` は英小文字のケバブケース（`detail` / `pick-detail` / `memo` / `move-up` / `move-down` / `refresh` / `copy-code` / `copy-name` / `yahoo` / `remove` / `add`）。

## 2. テスト `context-menu-items.test.ts`
`vitest` で書く（`import { describe, expect, it } from 'vitest';`）。DBには一切触らないこと。
最低限この5つを検証する。

1. `pick` を渡さないと「＋ ピックを追加…」1件だけが返る
2. `pickCount` が 10 のとき、その追加項目が `disabled: true` になる
3. `tab: 'removed'` のとき「ピックから外す…」「順位を上げる」が**含まれない**
4. `index: 0` のとき「順位を上げる」が `disabled: true`、`index: total - 1` のとき「順位を下げる」が `disabled: true`
5. `tab: 'current'` の項目に `danger: true` の「ピックから外す…」が含まれる

セパレータを除いて `id` の配列を取り出すヘルパーを書くと楽です。

## 3. フック `use-top-pick-context-menu.tsx`
`src/components/holdings/use-holding-context-menu.tsx` と同じ形にする。

- `useState` で `{ x, y, pick?, target, key }` を持ち、`openMenu(x, y, target, pick?)` で開く。
- `key` は連番（`useRef` のカウンタ）。同じ位置で開き直したときに作り直すため。
- 行を右クリックしたら、その行を選択状態にする（`onSelect` コールバックを呼ぶ）。
- `ContextMenu` に `items` / `x` / `y` / `returnFocus={target}` / `onClose` を渡す。
- 「ピックから外す…」は `ConfirmDialog` を出す。タイトルは `ピックから外す`、本文は `<銘柄名>（#<順位>）をトップピックから外します。成績は記録として残ります。` 、`confirmLabel` は `外す`。確定したら呼び出し側から渡された `onRemove(pick)` を呼ぶ。
- `window.confirm` / `window.alert` は**使わない**。エラーは `role="alert"` の要素で画面に出す。
- フックは `{ openMenu, element, errorElement }` を返す。

### 各アクションの実装
| 項目 | 実装 |
|---|---|
| 銘柄詳細を開く | `router.push(detailHref({ symbol: pick.symbol, market: pick.market }))` |
| ピックの詳細を開く | 呼び出し側の `onSelect(pick.id)` |
| 銘柄メモを書く | `router.push('/memos?symbol=' + encodeURIComponent(pick.symbol) + '&market=' + pick.market + '&new=1')` |
| 順位を上げる/下げる | 呼び出し側から渡された `onReorder(sourceId, targetId)` を呼ぶ（`top-picks-workspace.tsx` の既存 `reorder` 関数をそのまま渡す） |
| 価格を更新 | `POST /api/prices` に `{ symbols: [{ symbol, market, name }] }` を送り、成功したら呼び出し側の `onRefreshed()` を呼ぶ。`window.location.reload()` は使わない |
| コードをコピー | `navigator.clipboard.writeText(pick.symbol)` |
| 銘柄名をコピー | `navigator.clipboard.writeText(pick.name)` |
| Yahoo Finance で開く | `window.open('https://finance.yahoo.com/quote/' + encodeURIComponent(toYahooSymbol(pick.symbol, pick.market)), '_blank', 'noopener,noreferrer')` |
| ピックから外す | 確認後に呼び出し側の `onRemove(pick)` |
| ＋ ピックを追加… | 呼び出し側の `onAdd()` |

## 4. `top-picks-workspace.tsx` への組み込み
- 既存の `remove`（現在は選択中のピックを外す）を、**引数でピックを受け取れる形**に変える。`remove(pick)` のように。既存の `PickDetail` から呼ばれている `onRemove` も壊さないこと（`onRemove={() => remove(selected)}` のように渡す）。
- 一覧の `<tr>` に `onContextMenu` を付け、`event.preventDefault()` してから `openMenu(event.clientX, event.clientY, event.currentTarget, pick)` を呼ぶ。
- `<tbody>` または一覧のスクロール領域（`id="picks-table"` の div）にも `onContextMenu` を付け、行以外で開いたときは `pick` を渡さずに呼ぶ。行の `onContextMenu` では `event.stopPropagation()` して二重に開かないようにする。
- キーボードからも開けるように、`<tr>` に `tabIndex={0}` を付け、`onKeyDown` で `Shift+F10` と `ContextMenu` キー（`event.key === 'ContextMenu'`）に反応させる。位置は行の `getBoundingClientRect()` の左下あたりでよい。
- フックが返す `element` と `errorElement` を JSX の中に置く。
- **既存のドラッグ並べ替え、Alt+↑↓、行クリックでの選択、タブ切り替えを壊さないこと。**

## 5. 既存の挙動を壊さない
- 右クリックでブラウザ標準メニューが出ないこと。
- `busy` 中（`busy === true`）は順位変更・外す・追加を実行しない（無効にするか、何もしない）。

## 確認（必ず全部実行して結果をレポートに書く）
- `npx tsc --noEmit`
- `npm run lint`
- `npm test`
- **`npm run build` / `next start` / `npm run desktop*` は実行しないこと**（ユーザーが本番DBでアプリを使用中）。

## レポート
`docs/renovation/reports/T38.md` を新規作成し、日本語で次を書く。
- 変更・追加したファイルの一覧（1〜2行の説明つき）
- 実装したメニュー構成
- 指示書になかった細部をどう判断したか
- 確認コマンド3つの結果
- 未対応・相談事項
