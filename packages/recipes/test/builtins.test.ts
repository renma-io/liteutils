import { describe, expect, it } from "vitest"
import { BUILTIN_RECIPES, BUILTIN_RECIPE_SLUGS, getBuiltinRecipe } from "../src/index.ts"

describe("built-in recipes", () => {
  it("has one uniquely addressable definition per public recipe", () => {
    expect(BUILTIN_RECIPES).toHaveLength(22)
    expect(new Set(BUILTIN_RECIPE_SLUGS).size).toBe(BUILTIN_RECIPES.length)
    for (const recipe of BUILTIN_RECIPES) {
      expect(getBuiltinRecipe(recipe.slug)).toBe(recipe)
      expect(recipe.steps.length).toBeGreaterThan(0)
      expect(recipe.copy.howTo.length).toBeGreaterThanOrEqual(2)
      expect(recipe.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("chains the audio cleanup recipe through native audio steps", () => {
    const recipe = getBuiltinRecipe("audio-cleanup")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Audio Cleanup")
    expect(recipe?.category).toBe("media")
    expect(recipe?.steps).toEqual([
      { tool: "remove-silence", values: { threshold: -45, minSilence: 0.5 } },
      { tool: "normalize-audio", values: { targetPeak: -1 } },
      { tool: "audio-trimmer", values: { start: 0, end: 0 } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.wav" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains a code image into a social square", () => {
    const recipe = getBuiltinRecipe("code-screenshot")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Code Screenshot for Social")
    expect(recipe?.category).toBe("social")
    expect(recipe?.steps).toEqual([
      {
        tool: "code-to-image",
        values: {
          language: "typescript",
          theme: "dark",
          fontSize: 18,
          padding: 40,
          lineNumbers: true,
        },
        ask: ["language"],
      },
      {
        tool: "social-image-resizer",
        values: {
          platform: "instagram-square",
          fit: "contain",
          background: "#0b1020",
          format: "png",
        },
      },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}-social.png" })
  })

  it("chains the web-ready image recipe through native image steps", () => {
    const recipe = getBuiltinRecipe("web-ready-image")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Web-Ready Image")
    expect(recipe?.category).toBe("images")
    expect(recipe?.steps).toEqual([
      { tool: "image-effects", values: { effect: "sharpen", amount: 45 } },
      { tool: "image-convert", mode: "all", values: { format: "webp", quality: 82 } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.webp" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("opts into a legacy page only where the generator can validate it", () => {
    const legacySteps = BUILTIN_RECIPES.flatMap((recipe) =>
      recipe.steps.filter((step) => step.allowLegacy === true).map((step) => step.tool),
    )
    expect(legacySteps).toEqual([])
  })

  it("chains the docs to JSON recipe through the native CSV and JSON steps", () => {
    const recipe = getBuiltinRecipe("docs-to-json")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Docs to JSON")
    expect(recipe?.category).toBe("data")
    expect(recipe?.steps).toEqual([
      {
        tool: "csv-delimiter-converter",
        values: { from: "auto", to: "comma", quote: "minimal", lineEnding: "lf" },
      },
      {
        tool: "csv-studio",
        values: {
          delimiter: ",",
          operation: "dedupe",
          trim: true,
          keyColumns: "",
          keepRow: "first",
          matchCase: true,
        },
      },
      { tool: "csv-to-json", values: { delimiter: ",", inferTypes: true } },
      { tool: "json-sort-keys", values: { indent: "2" } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.json" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains the social card through generation, resize and WebP compression", () => {
    const recipe = getBuiltinRecipe("social-card")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Social Card")
    expect(recipe?.category).toBe("social")
    expect(recipe?.steps).toEqual([
      {
        tool: "social-image-maker",
        values: expect.objectContaining({ width: 1200, height: 630 }),
      },
      {
        tool: "image-resize",
        mode: "each",
        values: {
          mode: "pixels",
          width: 1080,
          height: 1080,
          percent: 50,
          lockAspect: true,
        },
      },
      {
        tool: "image-compress",
        mode: "each",
        values: { format: "webp", quality: 82 },
      },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}.webp" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains a Word handout through conversion, numbering and compression", () => {
    const recipe = getBuiltinRecipe("office-handout")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("Office Handout")
    expect(recipe?.category).toBe("pdf")
    expect(recipe?.steps).toEqual([
      {
        tool: "docx-to-pdf",
        values: {
          pageSize: "a4",
          margin: 54,
          fontSize: 11,
          outputName: "handout.pdf",
        },
      },
      {
        tool: "pdf-page-numbers",
        values: {
          format: "Page {page} of {pages}",
          position: "bottom-center",
          startPage: 1,
          startNumber: 1,
          fontSize: 10,
          margin: 24,
          color: "#211D17",
          outputName: "numbered.pdf",
        },
      },
      {
        tool: "pdf-compress",
        values: { level: "balanced", outputName: "handout.pdf" },
      },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}-handout.pdf" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains PDF image extraction into a contact sheet", () => {
    const recipe = getBuiltinRecipe("pdf-image-contact-sheet")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("PDF Image Contact Sheet")
    expect(recipe?.category).toBe("images")
    expect(recipe?.steps).toEqual([
      {
        tool: "pdf-images",
        values: { pages: "all", minSize: 32, format: "png", quality: 90, prefix: "pdf" },
      },
      {
        tool: "contact-sheet",
        mode: "all",
        values: {
          columns: 4,
          cellSize: 240,
          gap: 12,
          padding: 24,
          labels: true,
          title: "PDF image sheet",
          background: "#F4F0E8",
          outputName: "pdf-contact-sheet.png",
        },
      },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}-contact-sheet.png" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains the PDF email extractor through text extraction and the email scanner", () => {
    const recipe = getBuiltinRecipe("pdf-email-extractor")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("PDF Email Extractor")
    expect(recipe?.category).toBe("pdf")
    expect(recipe?.steps).toEqual([
      {
        tool: "pdf-to-text",
        values: {
          pages: "all",
          separator: "blank",
          trim: true,
          outputName: "contact.txt",
        },
      },
      {
        tool: "extract-emails",
        values: {
          unique: true,
          sort: false,
          includeMarker: true,
        },
      },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}-emails.txt" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("chains the PDF print pack through header, numbering and compression", () => {
    const recipe = getBuiltinRecipe("pdf-print-pack")
    expect(recipe).toBeDefined()
    expect(recipe?.name).toBe("PDF Print Pack")
    expect(recipe?.category).toBe("pdf")
    expect(recipe?.steps).toEqual([
      {
        tool: "pdf-header-footer",
        values: {
          header: "Confidential · {date}",
          footer: "",
          fontSize: 9,
          margin: 24,
          color: "#211D17",
          outputName: "stamped.pdf",
        },
      },
      {
        tool: "pdf-page-numbers",
        values: {
          format: "Page {page} of {pages}",
          position: "bottom-center",
          startPage: 1,
          startNumber: 1,
          fontSize: 10,
          margin: 24,
          color: "#211D17",
          outputName: "numbered.pdf",
        },
      },
      { tool: "pdf-compress", values: { level: "balanced", outputName: "print.pdf" } },
    ])
    expect(recipe?.steps.some((step) => step.allowLegacy !== undefined)).toBe(false)
    expect(recipe?.output).toEqual({ naming: "{name}-print.pdf" })
    expect(recipe?.copy.howTo.length).toBeGreaterThanOrEqual(2)
    expect(recipe?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })
})
