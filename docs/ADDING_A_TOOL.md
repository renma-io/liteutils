# Adding a tool

The shell is catalog-driven. Adding a tool means editing the Northstar entry,
the drawer's form config, and the drawer's implementation chunk. There is no
route file, sitemap entry, or card list to edit by hand.

The room is full at **12 drawers × 12 tools = 144**. A new tool normally
replaces an existing Northstar entry; adding a thirteenth tool to a drawer
requires a product decision first because the generator rejects the shape.

## 1. Write the public entry in `docs/NORTHSTAR.md`

The generator parses the catalog section with this exact shape:

```md
- **PNG to WebP** (`png-to-webp`) — Convert PNG images to WebP with a quality slider.
  - **Example:** `A 1600 × 900 screenshot → 184 KB WebP`
  - **FAQ:** _Does this upload my image?_ No. The conversion runs in this tab.
```

- **Name and slug** become the page title and canonical URL.
- **Description** is the one-sentence promise used in cards and metadata.
- **Example** must describe a concrete run, not a slogan.
- **FAQ** must answer a real privacy, format, or workflow question.

No "coming soon" copy is allowed. The catalog test rejects placeholder language
and empty metadata.

## 2. Add the form config in `scripts/catalog-data/<drawer>.mjs`

Each drawer file maps slugs to the fields, example input, sample kind, and
search hints for that drawer. Use the helpers in `_helpers.mjs`:

```js
import { numberField, options, selectField, textField } from "./_helpers.mjs"

export default {
  "png-to-webp": {
    inputMode: "files",
    acceptMimes: ["image/png"],
    acceptExtensions: [".png"],
    sample: "image",
    fields: [
      selectField(
        "quality",
        "Quality",
        "82",
        options(["92", "Maximum"], ["82", "Balanced"], ["62", "Small file"]),
      ),
      numberField("maxWidth", "Maximum width", 1600, { min: 16, max: 8192, step: 1, unit: "px" }),
    ],
    exampleInput: {
      quality: "82",
      maxWidth: "1600",
    },
    keywords: ["png", "webp", "convert", "compress", "image"],
  },
}
```

Fields are rendered by the generic workbench. Every value is stored as a string
and decoded by the implementation with `optionString`, `optionNumber`, and
`optionBoolean`.

| Field helper    | Control  | Notes                              |
| --------------- | -------- | ---------------------------------- |
| `textField`     | text     | Optional placeholder and hint      |
| `textareaField` | textarea | Multi-line values                  |
| `numberField`   | number   | `min`, `max`, `step`, `unit`       |
| `selectField`   | select   | `options()` pairs of value + label |
| `checkboxField` | checkbox | Stored as `"true"` / `"false"`     |
| `colorField`    | color    | `#rrggbb`                          |
| `rangeField`    | range    | `min`, `max`, `step`               |

`exampleInput` seeds both the “Use this example” action and the documented
sample. For text tools, include a realistic `text` value. For file tools, choose
a `sample` kind the browser can synthesize:

| `sample`    | Fixture                                      |
| ----------- | -------------------------------------------- |
| `pdf`       | Three-page PDF                               |
| `image`     | 640 × 420 PNG                                |
| `audio`     | Two-second WAV                               |
| `video`     | Two-second WebM                              |
| `zip`       | Small nested archive                         |
| `text`      | Two-line plain text                          |
| `csv`       | Small people table                           |
| `json`      | Small nested JSON array                      |
| `encrypted` | File Lock `.enc` sealed with `paper lantern` |
| `qr`        | 480 px QR code for the scanner self-test     |

A new sample kind needs a case in `apps/web/src/samples.ts` and an entry in
`TOOL_SAMPLE_KINDS` in `packages/domain/src/tool.ts`.

Drawer defaults (engine, archetype, input mode, MIME list) come from
`CATEGORY_META` in `scripts/generate-catalog.mjs`. Override only what differs.
`relatedSlugs` and `seoTitle` / `seoDescription` are optional; the generator
derives sensible values when they are absent.

## 3. Implement the tool in `packages/tools-catalog/src/impl/<drawer>.ts`

Most tools are a single call with `defineTool`, `defineTextTool`, or
`defineGeneratorTool`:

```ts
const pngToWebp = defineTool(
  "png-to-webp",
  async (input) => {
    const file = requireFile(input)
    const quality = optionNumber(input, "quality", 82) / 100
    const bitmap = await createImageBitmap(file)
    const width = Math.min(bitmap.width, optionNumber(input, "maxWidth", 1600))
    const height = Math.round((bitmap.height / bitmap.width) * width)
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext("2d")
    if (context === null) fail("Canvas 2D is unavailable in this browser.")
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await canvas.convertToBlob({ type: "image/webp", quality })
    return {
      files: [new File([blob], file.name.replace(/\.png$/i, ".webp"), { type: "image/webp" })],
      text: `Converted ${file.name} → ${width} × ${height} WebP`,
    }
  },
  "Converted",
)
```

Register it in the chunk's `toolModules` map:

```ts
export const toolModules: Readonly<Record<string, ToolModule>> = {
  // ...
  "png-to-webp": pngToWebp,
}
```

Every result must include a `text` receipt, even when it also returns files. The
workbench shows that text inline and the copy button uses it. Use `fail()` for
readable input errors; `defineTool` maps thrown errors to a typed
`ToolExecutionError`. Heavy work should move to `packages/engines/*` and a
worker when it would block the tab, but all 144 shipped tools currently run on
the main thread behind the generic workbench.

## 4. Regenerate and verify

`catalog.json` is committed and build inputs are not regenerated automatically
from Northstar, so run the catalog generator explicitly:

```bash
node scripts/generate-catalog.mjs
pnpm check
pnpm build
pnpm e2e e2e/catalog.spec.ts e2e/tools.spec.ts e2e/file-tools.spec.ts
```

The generator fails if:

- the Northstar catalog section is missing or does not have 12 drawers;
- a drawer does not have exactly 12 tools;
- the total is not 144.

`pnpm build` regenerates the sitemap for 161 paths, prerenders every route,
finalizes clean URLs, and audits page count, chunk budgets, and client imports.

The catalog contract tests automatically check the new entry for unique slug,
complete description/example/FAQ/SEO metadata, a lazy loader, and a runnable
`run` function. The Playwright tool suites automatically pick up new text and
file tools from `catalog.json`, click “Use this example”, run the tool, and fail
if the page shows `.tool-error`.

## Checklist

- [ ] Northstar entry has a real description, example, and FAQ.
- [ ] Drawer config has fields, `exampleInput`, and the right sample kind.
- [ ] Implementation is registered in `toolModules`.
- [ ] `node scripts/generate-catalog.mjs` was run.
- [ ] `pnpm check` passes.
- [ ] `pnpm build` passes the static audit.
- [ ] The matching Playwright suite runs the example without errors.
- [ ] No network call, upload, telemetry, or third-party asset was introduced.
