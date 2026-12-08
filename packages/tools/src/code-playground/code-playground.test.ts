import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { buildPreview } from "./render.ts"

describe("code-playground", () => {
  it("covers the three inventory rows with the exact names and locked focus", () => {
    expect(meta.id).toBe("code-playground")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("html")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "css-playground",
      "html-playground",
      "javascript-playground",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "CSS Playground",
      "HTML / CSS / JS Playground",
      "JavaScript Playground",
    ])
    expect(meta.presets[0]?.locked?.focus).toBe("css")
    expect(meta.presets[1]?.locked?.focus).toBe("html")
    expect(meta.presets[2]?.locked?.focus).toBe("js")
    expect(meta.presets[0]?.alsoIn).toEqual(["design"])
  })

  it("renders a first html block for every preset", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(result.blocks[0]?.kind).toBe("html")
      if (result.blocks[0]?.kind === "html") {
        expect(result.blocks[0].html).toContain("<!doctype html>")
      }
      expect(result.primaryText).toContain("<!doctype html>")
    }
    const css = results[0]
    if (css?.blocks[0]?.kind === "html") {
      expect(css.blocks[0].allowScripts).toBeUndefined()
      expect(css.blocks[0].html).not.toContain("<script>")
    }
    const js = results[2]
    if (js?.blocks[0]?.kind === "html") {
      expect(js.blocks[0].allowScripts).toBe(true)
      expect(js.blocks[0].html).toContain("<script>")
    }
  })

  it("keeps the CSS preview script-free even when a script is hidden", () => {
    const preview = buildPreview({
      focus: "css",
      html: "<p>static</p>",
      css: "p{color:red}",
      js: "console.log('should not run')",
    })
    expect(preview.allowScripts).toBe(false)
    expect(preview.document).not.toContain("<script>")
    expect(preview.document).toContain("<style>p{color:red}</style>")
  })

  it("wraps JavaScript in a script that survives a closing script tag in the source", () => {
    const preview = buildPreview({
      focus: "js",
      html: "<main id='app'></main>",
      css: "",
      js: 'console.log("safe"); const text = "</script><script>alert(1)</script>";',
    })
    expect(preview.allowScripts).toBe(true)
    expect((preview.document.match(/<\/script>/g) ?? []).length).toBe(1)
    expect(preview.document).toContain("<\\/script>")
    expect(preview.document).toContain('console.log("safe")')
  })

  it("returns a notice when every pane is empty and ignores a hidden script", () => {
    const empty = computeWith(definition, { focus: "css", html: "", css: "", js: "" })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "info" })
    const hidden = computeWith(definition, {
      focus: "css",
      html: "<p>only css</p>",
      css: "",
      js: "console.log('ignored')",
    })
    expect(hidden.blocks[0]?.kind).toBe("html")
    if (hidden.blocks[0]?.kind === "html") expect(hidden.blocks[0].html).not.toContain("<script>")
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
