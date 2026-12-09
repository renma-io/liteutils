---
status: accepted
date: 2026-12-09
---

# Plain tool names and a data-driven taxonomy

Tools carry brand names ("Paper Stack" for Merge PDF, "Growth Ledger" for
Compound Interest, "Snapshot Squeeze" for Image Compressor). They sit in twelve
fixed drawers ("Signal", "Ledger", "Body") encoded as `Schema.Literals`, and
the generator rejects any drawer that does not hold exactly twelve tools.
People search for "merge pdf", and the competitors' Developer category alone
holds 134 tools. We use **plain, searchable names** for tools ("Merge PDF").
The brand voice moves to category taglines and copy. Categories become data
of any size, with a primary category per tool plus `alsoIn`. Proposed
categories: images, pdf, media, developer, data, text, design, utilities,
business, social, security, files, kitchen, health.

## Consequences

- Slugs do not change. 113 current slugs already match the competitors', so
  only display names, titles and headings change.
- Old drawer ids (`paperwork`, `snapshots`, `motion`, `code`, `words`,
  `studio`, `ledger`, `desk`, `signal`, `everyday`, `body`) become legacy ids
  with 301 redirects to their new categories. This inverts today's
  `LEGACY_CATEGORY_MAP`.
- The "Desk" feature (`/desk`) no longer shares a name with a category.

## Open for the owner

Whether any brand names survive as secondary labels. The default is no.
