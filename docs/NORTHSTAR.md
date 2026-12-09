# Liteutils Northstar

**Status:** product and build northstar. December 2026.

**One line:** a local-first desk of 144 small tools that feels like stationery,
works like a utility, and proves it never uploads your files.

## 1. Why 144 tools

Liteutils is deliberately a smaller, deeper catalog: **12 drawers**, with
**12 tools per drawer**. A focused collection is easier to trust, index,
maintain, and keep offline than a sprawling directory of thin pages. Every
entry is a promise that the tool exists, works, and has something useful to say.

- **12 drawers** with distinct names and a shared visual language.
- **12 tools per drawer**, 144 tools total.
- Every tool has a real implementation, an original public description, a
  concrete example, and a short FAQ.
- Every tool runs locally. No accounts, no uploads, no cloud AI.
- The catalog is a promise, not a backlog: no "coming soon" cards.

The number is a product decision, not a limitation. A hundred and forty-four
good pages are easier to trust, index, maintain, and keep offline than a
sprawling set of forgettable ones. The desk, recipes, stacks, and workspace are
the moat; the catalog is the furniture.

## 2. What Liteutils is

Liteutils is a **local-first workbench** for small jobs:

1. **Open a drawer.** Pick a category that sounds like a place, not a database
   table.
2. **Put something on the desk.** Drop a file, paste text, or start from a
   recipe.
3. **Use a tool.** The result appears in the same tab.
4. **Keep the pieces.** Files stay on the desk, recipes can be saved, and a
   stack can process many files at once.
5. **Leave.** Nothing was uploaded. The page can even work offline.

The product should feel like a well-used desk: warm paper, labeled tabs, a
favorite pen, a stamp that says **LOCAL**. It should not feel like a dashboard
with a hundred identical cards.

## 3. Design philosophy: Digital Stationery / Tactile Scrapbook

This is the sweet spot between plain SaaS minimalism and loud neobrutalism:
**Playful Minimalism** with an **Analog-Digital Collage** layer. Catchy enough
to remember, quiet enough to use for an hour.

### The principles

1. **Paper, not panels.** Surfaces are warm paper, not white cards floating on
   gray. Layers are allowed; everything does not need a border.
2. **Tactile, not noisy.** Use one or two physical cues per screen: a paper
   tab, a stamp, a strip of washi tape, a photo corner. Do not decorate every
   component.
3. **Analog cues, digital speed.** Tabs, index cards, receipts, binder rings,
   and folder labels are familiar. Interactions still resolve in under 200ms.
4. **Quiet privacy.** Privacy is a visible object, not a paragraph in a footer:
   a **0 requests** stamp, a **LOCAL** label, an offline badge.
5. **Human voice.** Short sentences, concrete verbs, no growth-hacking
   vocabulary. "Put it on the desk." "Nothing leaves this tab."

### Palette

Warm paper and ink first. Category accents are muted risograph colors, not neon.

| Token        | Light     | Dark      | Use                                 |
| ------------ | --------- | --------- | ----------------------------------- |
| `--paper`    | `#F4F0E8` | `#1C1A17` | Page and card surface               |
| `--paper-2`  | `#EDE6D8` | `#24211C` | Recessed panels, table stripes      |
| `--ink`      | `#211D17` | `#F2EBDD` | Body text, rules, stamps            |
| `--ink-soft` | `#5C554A` | `#B8AE9E` | Secondary text                      |
| `--line`     | `#C9BFAE` | `#3A352D` | Hairlines and dividers              |
| `--tomato`   | `#E4572E` | `#E8704C` | Primary action, Paperwork           |
| `--marigold` | `#E9A23B` | `#D99A45` | Warning, Snapshots                  |
| `--sage`     | `#7A9E7E` | `#8DAF91` | Success, Kitchen                    |
| `--teal`     | `#2A9D8F` | `#45B3A5` | Signal, links                       |
| `--lilac`    | `#8B7BB5` | `#A495C9` | Studio, secondary accents           |
| `--sky`      | `#5B8DB8` | `#78A6CC` | Code & Data                         |
| `--clay`     | `#B86B4B` | `#C98262` | Everyday, metadata                  |
| `--stamp`    | `#B23A2E` | `#D05A4B` | Destructive actions, "LOCAL" stamps |

Rules:

- Never use pure white or pure black.
- Body text must clear 4.5:1; UI controls must clear 3:1.
- Category accents are for tabs, stamps, and small marks—not full-page washes.
- Dark mode is a **Night Desk**, not a black terminal: warm charcoal, paper
  grain, desaturated accents.

