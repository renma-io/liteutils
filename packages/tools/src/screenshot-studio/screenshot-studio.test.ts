import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { FRAME_KINDS, frameLabel, frameMetrics, frameReceipt } from "./frame.ts"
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
    expect(meta.fields.frame).toMatchObject({ type: "choice", default: "none" })
    expect(FRAME_KINDS).toEqual(["none", "browser", "laptop", "phone", "macos", "windows"])
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("ships the five inventory mockups as frame presets", () => {
    const expected = [
      ["browser-mockup", "Browser Mockup", "browser"],
      ["laptop-mockup", "Laptop Mockup", "laptop"],
      ["macos-window-frame", "macOS Window Frame", "macos"],
      ["phone-mockup", "Phone Mockup", "phone"],
      ["windows-window-frame", "Windows Window Frame", "windows"],
    ] as const
    for (const [slug, name, frame] of expected) {
      const preset = meta.presets.find((candidate) => candidate.slug === slug)
      expect(preset, slug).toBeDefined()
      expect(preset).toMatchObject({
        name,
        category: "images",
        locked: { frame },
      })
      expect((preset as { alsoIn?: unknown } | undefined)?.alsoIn ?? []).toEqual([])
      expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset?.description.length ?? 0).toBeGreaterThanOrEqual(20)
      expect(preset?.description.length ?? 0).toBeLessThanOrEqual(120)
      expect(preset?.keywords.length ?? 0).toBeGreaterThanOrEqual(3)
    }
    expect(meta.presets).toHaveLength(6)
  })

  it("grows the frame around the screenshot without changing the unframed layout", () => {
    expect(frameMetrics(640, 420, values({ caption: "Hello" }))).toMatchObject({
      width: 688,
      height: 543,
      padding: 24,
      radius: 12,
      fontSize: 26,
      captionHeight: 75,
      caption: "Hello",
      frame: "none",
      chrome: { top: 0, side: 0, bottom: 0, radius: 0 },
    })
    const browser = frameMetrics(900, 600, values({ frame: "browser", caption: "" }))
    expect(browser).toMatchObject({
      width: 950,
      height: 691,
      frame: "browser",
      chrome: { top: 42, side: 1, bottom: 1 },
    })
    const laptop = frameMetrics(900, 600, values({ frame: "laptop", caption: "" }))
    expect(laptop.width).toBe(988)
    expect(laptop.height).toBe(724)
    const phone = frameMetrics(900, 600, values({ frame: "phone", caption: "" }))
    expect(phone.width).toBe(980)
    expect(phone.height).toBe(716)
    for (const frame of FRAME_KINDS) {
      expect(frameLabel(frame).length).toBeGreaterThan(0)
    }
  })

  it("names the frame in the receipt only when one is used", () => {
    const file = new File(["x"], "app.png", { type: "image/png" })
    expect(frameReceipt(file, frameMetrics(640, 420, values({ caption: "" })), true)).toBe(
      "Framed app.png at 688×468 with 24px padding and a soft shadow.",
    )
    expect(
      frameReceipt(
        file,
        frameMetrics(900, 600, values({ frame: "macos", caption: "", padding: 32 })),
        false,
      ),
    ).toBe("Framed app.png at 966×699 with 32px padding in a macOS window frame.")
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
      frame: "none",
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
      frame: "none",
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
