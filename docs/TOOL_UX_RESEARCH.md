# Tool UX research: Backbencher, Jellykit, and Liteutils

Researched 2026-12-05. This document is about **tool UX** (the thing a person
does on a tool page), not the visual design system. The design-token comparison
lives in [`DESIGN_RESEARCH.md`](./DESIGN_RESEARCH.md).

> **Historical research.** This is the study that informed the rearchitecture,
> kept as a record. It describes the pre-rearchitecture workbench
> (`ToolPageFrame.ts`) and the old catalog layout. The current system is the
> three host kinds over `packages/tools`; see
> [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Sources and method

Both competitor sites were mirrored locally and read from the mirror, not from
memory:

- **Backbencher** (`https://backbencher.site/`): a Vite single-page app. The
  mirror has the HTML, CSS, fonts and all 370 JS chunks (~8.8 MB). Tool
  metadata was extracted from the main bundle: **517 tool entries** across 12
  categories (the site copy claims "540+ tools").
- **Jellykit** (`https://jellykit.site/`): a Next.js app with per-locale static
  pages. The mirror has **135 English tool pages** plus locale variants, and all
  248 JS chunks referenced by the tool registry. The category nav advertises
  ~696 entries across 13 categories (a tool can appear in more than one
  category). Tool implementations are shared between entries: `json-formatter`
  and `json-validator` are presets of `json-studio`, `word-counter` and
  `reading-time` are presets of `text-analyzer`, and so on.
- **Liteutils**: `packages/tools-catalog/src/catalog.json` (144 tools),
  `apps/web/src/ToolPageFrame.ts` (the single generic workbench), and the
  implementation chunks in `packages/tools-catalog/src/impl/`.

The mirrors are reproducible with `scripts/mirror-research-sites.sh`; they are
kept outside the repo because they are well over 150 MB of third-party assets.

## 1. How Backbencher builds tool UX

Backbencher is not one workbench repeated 517 times. It is a small set of
**deep tool families**, each with a purpose-built layout, composed from shared
primitives.

The shared kit (from `kit-*.js`, `Workbench-*.js`, `ui-*.js`):

- **Form primitives**: `Field` (label + control + hint), `Input`, `Textarea`,
  `NumberInput` with a unit suffix, `Select`, `SegmentedControl`,
  `Switch`, `Slider` (label, live value, unit, reset), `ColorInput`
  (swatch + hex field), `Dropzone`, `Tabs`, `Button`, `Badge`, `Card`.
- **Result primitives**: `ResultCard` (primary value + label + hint),
  `ResultGrid`, `MiniTable`, `CopyButton`, `DownloadButton`, `PreviewCanvas`,
  `BeforeAfter`, `Progress`, `ErrorNotice`, `Toast`.
- **Three generic skeletons**, used only where they fit:
  - `TextWorkbench`: input pane and output pane side by side, live transform
    as you type (debounced), an options card, a stats row, swap/copy/download.
  - `Calc`: an inputs card and a result card; results recompute live on every
    change, with primary and secondary values. **There is no Run button.**
  - `ImageTool`: preview pane plus a settings column, live re-render,
    before/after comparison, format/quality controls, Download and Copy.

Representative details:

- **Merge PDF**: an empty state that is just a dropzone and a "Try with two
  sample PDFs" button. With files: a stats row, reorderable file cards with
  page thumbnails, per-file page ranges, move/remove controls, an output card
  with file name and a bookmark switch, and one Merge action. The result is a
  downloaded file, not a text receipt.
- **JSON Formatter**: options above (beautify/minify segmented, indentation,
  sort switch), input and output side by side, line-numbered error pointer,
  byte before/after stats, "use output as input", copy and download.
- **Color Picker**: a full color studio: large swatch with hex, native picker,
  hex field, eyedropper, hue/saturation/lightness/alpha sliders, a conversion
  table with copy per row, tints and shades grids.
- **Password Generator**: presets ("Start from"), length slider, character-set
  switches, ambiguous-character switch, exclude field, extra passwords, a
  generated-password hero with hide/reveal, copy and regenerate, and a
  strength meter.
- **Image tools**: every one previews the actual pixels, and transforms get a
  before/after slider. The download button shows the estimated file size and
  the chosen format before you click it.

Backbencher's rule is: **the tool's output is rendered as the thing it is** -
an image canvas, a PDF page, a diff, a table, a chart, a color, a code block,
a downloaded file - and the controls are the ones that tool needs.

## 2. How Jellykit builds tool UX

Jellykit reaches a similar result from a different structure: a compact app
shell around a full-height tool workspace.

The shell (from the tool host chunk):

- A tool header bar: back arrow (mobile), tool icon, category breadcrumb,
  tool name as the H1, favorite star, share, an **actions slot**, a status
  pill, and mobile search.
- A dismissible hint banner in the category color when a tool has a tip.
- The tool workspace fills the rest of the viewport.
- A footer status line: status dot/loader + status text on the left, and
  "Runs in this browser · nothing uploaded" on the right.
- An error boundary with a friendly error notice (title, reason, action,
  retry).
- Below the tool: how-to steps, keywords, feature bullets, FAQ, feedback and
  related tools. The tool owns the first screen; the content is below it.

The tool layout (`ToolLayout`): an optional icon rail for tool families, the
workspace, and a **288 px options sidebar**. On mobile the sidebar becomes a
bottom sheet opened from a bottom bar. The shared kit mirrors Backbencher's:
`ToolPage`, `ToolActions` (a portal into the header), `useToolStatus`,
`FileDropZone`, `ReorderList`, `Input`, `NumberInput` with suffix,
`SegmentedControl`, `Select`, `Slider` with live value and double-click reset,
`Switch`, `ColorInput` (swatch + hex), `ProgressCard`, `ErrorNotice`,
`CopyButton`.

Representative details:

- **Merge PDF**: dropzone first; then a reorderable file list with page counts
  and per-file ranges; Add PDFs and Merge live in the header action slot;
  a progress card with cancel; errors in an `ErrorNotice`; status text in the
  footer ("3 PDFs · 24 pages").
- **Color Picker**: swatch hero, native picker + hex field + eyedropper, HSL
  and alpha sliders, conversion rows each with copy, tints/shades, harmony
  tabs, scales, and a random palette.
- **Compound Interest**: a calculator layout with inputs left and results
  right; a primary result card, a secondary result grid, a contributions vs
  interest chart, a year-by-year table, and a live status line. Again: no Run.
- **JSON Formatter**: one `json-studio` implementation serves formatter,
  validator, minifier and sort presets. The entry point chooses the preset, the
  studio renders the right panes.

Jellykit's rule is the same as Backbencher's in spirit: **a tool family gets a
real workspace, and the catalog entry is a preset of it**, not a form rendered
from metadata.

## 3. Where the two competitors agree

Despite very different visual styles, the interaction models agree on almost
everything:

1. **The tool is the first screen.** The title is compact; the working area is
   immediate. Education and FAQs come after the tool.
2. **No Run button for pure computation.** Text transforms and calculators
   update as you type. A button exists only when there is real work to start
   (encoding, merging, exporting).
3. **File tools start with a dropzone**, not a form with a small "choose file"
   control, and offer a sample so the empty state can be tried.
4. **Output is shaped like the output.** Image canvas, PDF pages, diff view,
   table, chart, color swatches, code block, audio player, downloaded file.
   A raw `<pre>` receipt is the fallback, never the default.
5. **Controls are chosen per option.** Segmented control for 2-4 choices,
   select beyond that, switch for booleans, slider with a live value and unit
   for ranges, swatch + hex for colors, number input with a suffix.
6. **Live feedback everywhere**: output dimensions, estimated file size, byte
   counts, match counts, pass/fail badges, a status line.
7. **Empty, running, and error states are designed**: dropzone with sample,
   progress with cancel, error notice with a reason and an action.
8. **Copy and download live next to the result**, not in a distant toolbar.
9. **One primary action per screen.** Secondary actions are quiet buttons or
   icon buttons.

## 4. Why Liteutils' generic workbench feels wrong

`ToolPageFrame.ts` renders the same structure for all 144 tools: an "Input"
card, an "Options" grid, a footer with Run, a progress row, a "Result" card
containing a `<pre>`, and a file list. The catalog metadata describes fields,
but not what the tool *is*, so the UI cannot be shaped around it.

The concrete consequences:

1. **Every tool looks like a form submission.** Even "BMI" or "Color Picker"
   asks you to press Run, wait for a progress bar, and read a receipt. Both
   competitors compute these instantly.
2. **Every result looks the same.** A color palette, a loan schedule, a diff,
   a QR code, a waveform and a resized image all end up as text in the same
   `<pre>`, with files as a row of links. The information is there; the shape
   is not.
3. **The inputs are raw HTML controls.** The native color input is a 40 px
   rectangle with no hex value, no swatches and no eyedropper. The range has no
   label or value. A select with two options is a dropdown. A checkbox is a
   checkbox. There are 15 color fields, 8 ranges, 50 checkboxes and 91 selects
   in the catalog today.
4. **There is no dropzone.** The app has a hidden global drop target, but a
   file tool's empty state says "No files yet" in small text. Competitors make
   the drop target the whole empty state.
5. **No previews.** Images, PDFs, audio and video are only file names and
   sizes. The user has to download to see what happened.
6. **No per-tool layout.** Two-column workspaces, page grids, kanban-like
   reorder lists, charts, tables, and sidebars are impossible without editing
   the one workbench.
7. **The page is organised around the marketing shell, not the tool.** The
   hero with category/engine badges, the Privacy stamp, "More with this tool",
   "Related tools", "Recipes" and the example block compete with the working
   area. Competitors keep the chrome to a title bar and a status line.

So the problem is not that the interface is generic *per se* - both competitors
have shared generic primitives. The problem is that Liteutils has **one generic
interface for every tool**, while the competitors have **a handful of deep
interfaces for tool families**. That is the thing to change.

## 5. Recommended UX architecture

Keep the catalog as the source of truth, but let an entry describe its **tool
family** and its **output shape**, and give each family a real layout. This is
the same "deep module, preset entry points" structure Jellykit uses, without
copying its visual design.

### 5.1 Nine tool families

| Family | Tools |
| --- | --- |
| Calculator | 33 |
| Media studio | 25 |
| Text studio | 24 |
| Document workspace | 17 |
| Inspector | 12 |
| Converter | 12 |
| Design studio | 10 |
| Generator | 8 |
| Document builder | 3 |

Definitions:

- **Document workspace** - a file goes in, a file comes out, and the file has
  structure worth showing (PDF pages, ZIP entries, encrypted files). Layout:
  dropzone empty state → file/page cards with previews and per-item controls →
  output settings → one primary action → progress with cancel → result card
  with preview and download.
- **Media studio** - image, audio or video. Layout: preview on one side,
  settings on the other, live re-render, before/after where meaningful,
  Download and Copy.
- **Text studio** - text in, text out. Layout: input and output panes, live
  transform, options in a compact toolbar, stats row, swap/copy/download.
- **Calculator** - numbers in, metrics out. Layout: inputs card + result card
  with a primary metric, secondary grid, and an optional chart/table. No Run.
- **Design studio** - color/type/shadow/gradient/pattern. Layout: live preview
  canvas + controls + copyable CSS/values.
- **Inspector** - a file or token is examined and reported. Layout: dropzone,
  then grouped report sections, tables and a hex/JSON preview.
- **Generator** - random or computed content (password, UUID, QR, lorem).
  Layout: options, a hero preview, Regenerate, Copy/Download.
- **Document builder** - invoice, quote, receipt. Layout: form on the left,
  live paper preview on the right, Download PDF.
- **Converter** - unit/date/base/typography. Layout: inputs, one primary
  result, and an all-units result grid.

The family is a `ui.family` hint in the catalog entry, with a sensible default
from the drawer and archetype. It selects a layout component; it does not
constrain the tool implementation.

### 5.2 Do not replace one generic form with nine rigid templates

Each family layout should accept per-tool slots, the way Backbencher's
`ImageTool` accepts `controls`, `below`, `aside` and `compare`:

- `primaryAction` - label, icon, disabled reason.
- `preview` - a renderer for the output.
- `options` - extra controls beyond the catalog fields.
- `resultRenderers` - one or more output blocks.
- `emptyState` - dropzone, sample, or both.

The catalog keeps declarative fields for simple tools; a tool that needs a
custom control gets one in its implementation chunk and registers it as a
renderer. That is how both competitors get 500+ tools out of a small kit.

### 5.3 Control upgrades (all tools)

Replace the generic field switch with idiomatic controls:

| Field today | Today | Replace with |
| --- | --- | --- |
| `color` | native color input | swatch + hex text field + optional native picker/eyedropper + preset swatches |
| `range` | bare range input | labeled slider with live value and unit, min/max, double-click to reset, optional number input beside it |
| `select` | native select | segmented control when there are 2-4 options, select with a chevron otherwise |
| `checkbox` | checkbox | switch with label (keep a checkbox only in lists) |
| `number` | bare number input | number input with unit suffix, min/max validation and a stepper where useful |
| `text` | text input | text input with placeholder, optional mono toggle, and inline validation |
| `textarea` | textarea | auto-growing textarea, mono for code, line count |

Specific fixes for the color fields (15 tools): a shared `ColorField` with a
large clickable swatch, a hex field that accepts any CSS color, a native picker
fallback, and an eyedropper when the browser supports it. Color-led tools
(`color-tools`, `contrast-checker`, `palette-generator`, ...) get the full
studio, not just the field.

### 5.4 Output renderers

Add an output renderer registry to the workbench. The catalog entry declares
one or more kinds (or the family provides a default):

- **metric** - one big number with a label and an optional trend/subtitle.
- **stats** - a definition grid of label/value rows, copyable per row.
- **table** - column headers, zebra rows, numeric alignment, copy/download.
- **code** - syntax-highlighted, line numbers, wrap toggle, copy/download.
- **diff** - line diff with add/remove colors and a change count.
- **markdown** - rendered sanitized preview with a source toggle.
- **json** - collapsible tree with a raw toggle.
- **color** - swatch rows with hex/rgb/hsl and copy.
- **image** - canvas preview, checkerboard for transparency, dimensions.
- **audio** - player plus waveform.
- **video** - player with metadata.
- **pdf** - page thumbnails and a download.
- **qr** - live code with PNG/SVG download.
- **file** - a file card with a type icon, name, size, preview and download.

The tool still returns text/files as it does today; the renderer is a view over
the same result. A tool can opt into a richer structured result later without
changing the pipeline contract.

### 5.5 Tool page information architecture

Move from "marketing hero → workbench → extras" to "compact tool header →
workspace → help":

```
breadcrumb / category
H1 Tool name        [Local] [status]        [actions]
tool workspace (family layout)
─────────────────────────────────────────────────────
How it works · FAQ · related tools · recipes (below the fold)
```

Concretely: drop the engine badge and the archetype label from the visible
header; keep the privacy claim as one small badge and in the footer; move
"More with this tool", related tools and recipes below the workspace; make the
example a button inside the empty state instead of a permanent panel.

## 6. Per-tool recommendations

Every one of the 144 tools is listed below with its family, what the generic
workbench shows today, and the recommended experience. "Closest competitor UX"
is the nearest tool on Backbencher/Jellykit - a reference for the interaction
pattern, not a suggestion to copy their visual style.

### Paperwork

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Paper Stack** (`pdf-merge`) | Document workspace | PDF download + text receipt | Dropzone first; reorderable file cards with page counts and per-file page ranges; output name; one primary Merge action in the header; progress card with cancel; result card with a PDF preview and Download. | Backbencher Merge PDF; Jellykit Merge PDF |
| **Paper Split** (`pdf-split`) | Document workspace | Several PDF downloads + receipt | Page-range picker with a live page preview and selection; mode as segmented control (ranges / every page / every N); output list of files with per-file download and Download all. | Backbencher Split PDF; Jellykit Split PDF |
| **Paper Press** (`pdf-compress`) | Document workspace | PDF download + receipt | Single-file card with input size; level as segmented control; before/after size and saving % as the primary result; Download button. | Backbencher Compress PDF; Jellykit Compress PDF |
| **Page Order** (`pdf-organizer`) | Document workspace | PDF download + receipt | Page thumbnail grid with drag reorder and delete; page count; export action; result preview. | Backbencher Page Organizer; Jellykit Reorder Pages |
| **Ink Sign** (`pdf-sign`) | Document workspace | PDF download + receipt | Page preview with a placed signature; signature pad (draw or type); position as a 3×3 grid; size/color/style controls next to the preview; Download. | Backbencher Sign PDF; Jellykit PDF Studio |
| **Blackout** (`pdf-redact`) | Document workspace | PDF download + receipt | Page preview with search matches highlighted and boxes drawn; match count; pages field with validation; Download redacted. | Backbencher Redact PDF; Jellykit PDF Studio |
| **Paper Stamp** (`pdf-watermark`) | Document workspace | PDF download + receipt | Live page preview with the watermark rendered; angle/size/opacity sliders with values; color swatch + hex; Download. | Backbencher Add Watermark; Jellykit PDF Studio |
| **Page Numbers** (`pdf-page-numbers`) | Document workspace | PDF download + receipt | Live page preview; format tokens with a helper; position picker; start page/number; color swatch; Download. | Backbencher Add Page Numbers |
| **Photo to Paper** (`images-to-pdf`) | Document workspace | PDF download + receipt | Image thumbnail list with reorder; page size/orientation/fit controls; background color; Download PDF. | Backbencher Images to PDF; Jellykit Images to PDF |
| **Paper to Photo** (`pdf-to-images`) | Document workspace | PNG/JPEG files + receipt | Page thumbnail grid; format segmented; DPI/quality; per-page download and Download all (ZIP). | Backbencher PDF to Images; Jellykit PDF to Images |
| **Form Flatten** (`pdf-flatten`) | Document workspace | PDF download + receipt | Dropzone; toggles as switches; fields flattened count; Download. | Backbencher Flatten PDF Form |
| **Paper Compare** (`pdf-compare`) | Document workspace | PDF/PNG diff + receipt | Side-by-side page viewer with changed pages highlighted; summary chips (pages changed/added/removed); Download report. | Backbencher Compare PDFs |

### Snapshots

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Snapshot Resize** (`image-resize`) | Media studio | Image file + receipt | Preview with width/height inputs, lock-aspect toggle, percent mode; live output dimensions and size estimate; Download. | Backbencher Image Resizer; Jellykit Image Resizer |
| **Snapshot Convert** (`image-convert`) | Media studio | Image file + receipt | Preview; format segmented control; quality slider with value; estimated size; Download. | Backbencher Image Converter; Jellykit Image Converter |
| **Snapshot Squeeze** (`image-compress`) | Media studio | Image file + receipt | Before/after size and saving %; quality slider; preview; Download. | Backbencher Image Compressor; Jellykit Image Compressor |
| **Snapshot Crop** (`image-crop`) | Media studio | Image file + receipt | Canvas crop box with draggable handles and ratio presets; live output dimensions; Download. | Backbencher Image Cropper; Jellykit Image Cropper |
| **Snapshot Rotate** (`image-rotate`) | Media studio | Image file + receipt | Preview with rotate/flip controls; angle slider; Download. | Backbencher Image Rotator; Jellykit Image Rotator |
| **Snapshot Stamp** (`image-watermark`) | Media studio | Image file + receipt | Preview with the watermark placed; text/opacity/size/position controls beside it; Download. | Backbencher Image Watermark; Jellykit Image Watermark |
| **Snapshot Base64** (`image-to-base64`) | Text studio | Text receipt only | Image preview + data URI output in a code block with byte length; Copy and Download .txt. | Backbencher Image to Base64 |
| **Palette Pull** (`image-palette`) | Design studio | Text receipt only | Image preview with extracted swatches; each swatch copyable; CSS variables export. | Backbencher Palette from Image; Jellykit Image Palette |
| **Tiny Icon** (`favicon-generator`) | Media studio | PNG/ICO files + receipt | Live icon preview at 16/32/180/192/512; letter/shape/color controls; Download all (ZIP) and per-size. | Backbencher Favicon Generator; Jellykit Favicon Generator |
| **Background Lift** (`remove-background`) | Media studio | PNG + receipt | Checkerboard preview; tolerance slider; before/after toggle; Download PNG. | Backbencher Remove Background; Jellykit Remove Background |
| **Photo Frame** (`screenshot-studio`) | Media studio | Image file + receipt | Live framed preview; padding/radius sliders; background color; caption; shadow switch; Download. | Backbencher Screenshot Studio; Jellykit Screenshot Studio |
| **Snapshot Compare** (`image-compare`) | Media studio | PNG comparison + receipt | Before/after slider (draggable, keyboard accessible) or difference view; no download needed. | Backbencher Image Compare; Jellykit Image Compare |

### Sound & Motion

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Clip Trim** (`video-trim`) | Media studio | Video file + receipt | Video player with a timeline and trim handles; start/end readouts; export progress; Download. | Backbencher Trim Video |
| **Clip Convert** (`video-converter`) | Media studio | Video file + receipt | Video preview; format/quality/fps controls; progress with cancel; Download. | Backbencher Video Converter |
| **Sound Lift** (`extract-audio`) | Media studio | WAV file + receipt | Video preview with a waveform and a range selection; Download WAV. | Backbencher Extract Audio |
| **Sound Trim** (`audio-trimmer`) | Media studio | WAV file + receipt | Waveform with draggable trim region; audio player; Download. | Backbencher Audio Trimmer |
| **Sound Convert** (`audio-converter`) | Media studio | WAV file + receipt | Audio player; sample-rate segmented control; Download. | Backbencher Audio Converter |
| **Sound Level** (`normalize-audio`) | Media studio | WAV file + receipt | Before/after waveform overlay; peak meter; target slider; Download. | Backbencher Normalize Audio |
| **Clip to GIF** (`video-to-gif`) | Media studio | GIF file + receipt | Video preview with range and fps/width/loop controls; animated GIF preview; Download. | Backbencher Video to GIF; Jellykit GIF Maker |
| **GIF Frames** (`gif-frames`) | Media studio | PNG files + receipt | GIF preview; frame strip; max frames/fps; Download frames (ZIP). | Backbencher GIF Frame Extractor |
| **Voice Note** (`voice-recorder`) | Media studio | Audio file + receipt | Big record button with a live waveform and timer; pause/stop; playback; Download. No file input needed. | Backbencher Voice Recorder |
| **Waveform** (`audio-waveform`) | Media studio | PNG + receipt | Waveform preview with color/background/size controls; transparent switch; Download PNG. | Backbencher Waveform Viewer |
| **Silent Clip** (`mute-video`) | Media studio | Video file + receipt | Video preview with a muted badge; quality/fps; progress; Download. | Backbencher Remove Audio from Video |
| **Clip Resize** (`video-resize`) | Media studio | Video file + receipt | Video preview; width/height with aspect lock; quality/fps; progress; Download. | Backbencher Resize Video |

### Code & Data

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **JSON Tidy** (`json-format`) | Text studio | Text receipt | Split input/output; pretty/minify segmented; indent select; error line highlighted; stats (keys, depth, bytes saved); Copy, Download, swap. | Backbencher JSON Formatter; Jellykit JSON Formatter |
| **JSON to Sheet** (`json-to-csv`) | Text studio | Text receipt | Table preview of the CSV result with column headers; Copy and Download .csv. | Backbencher JSON to CSV; Jellykit JSON to CSV |
| **Sheet to JSON** (`csv-to-json`) | Text studio | Text receipt | Table preview plus a JSON output toggle; type inference switch; Copy and Download. | Backbencher CSV to JSON; Jellykit CSV to JSON |
| **Sheet Wash** (`csv-cleaner`) | Text studio | Text receipt | Cleaned table preview; summary of trimmed/deduped/dropped rows; Copy and Download. | Backbencher CSV Cleaner; Jellykit CSV Cleaner |
| **Pattern Test** (`regex-tester`) | Text studio | Text receipt | Pattern and flags fields with live match highlighting in the input; match count; capture group table; replacement preview. | Backbencher Regex Tester; Jellykit Regex Tester |
| **Text Diff** (`text-diff`) | Text studio | Text receipt | Two textareas; inline or side-by-side diff with line numbers; ignore-whitespace switch; change count. | Backbencher Text Diff; Jellykit Diff Checker |
| **Fingerprint** (`hash-generate`) | Text studio | Text receipt | Source segmented (text/file); algorithm select; hash output in mono with Copy; HMAC secret field when needed. | Backbencher Hash Generator; Jellykit Hash Generator |
| **Token Peek** (`jwt-decoder`) | Inspector | Text receipt | Header and claims as two JSON panels; expiry badge (valid/expired); signature verification result; Copy. | Backbencher JWT Decoder; Jellykit JWT Decoder |
| **Base64** (`base64`) | Text studio | Text receipt | Encode/decode segmented; URL-safe and data-URL toggles; byte count; swap, copy, download. | Backbencher Base64; Jellykit Base64 |
| **Link Code** (`url-encoder`) | Text studio | Text receipt | Component/full segmented; space-as-plus switch; encoded output with length; Copy. | Backbencher URL Encoder; Jellykit URL Encoder |
| **Link Decode** (`url-decoder`) | Text studio | Text receipt | Component/full segmented; plus-as-space switch; decoded output; query parameter table when the input is a URL. | Backbencher URL Decoder; Jellykit URL Decoder |
| **Query Polish** (`sql-formatter`) | Text studio | Text receipt | Code editor in/out with line numbers and highlighting; dialect select if added; Copy. | Backbencher SQL Formatter; Jellykit SQL Formatter |

### Words

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Word Tally** (`word-count`) | Calculator | Text receipt | Live stat dashboard: words, characters, sentences, paragraphs, reading time; no separate output pane. | Backbencher Word Counter; Jellykit Text Analyzer |
| **Case Shift** (`case-converter`) | Text studio | Text receipt | Input plus a case chip row; output in a code block; per-case previews on hover; Copy. | Backbencher Case Converter |
| **Find & Replace** (`find-replace`) | Text studio | Text receipt | Search/replace fields; highlighted matches in the input; match count; regex mode with flags; replaced output. | Backbencher Find & Replace |
| **Line Dedupe** (`remove-duplicate-lines`) | Text studio | Text receipt | Deduped output plus stats (kept/removed); trim and ignore-case switches. | Backbencher Remove Duplicate Lines |
| **Line Sort** (`sort-lines`) | Text studio | Text receipt | Sort order select, direction segmented, ignore-case switch; sorted output plus line count. | Backbencher Sort Lines |
| **Markdown Page** (`markdown-preview`) | Text studio | Text receipt | Split editor and rendered preview; sanitized markdown; no download needed. | Backbencher Markdown Preview; Jellykit Markdown Preview |
| **Markdown to Web** (`markdown-to-html`) | Text studio | Text receipt | Split markdown input and HTML output; Copy and Download .html. | Backbencher Markdown to HTML |
| **Slug Maker** (`slug-generator`) | Text studio | Text receipt | Input with a live slug preview; separator segmented (- or _); Copy. | Backbencher Slug Generator |
| **Reading Time** (`reading-time`) | Calculator | Text receipt | Two metric cards (reading and speaking time) plus word count; WPM fields; no raw output pane. | Backbencher Reading Time |
| **Study Cards** (`flashcards`) | Generator | Text receipt | Deck editor with card rows, add/remove, flip preview; export as text/CSV. | Backbencher (no direct match) |
| **Placeholder Text** (`lorem-ipsum`) | Generator | Text receipt | Paragraph/sentence controls; live preview; Regenerate, Copy, Download. | Backbencher Lorem Ipsum |
| **Text Cleaner** (`text-cleaner`) | Text studio | Text receipt | Cleanup toggles as chips; cleaned output; summary of what changed; Copy. | Backbencher Text Cleaner; Jellykit CSV Cleaner pattern |

### Studio

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Color Pick** (`color-tools`) | Design studio | Text receipt | Color studio: large swatch with hex; native picker + hex field + eyedropper; hue/saturation/lightness/alpha sliders; conversion table (HEX/RGB/HSL/HSV/OKLCH); tints and shades grids; Copy per value. | Backbencher Color Picker; Jellykit Color Picker |
| **Contrast Check** (`contrast-checker`) | Design studio | Text receipt | Two color inputs with swatches; large text sample rendered in the pair; ratio as a big badge; AA/AAA chips for normal, large text and UI; Swap colors. | Backbencher Contrast Checker; Jellykit Contrast Checker |
| **Palette Mix** (`palette-generator`) | Design studio | Text receipt | Harmony segmented control; swatch row with hex under each; click to copy; CSS and Tailwind export buttons. | Backbencher Palette Generator; Jellykit Palette Generator |
| **Gradient Sheet** (`gradient-generator`) | Design studio | Text receipt | Large live gradient preview; stop list with color inputs and positions; type/angle controls; CSS output with Copy. | Backbencher Gradient Generator; Jellykit Gradient Generator |
| **Shadow Sheet** (`css-shadow`) | Design studio | Text receipt | Live preview card; layer list (x/y/blur/spread/color/inset) with sliders; CSS output with Copy. | Backbencher Shadow Generator; Jellykit Shadow Generator |
| **Corner Rounder** (`border-radius`) | Design studio | Text receipt | Live box preview; per-corner number fields or a linked control; unit segmented; CSS output with Copy. | Backbencher Border Radius; Jellykit Border Radius |
| **Type Scale** (`type-scale`) | Design studio | Text receipt | Scale table rendered in the actual sizes; base/ratio/steps controls; CSS custom properties output. | Backbencher Type Scale; Jellykit Type Scale |
| **Pixel to Rem** (`px-to-rem`) | Converter | Text receipt | One input converted into px/rem/em/pt/% at once as a result grid; root and parent fields; Copy per row. | Backbencher px ⇄ rem Converter; Jellykit Spacing Calculator |
| **SVG Tidy** (`svg-optimizer`) | Text studio | Text receipt | SVG preview; before/after byte size and saving %; optimized code output; Copy and Download. | Backbencher SVG Optimizer; Jellykit SVG Optimizer |
| **SVG to PNG** (`svg-to-png`) | Media studio | PNG + receipt | SVG preview; width/height, background, transparent switch; PNG preview; Download. | Backbencher SVG to PNG; Jellykit SVG to PNG |
| **Pattern Sheet** (`css-pattern-generator`) | Design studio | Text receipt | Pattern gallery with the selected pattern large; size and two color inputs; CSS output with Copy. | Backbencher CSS Pattern Generator |
| **Color Blind Check** (`color-blindness-simulator`) | Design studio | Text receipt | Input color(s) plus a grid of simulated swatches for each deficiency; labels; Copy each hex. | Backbencher Color Blindness Simulator; Jellykit Color Blindness Simulator |

### Ledger

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Loan Ledger** (`loan-calculator`) | Calculator | Text receipt | Primary metric: monthly payment. Secondary: total interest, total paid, payoff date. Amortization chart + table. Extra payment shows interest saved. No Run button. | Backbencher Loan Calculator; Jellykit Compound Interest pattern |
| **Growth Ledger** (`compound-interest`) | Calculator | Text receipt | Primary: final balance. Secondary: contributed, interest earned. Growth chart plus year-by-year table. No Run button. | Backbencher Compound Interest |
| **Savings Goal** (`savings-goal`) | Calculator | Text receipt | Primary: required monthly saving. Secondary: interest earned, months to goal. Progress chart. | Backbencher Savings Goal Calculator |
| **Bill Split** (`tip-split`) | Calculator | Text receipt | Primary: per-person amount. Secondary: tip, tax, total. People as a stepper; a per-person breakdown list. | Backbencher Split Bill Calculator |
| **Pay Converter** (`salary-converter`) | Converter | Text receipt | Comparison grid: hourly, weekly, monthly, annual; the edited field is the source; Copy each. | Backbencher Salary Calculator |
| **Tax Add/Remove** (`vat-calculator`) | Calculator | Text receipt | Primary: tax amount. Secondary: net, gross. Add/remove segmented control. | Backbencher VAT Calculator |
| **Invoice Pad** (`invoice-generator`) | Document builder | PDF + receipt | Form on the left, live paper invoice preview on the right, Download PDF. Line items as editable rows, not a textarea. | Backbencher Invoice Generator; Jellykit Invoice Generator |
| **Quote Pad** (`quote-generator`) | Document builder | PDF + receipt | Form + live quote preview + Download PDF; line items as rows; validity date shown on the paper. | Backbencher Quote Generator; Jellykit Quote Generator |
| **Receipt Pad** (`receipt-generator`) | Document builder | PDF + receipt | Form + receipt preview + Download PDF; payment method as segmented control. | Backbencher Receipt Generator; Jellykit Receipt Generator |
| **Margin Sheet** (`profit-margin`) | Calculator | Text receipt | Primary: margin %. Secondary: markup, profit. A small cost/price bar. | Backbencher Profit Margin Calculator |
| **Return Sheet** (`roi-calculator`) | Calculator | Text receipt | Primary: ROI %. Secondary: profit, annualized return. Timeline hint. | Backbencher ROI Calculator |
| **Unit Price** (`unit-price`) | Calculator | Text receipt | Two product cards with price/size/unit; per-unit price for each; winner badge; comparison bars. | Backbencher Unit Price Comparison |

### Desk

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Zip Box** (`zip-create`) | Document workspace | ZIP file + receipt | File list with sizes; archive name and compression level; Create ZIP; Download. | Backbencher ZIP Creator; Jellykit ZIP Creator |
| **Zip Open** (`zip-tool`) | Document workspace | Extracted files + receipt | Archive tree with checkboxes and previews; extract selected; Download selected (ZIP). | Backbencher ZIP Extractor; Jellykit ZIP Extractor |
| **Batch Rename** (`batch-rename`) | Document workspace | ZIP file + receipt | File list with live before → after names; pattern token helper; start/padding; Download ZIP. | Backbencher Batch Rename; Jellykit Batch Rename |
| **Duplicate Hunt** (`duplicate-files`) | Inspector | Text receipt | Duplicate groups as cards with previews, hashes and sizes; space wasted summary; export the deduped set. | Backbencher Duplicate File Finder; Jellykit Duplicate File Finder |
| **File Match** (`file-compare`) | Inspector | Text receipt | Two-file dropzone; identical/different verdict; hashes; first differing offset; byte diff preview. | Backbencher File Compare; Jellykit File Compare |
| **File Peek** (`file-inspector`) | Inspector | Text receipt | Metadata report in sections (name, size, type, signature, hashes) plus a hex preview; Copy field. | Backbencher File Inspector; Jellykit File Inspector |
| **Type Sniff** (`file-type-detector`) | Inspector | Text receipt | Large detected-type badge with icon, MIME, extension and confidence; dropzone first. | Backbencher File Type Detector; Jellykit File Type Detector |
| **Archive Look** (`zip-browser`) | Inspector | Text receipt | Archive tree with folder counts and file previews; no extraction needed. | Backbencher Archive Browser; Jellykit Archive Browser |
| **Folder Map** (`folder-inspector`) | Inspector | Text receipt | File-type breakdown bars and a table (type, count, size); total summary. | Backbencher Folder Overview; Jellykit Folder Overview |
| **Checksum** (`file-hash`) | Inspector | Text receipt | Algorithm chips; hash rows with Copy; a compare field that shows match/mismatch against a pasted checksum. | Backbencher File Hash; Jellykit Hash Generator |
| **Hex Peek** (`hex-viewer`) | Inspector | Text receipt | Hex + ASCII grid with offset column; search highlighting; copy selection; bytes-per-row control. | Backbencher Hex Viewer; Jellykit Hex Viewer |
| **Batch Snapshot** (`batch-images`) | Media studio | ZIP + receipt | Image list with previews; one recipe (format, max width, quality) with estimated total size; Download ZIP. | Backbencher Batch Image Processor; Jellykit Batch Image Processor |

### Signal

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Password Forge** (`password-generator`) | Generator | Text receipt | Generated password as the hero (mono, large) with reveal/hide, regenerate and copy; strength meter with entropy; length slider; character-set switches; presets; exclude field. | Backbencher Password Generator |
| **Passphrase Forge** (`passphrase-generator`) | Generator | Text receipt | Passphrase hero with regenerate/copy; entropy; word count slider; separator input; capitalize switch. | Backbencher Passphrase Generator |
| **UUID Stamp** (`uuid-generator`) | Generator | Text receipt | List of generated UUIDs with copy per row; version segmented; count; Regenerate all. | Backbencher UUID Generator; Jellykit UUID Generator |
| **Text Lock** (`encrypt-text`) | Text studio | Text receipt | Textarea + passphrase with strength hint; Encrypt; result in a code block with Copy and Download .txt; a warning about losing the passphrase. | Backbencher Encrypt Text |
| **Text Unlock** (`decrypt-text`) | Text studio | Text receipt | Encrypted text + passphrase; Decrypt; plaintext result with Copy; clear error when the passphrase is wrong. | Backbencher Decrypt Text |
| **File Lock** (`encrypt-file`) | Document workspace | Encrypted file + receipt | Dropzone; passphrase with strength hint; Lock file; Download .enc. | Backbencher Encrypt File |
| **File Unlock** (`decrypt-file`) | Document workspace | Decrypted file + receipt | Dropzone for .enc; passphrase; Unlock; Download the original file; clear error for a wrong passphrase. | Backbencher Decrypt File |
| **EXIF Peek** (`exif-viewer`) | Inspector | Text receipt | Image preview plus a grouped metadata table (camera, exposure, GPS, dates); Copy all. | Backbencher EXIF Viewer; Jellykit Image Metadata |
| **EXIF Wipe** (`exif-remover`) | Media studio | Image file + receipt | Image preview; list of metadata to be removed; Download clean image. | Backbencher EXIF Remover; Jellykit Remove Metadata |
| **Token Inspect** (`jwt-inspect`) | Inspector | Text receipt | Decoded header/claims JSON panels; expiry badge with relative time; optional HMAC secret and verification result. | Backbencher Token Inspector; Jellykit JWT Decoder |
| **TOTP** (`totp-generator`) | Generator | Text receipt | Large grouped 6-digit code with a countdown ring; next code; secret input; Copy. Updates live. | Backbencher 2FA Code Generator |
| **Text Redact** (`text-redactor`) | Text studio | Text receipt | Input/output split with redacted spans highlighted; category switches; count per category; Copy. | Backbencher Text Redactor |

### Everyday

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Unit Sheet** (`unit-converter`) | Converter | Text receipt | Category chip row; value + from/to selects; primary converted result; a table of all other units in the category; swap. | Backbencher Unit Converter |
| **Clock Map** (`timezone-converter`) | Converter | Text receipt | Date/time inputs; zone rows with local time and offset; add/remove zones; a source-zone select. | Backbencher Time Zone Converter |
| **Base Shift** (`number-base-converter`) | Converter | Text receipt | Input + base; every base (binary/octal/decimal/hex/custom) as a result row with Copy. | Backbencher Number Base Converter |
| **Roman Sheet** (`roman-numeral-converter`) | Converter | Text receipt | Direction segmented; large result; a validity message; quick reference table. | Backbencher Roman Numeral Converter |
| **Fuel Sheet** (`fuel-economy-converter`) | Converter | Text receipt | All units as a result grid (US mpg, UK mpg, L/100km, km/L); optional trip cost card with distance and fuel price. | Backbencher Fuel Cost Calculator |
| **Type Sheet** (`typography-converter`) | Converter | Text receipt | All units as a result grid (px/rem/em/pt/%); root and parent fields; Copy per row. | Backbencher px ⇄ rem Converter; Jellykit Spacing Calculator |
| **Date Gap** (`date-difference`) | Converter | Text receipt | Primary duration (years/months/days) plus total days, weeks and business days; date pickers. | Backbencher Date Difference |
| **Age Sheet** (`age-calculator`) | Calculator | Text receipt | Age hero (years, months, days); next birthday countdown; total days/weeks/month table. | Backbencher Age Calculator |
| **Percent Sheet** (`percentage-calculator`) | Calculator | Text receipt | Mode tabs (of / what % / change / reverse); big result; the formula shown under it. | Backbencher Percentage Calculator |
| **Pick One** (`random-picker`) | Generator | Text receipt | Item list; animated pick; winner card; shuffle order toggle; history of picks. | Backbencher Random Picker |
| **QR Stamp** (`qr-generator`) | Generator | QR PNG/SVG + receipt | Live QR preview; mode tabs (text/URL/Wi-Fi); size/error-correction controls; Download PNG and SVG. | Backbencher QR Code Generator |
| **QR Read** (`qr-scanner`) | Inspector | Text receipt | Camera or image drop; decoded payload with Copy and Open; scan again. | Backbencher QR Scanner |

### Kitchen

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Recipe Multiplier** (`recipe-scaler`) | Calculator | Text receipt | Servings stepper; ingredient list scaled live with per-line before → after; Copy list. | Backbencher (nearest: Volume Converter) |
| **Pan Match** (`baking-pan-converter`) | Calculator | Text receipt | Pan diagram; equivalent pan sizes table; volume comparison. | Backbencher Volume Converter |
| **Cup to Gram** (`ingredient-converter`) | Converter | Text receipt | Ingredient select with density note; amount + unit; grams result; a common table. | Backbencher Volume Converter |
| **Coffee Ratio** (`coffee-ratio`) | Calculator | Text receipt | Ratio dial; coffee and water fields that update each other; a cup-size table. | Backbencher (no direct match) |
| **Starter Math** (`sourdough-hydration`) | Calculator | Text receipt | Hydration hero; composition breakdown (flour, water, starter, salt); dough weight. | Backbencher (no direct match) |
| **Dough Math** (`pizza-dough`) | Calculator | Text receipt | Ingredient list with grams per dough ball and total; hydration controls. | Backbencher (no direct match) |
| **Brine Math** (`brine-calculator`) | Calculator | Text receipt | Wet/dry segmented; salt and water metrics; a concentration bar. | Backbencher Percentage Calculator pattern |
| **Oven Shift** (`oven-temperature-converter`) | Converter | Text receipt | All scales at once (°C, °F, gas mark, fan); big primary value; a reference table. | Backbencher Temperature Converter |
| **Cook Timer** (`cooking-time`) | Calculator | Text receipt | Time range hero; a doneness hint; a Start timer action with countdown. | Backbencher Countdown Timer |
| **Serving Planner** (`serving-planner`) | Calculator | Text receipt | Guest count; shopping list grouped by dish; buffer slider. | Backbencher (no direct match) |
| **Grocery Scale** (`grocery-scaler`) | Calculator | Text receipt | Factor control; scaled shopping list with original → scaled; Copy. | Backbencher (no direct match) |
| **Butter Stick** (`butter-converter`) | Converter | Text receipt | All units at once (sticks, cups, grams, tbsp); sticks illustration. | Backbencher Volume Converter |

### Body

| Tool | Family | Today | Recommended | Closest competitor UX |
| --- | --- | --- | --- | --- |
| **Body Index** (`bmi-calculator`) | Calculator | Text receipt | BMI hero with a category band; healthy weight range; metric/imperial segmented control. | Backbencher BMI Calculator |
| **Daily Burn** (`tdee-calculator`) | Calculator | Text receipt | TDEE hero; BMR and activity multiplier; macro breakdown bars. | Backbencher Calorie Calculator |
| **Macro Split** (`macro-calculator`) | Calculator | Text receipt | Calorie split bars; grams per macro; a 100% validation warning. | Backbencher Tip Calculator pattern |
| **Body Fat** (`body-fat-calculator`) | Calculator | Text receipt | Body fat hero; fat and lean mass; a method note. | Backbencher BMI Calculator pattern |
| **Pace Sheet** (`pace-calculator`) | Calculator | Text receipt | Pace hero; speed; splits table per km/mi. | Backbencher Running Pace Calculator |
| **Lift Max** (`one-rep-max`) | Calculator | Text receipt | 1RM hero; a percentage table (50–100%) with reps per set. | Backbencher (no direct match) |
| **Sleep Cycles** (`sleep-calculator`) | Calculator | Text receipt | Bedtime/wake-time option list as cards; cycle count segmented; a pick-a-time list. | Backbencher (no direct match) |
| **Heart Zones** (`heart-rate-zones`) | Calculator | Text receipt | Zone table with ranges, names and descriptions; a max-HR input; resting HR. | Backbencher Age Calculator pattern |
| **Due Date** (`pregnancy-due-date`) | Calculator | Text receipt | Due date hero; trimester timeline; weeks pregnant today. | Backbencher (no direct match) |
| **Water Goal** (`water-intake`) | Calculator | Text receipt | Litres hero; glasses equivalent; activity climate controls. | Backbencher Calorie Calculator pattern |
| **Step Stride** (`step-stride`) | Calculator | Text receipt | Distance hero; steps and stride inputs; unit segmented control. | Backbencher Length Converter |
| **Waist Ratio** (`waist-to-height`) | Calculator | Text receipt | Ratio hero; risk band; a visual gauge. | Backbencher BMI Calculator pattern |

## 7. Priority order

1. **P0 - cross-cutting controls and outputs.** The `ColorField`, slider,
   segmented control, switch and number-with-unit; the output renderer
   registry; the dropzone-first empty state. This touches every tool and fixes
   the two things called out directly ("text output for everything", "color
   pickers look bad").
2. **P1 - live calculators and text tools.** Remove Run for the pure-computation
   tools (the bulk of the 61 calculator-archetype and 23 text-transform entries); render metrics, stats, tables and code.
   This is 84 tools and the largest perceived jump.
3. **P2 - media previews.** The 25 image/audio/video tools get preview +
   settings + before/after + download/copy.
4. **P3 - document workspaces and builders.** The 12 PDF tools, 12 Desk file
   tools, and the invoice/quote/receipt builders.
5. **P4 - shell polish.** Compact tool header, help content below the tool,
   related tools/recipes below the fold.

## 8. What to keep

- The privacy-first product promise and its proof surfaces.
- The local-only pipeline: no network, nothing uploaded.
- The 12-drawer identity and the warm brand mark.
- The accessibility work already in place (44 px targets, reduced motion,
  forced colors, labelled controls) - the redesign must keep it.
- The catalog as the single source of truth and the lazy tool chunks. Adding a
  `ui` descriptor to the catalog is consistent with that architecture.

## 9. Implementation log (first slice)

Shipped on 2026-12-05 after this research:

- **Per-tool presentation hints** in `apps/web/src/toolUi.ts`: a family, a list
  of output renderers and a live flag for all 144 tools, with catalog defaults
  for anything not listed.
- **Kit-based field controls** in `apps/web/src/ToolFields.ts`, built from
  `effect/ui/kit`: `Field`, `Input`, `NumberField` (steppers, bounds, unit),
  `Slider` (live value, unit, keyboard support), `Switch` (booleans) and
  `ToggleGroup` (segmented selects of 2-4 options). Colors are now a swatch
  plus an editable hex field instead of a bare native color input.
- **Structured result renderers** in `apps/web/src/ToolResultView.ts` and
  `apps/web/src/toolResult.ts`: metric, stats, table, code, diff, JSON and
  color blocks, plus artifact previews for images, audio, video and PDFs and a
  download card for anything else. The full text stays available as "Exact
  output", so no receipt is lost.
- **Live results** for 82 tools: a debounced (350 ms) subscription re-runs the
  tool as you type instead of waiting for Run. The Run button remains as a
  manual fallback.
- **Dropzone-first empty state** for file tools, with the accepted extensions,
  and the kit `Progress` component for running tools.
- **Component policy skill** at
  `.opencode/skills/effect-ui-components/SKILL.md`: use `effect/ui` headless
  components first, `https://ui-sdk.dev/` only when the kit has no suitable one.

Verified after the slice: typecheck of the changed files, 42 unit tests, the
production build and static audit, and 323 Playwright tests (91 text tools, 54
file tools, 2 live-update tests, and the catalog/workspace/Desk/Stacks/Recipes/
PWA suites).

Still open (P3-P4 in the priority list): the family layouts themselves
(document workspace with page thumbnails, media studio with before/after,
design studio previews, document builders), a clickable dropzone wired to the
file picker, per-tool custom controls, and the compact tool header that moves
the marketing content below the tool.
