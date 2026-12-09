# UI spec: shell, pages and tool hosts

Reference for Phases 3 to 7 of [REARCHITECTURE.md](./REARCHITECTURE.md).
Decision record: [ADR 0008](../adr/0008-the-tool-owns-the-viewport.md).

Build every control on `effect/ui/kit` first. The repo skill
`.opencode/skills/effect-ui-components/SKILL.md` is mandatory reading. Keep the
existing design tokens from `apps/web/src/styles.css` (`ink`, `ink-2..4`,
`canvas`, `card`, `card-2`, `surface`, `hairline`, `hairline-2`, `accent`,
`brand`, `ok`, `warn`, `--radius-card`, `--radius-field`, `shadow-card`,
`shadow-pop`) and the accessibility baseline: 44 px touch targets, visible
`:focus-visible`, reduced motion, forced colors, a name on every control.

## 1. Shell

```
┌──────────── sidebar 256px ───────────┬───────────────────────── main ─────────────────────────┐
│ [L] Liteutils                         │ ToolHeader (56px, sticky)                              │
│ [Search tools          ⌘K]            │ [icon] Category ›                    [★][↗][Related ▾]│
│ Home                                  │        Tool name (H1, 20px)     [actions slot][status] │
│ All tools                  563        ├────────────────────────────────────────────────────────┤
│ Favorites                             │                                                        │
│ Recent                                │   workspace: fills 100dvh − 56px − 32px               │
│ ── Your files                         │                                                        │
│ Desk · Stacks · Recipes               │                                                        │
│ ── Categories                         │                                                        │
│ [▣] Images                  99  ›     │                                                        │
│ [▣] PDF                     58  ⌄     ├────────────────────────────────────────────────────────┤
│     Merge PDF (current)               │ StatusLine (32px): ● 3 PDFs · 24 pages   Runs in this  │
│     Compress PDF                      │                                    browser · no upload │
│     All 58 →                          ├────────────────────────────────────────────────────────┤
│ …                                     │ below the fold: About · How to · FAQ · Related ·       │
│ ─────────                             │ Recipes using this tool                                │
│ 0 uploads · works offline   [☾]       │                                                        │
└───────────────────────────────────────┴────────────────────────────────────────────────────────┘
```

- **Sidebar** (≥ 1024 px): fixed and scrollable. Each category shows its icon
  tile in the category accent, its name and its count. The current category
  expands to its featured tools plus "All N →". Install and update prompts
  live at the bottom, next to the privacy line and the theme toggle.
- **< 1024 px**: the sidebar becomes a kit `Drawer` opened from a top bar
  (brand, search button, menu button).
