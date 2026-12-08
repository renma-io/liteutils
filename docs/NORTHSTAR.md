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

### B. Recipes — chain tools and save the pipeline

A recipe is a saved chain of tools with mapped inputs and outputs:
`Screenshot → Resize → Compress → Watermark`, `CSV → Dedupe → JSON → Validate`,
`PDF → Redact → Flatten`. Recipes can be saved locally, rerun, duplicated, and
shared as a URL fragment. The chain is the product, not a hidden automation
feature.

### C. Stacks — batch mode

A stack is a queue of files plus one recipe. Drop 50 images, choose a resize and
compress recipe, review the per-file status, and download a ZIP. One bad file
does not kill the stack. Progress, cancel, retry, and error isolation are part
of the contract.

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

**144 tools. 12 drawers. 12 tools each.** Every entry has a public description,
a concrete example, and a short FAQ. The slug stays searchable; the display name
is the branded name.

### Paperwork

_The paper trail, minus the printer._

- **Paper Stack** (`pdf-merge`) — Combine several PDFs into one document, in the order you choose.
  - **Example:** `contract.pdf + appendix.pdf → merged.pdf`
  - **FAQ:** _Does it upload my PDFs?_ No. The merge happens in this tab.
- **Paper Split** (`pdf-split`) — Split by page range, every page, or every N pages.
  - **Example:** `report.pdf, pages 1-3 and 4-8 → two PDFs`
  - **FAQ:** _Can I split a scan?_ Yes. Scans are split by page, not by text.
- **Paper Press** (`pdf-compress`) — Shrink a PDF while keeping its text selectable.
  - **Example:** `12 MB scan → 3.8 MB`
  - **FAQ:** _Will compression blur the text?_ No. Images may soften; text stays sharp.
- **Page Order** (`pdf-organizer`) — Drag pages into a new order, delete extras, and export.
  - **Example:** `1, 3, 2, 4 → 1, 2, 3, 4`
  - **FAQ:** _Can I undo a reorder?_ Yes, until you export.
- **Ink Sign** (`pdf-sign`) — Draw or type a signature and place it on any page.
  - **Example:** `contract.pdf, page 4 → signed.pdf`
  - **FAQ:** _Is this a certificate signature?_ No. It is a visual signature, not a cryptographic one.
- **Blackout** (`pdf-redact`) — Permanently remove text instead of drawing a box over it.
  - **Example:** `invoice.pdf, search "account number" → redacted.pdf`
  - **FAQ:** _Is the hidden text really gone?_ Yes. The page is flattened after redaction.
- **Paper Stamp** (`pdf-watermark`) — Add text or a logo across every page.
  - **Example:** `DRAFT, diagonal, 20% opacity`
  - **FAQ:** _Can I remove a watermark later?_ Only from the original file; the export is permanent.
- **Page Numbers** (`pdf-page-numbers`) — Add page numbers with your format and position.
  - **Example:** `Page 1 of 12, bottom center`
  - **FAQ:** _Can I skip the cover?_ Yes. Set the start page.
- **Photo to Paper** (`images-to-pdf`) — Combine images into one PDF.
  - **Example:** `receipt-1.jpg + receipt-2.jpg → receipts.pdf`
  - **FAQ:** _Does it keep image quality?_ Yes. Pick the page size and fit.
- **Paper to Photo** (`pdf-to-images`) — Render pages to PNG or JPEG at any DPI.
  - **Example:** `deck.pdf → slide-01.png … slide-12.png`
  - **FAQ:** _What DPI should I use?_ 150 for screens, 300 for print.
- **Form Flatten** (`pdf-flatten`) — Turn filled form fields into fixed page content.
  - **Example:** `filled-form.pdf → flat.pdf`
  - **FAQ:** _Will the form still be editable?_ No. Flattening makes it read-only.
- **Paper Compare** (`pdf-compare`) — Compare two PDFs side by side or as a difference.
  - **Example:** `v1.pdf vs v2.pdf → page 3 changed`
  - **FAQ:** _Does it compare scans?_ Only pages with a text layer; image-only scans need OCR.

### Snapshots

_Pixels in, pixels out._

- **Snapshot Resize** (`image-resize`) — Resize by pixels or percentage with the aspect ratio locked.
  - **Example:** `4000×3000 → 1600×1200`
  - **FAQ:** _Will resizing sharpen a blurry photo?_ No. It only changes dimensions.
- **Snapshot Convert** (`image-convert`) — Convert between PNG, JPEG, WebP, and AVIF.
  - **Example:** `photo.png → photo.webp`
  - **FAQ:** _Which format is smallest?_ WebP or AVIF for photos; PNG for flat graphics.
