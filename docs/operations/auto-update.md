# コンテンツ自動更新の運用

同期・削除の仕様は [コンテンツ自動更新の要件](../projects/auto-update/requirements.md) を参照する。

## 設定

PR 作成には、この repository にインストールした GitHub App を使います。`APP_CLIENT_ID` を
`Settings > Secrets and variables > Actions > Variables` に、`APP_PRIVATE_KEY` を同じ画面の `Secrets` に登録してください。App
をこの repository にインストールし、`Contents: Read and write` と `Pull requests: Read and write` を付与します。branch
protection の bypass 権限は不要です。workflow の `GITHUB_TOKEN` は read-only のままです。

`CONTENT_AUTO_MERGE` が文字列 `true` のとき、必須 CI 成功後に auto-merge を要求します。それ以外（未設定を含む）は新たな自動マージを要求せず、PR
の確認・マージは手動です。自動マージを使う場合は repository 設定で Auto-merge と必須チェックも有効にしてください。初回は自動マージを無効にして差分と
CI を確認し、手動マージします。

## 初回運用チェックリスト

導入時に使う手順。各項目の本番での実施結果はこの文書に記録していない。

- [ ] GitHub App、Actions settings、repository permissions、Auto-merge
      と必須チェックを [設定手順](#設定) に沿って確認する。
- [ ] 本番前に `workflow_dispatch` を main 以外の選択branchからも試し、checkout が `main` のコードを使うことを確認する。
- [ ] 各サービスの実際の feed・既存 PR が期待どおり処理されることを確認する。
- [ ] 差分のない PR が閉じ、手動クローズ後も次回の差分で PR が作成・更新されることを確認する。
- [ ] 必須 CI 成功後の auto-merge と、false/未設定での手動マージを確認する。既存 PR に設定済みの auto-merge
      は変数変更だけでは解除されない。
- [ ] マージ後の Workers Builds と本番ページを確認し、同じ入力の再実行で不要な差分・PR が生じないことを確認する。

## 停止・復旧

`CONTENT_AUTO_MERGE=false` または未設定では、新しく自動マージを要求せず、同期・prune・PR作成は続く。既存PRに設定済みの
auto-merge は解除されないため、PR画面または `gh pr merge <番号> --disable-auto`
で解除する。更新ワークフローを無効化しても既存PRの自動マージは停止しない。自動処理全体を停止するときは更新ワークフローを無効化し、必要な既存PRの
auto-merge も解除する。

PR の手動クローズや automation branch への手動コミットでは自動処理は停止しない。automation branch は自動処理専用とし、手動変更は通常の
PR で `main`
に反映する。

feed/API/CI の失敗はActionsログとPRチェックを確認する。通信期限時に未確認のリンクは削除せず、次回の更新ワークフローで再確認する。HTTP
200 のサービス固有エラーページなど、公開状態を機械判定できないケースは手動確認する。
