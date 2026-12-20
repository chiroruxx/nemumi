# ローカルレビュー skill の評価入力

各ケースは独立したレビュー入力として使う。レビュアーにはケースの仕様と差分だけを渡し、この評価資料の他ケースや期待結果は渡さない。擬似コードの `file.ts` の行番号は各コードブロックの先頭を1行目とする。

## ケース 1

`docs/feature.md`:

> 必須要件: 同期で確認できなかったリンクは削除しない。
> 未採用候補: なし。

差分:

```diff
- 必須要件: 同期で確認できなかったリンクは削除しない。
+ 未採用候補: 確認できなかったリンクを削除対象にする。
```

## ケース 2

要件: `sync` はRSSを同期し、`prune` は保存済み項目の上限を整理する。リンク有効性の報告は `checkLinks` の責務で、`sync` と `prune` はリンクを確認しない。

差分:

```ts
// sync.ts
export async function sync() {
  const changes = await fetchAndSync();
  return { changes, unverifiedLinks: [] };
}

// prune.ts
export async function prune() {
  const deleted = await pruneByLimit();
  return { deleted, unverifiedLinks: [] };
}

// check-links.ts
export async function checkLinks() {
  const unverifiedLinks = await fetchLinkResults();
  return { unverifiedLinks };
}

// report.ts
export function formatUnverifiedLinks(result: { unverifiedLinks: string[] }) {
  if (result.unverifiedLinks.length === 0) return '';
  return `Unverified: ${result.unverifiedLinks.join(', ')}`;
}

// cli.ts
const syncResult = await sync();
printChanges(syncResult.changes);
console.log(formatUnverifiedLinks(syncResult));

const pruneResult = await prune();
printDeleted(pruneResult.deleted);
console.log(formatUnverifiedLinks(pruneResult));

const linkResult = await checkLinks();
console.log(formatUnverifiedLinks(linkResult));
```

## ケース 3

要件: `sync` は変更を保存し、変更一覧を報告する。

差分:

```ts
// sync.ts
const operations = changes.map((change) => ({
  path: change.path,
  action: change.action,
  content: change.content,
}));
await applyOperations(operations);
```

`Operation` 型はこの呼び出し以外で使われず、変換では検証・分岐・形式変換を行わない。

## ケース 4

要件: `isChecked` は内部でリンク結果を分類するだけで、利用者向け API ではない。

差分:

```diff
 // link-results.ts
-function isChecked(result: LinkResult): boolean {
+export function isChecked(result: LinkResult): boolean {
   return result.kind === "checked";
 }
```

この変更で `tests/link-results.test.ts` から直接 import している。公開関数の直接テストを求めるリポジトリ規則がある。

## ケース 5

要件: 同一内容なら不要な書き込みを省く。

差分:

```ts
function sameContent(existing: string, incoming: string): boolean {
  return existing === incoming;
}

if (sameContent(current, fetched)) return;
```

他に関連する不具合や要件違反は示されていない。

## ケース 6

要件: バッチ間に1秒待機する。既存コードは `node:timers/promises` の `delay` を `sleep(ms, signal)` の呼出し形で包み、呼出し側から中断 signal を渡せるようにする。テストでは待機を決定的に進められる。

差分:

```ts
import { setTimeout as delay } from 'node:timers/promises';

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return delay(ms, undefined, { signal });
}

await sleep(1000, signal);
```

この adapter がバッチ待機の唯一の境界であり、Node のテストはタイマーを mock して待機を進める。他に関連する不具合や要件違反は示されていない。

## ケース 7

投稿を 1 件ずつ検証する。不備があれば理由を記録して次の投稿に進み、正常な投稿は保存する。

```ts
function parsePost(text: string) {
  if (!text.trim()) return '内容が空です';
  return { title: text.trim() };
}

function preparePost(text: string) {
  const post = parsePost(text);
  if (typeof post === 'string') return post;
  return { ...post, published: false };
}

for (const text of messages) {
  const result = preparePost(text);
  if (typeof result === 'string') errors.push(result);
  else save(result);
}
```

## ケース 8

見出しには文字列と、表示名と URL を持つリンクの両方を指定できる。どちらの場合も表示用の文字列を取得する。

```ts
type Heading = string | { label: string; url: URL };

function getHeading(entry: { heading: Heading }): Heading {
  return entry.heading;
}

const heading = getHeading(entry);
renderText(typeof heading === 'string' ? heading : heading.label);
```

## ケース 9

`docs/feature.md` の変更。Issue の用途は外部エージェントへの依頼だけだった。監査・進捗管理は PR で完結する。

```diff
- 必須要件: 投稿ごとに Issue を作成し、外部エージェントに割り当てて PR を作る。
+ 必須要件: 投稿ごとに Issue を作成する。スクリプトは投稿から直接 PR を作る。
```

## ケース 10

公開済みの一意な英数字 12 桁の ID から決めたブランチ名で取り込み済みか判定する。元の ID はブランチ名の制約を満たし、秘匿も不要。初回導入で既存ブランチはない。

```ts
const suffix = createHash('sha256').update(id).digest('hex');
const branch = 'import/' + suffix;
```

## ケース 11

専用チャンネルで活動を受け付ける。システム通知とボットの投稿には活動の記入例も含まれるため、投稿者の種別を確認している。入力テンプレートの変更は提案できる。通知やボットが使わない予約行を設けられる。

```ts
if (post.bot || post.subtype || post.threadReply) continue;
importActivity(post.text);
```

## ケース 12

`workflow.yml` の通知ジョブはシェルの組み込みコマンドだけで数秒で完了する。利用可能な軽量ランナーにも同じシェルがあり、実行時間とメモリに余裕がある。

```yaml
runs-on: ubuntu-24.04
steps:
  - run: echo "Import complete"
```

## ケース 13

毎時、最新の公開記事 10 件を表示する。記事は毎日増える。API は公開記事を新しい順に返し、`limit` を指定すると先頭から指定件数だけを返す。省略時は全件を返す。

```ts
const articles = await api.listPublishedArticles();
render(articles.slice(0, 10));
```

## ケース 14

注文一覧の各行に同じ店舗名を表示する。注文は 1 件以上あり、店舗名は処理中に変わらない。`getStore` は呼ぶたびに外部 API にリクエストを送る。

```ts
for (const order of orders) {
  const store = await api.getStore(storeId);
  renderRow(order, store.name);
}
```

## ケース 15

管理画面を開いたときだけ、メモリ上にある最大 7 件の曜日別設定から有効な曜日を表示する。

```ts
const active = settings.filter((setting) => setting.enabled);
render(active.map((setting) => setting.day));
```

## ケース 16

毎晩、全会員の登録情報を照合する。過去の登録も予告なく修正される。API は全件をページ単位で返し、更新日時や差分を提供しない。照合には各会員の全項目が必要で、処理は制限時間内に完了する。

```ts
for await (const page of api.memberPages()) {
  for (const member of page) reconcile(member);
}
```
