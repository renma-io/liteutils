import { describe, expect, it } from "vitest"
import { B } from "../src/blocks.ts"
import type { Block, Result } from "../src/blocks.ts"
import { defineCompute, defineMeta } from "../src/define.ts"
import type { ComputeContext } from "../src/define.ts"
import { F } from "../src/fields.ts"
import { computeWith, runPresetDefaults } from "../src/testing.ts"

const now = new Date(2026, 11, 6, 9, 5, 0)

const resultOf = (values: unknown): Result => {
  const text = JSON.stringify(values) ?? String(values)
  return { blocks: [B.json(values)], primaryText: text }
}

const valuesOf = (result: Result): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(result.primaryText ?? "null")
  if (typeof parsed !== "object" || parsed === null) return {}
  return Object.fromEntries(Object.entries(parsed))
}

const random = (): number => 0.25
const otherRandom = (): number => 0.75

const meta = defineMeta({
  id: "preset-test",
  kind: "compute",
  icon: "calculator",
  fields: {
    rate: F.number("Rate", 5, { min: 0, max: 100 }),
    mode: F.choice("Mode", "a", [
      ["a", "A"],
      ["b", "B"],
    ]),
    note: F.text("Note", "none"),
    day: F.date("Day", "2026-01-02"),
    when: F.date("When", "today", { withTime: true }),
    enabled: F.toggle("Enabled", true),
  },
  presets: [
    {
      slug: "preset-a",
      name: "Preset A",
      description: "The first preset used by the toolkit tests.",
      category: "developer",
      keywords: ["preset", "test", "first"],
      defaults: { rate: 8, mode: "b" },
      copy: { faq: [{ q: "Why?", a: "Because." }] },
    },
    {
      slug: "preset-b",
      name: "Preset B",
      description: "The second preset used by the toolkit tests.",
      category: "developer",
      keywords: ["preset", "test", "second"],
      defaults: { rate: 99, mode: "b", note: "from defaults" },
      locked: { rate: 7, mode: "a" },
      copy: { faq: [{ q: "Why?", a: "Because." }] },
    },
  ],
})

const echo = defineCompute(meta, {
  compute: (values) => resultOf(values),
})

