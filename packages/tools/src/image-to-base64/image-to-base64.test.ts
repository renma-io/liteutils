import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition, { base64FileName, imageDataUri } from "./index.ts"
import { meta } from "./meta.ts"

describe("image-to-base64", () => {
  it("declares a standalone, no-field image port that produces text", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.fields).toEqual({})
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Encode")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-to-base64",
      name: "Image to Base64",
      category: "images",
      alsoIn: ["developer"],
    })
  })

  it("has no decoded values", () => {
    const decoded = decodeValues(meta.fields, {})
    expect(decoded.issues).toEqual([])
    expect(decoded.values).toEqual({})
  })

  it("builds the frozen data URI and output name", () => {
    expect(imageDataUri("image/png", Uint8Array.of(0, 255, 128, 1))).toBe(
      "data:image/png;base64,AP+AAQ==",
    )
    expect(imageDataUri("image/jpeg", Uint8Array.of())).toBe("data:image/jpeg;base64,")
    expect(base64FileName("logo.svg")).toBe("logo-base64.txt")
    expect(base64FileName("folder/my.photo.png")).toBe("folder/my.photo-base64.txt")
    expect(base64FileName("README")).toBe("README-base64.txt")
  })
})
