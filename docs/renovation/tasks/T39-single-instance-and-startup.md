# T39 重複起動の防止と起動の高速化

共通ルール: `docs/renovation/AGENT_RULES.md`、`docs/renovation/PLAN.md`、`docs/renovation/DESKTOP.md` を読むこと。
作業ブランチは `feature/app-shell-improvements`（チェックアウト済み）。**Git 操作はしないこと**。

## 調査済みの事実（レビュー担当が実機で確認した内容。これを前提にすること）

アプリはショートカット（`scripts/launch-desktop.vbs`）から起動され、流れは次のとおり。

```
ショートカット → wscript → cmd /c npm run desktop:start >> data/logs/desktop-YYYYMMDD.log
            → node electron/desktop-runner.mjs start   ← ランチャー本体（ここに多重起動の防御が無い）
                 ├─ electron を spawn            （electron/main.mjs に requestSingleInstanceLock あり）
                 ├─ sync relay を 38400 で listen
                 └─ next start を別ポートで spawn
```

1. **多重起動の防御が Electron 側にしか無い。** `electron/main.mjs` は `requestSingleInstanceLock()` を持つが、`desktop-runner.mjs` には何も無い。2回目の起動でも npm・ランナー・Electron の spawn まで一通り走る。
2. **同じ日に2回起動すると、たまたまログファイルの排他で弾かれている。** VBS が `>> data/logs/desktop-YYYYMMDD.log` で追記するため、1つ目のプロセスがファイルを掴んでいる間は2つ目の cmd が即座に失敗する。**日付が変わってログ名が変わると、この偶然の防御は効かなくなる。** 実際に別ログ名で起動したところ、2つ目のランナー（別PID）が起動した。
3. 2つ目の Electron は lock を取れずに終了し、それを受けてランナーも終了するため、最終的にウィンドウは1つに収まる。ただし **約20秒ぶん npm とランナーと Electron の起動コストを払ったうえで、ユーザーには何も起きない。**既存ウィンドウが前面に出ることもログに記録されることもない。
4. 現在の起動時間は **ショートカット実行からウィンドウ表示まで約14秒**（ログ上は Next.js の `Ready in 6.3s`、Electron の renderer 生成までが 07:20:21→07:20:35）。起動が遅いせいでユーザーがもう一度ショートカットを叩き、それが重複起動の引き金になっている。

## 1. 多重起動の防止（ランチャー側）

`electron/desktop-runner.mjs` に、**重い処理を始める前に**効く排他を入れる。

- 起動直後（Electron の spawn より前、ビルドやポート探索より前）に排他を取得する。取れなければ、既存インスタンスに「前面に出ろ」と伝えてから、**終了コード0で静かに終了する**。
- 排他の方法は次のどちらかを選ぶ（判断はレポートに書くこと）。
  - `data/desktop.lock` にPIDと sync relay ポートを書き、`fs.openSync(path, 'wx')` で排他作成する方式。取得できなかったときは、中のPIDが生きているかを確認し、死んでいれば（前回の異常終了）ロックを奪って続行する。**生きているPIDのロックを奪ってはいけない。**
  - sync relay と同じ要領で、固定ポートを排他バインドして「自分が唯一」と判定する方式。
- 既存インスタンスを前面に出す手段は、`electron/main.mjs` の `app.on('second-instance', focusWindow)` が既にあるので、**ランナーからは Electron を1回だけ `--pm-focus-existing` のような形で起動して lock 獲得失敗→`second-instance` 発火→即終了させる**のが最小の実装。他に良い方法があればそれでもよい。
- 終了する前に、ユーザー向けログに「既に起動しています。既存のウィンドウを前面に表示しました。」と1行書く。
- 異常終了でロックが残った場合に、次回以降ずっと起動できなくなることが無いようにすること（上の「死んだPIDなら奪う」）。正常終了時はロックを消す。

### VBS 側
`scripts/launch-desktop.vbs` のログ追記が同日2重起動を偶然ブロックしている件も直す。ログが掴めなくても起動処理自体は走るようにし、多重起動の判定は上のロックだけが行うようにする（例: 追記に失敗したら別名のログに落とす、など）。**偶然の排他に頼らないこと。**