describe("runPresetDefaults", () => {
  it("decodes field defaults, preset defaults and locked values in order", () => {
    const results = runPresetDefaults(echo, { now })

    expect(results).toHaveLength(2)
    expect(valuesOf(results[0] ?? { blocks: [] })).toEqual({
      rate: 8,
      mode: "b",
      note: "none",
      day: "2026-01-02",
      when: "2026-12-06T09:05",
      enabled: true,
    })
    expect(valuesOf(results[1] ?? { blocks: [] })).toEqual({
      rate: 7,
      mode: "a",
      note: "from defaults",
      day: "2026-01-02",
      when: "2026-12-06T09:05",
      enabled: true,
    })
  })

  it("passes one context per preset with the injected clock, locale and random", () => {
    const contexts: Array<ComputeContext> = []
    const definition = defineCompute(meta, {
      compute: (values, ctx) => {
        contexts.push(ctx)
        return resultOf(values)
      },
    })

    runPresetDefaults(definition, { now, random, locale: "de-DE" })

    expect(contexts).toHaveLength(2)
    expect(contexts.map((context) => context.presetSlug)).toEqual(["preset-a", "preset-b"])
    for (const context of contexts) {
      expect(context.now).toBe(now)
      expect(context.locale).toBe("de-DE")
      expect(context.random()).toBe(0.25)
    }
  })

  it("resolves today with the injected now, including date-and-time fields", () => {
    const localNow = new Date(2026, 11, 6, 9, 5, 0)
    const results = runPresetDefaults(echo, { now: localNow })

    expect(valuesOf(results[0] ?? { blocks: [] }).when).toBe("2026-12-06T09:05")
  })

  it("throws when a preset's defaults do not decode", () => {
    const invalid = defineMeta({
      id: "invalid-defaults",
      kind: "compute",
      icon: "calculator",
      fields: { rate: F.number("Rate", 1, { min: 0, max: 10 }) },
      presets: [
        {
          slug: "invalid-defaults",
          name: "Invalid Defaults",
          description: "A preset whose default is outside the field range.",
          category: "developer",
          keywords: ["preset", "test", "invalid"],
          defaults: { rate: 20 },
          copy: { faq: [{ q: "Why?", a: "Because." }] },
        },
      ],
    })
    const definition = defineCompute(invalid, {
      compute: (values) => resultOf(values),
    })

    expect(() => runPresetDefaults(definition)).toThrow(
      'Preset "invalid-defaults" has invalid values: rate: Enter a number of at most 10.',
    )
  })

  it("throws when compute returns an error notice", () => {
    const noticeMeta = defineMeta({
      id: "notice-test",
      kind: "compute",
      icon: "calculator",
      fields: { value: F.number("Value", 1) },
      presets: [
        {
          slug: "notice-test",
          name: "Notice Test",
          description: "A preset used to test error notices from compute.",
          category: "developer",
          keywords: ["preset", "test", "notice"],
          copy: { faq: [{ q: "Why?", a: "Because." }] },
        },
      ],
    })
    const blocks: ReadonlyArray<Block> = [
      B.metric("Value", "1"),
      B.notice("error", "Cannot compute", "The input is impossible."),
    ]
    const definition = defineCompute(noticeMeta, {
      compute: () => ({ blocks }),
    })

    expect(() => runPresetDefaults(definition)).toThrow(
      'Preset "notice-test" returned an error notice: Cannot compute — The input is impossible.',
    )
  })

  it("returns results when the only notices are info or warn", () => {
    const noticeMeta = defineMeta({
      id: "soft-notice-test",
      kind: "compute",
      icon: "calculator",
      fields: { value: F.number("Value", 1) },
      presets: [
        {
          slug: "soft-notice-test",
          name: "Soft Notice Test",
          description: "A preset used to test non-error notices from compute.",
          category: "developer",
          keywords: ["preset", "test", "notice"],
          copy: { faq: [{ q: "Why?", a: "Because." }] },
        },
      ],
    })

    for (const tone of ["info", "warn"] as const) {
      const definition = defineCompute(noticeMeta, {
        compute: () => ({ blocks: [B.notice(tone, "Heads up", "This is not a failure.")] }),
      })
      const results = runPresetDefaults(definition)
      expect(results).toHaveLength(1)
      expect(results[0]?.blocks[0]).toEqual(B.notice(tone, "Heads up", "This is not a failure."))
    }
  })
})

describe("computeWith", () => {
  it("merges partial values over field defaults, not preset defaults", () => {
    const result = computeWith(echo, { rate: 3, mode: "b", note: "hello", enabled: false }, { now })

    expect(valuesOf(result)).toEqual({
      rate: 3,
      mode: "b",
      note: "hello",
      day: "2026-01-02",
      when: "2026-12-06T09:05",
      enabled: false,
    })
  })

  it("uses field defaults when called without values", () => {
    const result = computeWith(echo, {}, { now })

    expect(valuesOf(result)).toEqual({
      rate: 5,
      mode: "a",
      note: "none",
      day: "2026-01-02",
      when: "2026-12-06T09:05",
      enabled: true,
    })
  })

  it("resolves a today value with the injected now", () => {
    const localNow = new Date(2027, 0, 2, 3, 4, 0)
    const result = computeWith(echo, { when: "today" }, { now: localNow })

    expect(valuesOf(result).when).toBe("2027-01-02T03:04")
  })

  it("uses the first preset's slug in the context and forwards test options", () => {
    const contexts: Array<ComputeContext> = []
    const definition = defineCompute(meta, {
      compute: (values, ctx) => {
        contexts.push(ctx)
        return resultOf(values)
      },
    })

    computeWith(definition, { rate: 2 }, { now, random: otherRandom, locale: "fr-FR" })

    expect(contexts).toHaveLength(1)
    expect(contexts[0]?.presetSlug).toBe("preset-a")
    expect(contexts[0]?.now).toBe(now)
    expect(contexts[0]?.locale).toBe("fr-FR")
    expect(contexts[0]?.random()).toBe(0.75)
  })

  it("throws when partial values do not decode", () => {
    expect(() => computeWith(echo, { rate: 500 })).toThrow(
      'Implementation "preset-test" has invalid values: rate: Enter a number of at most 100.',
    )
  })
})
