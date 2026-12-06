import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Block, FileBlock, Result } from "@liteutils/toolkit"
import type { CopyText } from "../commands/CopyText.ts"
import type { DeskSave } from "../commands/Desk.ts"
import type { DownloadSvgPng } from "../commands/DownloadSvgPng.ts"
import { ChartBlockView } from "./chart.ts"
import { CodeBlockView } from "./code.ts"
import { DiffBlockView } from "./diff.ts"
import { FileBlockView } from "./file.ts"
import { HtmlBlockView } from "./html.ts"
import { JsonBlockView } from "./json.ts"
import { ListBlockView } from "./list.ts"
import { MetricBlockView } from "./metric.ts"
import { NoticeBlockView } from "./notice.ts"
import { StatsBlockView } from "./stats.ts"
import { SvgBlockView } from "./svg.ts"
import { SwatchesBlockView } from "./swatches.ts"
import { TableBlockView } from "./table.ts"
import { TextBlockView } from "./text.ts"

export interface ResultBlocksOptions {
  /**
   * The host owns file object URLs. The file block itself never creates or
   * revokes one, so a tool page, a job host and a test share the same view.
   */
  readonly fileUrl?: (block: FileBlock) => string | undefined
}

/** The app-wide commands a rendered result may ask for. */
export type ResultBlockRequirements = CopyText | DeskSave | DownloadSvgPng

const BlockView = <Msg>(
  h: Html.H<Msg>,
  block: Block,
  key: string,
  options: ResultBlocksOptions,
): View.Content<Msg, ResultBlockRequirements> => {
  switch (block.kind) {
    case "metric":
      return MetricBlockView(h, block, key)
    case "stats":
      return StatsBlockView(h, block, key)
    case "table":
      return TableBlockView(h, block, key)
    case "chart":
      return ChartBlockView(h, block, key)
    case "code":
      return CodeBlockView(h, {
        key,
        props: {
          language: block.language,
          code: block.code,
          id: key,
          ...(block.fileName === undefined ? {} : { fileName: block.fileName }),
        },
      })
    case "text":
      return TextBlockView(h, block, key)
    case "diff":
      return DiffBlockView(h, block, key)
    case "json":
      return JsonBlockView(h, { key, props: { value: block.value } })
    case "swatches":
      return SwatchesBlockView(h, block, key)
    case "list":
      return ListBlockView(h, block, key)
    case "svg":
      return SvgBlockView(h, {
        key,
        props: {
          svg: block.svg,
          alt: block.alt,
          ...(block.fileName === undefined ? {} : { fileName: block.fileName }),
        },
      })
    case "html":
      return HtmlBlockView(h, block, key)
    case "file": {
      const url = options.fileUrl?.(block)
      return FileBlockView(h, {
        key,
        props: {
          name: block.name,
          mime: block.mime,
          data: block.data,
          ...(block.caption === undefined ? {} : { caption: block.caption }),
          ...(url === undefined ? {} : { url }),
        },
      })
    }
    case "notice":
      return NoticeBlockView(h, block, key)
    default: {
      const exhaustive: never = block
      return exhaustive
    }
  }
}

/**
 * The single renderer for a typed `Result`: one block per file, in the order
 * the tool returned them, because the first block is the answer.
 */
export const ResultBlocks = <Msg>(
  h: Html.H<Msg>,
  result: Result,
  options: ResultBlocksOptions = {},
): View.Content<Msg, ResultBlockRequirements> =>
  result.blocks.length === 0
    ? h.div.attr("data-result-blocks", "").attr("data-block-count", "0")
    : h.div
        .class("flex flex-col gap-3")
        .attr("data-result-blocks", "")
        .attr("data-block-count", String(result.blocks.length))
        .children(
          ...result.blocks.map((block, index) =>
            BlockView(h, block, `result-block-${index}`, options),
          ),
        )