### Type

| Role    | Face                                 | Notes                                      |
| ------- | ------------------------------------ | ------------------------------------------ |
| Display | Fraunces or Instrument Serif (OFL)   | H1/H2, drawer names, pull quotes           |
| UI      | Public Sans or Inter (OFL)           | 14-16px, 1.4-1.6 line height               |
| Data    | IBM Plex Mono (OFL)                  | 12-13px for hashes, JSON, code, timestamps |
| Accents | A single handwritten face, sparingly | Stamps and annotations only, never body    |

Do not use a handwriting font for paragraphs. Do not use more than three
families on one screen.

### Surfaces and components

- **Paper card:** 6–10px radius, 1.5px `--line` rule, soft layered shadow, 2–3%
  grain overlay. Grain never sits behind body text.
- **Tab divider:** folder-style tab that lifts 2px on hover. Used for drawer
  navigation, not for every button.
- **Stamp badge:** rotated 1–3 degrees, uppercase mono, one color. Used for
  `LOCAL`, `OFFLINE`, `0 REQUESTS`, `DRAFT`, `DONE`.
- **Index-card form:** a labeled card with a visible field name and a short
  hint. Not a floating-label glass input.
- **Receipt table:** monospace rows, dotted leaders, right-aligned numbers.
  Used for outputs, batch results, and invoices.
- **Folder:** a tabbed container for grouped tools or saved recipes.
- **Sticky note:** a short contextual hint. One per screen, maximum.
- **Photo corner:** a small triangle that frames image previews.
- **Binder ring:** a vertical rule with rings for multi-step recipes.

### Motion

- 140–180ms, ease-out. No parallax, no long hero animations.
- Page lift: 2px translate and a slightly stronger shadow.
- Stamp press: 0.98 scale on press, no bounce.
- Tape peel: a small rotate on hover, only on interactive decoration.
- Respect `prefers-reduced-motion`; remove transforms, keep state changes.

### Voice

- Warm, direct, specific. Write like a helpful person at the next desk.
- Prefer verbs: "Merge," "Resize," "Redact," "Put it on the desk."
- Privacy language is plain: "Nothing leaves this tab." Not "bank-grade
  security."
- No "supercharge," "seamless," "revolutionary," "AI-powered," "unlock."
- Errors say what happened and what to do next. No stack traces.

### Accessibility

- Keyboard-first: every tool runnable without a mouse.
- Visible focus: 2px ink ring with a 2px paper offset.
- 44px minimum touch targets.
- No color-only status; pair color with a label or icon.
- Textures and grain never reduce text contrast.
- `aria-live` result regions; `role="alert"` errors.
- Test with 200% zoom and a screen reader before launch.

### What we are not

- Not neo-brutalism: no 3px black borders on every card, no harsh offset
  shadows as the whole identity.
- Not glassmorphism: no frosted panels everywhere.
- Not gradient soup: gradients are content (palette/gradient tools), not chrome.
- Not a stock-photo site: no generic people at laptops.
- Not a fake handwritten notebook: handwriting is an accent, not the interface.

## 4. The product pillars

### A. The Desk — persistent local workspace

An OPFS-backed shelf that holds files across tools and reloads. Drop a PDF in
Paperwork, switch to Snapshots, and the file is still there. Files never leave
the browser. The Desk is the difference between "a directory of tools" and "a
place where work happens."

### B. Recipes — typed chains, recorded by doing

A recipe is a saved chain of presets: `Resize → Convert to WebP`, `CSV →
Clean → JSON`, `PDF → Redact → Flatten`. Each step declares what it takes and
what it gives, so the app can check a connection while you build it instead of
failing at run time. Chain under any result with **Then →**, keep going, then
**Save as recipe**. The recipe is a tool in its own right: it has a page, a
dropzone, ask-on-run options, a favorite star, search and share links.

One engine (`packages/flow`) runs the chain bar, the recipe page and every
stack item on the same rules. Built-in recipes ship from `packages/recipes`,
are validated by the catalog generator, and get public, prerendered pages
under `/recipes/<slug>`; visitors' own recipes stay in the browser. Old saved
recipes and share links keep opening because values are versioned and each
implementation migrates its own old fields.

### C. Stacks — batch as a mode of any tool

A stack is one tool or recipe applied to a list of inputs: drop 50 images on
Resize, pick Desk files, or choose a folder. It is not a separate form where
you re-enter options. The run starts from the page you are already on, and a
global queue keeps it going when you navigate away.

