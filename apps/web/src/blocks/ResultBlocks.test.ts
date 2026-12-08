// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { Effect, Layer } from "effect"
import { Schema } from "effect"
import { Html, HtmlServer } from "effect/ui/html"
import { PrerenderStatic } from "@liteutils/services"
import { B } from "@liteutils/toolkit"
import { CopyText } from "../commands/CopyText.ts"
import { DeskSave } from "../commands/Desk.ts"
import { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { BLOCK_GALLERY, BLOCK_GALLERY_FILE_URL } from "../dev/blocksFixture.ts"
import { ResultBlocks } from "./ResultBlocks.ts"

const Gallery = Html.component({
  name: "ResultBlocksTestGallery",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    ResultBlocks(h, BLOCK_GALLERY, {
      fileUrl: (block) => (block.name === "block-gallery.svg" ? BLOCK_GALLERY_FILE_URL : undefined),
    }),
})

const makePreview = (allowScripts: boolean) =>
  Html.component({
    name: "ResultBlocksTestPreview",
    props: Schema.Struct({}),
    model: Schema.Struct({}),
    message: Schema.Never,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) =>
      ResultBlocks(h, {
        blocks: [
          allowScripts
            ? B.html("<p>scripted</p><script>document.body.dataset.ran='yes'</script>", {
                allowScripts: true,
              })
            : B.html("<p>static</p>"),
        ],
      }),
  })

const Live = Layer.mergeAll(CopyText.layer, DeskSave.layer, DownloadSvgPng.layer).pipe(
  Layer.provideMerge(PrerenderStatic),
)

const renderGallery = Effect.map(HtmlServer.renderToHtml(Gallery, {}), (rendered) => rendered.html)

describe("ResultBlocks", () => {
  it("renders every toolkit block kind through one renderer", async () => {
    const html = await Effect.runPromise(renderGallery.pipe(Effect.provide(Live)))

    expect(html).toContain('data-block-count="17"')
    expect(html.match(/data-block-kind="/g) ?? []).toHaveLength(17)
    for (const kind of [
      "metric",
      "stats",
      "table",
      "chart",
      "code",
      "text",
      "diff",
      "json",
      "swatches",
      "list",
      "svg",
      "html",
      "file",
      "notice",
    ]) {
      expect(html).toContain(`data-block-kind="${kind}"`)
    }
  })

  it("sandboxes the html preview and only allows scripts when the tool opts in", async () => {
    const staticHtml = await Effect.runPromise(
      HtmlServer.renderToHtml(makePreview(false), {}).pipe(Effect.provide(Live)),
    ).then((rendered) => rendered.html)
    const scriptedHtml = await Effect.runPromise(
      HtmlServer.renderToHtml(makePreview(true), {}).pipe(Effect.provide(Live)),
    ).then((rendered) => rendered.html)

    expect(staticHtml).toMatch(/<iframe[^>]*\ssandbox(?:="")?[\s>]/)
    expect(staticHtml).not.toContain('sandbox="allow-scripts"')
    expect(scriptedHtml).toContain('sandbox="allow-scripts"')
  })

  it("keeps the chart accessible: SVG marks and a hidden data table", async () => {
    const html = await Effect.runPromise(renderGallery.pipe(Effect.provide(Live)))

    expect(html.match(/data-block-kind="chart"/g) ?? []).toHaveLength(4)
    expect(html).toContain("<svg")
    expect(html).toContain('<table class="sr-only">')
    expect(html).toContain("Revenue by quarter data")
    expect(html).toContain("Files by kind")
  })

  it("renders the interactive affordances with names", async () => {
    const html = await Effect.runPromise(renderGallery.pipe(Effect.provide(Live)))

    expect(html).toContain('aria-label="Copy code"')
    expect(html).toContain('aria-label="Copy table as TSV"')
    expect(html).toContain("Download CSV")
    expect(html).toContain("Wrap")
    expect(html).toContain("Save to Desk")
    expect(html).toMatch(/<iframe[^>]*\ssandbox(?:="")?[\s>]/)
    expect(html).toContain("1 added · 1 removed")
  })
})
