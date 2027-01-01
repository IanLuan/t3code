#!/usr/bin/env bash
# Moves this fork's commits onto a newer T3 Code release and checks them.
#
#   fork/update.sh            the newest stable release
#   fork/update.sh v0.1.19    that release
#   fork/update.sh --resume   after resolving the conflicts it stopped at
#
# Nothing is pushed or installed. The previous state stays in a backup/ branch.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"

GENERATED='^apps/(web|mobile|desktop)/src/i18n/translations/.*\.json$|^apps/web/src/routeTree\.gen\.ts$'
state="$(git rev-parse --git-path fork-update)"
rebasing() { [ -d "$(git rev-parse --git-path rebase-merge)" ]; }

# These files are regenerated below, so upstream's copy always wins. Anything else needs a person.
finish_rebase() {
  local conflicts last="" step
  while rebasing; do
    step="$(git rev-parse HEAD) $(cat "$(git rev-parse --git-path rebase-merge/msgnum)")"
    if [ "$step" = "$last" ]; then
      echo "The rebase is not advancing. Check git status."
      exit 1
    fi
    last="$step"
    conflicts="$(git diff --name-only --diff-filter=U)"
    if [ -n "$conflicts" ]; then
      echo "$conflicts" | grep -E "$GENERATED" | while read -r file; do
        git checkout --ours -- "$file" && git add -- "$file"
      done || true
      conflicts="$(git diff --name-only --diff-filter=U)"
      if [ -n "$conflicts" ]; then
        printf '\nResolve and `git add` these, then run fork/update.sh --resume:\n%s\n' "$conflicts"
        exit 2
      fi
    fi
    if git diff --cached --quiet; then
      GIT_EDITOR=true git rebase --skip || true
    else
      GIT_EDITOR=true git rebase --continue || true
    fi
  done
}

if [ "${1:-}" = "--resume" ]; then
  [ -f "$state" ] || { echo "No update to resume."; exit 1; }
  read -r target < "$state"
else
  rebasing && { echo "A rebase is in progress. Use --resume."; exit 1; }
  [ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first."; exit 1; }
  git fetch --quiet --tags upstream
  target="${1:-$(git tag --list 'v*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -1)}"
  git rev-parse --verify --quiet "refs/tags/$target" > /dev/null || { echo "No release $target."; exit 1; }
  current="$(git describe --tags --abbrev=0 --match 'v*' --exclude '*-*')"
  if [ "$current" = "$target" ]; then echo "Already on $target."; exit 0; fi
  echo "$current -> $target ($(git rev-list --count "$current..HEAD") fork commits)"
  git branch "backup/$current-$(git rev-parse --short HEAD)" 2> /dev/null || true
  echo "$target" > "$state"
  git rebase --onto "$target" "$current" || rebasing
fi
finish_rebase

# The pinned pnpm, without needing it or Vite+ installed on this machine.
npx --yes "$(node -p 'require("./package.json").packageManager.split("+")[0]')" install
node fork/routes.mjs
for app in mobile web; do
  (cd "apps/$app" && node node_modules/gt/bin/main.js generate)
done
vp fmt apps/{mobile,web}/src/i18n > /dev/null
node fork/translate.mjs
vp fmt apps/{mobile,web}/src/i18n > /dev/null
echo "$target" > fork/base # the fork on GitHub has no upstream tags
if [ -n "$(git status --porcelain)" ]; then
  git add -- fork/base apps/{mobile,web}/src/i18n apps/web/src/routeTree.gen.ts
  git commit --quiet --no-verify -m "chore(fork): update base, translations and routes to $target"
fi

fork/check.sh "$target"
rm -f "$state"
echo "Now on $target. Push with: git push --force-with-lease origin $(git branch --show-current)"
