---
name: create-pull-request
description: GitHub で PR を作成するときや、既存の PR をスタックに追加するときに使う。依存関係に応じて base を選び、GitHub 上の登録結果と CI を確認する。
---

# Pull Request の作成

以下の `gh` と Git のリモート操作には [GitHub 操作スキル](../github-operations/SKILL.md)の認証手順を適用する。

## 変更範囲と提出先

1. [AGENTS.md](../../../AGENTS.md) に従って変更を責務ごとに分け、必要な検査とローカルレビューを済ませる。
2. 依存する PR があれば、その head ブランチを base にする。独立した PR は指定された提出先、指定がなければ既定ブランチを base にする。
3. `git diff <base>...HEAD` で今回の差分を確認し、head ブランチを push する。base には最新のリモート追跡ブランチを使う。
4. 同じ head の既存 PR があれば再利用する。新規の場合は[テンプレート](../../../.github/PULL_REQUEST_TEMPLATE.md)に沿って「概要」「背景」を書き、必要な場合だけ「詳細」を追加して `gh pr create --base <base> --head <head>` で作成する。独立した PR は「完了確認」に進む。

## 依存する PR の登録

base の設定だけでは GitHub のスタックに登録されない。依存先まで含めて、先にマージする順に PR 番号を並べる。以下は PR #101 に #102 が依存し、#102 に #103 が依存する例。番号は実際のものに置き換える。

```sh
gh stack link 101 102 103
```

既存スタックの末尾に追加する場合は、先頭にスタック番号を指定できる。例えばスタック #104 に #101 と #102 が登録済みなら、次のコマンドで #103 を追加する。

```sh
gh stack link 104 103
```

登録後は GitHub API からスタック番号と構成を取得する。

```sh
stack_number=$(gh api repos/{owner}/{repo}/pulls/103 --jq '.stack.number // empty') &&
  test -n "$stack_number" &&
  gh api "repos/{owner}/{repo}/stacks/$stack_number" --jq '.pull_requests[] | [.number, .base.ref, .head.ref] | @tsv'
```

対象の PR がすべて同じスタックに依存順で並び、各後続 PR の base が直前の head と一致することを確認する。スタック番号が空、順序が違う、取得に失敗したなど、登録を確認できない場合は完了扱いにしない。CLI が使えない場合、人間は [GitHub の PR 画面](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-stacked-pull-requests)からも登録できる。

## 完了確認

各 PR の base と head を `gh pr view <PR番号> --json baseRefName,headRefName` で照合し、`gh pr checks <PR番号> --watch` で CI を確認する。PR の URL、該当する場合は確認したスタック番号と順序、CI の結果を報告する。未確認の項目や失敗があれば明示する。
