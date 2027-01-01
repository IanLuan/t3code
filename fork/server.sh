#!/usr/bin/env bash
# Builds this fork's server for this machine, next to a copy of the installed official runtime.
#
#   fork/server.sh <output dir>
#
# It installs nothing: the running T3 Code is only read.
set -euo pipefail
out="$(realpath -m "${1:?Usage: fork/server.sh <output dir>}")"
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"
base="$(git describe --tags --abbrev=0 --match 'v*' --exclude '*-*')"
version="${base#v}"
official="${T3CODE_HOME:-$HOME/.t3}/runtime/versions/$version"
[ -x "$official/t3" ] || { echo "Install the official $version first: $official is missing."; exit 1; }
[ ! -e "$out" ] || { echo "$out already exists."; exit 1; }

# The public identifiers turn T3 Connect on.
set -a; . ./.env.example; set +a
export APP_VERSION="$version" NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=5120}"
(cd apps/web && nice vp build)
nice node apps/server/scripts/cli.ts build-exe

cp -a "$official" "$out"
install -m 755 apps/server/dist-exe/t3 "$out/t3"
rm -rf "$out/client"
cp -a apps/web/dist "$out/client"
find "$out/client" -name '*.map' -delete
"$out/t3" --version
