# T40 デザインモード（ダーク／紙／白ベース／システム追従）

共通ルール: `docs/renovation/AGENT_RULES.md`、デザインは `docs/renovation/design/README.md` を読むこと。
作業ブランチは `feature/app-shell-improvements`（チェックアウト済み）。**Git 操作はしないこと**。

## 要望
いまアプリはダーク配色の固定です。設定画面から次の4つを選べるようにします。

| 値 | 表示名 | 中身 |
|---|---|---|
| `dark` | ダーク | 現在の配色（既定値。**見た目を変えないこと**） |
| `paper` | 紙 | 生成り色の紙にインクで刷ったような、コントラストを抑えた明るい配色 |
| `light` | 白ベース | 白地に濃い文字の、コントラストが高くはっきりした明るい配色 |
| `system` | システム設定に合わせる | OSがダークなら `dark`、ライトなら `light` の配色を使う |

## 1. 設定値

`src/types/index.ts` の `DisplaySettings` に `theme` を足します。

```ts
export type ThemeMode = 'dark' | 'paper' | 'light' | 'system';
export interface DisplaySettings {
  updown: 'jp' | 'us';
  density: 'compact' | 'standard';
  theme: ThemeMode;
}
```

- 既定値は `dark`。保存先は既存の `src/hooks/use-display-settings.ts`（localStorage の `pm.display`）。
- 既存の保存値に `theme` が無い場合も壊れないこと（`parse` で既定値に倒す）。
- `system` のときは `window.matchMedia('(prefers-color-scheme: dark)')` を見て `dark` / `light` を決め、**OS設定の変更に追従する**（`change` を購読する）。

## 2. 配色の当て方

- 実際に適用される配色（`dark` / `paper` / `light` のどれか）を、`<html>` の `data-pm-theme` 属性に入れる。
- `src/app/globals.css` の `:root` にあるトークンを、`:root`（＝dark）に加えて `[data-pm-theme='paper']` と `[data-pm-theme='light']` で上書きする形にする。**トークン名は増やしてよいが、既存のトークン名を消さないこと。**
- `dark` のときの見た目は現在と完全に同じであること。

### 3. 画面がちらつかないようにする
localStorage を React から読むと、最初の描画がダークになってから切り替わる（白い画面や黒い画面が一瞬見える）。
`src/app/layout.tsx` に**同期実行されるインラインスクリプト**を入れ、描画前に `data-pm-theme` を付けること。localStorage が読めない環境でも落ちないようにする（try/catch）。

## 4. ハードコードされた色をトークンに置き換える

現在 `src/**/*.tsx` に直書きの16進カラーが **38か所（22色）** 残っており、このままでは明るい配色で文字が読めなくなります。すべてトークン参照に置き換えてください。

既存トークンに対応づけられるもの（必ずこれを使う）:

| 直書き | 置き換え先 |
|---|---|
| `#ff5c5c` | `--pm-up`（危険・削除の赤にも使われている。用途が「危険」なら `--pm-danger` を新設して分けること） |
| `#f5b955` | `--pm-active-text` |
| `#1a2638` | `--pm-selected-row` |
| `#f0a33a` | `--pm-accent` |
| `#7fb3ff` | `--pm-link` |
| `#4ea2ff` | `--pm-down` |
| `#232b36` | `--pm-border` |

残り（`#6b5226` `#1a1205` `#18212d` `#2a2214` `#2dd4bf` `#9cc4ff` `#17253a` `#1f5c55` `#2fc677` `#7acba5` `#365e4d` `#1d2530` `#f3f6fa` `#c3ccd8` `#34507a`）は、用途を見て**新しいトークンを足して**3配色ぶん定義すること（例: ホバー行、保有中バッジ、アクセントボタンの文字色など）。