- **Snapshot Squeeze** (`image-compress`) — Compress with a live quality preview.
  - **Example:** `2.4 MB JPEG → 480 KB at 75%`
  - **FAQ:** _Can I compress many images?_ Yes, with a Stack.
- **Snapshot Crop** (`image-crop`) — Crop to any aspect ratio, then export.
  - **Example:** `16:9 crop from a 4:3 photo`
  - **FAQ:** _Does it change the original?_ No. The export is a new file.
- **Snapshot Rotate** (`image-rotate`) — Rotate, flip, and straighten.
  - **Example:** `90° clockwise + flip horizontal`
  - **FAQ:** _Does rotation lose quality?_ Only if the format re-encodes; PNG stays lossless.
- **Snapshot Stamp** (`image-watermark`) — Stamp text or a logo across one image or many.
  - **Example:** `© Liteutils, bottom right, 40% opacity`
  - **FAQ:** _Can each image get a different watermark?_ Not in this version.
- **Snapshot Base64** (`image-to-base64`) — Encode an image as a Base64 data URI for HTML or CSS.
  - **Example:** `icon.png → data:image/png;base64,…`
  - **FAQ:** _When should I use a data URI?_ For small icons and prototypes; large images bloat the HTML.
- **Palette Pull** (`image-palette`) — Pull a CSS-ready palette from a photo.
  - **Example:** `beach.jpg → #0B3D5C, #E7D7B8, #F4A261`
  - **FAQ:** _Can I lock a color?_ Not yet. Copy the hex you want to keep.
- **Tiny Icon** (`favicon-generator`) — Generate favicon and PWA icons from a logo or letter.
  - **Example:** `logo.svg → favicon.ico + 192px + 512px`
  - **FAQ:** _Do I need a square source?_ Yes. Non-square art is padded.
- **Background Lift** (`remove-background`) — Make plain backgrounds transparent.
  - **Example:** `product-on-white.jpg → product.png`
  - **FAQ:** _Does it work on busy backgrounds?_ It is tuned for plain, high-contrast backgrounds.
- **Photo Frame** (`screenshot-studio`) — Frame screenshots with paper, shadows, and captions.
  - **Example:** `app.png → framed.png with 24px padding`
  - **FAQ:** _Can I use my own background?_ Yes. Drop an image or pick a paper color.
- **Snapshot Compare** (`image-compare`) — Compare two images with a slider or difference view.
  - **Example:** `before.png vs after.png → slider`
  - **FAQ:** _Does it align the images automatically?_ No. Both should be the same size.

### Sound & Motion

_Clips, tones, and time._

- **Clip Trim** (`video-trim`) — Cut a section out of a video.
  - **Example:** `00:12–00:38 → clip.mp4`
  - **FAQ:** _Is the trim lossless?_ It re-encodes in the browser; keep the original.
- **Clip Convert** (`video-converter`) — Re-encode a video to WebM or MP4.
  - **Example:** `screen.mov → screen.webm`
  - **FAQ:** _Why is conversion slow?_ Encoding is CPU-heavy and runs locally.
- **Sound Lift** (`extract-audio`) — Save a video's soundtrack as WAV.
  - **Example:** `interview.mp4 → interview.wav`
  - **FAQ:** _Can I trim while extracting?_ Yes. Set the start and end.
- **Sound Trim** (`audio-trimmer`) — Cut a section of audio and save it as WAV.
  - **Example:** `00:05–00:20 → voice.wav`
  - **FAQ:** _Does it keep the sample rate?_ Yes.
- **Sound Convert** (`audio-converter`) — Convert MP3, M4A, Ogg, FLAC, or video audio to WAV.
  - **Example:** `podcast.m4a → podcast.wav`
  - **FAQ:** _Can it export MP3?_ Browsers cannot encode MP3 reliably; WAV is the safe output.
- **Sound Level** (`normalize-audio`) — Raise the level so the loudest peak hits a target.
  - **Example:** `peak -12 dB → -1 dB`
  - **FAQ:** _Does normalization change the tone?_ No. It applies gain.
- **Clip to GIF** (`video-to-gif`) — Turn a short clip into an animated GIF.
  - **Example:** `3s meme.mp4 → meme.gif`
  - **FAQ:** _Why is the GIF large?_ GIF has a limited palette; shorten or resize.
- **GIF Frames** (`gif-frames`) — Split an animated GIF into individual frames.
  - **Example:** `loop.gif → frame-001.png …`
  - **FAQ:** _Can I rebuild the GIF?_ Yes, with Photo to Paper or a future GIF tool.
