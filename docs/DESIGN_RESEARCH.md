# Design system research: Jellykit vs Backbencher vs Liteutils

Researched 2026-12-05 from the live sites and this repo's source.

> **Historical research.** This is the design study that informed the
> rearchitecture, kept as a record. It describes the pre-rearchitecture
> workbench (`ToolPageFrame.ts`), which has since been replaced by the compute,
> job and workspace hosts in `apps/web/src/hosts` over the tool definitions in
> `packages/tools`. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the current
> system.

**Sources**

- Jellykit tokens: `https://jellykit.site/_next/static/chunks/21k3_jg52bmpd.css` (`:root` block), markup from `https://jellykit.site/`
- Backbencher tokens: `https://backbencher.site/assets/index-vqa_7Hrb.css` (`:root`, `[data-theme=dark]`, `.card`), markup from `https://backbencher.site/`
- Liteutils tokens: `apps/web/src/styles.css`, tool markup from `apps/web/src/ToolPageFrame.ts`

## 1. Where the three design systems actually differ

All three are tool directories with the same product promise (local, private,
no upload). The visual identities diverge in four dimensions:

| Dimension | Jellykit | Backbencher | Liteutils (today) |
| --- | --- | --- | --- |
| Base | Warm paper `#f7f5f0` | Cool neutral `#f4f4f4` | Warm paper `#f4f0e8` + SVG noise overlay |
| Surfaces | `#fdfcf9` soft cards, 10px radius | `#fff` cards on grey, 16px radius | Paper-tinted panels, 8px radius |
| Borders | 1px hairlines + 2px on interactive nav | 1px hairline only | 1.5px everywhere, plus dashed and dotted dividers |
| Type | Inter Variable for everything | Inter Variable + Geist Mono; Redaction serif only for display | Fraunces serif for every heading, IBM Plex Mono for nearly every label |
| Accent | Blue `#3554f5` + 12 pastel category colours | Electric blue `#0038ff` + semantic ok/warn/bad | Tomato `#e4572e` button, 12 hand-assigned category colours |
| Shadow | Layered soft shadows, 1–2px offset | `0 1px #00000008` on cards, one large soft shadow token | Hard offset `2px 2px 0` on buttons and brand marks |
| Dark mode | `data-theme` + localStorage, tokenised | `data-theme` + localStorage, fully tokenised | `prefers-color-scheme` only, not user-toggleable |

The two competitors agree with each other on the fundamentals: **Inter-based
sans UI, hairline 1px borders, soft/near-flat shadows, one saturated accent,
generous radii, fully tokenised light + dark themes.** Liteutils is the outlier
on every one of those points.

## 2. Token comparison

### Backbencher (the design you like)

Light:

```css
--bg:#f4f4f4; --bg-2:#ebebeb;
--surface:#1a1a1a09; --surface-2:#1a1a1a0f; --surface-3:#1a1a1a1a;
--solid:#fff; --solid-2:#f8f8f8;
--line:#1a1a1a1a; --line-2:#1a1a1a33;
--fg:#1a1a1a; --fg-2:#474747; --fg-3:#767676; --fg-4:#a8a8a8;
--accent:#0038ff; --accent-fg:#fff;
--ok:#0a8f4f; --warn:#b86e00; --bad:#d92d2d; --info:#0038ff;
--shadow:0 1px 0 #1a1a1a0a, 0 12px 32px -16px #1a1a1a2e;
```

Dark (`[data-theme=dark]`):

```css
--bg:#1a1a1a; --bg-2:#141414;
--surface:#ffffff0a; --surface-2:#ffffff12; --surface-3:#ffffff1f;
--solid:#242424; --solid-2:#2b2b2b;
--line:#ffffff1a; --line-2:#fff3;
--fg:#f4f4f4; --fg-2:#c6c6c6; --fg-3:#8f8f8f; --fg-4:#636363;
--accent:#5b7cff;
```

Card primitive:

```css
.card { background: var(--solid); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 1px #00000008; }
```

