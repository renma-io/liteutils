import { describe, expect, it } from "vitest"
import type { HtmlBlock, MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { DEFAULT_LINE_ITEMS, meta } from "./meta.ts"

const values = {
  clientName: "Acme Studio",
  invoiceNumber: "INV-104",
  date: "2026-12-04",
  lineItems: DEFAULT_LINE_ITEMS,
  taxPercent: 20,
  discountPercent: 0,
  notes: "Thank you. Payment due within 14 days.",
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

describe("invoice-generator", () => {
  it("renders the frozen default invoice total and line items", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Total",
      value: "$1,818.00",
      caption: "3 line items · Dec 4, 2026",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Subtotal", value: "$1,515.00" },
      { label: "Tax (20.00%)", value: "$303.00" },
      { label: "Line items", value: "3" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["Brand design", "1", "$1,200.00", "$1,200.00"],
      ["Hosting", "12", "$15.00", "$180.00"],
      ["Photo license", "3", "$45.00", "$135.00"],
    ])
    expect(result.primaryText).toBe(
      [
        "Invoice INV-104 for Acme Studio",
        "Date: Dec 4, 2026",
        "Items: 3",
        "Subtotal: $1,515.00",
        "Tax (20.00%): $303.00",
        "Total: $1,818.00",
        "PDF: invoice-inv-104.pdf",
      ].join("\n"),
    )
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
    expect(htmlOf(result.blocks).html).toContain("$1,818.00")
  })

  it("discounts before tax and keeps the exact old total", () => {
    const result = computeWith(definition, { discountPercent: 10 })
    expect(metricOf(result.blocks).value).toBe("$1,636.20")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Subtotal", value: "$1,515.00" },
      { label: "Discount (10.00%)", value: "-$151.50" },
      { label: "Tax (20.00%)", value: "$272.70" },
      { label: "Line items", value: "3" },
    ])
    expect(result.primaryText).toContain("Discount (10.00%): -$151.50")
    expect(result.primaryText).toContain("Total: $1,636.20")
  })

  it("returns a notice for bad dates, blank parties, missing rows and percentages", () => {
    const date = definition.compute(
      { ...values, date: "2026-02-30" },
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "invoice-generator",
        locale: "en-US",
      },
    )
    expect(date.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "That date does not exist. Use a date like 2026-12-04.",
    })

    const blankClient = definition.compute(
      { ...values, clientName: "   " },
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "invoice-generator",
        locale: "en-US",
      },
    )
    expect(blankClient.blocks[0]).toMatchObject({ kind: "notice", body: "Add the client name." })

    const noRows = definition.compute(
      { ...values, lineItems: [] },
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "invoice-generator",
        locale: "en-US",
      },
    )
    expect(noRows.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Add at least one line item: description | qty | unit price.",
    })

    const badRow = definition.compute(
      {
        ...values,
        lineItems: [{ description: "Hosting", quantity: 0, unitPrice: 15 }],
      },
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "invoice-generator",
        locale: "en-US",
      },
    )
    expect(badRow.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Line 1: quantity must be above zero.",
    })

    const highTax = definition.compute(
      { ...values, taxPercent: 101 },
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "invoice-generator",
        locale: "en-US",
      },
    )
    expect(highTax.blocks[0]).toMatchObject({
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
    if (legacyOptions === undefined) throw new Error("invoice-generator has no legacyOptions")

    expect(legacyOptions({}, "invoice-generator")).toEqual(values)
    expect(
      legacyOptions(
        {
          clientName: "Northwind",
          invoiceNumber: "INV 7",
          date: "2027-02-03",
          lineItems: "Consulting | 2.5 | 400\nTravel | 1 | 125.50",
          taxPercent: "7.5",
          discountPercent: "5",
          notes: "Pay in 30 days.",
        },
        "invoice-generator",
      ),
    ).toEqual({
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
    })
    expect(
      legacyOptions(
        {
          lineItems: "Broken row\nZero | 0 | 12\nNo price | 2 | nope",
          taxPercent: "lots",
          discountPercent: "lots",
          date: "31/12/2027",
        },
        "invoice-generator",
      ),
    ).toMatchObject({
      date: "2026-12-04",
      lineItems: DEFAULT_LINE_ITEMS,
      taxPercent: 20,
      discountPercent: 0,
    })
  })

  it("renders a valid metadata-free PDF from the action", async () => {
    const action = definition.actions?.["pdf"]
    if (action === undefined) throw new Error("invoice-generator has no PDF action")
    expect(action.label).toBe("Download PDF")

    const block = await action.run(values, {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "invoice-generator",
      locale: "en-US",
    })
    expect(block.name).toBe("invoice-inv-104.pdf")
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
      "invoiceNumber",
      "date",
      "lineItems",
      "taxPercent",
      "discountPercent",
      "notes",
    ])
    expect(meta.fields.lineItems).toMatchObject({
      type: "list",
      itemLabel: "Line item",
      min: 1,
      default: DEFAULT_LINE_ITEMS,
    })
    expect(meta.fields.taxPercent).toMatchObject({ type: "number", default: 20, min: 0, max: 100 })
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "invoice-generator",
      name: "Invoice Generator",
      category: "business",
      description: "Line-item invoices with tax and discounts.",
    })
    expect(preset.keywords).toEqual([
      "invoice",
      "invoice generator",
      "line items",
      "tax invoice",
      "discount",
    ])
    expect(preset.copy.faq).toContainEqual({
      q: "Does it store my client data?",
      a: "Only in this tab until you clear it.",
    })
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
