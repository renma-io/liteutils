import { B, defineCompute, type ValuesOf } from "@liteutils/toolkit"
import {
  formatCurrency,
  formatDocumentDate,
  parseDocumentDate,
  render,
  renderHtml,
  type DocumentSpec,
} from "../_shared/document.ts"
import { meta } from "./meta.ts"

type ReceiptValues = ValuesOf<typeof meta.fields>

const PAYMENT_METHODS: Readonly<Record<string, string>> = {
  card: "Card",
  cash: "Cash",
  "bank transfer": "Bank transfer",
  check: "Check",
  other: "Other",
}

type BuiltReceipt =
  | {
      readonly ok: true
      readonly spec: DocumentSpec
      readonly fileName: string
      readonly text: string
      readonly amount: number
      readonly reference: string
      readonly method: string
      readonly date: Date
    }
  | { readonly ok: false; readonly message: string }

const build = (values: ReceiptValues): BuiltReceipt => {
  const payer = values.payer.trim()
  if (payer.length === 0) {
    return { ok: false, message: "Add who paid." }
  }
  if (!Number.isFinite(values.amount) || values.amount <= 0) {
    return { ok: false, message: "Enter a payment amount above zero." }
  }
  if (values.date.trim().length === 0) {
    return { ok: false, message: "Add the payment date as YYYY-MM-DD." }
  }
  const parsedDate = parseDocumentDate(values.date)
  if (!parsedDate.ok) return { ok: false, message: parsedDate.message }
  const methodKey = values.method.trim()
  if (methodKey.length === 0) {
    return { ok: false, message: "Choose a payment method." }
  }
  const method = PAYMENT_METHODS[methodKey] ?? methodKey
  const note = values.note.trim()
  const isoDate = parsedDate.date.toISOString().slice(0, 10)
  const reference = `RCT-${isoDate.replaceAll("-", "")}`
  const date = formatDocumentDate(parsedDate.date)
  const spec: DocumentSpec = {
    title: "RECEIPT",
    reference,
    meta: [
      { label: "Receipt no.", value: reference },
      { label: "Date", value: date },
    ],
    partyLabel: "Received from",
    partyName: payer,
    details: [{ label: "Payment method", value: method }],
    totals: [{ label: "Amount paid", value: formatCurrency(values.amount), strong: true }],
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    accent: [0.478, 0.62, 0.494],
  }
  const fileName = `receipt-${isoDate}.pdf`
  const text = [
    `Receipt for ${payer}`,
    `Amount paid: ${formatCurrency(values.amount)}`,
    `Date: ${date}`,
    `Method: ${method}`,
    ...(note.length > 0 ? [`Note: ${note}`] : []),
    `PDF: ${fileName}`,
  ].join("\n")

  return {
    ok: true,
    spec,
    fileName,
    text,
    amount: values.amount,
    reference,
    method,
    date: parsedDate.date,
  }
}

const invalid = (message: string) => ({
  blocks: [B.notice("error", "Check the receipt.", message)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const built = build(values)
    if (!built.ok) return invalid(built.message)

    return {
      primaryText: built.text,
      blocks: [
        B.metric("Amount paid", formatCurrency(built.amount), {
          caption: `Receipt ${built.reference}`,
        }),
        B.stats([["Receipt no.", built.reference]]),
        B.html(renderHtml(built.spec)),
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
          { caption: `Receipt ${built.reference}` },
        )
      },
    },
  },
})
