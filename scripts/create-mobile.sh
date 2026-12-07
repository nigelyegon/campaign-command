#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="$ROOT/apps/mobile"

if [[ -f "$TARGET/pubspec.yaml" ]]; then
  echo "Flutter project already exists at $TARGET; refusing to overwrite."
  exit 1
fi

command -v flutter >/dev/null 2>&1 || {
  echo "Flutter is not on PATH. Add your Flutter SDK bin directory and retry."
  exit 1
}

flutter create \
  --org ke.campaigncommand \
  --project-name campaign_command \
  --platforms android \
  "$TARGET"

echo "Flutter Android project created at $TARGET"
