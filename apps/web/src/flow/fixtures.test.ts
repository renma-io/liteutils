// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { Effect, Stream } from "effect"
import { gzipSync } from "fflate"
import {
  decodeShare,
  LEGACY_TRANSFORM_IMPL,
  normalizeRecipe,
  plan as planFlow,
  runFlow,
  textItem,
  type FlowEvent,
  type FlowInput,
  type Recipe,
  type RecipeStep,
  StepRunner,
} from "@liteutils/flow"
import { ToolExecutionError } from "@liteutils/domain"
import { getTool, TOOL_INDEX } from "@liteutils/tools-catalog"
import { getLegacyManifest } from "@liteutils/tools-catalog/legacy"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import type { ToolExecutorApi } from "@liteutils/services"
import { recipeCatalog } from "./catalog.ts"
import { makeStepRunner } from "./stepRunner.ts"
import { STARTER_RECIPES, type RecipeStep as V1Step } from "../recipeStore.ts"

const asInput = (recipe: Recipe): FlowInput => {
  const first = recipe.steps.find((step) => step.off !== true)
  if (first === undefined) return { type: "none" }
  if (first.impl === "legacy-transform") return { type: "text" }
  const entry = getTool(first.tool)
  const port = entry?.io?.in
  if (port?.type === "files") {
    return { type: "files", tokens: [...port.tokens], count: 1 }
  }
  if (port?.type === "none") return { type: "none" }
  return { type: "text" }
}

const valuesOf = (recipe: Recipe): ReadonlyMap<string, Readonly<Record<string, unknown>>> =>
  new Map(recipe.steps.map((step) => [step.id, step.values]))

const realExecutor: ToolExecutorApi = {
  run: (input) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const module = yield* Effect.promise(() => loadToolModule(input.toolSlug))
        if (module === undefined) {
          return Stream.fail(
            new ToolExecutionError({
              toolSlug: input.toolSlug,
              message: "The legacy tool is not available in this test.",
            }),
          )
        }
        return module.run(input)
      }),
    ),
}

const runRecipe = async (
  recipe: Recipe,
  input: FlowInput,
  executor: ToolExecutorApi,
  text = "The cat sat. Cat, sat!",
): Promise<ReadonlyArray<FlowEvent>> => {
  const plan = planFlow(recipe.steps, getTool, input)
  expect(plan.issues).toEqual([])
  const items = input.type === "text" ? [textItem({ text })] : input.type === "files" ? [] : []
  return Effect.runPromise(
    runFlow(plan, valuesOf(recipe), items, { fanIn: "stop" }).pipe(
      Stream.runCollect,
      Effect.provideService(StepRunner, makeStepRunner(executor)),
    ),
  )
}

const doneText = (events: ReadonlyArray<FlowEvent>): string => {
  const done = events.findLast((event) => event.type === "StepDone")
  return done?.type === "StepDone" ? (done.result.primaryText ?? "") : ""
}

const v1Text = async (steps: ReadonlyArray<V1Step>, text: string): Promise<string> => {
  let current = text
  for (const step of steps) {
    if ((step.kind ?? "tool") === "transform") {
      throw new Error("The starter parity fixtures do not contain transform steps.")
    }
    if ((step.kind ?? "tool") === "output") continue
    const legacySlug = getTool(step.toolSlug)?.legacySlugs?.[0] ?? step.toolSlug
    const manifest = getLegacyManifest(legacySlug)
    if (manifest === undefined) throw new Error(`missing ${step.toolSlug}`)
    const events = await Effect.runPromise(
      Stream.runCollect(
        realExecutor.run({
          toolSlug: legacySlug,
          engineId: manifest.engineId,
          files: [],
          text: current,
          options: { text: current, ...step.options },
        }),
      ),
    )
    for (const event of events) {
      if (event.type === "OUTPUTS") current = event.text
    }
  }
  return current
}

const normalized = async (steps: ReadonlyArray<V1Step>): Promise<Recipe> =>
  normalizeRecipe(
    {
      name: "fixture",
      steps: steps.map((step) => ({
        id: step.id,
        kind: step.kind,
        toolSlug: step.toolSlug,
        options: step.options,
      })),
      createdAt: 0,
    },
    recipeCatalog,
  )

