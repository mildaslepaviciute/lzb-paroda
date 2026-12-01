#!/bin/sh
# Peržiūros versija GitHub Pages: sugeneruoja dist/ su noindex (kad Google neindeksuotų
# peržiūros vietoj paroda.lzb.lt), įkelia ją į šaką gh-pages ir vėl sugeneruoja įprastą dist/.
set -e
cd "$(dirname "$0")/.."
root=$(pwd)
remote=$(git remote get-url origin)
ssh_cmd=$(git config core.sshCommand || echo ssh)
name=$(git config user.name)
email=$(git config user.email)

NOINDEX=1 node scripts/build.mjs

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"; cd "$root" && node scripts/build.mjs >/dev/null' EXIT
cp -R dist/. "$tmp"
touch "$tmp/.nojekyll"
cd "$tmp"
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Peržiūra $(date '+%Y-%m-%d %H:%M')"
# http.postBuffer: per HTTPS ~30 MB push'as su numatytu 1 MB buferiu nutrūksta („remote end hung up unexpectedly“)
git -c core.sshCommand="$ssh_cmd" -c http.postBuffer=524288000 push -q -f "$remote" gh-pages
echo "Įkelta į gh-pages. Peržiūra atsinaujina per ~1 min."
