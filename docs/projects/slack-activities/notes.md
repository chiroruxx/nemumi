# Slack から活動記録を追加するための AI 作業メモ

[プロジェクト概要](README.md) · [必須要件](requirements.md)

## 実装時の確認事項

- Slack の Bot Token とチャンネル ID で [conversations.history](https://docs.slack.dev/reference/methods/conversations.history/) を呼ぶ。チャンネル名は任意。履歴に含まれるメッセージは、投稿者や種別を問わず 1 行目の「活動投稿」で識別する。
- Slack API が返すリンク表記（例 `<https://example.com/event>`）を URL に戻す。項目名直後の半角コロンで値を切り出し、URL 内のコロンは残す。
- 日時は `startDate`、タグは `types`、内容は `title`、リンクは `url` に対応する。タグは半角・全角スペースで分割し、空要素を除く。[共通スキーマ](../../../src/config/content-schema.ts) と [活動記録の定義](../../../src/content.config.ts) を参照する。
- [既存の PR 作成アクション](../../../.github/actions/content-pull-request/action.yml) を使う場合は、投稿ごとにブランチを分け、`add-paths` にその投稿の YAML だけを指定する。`auto-merge` は無効にする。既存の GitHub App で通常の PR を直接作成し、Issue の作成や権限追加は不要。
- [無料プランの履歴](https://slack.com/help/articles/115002422943-Usage-limits-for-free-workspaces) は直近 90 日分。古い投稿が取得できなくなった場合の扱いは未決。

## 実装メモ

- 毎時 23 分に起動する。設定名は[初期設定](setup.md)を参照。投稿ごとに独立したジョブで PR を作成する。1 回の実行で GitHub Actions のマトリックスのジョブ数や出力サイズの上限を超える分は次回に回す。
- チャンネル ID と投稿の `ts` をハイフンでつなぎ、ブランチ名とファイル名に使う。書式検証の前に、クローズ済みも含む PR のブランチ名から取り込み済みの投稿を除く。
- 前回の実行時刻だけで取得対象を絞ると、前回不備だった投稿の修正を見落とす。未処理の投稿は次回も検証し、混在時は正常分の PR 作成後に失敗を返す。失敗ログから対象投稿と不備の項目を特定できるようにする。

## 実装裁量

- 重複検出に使う識別子の形式、ページごとの取得件数、毎時の起動分。

## 未採用候補

- 日付と内容だけの 1 行投稿、複数行の説明、空欄の項目の省略。
- スレッド返信の個別取得、案内の定期再投稿、Slack への処理結果の通知。
- 取り込み後の編集の自動反映、複数投稿をまとめた PR、Issue を経由した Copilot への依頼。
