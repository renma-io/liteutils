import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { frameMetrics, frameReceipt } from "./frame.ts"
import { context, textFile } from "../_shared/pdfFixtures.ts"

const values = (overrides: Record<string, unknown> = {}) => {
  const decoded = decodeValues(meta.fields, {
    padding: 24,
    background: "#F4F0E8",
    caption: "Made with Liteutils",
    shadow: true,
    radius: 12,
    ...overrides,
  })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("screenshot-studio", () => {
  it("declares the frozen frame fields and a main-thread batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.icon).toBe("camera")
    expect(meta.sample).toBe("image")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]).toMatchObject({
      slug: "screenshot-studio",
      name: "Screenshot Studio",
      description: "Frame screenshots with paper, shadows, and captions.",
    })
    expect(meta.fields.padding).toMatchObject({ default: 24, min: 0, max: 160 })
    expect(meta.fields.caption).toMatchObject({ default: "Made with Liteutils" })
    expect(meta.fields.shadow).toMatchObject({ type: "toggle", default: true })
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("computes the frozen frame size and caption strip", () => {
    expect(frameMetrics(640, 420, values({ caption: "Hello" }))).toMatchObject({
      width: 688,
      height: 543,
      padding: 24,
      radius: 12,
      fontSize: 26,
      captionHeight: 75,
      caption: "Hello",
    })
    expect(frameMetrics(640, 420, values({ caption: "  " }))).toMatchObject({
      width: 688,
      height: 468,
      captionHeight: 0,
      caption: "",
    })
    expect(frameMetrics(640, 420, values({ padding: 0, radius: 0 }))).toMatchObject({
      width: 640,
      height: 471,
      padding: 0,
      radius: 0,
    })
  })

  it("writes the frozen receipt with and without the optional parts", () => {
    const file = new File(["x"], "app.png", { type: "image/png" })
    expect(frameReceipt(file, frameMetrics(640, 420, values({ caption: "Hello" })), true)).toBe(
      "Framed app.png at 688×543 with 24px padding and the caption “Hello” and a soft shadow.",
    )
    expect(
      frameReceipt(file, frameMetrics(640, 420, values({ caption: "", shadow: false })), false),
    ).toBe("Framed app.png at 688×468 with 24px padding.")
  })

  it("maps the legacy padding, background, caption, shadow and radius", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("screenshot-studio must map legacy options")
    expect(
      legacy(
        {
          padding: "30.4",
          background: "#abc",
          caption: " Hello ",
          shadow: "false",
          radius: "20.6",
        },
        "screenshot-studio",
      ),
    ).toEqual({
      padding: 30,
      background: "#AABBCC",
      caption: " Hello ",
      shadow: false,
      radius: 21,
    })
    expect(
      legacy(
        {
          padding: "-4",
          background: "not a colour",
          shadow: "on",
          radius: "999",
        },
        "screenshot-studio",
      ),
    ).toEqual({
      padding: 0,
      background: "#F4F0E8",
      caption: "Made with Liteutils",
      shadow: true,
      radius: 64,
    })
  })

  it("rejects missing and non-image files before opening a canvas", async () => {
    const batch = definition.batch
    if (batch === undefined) throw new Error("screenshot-studio must have a batch")
    await expect(
      batch.run({ files: [], values: values(), presetSlug: "screenshot-studio" }, context()),
    ).rejects.toThrow("Choose a screenshot to frame.")
    await expect(
      batch.run(
        { files: [textFile()], values: values(), presetSlug: "screenshot-studio" },
        context(),
      ),
    ).rejects.toThrow("is not an image this tool can read")
  })
})
