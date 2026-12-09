---
status: accepted
date: 2026-12-09
---

# The tool owns the viewport

A tool page today opens with a breadcrumb, three badges (one shows the engine
id), a 48 px heading, a description, an example strip and a privacy stamp
before the tool. That is about 310 px on desktop and 420 px on mobile, and on
a phone the first screen of Compound Interest shows no result. The privacy
claim appears five times above the fold, and the top navigation already
clips at 12 categories. We adopt the app-shell pattern both competitors use:

- a left sidebar with search, Home, All tools, Favorites, Recent, the
  Desk/Stacks/Recipes group and categories with counts; a drawer on mobile
- a 56 px sticky tool header: icon, category link, name, favorite, share, an
  actions slot for the primary action, and a status pill
- the workspace filling the rest of the viewport
- a status line that carries the one privacy statement and the stack tray
  (ADR 0011)
- a "Then →" chain bar under the result, so recipes are recorded by doing
  (ADR 0010)
- description, how-to, FAQ and related tools below the fold

Full layout spec: `docs/plan/UI_SPEC.md`.

## Consequences

- The privacy proof moves to one `/privacy` page linked from the status line.
  The local-only enforcement is unchanged. **Update (Phase 8.2):** the policy
  is `connect-src 'self'` (same-origin assets only) so the PDF-security wasm
  can load; every third-party origin is still blocked. The shipped policy is
  recorded in
  [`../ARCHITECTURE.md` §10](../ARCHITECTURE.md#10-local-only-and-the-csp).
- The marketing hero leaves tool pages. The home page leads with search,
  universal drop, recents and favorites.
