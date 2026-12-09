import { B, defineCompute, type ValuesOf } from "@liteutils/toolkit"
import {
  formatDocumentDate,
  formatNumber,
  parseDocumentDate,
  render,
  renderHtml,
  slugifyReference,
  type DocumentSpec,
  type LineItem,
} from "../_shared/document.ts"
import { meta } from "./meta.ts"

type PackingValues = ValuesOf<typeof meta.fields>

type BuiltSlip =
  | {
      readonly ok: true
      readonly spec: DocumentSpec
      readonly fileName: string
      readonly text: string
      readonly units: number
      readonly count: number
      readonly date: Date
    }
  | { readonly ok: false; readonly message: string }

const build = (values: PackingValues): BuiltSlip => {
  const slipNumber = values.slipNumber.trim()
  if (slipNumber.length === 0) {
    return { ok: false, message: "Add a slip number." }
  }
  const recipient = values.recipient.trim()
  if (recipient.length === 0) {
    return { ok: false, message: "Add who receives the parcel." }
  }
  const parsedDate = parseDocumentDate(values.date)
  if (!parsedDate.ok) return { ok: false, message: parsedDate.message }
  if (values.items.length === 0) {
    return { ok: false, message: "Add at least one item." }
  }

  const items: Array<LineItem> = []
  let units = 0
  for (const [index, row] of values.items.entries()) {
    const description = row.description.trim()
    if (description.length === 0) {
      return { ok: false, message: `Line ${index + 1}: add a description.` }
    }
    if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
      return { ok: false, message: `Line ${index + 1}: quantity must be above zero.` }
    }
    if (!Number.isInteger(row.quantity)) {
      return { ok: false, message: `Line ${index + 1}: quantity must be a whole number.` }
    }
    units += row.quantity
    items.push({ description, quantity: row.quantity, unitPrice: 0, amount: 0 })
  }
  if (!Number.isSafeInteger(units)) {
    return { ok: false, message: "Those quantities are too large to count." }
  }

  const sender = values.sender.trim()
  const note = values.notes.trim()
  const date = formatDocumentDate(parsedDate.date)
  const spec: DocumentSpec = {
    title: "PACKING SLIP",
    reference: slipNumber,
    meta: [
      { label: "Slip no.", value: slipNumber },
      { label: "Date", value: date },
    ],
    partyLabel: "Ship to",
    partyName: recipient,
    items,
    details: sender.length > 0 ? [{ label: "Ship from", value: sender }] : [],
    totals: [],
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    showPrices: false,
    quantityLabel: "Qty",
    accent: [0.478, 0.62, 0.494],
  }
  const fileName = `packing-slip-${slugifyReference(slipNumber) || "draft"}.pdf`
  const text = [
    `Packing slip ${slipNumber} for ${recipient}`,
    `Date: ${date}`,
    `Items: ${items.length}`,
    `Total units: ${formatNumber(units, 0)}`,
    ...(sender.length > 0 ? [`Ship from: ${sender}`] : []),
    `PDF: ${fileName}`,
  ].join("\n")

  return {
    ok: true,
    spec,
    fileName,
    text,
    units,
    count: items.length,
    date: parsedDate.date,
  }
}

const invalid = (message: string) => ({
  blocks: [B.notice("error", "Check the packing slip.", message)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const built = build(values)
    if (!built.ok) return invalid(built.message)

    const details = built.spec.details ?? []
    const items = built.spec.items ?? []
    return {
      primaryText: built.text,
      blocks: [
        B.metric("Units to pack", formatNumber(built.units, 0), {
          caption: `${built.count} ${built.count === 1 ? "line" : "lines"} · ${formatDocumentDate(built.date)}`,
        }),
        B.stats([
          ["Lines", String(built.count)],
          ["Total units", formatNumber(built.units, 0)],
          ["Ship to", built.spec.partyName],
          ...details.map((detail) => [detail.label, detail.value] as const),
        ]),
        B.table(
          ["Description", { label: "Qty", align: "end" }],
          items.map((item) => [item.description, formatNumber(item.quantity, 0)]),
          { title: "Items", csvName: "packing-slip-items.csv" },
        ),
        B.html(renderHtml(built.spec)),
        B.notice(
          "info",
          "A packing list, not a contract.",
          "You entered every value. This printable template is not a shipping contract, customs declaration, proof of delivery or legal advice.",
        ),
      ],
    }
  },
  actions: {
    pdf: {
      label: "Download PDF",
      run: async (values) => {
        const built = build(values)
        if (!built.ok) throw new Error(built.message)
        const bytes = await render(built.spec)
        return B.file(
          built.fileName,
          "application/pdf",
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
          { caption: `Packing slip ${built.spec.reference}` },
        )
      },
    },
  },
})