- **Voice Note** (`voice-recorder`) — Record from your microphone and save the audio.
  - **Example:** `60s memo → memo.webm`
  - **FAQ:** _Where is the recording stored?_ In memory until you download it.
- **Waveform** (`audio-waveform`) — Render a waveform image for any audio file.
  - **Example:** `track.mp3 → waveform.png`
  - **FAQ:** _Can I export a transparent waveform?_ Yes. PNG with alpha.
- **Silent Clip** (`mute-video`) — Make a silent copy of a video.
  - **Example:** `clip.mp4 → clip-muted.mp4`
  - **FAQ:** _Does it remove the audio track?_ Yes.
- **Clip Resize** (`video-resize`) — Scale a video down to any size.
  - **Example:** `1920×1080 → 1280×720`
  - **FAQ:** _Does resizing reduce file size?_ Usually. Bitrate and codec matter more.

### Code & Data

_Tidy the machine._

- **JSON Tidy** (`json-format`) — Beautify or minify JSON with your indentation.
  - **Example:** `{"a":1} → {\n  "a": 1\n}`
  - **FAQ:** _Does it validate as it formats?_ Yes. Invalid JSON shows the line and column.
- **JSON to Sheet** (`json-to-csv`) — Flatten JSON arrays into a spreadsheet.
  - **Example:** `[{"a":1,"b":2}] → a,b\n1,2`
  - **FAQ:** _What happens to nested objects?_ They become dot-path columns.
- **Sheet to JSON** (`csv-to-json`) — Turn CSV rows into an array of objects.
  - **Example:** `name,age\nAda,36 → [{"name":"Ada","age":"36"}]`
  - **FAQ:** _Can I infer numbers?_ Yes. Enable type inference in the options.
- **Sheet Wash** (`csv-cleaner`) — Trim, dedupe, rename, and split columns.
  - **Example:** `" Ada " → "Ada"`
  - **FAQ:** _Does it change my original file?_ No. Download the cleaned copy.
- **Pattern Test** (`regex-tester`) — Live matching, capture groups, and replace.
  - **Example:** `/\d{4}/g` on `2024-2026 → 2024, 2026`
  - **FAQ:** _Which regex flavor?_ JavaScript regular expressions.
- **Text Diff** (`text-diff`) — Compare two versions of text or code.
  - **Example:** `old.txt vs new.txt → line 4 changed`
  - **FAQ:** _Can I ignore whitespace?_ Yes. Turn on the whitespace option.
- **Fingerprint** (`hash-generate`) — SHA-1, SHA-256, SHA-384, SHA-512, and HMAC.
  - **Example:** `hello → 2cf24dba…`
  - **FAQ:** _Is hashing encryption?_ No. It is one-way.
- **Token Peek** (`jwt-decoder`) — Decode a JWT header and claims.
  - **Example:** `eyJhbGci… → {"alg":"HS256"}`
  - **FAQ:** _Does it verify the signature?_ It can verify HMAC when you supply the secret.
- **Base64** (`base64`) — Encode text or files as Base64 and data URLs.
  - **Example:** `hello → aGVsbG8=`
  - **FAQ:** _Is Base64 encryption?_ No. It is encoding, not secrecy.
- **Link Code** (`url-encoder`) — Percent-encode text and parse query strings.
  - **Example:** `a b&c → a%20b%26c`
  - **FAQ:** _Should I encode the whole URL?_ No. Encode values, not separators.
- **Link Decode** (`url-decoder`) — Decode percent-encoded URLs and parameters.
  - **Example:** `a%20b → a b`
  - **FAQ:** _Does a plus sign become a space?_ Yes, in query strings.
- **Query Polish** (`sql-formatter`) — Format SQL for many dialects.
  - **Example:** `select * from users where id=1 → formatted SQL`
  - **FAQ:** _Does it execute SQL?_ Never. It only formats text.

### Words

_Make the sentence behave._

- **Word Tally** (`word-count`) — Words, characters, sentences, and reading time.
  - **Example:** `Hello world. → 2 words, 12 characters`
  - **FAQ:** _Does it count emoji?_ Each emoji counts as one character cluster.
- **Case Shift** (`case-converter`) — UPPER, lower, Title, Sentence, and code cases.
  - **Example:** `hello world → Hello World`
  - **FAQ:** _Can I convert to camelCase?_ Yes, plus snake, kebab, and constant.
