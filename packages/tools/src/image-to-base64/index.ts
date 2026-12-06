import { B, defineJob, type Result } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { base64FromBytes, utf8Bytes } from "../_shared/bytes.ts"
import {
  abortIfNeeded,
  catchImageInput,
  effectiveMime,
  formatBytes,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

/** The frozen data URI shape: declared/derived MIME plus standard Base64. */
export const imageDataUri = (mime: string, bytes: Uint8Array): string =>
  `data:${mime};base64,${base64FromBytes(bytes)}`

/** The frozen output name: the source stem plus `-base64.txt`. */
export const base64FileName = (fileName: string): string => withSuffix(fileName, "-base64", "txt")

const encodeImage = async (
  input: { readonly files: ReadonlyArray<File> },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to encode.")
  requireImageFile(file)
  abortIfNeeded(signal)
  progress(20, "Reading image")
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.length === 0) throw new ImageInputError(`${file.name} is empty.`)
  abortIfNeeded(signal)
  progress(60, "Encoding Base64")
  const mime = effectiveMime(file)
  const dataUri = imageDataUri(mime, bytes)
  const name = base64FileName(file.name)
  const output = new File([dataUri], name, { type: "text/plain" })
  progress(100, "Encoded")
  return {
    blocks: [
      B.file(name, "text/plain", output),
      B.stats([
        ["Type", mime],
        ["Source", formatBytes(bytes.byteLength)],
        ["Base64", formatBytes(utf8Bytes(dataUri).byteLength)],
      ]),
      B.code("text", dataUri, { fileName: name }),
    ],
    primaryText: dataUri,
  }
}

/**
 * Encoding touches no DOM, so it runs in a pooled worker where large photos
 * cannot block the page. The bytes, MIME choice, data URI and file name are
 * byte-for-byte the frozen tool's.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not encode this image", async () =>
      encodeImage(input, ctx.progress, ctx.signal),
    ),
})
