#!/usr/bin/env bash
# Mirror the two competitor sites used by docs/TOOL_UX_RESEARCH.md.
#
# Both sites are JavaScript-heavy, so a plain wget mirror misses the chunks
# that are only referenced from inside other chunks. This script mirrors the
# pages and assets first, then follows the chunk graph until nothing is
# missing.
#
# Usage: scripts/mirror-research-sites.sh [destination]
#   destination defaults to /tmp/opencode/site-research
#
# The mirrors are third-party content and are intentionally kept out of the
# repository.
set -euo pipefail

DEST="${1:-/tmp/opencode/site-research}"
UA="Mozilla/5.0 (research mirror)"

mirror_site() {
  local url="$1" dir="$2"
  mkdir -p "$dir"
  wget --mirror --convert-links --adjust-extension --page-requisites --no-parent \
    --restrict-file-names=windows -e robots=on --wait=0.2 --user-agent="$UA" \
    -P "$dir" "$url"
}

# Backbencher: a Vite SPA whose chunks import each other with relative paths.
fetch_backbencher_chunks() {
  local assets="$DEST/backbencher/backbencher.site/assets"
  [ -d "$assets" ] || return 0
  local round missing
  for round in 1 2 3 4 5; do
    missing="$(
      grep -oh '"\./[A-Za-z0-9_-]*\.js"' "$assets"/*.js 2>/dev/null |
        sed 's|"\./||;s|"||' | sort -u |
        comm -23 - <(cd "$assets" && ls *.js | sort)
    )"
    [ -z "$missing" ] && break
    echo "Backbencher round $round: fetching $(printf '%s\n' "$missing" | wc -l) chunks"
    printf '%s\n' "$missing" | xargs -P 8 -I{} sh -c \
      "test -f '$assets/{}' || curl -sf 'https://backbencher.site/assets/{}' -o '$assets/{}'"
  done
}

# Jellykit: Next.js/Turbopack chunks referenced by name from the tool registry.
fetch_jellykit_chunks() {
  local chunks="$DEST/jellykit/jellykit.site/_next/static/chunks"
  [ -d "$chunks" ] || return 0
  local round missing
  for round in 1 2 3 4 5; do
    missing="$(
      grep -oh 'static/chunks/[a-z0-9_-]*\.js' "$chunks"/*.js 2>/dev/null |
        sed 's|static/chunks/||' | sort -u |
        comm -23 - <(cd "$chunks" && ls *.js | sort)
    )"
    [ -z "$missing" ] && break
    echo "Jellykit round $round: fetching $(printf '%s\n' "$missing" | wc -l) chunks"
    printf '%s\n' "$missing" | xargs -P 8 -I{} sh -c \
      "test -f '$chunks/{}' || curl -sf 'https://jellykit.site/_next/static/chunks/{}' -o '$chunks/{}'"
  done
}

mirror_site "https://backbencher.site/" "$DEST/backbencher"
fetch_backbencher_chunks

mirror_site "https://jellykit.site/" "$DEST/jellykit"
fetch_jellykit_chunks

echo "Mirrors ready in $DEST"
