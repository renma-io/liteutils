---
status: accepted
date: 2026-12-09
---

# Tool pages are presets of shared implementations

The catalog is growing from 144 to roughly 560 tool pages (see
`docs/plan/tool-inventory.csv`). Today every page is its own implementation,
so 560 pages would mean 560 implementations. Jellykit's 547 pages sit on about
100 shared implementations: 326 of the 457 registry entries we parsed are
`{ impl, preset }` pairs (`json-formatter`, `json-minifier` and
`json-validator` are one JSON studio with a different preset). We adopt the
same split: an **implementation** owns code, fields and layout; a **preset** is
a catalog entry (slug, name, copy, category) that points at an implementation
with default or locked field values. The inventory maps the ~560 pages onto
about 260 implementations.

## Consequences

- Slugs and SEO pages stay one per preset; code stays one per implementation.
- A preset can hide fields by locking them, so a narrow page ("JSON Minifier")
  does not show the wider studio's mode switch.
- Related tools come for free from sibling presets of the same implementation.
- Tests target implementations, with each preset's defaults as one test case.
