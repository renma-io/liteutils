import { describe, expect, it } from "vitest"
import type { HtmlBlock, MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const values = {
  payer: "Jordan Lee",
  amount: 250,
  date: "2026-12-04",
  method: "card",
  note: "Payment in full for December.",
} as const

const context = {
  now: new Date(0),
  random: () => 0.5,
  presetSlug: "receipt-generator",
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

const htmlOf = (blocks: ReadonlyArray<{ readonly kind: string }>): HtmlBlock => {
  const block = blocks.find((candidate) => candidate.kind === "html")
  if (block?.kind !== "html") throw new Error("the result has no HTML block")
  return block as HtmlBlock
}

describe("receipt-generator", () => {
  it("renders the frozen default receipt and reference", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Amount paid",
      value: "$250.00",
      caption: "Receipt RCT-20261204",
    })
    expect(statsOf(result.blocks).items).toEqual([{ label: "Receipt no.", value: "RCT-20261204" }])
    expect(result.primaryText).toBe(
      [
        "Receipt for Jordan Lee",
        "Amount paid: $250.00",
        "Date: Dec 4, 2026",
        "Method: Card",
        "Note: Payment in full for December.",
        "PDF: receipt-2026-12-04.pdf",
      ].join("\n"),
    )
    expect(result.blocks.some((block) => block.kind === "file")).toBe(false)
    const html = htmlOf(result.blocks).html
    expect(html).toContain("RCT-20261204")
    expect(html).toContain("Payment method")
    expect(html).toContain("Card")
  })

  it("keeps the payment method label and empty-note behaviour", () => {
    const result = computeWith(definition, {
      amount: 1250.5,
      method: "bank transfer",
      date: "2027-03-09",
      note: "",
    })
    expect(metricOf(result.blocks).value).toBe("$1,250.50")
    expect(metricOf(result.blocks).caption).toBe("Receipt RCT-20270309")
    expect(result.primaryText).toBe(
      [
        "Receipt for Jordan Lee",
        "Amount paid: $1,250.50",
        "Date: Mar 9, 2027",
        "Method: Bank transfer",
        "PDF: receipt-2027-03-09.pdf",
      ].join("\n"),
    )
  })

  it("returns a notice for a blank payer, zero amount or bad date", () => {
    const blankPayer = definition.compute({ ...values, payer: "  " }, context)
    expect(blankPayer.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Add who paid.",
    })

    const zero = definition.compute({ ...values, amount: 0 }, context)
    expect(zero.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Enter a payment amount above zero.",
    })

    const blankDate = definition.compute({ ...values, date: "" }, context)
    expect(blankDate.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Add the payment date as YYYY-MM-DD.",
    })

    const badDate = definition.compute({ ...values, date: "2026-02-30" }, context)
    expect(badDate.blocks[0]).toMatchObject({
      kind: "notice",
      body: "That date does not exist. Use a date like 2026-12-04.",
    })
  })

  it("escapes the payer, note and unknown method in the HTML preview", () => {
    const result = definition.compute(
      {
        payer: 'Jordan & <script>alert("x")</script>',
        amount: 250,
        date: "2026-12-04",
        method: "wire transfer" as "other",
        note: "First line\n</p><script>bad()</script>",
      },
      context,
    )
    const html = htmlOf(result.blocks).html
    expect(html).toContain("Jordan &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
    expect(html).toContain("First line<br>&lt;/p&gt;&lt;script&gt;bad()&lt;/script&gt;")
    expect(html).toContain("wire transfer")
    expect(html).not.toContain("<script>")
    expect(result.primaryText).toContain("Method: wire transfer")
  })

  it("maps the old option strings, including unknown methods", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("receipt-generator has no legacyOptions")

    expect(legacyOptions({}, "receipt-generator")).toEqual(values)
    expect(
      legacyOptions(
        {
          payer: "Riley Chen",
          amount: "1250.50",
          date: "2027-03-09",
          method: "bank transfer",
          note: "Balance settled.",
        },
        "receipt-generator",
      ),
    ).toEqual({
      payer: "Riley Chen",
      amount: 1250.5,
      date: "2027-03-09",
      method: "bank transfer",
      note: "Balance settled.",
    })
    expect(
      legacyOptions(
        {
          amount: "lots",
          date: "31/12/2027",
          method: "wire transfer",
        },
        "receipt-generator",
      ),
    ).toEqual({
      payer: "Jordan Lee",
      amount: 250,
      date: "2026-12-04",
      method: "card",
      note: "Payment in full for December.",
    })
  })

  it("renders a valid metadata-free PDF from the action", async () => {
    const action = definition.actions?.["pdf"]
    if (action === undefined) throw new Error("receipt-generator has no PDF action")
    expect(action.label).toBe("Download PDF")

    const block = await action.run(values, context)
    expect(block.name).toBe("receipt-2026-12-04.pdf")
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
    expect(Object.keys(meta.fields)).toEqual(["payer", "amount", "date", "method", "note"])
    expect(meta.fields.method).toMatchObject({
      type: "choice",
      default: "card",
      control: "segmented",
      options: [
        { value: "card", label: "Card" },
        { value: "cash", label: "Cash" },
        { value: "bank transfer", label: "Bank transfer" },
        { value: "check", label: "Check" },
        { value: "other", label: "Other" },
      ],
    })
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "receipt-generator",
      name: "Receipt Generator",
      category: "business",
      description: "Payment receipts as printable PDFs.",
    })
    expect(preset.copy.faq[0]).toMatchObject({ q: "Can I add a logo?" })
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
