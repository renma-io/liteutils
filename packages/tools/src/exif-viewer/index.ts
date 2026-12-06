import { B, defineJob, fmt } from "@liteutils/toolkit"
import {
  ORIENTATION_LABELS,
  inspectImageMetadata,
  type ImageMetadataReport,
} from "../_shared/exif.ts"
import { readWholeFile } from "../_shared/files.ts"
import { meta } from "./meta.ts"

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const receiptOf = (file: File, report: ImageMetadataReport): Record<string, unknown> => {
  const { exif } = report
  const metadata: Record<string, unknown> = {}
  if (exif.make !== undefined) metadata["make"] = exif.make
  if (exif.model !== undefined) metadata["model"] = exif.model
  if (exif.capturedAt !== undefined) metadata["capturedAt"] = exif.capturedAt
  if (exif.dateTime !== undefined) metadata["dateTime"] = exif.dateTime
  if (exif.orientation !== undefined) {
    metadata["orientation"] =
      `${exif.orientation} (${ORIENTATION_LABELS[exif.orientation] ?? "unknown"})`
  }
  if (exif.gps !== undefined) metadata["gps"] = exif.gps

  return {
    file: file.name,
    bytes: file.size,
    mime: file.type || "unknown",
    format: report.format,
    dimensions:
      report.width === undefined || report.height === undefined
        ? null
        : {
            width: report.width,
            height: report.height,
            megapixels: round((report.width * report.height) / 1_000_000, 2),
          },
    metadata,
    ...(report.pngText === undefined ? {} : { pngText: report.pngText }),
    ...(report.warnings.length === 0 ? {} : { warnings: report.warnings }),
  }
}

/** Reads the metadata receipt and keeps the frozen JSON field order. */
export default defineJob(meta, {
  runsIn: "worker",
  run: async (input, ctx) => {
    const file = input.files[0]
    if (file === undefined) throw new Error("Choose a JPEG or PNG image to inspect.")
    ctx.progress(15, `Reading ${file.name}`)
    const report = await inspectImageMetadata(await readWholeFile(file))
    const receipt = receiptOf(file, report)
    const warnings = [...report.warnings]
    const gps = report.exif.gps
    if (gps?.latitude !== undefined || gps?.longitude !== undefined) {
      warnings.push("GPS coordinates are embedded in this image. Use EXIF Wipe before sharing it.")
    }
    const finalReceipt = warnings.length === 0 ? receipt : { ...receipt, warnings }
    const text = JSON.stringify(finalReceipt, null, 2)
    ctx.progress(100, "Done")

    return {
      primaryText: text,
      blocks: [
        B.code("json", text, { fileName: "exif.json" }),
        B.stats([
          ["Format", report.format],
          [
            "Dimensions",
            report.width === undefined || report.height === undefined
              ? "unknown"
              : `${report.width} × ${report.height}`,
          ],
          ["Metadata fields", String(Object.keys(report.exif).length)],
          ["Warnings", String(warnings.length)],
        ]),
        ...(gps?.latitude === undefined && gps?.longitude === undefined
          ? []
          : [
              B.notice(
                "warn",
                "This image contains GPS coordinates.",
                "Remove the metadata before posting the original photo publicly.",
              ),
            ]),
      ],
    }
  },
})
