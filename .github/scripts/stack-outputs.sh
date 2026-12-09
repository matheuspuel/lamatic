#!/usr/bin/env bash
# Extracts the stack outputs printed by `alchemy deploy`, e.g.
#   { apiUrl: 'https://...', webUrl: 'https://...' }
# and prints them as GitHub step outputs (api_url=..., web_url=...).
set -euo pipefail
log="${1:?usage: stack-outputs.sh <deploy.log>}"
extract() {
  grep -oE "$1: '[^']+'" "$log" | tail -n 1 | sed -E "s/^$1: '(.*)'$/\1/" || true
}
echo "api_url=$(extract apiUrl)"
echo "web_url=$(extract webUrl)"
