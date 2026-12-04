import type { ToolRunInput } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import {
  currency,
  defineGeneratorTool,
  defineTool,
  fail,
  formatNumber,
  optionNumber,
  optionString,
  round,
  slugify,
} from "./core.ts"

const fixed = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

const percent = (value: number): string => `${fixed(value, 2)}%`

const moneyPrecise = (value: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  }).format(value)

const requirePositive = (value: number, message: string): number => {
  if (!Number.isFinite(value) || value <= 0) return fail(message)
  return value
}

const requireNonNegative = (value: number, message: string): number => {
  if (!Number.isFinite(value) || value < 0) return fail(message)
  return value
}

const requiredOption = (
  input: ToolRunInput,
  key: string,
  fallback: string,
  message: string,
): string => {
  const value = optionString(input, key, fallback).trim()
  if (value.length === 0) return fail(message)
  return value
}

const duration = (months: number): string => {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts: Array<string> = []
  if (years > 0) parts.push(`${years} ${years === 1 ? "year" : "years"}`)
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? "month" : "months"}`)
  return parts.length > 0 ? parts.join(" ") : "0 months"
}

const yearLabel = (years: number): string =>
  `${formatNumber(years, 2)} ${years === 1 ? "year" : "years"}`

const monthLabel = (months: number): string => `${months} ${months === 1 ? "month" : "months"}`

interface AmortizationRow {
  readonly month: number
  readonly payment: number
  readonly interest: number
  readonly principal: number
  readonly balance: number
}

interface AmortizationPlan {
  readonly rows: ReadonlyArray<AmortizationRow>
  readonly interest: number
  readonly paid: number
  readonly balance: number
}

const amortize = (
  principal: number,
  monthlyRate: number,
  basePayment: number,
  extraPayment: number,
): AmortizationPlan => {
  let balance = principal
  let totalInterest = 0
  let totalPaid = 0
  const rows: Array<AmortizationRow> = []
  for (let month = 1; month <= 1200 && balance > 0.005; month += 1) {
    const interest = balance * monthlyRate
    const payment = Math.min(basePayment + extraPayment, balance + interest)
    const principalPart = payment - interest
    balance = Math.max(0, balance - principalPart)
    totalInterest += interest
    totalPaid += payment
    rows.push({ month, payment, interest, principal: principalPart, balance })
  }
  return { rows, interest: totalInterest, paid: totalPaid, balance }
}

const loanCalculator = defineGeneratorTool("loan-calculator", (input) => {
  const principal = requirePositive(
    optionNumber(input, "principal", 300000),
    "Enter a loan amount above zero.",
  )
  const annualRate = requireNonNegative(
    optionNumber(input, "annualRate", 6),
    "The interest rate cannot be negative.",
  )
  const years = requirePositive(optionNumber(input, "years", 30), "Enter a loan term above zero.")
  const extraPayment = requireNonNegative(
    optionNumber(input, "extraPayment", 0),
    "The extra payment cannot be negative.",
  )
  const months = Math.round(years * 12)
  if (months < 1) return fail("Enter a loan term of at least one month.")
  if (months > 1200) return fail("Keep the loan term at 100 years or less.")
  const monthlyRate = annualRate / 100 / 12
  const monthlyPayment =
    monthlyRate === 0
      ? principal / months
      : (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -months)
  const plan = amortize(principal, monthlyRate, monthlyPayment, extraPayment)
  if (plan.balance > 0.01) {
    return fail("This loan does not pay off with these inputs. Check the rate and term.")
  }
  const baseline = extraPayment > 0 ? amortize(principal, monthlyRate, monthlyPayment, 0) : plan
  const shownRows = plan.rows.slice(0, 6)
  const lines = [
    "Loan Ledger",
    `${currency(principal)} at ${percent(annualRate)} for ${yearLabel(years)}`,
    "",
    `Monthly payment: ${currency(monthlyPayment)}`,
    `Extra payment: ${currency(extraPayment)}/mo`,
    `Total interest: ${currency(plan.interest)}`,
    `Total paid: ${currency(plan.paid)}`,
    `Payoff: ${monthLabel(plan.rows.length)} (${duration(plan.rows.length)})`,
  ]
  if (extraPayment > 0) {
    lines.push(
      `Without extra payments: ${duration(baseline.rows.length)}, ${currency(baseline.interest)} interest`,
      `Interest saved: ${currency(baseline.interest - plan.interest)}`,
      `Paid off ${duration(baseline.rows.length - plan.rows.length)} sooner`,
    )
  }
  lines.push(
    "",
    `Amortization (first ${shownRows.length} of ${plan.rows.length} payments)`,
    ...shownRows.map(
      (row) =>
        `Month ${row.month}: ${currency(row.payment)} payment · ${currency(row.interest)} interest · ${currency(row.principal)} principal · ${currency(row.balance)} balance`,
    ),
    "",
    `Total: ${currency(plan.paid)} paid · ${currency(plan.interest)} interest · ${currency(principal)} principal`,
    "",
    "Estimate assumes a fixed rate and on-time monthly payments.",
  )
  return lines.join("\n")
})

interface Compounding {
  readonly periods: number
  readonly label: string
}

const COMPOUNDING: Readonly<Record<string, Compounding>> = {
  annual: { periods: 1, label: "Annual" },
  semiannual: { periods: 2, label: "Semiannual" },
  quarterly: { periods: 4, label: "Quarterly" },
  monthly: { periods: 12, label: "Monthly" },
  weekly: { periods: 52, label: "Weekly" },
  daily: { periods: 365, label: "Daily" },
}

const compoundInterest = defineGeneratorTool("compound-interest", (input) => {
  const principal = requireNonNegative(
    optionNumber(input, "principal", 10000),
    "The starting principal cannot be negative.",
  )
  const annualRate = requireNonNegative(
    optionNumber(input, "annualRate", 5),
    "The annual rate cannot be negative.",
  )
  const years = requirePositive(optionNumber(input, "years", 10), "Enter a time period above zero.")
  const frequency = optionString(input, "frequency", "annual")
  const compounding = COMPOUNDING[frequency] ?? { periods: 1, label: "Annual" }
  const contribution = requireNonNegative(
    optionNumber(input, "monthlyContribution", 0),
    "The monthly contribution cannot be negative.",
  )
  const rate = annualRate / 100
  const months = Math.max(1, Math.round(years * 12))
  const periods = compounding.periods
  const principalFuture = principal * (1 + rate / periods) ** (periods * years)
  const monthlyRate = (1 + rate / periods) ** (periods / 12) - 1
  const contributionFuture =
    monthlyRate === 0
      ? contribution * months
      : contribution * (((1 + monthlyRate) ** months - 1) / monthlyRate)
  const totalContributed = principal + contribution * months
  const futureValue = principalFuture + contributionFuture
  const growth = futureValue - totalContributed
  const principalGrowth = principalFuture - principal
  const contributionGrowth = contributionFuture - contribution * months
  const effectiveAnnual = ((1 + rate / periods) ** periods - 1) * 100
  return [
    "Growth Ledger",
    "",
    `Future value: ${currency(futureValue)}`,
    `Starting principal: ${currency(principal)}`,
    `Monthly contributions: ${currency(contribution)}`,
    `Total contributed: ${currency(totalContributed)}`,
    `Growth: ${currency(growth)}`,
    "",
    `Principal growth: ${currency(principalGrowth)}`,
    `Contribution growth: ${currency(contributionGrowth)}`,
    `Compounding: ${compounding.label} (${periods}×/year) for ${yearLabel(years)}`,
    `Effective annual rate: ${fixed(effectiveAnnual, 3)}%`,
    "",
    contribution > 0
      ? "Contributions are added at the end of each month."
      : "Add a monthly contribution to see how regular savings change the result.",
  ].join("\n")
})

const savingsGoal = defineGeneratorTool("savings-goal", (input) => {
  const target = requirePositive(
    optionNumber(input, "target", 10000),
    "Enter a savings target above zero.",
  )
  const current = requireNonNegative(
    optionNumber(input, "current", 1000),
    "Current savings cannot be negative.",
  )
  const annualRate = requireNonNegative(
    optionNumber(input, "annualRate", 4),
    "The annual rate cannot be negative.",
  )
  const years = requirePositive(
    optionNumber(input, "years", 5),
    "Enter a number of years above zero.",
  )
  const months = Math.round(years * 12)
  if (months < 1) return fail("Enter at least one month to save.")
  const monthlyRate = annualRate / 100 / 12
  const currentFuture = current * (1 + monthlyRate) ** months
  const annuityFactor = monthlyRate === 0 ? months : ((1 + monthlyRate) ** months - 1) / monthlyRate
  const required = (target - currentFuture) / annuityFactor
  const monthly = Math.max(0, required)
  const totalContributions = monthly * months
  const projected = currentFuture + monthly * annuityFactor
  const interest = projected - current - totalContributions
  const lines = [
    "Savings Goal",
    "",
    `Target: ${currency(target)} in ${yearLabel(years)}`,
    `Starting balance: ${currency(current)}`,
    `Annual rate: ${percent(annualRate)} compounded monthly`,
    `Monthly contribution: ${currency(monthly)}`,
    "",
    `Your contributions: ${currency(totalContributions)}`,
    `Interest earned: ${currency(interest)}`,
    `  On the starting balance: ${currency(currentFuture - current)}`,
    `  On your contributions: ${currency(interest - (currentFuture - current))}`,
    `Projected balance: ${currency(projected)}`,
  ]
  if (monthly === 0) {
    lines.push(
      "",
      currentFuture >= target
        ? "Your current savings should reach the target without extra contributions."
        : "The target is already covered by the starting balance and interest.",
    )
  } else {
    lines.push("", "Contribute at the end of each month. Round up if you want a small buffer.")
  }
  return lines.join("\n")
})

const tipSplit = defineGeneratorTool("tip-split", (input) => {
  const bill = requirePositive(optionNumber(input, "bill", 120), "Enter a bill amount above zero.")
  const tipPercent = requireNonNegative(
    optionNumber(input, "tipPercent", 18),
    "The tip percentage cannot be negative.",
  )
  const taxPercent = requireNonNegative(
    optionNumber(input, "taxPercent", 0),
    "The tax percentage cannot be negative.",
  )
  if (tipPercent > 100 || taxPercent > 100) {
    return fail("Keep the tip and tax percentages at 100% or less.")
  }
  const people = Math.round(optionNumber(input, "people", 4))
  if (people < 1) return fail("Enter at least one person.")
  const tax = bill * (taxPercent / 100)
  const tip = bill * (tipPercent / 100)
  const total = bill + tax + tip
  const perPerson = total / people
  return [
    "Bill Split",
    "",
    `Bill: ${currency(bill)}`,
    `Tax (${percent(taxPercent)}): ${currency(tax)}`,
    `Tip (${percent(tipPercent)}): ${currency(tip)}`,
    `Total: ${currency(total)}`,
    `People: ${people}`,
    "",
    `Per person: ${currency(perPerson)}`,
    `Tip per person: ${currency(tip / people)}`,
    ...(taxPercent > 0 ? ["", "Tip is calculated on the bill before tax."] : []),
  ].join("\n")
})

const salaryConverter = defineGeneratorTool("salary-converter", (input) => {
  const mode = optionString(input, "mode", "hourly")
  const hoursPerWeek = requirePositive(
    optionNumber(input, "hoursPerWeek", 40),
    "Hours per week must be above zero.",
  )
  if (hoursPerWeek > 168) return fail("A week only has 168 hours.")
  const weeksPerYear = requirePositive(
    optionNumber(input, "weeksPerYear", 52),
    "Weeks per year must be above zero.",
  )
  if (weeksPerYear > 53) return fail("Keep paid weeks at 53 or less.")
  const hoursPerYear = hoursPerWeek * weeksPerYear
  let hourly: number
  if (mode === "annual") {
    const annualSalary = requirePositive(
      optionNumber(input, "annualSalary", 62400),
      "Enter an annual salary above zero.",
    )
    hourly = annualSalary / hoursPerYear
  } else {
    hourly = requirePositive(
      optionNumber(input, "hourlyRate", 30),
      "Enter an hourly rate above zero.",
    )
  }
  const weekly = hourly * hoursPerWeek
  const annual = weekly * weeksPerYear
  const monthly = annual / 12
  return [
    "Pay Converter",
    "",
    `Hourly: ${currency(hourly)}`,
    `Weekly: ${currency(weekly)}`,
    `Monthly: ${currency(monthly)}`,
    `Annual: ${currency(annual)}`,
    "",
    `${formatNumber(hoursPerYear, 0)} paid hours/year (${formatNumber(hoursPerWeek, 2)} h/week × ${formatNumber(weeksPerYear, 2)} weeks)`,
    "Before taxes, benefits, and other deductions.",
  ].join("\n")
})

const vatCalculator = defineGeneratorTool("vat-calculator", (input) => {
  const amount = requireNonNegative(
    optionNumber(input, "amount", 100),
    "The amount cannot be negative.",
  )
  const rate = requireNonNegative(
    optionNumber(input, "rate", 20),
    "The tax rate cannot be negative.",
  )
  const mode = optionString(input, "mode", "add")
  const net = mode === "remove" ? amount / (1 + rate / 100) : amount
  const tax = mode === "remove" ? amount - net : amount * (rate / 100)
  const gross = mode === "remove" ? amount : amount + tax
  return [
    "Tax Add/Remove",
    "",
    mode === "remove"
      ? `Removed ${percent(rate)} tax from ${currency(amount)}`
      : `Added ${percent(rate)} tax to ${currency(amount)}`,
    "",
    `Net: ${currency(net)}`,
    `Tax (${percent(rate)}): ${currency(tax)}`,
    `Gross: ${currency(gross)}`,
  ].join("\n")
})

interface LineItem {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
  readonly amount: number
}

interface DocumentTotals {
  readonly subtotal: number
  readonly discount: number
  readonly tax: number
  readonly total: number
}

const parseMoney = (value: string): number => Number.parseFloat(value.replaceAll(",", "").trim())

const parseLineItems = (text: string): ReadonlyArray<LineItem> => {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (rows.length === 0) {
    return fail("Add at least one line item: description | qty | unit price.")
  }
  return rows.map((row, index) => {
    const parts = row.split("|").map((part) => part.trim())
    if (parts.length !== 3) {
      return fail(`Line ${index + 1}: use description | qty | unit price.`)
    }
    const description = parts[0] ?? ""
    const quantity = parseMoney(parts[1] ?? "")
    const unitPrice = parseMoney(parts[2] ?? "")
    if (description.length === 0) {
      return fail(`Line ${index + 1}: add a description.`)
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return fail(`Line ${index + 1}: quantity must be above zero.`)
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return fail(`Line ${index + 1}: unit price must be zero or more.`)
    }
    return {
      description,
      quantity,
      unitPrice,
      amount: round(quantity * unitPrice, 2),
    }
  })
}

const totalsFor = (
  items: ReadonlyArray<LineItem>,
  taxPercent: number,
  discountPercent: number,
): DocumentTotals => {
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0)
  const discount = subtotal * (discountPercent / 100)
  const taxable = subtotal - discount
  const tax = taxable * (taxPercent / 100)
  return { subtotal, discount, tax, total: taxable + tax }
}

const parseDate = (value: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (match === null) return fail("Use a date like 2026-12-04.")
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return fail("That date does not exist. Use a date like 2026-12-04.")
  }
  return date
}

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

const formatDate = (date: Date): string => dateFormat.format(date)

interface PdfItem {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
  readonly amount: number
}

interface PdfMeta {
  readonly label: string
  readonly value: string
}

interface PdfTotal extends PdfMeta {
  readonly strong?: boolean
}

interface PdfSpec {
  readonly title: string
  readonly reference: string
  readonly meta: ReadonlyArray<PdfMeta>
  readonly partyLabel: string
  readonly partyName: string
  readonly items?: ReadonlyArray<PdfItem>
  readonly details?: ReadonlyArray<PdfMeta>
  readonly totals: ReadonlyArray<PdfTotal>
  readonly note?: string
  readonly footer: string
  readonly accent: readonly [number, number, number]
}

const pdfSafe = (value: string): string =>
  value
    .replace(/\r?\n/g, " ")
    .replaceAll("\t", " ")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201c", '"')
    .replaceAll("\u201d", '"')
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u2026", "...")
    .replaceAll("\u2022", "-")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?")

const renderPdf = async (spec: PdfSpec): Promise<Uint8Array> => {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  type PdfPage = import("pdf-lib").PDFPage
  type PdfFont = import("pdf-lib").PDFFont
  type PdfColor = import("pdf-lib").RGB

  const pageWidth = 595.28
  const pageHeight = 841.89
  const margin = 54
  const contentWidth = pageWidth - margin * 2
  const document = await PDFDocument.create()
  const regular = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.129, 0.114, 0.09)
  const soft = rgb(0.361, 0.333, 0.29)
  const line = rgb(0.788, 0.749, 0.682)
  const wash = rgb(0.941, 0.918, 0.878)
  const accent = rgb(spec.accent[0], spec.accent[1], spec.accent[2])
  let page: PdfPage = document.addPage([pageWidth, pageHeight])
  const pages: Array<PdfPage> = [page]
  let y = pageHeight - margin

  const wrapText = (
    value: string,
    font: PdfFont,
    size: number,
    maxWidth: number,
  ): ReadonlyArray<string> => {
    const words = pdfSafe(value)
      .split(/\s+/)
      .filter((word) => word.length > 0)
    const lines: Array<string> = []
    let current = ""
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate
        continue
      }
      if (current.length > 0) {
        lines.push(current)
        current = ""
      }
      let rest = word
      while (rest.length > 0 && font.widthOfTextAtSize(rest, size) > maxWidth) {
        let cut = rest.length
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) {
          cut -= 1
        }
        lines.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      current = rest
    }
    if (current.length > 0) lines.push(current)
    return lines.length > 0 ? lines : [""]
  }

  const drawText = (
    value: string,
    x: number,
    fromY: number,
    size: number,
    font: PdfFont,
    color: PdfColor,
  ): void => {
    page.drawText(pdfSafe(value), { x, y: fromY, size, font, color })
  }

  const drawRight = (
    value: string,
    rightX: number,
    fromY: number,
    size: number,
    font: PdfFont,
    color: PdfColor,
  ): void => {
    const text = pdfSafe(value)
    page.drawText(text, {
      x: rightX - font.widthOfTextAtSize(text, size),
      y: fromY,
      size,
      font,
      color,
    })
  }

  const drawRule = (fromY: number): void => {
    page.drawLine({
      start: { x: margin, y: fromY },
      end: { x: pageWidth - margin, y: fromY },
      thickness: 0.6,
      color: line,
    })
  }

  const addPage = (): void => {
    page = document.addPage([pageWidth, pageHeight])
    pages.push(page)
    page.drawText(pdfSafe(`${spec.title} · ${spec.reference}`), {
      x: margin,
      y: pageHeight - margin,
      size: 8,
      font: regular,
      color: soft,
    })
    y = pageHeight - margin - 24
  }

  const ensure = (space: number): void => {
    if (y - space < 74) addPage()
  }

  drawText("LITEUTILS", margin, pageHeight - margin - 4, 9, bold, accent)
  drawText(spec.title, margin, pageHeight - margin - 34, 26, bold, ink)
  drawText(spec.reference, margin, pageHeight - margin - 50, 10, regular, soft)
  let metaY = pageHeight - margin - 4
  for (const row of spec.meta) {
    drawRight(row.label.toUpperCase(), pageWidth - margin, metaY, 7, bold, soft)
    drawRight(row.value, pageWidth - margin, metaY - 11, 10, bold, ink)
    metaY -= 24
  }
  y = pageHeight - margin - 78
  drawRule(y)
  y -= 26
  drawText(spec.partyLabel.toUpperCase(), margin, y, 7.5, bold, soft)
  drawText(spec.partyName, margin, y - 17, 12, bold, ink)
  y -= 42

  const drawTableHeader = (): void => {
    page.drawRectangle({ x: margin, y: y - 7, width: contentWidth, height: 22, color: wash })
    drawText("DESCRIPTION", margin + 8, y, 7.5, bold, soft)
    drawRight("QTY", 405, y, 7.5, bold, soft)
    drawRight("UNIT", 475, y, 7.5, bold, soft)
    drawRight("AMOUNT", pageWidth - margin - 8, y, 7.5, bold, soft)
    y -= 24
  }

  if (spec.items !== undefined && spec.items.length > 0) {
    drawTableHeader()
    for (const item of spec.items) {
      const descriptionLines = wrapText(item.description, regular, 9.5, 292)
      const rowHeight = Math.max(20, descriptionLines.length * 12 + 8)
      if (y - rowHeight < 80) {
        addPage()
        drawTableHeader()
      }
      descriptionLines.forEach((descriptionLine, index) => {
        drawText(descriptionLine, margin + 8, y - index * 12, 9.5, regular, ink)
      })
      drawRight(formatNumber(item.quantity, 2), 405, y, 9.5, regular, ink)
      drawRight(currency(item.unitPrice), 475, y, 9.5, regular, ink)
      drawRight(currency(item.amount), pageWidth - margin - 8, y, 9.5, bold, ink)
      y -= rowHeight
      drawRule(y + 4)
    }
    y -= 10
  }

  if (spec.details !== undefined && spec.details.length > 0) {
    ensure(24 + spec.details.length * 20)
    for (const detail of spec.details) {
      drawText(detail.label.toUpperCase(), margin, y, 7.5, bold, soft)
      drawRight(detail.value, pageWidth - margin, y, 10, regular, ink)
      y -= 20
      drawRule(y + 6)
    }
    y -= 12
  }

  ensure(30 + spec.totals.length * 18)
  y -= 4
  const labelX = pageWidth - margin - 210
  for (const total of spec.totals) {
    const strong = total.strong === true
    if (strong) {
      y -= 6
      drawRule(y + 8)
      y -= 4
    }
    drawText(total.label, labelX, y, strong ? 10 : 9, strong ? bold : regular, strong ? ink : soft)
    drawRight(
      total.value,
      pageWidth - margin - 8,
      y,
      strong ? 13 : 10,
      strong ? bold : regular,
      ink,
    )
    y -= strong ? 22 : 16
  }

  if (spec.note !== undefined && spec.note.trim().length > 0) {
    ensure(70)
    y -= 12
    drawText("NOTES", margin, y, 7.5, bold, soft)
    y -= 14
    for (const noteLine of wrapText(spec.note, regular, 9, contentWidth)) {
      if (y < 66) addPage()
      drawText(noteLine, margin, y, 9, regular, ink)
      y -= 12
    }
  }

  pages.forEach((pdfPage, index) => {
    pdfPage.drawLine({
      start: { x: margin, y: 42 },
      end: { x: pageWidth - margin, y: 42 },
      thickness: 0.6,
      color: line,
    })
    pdfPage.drawText(pdfSafe(spec.footer), {
      x: margin,
      y: 30,
      size: 7.5,
      font: regular,
      color: soft,
    })
    const pageLabel = `Page ${index + 1} of ${pages.length}`
    pdfPage.drawText(pageLabel, {
      x: pageWidth - margin - regular.widthOfTextAtSize(pageLabel, 7.5),
      y: 30,
      size: 7.5,
      font: regular,
      color: soft,
    })
  })

  return document.save()
}

const pdfFile = (bytes: Uint8Array, name: string): File =>
  new File([new Uint8Array(bytes)], name, { type: "application/pdf" })

const invoiceGenerator = defineTool("invoice-generator", async (input) => {
  const clientName = requiredOption(input, "clientName", "Acme Studio", "Add the client name.")
  const invoiceNumber = requiredOption(input, "invoiceNumber", "INV-104", "Add an invoice number.")
  const date = parseDate(
    requiredOption(input, "date", "2026-12-04", "Add the invoice date as YYYY-MM-DD."),
  )
  const items = parseLineItems(
    optionString(
      input,
      "lineItems",
      "Brand design | 1 | 1200\nHosting | 12 | 15\nPhoto license | 3 | 45",
    ),
  )
  const taxPercent = requireNonNegative(
    optionNumber(input, "taxPercent", 20),
    "The tax percentage cannot be negative.",
  )
  const discountPercent = requireNonNegative(
    optionNumber(input, "discountPercent", 0),
    "The discount percentage cannot be negative.",
  )
  if (taxPercent > 100 || discountPercent > 100) {
    return fail("Keep tax and discount at 100% or less.")
  }
  const totals = totalsFor(items, taxPercent, discountPercent)
  const note = optionString(input, "notes", "").trim()
  const totalsRows: Array<PdfTotal> = [{ label: "Subtotal", value: currency(totals.subtotal) }]
  if (discountPercent > 0) {
    totalsRows.push({
      label: `Discount (${percent(discountPercent)})`,
      value: `-${currency(totals.discount)}`,
    })
  }
  if (taxPercent > 0) {
    totalsRows.push({
      label: `Tax (${percent(taxPercent)})`,
      value: currency(totals.tax),
    })
  }
  totalsRows.push({ label: "Total", value: currency(totals.total), strong: true })
  const spec: PdfSpec = {
    title: "INVOICE",
    reference: invoiceNumber,
    meta: [
      { label: "Invoice no.", value: invoiceNumber },
      { label: "Date", value: formatDate(date) },
    ],
    partyLabel: "Bill to",
    partyName: clientName,
    items,
    totals: totalsRows,
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    accent: [0.478, 0.62, 0.494],
  }
  const bytes = await renderPdf(spec)
  const fileName = `invoice-${slugify(invoiceNumber) || "draft"}.pdf`
  return {
    text: [
      `Invoice ${invoiceNumber} for ${clientName}`,
      `Date: ${formatDate(date)}`,
      `Items: ${items.length}`,
      `Subtotal: ${currency(totals.subtotal)}`,
      ...(discountPercent > 0
        ? [`Discount (${percent(discountPercent)}): -${currency(totals.discount)}`]
        : []),
      ...(taxPercent > 0 ? [`Tax (${percent(taxPercent)}): ${currency(totals.tax)}`] : []),
      `Total: ${currency(totals.total)}`,
      `PDF: ${fileName}`,
    ].join("\n"),
    files: [pdfFile(bytes, fileName)],
  }
})

const quoteGenerator = defineTool("quote-generator", async (input) => {
  const clientName = requiredOption(input, "clientName", "Acme Studio", "Add the client name.")
  const quoteNumber = requiredOption(input, "quoteNumber", "Q-104", "Add a quote number.")
  const date = parseDate(
    requiredOption(input, "date", "2026-12-04", "Add the quote date as YYYY-MM-DD."),
  )
  const validityDays = Math.round(
    requirePositive(optionNumber(input, "validityDays", 30), "Validity must be at least one day."),
  )
  if (validityDays < 1) return fail("Validity must be at least one day.")
  const items = parseLineItems(
    optionString(
      input,
      "lineItems",
      "Website redesign | 1 | 4800\nCopywriting | 6 | 150\nLaunch support | 2 | 300",
    ),
  )
  const taxPercent = requireNonNegative(
    optionNumber(input, "taxPercent", 0),
    "The tax percentage cannot be negative.",
  )
  const discountPercent = requireNonNegative(
    optionNumber(input, "discountPercent", 0),
    "The discount percentage cannot be negative.",
  )
  if (taxPercent > 100 || discountPercent > 100) {
    return fail("Keep tax and discount at 100% or less.")
  }
  const totals = totalsFor(items, taxPercent, discountPercent)
  const expiry = addDays(date, validityDays)
  const note = optionString(input, "notes", "").trim()
  const totalsRows: Array<PdfTotal> = [{ label: "Subtotal", value: currency(totals.subtotal) }]
  if (discountPercent > 0) {
    totalsRows.push({
      label: `Discount (${percent(discountPercent)})`,
      value: `-${currency(totals.discount)}`,
    })
  }
  if (taxPercent > 0) {
    totalsRows.push({
      label: `Tax (${percent(taxPercent)})`,
      value: currency(totals.tax),
    })
  }
  totalsRows.push({ label: "Total", value: currency(totals.total), strong: true })
  const spec: PdfSpec = {
    title: "QUOTE",
    reference: quoteNumber,
    meta: [
      { label: "Quote no.", value: quoteNumber },
      { label: "Date", value: formatDate(date) },
      { label: "Valid until", value: formatDate(expiry) },
    ],
    partyLabel: "Prepared for",
    partyName: clientName,
    items,
    totals: totalsRows,
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    accent: [0.478, 0.62, 0.494],
  }
  const bytes = await renderPdf(spec)
  const fileName = `quote-${slugify(quoteNumber) || "draft"}.pdf`
  return {
    text: [
      `Quote ${quoteNumber} for ${clientName}`,
      `Date: ${formatDate(date)}`,
      `Valid until: ${formatDate(expiry)} (${validityDays} days)`,
      `Items: ${items.length}`,
      `Subtotal: ${currency(totals.subtotal)}`,
      ...(discountPercent > 0
        ? [`Discount (${percent(discountPercent)}): -${currency(totals.discount)}`]
        : []),
      ...(taxPercent > 0 ? [`Tax (${percent(taxPercent)}): ${currency(totals.tax)}`] : []),
      `Total: ${currency(totals.total)}`,
      `PDF: ${fileName}`,
    ].join("\n"),
    files: [pdfFile(bytes, fileName)],
  }
})

const PAYMENT_METHODS: Readonly<Record<string, string>> = {
  card: "Card",
  cash: "Cash",
  "bank transfer": "Bank transfer",
  check: "Check",
  other: "Other",
}

const receiptGenerator = defineTool("receipt-generator", async (input) => {
  const payer = requiredOption(input, "payer", "Jordan Lee", "Add who paid.")
  const amount = requirePositive(
    optionNumber(input, "amount", 250),
    "Enter a payment amount above zero.",
  )
  const date = parseDate(
    requiredOption(input, "date", "2026-12-04", "Add the payment date as YYYY-MM-DD."),
  )
  const methodKey = requiredOption(input, "method", "card", "Choose a payment method.")
  const method = PAYMENT_METHODS[methodKey] ?? methodKey
  const note = optionString(input, "note", "").trim()
  const reference = `RCT-${date.toISOString().slice(0, 10).replaceAll("-", "")}`
  const spec: PdfSpec = {
    title: "RECEIPT",
    reference,
    meta: [
      { label: "Receipt no.", value: reference },
      { label: "Date", value: formatDate(date) },
    ],
    partyLabel: "Received from",
    partyName: payer,
    details: [{ label: "Payment method", value: method }],
    totals: [{ label: "Amount paid", value: currency(amount), strong: true }],
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    accent: [0.478, 0.62, 0.494],
  }
  const bytes = await renderPdf(spec)
  const fileName = `receipt-${date.toISOString().slice(0, 10)}.pdf`
  return {
    text: [
      `Receipt for ${payer}`,
      `Amount paid: ${currency(amount)}`,
      `Date: ${formatDate(date)}`,
      `Method: ${method}`,
      ...(note.length > 0 ? [`Note: ${note}`] : []),
      `PDF: ${fileName}`,
    ].join("\n"),
    files: [pdfFile(bytes, fileName)],
  }
})

const profitMargin = defineGeneratorTool("profit-margin", (input) => {
  const cost = requireNonNegative(optionNumber(input, "cost", 60), "Cost cannot be negative.")
  const price = requirePositive(
    optionNumber(input, "price", 100),
    "Selling price must be above zero.",
  )
  const profit = price - cost
  const margin = (profit / price) * 100
  const markup = cost === 0 ? Number.POSITIVE_INFINITY : (profit / cost) * 100
  return [
    "Margin Sheet",
    "",
    `Cost: ${currency(cost)}`,
    `Price: ${currency(price)}`,
    `Profit: ${currency(profit)}`,
    `Margin: ${percent(margin)}`,
    `Markup: ${Number.isFinite(markup) ? percent(markup) : "n/a (no cost)"}`,
    "",
    "Margin is profit ÷ price. Markup is profit ÷ cost.",
  ].join("\n")
})

const roiCalculator = defineGeneratorTool("roi-calculator", (input) => {
  const initial = requirePositive(
    optionNumber(input, "initial", 1000),
    "Initial investment must be above zero.",
  )
  const final = requireNonNegative(
    optionNumber(input, "final", 1500),
    "Final value cannot be negative.",
  )
  const years = requirePositive(
    optionNumber(input, "years", 3),
    "Holding period must be above zero.",
  )
  const gain = final - initial
  const roi = (gain / initial) * 100
  const annualized = ((final / initial) ** (1 / years) - 1) * 100
  return [
    "Return Sheet",
    "",
    `Initial investment: ${currency(initial)}`,
    `Final value: ${currency(final)}`,
    `Gain/loss: ${currency(gain)}`,
    `ROI: ${percent(roi)}`,
    `Annualized ROI: ${percent(annualized)}`,
    "",
    `Annualized return assumes steady compounding over ${yearLabel(years)}.`,
  ].join("\n")
})

interface UnitDefinition {
  readonly group: "mass" | "volume" | "count"
  readonly factor: number
  readonly baseUnit: string
  readonly comparisonUnit: string
  readonly comparisonFactor: number
  readonly largeUnit: string
  readonly largeFactor: number
}

const UNITS: Readonly<Record<string, UnitDefinition>> = {
  g: {
    group: "mass",
    factor: 1,
    baseUnit: "g",
    comparisonUnit: "100 g",
    comparisonFactor: 100,
    largeUnit: "kg",
    largeFactor: 1000,
  },
  kg: {
    group: "mass",
    factor: 1000,
    baseUnit: "g",
    comparisonUnit: "100 g",
    comparisonFactor: 100,
    largeUnit: "kg",
    largeFactor: 1000,
  },
  ml: {
    group: "volume",
    factor: 1,
    baseUnit: "ml",
    comparisonUnit: "100 ml",
    comparisonFactor: 100,
    largeUnit: "L",
    largeFactor: 1000,
  },
  l: {
    group: "volume",
    factor: 1000,
    baseUnit: "ml",
    comparisonUnit: "100 ml",
    comparisonFactor: 100,
    largeUnit: "L",
    largeFactor: 1000,
  },
  piece: {
    group: "count",
    factor: 1,
    baseUnit: "piece",
    comparisonUnit: "piece",
    comparisonFactor: 1,
    largeUnit: "piece",
    largeFactor: 1,
  },
}

const unitPrice = defineGeneratorTool("unit-price", (input) => {
  const priceA = requirePositive(
    optionNumber(input, "priceA", 4),
    "Item A price must be above zero.",
  )
  const sizeA = requirePositive(
    optionNumber(input, "sizeA", 500),
    "Item A size must be above zero.",
  )
  const priceB = requirePositive(
    optionNumber(input, "priceB", 5.4),
    "Item B price must be above zero.",
  )
  const sizeB = requirePositive(
    optionNumber(input, "sizeB", 750),
    "Item B size must be above zero.",
  )
  const unitA = UNITS[optionString(input, "unitA", "g")]
  const unitB = UNITS[optionString(input, "unitB", "g")]
  if (unitA === undefined || unitB === undefined) {
    return fail("Choose a unit for both items.")
  }
  if (unitA.group !== unitB.group) {
    return fail("Choose compatible units: grams with kilograms, or millilitres with litres.")
  }
  const baseA = sizeA * unitA.factor
  const baseB = sizeB * unitB.factor
  const perA = priceA / baseA
  const perB = priceB / baseB
  const priceLine = (per: number, unit: UnitDefinition): string => {
    if (unit.group === "count") return `${currency(per)} per piece`
    const comparison = per * unit.comparisonFactor
    const large = per * unit.largeFactor
    return `${moneyPrecise(per)} per ${unit.baseUnit} · ${currency(comparison)} per ${unit.comparisonUnit} · ${currency(large)} per ${unit.largeUnit}`
  }
  const difference = Math.abs(perA - perB)
  const cheaper = perA < perB ? "Item A" : perB < perA ? "Item B" : "Neither"
  const savingPercent = Math.max(perA, perB) === 0 ? 0 : (difference / Math.max(perA, perB)) * 100
  return [
    "Unit Price",
    "",
    `Item A: ${currency(priceA)} for ${formatNumber(sizeA, 2)} ${optionString(input, "unitA", "g")}`,
    `  ${priceLine(perA, unitA)}`,
    `Item B: ${currency(priceB)} for ${formatNumber(sizeB, 2)} ${optionString(input, "unitB", "g")}`,
    `  ${priceLine(perB, unitB)}`,
    "",
    difference < 0.0000001
      ? `Both items cost the same per ${unitA.baseUnit}.`
      : `${cheaper} is better value: ${fixed(savingPercent, 1)}% cheaper per ${unitA.baseUnit}.`,
    "",
    "Compatible units are normalized before comparing. Prices exclude tax.",
  ].join("\n")
})

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "loan-calculator": loanCalculator,
  "compound-interest": compoundInterest,
  "savings-goal": savingsGoal,
  "tip-split": tipSplit,
  "salary-converter": salaryConverter,
  "vat-calculator": vatCalculator,
  "invoice-generator": invoiceGenerator,
  "quote-generator": quoteGenerator,
  "receipt-generator": receiptGenerator,
  "profit-margin": profitMargin,
  "roi-calculator": roiCalculator,
  "unit-price": unitPrice,
}
