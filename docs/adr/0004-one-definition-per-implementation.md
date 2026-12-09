---
status: accepted
date: 2026-12-09
---

# One co-located definition per implementation; the catalog is generated

A tool's facts currently live in six hand-synced places: `docs/NORTHSTAR.md`
(name, description, example and FAQ, parsed by a regex in
`scripts/generate-catalog.mjs`), the untyped `scripts/catalog-data/*.mjs`
(fields), the generated `catalog.json`, `apps/web/src/toolUi.ts` (family and
outputs, 144 slug keys), `apps/web/src/toolIcons.ts` (142 slug keys) and
`packages/tools-catalog/src/impl/*.ts` (code). None of them type-check against
each other, and "144" and "12 × 12" are asserted in the generator, the tests
and the UI copy. We replace them with one folder per implementation in
`packages/tools/src/<impl>/`, holding typed metadata, presets, copy, fields,
icon and code. A build script generates the catalog index, the lazy registry,
the sitemap and the redirects from those folders. Generated files are
committed, and CI fails when they are stale.

## Consequences

- Adding a tool is one folder (a new implementation) or one entry (a new
  preset), with compile errors when the pieces disagree.
- `NORTHSTAR.md` stops being a data source and keeps only product intent.
- No count of tools or categories is asserted anywhere. The invariants test
  checks properties (unique slugs, resolvable implementations, complete copy)
  instead.