- **Find & Replace** (`find-replace`) — Replace text with plain or regex search.
  - **Example:** `cat → dog`
  - **FAQ:** _Can I use capture groups?_ Yes, in regex mode.
- **Line Dedupe** (`remove-duplicate-lines`) — Keep the first of every repeated line.
  - **Example:** `a\na\nb → a\nb`
  - **FAQ:** _Is the order preserved?_ Yes.
- **Line Sort** (`sort-lines`) — Alphabetical, natural, or by length.
  - **Example:** `b\na\nc → a\nb\nc`
  - **FAQ:** _Can I sort case-insensitively?_ Yes.
- **Markdown Page** (`markdown-preview`) — Render Markdown full-width with a sanitized preview.
  - **Example:** `# Title → rendered heading`
  - **FAQ:** _Is the HTML sanitized?_ Yes.
- **Markdown to Web** (`markdown-to-html`) — Convert Markdown to clean HTML.
  - **Example:** `**bold** → <strong>bold</strong>`
  - **FAQ:** _Does it keep tables?_ Yes. GitHub-style tables are supported.
- **Slug Maker** (`slug-generator`) — Turn titles into clean URL slugs.
  - **Example:** `Hello, World! → hello-world`
  - **FAQ:** _Does it handle accents?_ Yes. They are transliterated.
- **Reading Time** (`reading-time`) — Estimate reading and speaking time.
  - **Example:** `500 words → 2 min read`
  - **FAQ:** _What reading speed is used?_ 200 words per minute, adjustable.
- **Study Cards** (`flashcards`) — Make a simple deck of question-and-answer cards.
  - **Example:** `capital of France? | Paris → card 1`
  - **FAQ:** _Does it save my deck?_ Only in the tab until you export or clear it.
- **Placeholder Text** (`lorem-ipsum`) — Placeholder paragraphs, sentences, or words.
  - **Example:** `3 paragraphs → 3 blocks of filler text`
  - **FAQ:** _Is it real Latin?_ It is classic filler text, not a translation.
- **Text Cleaner** (`text-cleaner`) — Trim, dedupe, sort, and clean messy text.
  - **Example:** `"  a  "\n"a" → "a"`
  - **FAQ:** _Can I remove smart quotes?_ Yes. Turn on punctuation cleanup.

### Studio

_Color, type, and the page._

- **Color Pick** (`color-tools`) — Pick and convert HEX, RGB, HSL, HSV, and OKLCH.
  - **Example:** `#F4A261 → rgb(244,162,97)`
  - **FAQ:** _Can I pick from an image?_ Yes. Drop an image and sample it.
- **Contrast Check** (`contrast-checker`) — WCAG contrast for text and UI.
  - **Example:** `#111 on #F4F0E8 → 16.1:1`
  - **FAQ:** _Does it check APCA?_ Not yet. WCAG 2.1 is included.
- **Palette Mix** (`palette-generator`) — Harmonies, shades, tints, and scales.
  - **Example:** `#F4A261 → complementary + 5 shades`
  - **FAQ:** _Can I export CSS variables?_ Yes.
- **Gradient Sheet** (`gradient-generator`) — Linear, radial, and conic CSS gradients.
  - **Example:** `linear-gradient(135deg, #F4A261, #E76F51)`
  - **FAQ:** _Can I copy the CSS?_ Yes, in one click.
- **Shadow Sheet** (`css-shadow`) — Layered CSS box-shadows with a live preview.
  - **Example:** `0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18)`
  - **FAQ:** _Does it support inset shadows?_ Yes.
- **Corner Rounder** (`border-radius`) — Per-corner border-radius CSS.
  - **Example:** `12px 4px 12px 4px`
  - **FAQ:** _Can I make a blob?_ Yes. Use the organic mode.
- **Type Scale** (`type-scale`) — A modular typographic scale as CSS.
  - **Example:** `1.25 ratio → 12, 15, 19, 24…`
  - **FAQ:** _Can I use a custom base?_ Yes.
- **Pixel to Rem** (`px-to-rem`) — Convert px, rem, and em for any root size.
  - **Example:** `16px, root 16 → 1rem`
  - **FAQ:** _Does it handle nested em?_ It uses the parent size you provide.
- **SVG Tidy** (`svg-optimizer`) — Minify SVG and strip editor metadata.
  - **Example:** `icon.svg 8 KB → 2.1 KB`
  - **FAQ:** _Will it break animations?_ It preserves animation elements.
- **SVG to PNG** (`svg-to-png`) — Rasterize SVG at any size.
  - **Example:** `logo.svg → logo@2x.png`
  - **FAQ:** _Does it keep transparency?_ Yes.
