import { B, defineJob, fmt } from "@liteutils/toolkit"
import { cleanedImageName, stripImageMetadata, type StripCounts } from "../_shared/exif.ts"
import { readWholeFile } from "../_shared/files.ts"
import { abortIfNeeded, inspectImageDimensions } from "../_shared/image.ts"
import { uniqueZipPath } from "../_shared/zip.ts"
import { meta } from "./meta.ts"

const removedParts = (format: "JPEG" | "PNG", counts: StripCounts): ReadonlyArray<string> =>
  format === "JPEG"
    ? [`${counts.app1} APP1 (EXIF/XMP)`, `${counts.app2} APP2`, `${counts.com} COM`]
    : [`${counts.text} PNG text`, `${counts.exif} eXIf`]

const messageOf = (cause: unknown): string =>
  cause instanceof Error && cause.message.trim().length > 0
    ? cause.message
    : "The file could not be read."

export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectImageDimensions,
  run: async (input, ctx) => {
    if (input.files.length === 0) throw new Error("Choose at least one JPEG or PNG to clean.")
    const used = new Set<string>()
    const files: Array<File> = []
    const rows: Array<ReadonlyArray<string>> = []
    const failures: Array<string> = []
    let sourceBytes = 0
    let cleanedBytes = 0

    for (const [index, file] of input.files.entries()) {
      abortIfNeeded(ctx.signal)
      ctx.progress(10 + Math.round((index / input.files.length) * 80), `Cleaning ${file.name}`)
      try {
        const source = await readWholeFile(file)
        const result = stripImageMetadata(source)
        const bytes = Uint8Array.from(result.bytes)
        const requested = cleanedImageName(file.name)
        const name = uniqueZipPath(requested, used)
        const mime = result.format === "JPEG" ? "image/jpeg" : "image/png"
        files.push(new File([bytes], name, { type: mime }))
        rows.push([
          file.name,
          name,
          result.format,
          fmt.bytes(file.size),
          fmt.bytes(bytes.byteLength),
          removedParts(result.format, result.counts).join(" · "),
        ])
        sourceBytes += file.size
        cleanedBytes += bytes.byteLength
      } catch (cause) {
        if (ctx.signal.aborted) throw cause
        failures.push(`${file.name}: ${messageOf(cause)}`)
      }
    }

    abortIfNeeded(ctx.signal)
    if (files.length === 0) {
      const body = [
        `0 of ${input.files.length} files were cleaned.`,
        "",
        "Skipped:",
        ...failures.map((line) => `- ${line}`),
        "",
        "This tool handles JPEG and PNG. Nothing was uploaded.",
      ].join("\n")
      return {
        blocks: [B.notice("error", "No metadata could be removed", body)],
        primaryText: body,
      }
    }

    ctx.progress(100, "Done")
    const lines = [
      `Cleaned ${files.length} of ${input.files.length} files without re-encoding.`,
      `${fmt.bytes(sourceBytes)} → ${fmt.bytes(cleanedBytes)} · saved ${fmt.bytes(Math.max(0, sourceBytes - cleanedBytes))}.`,
      "",
      ...files.map((file, index) => `${rows[index]?.[0] ?? file.name} → ${file.name}`),
      ...(failures.length > 0 ? ["", "Skipped:", ...failures.map((line) => `- ${line}`)] : []),
    ]
    return {
      primaryText: lines.join("\n"),
      blocks: [
        ...files.map((file) => B.file(file.name, file.type, file)),
        B.stats([
          ["Cleaned", `${files.length} of ${input.files.length}`],
          ["Original", fmt.bytes(sourceBytes)],
          ["Cleaned size", fmt.bytes(cleanedBytes)],
          ["Saved", fmt.bytes(Math.max(0, sourceBytes - cleanedBytes))],
        ]),
        B.table(["Input", "Output", "Format", "Before", "After", "Removed"], rows),
        ...(failures.length > 0
          ? [
              B.notice(
                "warn",
                `${failures.length} ${failures.length === 1 ? "file was" : "files were"} skipped`,
                failures.join("\n"),
              ),
            ]
          : []),
      ],
    }
  },
})
