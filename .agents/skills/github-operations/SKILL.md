---
name: github-operations
description: AI が GitHub CLI や Git のリモート操作を使うときに、1Password の専用 PAT で認証する。PR、Issue、CI の操作、push、fetch、pull に適用する。
---

# GitHub 操作

リポジトリ直下で作業する。ローカルの Git 操作は通常どおり行う。PR の作成とスタック登録には [PR 作成手順](../create-pull-request/SKILL.md)も使う。

## 認証

[1Password Environment](https://developer.1password.com/docs/environments/local-env-file/) を作業ツリー直下の `.ai.env` にマウントし、`GH_TOKEN` に `chiroruxx/nemumi` 用の Fine-grained PAT を設定する。push には Contents、PR 作成には Pull requests の読み書き権限が必要。管理者権限は付与しない。

- 以下の例は macOS の zsh で、コマンドごとに実行する。マウントの読み取りは並列に行わない。1Password の承認後はロックするまで他のプロセスも読み取れる。
- 認証や権限のエラーが出たら該当操作を止めて報告する。人間用のログイン、SSH 鍵、ブラウザで代行しない。保存済みの認証やリモート URL を変更しない。
- `.ai.env` を直接表示・コピー・source せず、トークンをログ、コマンド引数、Git 設定に残さない。シェルのトレースを無効にして使う。

## GitHub CLI

Git のリモート操作を伴わないコマンドに限る。`gh pr checkout` など内部で Git の通信を行う操作は避け、必要な取得や push は次節の手順で別に行う。PR 作成時は push 済みのブランチを `--head` で指定する。

末尾の `api user --silent` を `pr list` など目的の操作に置き換える。例は応答内容を表示せずに本人認証を確認する。トークンが空なら `gh` を起動しない。

```sh
(
  set +x
  unset GH_TOKEN GITHUB_TOKEN
  test -p .ai.env &&
    token=$(timeout 60 sed -nE 's/^GH_TOKEN="?(github_pat_[a-zA-Z0-9_]+)"?$/\1/p' .ai.env) &&
    GH_TOKEN="${token:?}" GIT_ALLOW_PROTOCOL=none GH_HOST=github.com GH_PROMPT_DISABLED=1 gh api user --silent
)
```

## Git のリモート操作

末尾の `push --dry-run origin HEAD` を目的の操作に置き換える。たとえば `fetch origin main`、`push -u origin HEAD` を指定する。コマンド内だけ SSH URL を HTTPS に変換し、保存済みの認証ヘルパーを無効にする。PAT は GitHub への認証時だけ読み取り、push 前のフックには渡さない。

```sh
(
  set +x
  unset GH_TOKEN GITHUB_TOKEN
  GIT_ALLOW_PROTOCOL=https GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=/usr/bin/false \
    git -c 'url.https://github.com/.insteadOf=git@github.com:' \
      -c http.extraHeader= -c credential.helper= \
      -c 'credential.https://github.com.helper=!test -p .ai.env && token=$(timeout 60 sed -nE "s/^GH_TOKEN=\"?(github_pat_[a-zA-Z0-9_]+)\"?$/\1/p" .ai.env) && GH_TOKEN="${token:?}" gh auth git-credential' \
      push --dry-run origin HEAD
)
```