- **ToolHeader**:
  - left: icon tile, category link (small, `ink-3`) and H1 (20 px, semibold),
    favorite star (`aria-pressed`), share (copies the URL, including URL
    state), and Related (a menu of sibling presets of the same implementation,
    then the category's featured tools)
  - right: the **actions slot**, which holds the primary action for a job
    (e.g. **Merge**), disabled with a tooltip reason ("Add at least 2 PDFs")
    while not ready, plus secondary actions; then a status pill
- **StatusLine**:
  - left: a dot plus text. Jobs show "Add PDFs to merge", "3 PDFs · 24
    pages", "Merging… 40%" and "Done · merged.pdf · 1.2 MB". Compute tools
    show "Updated", or "Fix the highlighted field" when there are issues.
  - right: "Runs in this browser · nothing uploaded", linking to `/privacy`
  - This is the **only** privacy statement on a tool page.
- **Stack tray** (§8.1): a pill at the right end of the status line on every
  page while any stack is running or has unseen results.
- **Chain bar** (§7.1): under the result on every chainable tool page.
- **Below the fold**: description, how-to steps, every FAQ (kit `Accordion`),
  related tools (siblings first), recipes that include this tool, and a
  "Works offline" note.
- **Removed from tool pages**: the engine badge, the archetype label, the
  `LOCAL · 0 REQUESTS · OFFLINE READY` stamp, the "Local only" chip and the
  "Why this stays private" section. The proof moves to `/privacy`.

## 2. Pages

**Home `/`**, top to bottom:

1. The H1 statement (tool, recipe, stack) with the privacy stamp, plus a large search field that opens the palette.
2. **Universal drop** card: "Drop any file". It accepts any file, sniffs it
   with `MagicSniffer`, matches it with `ToolMatcher` against the index's
   `accepts`, and shows up to 8 suggested tool pages as buttons. Choosing one
   navigates there with the file staged. It also supports paste (⌘V) and
   choose file.
3. Quick actions: 12 curated tool pages (`featured`).
4. Recent tools and recent files (from the existing history store), then
   Favorites. Each is hidden when empty, with one line explaining how it
   fills up.
5. Categories: a grid of cards with icon, name, tagline, count and the top 4
   tools.
6. A short privacy proof strip linking to `/privacy`.

The home page never renders every tool card. Budget: ≤ 120 KB HTML.

**Category `/category/:id`**: heading with name, tagline and count; filter
chips (All, Works with files, Calculators, Text, Editors) derived from `kind`
and `accepts`; a virtualized grid of every tool page whose category or
`alsoIn` matches.

**All tools `/tools`**: a search field and a virtualized list grouped by
category.

**Favorites `/favorites`, Recent `/recent`**: localStorage-backed lists. Keep
them small modules next to `historyStore.ts`.

**Privacy `/privacy`**: today's proof copy, the `connect-src 'self'`
explanation (this site's own assets only), offline behaviour, and what Desk
stores and where.

**Search palette (⌘K)**: results are grouped "Tools" then "Categories".
Ranking, highest first:

1. exact name
2. name prefix
3. word-prefix in name
4. keyword match
5. description match
6. typo match (edit distance ≤ 1 for tokens ≥ 4 chars)

Featured breaks ties. A small synonym table maps `shrink → compress`,
`join → merge`, `combine → merge`, `photo → image`, `pic → image` and
`mp4 → video`. Searching 700 entries must stay synchronous and under 5 ms.

## 3. Compute host

Layouts chosen by `meta.layout`:

- **form** (default), ≥ 1024 px: an inputs card (400 px) on the left and the
  results column on the right. On mobile the results come **first**, then
  the inputs.
  - Inputs card: header "Inputs" with Reset; fields grouped by `group`;
    `advanced` fields under "More options".
  - Results column: block renderers in order; an action row on the first
    block (Copy for `primaryText`, then custom `actions`, then Save to Desk).
- **split-text**: the primary text field and the output side by side, each at
  least 50 vh. A compact options toolbar sits above, using choices as
  segmented controls and toggles as switches. A stats row and Swap (when the
  tool is reversible), Copy and Download sit below.
- **hero**: generators. A large output (mono for passwords and IDs) with
  Regenerate and Copy, then the options.

Behaviour:

- No Run button. Results update synchronously on every change. Use
  `debounceMs` only when measured compute time is over 16 ms.
- Server-render the result from preset defaults unless
  `meta.nondeterministic`. In that case render a skeleton and compute after
  hydration, so a generated password never appears in static HTML.
- Field issues show inline (`aria-invalid`, message under the control). The
  last valid result stays, dimmed, with "Fix the highlighted field" in the
  status line.

Field controls, extending the components in `apps/web/src/fields/`:

| Field    | Control                                                                                                     |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| `number` | `NumberField` with prefix/unit; `control: "slider"` → `Slider` with live value, unit and double-click reset |
| `text`   | `Input`; `multiline` → auto-growing textarea; `primary` → large pane that also accepts a dropped text file  |
| `choice` | 2-4 options → `ToggleGroup` (segmented); more → `Select`; `chips` → wrapping toggle chips                   |
| `toggle` | `Switch` with label                                                                                         |
| `color`  | swatch button (native picker) + hex `Input` + `EyeDropper` when available + optional alpha `Slider`         |
| `date`   | kit `DateField` / `DatePicker`; `withTime` adds `TimeField`                                                 |
| `list`   | `SortableList` of rows rendering the item fields inline, with Add and Remove (Remove disabled at `min`)     |

Help text renders **smaller** than the label (`text-xs text-ink-3`), and below
the control.

Block renderers, evolved from `apps/web/src/ToolResultView.ts`:

| Block      | Rendering                                                                                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `metric`   | label (eyebrow), value 32 px mono, caption; tone tints the card                                                                                                                   |
| `stats`    | 2-3 column definition grid; each value copyable                                                                                                                                   |
| `table`    | sticky header, zebra rows, `align: end` uses tabular numerals; Copy as TSV; Download CSV when `csvName`                                                                           |
| `chart`    | hand-rolled SVG (bar, stacked-bar, line, pie), axis labels, legend, value tooltip on focus/hover; a visually hidden table with the same data for screen readers; no chart library |
| `code`     | line numbers, wrap toggle, Copy, Download with `fileName`                                                                                                                         |
| `text`     | read-only pane; Copy; Download when `fileName`                                                                                                                                    |
| `diff`     | line diff, add/remove colors plus `+`/`−` markers (not color alone), change counts                                                                                                |
| `json`     | collapsible tree with a raw toggle                                                                                                                                                |
| `swatches` | swatch tiles with value; click copies                                                                                                                                             |
| `list`     | rows with primary (mono) and secondary text; per-row Copy                                                                                                                         |
| `svg`      | inline preview on a checkerboard; Download SVG and PNG                                                                                                                            |
| `html`     | sandboxed preview (`iframe srcdoc` with `sandbox=""`)                                                                                                                             |
| `file`     | by MIME: image (checkerboard, dimensions), audio/video (player), PDF (first-page preview), other (file card); Download; Save to Desk                                              |
| `notice`   | inline callout with icon and tone                                                                                                                                                 |

## 4. Job host

States:

1. **Empty**: the whole workspace is one dropzone card: icon, "Drop PDFs to
   merge" (generated from `primaryAction` and `accepts`), a **Choose files**
   button, "or paste ⌘V", **Try a sample** (when `sample` is set), and
   "Pick from Desk" when the Desk has matching files. Drop anywhere on the
   page also works.
2. **Staged**: file cards (thumbnail for images and PDFs, name, size, the
   `inspect` facts, Remove). Cards are reorderable with `SortableList` when
   `multiple`. "Add more" sits at the end. Options are in a 288 px panel on
   the right (≥ 1024 px) or a bottom sheet opened from a sticky bottom bar
   (< 1024 px). The primary action is in the header and repeated at the
   bottom of the options panel.
3. **Running**: a progress card with stage text, a percentage, and Cancel.
   The status line mirrors it.
4. **Done**: result blocks (file previews with Download), a "Download all
   (ZIP)" action when there is more than one file, Save to Desk, and "Start
   over" (keeps the options, clears the files).
5. **Failed**: a notice with the reason and Retry. Staged files are kept.

When `live` is set and the total input is ≤ 25 MB, the host re-runs on field
change after a 300 ms debounce and cancels the previous run. The preview shows
before/after with the output size. This is how image compress and convert
behave.

**Many files on a one-file job** (`accepts.multiple` false, 2 or more files
staged): the staged view becomes a compact list, the primary action reads
"Compress 12 images", and running it creates a **stack** (§8). The page then
shows that stack's detail inline, and the tray tracks it. A job with
`multiple: true` (Merge) runs once on all files. Its header overflow menu
offers "Run on each file separately", which creates a stack with
`mode: "each"`.

## 5. Workspace host

The workspace component gets the full workspace area. The shell renders the
header actions the component emits, the status line from `StatusChanged`, and
Save to Desk and Download for `OutputsReady` blocks. Empty state: the job host's
dropzone, when the meta has `accepts`.

## 6. Acceptance checks (automate in `e2e/shell.spec.ts`)

- At 1440×900, the top of the workspace is ≤ 120 px from the viewport top.
- At 390×844, a compute tool's first block (`metric`, or the output pane) is
  fully visible without scrolling. A job tool's dropzone **Choose files**
  button is visible without scrolling.
- A tool page contains the phrase "nothing uploaded" exactly once above the
  fold, and none of `LOCAL · 0 REQUESTS`, the engine id, or "Press Run".
- The sidebar lists every category with its count. At 1440 px no navigation
  label is clipped (`scrollWidth <= clientWidth` for each label).
- Keyboard only: ⌘K opens search, Enter opens the first result, the
  workspace's first control is reachable within 3 Tabs after the H1.
- axe-core (or the existing Lighthouse audit): accessibility score not below
  the baseline recorded in Phase 0.

## 7. Recipes

Contracts: [CONTRACTS §11](./CONTRACTS.md#11-chaining-ports-plans-recipes-and-stacks).
Decision: [ADR 0010](../adr/0010-recipes-are-typed-chains-on-one-engine.md).

What is wrong today (`apps/web/src/pages/RecipePage.ts`, 2,829 px tall at
1440 px):

- Recipes are built in a form, away from the tools: a select of every tool,
  raw option inputs, and "transform" and "output" pseudo-steps.
- Nothing shows what flows between steps, or whether two steps fit, until a
  run fails.
- A recipe cannot run on many files without going to another page.

The redesign makes recipes something you **record by doing**, then refine in
an editor that previews every step.

### 7.1 Chain bar (on every chainable tool page)

Under the result (compute) or the done state (job), one row:

```
Then →  [Convert to WebP] [Compress Image] [Resize Image] [More…]          Save as recipe
```

- Suggestions are index entries whose `in` fits this result's `out`. They are
  ranked by how often they follow this tool in built-in recipes, then by
  `featured`. "More…" opens the palette filtered to tools that fit.
- Choosing one navigates to that tool page with this result staged as its
  input (text in its primary field, files staged), and starts a **chain
  session**. While the session lasts, the tool header shows a breadcrumb:
  `Resize Image › Convert to WebP › ◉ Compress Image`. Each crumb links back to
  that step, with its result intact.
- **Save as recipe** saves the session's steps, with their current values, as a
  user recipe. It then offers "Open in editor" or "Run on many files".
- The chain session lives in `sessionStorage` (steps and values, never file
  bytes), so it survives navigation but not closing the tab.

### 7.2 Recipe editor (`/recipes/new`, `/recipes/edit/:id`)

```
┌ Recipe name (inline edit) ······························· [Share] [Save] [Run on files ▸] ┐
│ ┌ Input ──────────────────────┐                                                           │
│ │ Drop files / paste text /   │  ①  Resize Image            each ▾   ⋮   ✓ 3 images       │
│ │ Try a sample                │      Width [1600] px  Fit (inside|cover)    ☐ ask on run  │
│ └─────────────────────────────┘      ▸ preview: 3 thumbnails · 1.2 MB                     │
│                                  │                                                         │
│                                  ②  Convert to WebP          each ▾   ⋮   ✓                │
│                                  │   Quality ───●── 80                                     │
│                                  │                                                         │
│                                  ⚠  Merge PDF takes PDFs, but this step gives images.      │
│                                      [Insert Images to PDF]  [Replace step]  [Remove]       │
│                                  │                                                         │
│                                  [+ Add step]  (palette filtered to tools that fit)        │
│                                  Output: name {name}.{ext} · deliver Auto ▾               │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

- A vertical list of step cards on a rail: the binder ring from
  `NORTHSTAR.md`. Each card has a number, icon, name (linking to the tool
  page), a mode chip (`each` / `all`, shown only when both are valid), an
  overflow menu (Duplicate, Disable, Move up/down, Replace, Remove), the
  step's fields rendered by the **same field controls as the tool page**
  (locked fields hidden, advanced fields collapsed), and an "ask on run"
  checkbox per field.
- Connections between cards show the planner's verdict: a quiet ✓ with what
  flows ("3 images"), or an issue row with one-click fixes (insert a bridging
  tool, replace, or remove).
- **Previews**: with a text or sample input, compute steps re-run live
  (synchronously, as on the tool page) and show their first block collapsed
  under the card. Job steps show "Run to here", which runs the flow up to
  that step on the first input item only.
- Reorder with `SortableList` (drag handle plus keyboard).
- Mobile: a single column. Cards collapse to their header. Tapping one
  expands it. Run, Save and Share live in a sticky bottom bar.
- Saving or leaving with unsaved changes asks first. Built-in recipes open
  read-only, with **Customize**, which creates a user copy.

### 7.3 Recipe run page (a recipe as a tool)

A saved or built-in recipe opens at `/recipes/<slug>` (built-in, prerendered)
or `/recipes/mine/<id>` (user). It looks like a tool page:

- Tool header: recipe name, step summary (`Resize › WebP`), favorite, share,
  **Edit** or **Customize**, and the primary action **Run**.
- Workspace: the job host's dropzone or a text pane (from the first step's
  `in`), then only the **ask-on-run fields**. With nothing asked, the page is
  a dropzone and a Run button.
- One input → per-step progress, then the final result blocks and Download.
  Many inputs, or a first step in `each` mode with several inputs → a stack
  (§8), shown inline.
- Below the fold: the steps listed read-only, how-to, FAQ, related recipes.

### 7.4 Recipes library (`/recipes`)

- Sections: **Your recipes** (cards: name, step icons, last run, Run and
  Edit), **Built-in** grouped by category, and **Import** (a file or a share
  link).
- Empty "Your recipes" explains: "Use **Then →** under any result to chain
  tools, then Save as recipe." It also links to `/recipes/new`.
- Built-in and user recipes appear in ⌘K search (built-ins from the index,
  user recipes from storage), under a "Recipes" group after Tools.
- Tool pages list "Recipes using this tool" below the fold, from
  `IndexEntry.steps`.

## 8. Stacks

Contracts: [CONTRACTS §11.7](./CONTRACTS.md#117-stacks). Decision:
[ADR 0011](../adr/0011-stacks-are-background-runs.md).

What is wrong today (`apps/web/src/pages/StackPage.ts`):

- Batch is a separate destination with a dropdown of every file tool and raw
  option controls, so you re-enter what you already set on the tool page.
- The run belongs to the page. Navigating away or reloading loses it.
- One file at a time on the main thread.
- The result is a receipt list, with no before/after totals.

### 8.1 Tray

- A pill at the right end of the status line: a spinner and
  "Compressing 48 images · 31/48". With several stacks: "2 stacks · 61%".
  After everything settles, it shows a check, or a warning for failures,
  until the visitor opens it.
- Clicking opens a kit `Popover` (a bottom sheet on mobile) with one row per
  active or unseen stack: name, a progress bar, counts (done, failed), and
  **Open**, Pause and Cancel.
- `document.title` gets a `(31/48)` prefix while running.
- Announce completion through a polite live region: "Stack done: 47
  compressed, 1 failed".

### 8.2 Starting a stack

Every entry point creates a stack with the same `Create` command:

| Where                     | How                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| One-file job tool page    | Stage 2+ files, then the primary action (§4)                                                             |
| Any chainable tool page   | Header overflow → **Run on many files…** (text tools take text files; each file fills the primary field) |
| Recipe run page or editor | Several inputs, or **Run on files ▸**                                                                    |
| Desk                      | Multi-select → **Run a tool…** / **Run a recipe…** (a palette filtered to what fits the selection)       |
| Home universal drop       | Several files dropped → suggestions read "Compress 12 images" and so on                                  |
| Any of the above          | **Choose folder** (`webkitdirectory` input; paths are kept for naming and the ZIP)                       |

The stack snapshots the tool's or recipe's values at creation. Options are
never re-entered on a separate form.

### 8.3 Stacks inbox (`/stacks`) and detail (`/stacks/:id`)

- **Inbox**: running stacks first, then finished ones from the last 7 days.
  Each row shows the name, source (a tool or recipe icon), counts, total in →
  out size, age, and Open. The empty state explains the entry points in §8.2.
- **Detail**:
  1. Header: name, source link, status, **Download all** (delivery menu: ZIP,
     separate files, Save to Desk, Save to folder), Pause/Resume, Cancel, and
     **Run again with changes** (opens the source tool or recipe with the
     same inputs, while they are still stored).
  2. Summary metrics: items done / failed / remaining, total size in → out
     with the saving (`48 MB → 9.1 MB, −81%`), elapsed time and an ETA.
  3. Filter chips: All, Failed, Done, Running.
  4. A virtualized item table: thumbnail (images, first PDF page), path,
     size in → out, current step or result, status badge, and per-row
     actions (Preview, Download, Retry when failed or interrupted, Remove).
     Failed rows show the readable error inline.
  5. For a recipe with a final `all` step, a **Combined** row at the top
     holds the merged output. A blocked fan-in shows "2 inputs failed" with
     **Retry failed** and **Continue without them**.
- Item previews use the block renderers (`file` block) in a kit `Dialog`.

### 8.4 Acceptance checks (automate in `e2e/stacks.spec.ts` and `e2e/recipes.spec.ts`)

- Dropping 6 sample images on Compress Image and pressing the primary action
  starts a stack. Navigating to another tool page keeps it running, the tray
  shows progress, and all 6 finish.
- Reloading after it finishes keeps every output downloadable from
  `/stacks/:id`. Reloading during a run shows the running items as
  _interrupted_ with Retry.
- A corrupt file fails alone. **Retry failed** re-runs only that item.
- With 4 worker slots, the main thread's long tasks during a 20-image stack
  total under 200 ms (`PerformanceObserver` on `longtask`).
- JSON Formatter → **Then →** JSON to CSV → Save as recipe → the recipe runs
  from `/recipes` on a pasted JSON and gives the same CSV.
- In the editor, adding Merge PDF after Resize Image shows the issue, and
  **Insert Images to PDF** fixes it (the issue disappears).
- A v1 recipe seeded into `localStorage` (one of the old starters, including
  a transform and an output step) opens in the v2 editor with no issues, and
  produces the same text output as before the migration.
- A share link round-trips. Text field values are absent unless "Include
  text values" was on.
