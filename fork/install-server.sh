#!/usr/bin/env bash
# Puts a server built by fork/server.sh in place of the installed one and restarts T3 Code.
#
#   fork/install-server.sh <built dir>   the official files go to ~/.local/share/t3code-fork
#   fork/install-server.sh --restore     puts them back
#
# Running conversations stop. If the new server does not come up, the previous one returns.
# Start it outside T3 Code's own terminal, which ends with the restart:
#   systemd-run --user --collect fork/install-server.sh <built dir>
set -euo pipefail
unit=t3code.service
url=http://127.0.0.1:3773/.well-known/t3/environment
home="${T3CODE_HOME:-$HOME/.t3}"
version="$(sed -n 's/.*"activeVersion": *"\([^"]*\)".*/\1/p' "$home/runtime/service-state.json")"
live="$home/runtime/versions/${version:?}"
official="$HOME/.local/share/t3code-fork/official-$version"
source="${1:?Usage: fork/install-server.sh <built dir> | --restore}"
[ "$source" != --restore ] || source="$official"

[ "$("$source/t3" --version)" = "t3 v$version" ] || { echo "$source is not version $version."; exit 1; }
[ -f "$source/client/index.html" ] || { echo "$source has no client."; exit 1; }

# The first install keeps the official files. Later ones must not overwrite them.
if [ ! -d "$official" ]; then
  rm -rf "$official.partial"
  mkdir -p "$official.partial"
  cp -a "$live/t3" "$live/client" "$official.partial/"
  mv "$official.partial" "$official"
fi

rm -rf "$live"/{t3,client}.{new,previous,failed}
cp -a "$source/t3" "$live/t3.new"
cp -a "$source/client" "$live/client.new"

swap() { # <suffix to install> <suffix to keep>
  mv "$live/t3" "$live/t3.$2"
  mv "$live/client" "$live/client.$2"
  mv "$live/t3.$1" "$live/t3"
  mv "$live/client.$1" "$live/client"
}
healthy() {
  local streak=0
  for _ in $(seq 60); do
    if curl -fsS -m 3 -o /dev/null "$url" 2> /dev/null; then streak=$((streak + 1)); else streak=0; fi
    [ "$streak" -lt 8 ] || return 0
    sleep 2
  done
  return 1
}

swap new previous
if systemctl --user restart "$unit" && healthy; then
  rm -rf "$live"/{t3,client}.previous
  echo "Installed $source."
else
  echo "The new server did not come up. Restoring the previous one."
  swap previous failed
  systemctl --user restart "$unit"
  healthy && echo "Previous server restored."
  exit 1
fi
