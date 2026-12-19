# Slack から活動記録を追加するための初期設定

[プロジェクト概要](README.md) · [投稿テンプレートと要件](requirements.md)

Slack と GitHub の管理者が初回に行う。投稿者はログイン済みの Slack だけで投稿できる。[活動記録用のワークフロー](../../../.github/workflows/slack-activities.yml) が毎時 23 分（UTC）に起動する。

## 1. 投稿先と案内を用意する

1. Slack に活動記録専用のパブリックチャンネルを作る。名前は自由に決め、チャンネル詳細から ID をコピーして控える。
2. チャンネル上部の「＋」から Canvas を追加し、[案内文](requirements.md#案内文)を記入例とコピー用テンプレートまで貼り付ける。記入例とテンプレートは別々のコードブロックにする。 [チャンネルへのタブ追加](https://slack.com/help/articles/32562841868307-Add-and-manage-tabs-in-channels-and-direct-messages)
3. チャンネルのトピックに次の案内を設定する。

   > 活動を 1 件ずつ直接投稿してください。日時（例 2026-12-17）と内容（例 勉強会で登壇しました）は必須です。Canvas の「活動投稿」から始まる 5 行をコピーして使ってください。

4. スマートフォンでトピックと Canvas を開き、「活動投稿」を含むテンプレートの 5 行をチャンネルの投稿欄へコピーできることを確認する。

## 2. Slack App を設定する

1. [Slack のアプリ管理画面](https://api.slack.com/apps) で `Create New App > From scratch` を選び、アプリ名と対象ワークスペースを指定する。
2. `OAuth & Permissions > Bot Token Scopes` に `channels:history` を追加する。 [チャンネル履歴の読み取り権限](https://docs.slack.dev/reference/methods/conversations.history/)
3. 同じ画面からワークスペースにインストールし、発行された `Bot User OAuth Token` を手順 4 で使う。
4. 専用チャンネルで `/invite @アプリ名` を実行し、ボットの参加を確認する。

## 3. GitHub App と失敗通知を確認する

1. [既存のコンテンツ自動更新の設定](../../operations/auto-update.md#設定)を参照し、既存の GitHub App が `nemumi` にインストール済みで、`Contents` と `Pull requests` に読み書き権限があることを確認する。
2. [リポジトリの設定](https://github.com/chiroruxx/nemumi/settings) の `Actions > General` でワークフローの実行が許可されていることを確認する。
3. [個人の通知設定](https://github.com/settings/notifications) で GitHub Actions の失敗通知をメールで受け取れることを確認する。定期実行の通知先はワークフローの作成者、実行スケジュールの最終変更者、再有効化した人のいずれかになる。変更時には通知先も確認する。 [GitHub Actions の通知先](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)

## 4. GitHub Actions に設定を登録する

[Secrets and variables > Actions](https://github.com/chiroruxx/nemumi/settings/secrets/actions) を開く。先にトークンを登録する。チャンネル ID を登録すると、次回の定期実行から投稿の取り込みが始まる。

| 登録先    | 新規登録                                           | 登録済みの設定を確認 |
| --------- | -------------------------------------------------- | -------------------- |
| Secrets   | `SLACK_BOT_TOKEN` に手順 2 の Bot User OAuth Token | `APP_PRIVATE_KEY`    |
| Variables | `SLACK_CHANNEL_ID` に手順 1 のチャンネル ID        | `APP_CLIENT_ID`      |

## 5. 投稿から公開までを確認する

ワークフローが `main` に入り、[Actions](https://github.com/chiroruxx/nemumi/actions) で有効になったら、公開してよい活動を 2 件用意する。少なくとも 1 件は記事と活動を合わせた最新 10 件に入るものを使う。

- [ ] スマートフォンからテンプレートを使ってチャンネルに直接 2 件投稿する。1 件は正しく記入し、もう 1 件は動作確認のため日時だけ空欄にする。
- [ ] 次の毎時実行で正常な投稿だけに[通常の PR](https://github.com/chiroruxx/nemumi/pulls) が 1 件作られ、ワークフローは失敗する。失敗メールが届き、Slack には通知もリアクションも付かない。
- [ ] そのまま次の実行を待つ。再び失敗し、正常な投稿の PR は増えない。
- [ ] Slack で元の投稿に日付を追記する。次の実行で修正した投稿の PR が 1 件作成され、ほかに不備がなければ成功する。
- [ ] 各 PR の差分で `src/content/activities/` に対応する活動の YAML が 1 件ずつ追加されたことを確認する。CI 成功後に手動でマージし、デプロイ後に[トップページ](https://nemumi.dev/)で表示を確認する。