- **Pattern Sheet** (`css-pattern-generator`) — Copyable CSS background patterns.
  - **Example:** `dots, 12px, #111 on #F4F0E8`
  - **FAQ:** _Are the patterns pure CSS?_ Yes. No images.
- **Color Blind Check** (`color-blindness-simulator`) — Preview palettes under common color-vision deficiencies.
  - **Example:** `#E76F51 / #2A9D8F → deuteranopia preview`
  - **FAQ:** _Which types are included?_ Protanopia, deuteranopia, tritanopia, and achromatopsia.

### Ledger

_Money on one line._

- **Loan Ledger** (`loan-calculator`) — Monthly payment, total interest, and amortization for a fixed-rate loan.
  - **Example:** `300,000 at 6% for 30y → 1,798.65/mo`
  - **FAQ:** _Can I add extra payments?_ Yes, and see the payoff month.
- **Growth Ledger** (`compound-interest`) — Future value with compounding and contributions.
  - **Example:** `10,000 at 5% for 10y → 16,288.95`
  - **FAQ:** _Can I change the compounding frequency?_ Yes, annual to daily.
- **Savings Goal** (`savings-goal`) — How much to save each month to hit a target.
  - **Example:** `10,000 target, 1,000 saved, 4%, 5y → 132.42/mo`
  - **FAQ:** _Does it include interest?_ Yes.
- **Bill Split** (`tip-split`) — Tip, total, and fair per-person amounts.
  - **Example:** `120 bill, 18% tip, 4 people → 35.40 each`
  - **FAQ:** _Does it handle uneven splits?_ Not yet. It splits evenly.
- **Pay Converter** (`salary-converter`) — Hourly, weekly, monthly, and annual pay.
  - **Example:** `30/hour, 40h, 52w → 62,400/year`
  - **FAQ:** _Does it include unpaid leave?_ Add your actual weeks.
- **Tax Add/Remove** (`vat-calculator`) — Add or remove VAT, GST, or sales tax.
  - **Example:** `100 + 20% → 120`
  - **FAQ:** _Can I work backwards from a gross price?_ Yes. Choose inclusive.
- **Invoice Pad** (`invoice-generator`) — Line-item invoices with tax and discounts.
  - **Example:** `3 items, 20% VAT → invoice.pdf`
  - **FAQ:** _Does it store my client data?_ Only in this tab until you clear it.
- **Quote Pad** (`quote-generator`) — Price quotes with validity dates.
  - **Example:** `Quote #104, valid 30 days`
  - **FAQ:** _Can I convert a quote to an invoice?_ Not yet. Export and duplicate.
- **Receipt Pad** (`receipt-generator`) — Payment receipts as printable PDFs.
  - **Example:** `Paid 250 on 2026-12-04 → receipt.pdf`
  - **FAQ:** _Can I add a logo?_ Yes.
- **Margin Sheet** (`profit-margin`) — Margin, markup, and profit from cost and price.
  - **Example:** `cost 60, price 100 → 40% margin`
  - **FAQ:** _What is the difference between margin and markup?_ Margin is profit/revenue; markup is profit/cost.
- **Return Sheet** (`roi-calculator`) — Return on investment, with annualized return.
  - **Example:** `invest 1,000, return 1,500 in 3y → 14.5%/yr`
  - **FAQ:** _Does it account for inflation?_ No. Use real values if you need that.
- **Unit Price** (`unit-price`) — Which pack is better value per gram, milliliter, or piece.
  - **Example:** `500g for 4.00 vs 750g for 5.40 → 0.80 vs 0.72`
  - **FAQ:** _Can I compare different units?_ Only compatible units.

### Desk

_Files, folders, and archives._

- **Zip Box** (`zip-create`) — Bundle files and folders into a ZIP.
  - **Example:** `20 files → archive.zip`
  - **FAQ:** _Is the ZIP compressed?_ It uses standard deflate where possible.
- **Zip Open** (`zip-tool`) — Browse a ZIP and extract selected files.
  - **Example:** `archive.zip → pick 3 files`
  - **FAQ:** _Can I preview files first?_ Yes, for text and images.
- **Batch Rename** (`batch-rename`) — Rename many files with patterns, then download a ZIP.
  - **Example:** `IMG_001.jpg → trip-001.jpg`
  - **FAQ:** _Can I use photo dates?_ Not yet.
- **Duplicate Hunt** (`duplicate-files`) — Find identical files by content hash.
  - **Example:** `2,000 photos → 38 duplicates`
  - **FAQ:** _Does it compare names?_ No. Content hash only.