Type: `"Inter Variable"` sans, `"Geist Mono Variable"` mono, `"Redaction 35"` display.
Body sets `letter-spacing:-.006em` and `font-feature-settings:"cv11","ss03"`.
Focus: `outline:2px solid var(--accent); outline-offset:2px; border-radius:6px`.

### Jellykit

```css
--paper:#f7f5f0; --paper-2:#f2efe8; --surface:#fdfcf9; --surface-2:#efebe3;
--ink:#2a2723; --ink-2:#4d4943; --ink-3:#6e6a62; --ink-4:#9e998f;
--edge:#2a272321; --edge-strong:#2a27233d;
--accent:#3554f5; --accent-fg:#fff;
--r-sm:6px; --r:10px; --r-lg:14px; --bw:1px;
```

Type is Inter Variable throughout (no serif display). It adds 12 pastel
category colours (`--yellow`, `--mint`, `--blue`, `--coral`, `--lavender`, …)
used as per-category chips, and a "press" interaction style: hard 1–2px offset
shadows plus translate on hover/active.

### Liteutils (current "Digital Stationery")

```css
--paper:#f4f0e8; --paper-2:#ede6d8; --paper-3:#e4dbc9;
--ink:#211d17; --ink-soft:#5c554a; --line:#c9bfae;
--tomato:#e4572e; --marigold:#e9a23b; --sage:#7a9e7e; --teal:#1f7469; …
--button:#b33a16; --focus:#211d17;
--radius:8px; --radius-small:6px;
```

Type: Fraunces 600/700 display, Public Sans UI, IBM Plex Mono. Signature
touches: full-page noise overlay, rotated stamps, dashed/dotted dividers,
1.5px borders, hard offset shadows, tab-shaped nav.

## 3. Why the tool UX reads as "ugly and not intuitive"

`ToolPageFrame.ts` renders everything as one dense workbench:

1. **No input → action → output hierarchy.** The Run/Cancel/Reset buttons sit
   in the workbench header, above both the input and the result columns. The
   eye has no single path.
2. **Progress is always visible.** The progress bar and `0% · Idle` label render
   before anything runs, adding a permanently "busy" look.
3. **Too many permanent sections.** "Chain this output", "Run a recipe", "Open
   Recipes", the Desk shelf, and the example block are all on screen at once,
   even when empty or irrelevant.
4. **Metaphor over clarity.** "On the desk", "From the Desk", "receipt",
   "Chain this output" require learning the product vocabulary before the tool
   is usable. Plain "Files", "Result", "Related tools" would be understood
   instantly.
5. **Decoration competes with content.** Ruled-paper option cards, dashed
   receipts, dotted list dividers, rotated stamps, mono uppercase labels at
   0.6–0.7rem: the visual noise is higher than the information density.
6. **Tiny type.** Most UI text is 0.62–0.86rem, often in mono uppercase. Both
   competitors keep body UI at 13.5–16px sentence case.
7. **Borders everywhere.** 1.5px borders on every card, plus dashed and dotted
   variants, make everything look equally important (and slightly heavy).

## 4. Recommendation

Adopt Backbencher's **structure** (tokens + typography discipline + card
language), keep a light touch of Liteutils' warmth so it still feels like this
product rather than a clone.

### 4.1 Tokens

Adopt a neutral base with a warm bias instead of the full paper look:

```css
--bg:#f5f4f2;        /* was #f4f0e8 */
--bg-2:#ecebe8;
--surface:#1a1a1a08;
--surface-2:#1a1a1a0f;
--solid:#fff;
--solid-2:#faf9f7;
--line:#1a1a1a14;    /* 1px hairlines */
--line-2:#1a1a1a2e;
--fg:#1a1a1a;
--fg-2:#474747;
--fg-3:#767676;
--fg-4:#a8a8a8;
--accent:#1d4ed8;    /* keep a warm-brand counterpoint only in the logo */
--accent-fg:#fff;
--ok:#0a8f4f; --warn:#b86e00; --bad:#d92d2d;
--shadow:0 1px 0 #1a1a1a0a, 0 12px 32px -16px #1a1a1a1f;
--radius:10px; --radius-card:14px; --radius-pill:999px;
```

