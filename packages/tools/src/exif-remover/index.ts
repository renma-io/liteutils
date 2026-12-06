import { B, defineJob, fmt } from "@liteutils/toolkit"
import { cleanedImageName, stripImageMetadata } from "../_shared/exif.ts"
import { readWholeFile } from "../_shared/files.ts"
import { meta } from "./meta.ts"

const removedParts = (
  format: "JPEG" | "PNG",
  counts: ReturnType<typeof stripImageMetadata>["counts"],
): ReadonlyArray<string> =>
  format === "JPEG"
    ? [
        `${counts.app1} APP1 (EXIF/XMP)`,
        `${counts.app2} APP2`,
        `${counts.com} COM`,
      ]
    : [`${counts.text} PNG text`, `${counts.exif} eXIf`]

/** Removes metadata chunks without touching the encoded image data. */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: async (file) => [{ label: "Input", value: fmt.bytes(file.size) }],
  run: async (input, ctx) => {
    const file = input.files[0]
    if (file === undefined) throw new Error("Choose a JPEG or PNG image to clean.")
    ctx.progress(15, `Reading ${file.name}`)
    const source = await readWholeFile(file)
    const result = stripImageMetadata(source)
    const name = cleanedImageName(file.name)
    const mime = result.format === "JPEG" ? "image/jpeg" : "image/png"
    const bytes = Uint8Array.from(result.bytes)
    const removed = removedParts(result.format, result.counts)
    ctx.progress(100, "Done")

    return {
      primaryText: [
        `Cleaned ${file.name} → ${name}`,
        `${fmt.bytes(file.size)} → ${fmt.bytes(bytes.byteLength)}`,
        "",
        `Removed: ${removed.join(" · ")}`,
        "The image was not re-encoded. Pixels and compression data are untouched.",
      ].join("\n"),
      blocks: [
        B.file(name, mime, new File([bytes], name, { type: mime })),
        B.stats([
          ["Format", result.format],
          ["Original", fmt.bytes(file.size)],
          ["Cleaned", fmt.bytes(bytes.byteLength)],
          ["Saved", fmt.bytes(Math.max(0, file.size - bytes.byteLength))],
        ]),
        B.notice(
          "info",
          "Pixels untouched.",
          "Only metadata segments and chunks were removed; the image data was copied as-is.",
        ),
      ],
    }
  },
})