describe("v1 recipe fixtures", () => {
  it("normalizes every starter and plans it without issues", async () => {
    for (const starter of STARTER_RECIPES) {
      const recipe = await normalized(starter.steps)
      const input = asInput(recipe)
      const plan = planFlow(recipe.steps, getTool, input)
      expect(plan.issues, starter.name).toEqual([])
      expect(recipe.steps.length, starter.name).toBe(starter.steps.length)
    }
  })

  it("keeps text starters byte-for-byte equal to the v1 runner", async () => {
    const textStarters = STARTER_RECIPES.filter(
      (starter) =>
        starter.id !== "starter-publish-screenshot" &&
        starter.id !== "starter-redact-flatten" &&
        starter.id !== "starter-podcast-episode",
    )
    const sample: Readonly<Record<string, string>> = {
      "starter-clean-dataset": "name,age\nAda,36\nGrace,37",
      "starter-json-handoff": '{"name":"Ada","age":36}',
      "starter-redact-tidy": "The cat sat. Cat, sat!",
      "starter-title-workshop": "The cat sat. Cat, sat!",
    }
    for (const starter of textStarters) {
      const recipe = await normalized(starter.steps)
      const text = sample[starter.id] ?? "The cat sat. Cat, sat!"
      const events = await runRecipe(recipe, { type: "text" }, realExecutor, text)
      const expected = await v1Text(starter.steps, text)
      expect(doneText(events), starter.name).toBe(expected)
    }
  })

  it("normalizes a transform and output fixture into ported presets and matches the v1 transform runner", async () => {
    const steps: ReadonlyArray<V1Step> = [
      {
        id: "s1",
        kind: "transform",
        toolSlug: "",
        options: { operation: "replace", find: "cat", replace: "dog" },
      },
      {
        id: "s2",
        kind: "transform",
        toolSlug: "",
        options: { operation: "uppercase" },
      },
      { id: "s3", kind: "output", toolSlug: "", options: { filename: "story.txt" } },
    ]
    const recipe = await normalized(steps)
    expect(recipe.output).toEqual({ naming: "story.txt", deliver: "files" })
    expect(recipe.steps).toMatchObject([
      {
        tool: "find-replace",
        impl: "find-replace",
        values: { find: "cat", replace: "dog" },
      },
      { tool: "case-converter", impl: "case-converter", values: { mode: "upper" } },
    ])
    expect(recipe.steps.some((step) => step.impl === LEGACY_TRANSFORM_IMPL)).toBe(false)
    const plan = planFlow(recipe.steps, getTool, { type: "text" })
    expect(plan.issues).toEqual([])
    const events = await runRecipe(
      recipe,
      { type: "text" },
      {
        run: (input) =>
          Stream.fail(
            new ToolExecutionError({
              toolSlug: input.toolSlug,
              message: "The transform fixture must not call a tool.",
            }),
          ),
      },
    )
    expect(doneText(events)).toBe("THE DOG SAT. CAT, SAT!")
  })

  it("maps all eight v1 transform operations to ported presets with the expected output", async () => {
    const cases: ReadonlyArray<{
      readonly options: Readonly<Record<string, string>>
      readonly tool: string
      readonly impl: string
      readonly values: Readonly<Record<string, unknown>>
      readonly text: string
      readonly expected: string
    }> = [
      {
        options: { operation: "trim" },
        tool: "text-cleaner",
        impl: "text-cleaner",
        values: { operation: "trim" },
        text: "  alpha \n beta  ",
        expected: "alpha \n beta",
      },
      {
        options: { operation: "uppercase" },
        tool: "case-converter",
        impl: "case-converter",
        values: { mode: "upper" },
        text: "The cat sat. Cat, sat!",
        expected: "THE CAT SAT. CAT, SAT!",
      },
      {
        options: { operation: "lowercase" },
        tool: "case-converter",
        impl: "case-converter",
        values: { mode: "lower" },
        text: "The CAT sat. Cat, SAT!",
        expected: "the cat sat. cat, sat!",
      },
      {
        options: { operation: "collapse-spaces" },
        tool: "text-cleaner",
        impl: "text-cleaner",
        values: { operation: "collapse-spaces" },
        text: "one \t  two\nthree   four",
        expected: "one two\nthree four",
      },
      {
        options: { operation: "remove-blank-lines" },
        tool: "text-cleaner",
        impl: "text-cleaner",
        values: { operation: "remove-blank-lines" },
        text: "a\n\n b \n\t\nc",
        expected: "a\n b \nc",
      },
      {
        options: { operation: "dedupe-lines" },
        tool: "remove-duplicate-lines",
        impl: "remove-duplicate-lines",
        values: {},
        text: "b\na\nb\nc\na",
        expected: "b\na\nc",
      },
      {
        options: { operation: "sort-lines" },
        tool: "sort-lines",
        impl: "sort-lines",
        values: {},
        text: "gamma\nalpha\nbeta",
        expected: "alpha\nbeta\ngamma",
      },
      {
        options: { operation: "replace", find: "cat", replace: "dog" },
        tool: "find-replace",
        impl: "find-replace",
        values: { find: "cat", replace: "dog" },
        text: "The cat sat. Cat, sat!",
        expected: "The dog sat. Cat, sat!",
      },
      {
        options: { operation: "replace", find: "", replace: "x" },
        tool: "find-replace",
        impl: "find-replace",
        values: { find: "", replace: "x" },
        text: "The cat sat.",
        expected: "The cat sat.",
      },
    ]

    for (const fixture of cases) {
      const recipe = await normalized([
        { id: "s1", kind: "transform", toolSlug: "", options: fixture.options },
      ])
      expect(recipe.steps[0], fixture.options["operation"]).toMatchObject({
        tool: fixture.tool,
        impl: fixture.impl,
        values: fixture.values,
      })
      expect(recipe.steps[0]?.impl, fixture.options["operation"]).not.toBe(LEGACY_TRANSFORM_IMPL)
      const plan = planFlow(recipe.steps, getTool, { type: "text" })
      expect(plan.issues, fixture.options["operation"]).toEqual([])
      const events = await runRecipe(
        recipe,
        { type: "text" },
        {
          run: (input) =>
            Stream.fail(
              new ToolExecutionError({
                toolSlug: input.toolSlug,
                message: "A mapped transform must not call the frozen fallback or a legacy tool.",
              }),
            ),
        },
        fixture.text,
      )
      expect(doneText(events), fixture.options["operation"]).toBe(fixture.expected)
    }
  })

  it("normalizes every ported text tool slug with its defaults and a non-default option", async () => {
    const fixtures: ReadonlyArray<{
      readonly slug: string
      readonly defaults: Readonly<Record<string, unknown>>
      readonly nonDefault: Readonly<Record<string, string>>
      readonly nonDefaultValues: Readonly<Record<string, unknown>>
      readonly input?: FlowInput
      readonly tool?: string
      readonly impl?: string
    }> = [
      {
        slug: "case-converter",
        defaults: { mode: "title" },
        nonDefault: { mode: "camel" },
        nonDefaultValues: { mode: "camel" },
      },
      {
        slug: "find-replace",
        defaults: { find: "", replace: "", mode: "plain", flags: "gi", all: true },
        nonDefault: {
          search: "cat",
          replace: "dog",
          mode: "regex",
          flags: "g",
          all: "false",
        },
        nonDefaultValues: {
          find: "cat",
          replace: "dog",
          mode: "regex",
          flags: "g",
          all: false,
        },
      },
      {
        slug: "remove-duplicate-lines",
        defaults: { trim: false, ignoreCase: false },
        nonDefault: { trim: "true", ignoreCase: "on" },
        nonDefaultValues: { trim: true, ignoreCase: true },
      },
      {
        slug: "sort-lines",
        defaults: { order: "alphabetical", direction: "asc", ignoreCase: false },
        nonDefault: { order: "natural", direction: "desc", ignoreCase: "true" },
        nonDefaultValues: { order: "natural", direction: "desc", ignoreCase: true },
      },
      {
        slug: "text-cleaner",
        defaults: {
          operation: "clean",
          trim: true,
          removeEmpty: true,
          punctuation: true,
          collapseSpaces: true,
          dedupe: true,
          sort: false,
        },
        nonDefault: {
          trim: "false",
          removeEmpty: "false",
          punctuation: "false",
          collapseSpaces: "true",
          dedupe: "true",
          sort: "true",
        },
        nonDefaultValues: {
          operation: "clean",
          trim: false,
          removeEmpty: false,
          punctuation: false,
          collapseSpaces: true,
          dedupe: true,
          sort: true,
        },
      },
      {
        slug: "color-tools",
        defaults: { color: "#F4A261", name: "Marigold" },
        nonDefault: { color: "#2A9D8F", name: "Teal" },
        nonDefaultValues: { color: "#2A9D8F", name: "Teal" },
        input: { type: "none" },
      },
      {
        slug: "palette-generator",
        defaults: { base: "#F4A261", harmony: "complementary", steps: 5 },
        nonDefault: { base: "#2A9D8F", harmony: "triadic", steps: "9" },
        nonDefaultValues: { base: "#2A9D8F", harmony: "triadic", steps: 9 },
        input: { type: "none" },
      },
      {
        slug: "contrast-checker",
        defaults: { foreground: "#111111", background: "#F4F0E8" },
        nonDefault: { foreground: "#FFFFFF", background: "#000000" },
        nonDefaultValues: { foreground: "#FFFFFF", background: "#000000" },
        input: { type: "none" },
      },
      {
        slug: "csv-to-json",
        defaults: { delimiter: ",", inferTypes: false },
        nonDefault: { delimiter: ";", inferTypes: "true" },
        nonDefaultValues: { delimiter: ";", inferTypes: true },
      },
      {
        slug: "json-to-csv",
        defaults: { delimiter: "," },
        nonDefault: { delimiter: "semicolon" },
        nonDefaultValues: { delimiter: ";" },
      },
      {
        slug: "json-format",
        tool: "json-formatter",
        impl: "json-formatter",
        defaults: { indent: "2", minify: false },
        nonDefault: { indent: "4", minify: "true" },
        nonDefaultValues: { indent: "4", minify: true },
      },
      {
        slug: "bmi-calculator",
        defaults: { units: "metric", height: 175, weight: 70 },
        nonDefault: { units: "imperial", height: "69", weight: "154" },
        nonDefaultValues: { units: "imperial", height: 69, weight: 154 },
        input: { type: "none" },
      },
      {
        slug: "loan-calculator",
        defaults: { principal: 300000, annualRate: 6, years: 30, extraPayment: 0 },
        nonDefault: {
          principal: "250000",
          annualRate: "4.5",
          years: "15",
          extraPayment: "100",
        },
        nonDefaultValues: { principal: 250000, annualRate: 4.5, years: 15, extraPayment: 100 },
        input: { type: "none" },
      },
      {
        slug: "timezone-converter",
        defaults: { date: "2026-01-15", time: "15:00", sourceZone: "UTC", zones: "" },
        nonDefault: {
          date: "2026-07-04",
          time: "09:30",
          sourceZone: "Asia/Tokyo",
          zones: "Europe/London",
        },
        nonDefaultValues: {
          date: "2026-07-04",
          time: "09:30",
          sourceZone: "Asia/Tokyo",
          zones: "Europe/London",
        },
        input: { type: "none" },
      },
      {
        slug: "oven-temperature-converter",
        tool: "temperature-converter",
        impl: "temperature-converter",
        defaults: { temperature: 180, unit: "c" },
        nonDefault: { temperature: "350", unit: "f" },
        nonDefaultValues: { temperature: 350, unit: "f" },
        input: { type: "none" },
      },
      {
        slug: "unit-converter",
        defaults: { category: "length", value: 1, fromUnit: "m", toUnit: "ft" },
        nonDefault: { category: "mass", value: "2.5", fromUnit: "kg", toUnit: "lb" },
        nonDefaultValues: { category: "mass", value: 2.5, fromUnit: "kg", toUnit: "lb" },
        input: { type: "none" },
      },
      {
        slug: "password-generator",
        defaults: {
          mode: "password",
          length: 20,
          uppercase: true,
          lowercase: true,
          digits: true,
          symbols: true,
          excludeAmbiguous: false,
        },
        nonDefault: {
          length: "32",
          uppercase: "false",
          lowercase: "true",
          digits: "true",
          symbols: "false",
          excludeAmbiguous: "true",
        },
        nonDefaultValues: {
          mode: "password",
          length: 32,
          uppercase: false,
          lowercase: true,
          digits: true,
          symbols: false,
          excludeAmbiguous: true,
        },
        input: { type: "none" },
      },
      {
        slug: "passphrase-generator",
        tool: "passphrase-generator",
        impl: "password-generator",
        defaults: { mode: "passphrase", words: 4, separator: "-", capitalize: false },
        nonDefault: { words: "6", separator: " ", capitalize: "true" },
        nonDefaultValues: { mode: "passphrase", words: 6, separator: " ", capitalize: true },
        input: { type: "none" },
      },
      {
        slug: "baking-pan-converter",
        defaults: { shape: "round", diameter: 20, depth: 5 },
        nonDefault: { shape: "square", diameter: "23", depth: "7.5" },
        nonDefaultValues: { shape: "square", diameter: 23, depth: 7.5 },
        input: { type: "none" },
      },
      {
        slug: "recipe-scaler",
        defaults: { fromServings: 4, toServings: 6 },
        nonDefault: { fromServings: "2", toServings: "9" },
        nonDefaultValues: { fromServings: 2, toServings: 9 },
      },
      {
        slug: "tdee-calculator",
        defaults: { sex: "male", age: 30, height: 180, weight: 80, activity: "moderate" },
        nonDefault: { sex: "female", age: "42", height: "165", weight: "60", activity: "active" },
        nonDefaultValues: {
          sex: "female",
          age: 42,
          height: 165,
          weight: 60,
          activity: "active",
        },
        input: { type: "none" },
      },
      {
        slug: "number-base-converter",
        defaults: { value: "255", fromBase: 10, toBase: 16 },
        nonDefault: { value: "ff", fromBase: "16", toBase: "2" },
        nonDefaultValues: { value: "ff", fromBase: 16, toBase: 2 },
        input: { type: "none" },
      },
      {
        slug: "px-to-rem",
        defaults: { value: 16, unit: "px", root: 16, parent: 16 },
        nonDefault: { value: "2", unit: "rem", root: "20", parent: "24" },
        nonDefaultValues: { value: 2, unit: "rem", root: 20, parent: 24 },
        input: { type: "none" },
      },
      {
        slug: "regex-tester",
        defaults: { pattern: "\\d{4}", flags: "g", replacement: "[$&]" },
        nonDefault: { pattern: "(\\w+)", flags: "gi", replacement: "<$1>" },
        nonDefaultValues: { pattern: "(\\w+)", flags: "gi", replacement: "<$1>" },
      },
      {
        slug: "slug-generator",
        defaults: { separator: "-" },
        nonDefault: { separator: "_" },
        nonDefaultValues: { separator: "_" },
      },
      {
        slug: "sql-formatter",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
      },
      {
        slug: "css-pattern-generator",
        defaults: {
          pattern: "dots",
          size: 12,
          foreground: "#111111",
          background: "#F4F0E8",
        },
        nonDefault: {
          pattern: "stripes",
          size: "32",
          foreground: "#2A9D8F",
          background: "#FFFFFF",
        },
        nonDefaultValues: {
          pattern: "stripes",
          size: 32,
          foreground: "#2A9D8F",
          background: "#FFFFFF",
        },
        input: { type: "none" },
      },
      {
        slug: "color-blindness-simulator",
        defaults: { simulation: "all" },
        nonDefault: { simulation: "tritanopia" },
        nonDefaultValues: { simulation: "tritanopia" },
      },
      {
        slug: "svg-optimizer",
        defaults: { stripMetadata: true },
        nonDefault: { stripMetadata: "false" },
        nonDefaultValues: { stripMetadata: false },
      },
      {
        slug: "pdf-compare",
        defaults: {
          mode: "summary",
          dpi: 96,
          includeUnchanged: false,
          outputName: "comparison.pdf",
        },
        nonDefault: {
          mode: "difference",
          dpi: "120",
          includeUnchanged: "true",
          outputName: "diff.pdf",
        },
        nonDefaultValues: {
          mode: "difference",
          dpi: 120,
          includeUnchanged: true,
          outputName: "diff.pdf",
        },
        input: { type: "files", tokens: ["pdf"], count: 2 },
      },
      {
        slug: "pdf-to-images",
        defaults: { format: "png", dpi: 150, pages: "all", quality: 90, prefix: "page" },
        nonDefault: {
          format: "jpeg",
          dpi: "300",
          pages: "1-2",
          quality: "80",
          prefix: "slide",
        },
        nonDefaultValues: {
          format: "jpeg",
          dpi: 300,
          pages: "1-2",
          quality: 80,
          prefix: "slide",
        },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "folder-inspector",
        defaults: { sortBy: "count" },
        nonDefault: { sortBy: "size" },
        nonDefaultValues: { sortBy: "size" },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "svg-to-png",
        defaults: { width: 512, height: 512, background: "#FFFFFF", transparent: true },
        nonDefault: {
          width: "1024",
          height: "0",
          background: "#000000",
          transparent: "false",
        },
        nonDefaultValues: {
          width: 1024,
          height: 0,
          background: "#000000",
          transparent: false,
        },
        input: { type: "files", tokens: ["svg"], count: 1 },
      },
      {
        slug: "qr-scanner",
        defaults: { payload: "" },
        nonDefault: { payload: "https://example.com" },
        nonDefaultValues: { payload: "https://example.com" },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "exif-viewer",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "exif-remover",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "decrypt-file",
        defaults: { passphrase: "" },
        nonDefault: { passphrase: "hunter2" },
        nonDefaultValues: { passphrase: "hunter2" },
        input: { type: "files", tokens: ["any"], count: 1 },
      },
      {
        slug: "encrypt-file",
        defaults: { passphrase: "" },
        nonDefault: { passphrase: "hunter2" },
        nonDefaultValues: { passphrase: "hunter2" },
        input: { type: "files", tokens: ["any"], count: 1 },
      },
      {
        slug: "hash-generate",
        defaults: { source: "auto", algorithm: "SHA-256", secret: "" },
        nonDefault: { source: "file", algorithm: "SHA-512", secret: "pepper" },
        nonDefaultValues: { source: "file", algorithm: "SHA-512", secret: "pepper" },
      },
      {
        slug: "word-count",
        defaults: { wpm: 200 },
        nonDefault: { wpm: "350" },
        nonDefaultValues: { wpm: 350 },
      },
      {
        slug: "base64",
        defaults: { mode: "encode", urlSafe: false, dataUrl: false },
        nonDefault: { mode: "decode", urlSafe: "true", dataUrl: "on" },
        nonDefaultValues: { mode: "decode", urlSafe: true, dataUrl: true },
      },
      {
        slug: "url-encoder",
        defaults: {
          text: "a b&c",
          direction: "encode",
          mode: "component",
          spaceAsPlus: false,
        },
        nonDefault: { mode: "full", spaceAsPlus: "true" },
        nonDefaultValues: {
          text: "a b&c",
          direction: "encode",
          mode: "full",
          spaceAsPlus: true,
        },
      },
      {
        slug: "url-decoder",
        impl: "url-encoder",
        defaults: {
          text: "a%20b%2Bc",
          direction: "decode",
          mode: "component",
          plusAsSpace: true,
        },
        nonDefault: { mode: "full", plusAsSpace: "false" },
        nonDefaultValues: {
          text: "a%20b%2Bc",
          direction: "decode",
          mode: "full",
          plusAsSpace: false,
        },
      },
      {
        slug: "uuid-generator",
        defaults: { version: "v4", count: 5 },
        nonDefault: { version: "v7", count: "3" },
        nonDefaultValues: { version: "v7", count: 3 },
        input: { type: "none" },
      },
      {
        slug: "csv-cleaner",
        defaults: {
          delimiter: ",",
          trim: true,
          dropEmpty: true,
          dedupe: true,
          rename: "",
          splitColumns: "",
          splitDelimiter: "|",
        },
        nonDefault: {
          delimiter: "semicolon",
          trim: "false",
          dropEmpty: "false",
          dedupe: "false",
          rename: "person,role",
          splitColumns: "tags",
          splitDelimiter: "/",
        },
        nonDefaultValues: {
          delimiter: ";",
          trim: false,
          dropEmpty: false,
          dedupe: false,
          rename: "person,role",
          splitColumns: "tags",
          splitDelimiter: "/",
        },
      },
      {
        slug: "text-diff",
        tool: "text-diff",
        impl: "diff-checker",
        defaults: { before: "", after: "", ignoreWhitespace: false },
        nonDefault: {
          before: "old line",
          after: "new line",
          ignoreWhitespace: "true",
        },
        nonDefaultValues: {
          before: "old line",
          after: "new line",
          ignoreWhitespace: true,
        },
        input: { type: "none" },
      },
      {
        slug: "flashcards",
        defaults: { separator: "|" },
        nonDefault: { separator: "::" },
        nonDefaultValues: { separator: "::" },
      },
      {
        slug: "lorem-ipsum",
        defaults: { paragraphs: 3, sentencesPerParagraph: 4 },
        nonDefault: { paragraphs: "2", sentencesPerParagraph: "6" },
        nonDefaultValues: { paragraphs: 2, sentencesPerParagraph: 6 },
        input: { type: "none" },
      },
      {
        slug: "markdown-preview",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
      },
      {
        slug: "markdown-to-html",
        defaults: { title: "Field Notes" },
        nonDefault: { title: "Release Notes" },
        nonDefaultValues: { title: "Release Notes" },
      },
      {
        slug: "reading-time",
        defaults: { wpm: 200, speakingWpm: 130 },
        nonDefault: { wpm: "250", speakingWpm: "150" },
        nonDefaultValues: { wpm: 250, speakingWpm: 150 },
      },
      {
        slug: "text-redactor",
        defaults: {
          redactEmails: true,
          redactPhones: true,
          redactCards: true,
          redactNames: true,
        },
        nonDefault: {
          redactEmails: "false",
          redactPhones: "off",
          redactCards: "0",
          redactNames: "true",
        },
        nonDefaultValues: {
          redactEmails: false,
          redactPhones: false,
          redactCards: false,
          redactNames: true,
        },
      },
      {
        slug: "border-radius",
        defaults: {
          mode: "rounded",
          unit: "px",
          topLeft: 12,
          topRight: 4,
          bottomRight: 12,
          bottomLeft: 4,
        },
        nonDefault: {
          mode: "organic",
          unit: "%",
          topLeft: "30",
          topRight: "20",
          bottomRight: "10",
          bottomLeft: "5",
        },
        nonDefaultValues: {
          mode: "organic",
          unit: "%",
          topLeft: 30,
          topRight: 20,
          bottomRight: 10,
          bottomLeft: 5,
        },
        input: { type: "none" },
      },
      {
        slug: "css-shadow",
        defaults: { inset: false },
        nonDefault: { inset: "true" },
        nonDefaultValues: { inset: true },
      },
      {
        slug: "gradient-generator",
        defaults: {
          type: "linear",
          angle: 135,
          shape: "circle",
          position: "center",
          colors: "#F4A261, #E76F51",
        },
        nonDefault: {
          type: "radial",
          angle: "45",
          shape: "ellipse",
          position: "50% 40%",
          colors: "red, blue",
        },
        nonDefaultValues: {
          type: "radial",
          angle: 45,
          shape: "ellipse",
          position: "50% 40%",
          colors: "red, blue",
        },
        input: { type: "none" },
      },
      {
        slug: "type-scale",
        defaults: { base: 16, ratio: 1.25, steps: 6 },
        nonDefault: { base: "18", ratio: "1.333", steps: "8" },
        nonDefaultValues: { base: 18, ratio: 1.333, steps: 8 },
        input: { type: "none" },
      },
      {
        slug: "age-calculator",
        defaults: { birthDate: "1990-04-12", asOf: "" },
        nonDefault: { birthDate: "2000-02-29", asOf: "2026-12-04" },
        nonDefaultValues: { birthDate: "2000-02-29", asOf: "2026-12-04" },
        input: { type: "none" },
      },
      {
        slug: "date-difference",
        defaults: { start: "2026-01-01", end: "2026-02-01", businessDays: true },
        nonDefault: { start: "2024-02-28", end: "2024-03-01", businessDays: "false" },
        nonDefaultValues: { start: "2024-02-28", end: "2024-03-01", businessDays: false },
        input: { type: "none" },
      },
      {
        slug: "fuel-economy-converter",
        defaults: {
          value: 30,
          fromUnit: "us-mpg",
          distance: 0,
          distanceUnit: "km",
          fuelPrice: 0,
          priceUnit: "liter",
        },
        nonDefault: {
          value: "40",
          fromUnit: "uk-mpg",
          distance: "120",
          distanceUnit: "mi",
          fuelPrice: "4",
          priceUnit: "us-gallon",
        },
        nonDefaultValues: {
          value: 40,
          fromUnit: "uk-mpg",
          distance: 120,
          distanceUnit: "mi",
          fuelPrice: 4,
          priceUnit: "us-gallon",
        },
        input: { type: "none" },
      },
      {
        slug: "pace-calculator",
        defaults: {
          mode: "time",
          distance: 10,
          distanceUnit: "km",
          hours: 0,
          minutes: 50,
          seconds: 0,
          pace: "5:00",
        },
        nonDefault: {
          mode: "pace",
          distance: "6.2",
          distanceUnit: "mi",
          hours: "1",
          minutes: "20",
          seconds: "30",
          pace: "8:00",
        },
        nonDefaultValues: {
          mode: "pace",
          distance: 6.2,
          distanceUnit: "mi",
          hours: 1,
          minutes: 20,
          seconds: 30,
          pace: "8:00",
        },
        input: { type: "none" },
      },
      {
        slug: "percentage-calculator",
        defaults: { mode: "of", percent: 20, value: 250, from: 80, to: 100 },
        nonDefault: { mode: "change", percent: "12.5", value: "80", from: "100", to: "125" },
        nonDefaultValues: { mode: "change", percent: 12.5, value: 80, from: 100, to: 125 },
        input: { type: "none" },
      },
      {
        slug: "random-picker",
        defaults: { items: "Alice\nBob\nCara", count: 1, showOrder: false },
        nonDefault: { items: "A\nB", count: "2", showOrder: "true" },
        nonDefaultValues: { items: "A\nB", count: 2, showOrder: true },
        input: { type: "none" },
      },
      {
        slug: "roi-calculator",
        defaults: { initial: 1000, final: 1500, years: 3 },
        nonDefault: { initial: "2000", final: "3000", years: "5" },
        nonDefaultValues: { initial: 2000, final: 3000, years: 5 },
        input: { type: "none" },
      },
      {
        slug: "roman-numeral-converter",
        defaults: { mode: "number-to-roman", value: "2026" },
        nonDefault: { mode: "roman-to-number", value: "MMXXVI" },
        nonDefaultValues: { mode: "roman-to-number", value: "MMXXVI" },
        input: { type: "none" },
      },
      {
        slug: "salary-converter",
        tool: "salary-calculator",
        impl: "salary-calculator",
        defaults: {
          mode: "hourly",
          hourlyRate: 30,
          annualSalary: 62400,
          hoursPerWeek: 40,
          weeksPerYear: 52,
        },
        nonDefault: {
          mode: "annual",
          hourlyRate: "45",
          annualSalary: "80000",
          hoursPerWeek: "37.5",
          weeksPerYear: "50",
        },
        nonDefaultValues: {
          mode: "annual",
          hourlyRate: 45,
          annualSalary: 80000,
          hoursPerWeek: 37.5,
          weeksPerYear: 50,
        },
        input: { type: "none" },
      },
      {
        slug: "savings-goal",
        defaults: { target: 10000, current: 1000, annualRate: 4, years: 5 },
        nonDefault: { target: "25000", current: "500", annualRate: "6.5", years: "10" },
        nonDefaultValues: { target: 25000, current: 500, annualRate: 6.5, years: 10 },
        input: { type: "none" },
      },
      {
        slug: "typography-converter",
        defaults: { value: 16, fromUnit: "px", toUnit: "rem", rootSize: 16, parentSize: 16 },
        nonDefault: {
          value: "24",
          fromUnit: "pt",
          toUnit: "em",
          rootSize: "20",
          parentSize: "18",
        },
        nonDefaultValues: {
          value: 24,
          fromUnit: "pt",
          toUnit: "em",
          rootSize: 20,
          parentSize: 18,
        },
        input: { type: "none" },
      },
      {
        slug: "unit-price",
        defaults: { priceA: 4, sizeA: 500, unitA: "g", priceB: 5.4, sizeB: 750, unitB: "g" },
        nonDefault: {
          priceA: "3",
          sizeA: "750",
          unitA: "ml",
          priceB: "2.5",
          sizeB: "2",
          unitB: "l",
        },
        nonDefaultValues: {
          priceA: 3,
          sizeA: 750,
          unitA: "ml",
          priceB: 2.5,
          sizeB: 2,
          unitB: "l",
        },
        input: { type: "none" },
      },
      {
        slug: "vat-calculator",
        defaults: { amount: 100, rate: 20, mode: "add" },
        nonDefault: { amount: "250", rate: "7.5", mode: "remove" },
        nonDefaultValues: { amount: 250, rate: 7.5, mode: "remove" },
        input: { type: "none" },
      },
      {
        slug: "profit-margin",
        defaults: { cost: 60, price: 100 },
        nonDefault: { cost: "45", price: "90" },
        nonDefaultValues: { cost: 45, price: 90 },
        input: { type: "none" },
      },
      {
        slug: "tip-split",
        defaults: { bill: 120, tipPercent: 18, people: 4, taxPercent: 0 },
        nonDefault: { bill: "85", tipPercent: "15", people: "3", taxPercent: "8.5" },
        nonDefaultValues: { bill: 85, tipPercent: 15, people: 3, taxPercent: 8.5 },
        input: { type: "none" },
      },
      {
        slug: "brine-calculator",
        defaults: { mode: "wet", water: 1, salt: 5, food: 0 },
        nonDefault: { mode: "dry", water: "2", salt: "3.5", food: "1200" },
        nonDefaultValues: { mode: "dry", water: 2, salt: 3.5, food: 1200 },
        input: { type: "none" },
      },
      {
        slug: "butter-converter",
        defaults: { amount: 1, unit: "sticks" },
        nonDefault: { amount: "2.5", unit: "tbsp" },
        nonDefaultValues: { amount: 2.5, unit: "tbsp" },
        input: { type: "none" },
      },
      {
        slug: "coffee-ratio",
        defaults: { coffee: 18, ratio: "1:16", water: 0 },
        nonDefault: { coffee: "22", ratio: "1:17", water: "400" },
        nonDefaultValues: { coffee: 22, ratio: "1:17", water: 400 },
        input: { type: "none" },
      },
      {
        slug: "cooking-time",
        defaults: { food: "chicken", weight: 1.5, temperature: 200 },
        nonDefault: { food: "lamb", weight: "2.2", temperature: "180" },
        nonDefaultValues: { food: "lamb", weight: 2.2, temperature: 180 },
        input: { type: "none" },
      },
      {
        slug: "grocery-scaler",
        defaults: { factor: 2 },
        nonDefault: { factor: "1.5" },
        nonDefaultValues: { factor: 1.5 },
        input: { type: "text" },
      },
      {
        slug: "ingredient-converter",
        defaults: { ingredient: "flour", amount: 1, unit: "cups" },
        nonDefault: { ingredient: "sugar", amount: "2", unit: "tbsp" },
        nonDefaultValues: { ingredient: "sugar", amount: 2, unit: "tbsp" },
        input: { type: "none" },
      },
      {
        slug: "pizza-dough",
        defaults: { balls: 4, ballWeight: 250, hydration: 65, salt: 2.5, yeast: 0.5 },
        nonDefault: {
          balls: "6",
          ballWeight: "280",
          hydration: "70",
          salt: "2",
          yeast: "0.3",
        },
        nonDefaultValues: { balls: 6, ballWeight: 280, hydration: 70, salt: 2, yeast: 0.3 },
        input: { type: "none" },
      },
      {
        slug: "serving-planner",
        defaults: { guests: 12, sides: 2, buffer: 10 },
        nonDefault: { guests: "20", sides: "3", buffer: "15" },
        nonDefaultValues: { guests: 20, sides: 3, buffer: 15 },
        input: { type: "none" },
      },
      {
        slug: "sourdough-hydration",
        defaults: { flour: 500, hydration: 75, starter: 100, starterHydration: 100, salt: 2 },
        nonDefault: {
          flour: "700",
          hydration: "80",
          starter: "150",
          starterHydration: "50",
          salt: "1.8",
        },
        nonDefaultValues: {
          flour: 700,
          hydration: 80,
          starter: 150,
          starterHydration: 50,
          salt: 1.8,
        },
        input: { type: "none" },
      },
      {
        slug: "body-fat-calculator",
        defaults: { sex: "male", height: 180, waist: 85, neck: 38, hip: 95, weight: 80 },
        nonDefault: {
          sex: "female",
          height: "165",
          waist: "75",
          neck: "32",
          hip: "100",
          weight: "60",
        },
        nonDefaultValues: {
          sex: "female",
          height: 165,
          waist: 75,
          neck: 32,
          hip: 100,
          weight: 60,
        },
        input: { type: "none" },
      },
      {
        slug: "heart-rate-zones",
        defaults: { method: "age", age: 30, maxHr: 190, restingHr: 0 },
        nonDefault: { method: "max", age: "42", maxHr: "200", restingHr: "55" },
        nonDefaultValues: { method: "max", age: 42, maxHr: 200, restingHr: 55 },
        input: { type: "none" },
      },
      {
        slug: "macro-calculator",
        defaults: { calories: 2200, protein: 30, carbs: 40, fat: 30 },
        nonDefault: { calories: "1800", protein: "40", carbs: "30", fat: "30" },
        nonDefaultValues: { calories: 1800, protein: 40, carbs: 30, fat: 30 },
        input: { type: "none" },
      },
      {
        slug: "one-rep-max",
        defaults: { weight: 100, reps: 5 },
        nonDefault: { weight: "80", reps: "8" },
        nonDefaultValues: { weight: 80, reps: 8 },
        input: { type: "none" },
      },
      {
        slug: "pregnancy-due-date",
        defaults: { method: "lmp", date: "2026-01-01" },
        nonDefault: { method: "conception", date: "2026-01-15" },
        nonDefaultValues: { method: "conception", date: "2026-01-15" },
        input: { type: "none" },
      },
      {
        slug: "sleep-calculator",
        defaults: { mode: "wake", wakeTime: "07:00", bedtime: "23:00", cycles: 6 },
        nonDefault: {
          mode: "bedtime",
          wakeTime: "06:30",
          bedtime: "22:30",
          cycles: "5",
        },
        nonDefaultValues: { mode: "bedtime", wakeTime: "06:30", bedtime: "22:30", cycles: 5 },
        input: { type: "none" },
      },
      {
        slug: "invoice-generator",
        defaults: {
          clientName: "Acme Studio",
          invoiceNumber: "INV-104",
          date: "2026-12-04",
          lineItems: [
            { description: "Brand design", quantity: 1, unitPrice: 1200 },
            { description: "Hosting", quantity: 12, unitPrice: 15 },
            { description: "Photo license", quantity: 3, unitPrice: 45 },
          ],
          taxPercent: 20,
          discountPercent: 0,
          notes: "Thank you. Payment due within 14 days.",
        },
        nonDefault: {
          clientName: "Northwind",
          invoiceNumber: "INV 7",
          date: "2027-02-03",
          lineItems: "Consulting | 2.5 | 400\nTravel | 1 | 125.50",
          taxPercent: "7.5",
          discountPercent: "5",
          notes: "Pay in 30 days.",
        },
        nonDefaultValues: {
          clientName: "Northwind",
          invoiceNumber: "INV 7",
          date: "2027-02-03",
          lineItems: [
            { description: "Consulting", quantity: 2.5, unitPrice: 400 },
            { description: "Travel", quantity: 1, unitPrice: 125.5 },
          ],
          taxPercent: 7.5,
          discountPercent: 5,
          notes: "Pay in 30 days.",
        },
        input: { type: "none" },
      },
      {
        slug: "quote-generator",
        defaults: {
          clientName: "Acme Studio",
          quoteNumber: "Q-104",
          date: "2026-12-04",
          validityDays: 30,
          lineItems: [
            { description: "Website redesign", quantity: 1, unitPrice: 4800 },
            { description: "Copywriting", quantity: 6, unitPrice: 150 },
            { description: "Launch support", quantity: 2, unitPrice: 300 },
          ],
          taxPercent: 0,
          discountPercent: 0,
          notes: "Prices are valid until the date above.",
        },
        nonDefault: {
          clientName: "Northwind",
          quoteNumber: "Q 7",
          date: "2027-01-31",
          validityDays: "45",
          lineItems: "Discovery | 3 | 250\nRetainer | 1 | 900",
          taxPercent: "8.25",
          discountPercent: "10",
          notes: "Includes two revision rounds.",
        },
        nonDefaultValues: {
          clientName: "Northwind",
          quoteNumber: "Q 7",
          date: "2027-01-31",
          validityDays: 45,
          lineItems: [
            { description: "Discovery", quantity: 3, unitPrice: 250 },
            { description: "Retainer", quantity: 1, unitPrice: 900 },
          ],
          taxPercent: 8.25,
          discountPercent: 10,
          notes: "Includes two revision rounds.",
        },
        input: { type: "none" },
      },
      {
        slug: "receipt-generator",
        defaults: {
          payer: "Jordan Lee",
          amount: 250,
          date: "2026-12-04",
          method: "card",
          note: "Payment in full for December.",
        },
        nonDefault: {
          payer: "Riley Chen",
          amount: "1250.50",
          date: "2027-03-09",
          method: "bank transfer",
          note: "Balance settled.",
        },
        nonDefaultValues: {
          payer: "Riley Chen",
          amount: 1250.5,
          date: "2027-03-09",
          method: "bank transfer",
          note: "Balance settled.",
        },
        input: { type: "none" },
      },
      {
        slug: "step-stride",
        defaults: { steps: 10000, stride: 0.75, strideUnit: "m", height: 175, outputUnit: "km" },
        nonDefault: {
          steps: "5000",
          stride: "70",
          strideUnit: "cm",
          height: "180",
          outputUnit: "mi",
        },
        nonDefaultValues: {
          steps: 5000,
          stride: 70,
          strideUnit: "cm",
          height: 180,
          outputUnit: "mi",
        },
        input: { type: "none" },
      },
      {
        slug: "waist-to-height",
        defaults: { waist: 80, height: 175 },
        nonDefault: { waist: "90", height: "180" },
        nonDefaultValues: { waist: 90, height: 180 },
        input: { type: "none" },
      },
      {
        slug: "water-intake",
        defaults: { weight: 70, exercise: 60, climate: "temperate" },
        nonDefault: { weight: "85", exercise: "30", climate: "hot" },
        nonDefaultValues: { weight: 85, exercise: 30, climate: "hot" },
        input: { type: "none" },
      },
      {
        slug: "encrypt-text",
        impl: "encryptor",
        defaults: { text: "", passphrase: "" },
        nonDefault: {
          text: "A launch code for the archive.",
          passphrase: "another paper lantern",
        },
        nonDefaultValues: {
          text: "A launch code for the archive.",
          passphrase: "another paper lantern",
        },
      },
      {
        slug: "decrypt-text",
        impl: "encryptor",
        defaults: { text: "", passphrase: "" },
        nonDefault: {
          text: "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A==",
          passphrase: "paper lantern",
        },
        nonDefaultValues: {
          text: "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A==",
          passphrase: "paper lantern",
        },
      },
      {
        slug: "jwt-decoder",
        defaults: { text: "", secret: "" },
        nonDefault: {
          text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.c2ln",
          secret: "liteutils-demo",
        },
        nonDefaultValues: {
          text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.c2ln",
          secret: "liteutils-demo",
        },
      },
      {
        slug: "jwt-inspect",
        impl: "jwt-decoder",
        defaults: { text: "", secret: "" },
        nonDefault: {
          text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIifQ.c2ln",
          secret: "another demo secret",
        },
        nonDefaultValues: {
          text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIifQ.c2ln",
          secret: "another demo secret",
        },
      },
      {
        slug: "totp-generator",
        defaults: { secret: "JBSWY3DPEHPK3PXP" },
        nonDefault: { secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" },
        nonDefaultValues: { secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" },
        input: { type: "none" },
      },
      {
        slug: "qr-generator",
        defaults: {
          mode: "url",
          text: "Liteutils keeps this QR local.",
          url: "https://liteutils.site",
          wifiSsid: "Liteutils",
          wifiPassword: "local-only",
          wifiSecurity: "WPA",
          wifiHidden: false,
          size: 512,
          errorCorrection: "M",
        },
        nonDefault: {
          mode: "wifi",
          wifiSsid: "Cafe;Guest",
          wifiPassword: "pa:ss",
          wifiSecurity: "WEP",
          wifiHidden: "true",
          size: "256",
          errorCorrection: "H",
        },
        nonDefaultValues: {
          mode: "wifi",
          text: "Liteutils keeps this QR local.",
          url: "https://liteutils.site",
          wifiSsid: "Cafe;Guest",
          wifiPassword: "pa:ss",
          wifiSecurity: "WEP",
          wifiHidden: true,
          size: 256,
          errorCorrection: "H",
        },
        input: { type: "none" },
      },
      {
        slug: "pdf-merge",
        defaults: { outputName: "merged.pdf" },
        nonDefault: { outputName: "bundle.pdf" },
        nonDefaultValues: { outputName: "bundle.pdf" },
        input: { type: "files", tokens: ["pdf"], count: 2 },
      },
      {
        slug: "pdf-split",
        defaults: { mode: "ranges", ranges: "1-2, 3", chunkSize: 2 },
        nonDefault: { mode: "chunks", ranges: "2-4", chunkSize: "5" },
        nonDefaultValues: { mode: "chunks", ranges: "2-4", chunkSize: 5 },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "pdf-compress",
        defaults: { level: "balanced", outputName: "compressed.pdf" },
        nonDefault: { level: "smallest", outputName: "lean.pdf" },
        nonDefaultValues: { level: "smallest", outputName: "lean.pdf" },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "pdf-flatten",
        defaults: { updateAppearances: true, removeMetadata: false, outputName: "flat.pdf" },
        nonDefault: {
          updateAppearances: "false",
          removeMetadata: "true",
          outputName: "locked.pdf",
        },
        nonDefaultValues: {
          updateAppearances: false,
          removeMetadata: true,
          outputName: "locked.pdf",
        },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "pdf-page-numbers",
        defaults: {
          format: "Page {page} of {pages}",
          position: "bottom-center",
          startPage: 1,
          startNumber: 1,
          fontSize: 10,
          margin: 24,
          color: "#211D17",
          outputName: "numbered.pdf",
        },
        nonDefault: {
          format: "{page}/{pages}",
          position: "top-right",
          startPage: "2",
          startNumber: "5",
          fontSize: "12",
          margin: "36",
          color: "#2A9D8F",
          outputName: "paged.pdf",
        },
        nonDefaultValues: {
          format: "{page}/{pages}",
          position: "top-right",
          startPage: 2,
          startNumber: 5,
          fontSize: 12,
          margin: 36,
          color: "#2A9D8F",
          outputName: "paged.pdf",
        },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "pdf-watermark",
        defaults: {
          text: "DRAFT",
          angle: 45,
          opacity: 20,
          size: 64,
          color: "#B23A2E",
          outputName: "watermarked.pdf",
        },
        nonDefault: {
          text: "CONFIDENTIAL",
          angle: "-30",
          opacity: "60",
          size: "48",
          color: "#1F3A68",
          outputName: "stamped.pdf",
        },
        nonDefaultValues: {
          text: "CONFIDENTIAL",
          angle: -30,
          opacity: 60,
          size: 48,
          color: "#1F3A68",
          outputName: "stamped.pdf",
        },
        input: { type: "files", tokens: ["pdf"], count: 1 },
      },
      {
        slug: "images-to-pdf",
        defaults: {
          pageSize: "a4",
          orientation: "auto",
          fit: "contain",
          margin: 24,
          background: "#FFFFFF",
          outputName: "images.pdf",
        },
        nonDefault: {
          pageSize: "letter",
          orientation: "landscape",
          fit: "cover",
          margin: "0",
          background: "#1F3A68",
          outputName: "album.pdf",
        },
        nonDefaultValues: {
          pageSize: "letter",
          orientation: "landscape",
          fit: "cover",
          margin: 0,
          background: "#1F3A68",
          outputName: "album.pdf",
        },
        input: { type: "files", tokens: ["image"], count: 2 },
      },
      {
        slug: "image-convert",
        defaults: { format: "webp", quality: 90 },
        nonDefault: { format: "avif", quality: "35" },
        nonDefaultValues: { format: "avif", quality: 35 },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "image-compress",
        defaults: { format: "webp", quality: 75 },
        nonDefault: { format: "jpeg", quality: "42" },
        nonDefaultValues: { format: "jpeg", quality: 42 },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "image-rotate",
        defaults: { angle: 90, flipHorizontal: false, flipVertical: false },
        nonDefault: { angle: "-45", flipHorizontal: "true", flipVertical: "on" },
        nonDefaultValues: { angle: -45, flipHorizontal: true, flipVertical: true },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "image-watermark",
        defaults: { text: "© Liteutils", opacity: 40, corner: "bottom-right", size: 5 },
        nonDefault: { text: "DRAFT", opacity: "70", corner: "top-left", size: "12" },
        nonDefaultValues: { text: "DRAFT", opacity: 70, corner: "top-left", size: 12 },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "batch-images",
        defaults: {
          archiveName: "batch-images.zip",
          format: "webp",
          maxWidth: 1600,
          quality: 80,
        },
        nonDefault: {
          archiveName: "web.zip",
          format: "jpeg",
          maxWidth: "640",
          quality: "50",
        },
        nonDefaultValues: {
          archiveName: "web.zip",
          format: "jpeg",
          maxWidth: 640,
          quality: 50,
        },
        input: { type: "files", tokens: ["image"], count: 2 },
      },
      {
        slug: "image-compare",
        defaults: { mode: "side-by-side", gap: 16 },
        nonDefault: { mode: "difference", gap: "0" },
        nonDefaultValues: { mode: "difference", gap: 0 },
        input: { type: "files", tokens: ["image"], count: 2 },
      },
      {
        slug: "image-palette",
        defaults: { colors: 6 },
        nonDefault: { colors: "3" },
        nonDefaultValues: { colors: 3 },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "remove-background",
        defaults: { tolerance: 24 },
        nonDefault: { tolerance: "42" },
        nonDefaultValues: { tolerance: 42 },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "favicon-generator",
        defaults: { letter: "L", background: "#E4572E", shape: "rounded" },
        nonDefault: { letter: "ACME", background: "#e4572e", shape: "circle" },
        nonDefaultValues: { letter: "ACME", background: "#E4572E", shape: "circle" },
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "image-to-base64",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
        input: { type: "files", tokens: ["image"], count: 1 },
      },
      {
        slug: "zip-create",
        defaults: { archiveName: "archive.zip", level: "6" },
        nonDefault: { archiveName: "desk-bundle.zip", level: "9" },
        nonDefaultValues: { archiveName: "desk-bundle.zip", level: "9" },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "zip-tool",
        defaults: { entries: "" },
        nonDefault: { entries: "[x] notes/readme.txt" },
        nonDefaultValues: { entries: "[x] notes/readme.txt" },
        input: { type: "files", tokens: ["zip"], count: 1 },
      },
      {
        slug: "zip-browser",
        defaults: { maxEntries: 200 },
        nonDefault: { maxEntries: "50" },
        nonDefaultValues: { maxEntries: 50 },
        input: { type: "files", tokens: ["zip"], count: 1 },
      },
      {
        slug: "batch-rename",
        defaults: {
          pattern: "{name}-{index}.{ext}",
          start: 1,
          padding: 3,
          archiveName: "renamed.zip",
        },
        nonDefault: {
          pattern: "trip-{index}.{ext}",
          start: "5",
          padding: "2",
          archiveName: "trip-photos.zip",
        },
        nonDefaultValues: {
          pattern: "trip-{index}.{ext}",
          start: 5,
          padding: 2,
          archiveName: "trip-photos.zip",
        },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "duplicate-files",
        defaults: { algorithm: "SHA-256" },
        nonDefault: { algorithm: "SHA-512" },
        nonDefaultValues: { algorithm: "SHA-512" },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "file-compare",
        defaults: {},
        nonDefault: {},
        nonDefaultValues: {},
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "file-hash",
        defaults: { algorithm: "SHA-256", uppercase: false },
        nonDefault: { algorithm: "SHA-512", uppercase: "true" },
        nonDefaultValues: { algorithm: "SHA-512", uppercase: true },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "hex-viewer",
        defaults: { search: "", bytes: 256 },
        nonDefault: { search: "PK", bytes: "64" },
        nonDefaultValues: { search: "PK", bytes: 64 },
        input: { type: "files", tokens: ["any"], count: 1 },
      },
      {
        slug: "file-inspector",
        defaults: { mode: "inspect" },
        nonDefault: {},
        nonDefaultValues: { mode: "inspect" },
        input: { type: "files", tokens: ["any"], count: 1 },
      },
      {
        slug: "file-type-detector",
        impl: "file-inspector",
        defaults: { mode: "types" },
        nonDefault: {},
        nonDefaultValues: { mode: "types" },
        input: { type: "files", tokens: ["any"], count: 2 },
      },
      {
        slug: "audio-converter",
        defaults: { sampleRate: "keep" },
        nonDefault: { sampleRate: "48000" },
        nonDefaultValues: { sampleRate: "48000" },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "normalize-audio",
        defaults: { targetPeak: -1 },
        nonDefault: { targetPeak: "-3.5" },
        nonDefaultValues: { targetPeak: -3.5 },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "extract-audio",
        defaults: { start: 0, end: 0 },
        nonDefault: { start: "0.2", end: "1.4" },
        nonDefaultValues: { start: 0.2, end: 1.4 },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "audio-waveform",
        defaults: {
          width: 1200,
          height: 320,
          color: "#211D17",
          background: "#F4F0E8",
          transparent: true,
        },
        nonDefault: {
          width: "800",
          height: "200",
          color: "#000000",
          background: "#FFFFFF",
          transparent: "false",
        },
        nonDefaultValues: {
          width: 800,
          height: 200,
          color: "#000000",
          background: "#FFFFFF",
          transparent: false,
        },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "gif-frames",
        defaults: { maxFrames: 120, fps: 2 },
        nonDefault: { maxFrames: "60", fps: "5" },
        nonDefaultValues: { maxFrames: 60, fps: 5 },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "video-to-gif",
        defaults: { start: 0, end: 1.5, fps: 10, width: 320, loop: true },
        nonDefault: { start: "0.2", end: "1", fps: "5", width: "160", loop: "false" },
        nonDefaultValues: { start: 0.2, end: 1, fps: 5, width: 160, loop: false },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "mute-video",
        defaults: { quality: "medium", fps: 30 },
        nonDefault: { quality: "high", fps: "24" },
        nonDefaultValues: { quality: "high", fps: 24 },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "video-converter",
        defaults: { format: "webm", quality: "medium", fps: 30 },
        nonDefault: { format: "mp4", quality: "low", fps: "24" },
        nonDefaultValues: { format: "mp4", quality: "low", fps: 24 },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
      {
        slug: "video-resize",
        defaults: { width: 320, height: 180, fps: 24, quality: "medium" },
        nonDefault: { width: "160", height: "90", fps: "30", quality: "high" },
        nonDefaultValues: { width: 160, height: 90, fps: 30, quality: "high" },
        input: { type: "files", tokens: ["video", "audio"], count: 1 },
      },
    ]

    for (const fixture of fixtures) {
      const byDefault = await normalized([
        { id: "s1", kind: "tool", toolSlug: fixture.slug, options: {} },
      ])
      expect(byDefault.steps[0], fixture.slug).toMatchObject({
        tool: fixture.tool ?? fixture.slug,
        impl: fixture.impl ?? fixture.slug,
        v: 1,
        values: fixture.defaults,
      })

      const custom = await normalized([
        { id: "s1", kind: "tool", toolSlug: fixture.slug, options: fixture.nonDefault },
      ])
      expect(custom.steps[0], fixture.slug).toMatchObject({
        tool: fixture.tool ?? fixture.slug,
        impl: fixture.impl ?? fixture.slug,
        v: 1,
        values: fixture.nonDefaultValues,
      })
      expect(
        planFlow(custom.steps, getTool, fixture.input ?? { type: "text" }).issues,
        fixture.slug,
      ).toEqual([])

      const twice = await normalizeRecipe(custom, recipeCatalog)
      expect(twice, fixture.slug).toEqual(custom)
    }
  })

  it("normalizes v1 gz and plain links and plans them", async () => {
    const starter = STARTER_RECIPES[0]!
    const payload = JSON.stringify({
      name: starter.name,
      createdAt: starter.createdAt,
      steps: starter.steps.map((step) => ({
        kind: step.kind ?? "tool",
        toolSlug: step.toolSlug,
        options: step.options,
      })),
    })
    const gz = gzipSync(new TextEncoder().encode(payload))
    let binary = ""
    for (const byte of gz) binary += String.fromCharCode(byte)
    const gzLink = `gz.${btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")}`
    const decodedGz = decodeShare(gzLink)
    expect(decodedGz?.format).toBe("v1-gz")

    const plainBytes = new TextEncoder().encode(payload)
    let plainBinary = ""
    for (const byte of plainBytes) plainBinary += String.fromCharCode(byte)
    const decodedPlain = decodeShare(btoa(plainBinary))
    expect(decodedPlain?.format).toBe("v1-base64")

    for (const decoded of [decodedGz, decodedPlain]) {
      if (decoded === null) throw new Error("link did not decode")
      const recipe = await normalizeRecipe(decoded.recipe, recipeCatalog)
      expect(recipe.name).toBe(starter.name)
      expect(planFlow(recipe.steps, getTool, asInput(recipe)).issues).toEqual([])
    }
  })

  it("runs a compute step through the web StepRunner", async () => {
    const plan = planFlow(
      [
        {
          id: "compute",
          tool: "compound-interest",
          impl: "compound-interest",
          v: 1,
          values: {},
        },
      ],
      getTool,
      { type: "none" },
    )
    expect(plan.issues).toEqual([])
    const events = await Effect.runPromise(
      runFlow(plan, new Map([["compute", {}]]), [], { fanIn: "stop" }).pipe(
        Stream.runCollect,
        Effect.provideService(StepRunner, makeStepRunner(realExecutor)),
      ),
    )
    const done = events.findLast((event) => event.type === "StepDone")
    expect(done?.type).toBe("StepDone")
    if (done?.type === "StepDone") {
      expect(done.result.primaryText).toContain("$144")
      expect(done.items[0]?.type).toBe("text")
    }
  })

  it("reports an unknown slug as unknown-tool and is idempotent", async () => {
    const unknown = await normalized([
      { id: "s1", kind: "tool", toolSlug: "not-a-real-tool", options: {} },
    ])
    expect(planFlow(unknown.steps, getTool, { type: "text" }).issues[0]?.code).toBe("unknown-tool")

    for (const starter of STARTER_RECIPES) {
      const once = await normalized(starter.steps)
      const twice = await normalizeRecipe(once, recipeCatalog)
      expect(twice, starter.name).toEqual(once)
    }
  })
})

describe("random real-index chains", () => {
  it("plans 200 random 1-5 step chains without throwing", () => {
    let seed = 0x5eed
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647
      return (seed - 1) / 2_147_483_646
    }
    const inputs: ReadonlyArray<FlowInput> = [
      { type: "text" },
      { type: "none" },
      { type: "files", tokens: ["image"], count: 3 },
      { type: "files", tokens: ["pdf"], count: 2 },
      { type: "files", tokens: ["audio"], count: 1 },
    ]
    for (let run = 0; run < 200; run += 1) {
      const length = 1 + Math.floor(random() * 5)
      const steps: Array<RecipeStep> = []
      for (let index = 0; index < length; index += 1) {
        const entry = TOOL_INDEX[Math.floor(random() * TOOL_INDEX.length)]
        if (entry === undefined) continue
        steps.push({
          id: `run-${run}-step-${index}`,
          tool: entry.slug,
          impl: entry.impl,
          v: 1,
          values: {},
          ...(random() < 0.2
            ? { mode: random() < 0.5 ? ("each" as const) : ("all" as const) }
            : {}),
        })
      }
      const input = inputs[Math.floor(random() * inputs.length)] ?? { type: "none" }
      expect(() => planFlow(steps, getTool, input)).not.toThrow()
      const plan = planFlow(steps, getTool, input)
      expect(Array.isArray(plan.issues)).toBe(true)
      expect(plan.output).toBeDefined()
    }
  })
})
