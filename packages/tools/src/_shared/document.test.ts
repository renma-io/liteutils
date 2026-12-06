import { describe, expect, it } from "vitest"
import {
  addDocumentDays,
  documentTotals,
  formatCurrency,
  formatDocumentDate,
  formatPercent,
  parseDocumentDate,
  parseLegacyLineItems,
  parseLineItems,
  render,
  renderHtml,
  slugifyReference,
  type DocumentLineItemInput,
  type DocumentSpec,
  type LineItem,
} from "./document.ts"

const items: ReadonlyArray<LineItem> = [
  { description: "Brand design", quantity: 1, unitPrice: 1200, amount: 1200 },
  { description: "Hosting", quantity: 12, unitPrice: 15, amount: 180 },
  { description: "Photo license", quantity: 3, unitPrice: 45, amount: 135 },
]

const spec: DocumentSpec = {
  title: "INVOICE",
  reference: "INV-104",
  meta: [
    { label: "Invoice no.", value: "INV-104" },
    { label: "Date", value: "Dec 4, 2026" },
  ],
  partyLabel: "Bill to",
  partyName: 'Acme & <script>alert("x")</script>',
  items: [
    ...items.slice(0, 2),
    { description: "<b>Photo</b> | license", quantity: 3, unitPrice: 45, amount: 135 },
  ],
  totals: [
    { label: "Subtotal", value: "$1,515.00" },
    { label: "Total", value: "$1,636.20", strong: true },
  ],
  note: "Thank you.\nPayment due within 14 days.",
  footer: "Generated locally with Liteutils. Nothing was uploaded.",
  accent: [0.478, 0.62, 0.494],
}

describe("shared document helper", () => {
  it("parses description | qty | unit price rows and rounds each amount", () => {
    const result = parseLineItems(
      "\nBrand design | 1 | 1200\n Hosting | 12 | 15 \nPhoto license | 3 | 45\n",
    )
    expect(result).toEqual({ ok: true, items })
    expect(parseLineItems("Fee | 1 | 1,234.567")).toEqual({
      ok: true,
      items: [{ description: "Fee", quantity: 1, unitPrice: 1234.567, amount: 1234.57 }],
    })
  })

  it("returns the frozen row errors", () => {
    expect(parseLineItems(" \n ")).toEqual({
      ok: false,
      message: "Add at least one line item: description | qty | unit price.",
    })
    expect(parseLineItems("Only a description")).toEqual({
      ok: false,
      message: "Line 1: use description | qty | unit price.",
    })
    expect(parseLineItems("Item | 0 | 5")).toEqual({
      ok: false,
      message: "Line 1: quantity must be above zero.",
    })
    expect(parseLineItems("Item | 1 | -1")).toEqual({
      ok: false,
      message: "Line 1: unit price must be zero or more.",
    })
    expect(parseLineItems(" | 1 | 5")).toEqual({
      ok: false,
      message: "Line 1: add a description.",
    })
  })

  it("discounts before tax and formats money like v1", () => {
    const totals = documentTotals(items, 20, 10)
    expect(totals.subtotal).toBe(1515)
    expect(totals.discount).toBeCloseTo(151.5)
    expect(totals.tax).toBeCloseTo(272.7)
    expect(totals.total).toBeCloseTo(1636.2)
    expect(formatCurrency(1636.2)).toBe("$1,636.20")
    expect(formatPercent(20)).toBe("20.00%")
  })

  it("escapes the printable HTML document", () => {
    const html = renderHtml(spec)
    expect(html.startsWith("<!doctype html>")).toBe(true)
    expect(html).toContain("<title>INVOICE INV-104</title>")
    expect(html).toContain("Acme &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
    expect(html).toContain("&lt;b&gt;Photo&lt;/b&gt; | license")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<b>Photo</b>")
    expect(html).toContain("--accent: #7a9e7e")
    expect(html).toContain("$1,636.20")
    expect(html).toContain("Thank you.<br>Payment due within 14 days.")
  })

  it("converts the old line-item textarea and skips unusable rows", () => {
    const fallback: ReadonlyArray<DocumentLineItemInput> = [
      { description: "Brand design", quantity: 1, unitPrice: 1200 },
    ]
    expect(parseLegacyLineItems(undefined, fallback)).toEqual(fallback)
    expect(parseLegacyLineItems(" ", fallback)).toEqual(fallback)
    expect(
      parseLegacyLineItems(
        "Brand design | 1 | 1,200\nHosting | 12 | 15\nBroken\nZero | 0 | 5",
        fallback,
      ),
    ).toEqual([
      { description: "Brand design", quantity: 1, unitPrice: 1200 },
      { description: "Hosting", quantity: 12, unitPrice: 15 },
    ])
  })

  it("parses, formats and advances the frozen document date", () => {
    const parsed = parseDocumentDate("2026-12-04")
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error("the fixture date did not parse")
    expect(formatDocumentDate(parsed.date)).toBe("Dec 4, 2026")
    expect(formatDocumentDate(addDocumentDays(parsed.date, 30))).toBe("Jan 3, 2027")
    expect(formatDocumentDate(addDocumentDays(parsed.date, -1))).toBe("Dec 3, 2026")
    expect(parseDocumentDate("04/12/2026")).toEqual({
      ok: false,
      message: "Use a date like 2026-12-04.",
    })
    expect(parseDocumentDate("2026-02-30")).toEqual({
      ok: false,
      message: "That date does not exist. Use a date like 2026-12-04.",
    })
  })

  it("builds the old filename slug", () => {
    expect(slugifyReference("INV-104")).toBe("inv-104")
    expect(slugifyReference("Réf 7 / Draft")).toBe("ref-7-draft")
    expect(slugifyReference("---")).toBe("")
  })

  it("renders a loadable, metadata-free PDF without touching the clock", async () => {
    const first = await render(spec)
    const second = await render(spec)
    expect(first.slice(0, 5)).toEqual(Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d))
    expect(first.length).toBeGreaterThan(1_000)
    expect(second).toEqual(first)

    const { PDFDocument } = await import("pdf-lib")
    const document = await PDFDocument.load(first, { updateMetadata: false })
    expect(document.getPageCount()).toBe(1)
    expect(document.getCreationDate()).toBeUndefined()
    expect(document.getModificationDate()).toBeUndefined()
  })
})
