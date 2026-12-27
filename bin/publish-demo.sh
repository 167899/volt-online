#!/bin/sh
# Публикует макет на GitHub Pages (ветка gh-pages). Там только придуманные данные, сервера нет.
set -e
cd "$(dirname "$0")/.."
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
cp -R public/. "$OUT"
rm "$OUT/api.php" "$OUT/.htaccess"
cp dev/demo-source.js "$OUT/js/source.js"
touch "$OUT/.nojekyll"
export GIT_INDEX_FILE="$OUT.index"
git --work-tree="$OUT" add -A
TREE=$(git write-tree)
rm -f "$OUT.index"
unset GIT_INDEX_FILE
COMMIT=$(git commit-tree "$TREE" -m "Макет VOLT онлайн ($(git rev-parse --short HEAD))")
git push -f origin "$COMMIT:refs/heads/gh-pages"
