import { B, defineCompute, fmt, type Block } from "@liteutils/toolkit"
import {
  CODEC_LABELS,
  ConversionError,
  countText,
  decodeText,
  encodeText,
  inspectText,
} from "./codecs.ts"
import { meta } from "./meta.ts"

const INSPECTOR_HEADERS = [
  "Character",
  "Code point",
  "Decimal",
  "UTF-8",
  "Escape",
  "UTF-16",
] as const

const inspectorText = (rows: ReturnType<typeof inspectText>["rows"]): string =>
  [
    INSPECTOR_HEADERS.join("\t"),
    ...rows.map((row) =>
      [row.character, row.codePoint, row.decimal, row.utf8, row.escape, row.utf16].join("\t"),
    ),
  ].join("\n")

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            values.mode === "inspect" ? "Paste text to inspect." : "Paste text to convert.",
            values.mode === "inspect"
              ? "The inspector needs at least one character."
              : "The converter needs at least one character to work on.",
          ),
        ],
      }
    }

    if (values.mode === "inspect") {
      const inspection = inspectText(values.text)
      const blocks: Array<Block> = [
        B.table(
          INSPECTOR_HEADERS.map((label) => ({ label })),
          inspection.rows.map((row) => [
            row.character,
            row.codePoint,
            row.decimal,
            row.utf8,
            row.escape,
            row.utf16,
          ]),
          {
            title: `Characters (${inspection.codePoints.toLocaleString("en-US")})`,
            csvName: "unicode-inspector.csv",
          },
        ),
        B.stats([
          ["Code points", inspection.codePoints.toLocaleString("en-US")],
          ["UTF-16 units", inspection.utf16Units.toLocaleString("en-US")],
          ["UTF-8 bytes", fmt.bytes(inspection.utf8Bytes)],
          ...(inspection.loneSurrogates === 0
            ? []
            : ([
                [
                  "Lone surrogates",
                  inspection.loneSurrogates.toLocaleString("en-US"),
                  { tone: "warn" },
                ],
              ] as const)),
        ]),
      ]
      if (inspection.loneSurrogates > 0) {
        blocks.push(
          B.notice(
            "warn",
            "Lone surrogate found",
            `${inspection.loneSurrogates.toLocaleString("en-US")} unpaired UTF-16 surrogate${inspection.loneSurrogates === 1 ? "" : "s"} cannot be encoded as UTF-8. Remove or replace ${inspection.loneSurrogates === 1 ? "it" : "them"} before converting this text.`,
          ),
        )
      }
      return {
        primaryText: inspectorText(inspection.rows),
        blocks,
      }
    }

    try {
      const output =
        values.dir === "encode"
          ? encodeText(values.codec, values.text)
          : decodeText(values.codec, values.text)
      const input = countText(values.text)
      const result = countText(output)
      return {
        primaryText: output,
        blocks: [
          B.code("text", output, { fileName: `${values.codec}-${values.dir}.txt` }),
          B.stats([
            ["Encoding", CODEC_LABELS[values.codec]],
            ["Direction", values.dir === "encode" ? "Encode" : "Decode"],
            [
              "Input",
              `${input.characters.toLocaleString("en-US")} characters · ${fmt.bytes(input.utf8Bytes)}`,
            ],
            [
              "Output",
              `${result.characters.toLocaleString("en-US")} characters · ${fmt.bytes(result.utf8Bytes)}`,
            ],
          ]),
        ],
      }
    } catch (cause) {
      const message =
        cause instanceof ConversionError
          ? cause.message
          : "The conversion failed unexpectedly. Check the text and try again."
      return {
        blocks: [B.notice("error", "Could not convert this text", message)],
      }
    }
  },
})
