# Markdown で記事を公開する

- **ステータス**: 未着手
- **作成日**: 2026-12-25
- **タグ**: blog

## 概要

IDE で Markdown を書き、このリポジトリに追加して記事を公開できるようにする。[AI作業メモ](ai-notes.md)には参照先を記載する。

記事と画像は執筆開始時のディレクトリにまとめ、公開後もディレクトリ名を変えない。公開URLは記事の slug から決める。

## 背景

[HTML で公開した記事](../publish-html-post/README.md)の URL と見た目を保ちつつ、本文の執筆に必要なマークアップを減らす。

## ロードマップ

1. [Astro Content Collections](../../adr/2026-09-25-content-collections.md) から記事ページを生成する。
2. 既存の自サイト記事を移行し、執筆形式を Markdown に統一する。