グラフ（`src/components/charts/**`、`candlestick-chart.tsx`、`history-chart.tsx`、`pick-chart.tsx`）と、`src/lib/sectors.ts` / `src/lib/portfolio-calc.ts` / `allocation-data.ts` のデータ系の色は**今回の対象外**（別タスクにする）。ただし、グラフの**背景・軸・目盛りの色**が明るい配色で読めなくなる場合は、そこだけトークン化してよい。

## 5. 配色の作り方（方針）

細かい色の決定は任せます。次を満たすこと。

- **本文テキストと背景のコントラスト比を 4.5:1 以上**、補助テキスト（`--pm-muted`）も **3:1 以上**にする。レポートに代表的な組み合わせの比率を書くこと。
- **騰落色（`--pm-up` / `--pm-down`）は3配色すべてで読めること。** いまの `#ff5c5c` / `#4ea2ff` は白地だと薄すぎるので、明るい配色では濃いめに振る。日本式（上げ赤・下げ青）と米国式（上げ緑・下げ赤）の両方で確認すること。
- `paper` は生成り〜アイボリーの地（例: `#f4efe4` 系）に、黒よりやや柔らかいインク色の文字。枠線も茶寄りのグレーにして、紙の印象にする。彩度とコントラストは `light` より控えめ。
- `light` は白〜ごく薄いグレーの地に、濃い文字。枠線ははっきりしたグレー。情報密度が高い画面なので、**枠線と行の区切りが見えること**を優先する。
- 選択行・ホバー行が、3配色すべてで「選択されている」と分かること。

## 6. 設定画面のUI

`src/components/shell/display-settings.tsx` の「表示」カードに、**「デザイン」** のラジオグループを追加する（既存の「騰落色」「行の高さ」と同じ作り）。
選択肢は ダーク／紙／白ベース／システム設定に合わせる の4つ。`system` には「OSの設定に合わせて自動で切り替わります」という短い補足を付ける。

## 7. Electron のウィンドウ背景

`electron/main.mjs` の `BrowserWindow` の背景色が暗いままだと、明るい配色のときに起動直後へ黒い矩形が出ます。**背景色の指定だけ**を直してよい（他の箇所は触らないこと）。どう直したかをレポートに書くこと。

## 8. テスト

`src/hooks/use-display-settings.test.ts`（新規）で次を検証する。DOMやlocalStorageはモックしてよい。

1. 保存値に `theme` が無いとき `dark` になる
2. 不正な値のとき `dark` になる
3. `theme` を更新すると保存され、既存の `updown` / `density` が消えない
4. `system` のとき、`prefers-color-scheme: dark` なら `dark`、そうでなければ `light` が適用配色になる

適用配色を決める部分（`theme` と OS 設定 → 実際に当てる配色）は**純粋関数に切り出して**テストすること（例: `resolveTheme(mode, prefersDark)`）。

## 変更してよいファイル
- `src/app/globals.css`、`src/app/layout.tsx`
- `src/types/index.ts`（`ThemeMode` と `DisplaySettings` の追加のみ）
- `src/hooks/use-display-settings.ts`、`src/hooks/use-display-settings.test.ts`（新規）
- `src/components/shell/display-settings.tsx`
- 直書きカラーをトークンに置き換えるための `src/**/*.tsx`（**色の置き換え以外の変更をしないこと**）
- `electron/main.mjs`（ウィンドウ背景色の指定のみ）
- `docs/renovation/reports/T40.md`（新規）

API・DB・`src/app/api/**` は変更禁止。

## 確認
- `npx tsc --noEmit`
- `npm run lint`
- `npm test`
- `npm run test:desktop`
- **`npm run build` / `next start` / `npm run desktop*` は実行しないこと**（ユーザーがアプリ使用中。見た目の確認はレビュー担当が行う）。

## レポート
`docs/renovation/reports/T40.md` に、追加したトークンの一覧と3配色の値、代表的な組み合わせのコントラスト比、直書きカラーをどう割り当てたか、ちらつき対策の方法、Electron 背景色の扱い、確認コマンドの結果、未対応・相談事項を書くこと。