If you want to keep the paper identity, keep it in the background tint and the
logo mark only, not in every component.

### 4.2 Typography

- Replace Fraunces as the default heading font with the UI sans. Keep the
  serif for the home hero only if you want a brand moment; tool pages should be
  all-sans.
- Keep Public Sans or switch to Inter; either way, use one sans for UI.
- Keep the mono only for code, numeric output, and keyboard hints. Delete it
  from section labels.
- Raise UI sizes: body 1rem, secondary 0.875rem, labels 0.75rem minimum.
- Sentence case. Remove tracked uppercase labels ("WORKBENCH", "OPTIONS").
- Body `letter-spacing:-0.01em`, no global text shadows.

### 4.3 Surfaces

- 1px borders, one radius scale (6 / 10 / 14), white `--solid` cards on the
  neutral background.
- Remove the noise overlay and rotated stamps from tool and workspace pages.
- Remove dashed/dotted dividers except on drop targets and empty states.
- One shadow token for cards, one for overlays. No hard offset shadows on
  buttons.

### 4.4 Tool page restructure (highest impact)

Single reading column per tool:

```
breadcrumb
h1 + one-line lede
┌ input card ─────────────────────────────┐
│ drop zone / textarea / options fields    │
│ [Run]  (primary, directly under input)   │
└─────────────────────────────────────────┘
progress (only while running)
┌ result card (only when there is output) ┐
│ result text / files · [Copy] [Download] │
└─────────────────────────────────────────┘
example (collapsible, pre-filled on click)
related tools / recipes (below the fold)
```

Specific changes in `ToolPageFrame.ts` / `styles.css`:

1. Move Run into the input card footer, directly under the input; Cancel and
   Reset appear only while running or after a result.
2. Render the progress row only when `running`.
3. Merge the Desk shelf into a collapsible "Files" section; label it plainly
   ("Files", "Saved files") instead of "On the desk"/"From the Desk".
4. Show the result card only when there is a result; move Copy/Download into
   its header; use a normal code block instead of the dashed "receipt".
5. Move "Chain this output"/"Run a recipe" under a single "More with this tool"
   section at the bottom.
6. Rename "receipt" to "Result" in all visible copy.
7. Keep the example block but make it a secondary button that fills the input,
   not a permanent dashed panel.

### 4.5 Components

- Buttons: one primary (accent fill, white text), one secondary (white with
  hairline border), one ghost. Heights 36/40/44, radius 8–10, no offset shadow.
- Focus: `outline:2px solid var(--accent); outline-offset:2px` everywhere.
- Inputs: white field, 1px `--line`, 10px radius, visible label above the
  field (not mono uppercase placeholder-style labels).
- Cards: 14px radius, 1px border, `--shadow` only.
- Badges/chips: pill or 6px radius, `--surface-2` background, sentence case.

### 4.6 Dark mode

Current dark theme is `prefers-color-scheme` only. Move to explicit
`data-theme="light"|"dark"` on `<html>` with a persisted toggle (both
competitors do this), and tokenise every colour so dark mode is a token swap,
not a second stylesheet.

## 5. Suggested order of work

1. **Tool page IA** (4.4): biggest perceived improvement, no token migration
   needed first.
2. **Type + labels** (4.2): remove mono uppercase labels, raise sizes,
   all-sans tool pages.
3. **Tokens + surfaces** (4.1, 4.3): 1px hairlines, white cards, one radius
   scale, remove noise/stamps from app pages.
4. **Components** (4.5): buttons, inputs, focus ring.
5. **Dark mode toggle** (4.6).

## 6. What not to change

- The privacy-first, local-only product promise and its proof surfaces.
- The 12-drawer structure and the warm brand mark: they are genuinely
  distinctive; the competitors are largely interchangeable.
- Accessibility already in place (44px targets, reduced-motion, forced-colors).
  The redesign should preserve those while reducing visual noise.

## 7. Implementation log (2026-12-05)

First pass shipped:

- **Tailwind v4** (`tailwindcss` + `@tailwindcss/vite`) wired into
  `apps/web/vite.config.ts`. `styles.css` imports the theme and utilities layers
  without preflight; the legacy stationery rules are wrapped in
  `@layer legacy` so utilities win during the migration.
