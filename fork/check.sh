#!/usr/bin/env bash
# Lints, type checks and tests what this fork changes on top of a release.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
export PATH="$PWD/node_modules/.bin:$PATH"
base="${1:-$(git describe --tags --abbrev=0 --match 'v*' --exclude '*-*')}"

mapfile -t files < <(git diff --name-only --diff-filter=d "$base" -- '*.ts' '*.tsx' '*.mjs')
effect-tsgo vp check "${files[@]}"
node scripts/i18n-check.ts apps/mobile
node scripts/i18n-check.ts apps/web
(cd packages/client-runtime && vp test run src/artifacts.test.ts)
(cd apps/server && vp test run src/provider/ClaudeArtifacts.test.ts src/orchestration-v2/threadArtifacts.test.ts src/auth/RpcAuthorization.test.ts)
(cd apps/mobile && vp test run src/features/layout src/lib/android-workspace-navigation.test.ts app.config.test.ts)
(cd apps/web && vp test run --project unit src/components/chat/threadDetailsItems.test.ts src/rightPanelStore.test.ts src/closedViewStore.test.ts src/reopenClosedView.test.ts)
