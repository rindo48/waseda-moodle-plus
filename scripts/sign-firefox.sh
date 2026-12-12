#!/usr/bin/env bash
# Firefox 用の版を AMO（addons.mozilla.org）に出す。
#
# 使い方（Git Bash）:
#   bash scripts/sign-firefox.sh           … ストア（Firefox Add-ons）に載せる版として出す（listed）
#   bash scripts/sign-firefox.sh unlisted  … ストアには載せず、署名済みの .xpi だけを受け取る
#
#   - 先に manifest.json の version を上げてコミットしておく（同じ version は 2 回出せない。listed と unlisted でも共通）
#   - AMO の API キーを ~/.amo-keys に置いておく（このリポジトリには絶対に入れない）:
#       WEB_EXT_API_KEY=user:xxxxx:xxx
#       WEB_EXT_API_SECRET=xxxxxxxx
#   - listed: 自動の審査を通ると、ストアの版が上がる（ストア版を入れている人には自動で届く）。
#     審査がすぐ終わらなければ、出したところで止まる。結果は AMO からメールで届く
#   - 署名済みの .xpi を受け取れたら dist/ に出す（dist/ は git に入らない）
set -euo pipefail

channel="${1:-listed}"
case "$channel" in
    listed | unlisted) ;;
    *) echo "使い方: bash scripts/sign-firefox.sh [listed|unlisted]" >&2; exit 1 ;;
esac

root="$(cd "$(dirname "$0")/.." && pwd)"
keys="${AMO_KEYS_FILE:-$HOME/.amo-keys}"
[ -f "$keys" ] || { echo "API キーのファイルがありません: $keys" >&2; exit 1; }
set -a; . <(tr -d '\r' < "$keys"); set +a

# Windows の node は Git Bash 形式のパス（/c/...）を読めないので、フォルダを移ってから相対パスで読む
version="$(cd "$root" && node -p "require('./manifest.json').version")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# コミット済みの中身だけを使う（_metadata/ など Chrome が作るものを入れないため）
git -C "$root" archive HEAD | tar -x -C "$work"
rm -rf "$work/scripts" "$work/store" "$work/site" "$work/README.md" "$work/.gitignore"

echo "$version を $channel で出します"
mkdir -p "$root/dist"
if ! npx -y web-ext@8 sign --channel "$channel" -s "$work" -a "$work/out" --approval-timeout 900000; then
    # listed は人の審査に回ると待ちきれずに止まる。そのときも AMO には出せているので、上のメッセージを確かめる
    [ "$channel" = listed ] && echo "審査待ちで止まった場合は、AMO には出せています。結果はメールで届きます" >&2
    exit 1
fi
if ls "$work"/out/*.xpi >/dev/null 2>&1; then
    cp "$work"/out/*.xpi "$root/dist/waseda-moodle-plus-$version.xpi"
    echo "できました: dist/waseda-moodle-plus-$version.xpi"
else
    echo "AMO には出しました（.xpi は受け取っていません）"
fi