- **Tokens** live in `@theme` (`--color-canvas`, `--color-card`, `--color-ink-*`,
  `--color-hairline`, `--color-accent`, `--radius-card`, `--shadow-card`, …)
  with a `:root[data-theme="dark"]` override and a `dark` custom variant.
- **Theme toggle**: `index.html` sets `data-theme` before paint; the header
  button and persistence live in `entry-client.ts`.
- **Header** migrated to utilities (`App.ts`); the old header CSS was deleted.
- **Tool workbench** restructured in `ToolPageFrame.ts`: one reading column,
  Input card → Run directly under the input → progress only while running →
  Result card only when there is output → collapsible "More with this tool" →
  example. Plain labels replaced "Workbench", "On the desk", "Chain this
  output" and the dashed receipt.
- **Typography**: Fraunces removed; Public Sans is now the single UI/display
  face and IBM Plex Mono is reserved for code and numeric output.
- **Surfaces**: noise overlay, rotated stamps, heavy 1.5px borders and hard
  offset shadows are gone from the tool page; radii and shadows come from the
  new scale.

Second pass shipped:

- **Home** migrated to utilities: hero, stat row, twelve drawer cards,
  directory heading, and the proof strip. Drawer cards keep the `.drawer-card`
  hook used by the e2e catalog suite.
- **Desk, Stacks, and Recipes** migrated to utilities. Their semantic hooks
  (`.desk-card`, `.desk-list`, `.desk-preview`, `.desk-history`,
  `.stack-summary`, `.stack-status`, `.recipe-link`, `.recipe-log`, …) remain
  for tests and behaviour, but the styling now comes from Tailwind classes.
- **Privacy stamp** extracted into one `PrivacyStamp` component in `App.ts`;
  its legacy rules were deleted.
- **Legacy CSS reduced** from ~2058 lines to ~1085 by deleting the home,
  drawer, proof, Desk, Stacks, Recipes, and dead header blocks.
- Verified: typecheck, 33 unit tests, production build + audit, and the
  catalog/workspace/desk/stacks/recipes Playwright specs.

Third pass shipped:

- **Legacy layer removed.** `styles.css` is down to ~215 lines: `@theme`
  tokens, the dark override, and `@layer base` primitives (reset, typography,
  focus, `.sr-only`, `.page` frame, virtual-grid override, reduced motion,
  forced colors). Every component rule is gone.
- **Remaining shells migrated**: category page, tool page hero (badges, lede,
  example line, stamp), FAQ and privacy notes, 404 page, command palette,
  toast, footer, and the tool cards in the directory grid.
- Per-category tool glyph colours now come from the catalog's `accent` value
  inline instead of twelve `accent-*` CSS classes.
- `--color-brand` was added to the theme for the warm brand mark and hero
  accent, replacing the old `--tomato` alias.

Fourth pass: home page rebuilt as an icon-led directory, closer to the
Backbencher layout:

- **Inline SVG icon set** in `apps/web/src/Icon.ts` (no icon dependency, works
  offline). Drawer icons use the `icon` names already in `catalog.json`
  (`folder`, `camera`, `waveform`, …); tool icons are mapped in
  `apps/web/src/toolIcons.ts` with each drawer's icon as the fallback.
- **Per-drawer accents**: section header tiles, jump chips, and tool glyphs use
  the drawer's `accent` from the catalog.
- **Hero** now leads with a search field (opens the command palette), keeps the
  stat row and privacy stamp, and links down to the drawers.
- The twelve drawer cards and the "recently sharpened" strip were replaced by
  twelve anchored category sections, each with an icon, tagline, count,
  "Open drawer" link (keeping the `.drawer-card` e2e hook), and its twelve
  tool cards. The proof strip closes the page.

Verified after the final pass: typecheck, 33 unit tests, production build +
audit, lint (no errors), catalog 148/148, PWA 3/3, and the
tools/workspace/desk/stacks/recipes/file-tools specs (321 passed across the
combined run).