- **File Match** (`file-compare`) — Check whether two files are byte-for-byte identical.
  - **Example:** `a.pdf vs b.pdf → identical`
  - **FAQ:** _Can it compare large files?_ It streams the hash.
- **File Peek** (`file-inspector`) — Type, signature, metadata, and hex for any file.
  - **Example:** `unknown.bin → PNG, 2.4 MB`
  - **FAQ:** _Does it trust the extension?_ No. It reads the magic bytes.
- **Type Sniff** (`file-type-detector`) — Identify a file by its contents, not its name.
  - **Example:** `no-extension → ZIP archive`
  - **FAQ:** _How many formats?_ Common images, documents, archives, audio, and video.
- **Archive Look** (`zip-browser`) — Look inside ZIP files without extracting them.
  - **Example:** `assets.zip → folder tree`
  - **FAQ:** _Can I open nested ZIPs?_ Yes, one level at a time.
- **Folder Map** (`folder-inspector`) — Count files by type across a dropped folder.
  - **Example:** `project/ → 42 images, 8 PDFs, 3 videos`
  - **FAQ:** _Does it upload the folder?_ No. The browser reads it locally.
- **Checksum** (`file-hash`) — SHA-256, SHA-384, SHA-512, and SHA-1 of any file.
  - **Example:** `installer.dmg → SHA-256 9f2c…`
  - **FAQ:** _Can I verify a download?_ Yes. Paste the published checksum.
- **Hex Peek** (`hex-viewer`) — Raw bytes in hex and ASCII, with search.
  - **Example:** `file.bin → 89 50 4E 47 …`
  - **FAQ:** _Can I edit bytes?_ Not yet. This is a read-only inspector.
- **Batch Snapshot** (`batch-images`) — Resize, convert, and compress many images into a ZIP.
  - **Example:** `50 PNGs → WebP 80% → images.zip`
  - **FAQ:** _Can I set a different size per image?_ Not yet. One recipe per stack.

### Signal

_Keep the private things private._

- **Password Forge** (`password-generator`) — Strong random passwords with an entropy estimate.
  - **Example:** `20 chars, symbols → 118 bits`
  - **FAQ:** _Are passwords generated locally?_ Yes. Nothing is sent.
- **Passphrase Forge** (`passphrase-generator`) — Memorable multi-word passphrases.
  - **Example:** `4 words → correct-horse-battery-staple`
  - **FAQ:** _How many words should I use?_ Four to six for most accounts.
- **UUID Stamp** (`uuid-generator`) — UUID v4 and time-ordered v7.
  - **Example:** `v4 → 550e8400-e29b-41d4-a716-446655440000`
  - **FAQ:** _Which version should I use?_ v7 for sortable IDs, v4 for random.
- **Text Lock** (`encrypt-text`) — Password-protected text as Base64.
  - **Example:** `secret + passphrase → enc1:…`
  - **FAQ:** _Which cipher?_ AES-256-GCM with a key derived from your passphrase.
- **Text Unlock** (`decrypt-text`) — Read a message encrypted with Text Lock.
  - **Example:** `enc1:… + passphrase → secret`
  - **FAQ:** _Can I recover a lost passphrase?_ No. There is no server-side key.
- **File Lock** (`encrypt-file`) — Lock any file with a password.
  - **Example:** `report.pdf → report.pdf.enc`
  - **FAQ:** _Is the file uploaded?_ No. Encryption happens in the browser.
- **File Unlock** (`decrypt-file`) — Open a `.enc` file made with File Lock.
  - **Example:** `report.pdf.enc → report.pdf`
  - **FAQ:** _Can I decrypt on another device?_ Yes, with the same passphrase.
- **EXIF Peek** (`exif-viewer`) — See exactly what your photos reveal.
  - **Example:** `IMG_0421.jpg → camera, GPS, timestamp`
  - **FAQ:** _Does it upload the photo?_ No.
- **EXIF Wipe** (`exif-remover`) — Remove location and camera metadata.
  - **Example:** `IMG_0421.jpg → clean.jpg`
  - **FAQ:** _Does it re-encode the image?_ No. Metadata is stripped from the container.
- **Token Inspect** (`jwt-inspect`) — Check JWT claims and expiry before using a token.
  - **Example:** `exp 1735689600 → expired`
  - **FAQ:** _Does it verify signatures?_ It can verify HMAC with a secret.
- **TOTP** (`totp-generator`) — Live authenticator codes from a secret or otpauth link.
  - **Example:** `otpauth://… → 492 183`
  - **FAQ:** _Are codes generated offline?_ Yes. The clock is your device clock.
