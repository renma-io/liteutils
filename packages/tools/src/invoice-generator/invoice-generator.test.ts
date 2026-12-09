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
import {
  BILL_LINE_ITEMS,
  CREDIT_LINE_ITEMS,
  DEFAULT_LINE_ITEMS,
  EXPENSE_LINE_ITEMS,
  HOURLY_LINE_ITEMS,
  PROFORMA_LINE_ITEMS,
  PURCHASE_LINE_ITEMS,
  meta,
} from "./meta.ts"

type FieldValues = ValuesOf<typeof meta.fields>

const legacyValues = {
  clientName: "Acme Studio",
  invoiceNumber: "INV-104",
  date: "2026-12-04",
  lineItems: DEFAULT_LINE_ITEMS,
  taxPercent: 20,
  discountPercent: 0,
  notes: "Thank you. Payment due within 14 days.",
} as const

const baseValues: FieldValues = {
  documentType: "invoice",
  clientName: "Acme Studio",
  vendorName: "Northwind Supply",
  employeeName: "Jordan Lee",
  invoiceNumber: "INV-104",
  billNumber: "BILL-104",
  creditNoteNumber: "CN-104",
  reportNumber: "EXP-104",
  proformaNumber: "PI-104",
  poNumber: "PO-104",
  date: "2026-12-04",
  lineItems: DEFAULT_LINE_ITEMS,
  taxPercent: 20,
  discountPercent: 0,
  notes: "Thank you. Payment due within 14 days.",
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

  it("runs every document preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(7)
    const expected = [
      ["Total", "$1,818.00", "3 line items · Dec 4, 2026"],
      ["Bill total", "$900.00", "2 line items · Dec 4, 2026"],
      ["Credit total", "$75.00", "2 credit lines · Dec 4, 2026"],
      ["Total expenses", "$418.40", "3 expenses · Dec 4, 2026"],
      ["Invoice total", "$3,315.00", "2 time entries · Dec 4, 2026"],
      ["Proforma total", "$3,300.00", "2 line items · Dec 4, 2026"],
      ["Order total", "$402.00", "2 order lines · Dec 4, 2026"],
    ] as const
    for (const [index, result] of results.entries()) {
      const preset = meta.presets[index]
      if (preset === undefined) throw new Error(`missing preset ${index}`)
      const [label, value, caption] = expected[index] ?? ["", "", ""]
      expect(metricOf(result.blocks), preset.slug).toMatchObject({ label, value, caption })
      expect(result.blocks[0]?.kind, preset.slug).toBe("metric")
    }
  })

  it("uses the bill, credit, expense, hourly, proforma and purchase references", () => {
    const bill = computeWith(definition, {
      documentType: "bill",
      lineItems: BILL_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(bill.primaryText).toContain("Bill BILL-104 for Acme Studio")
    expect(bill.primaryText).toContain("PDF: bill-bill-104.pdf")
    expect(htmlOf(bill.blocks).html).toContain("BILL")
    expect(htmlOf(bill.blocks).html).toContain("Bill no.")

    const credit = computeWith(definition, {
      documentType: "credit-note",
      lineItems: CREDIT_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(credit.primaryText).toContain("Credit note CN-104 for Acme Studio")
    expect(credit.primaryText).toContain("Credit total: $75.00")
    expect(credit.primaryText).toContain("PDF: credit-note-cn-104.pdf")
    expect(noticeOf(credit.blocks).title).toBe("A template, not a tax document.")

    const expense = computeWith(definition, {
      documentType: "expense-report",
      reportNumber: "EXP-9",
      employeeName: "Jordan Lee",
      lineItems: EXPENSE_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(expense.primaryText).toContain("Expense report EXP-9 for Jordan Lee")
    expect(expense.primaryText).toContain("PDF: expense-report-exp-9.pdf")
    expect(htmlOf(expense.blocks).html).toContain("Submitted by")
    expect(htmlOf(expense.blocks).html).toContain("EXPENSE REPORT")

    const hourly = computeWith(definition, {
      documentType: "invoice-hours",
      invoiceNumber: "INV-204",
      lineItems: [{ description: "Design work", quantity: 37.5, unitPrice: 85 }],
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(hourly.primaryText).toContain("Invoice total: $3,187.50")
    expect(tableOf(hourly.blocks).columns).toEqual([
      { label: "Description" },
      { label: "Hours", align: "end" },
      { label: "Rate", align: "end" },
      { label: "Amount", align: "end" },
    ])
    expect(tableOf(hourly.blocks).rows).toEqual([["Design work", "37.5", "$85.00", "$3,187.50"]])
    expect(tableOf(hourly.blocks).title).toBe("Hours worked")
    expect(htmlOf(hourly.blocks).html).toContain('<th class="number">Hours</th>')

    const proforma = computeWith(definition, {
      documentType: "proforma-invoice",
      lineItems: PROFORMA_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(proforma.primaryText).toContain("Proforma invoice PI-104 for Acme Studio")
    expect(proforma.primaryText).toContain("PDF: proforma-invoice-pi-104.pdf")

    const purchase = computeWith(definition, {
      documentType: "purchase-order",
      lineItems: PURCHASE_LINE_ITEMS,
      taxPercent: 0,
      discountPercent: 0,
    })
    expect(purchase.primaryText).toContain("Purchase order PO-104 for Northwind Supply")
    expect(purchase.primaryText).toContain("Order total: $402.00")
    expect(purchase.primaryText).toContain("PDF: purchase-order-po-104.pdf")
    expect(htmlOf(purchase.blocks).html).toContain("Vendor")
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

  it("applies tax and discounts to the new document types", () => {
    const bill = computeWith(definition, {
      documentType: "bill",
      lineItems: [{ description: "Service", quantity: 1, unitPrice: 100 }],
      taxPercent: 10,
      discountPercent: 10,
    })
    expect(metricOf(bill.blocks).value).toBe("$99.00")
    expect(statsOf(bill.blocks).items).toEqual([
      { label: "Subtotal", value: "$100.00" },
      { label: "Discount (10.00%)", value: "-$10.00" },
      { label: "Tax (10.00%)", value: "$9.00" },
      { label: "Line items", value: "1" },
    ])

    const credit = computeWith(definition, {
      documentType: "credit-note",
      lineItems: [{ description: "Return", quantity: 1, unitPrice: 100 }],
      taxPercent: 20,
      discountPercent: 0,
    })
    expect(metricOf(credit.blocks).value).toBe("$120.00")
    expect(credit.primaryText).toContain("Credit total: $120.00")
  })

  it("returns a notice for bad dates, blank parties, missing rows and percentages", () => {
    const date = definition.compute(full({ date: "2026-02-30" }), {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "invoice-generator",
      locale: "en-US",
    })
    expect(date.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "That date does not exist. Use a date like 2026-12-04.",
    })

    const blankClient = definition.compute(full({ clientName: "   " }), {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "invoice-generator",
      locale: "en-US",
    })
    expect(blankClient.blocks[0]).toMatchObject({ kind: "notice", body: "Add the client name." })

    const noRows = definition.compute(full({ lineItems: [] }), {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "invoice-generator",
      locale: "en-US",
    })
    expect(noRows.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Add at least one line item: description | qty | unit price.",
    })

    const badRow = definition.compute(
      full({
        lineItems: [{ description: "Hosting", quantity: 0, unitPrice: 15 }],
      }),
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

    const highTax = definition.compute(full({ taxPercent: 101 }), {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "invoice-generator",
      locale: "en-US",
    })
    expect(highTax.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Keep tax and discount at 100% or less.",
    })
  })

  it("returns a notice for blank new references and non-finite totals", () => {
    const context = {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "purchase-order",
      locale: "en-US",
    }
    const blankReference = definition.compute(
      full({ documentType: "purchase-order", poNumber: "  ", vendorName: "Northwind" }),
      context,
    )
    expect(blankReference.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Add a purchase order number.",
    })

    const blankVendor = definition.compute(
      full({ documentType: "purchase-order", poNumber: "PO-1", vendorName: " " }),
      context,
    )
    expect(blankVendor.blocks[0]).toMatchObject({ kind: "notice", body: "Add the vendor." })

    const huge = definition.compute(
      full({
        lineItems: [{ description: "Huge", quantity: 1e308, unitPrice: 1e308 }],
      }),
      context,
    )
    expect(huge.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Those amounts are too large to calculate.",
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

    expect(legacyOptions({}, "invoice-generator")).toEqual(legacyValues)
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

    const block = await action.run(baseValues, {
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

  it("renders a bill PDF with the new filename and reference", async () => {
    const action = definition.actions?.["pdf"]
    if (action === undefined) throw new Error("invoice-generator has no PDF action")
    const block = await action.run(
      full({
        documentType: "bill",
        billNumber: "B-9",
        lineItems: [{ description: "Service", quantity: 1, unitPrice: 100 }],
        taxPercent: 0,
        discountPercent: 0,
      }),
      {
        now: new Date(0),
        random: () => 0.5,
        presetSlug: "bill-generator",
        locale: "en-US",
      },
    )
    expect(block.name).toBe("bill-b-9.pdf")
    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(bytes.slice(0, 5)).toEqual(Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d))
  })

  it("declares the old fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual([
      "documentType",
      "clientName",
      "vendorName",
      "employeeName",
      "invoiceNumber",
      "billNumber",
      "creditNoteNumber",
      "reportNumber",
      "proformaNumber",
      "poNumber",
      "date",
      "lineItems",
      "taxPercent",
      "discountPercent",
      "notes",
    ])
    expect(meta.fields.clientName).toMatchObject({
      type: "text",
      label: "Client name",
      default: "Acme Studio",
    })
    expect(meta.fields.invoiceNumber).toMatchObject({
      type: "text",
      label: "Invoice number",
      default: "INV-104",
    })
    expect(meta.fields.lineItems).toMatchObject({
      type: "list",
      itemLabel: "Line item",
      min: 1,
      default: DEFAULT_LINE_ITEMS,
    })
    expect(meta.fields.taxPercent).toMatchObject({ type: "number", default: 20, min: 0, max: 100 })
    expect(meta.fields.discountPercent).toMatchObject({ type: "number", default: 0 })
    expect(meta.output).toBe("text")
    expect(meta.presets).toHaveLength(7)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "invoice-generator",
      name: "Invoice Generator",
      category: "business",
      description: "Line-item invoices with tax and discounts.",
      locked: { documentType: "invoice" },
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
    for (const candidate of meta.presets) {
      expect(candidate.category).toBe("business")
      expect(candidate.description.length).toBeGreaterThanOrEqual(20)
      expect(candidate.description.length).toBeLessThanOrEqual(120)
      expect(candidate.keywords.length).toBeGreaterThanOrEqual(3)
      expect(candidate.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(candidate.copy.howTo?.length).toBeGreaterThanOrEqual(2)
      expect(candidate.copy.howTo?.length).toBeLessThanOrEqual(5)
      expect(candidate.locked?.documentType).toBeDefined()
    }
  })
})