## 2. 起動の高速化

まず **現状を計測してから** 手を入れること。`desktop-runner.mjs` に各段階の所要時間（ランナー開始→Electron spawn→relay→Next spawn→Next ready→ウィンドウ表示）を `[desktop] timing ...` の形でログ出力する仕組みを入れ、**改善前と改善後の数値をレポートに表で載せる**こと。

そのうえで、効果が見込める順に手を入れる。やらない判断をしたものは理由をレポートに書くこと。

- **`next.config.ts` に `outputFileTracingRoot` を設定する。** 現在 Next.js が「複数のロックファイルを検出した」と警告しており（`dist-desktop/PortfolioManager/resources/app/package-lock.json` を拾っている）、ワークスペース推定が走っている。
- **Next の起動待ちのポーリング間隔**が 500ms 固定。最初の数秒は 100ms 程度の短い間隔にして、立ち上がり検知の遅れを減らす。
- **直列になっている処理を並列化する。** 現在はランナーが Electron の `desktop-ready` を待ってからポート探索→relay→Next spawn と直列に進む。Electron の起動待ちと Next の起動は同時に進められるはず。順序に意味がある箇所（`desktop-start` の送信タイミングなど）は壊さないこと。
- **mDNS ディスカバリ（`refreshDiscovery`）を起動の直列経路から外す。** 現在は Next ready の後、`desktop-start` 送信の前に1回待っている。ウィンドウ表示後に回してよい。
- `protectWindowsProcessTree` が PowerShell を1プロセス起動している。これが計測上有意なら、ウィンドウ表示後に回すか、起動と並行させる。
- `electron/main.mjs` 側で、ウィンドウをもっと早く見せられないか検討する。現在は `show: false` で URL 読み込み後の `ready-to-show` まで何も出ない。**ただし「読み込み中の白い画面を見せる」だけの変更はしないこと**（かえって体感が悪くなる）。やるなら、アプリのデザイントークンに合わせた簡単な起動画面を出す方式にし、判断をレポートに書くこと。

**目標**: ショートカット実行からウィンドウ表示までを現状の約14秒から**8秒以下**に。達成できなければ、どこが律速だったかをレポートに書くこと（未達自体は失格ではない）。

## 3. テスト
`electron/` には既に `desktop-lifecycle.test.mjs` / `desktop.test.mjs` / `main.test.mjs` があり、`npm run test:desktop` で動く。同じ方式で次を検証すること。

1. ロックが空いているとき、ランナーは通常どおり起動処理を進める
2. 生きているPIDのロックがあるとき、ランナーは Electron や Next を spawn せずに終了コード0で終わる
3. 死んだPIDのロックが残っているとき、ランナーはロックを奪って起動する
4. 正常終了時にロックファイルが消える
5. 段階ごとの所要時間ログが出力される

実プロセスを起動しないこと（既存テストと同じく spawn を差し替える）。

## 変更してよいファイル
- `electron/desktop-runner.mjs`、`electron/main.mjs`
- `electron/*.test.mjs`（新規追加を含む）
- `scripts/launch-desktop.vbs`
- `next.config.ts`
- `.gitignore`（ロックファイルを無視する必要がある場合）
- `docs/renovation/reports/T39.md`（新規）

`src/**` と API と DB は**変更しないこと**。

## 確認
- `npx tsc --noEmit`
- `npm run lint`
- `npm test`
- `npm run test:desktop`
- **`npm run desktop` / `npm run desktop:start` / `next start` を実行しないこと。**ユーザーがアプリを起動したまま作業しています。起動時間の計測はレビュー担当が実機で行うので、**計測用のログ出力を入れるところまでが担当範囲**です。`npm run build` も実行しないこと。

## レポート
`docs/renovation/reports/T39.md` に、採用した排他方式とその理由、VBS の変更内容、高速化で入れた施策と見送った施策（理由つき）、計測ログの見方、確認コマンドの結果、未対応・相談事項を書くこと。
