import { describe, expect, it } from "vitest"
import type { HtmlBlock, MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { DEFAULT_LINE_ITEMS, meta } from "./meta.ts"

const values = {
  clientName: "Acme Studio",
  quoteNumber: "Q-104",
  date: "2026-12-04",
  validityDays: 30,
  lineItems: DEFAULT_LINE_ITEMS,
  taxPercent: 0,
  discountPercent: 0,
  notes: "Prices are valid until the date above.",
} as const

const context = {
  now: new Date(0),
  random: () => 0.5,
  presetSlug: "quote-generator",
  locale: "en-US",
} as const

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

describe("quote-generator", () => {
  it("renders the frozen default quote total and 30-day expiry", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Total",
      value: "$6,300.00",
      caption: "3 line items · valid until Jan 3, 2027",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Subtotal", value: "$6,300.00" },
      { label: "Valid until", value: "Jan 3, 2027" },
      { label: "Line items", value: "3" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["Website redesign", "1", "$4,800.00", "$4,800.00"],
      ["Copywriting", "6", "$150.00", "$900.00"],
      ["Launch support", "2", "$300.00", "$600.00"],
    ])
    expect(result.primaryText).toBe(
      [
        "Quote Q-104 for Acme Studio",
        "Date: Dec 4, 2026",
        "Valid until: Jan 3, 2027 (30 days)",
        "Items: 3",
        "Subtotal: $6,300.00",
        "Total: $6,300.00",
        "PDF: quote-q-104.pdf",
      ].join("\n"),
    )
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
    expect(htmlOf(result.blocks).html).toContain("$6,300.00")
    expect(htmlOf(result.blocks).html).toContain("Valid until")
  })

  it("applies discount before tax and rounds the displayed total", () => {
    const result = computeWith(definition, { discountPercent: 10, taxPercent: 8.25 })
    expect(metricOf(result.blocks).value).toBe("$6,137.78")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Subtotal", value: "$6,300.00" },
      { label: "Discount (10.00%)", value: "-$630.00" },
      { label: "Tax (8.25%)", value: "$467.78" },
      { label: "Valid until", value: "Jan 3, 2027" },
      { label: "Line items", value: "3" },
    ])
    expect(result.primaryText).toContain("Discount (10.00%): -$630.00")
    expect(result.primaryText).toContain("Tax (8.25%): $467.78")
    expect(result.primaryText).toContain("Total: $6,137.78")
  })

  it("returns a notice for bad dates, validity, rows and percentages", () => {
    const blankDate = definition.compute({ ...values, date: "" }, context)
    expect(blankDate.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Add the quote date as YYYY-MM-DD.",
    })

    const badDate = definition.compute({ ...values, date: "2026-02-30" }, context)
    expect(badDate.blocks[0]).toMatchObject({
      kind: "notice",
      body: "That date does not exist. Use a date like 2026-12-04.",
    })

    const badValidity = definition.compute({ ...values, validityDays: 0.4 }, context)
    expect(badValidity.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Validity must be at least one day.",
    })

    const badRow = definition.compute(
      {
        ...values,
        lineItems: [{ description: "Copywriting", quantity: 1, unitPrice: -1 }],
      },
      context,
    )
    expect(badRow.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Line 1: unit price must be zero or more.",
    })

    const highDiscount = definition.compute({ ...values, discountPercent: 101 }, context)
    expect(highDiscount.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Keep tax and discount at 100% or less.",
    })
  })

  it("escapes every client, note and line-item value in the HTML preview", () => {
    const result = computeWith(definition, {
      clientName: 'Acme & <script>alert("x")</script>',
      notes: "First line\n</p><script>bad()</script>",
      lineItems: [{ description: "<b>Photo</b> | license", quantity: 1, unitPrice: 45 }],
    })
    const html = htmlOf(result.blocks).html
    expect(html).toContain("Acme &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
    expect(html).toContain("&lt;b&gt;Photo&lt;/b&gt; | license")
    expect(html).toContain("First line<br>&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<b>Photo</b>")
  })

  it("maps the old textarea and option strings, including malformed rows", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("quote-generator has no legacyOptions")

    expect(legacyOptions({}, "quote-generator")).toEqual(values)
    expect(
      legacyOptions(
        {
          clientName: "Northwind",
          quoteNumber: "Q 7",
          date: "2027-01-31",
          validityDays: "45",
          lineItems: "Discovery | 3 | 250\nRetainer | 1 | 900",
          taxPercent: "8.25",
          discountPercent: "10",
          notes: "Includes two revision rounds.",
        },
        "quote-generator",
      ),
    ).toEqual({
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
    })
    expect(
      legacyOptions(
        {
          lineItems: "Broken row\nZero | 0 | 12\nNo price | 2 | nope",
          validityDays: "soon",
          taxPercent: "lots",
          discountPercent: "lots",
          date: "31/12/2027",
        },
        "quote-generator",
      ),
    ).toMatchObject({
      date: "2026-12-04",
      validityDays: 30,
      lineItems: DEFAULT_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
  })

  it("renders a valid metadata-free PDF from the action", async () => {
    const action = definition.actions?.["pdf"]
    if (action === undefined) throw new Error("quote-generator has no PDF action")
    expect(action.label).toBe("Download PDF")

    const block = await action.run(values, context)
    expect(block.name).toBe("quote-q-104.pdf")
    expect(block.mime).toBe("application/pdf")
    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(bytes.slice(0, 5)).toEqual(Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d))

    const { PDFDocument } = await import("pdf-lib")
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    expect(document.getPageCount()).toBe(1)
    expect(document.getCreationDate()).toBeUndefined()
    expect(document.getModificationDate()).toBeUndefined()
  })

  it("declares the old fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual([
      "clientName",
      "quoteNumber",
      "date",
      "validityDays",
      "lineItems",
      "taxPercent",
      "discountPercent",
      "notes",
    ])
    expect(meta.fields.validityDays).toMatchObject({
      type: "number",
      default: 30,
      min: 1,
      max: 365,
      unit: "days",
    })
    expect(meta.fields.lineItems).toMatchObject({
      type: "list",
      itemLabel: "Line item",
      min: 1,
      default: DEFAULT_LINE_ITEMS,
    })
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "quote-generator",
      name: "Quote / Estimate Generator",
      category: "business",
      description: "Price quotes with validity dates.",
    })
    expect(preset.copy.faq).toContainEqual({
      q: "Can I convert a quote to an invoice?",
      a: "Not yet. Export and duplicate.",
    })
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