- **Text Redact** (`text-redactor`) — Black out emails, phone numbers, cards, and names.
  - **Example:** `ada@example.com → [email]`
  - **FAQ:** _Can I restore the redaction?_ No. Keep the original.

### Everyday

_The small things that save a tab._

- **Unit Sheet** (`unit-converter`) — Length, mass, temperature, area, volume, speed, pressure, energy, power, and data.
  - **Example:** `1 kg → 2.204623 lb`
  - **FAQ:** _Does it support cooking units?_ Yes. The Kitchen tools use the same table.
- **Clock Map** (`timezone-converter`) — Compare one instant across time zones.
  - **Example:** `15:00 UTC → 10:00 New York, 16:00 Berlin`
  - **FAQ:** _Does it handle daylight saving?_ Yes, through the IANA database.
- **Base Shift** (`number-base-converter`) — Binary, octal, decimal, hex, and any base from 2 to 36.
  - **Example:** `255 → ff`
  - **FAQ:** _Does it handle large integers?_ Yes, with BigInt.
- **Roman Sheet** (`roman-numeral-converter`) — Numbers to Roman numerals and back.
  - **Example:** `2026 → MMXXVI`
  - **FAQ:** _What is the range?_ 1–3999.
- **Fuel Sheet** (`fuel-economy-converter`) — US mpg, UK mpg, L/100 km, and km/L.
  - **Example:** `30 US mpg → 7.84 L/100km`
  - **FAQ:** _Can I estimate trip cost?_ Add a fuel price.
- **Type Sheet** (`typography-converter`) — px, rem, em, pt, and percent.
  - **Example:** `16px, root 16 → 1rem`
  - **FAQ:** _Does it handle a custom root?_ Yes.
- **Date Gap** (`date-difference`) — Days, weeks, and business days between dates.
  - **Example:** `2026-01-01 → 2026-02-01 = 31 days`
  - **FAQ:** _Can I skip weekends?_ Yes. Use business days.
- **Age Sheet** (`age-calculator`) — Exact age in years, months, and days.
  - **Example:** `born 1990-04-12 → 36y 7m 22d`
  - **FAQ:** _Does it handle leap days?_ Yes.
- **Percent Sheet** (`percentage-calculator`) — Percent of, what percent, change, and difference.
  - **Example:** `20% of 250 → 50`
  - **FAQ:** _Can I calculate a reverse percentage?_ Yes.
- **Pick One** (`random-picker`) — Pick winners or shuffle a list fairly.
  - **Example:** `Alice, Bob, Cara → Bob`
  - **FAQ:** _Is it cryptographically random?_ It uses the browser's secure random source.
- **QR Stamp** (`qr-generator`) — Links, text, Wi-Fi, and contacts as QR codes.
  - **Example:** `https://liteutils.site → QR`
  - **FAQ:** _Can I download SVG?_ Yes, for crisp print.
- **QR Read** (`qr-scanner`) — Read QR codes from images or your camera.
  - **Example:** `screenshot.png → https://…`
  - **FAQ:** _Does the camera feed leave my device?_ No.

### Kitchen

_Cooking math for real kitchens._

- **Recipe Multiplier** (`recipe-scaler`) — Scale ingredient quantities by servings.
  - **Example:** `4 → 6 servings; 200g flour → 300g`
  - **FAQ:** _Does it convert units?_ It keeps the unit and scales the number.
- **Pan Match** (`baking-pan-converter`) — Find an equivalent pan by area and depth.
  - **Example:** `20cm round → 17.7cm square`
  - **FAQ:** _Does it keep the depth?_ It matches volume when depths differ.
- **Cup to Gram** (`ingredient-converter`) — Convert cups, tablespoons, and milliliters to grams.
  - **Example:** `1 cup flour → 127.2g`
  - **FAQ:** _Why do densities vary?_ Brand, grind, and packing change the weight.
- **Coffee Ratio** (`coffee-ratio`) — Dial in coffee and water by brew ratio.
  - **Example:** `18g coffee, 1:16 → 288g water`
  - **FAQ:** _What ratio for pour-over?_ Start at 1:16.
- **Starter Math** (`sourdough-hydration`) — Hydration including starter, plus salt and dough weight.
  - **Example:** `500g flour, 75%, 100g starter → 77.27%`
  - **FAQ:** _Does starter count as flour and water?_ Yes.
