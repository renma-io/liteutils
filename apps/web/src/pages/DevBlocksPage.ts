import { Schema } from "effect"
import { Html } from "effect/ui/html"
import { ResultBlocks } from "../blocks/index.ts"
import { PageHeader } from "../ui/index.ts"
import { BLOCK_GALLERY, BLOCK_GALLERY_FILE_URLS } from "../dev/blocksFixture.ts"

/**
 * The dev gallery for the typed result blocks. `/dev/blocks` is only added to
 * the router in a development build; it is not prerendered and never appears
 * in the sitemap.
 */
export const DevBlocksPage = Html.component({
  name: "DevBlocksPage",
  props: Schema.Struct({}),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.div.class("page dev-blocks-page").children(
      PageHeader(h, {
        eyebrow: "Development",
        title: "Result block gallery",
        tagline: "14 block kinds · 4 chart types · 0 chart libraries",
        description:
          "Every typed block from @liteutils/toolkit, rendered through the one ResultBlocks renderer. This route exists only under vite dev.",
        meta: "This page is excluded from the prerender list and the sitemap.",
        size: "page",
      }),
      h.p
        .class("m-0 py-4 text-xs text-ink-3")
        .attr("role", "note")
        .children(
          "Fixture result: deterministic data, a real Blob, a sandboxed HTML preview, and a hidden data table under every chart.",
        ),
      ResultBlocks(h, BLOCK_GALLERY, {
        fileUrl: (block) => BLOCK_GALLERY_FILE_URLS.get(block.name),
      }),
    ),
})
