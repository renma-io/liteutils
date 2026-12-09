import { describe, expect, it } from "vitest"
import type {
  HtmlBlock,
  MetricBlock,
  NoticeBlock,
  StatsBlock,
  TableBlock,
  ValuesOf,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { DEFAULT_ITEMS, meta } from "./meta.ts"

type FieldValues = ValuesOf<typeof meta.fields>

const baseValues: FieldValues = {
  slipNumber: "PS-104",
  date: "2026-12-04",
  recipient: "Acme Warehouse",
  sender: "Liteutils Studio",
  items: DEFAULT_ITEMS,
  notes: "Two parcels. Check the quantity before signing.",
}

const full = (overrides: Partial<FieldValues> = {}): FieldValues => ({
  ...baseValues,
  ...overrides,
})

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

const htmlOf = (blocks: ReadonlyArray<{ readonly kind: string }>): HtmlBlock => {
  const block = blocks.find((candidate) => candidate.kind === "html")
  if (block?.kind !== "html") throw new Error("the result has no HTML block")
  return block as HtmlBlock
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

const context = {
  now: new Date(0),
  random: () => 0.5,
  presetSlug: "packing-slip",
  locale: "en-US",
} as const

describe("packing-slip", () => {
  it("runs the preset and counts whole units", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Units to pack",
      value: "184",
      caption: "3 lines · Dec 4, 2026",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "3" },
      { label: "Total units", value: "184" },
      { label: "Ship to", value: "Acme Warehouse" },
      { label: "Ship from", value: "Liteutils Studio" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["A4 notebooks", "24"],
      ["Gel pens", "60"],
      ["Shipping labels", "100"],
    ])
    expect(result.primaryText).toBe(
      [
        "Packing slip PS-104 for Acme Warehouse",
        "Date: Dec 4, 2026",
        "Items: 3",
        "Total units: 184",
        "Ship from: Liteutils Studio",
        "PDF: packing-slip-ps-104.pdf",
      ].join("\n"),
    )
    expect(noticeOf(result.blocks).title).toBe("A packing list, not a contract.")
  })

  it("has no money columns or totals in the document preview", () => {
    const result = computeWith(definition, {})
    const html = htmlOf(result.blocks).html
    expect(html).toContain("PACKING SLIP")
    expect(html).toContain("Ship to")
    expect(html).toContain('<th class="number">Qty</th>')
    expect(html).not.toContain('<th class="number">Amount</th>')
    expect(html).not.toContain("$")
    expect(html).not.toContain("Subtotal")
    expect(html).not.toContain("Total")
  })

  it("counts a second parcel and omits an empty ship-from line", () => {
    const result = computeWith(definition, {
      slipNumber: "PS 9",
      recipient: "Northwind",
      sender: " ",
      items: [
        { description: "Tape rolls", quantity: 12 },
        { description: "Boxes", quantity: 30 },
      ],
    })
    expect(metricOf(result.blocks).value).toBe("42")
    expect(statsOf(result.blocks).items).not.toContainEqual({
      label: "Ship from",
      value: "",
    })
    expect(result.primaryText).not.toContain("Ship from:")
    expect(result.primaryText).toContain("Packing slip PS 9 for Northwind")
    expect(result.primaryText).toContain("PDF: packing-slip-ps-9.pdf")
    expect(htmlOf(result.blocks).html).not.toContain("Ship from")
  })

  it("returns a notice for missing rows, blank fields and fractional quantities", () => {
    const cases: ReadonlyArray<readonly [Partial<FieldValues>, string]> = [
      [{ slipNumber: " " }, "Add a slip number."],
      [{ recipient: " " }, "Add who receives the parcel."],
      [{ date: "2026-02-30" }, "That date does not exist. Use a date like 2026-12-04."],
      [{ items: [] }, "Add at least one item."],
      [{ items: [{ description: " ", quantity: 1 }] }, "Line 1: add a description."],
      [{ items: [{ description: "Box", quantity: 0 }] }, "Line 1: quantity must be above zero."],
      [{ items: [{ description: "Box", quantity: -2 }] }, "Line 1: quantity must be above zero."],
      [
        { items: [{ description: "Box", quantity: 2.5 }] },
        "Line 1: quantity must be a whole number.",
      ],
      [
        { items: [{ description: "Box", quantity: Number.POSITIVE_INFINITY }] },
        "Line 1: quantity must be above zero.",
      ],
      [
        { items: [{ description: "Box", quantity: 2 ** 53 }] },
        "Those quantities are too large to count.",
      ],
    ]
    for (const [overrides, message] of cases) {
      const result = definition.compute(full(overrides), context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the packing slip.",
        body: message,
      })
    }
  })

  it("escapes item and note text in the preview", () => {
    const result = computeWith(definition, {
      recipient: 'Acme & <script>alert("x")</script>',
      items: [{ description: "<b>Box</b>", quantity: 1 }],
      notes: "Line one\n</p><script>bad()</script>",
    })
    const html = htmlOf(result.blocks).html
    expect(html).toContain("Acme &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
    expect(html).toContain("&lt;b&gt;Box&lt;/b&gt;")
    expect(html).toContain("Line one<br>&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<b>Box</b>")
  })

  it("renders a valid metadata-free PDF from the action", async () => {
    const action = definition.actions?.["pdf"]
    if (action === undefined) throw new Error("packing-slip has no PDF action")
    expect(action.label).toBe("Download PDF")

    const block = await action.run(baseValues, context)
    expect(block.name).toBe("packing-slip-ps-104.pdf")
    expect(block.mime).toBe("application/pdf")
    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(bytes.slice(0, 5)).toEqual(Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d))

    const { PDFDocument } = await import("pdf-lib")
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    expect(document.getPageCount()).toBe(1)
    expect(document.getCreationDate()).toBeUndefined()
    expect(document.getModificationDate()).toBeUndefined()
  })

  it("declares its fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual([
      "slipNumber",
      "date",
      "recipient",
      "sender",
      "items",
      "notes",
    ])
    expect(meta.fields.items).toMatchObject({
      type: "list",
      itemLabel: "Item",
      min: 1,
      default: DEFAULT_ITEMS,
    })
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "packing-slip",
      name: "Packing Slip",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(preset.copy.faq.some((entry) => /contract|customs|template/u.test(entry.a))).toBe(true)
  })
})