- **Dough Math** (`pizza-dough`) — Flour, water, salt, and yeast for dough balls.
  - **Example:** `4 × 250g, 65% → 595.2g flour`
  - **FAQ:** _What hydration for Neapolitan?_ Start at 60–65%.
- **Brine Math** (`brine-calculator`) — Salt percentage for wet or dry brines.
  - **Example:** `1L water, 5% → 50g salt`
  - **FAQ:** _Should I use weight or volume?_ Weight is more accurate.
- **Oven Shift** (`oven-temperature-converter`) — Celsius, Fahrenheit, gas mark, and fan.
  - **Example:** `180°C → 356°F → gas 4`
  - **FAQ:** _Does it adjust for fan ovens?_ Yes. Subtract 20°C.
- **Cook Timer** (`cooking-time`) — Time per weight for common roasts and grains.
  - **Example:** `1.5kg chicken at 200°C → 75–90 min`
  - **FAQ:** _Is this food-safe?_ Use a thermometer. Times are guidance only.
- **Serving Planner** (`serving-planner`) — Scale a menu for a guest count.
  - **Example:** `12 guests, 2 sides → shopping list`
  - **FAQ:** _Does it account for leftovers?_ Add a buffer percentage.
- **Grocery Scale** (`grocery-scaler`) — Scale a shopping list with the recipe.
  - **Example:** `2x recipe → 2x ingredients`
  - **FAQ:** _Can I round to pack sizes?_ Not yet.
- **Butter Stick** (`butter-converter`) — Sticks, cups, grams, and tablespoons.
  - **Example:** `1 stick → 113g → 8 tbsp`
  - **FAQ:** _Is this US butter?_ Yes. Australian sticks differ.

### Body

_Numbers for the meat suit._

- **Body Index** (`bmi-calculator`) — BMI and a healthy weight range from height and weight.
  - **Example:** `175cm, 70kg → 22.9`
  - **FAQ:** _Does BMI measure body fat?_ No. It is a screening estimate.
- **Daily Burn** (`tdee-calculator`) — BMR and daily calories with activity level.
  - **Example:** `male, 80kg, 180cm, 30, moderate → 2,759`
  - **FAQ:** _Which formula?_ Mifflin-St Jeor.
- **Macro Split** (`macro-calculator`) — Calories and a percentage split into grams.
  - **Example:** `2,200 kcal, 30/40/30 → 165g / 220g / 73g`
  - **FAQ:** _Do macros need to hit 100%?_ Yes.
- **Body Fat** (`body-fat-calculator`) — Navy tape estimate with fat and lean mass.
  - **Example:** `male, 180cm, waist 85, neck 38 → 18.2%`
  - **FAQ:** _Is it as accurate as DEXA?_ No. It is a field estimate.
- **Pace Sheet** (`pace-calculator`) — Pace, speed, and splits.
  - **Example:** `10km in 50:00 → 5:00/km`
  - **FAQ:** _Can I use miles?_ Yes.
- **Lift Max** (`one-rep-max`) — Estimate 1RM from a set.
  - **Example:** `100kg × 5 → 115.5kg average`
  - **FAQ:** _Which formula?_ Epley, Brzycki, and Lombardi averaged.
- **Sleep Cycles** (`sleep-calculator`) — Bedtimes and wake times around 90-minute cycles.
  - **Example:** `wake 07:00, 6 cycles → 21:45`
  - **FAQ:** _Are cycles always 90 minutes?_ No. It is an average.
- **Heart Zones** (`heart-rate-zones`) — Training zones from age or max heart rate.
  - **Example:** `max 190 → zone 2 114–133`
  - **FAQ:** _Which method?_ Karvonen with resting heart rate.
- **Due Date** (`pregnancy-due-date`) — Estimate a due date from LMP or conception.
  - **Example:** `LMP 2026-01-01 → 2026-10-08`
  - **FAQ:** _Is this medical advice?_ No. Confirm with a clinician.
- **Water Goal** (`water-intake`) — Daily water estimate from weight and activity.
  - **Example:** `70kg, 60 min exercise → 2.8L`
  - **FAQ:** _Does food count?_ No. This is a fluid estimate.
- **Step Stride** (`step-stride`) — Steps to distance from stride length.
  - **Example:** `10,000 steps, 0.75m → 7.5km`
  - **FAQ:** _How do I measure stride?_ Walk 10 steps and divide by 10.
- **Waist Ratio** (`waist-to-height`) — Waist-to-height ratio and risk bands.
  - **Example:** `80cm waist, 175cm height → 0.46`
  - **FAQ:** _What is a healthy ratio?_ Below 0.5 is the common screening target.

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
