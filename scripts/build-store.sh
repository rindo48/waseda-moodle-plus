#!/usr/bin/env bash
# ストア（Chrome ウェブストア）に上げる zip を作る。
# ストアは zip のいちばん上に manifest.json があることを求めるので、GitHub のリリース用 zip と違ってフォルダで包まない。
# コミット済みの内容（HEAD）だけを入れる。開発用のファイル（scripts・store・site）は入れない。
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
version="$(node -p "require('./manifest.json').version")"
mkdir -p dist
out="dist/waseda-moodle-plus-${version}-store.zip"
rm -f "$out"
git archive --format=zip -o "$out" HEAD -- . ':!scripts' ':!store' ':!site' ':!.gitignore' ':!.gitattributes'
echo "$out"
