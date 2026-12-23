#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp ./profile-webp-decode.XXXXXX)
trap 'rm -f "$tmp"' EXIT
${CC:-cc} -O2 -Wall -Wextra profile-webp-decode.c -lwebpdemux -lwebp -o "$tmp"
chmod 755 "$tmp"
mv -f "$tmp" profile-webp-decode
