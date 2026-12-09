---
status: accepted
date: 2026-12-09
---

# Split code per implementation and keep the eager index small

Code is lazy-loaded one chunk per drawer (`packages/tools-catalog/src/loaders.ts`),
which was chosen to avoid 144 requests. At ~560 pages, opening Base64 would
download about 130 developer tools. The full catalog, including FAQs, SEO
strings and example inputs, is in a chunk every page loads eagerly: 36 KB
gzipped at 144 tools, so about 170 KB at 560. The prerendered home page is 182 KB of HTML because it
renders every card. We split code **one chunk per implementation**, with heavy
libraries (pdf-lib, pdf.js, jsQR) in their own shared vendor chunks. The eager
payload is a **search index** with only what navigation and search need: slug,
name, short description, category, alsoIn, keywords, icon, kind, accepts and
featured. Long copy (how-to, FAQ, example) ships in the implementation chunk
and in the prerendered HTML.

## Consequences

- Budgets, enforced by `scripts/audit-build.mjs`: search index ≤ 45 KB gzip
  at 700 entries; home HTML ≤ 120 KB; an implementation chunk ≤ 60 KB gzip,
  excluding shared vendor chunks.
- The home page stops rendering every tool. Category and "all tools" pages
  virtualize.
- Presets of one implementation share one chunk, so the request count grows
  with implementations (~260), not pages.