Job steps run on a small worker pool, so the page stays responsive; compute
steps run in the tab. Inputs and outputs are stored locally in OPFS with the
stack record in IndexedDB, so finished outputs survive a reload and interrupted
items come back with Retry. A tray in the shell shows progress on every page;
`/stacks` is the inbox and `/stacks/:id` the detail view. Delivery is a ZIP
that keeps folders, separate downloads, Save to Desk, or a folder pick where the
browser supports one. One bad file does not kill the stack: progress, cancel,
retry and per-file isolation are part of the contract.

### D. Proof — offline and zero-request

The PWA installs. The shell and used tools work offline. Local-only tool pages
ship with `connect-src 'self'` (this site's own assets only) and a visible
**0 REQUESTS** stamp. The claim is not a badge we bought; it is a network rule
we enforce.

### E. The Catalog — 144 tools, 12 drawers

Every tool has a real implementation, an original description, an example, and
an FAQ. No thin pages. No "coming soon." The catalog is deliberately compact
because depth is the point.

### F. The Voice — original copy and examples

Every public description is written in the Liteutils voice, with a concrete
example and a question a real user would ask. Content is part of the product,
not a launch-week afterthought.

## 5. The twelve drawers

| Drawer             | Tagline                             | Absorbs               | Tools |
| ------------------ | ----------------------------------- | --------------------- | ----: |
| **Paperwork**      | The paper trail, minus the printer. | PDF, documents        |    12 |
| **Snapshots**      | Pixels in, pixels out.              | Images, social images |    12 |
| **Sound & Motion** | Clips, tones, and time.             | Audio, video, media   |    12 |
| **Code & Data**    | Tidy the machine.                   | Developer, data       |    12 |
| **Words**          | Make the sentence behave.           | Text, student         |    12 |
| **Studio**         | Color, type, and the page.          | Design, social design |    12 |
| **Ledger**         | Money on one line.                  | Business, money       |    12 |
| **Desk**           | Files, folders, and archives.       | Files                 |    12 |
| **Signal**         | Keep the private things private.    | Crypto, security      |    12 |
| **Everyday**       | The small things that save a tab.   | Utilities             |    12 |
| **Kitchen**        | Cooking math for real kitchens.     | New                   |    12 |
| **Body**           | Numbers for the meat suit.          | New, health           |    12 |

Category rules:

- The drawer name is the navigation label. The tagline is the one-line promise.
- A tool belongs to exactly one primary drawer at launch. Cross-listing is a
  later discovery feature, not a way to pad a page.
- Drawer order is the home-directory order. The header nav shows the first six
  drawers plus "All drawers"; the full directory shows all twelve.
- The old categories map into the new drawers; do not keep both taxonomies in
  the UI.

## 6. The catalog

The catalog is no longer maintained in this document. The source of truth is
`packages/tools`: one folder per implementation, with each
preset's copy, fields and logic. `pnpm run catalog` generates the eager index,
search data and page details in `packages/tools-catalog/src/generated/`, and
`pnpm run catalog:coverage` checks that index against the product inventory.
The generated index, not the roster once sketched here, decides which pages
ship.

## 7. Content contract

Every tool page and manifest must have:

| Field            | Rule                                                                 |
| ---------------- | -------------------------------------------------------------------- |
| `name`           | Branded, two words where possible. The slug carries the search term. |
| `slug`           | Literal, lowercase, hyphenated. Keep existing slugs where possible.  |
| `description`    | One original sentence. Concrete verb, concrete object.               |
| `example`        | One line: input → output, with realistic values.                     |
| `faq`            | One question users actually ask, answered in one or two sentences.   |
| `seoTitle`       | Search term + brand name. Under 70 characters where possible.        |
| `seoDescription` | Search intent + privacy promise. Under 160 characters.               |

Copy rules:

- Write every description from scratch in the Liteutils voice.
- Do not use "free" as the main claim. The product is local, private, and fast.
- No guarantees for money, health, legal, or tax outcomes. Use "estimate."
- Explain the limitation in the FAQ, not in a wall of disclaimer text.
- Every example should be runnable in the tool. If it is not, rewrite it.
- No lorem ipsum in public copy. Placeholder text is a tool, not page copy.

Tool page order:

1. Drawer tab and breadcrumb.
2. Tool name and one-line description.
3. Workbench: input, options, Run, result, error.
4. Example block with a "Use this example" action.
5. FAQ (one item, expandable; more can be added later).
6. Privacy stamp: **LOCAL / 0 REQUESTS / OFFLINE READY**.
7. Related tools in the same drawer.

## 8. Build phases

The phases are ordered by dependency, not by excitement. The visual identity
lands early because it changes every screen; the catalog expands last because
each new tool needs real content and tests.

### Phase summary

| Phase | Name              | Ships                                            | Exit signal                                     |
| ----- | ----------------- | ------------------------------------------------ | ----------------------------------------------- |
| 0     | Set the desk      | Taxonomy, schema, tokens, component kit, content | Style tile approved; catalog schema decodes     |
| 1     | Open four drawers | 24 tools, 4 drawers, identity on every page      | 30 pages, 24 working tools, no stubs            |
| 2     | The Desk          | OPFS workspace, cross-tool files, local history  | A file survives a tool switch and a reload      |
| 3     | Stacks            | Batch queue, per-file status, ZIP output         | 50 images → one ZIP; one bad file isolated      |
| 4     | Recipes           | Saved chains, run/reload/share, step errors      | A 3-step recipe runs end to end                 |
| 5     | Proof             | PWA install, offline shell, zero-request proof   | Airplane mode runs the 24 tools; CSP blocks net |
| 6     | Fill the drawers  | Remaining 120 tools, 12 drawers                  | 144 tools, 158 pages, no dead links             |
| 7     | Launch and listen | SEO, redirects, accessibility, feedback          | Production launch; privacy and performance pass |

### Phase 0 — Set the desk

**Goal:** make the taxonomy, content model, and visual language real before
adding tools.

Scope:

- Lock the 12 drawer names and the 144-tool catalog.
- Add `description`, `example`, `faq`, and `exampleInput` to the content model
  (manifest plus page projection).
- Add the result surface: inline text preview, copy action, error region.
- Build the design-token layer: palette, type, spacing, radii, shadows, grain,
  dark mode.
- Build the component kit: paper card, tab, stamp, index-card form, receipt
  row, folder, sticky note, photo corner, binder ring.
- Write the first 24 tool pages' copy, examples, and FAQs.
- Set the accessibility baseline (focus, contrast, reduced motion, labels).

Exit criteria:

- A style tile and a component gallery exist in the repo.
- The catalog schema accepts `description`, `example`, and `faq`.
- The first 24 content entries pass a copy review.
- No runtime tool is added in this phase.
- This document is linked from the README and contributor docs.

### Phase 1 — Open four drawers

**Goal:** ship the first slice with the new identity, not a reskinned old shell.

Drawers and tools:

- **Everyday:** Unit Sheet, Clock Map, Base Shift, Roman Sheet, Fuel Sheet, Type
  Sheet.
- **Ledger:** Loan Ledger, Growth Ledger, Savings Goal, Bill Split, Pay
  Converter, Tax Add/Remove.
- **Kitchen:** Recipe Multiplier, Pan Match, Cup to Gram, Coffee Ratio, Starter
  Math, Dough Math.
- **Body:** Body Index, Daily Burn, Macro Split, Pace Sheet, Lift Max, Sleep
  Cycles.

**Legacy seeds:** the 15 walking-skeleton tools are prototypes, not part of the
launch catalog. Phase 0 maps their concepts to the new drawers and keeps their
current URLs alive as redirects. They are not included in the 30-page count; the
overlapping tools are rebuilt in Phase 6 with the new schema, copy, and tests.
Nothing is removed without a redirect.

Also in scope:

- Home page: the desk metaphor, drawer tabs, featured recipe, privacy stamp.
- Drawer page: 6 tools, one featured recipe, "more coming in this drawer" is
  not allowed as a public card.
- Tool page: workbench, example, FAQ, privacy stamp, related tools.
- Empty, loading, error, and 404 states in the stationery language.
- PWA shell and offline route (the proof badge can be wired but the full audit
  lands in Phase 5).

Exit criteria:

- 30 prerendered pages: 1 home + 4 drawers + 24 tools + 404.
- Every tool has a working implementation, example, FAQ, and test.
- Lighthouse performance and accessibility are at least 90 on the tool page.
- No `ToolNotImplementedError` in the four drawers.
- The old category URLs redirect to the new drawers.

### Phase 2 — The Desk

**Goal:** files become persistent objects, not per-tool attachments.

Scope:

- OPFS-backed shelf with IndexedDB metadata.
- Save, list, preview, rename, pin, clear, and evict oldest.
- Cross-tool access: a file staged in Paperwork is available in Snapshots.
- Drag from the Desk into a tool; drag outputs back to the Desk.
- Quota handling: 512 MB default, warning at 80%, graceful failure.
- Local history: recent files and recent tools, clearable in one action.

Exit criteria:

- Drop a PDF, switch to another tool, and the file is still there.
- Refresh the page; the file and its metadata survive.
- Clear the Desk; OPFS and IndexedDB are empty.
- Quota pressure produces a readable error, not a crash.
- No network request contains file bytes; verified in the network panel and a
  test.

### Phase 3 — Stacks

**Goal:** batch is a first-class mode, not a hidden multi-file input.

Scope:

- A stack is a queue of files plus one recipe.
- Per-file status: queued, running, done, failed, skipped.
- Run, cancel, retry failed, remove, and clear completed.
- ZIP output for processed files; keep original names or a naming pattern.
- Error isolation: one corrupt file does not fail the stack.
- Concurrency limits tied to the worker pool and memory budget.
- A visible estimate: files, total size, expected output.

Exit criteria:

- Drop 50 images, pick resize + WebP + compress, and download one ZIP.
- Introduce one corrupt file; the other 49 complete and the bad one is listed.
- Cancel halfway through; completed files remain available.
- A stack can be saved as a recipe for later.

### Phase 4 — Recipes

**Goal:** make tool chains a product, not an internal pipeline.

Scope:

- Recipe = ordered steps with explicit input/output mapping.
- Step types: tool, transform, output. No arbitrary code execution.
- Save locally, rename, duplicate, delete, export/import JSON.
- Share via URL fragment (compressed, no file bytes, opt-in warning).
- Run from the recipe page or the tool page.
- Step-level progress, errors, retry, and cancel.
- Starter recipes: Publish-ready screenshot; Clean dataset; Redact and flatten;
  Podcast episode.

Exit criteria:

- Create a 3-step recipe, save it, reload the page, and run it.
- A failed step names the step and preserves earlier outputs.
- Export a recipe, clear local data, import it, and run it.
- Sharing a recipe never includes file contents or local paths.
- Recipes work offline.

### Phase 5 — Proof

**Goal:** make the privacy claim inspectable.

Scope:

- PWA install prompt and update flow.
- Service worker precaches the shell and caches tool chunks on first use.
- Offline route for saved tools; no dead offline page.
- `connect-src 'self'` for this site's own assets only; no analytics or fonts
  from third parties.
- Visible **0 REQUESTS** stamp with a details popover explaining what is
  blocked.
- CI network audit: fail if a local-only page requests an external origin.
- Playwright offline test: load a tool, go offline, run it, assert the result.

Exit criteria:

- Airplane mode runs all Phase 1 tools and their recipes.
- The stamp reports 0 requests on a fresh tool page.
- CSP blocks a deliberately injected fetch in a test.
- The update prompt works without losing desk files.
- Offline install survives a hard reload.

### Phase 6 — Fill the drawers

**Goal:** complete the 144-tool catalog in reviewed batches.

Scope:

- Eight new drawers: Paperwork, Snapshots, Sound & Motion, Code & Data, Words,
  Studio, Desk, Signal.
- Complete the four Phase 1 drawers from 6 to 12 tools.
- Ten batches of 12 tools. Each batch ships copy, examples, FAQs, tests, and
  real implementations.
- No batch is merged with a stub or a "coming soon" card.
- Add redirects for every renamed or moved slug.

Exit criteria:

- 144 tools, 12 drawers, 158 prerendered pages (1 home + 12 drawers + 144 tools
  - 404).
- Every drawer has exactly 12 tools.
- No duplicate slugs; all related links resolve.
- Every tool has a description, example, FAQ, and at least two tests.
- Sitemap contains 158 URLs; no 404s in the crawl.
- The build audit passes; entry chunk stays under 20 KB gzip.

### Phase 7 — Launch and listen

**Goal:** ship without losing the plot.

Scope:

- SEO: canonical URLs, titles, descriptions, OG images, internal links.
- Redirects from every old category and tool URL.
- Accessibility audit with keyboard and screen reader.
- Performance budget: LCP under 2.5s, entry under 20 KB gzip.
- Privacy page: what runs locally, what the badge means, what is never collected.
- Feedback: a local-only "report a problem" mailto or issue link; no tracker.
- Content QA: read every description and FAQ out loud; remove anything that
  sounds generic or borrowed.

Exit criteria:

- Production launch on the canonical domain.
- 0 network requests on local-only tool pages.
- 158 pages, 144 tools, 12 drawers, 0 stubs.
- Lighthouse performance and accessibility at least 90.
- No broken internal links; old URLs redirect.
- A written post-launch review with the first 30 days of qualitative feedback.

## 9. Migration plan

### Documentation

- This file is the single catalog and product plan.
- No secondary catalog files are kept in the repository.
- `README.md`, `docs/ARCHITECTURE.md`, and `docs/ADDING_A_TOOL.md` point here.
- Catalog counts, names, copy, and phase scope change here first.

### Taxonomy

| Old category | New drawer                     |
| ------------ | ------------------------------ |
| `pdf`        | `paperwork`                    |
| `image`      | `snapshots`                    |
| `video`      | `motion`                       |
| `audio`      | `motion`                       |
| `developer`  | `code`                         |
| `data`       | `code`                         |
| `text`       | `words`                        |
| `design`     | `studio`                       |
| `business`   | `ledger`                       |
| `files`      | `desk`                         |
| `crypto`     | `signal`                       |
| `utilities`  | `everyday`                     |
| `student`    | `words`                        |
| `social`     | `snapshots`, `words`, `studio` |
| `kitchen`    | `kitchen`                      |
| `health`     | `body`                         |

The old category pages redirect to the new drawer. The old tool slugs redirect
to the new tool where the tool survived; removed tools redirect to the closest
drawer.

Three live slugs change; the rest keep their URL:

| Old slug         | New slug           |
| ---------------- | ------------------ |
| `audio-convert`  | `audio-converter`  |
| `color-contrast` | `contrast-checker` |
| `qr-code`        | `qr-generator`     |

`flashcards` keeps its slug and is renamed **Study Cards** in the interface.
Every other live slug is unchanged, so it needs no redirect.

### Code

- Replace `CATEGORY_IDS` with the 12 new drawer IDs.
- Map every Northstar entry to one primary drawer and a branded name; the 15
  seeded manifests are prototypes that become redirects until their tool is
  rebuilt.
- Add `description`, `example`, `faq`, and `exampleInput` to the manifest
  schema and the tool page projection.
- Keep the lazy loader map keyed by primary drawer.
- Rename the implementation chunks to the new drawers.
- Add redirects at the static host; keep old URLs working for at least a year.
- Update `Catalog.test.ts` to assert 12 drawers × 12 tools, unique slugs,
  description/example/FAQ presence, and no stubs.

### Content

- Rewrite every public description from this document; do not port copy from
  anywhere else.
- Every tool gets one example and one FAQ at minimum.
- Keep the examples runnable. If the input format changes, update the example
  and the test in the same change.
- The drawer page uses the tagline, not a generic "all tools" description.

## 10. Success measures

Catalog:

- 144/144 tools implemented, 12/12 drawers complete.
- 0 `ToolNotImplementedError`; 0 "coming soon" cards.
- 144 descriptions, 144 examples, 144 FAQs.
- 158 prerendered pages at launch.

Privacy and trust:

- 0 external requests on local-only tool pages.
- `connect-src 'self'` (same-origin assets only) enforced and tested.
- No file bytes in any network request.
- The **0 REQUESTS** stamp is visible and accurate.

Performance:

- Entry chunk under 20 KB gzip.
- LCP under 2.5s on a mid-range phone.
- Lighthouse performance and accessibility at least 90.
- Tool results under 100ms for native tools; progress for longer work.

Product:

- A new user can run a tool in under 10 seconds.
- A returning user can find a file on the Desk without re-uploading.
- A recipe can be saved, reloaded, and run without reading documentation.
- A stack of 50 files completes without losing a good file to a bad one.

Content:

- Every description is written for Liteutils and reviewed before launch.
- Every FAQ answers a question a real user would ask.
- Every example is runnable in the current build.
- No thin pages; every tool page has a reason to exist.

## 11. Non-goals

- No sprawling catalog of thin pages.
- No accounts, cloud sync, cloud AI, or server-side processing.
- No ads or third-party trackers on tool pages.
- No legal, medical, tax, or investment advice.
- No social-media downloaders or copyright-circumvention tools.
- No native desktop or mobile app in this phase.
- No "coming soon" pages or empty categories.
- No visual neo-brutalism, glassmorphism, or gradient soup.

## 12. The test

If a page could belong to any generic tools directory without looking out of
place, it is not finished. If a tool could be replaced by a generic upload form
and lose nothing, it is not finished. If the privacy claim is only a sentence,
it is not finished.

The finish line is a desk that feels personal, a catalog that feels edited, and
a privacy claim a user can verify in the network panel.
