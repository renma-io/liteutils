import { Context, Effect, Layer } from "effect"
import { FileReadError, UnsupportedFormatError } from "@liteutils/domain"

export interface DetectedFile {
  readonly declaredMime: string
  readonly detectedMime: string
  readonly confidence: "certain" | "likely" | "fallback"
}

export interface MagicSnifferApi {
  readonly detectMime: (
    file: File,
  ) => Effect.Effect<DetectedFile, UnsupportedFormatError | FileReadError>
}

export class MagicSniffer extends Context.Service<MagicSniffer, MagicSnifferApi>()(
  "@liteutils/MagicSniffer",
) {}

const ascii = (bytes: Uint8Array, offset: number, length: number): string => {
  let out = ""
  for (let index = offset; index < offset + length && index < bytes.length; index += 1) {
    out += String.fromCharCode(bytes[index] ?? 0)
  }
  return out
}

const startsWith = (bytes: Uint8Array, signature: ReadonlyArray<number>): boolean =>
  signature.every((byte, index) => bytes[index] === byte)

/**
 * Reads magic bytes, never the extension. The first four kilobytes are enough
 * for the container formats supported by the engine families and avoids
 * materializing a gigabyte video just to classify it.
 */
export const detectFromBytes = (bytes: Uint8Array, declaredMime: string): DetectedFile => {
  const detected: string | undefined = startsWith(bytes, [0x25, 0x50, 0x44, 0x46])
    ? "application/pdf"
    : startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      ? "image/png"
      : startsWith(bytes, [0xff, 0xd8, 0xff])
        ? "image/jpeg"
        : ascii(bytes, 0, 4) === "GIF8"
          ? "image/gif"
          : ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP"
            ? "image/webp"
            : ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE"
              ? "audio/wav"
              : ascii(bytes, 0, 4) === "OggS"
                ? "audio/ogg"
                : ascii(bytes, 0, 4) === "fLaC"
                  ? "audio/flac"
                  : ascii(bytes, 0, 3) === "ID3"
                    ? "audio/mpeg"
                    : ascii(bytes, 4, 4) === "ftyp"
                      ? "video/mp4"
                      : startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])
                        ? "video/webm"
                        : ascii(bytes, 0, 4) === "PK\u0003\u0004"
                          ? "application/zip"
                          : startsWith(bytes, [0x1f, 0x8b])
                            ? "application/gzip"
                            : startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf])
                              ? "application/x-7z-compressed"
                              : ascii(bytes, 0, 4) === "Rar!"
                                ? "application/vnd.rar"
                                : startsWith(bytes, [0x00, 0x61, 0x73, 0x6d])
                                  ? "application/wasm"
                                  : undefined

  if (detected !== undefined) {
    return {
      declaredMime,
      detectedMime: detected,
      confidence: "certain",
    }
  }

  if (declaredMime.startsWith("text/") || declaredMime === "application/json") {
    return { declaredMime, detectedMime: declaredMime, confidence: "likely" }
  }

  return {
    declaredMime,
    detectedMime: declaredMime || "application/octet-stream",
    confidence: "fallback",
  }
}

export const layer: Layer.Layer<MagicSniffer> = Layer.succeed(MagicSniffer, {
  detectMime: (file) =>
    Effect.tryPromise({
      try: async () => {
        const bytes = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
        return detectFromBytes(bytes, file.type)
      },
      catch: (cause) =>
        new FileReadError({
          fileName: file.name,
          reason: cause instanceof Error ? cause.message : String(cause),
        }),
    }),
})

export const staticLayer: Layer.Layer<MagicSniffer> = Layer.succeed(MagicSniffer, {
  detectMime: (file) =>
    Effect.succeed({
      declaredMime: file.type,
      detectedMime: file.type || "application/octet-stream",
      confidence: "fallback",
    }),
})
