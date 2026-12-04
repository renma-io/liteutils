import { numberField, options, selectField, textareaField, textField } from "./_helpers.mjs"

export default {
  "loan-calculator": {
    fields: [
      numberField("principal", "Loan amount", 300000, { min: 1, step: 1000, unit: "$" }),
      numberField("annualRate", "Interest rate", 6, { min: 0, step: 0.01, unit: "%" }),
      numberField("years", "Term", 30, { min: 0.1, max: 100, step: 0.5, unit: "years" }),
      numberField("extraPayment", "Extra monthly payment", 0, {
        min: 0,
        step: 10,
        unit: "$/mo",
        hint: "Optional. Every extra dollar goes straight to principal.",
      }),
    ],
    exampleInput: { principal: "300000", annualRate: "6", years: "30", extraPayment: "0" },
  },
  "compound-interest": {
    fields: [
      numberField("principal", "Starting principal", 10000, { min: 0, step: 100, unit: "$" }),
      numberField("annualRate", "Annual rate", 5, { min: 0, step: 0.01, unit: "%" }),
      numberField("years", "Years", 10, { min: 0.1, max: 100, step: 0.5, unit: "years" }),
      selectField(
        "frequency",
        "Compounding",
        "annual",
        options(
          ["annual", "Annual"],
          ["semiannual", "Semiannual"],
          ["quarterly", "Quarterly"],
          ["monthly", "Monthly"],
          ["weekly", "Weekly"],
          ["daily", "Daily"],
        ),
      ),
      numberField("monthlyContribution", "Monthly contribution", 0, {
        min: 0,
        step: 10,
        unit: "$/mo",
      }),
    ],
    exampleInput: {
      principal: "10000",
      annualRate: "5",
      years: "10",
      frequency: "annual",
      monthlyContribution: "0",
    },
  },
  "savings-goal": {
    fields: [
      numberField("target", "Savings target", 10000, { min: 1, step: 100, unit: "$" }),
      numberField("current", "Already saved", 1000, { min: 0, step: 100, unit: "$" }),
      numberField("annualRate", "Annual rate", 4, { min: 0, step: 0.01, unit: "%" }),
      numberField("years", "Years to save", 5, { min: 0.1, max: 100, step: 0.5, unit: "years" }),
    ],
    exampleInput: { target: "10000", current: "1000", annualRate: "4", years: "5" },
  },
  "tip-split": {
    fields: [
      numberField("bill", "Bill", 120, { min: 0, step: 1, unit: "$" }),
      numberField("tipPercent", "Tip", 18, { min: 0, max: 100, step: 1, unit: "%" }),
      numberField("people", "People", 4, { min: 1, max: 100, step: 1 }),
      numberField("taxPercent", "Tax (optional)", 0, { min: 0, max: 100, step: 0.1, unit: "%" }),
    ],
    exampleInput: { bill: "120", tipPercent: "18", people: "4", taxPercent: "0" },
  },
  "salary-converter": {
    fields: [
      selectField(
        "mode",
        "Convert from",
        "hourly",
        options(["hourly", "Hourly rate"], ["annual", "Annual salary"]),
      ),
      numberField("hourlyRate", "Hourly rate", 30, {
        min: 0,
        step: 0.01,
        unit: "$/h",
        hint: "Used when converting from an hourly rate.",
      }),
      numberField("annualSalary", "Annual salary", 62400, {
        min: 0,
        step: 100,
        unit: "$/year",
        hint: "Used when converting from an annual salary.",
      }),
      numberField("hoursPerWeek", "Hours per week", 40, { min: 1, max: 168, step: 0.5 }),
      numberField("weeksPerYear", "Weeks per year", 52, { min: 1, max: 53, step: 1 }),
    ],
    exampleInput: {
      mode: "hourly",
      hourlyRate: "30",
      annualSalary: "62400",
      hoursPerWeek: "40",
      weeksPerYear: "52",
    },
  },
  "vat-calculator": {
    fields: [
      numberField("amount", "Amount", 100, { min: 0, step: 0.01, unit: "$" }),
      numberField("rate", "Tax rate", 20, { min: 0, max: 100, step: 0.1, unit: "%" }),
      selectField(
        "mode",
        "Direction",
        "add",
        options(["add", "Add tax (net to gross)"], ["remove", "Remove tax (gross to net)"]),
      ),
    ],
    exampleInput: { amount: "100", rate: "20", mode: "add" },
  },
  "invoice-generator": {
    fields: [
      textField("clientName", "Client name", "Acme Studio"),
      textField("invoiceNumber", "Invoice number", "INV-104"),
      textField("date", "Invoice date", "2026-12-04", { hint: "Use YYYY-MM-DD." }),
      textareaField(
        "lineItems",
        "Line items",
        "Brand design | 1 | 1200\nHosting | 12 | 15\nPhoto license | 3 | 45",
        { hint: "One item per line: description | qty | unit price." },
      ),
      numberField("taxPercent", "Tax", 20, { min: 0, max: 100, step: 0.1, unit: "%" }),
      numberField("discountPercent", "Discount", 0, { min: 0, max: 100, step: 0.1, unit: "%" }),
      textareaField("notes", "Notes", "Thank you. Payment due within 14 days."),
    ],
    exampleInput: {
      clientName: "Acme Studio",
      invoiceNumber: "INV-104",
      date: "2026-12-04",
      lineItems: "Brand design | 1 | 1200\nHosting | 12 | 15\nPhoto license | 3 | 45",
      taxPercent: "20",
      discountPercent: "0",
      notes: "Thank you. Payment due within 14 days.",
    },
  },
  "quote-generator": {
    fields: [
      textField("clientName", "Client name", "Acme Studio"),
      textField("quoteNumber", "Quote number", "Q-104"),
      textField("date", "Quote date", "2026-12-04", { hint: "Use YYYY-MM-DD." }),
      numberField("validityDays", "Valid for", 30, { min: 1, max: 365, step: 1, unit: "days" }),
      textareaField(
        "lineItems",
        "Line items",
        "Website redesign | 1 | 4800\nCopywriting | 6 | 150\nLaunch support | 2 | 300",
        { hint: "One item per line: description | qty | unit price." },
      ),
      numberField("taxPercent", "Tax", 0, { min: 0, max: 100, step: 0.1, unit: "%" }),
      numberField("discountPercent", "Discount", 0, { min: 0, max: 100, step: 0.1, unit: "%" }),
      textareaField("notes", "Notes", "Prices are valid until the date above."),
    ],
    exampleInput: {
      clientName: "Acme Studio",
      quoteNumber: "Q-104",
      date: "2026-12-04",
      validityDays: "30",
      lineItems: "Website redesign | 1 | 4800\nCopywriting | 6 | 150\nLaunch support | 2 | 300",
      taxPercent: "0",
      discountPercent: "0",
      notes: "Prices are valid until the date above.",
    },
  },
  "receipt-generator": {
    fields: [
      textField("payer", "Received from", "Jordan Lee"),
      numberField("amount", "Amount paid", 250, { min: 0.01, step: 0.01, unit: "$" }),
      textField("date", "Payment date", "2026-12-04", { hint: "Use YYYY-MM-DD." }),
      selectField(
        "method",
        "Payment method",
        "card",
        options(
          ["card", "Card"],
          ["cash", "Cash"],
          ["bank transfer", "Bank transfer"],
          ["check", "Check"],
          ["other", "Other"],
        ),
      ),
      textareaField("note", "Note", "Payment in full for December."),
    ],
    exampleInput: {
      payer: "Jordan Lee",
      amount: "250",
      date: "2026-12-04",
      method: "card",
      note: "Payment in full for December.",
    },
  },
  "profit-margin": {
    fields: [
      numberField("cost", "Cost", 60, { min: 0, step: 0.01, unit: "$" }),
      numberField("price", "Selling price", 100, { min: 0.01, step: 0.01, unit: "$" }),
    ],
    exampleInput: { cost: "60", price: "100" },
  },
  "roi-calculator": {
    fields: [
      numberField("initial", "Initial investment", 1000, { min: 0.01, step: 100, unit: "$" }),
      numberField("final", "Final value", 1500, { min: 0, step: 100, unit: "$" }),
      numberField("years", "Holding period", 3, { min: 0.1, max: 100, step: 0.5, unit: "years" }),
    ],
    exampleInput: { initial: "1000", final: "1500", years: "3" },
  },
  "unit-price": {
    fields: [
      numberField("priceA", "Item A price", 4, { min: 0.01, step: 0.01, unit: "$" }),
      numberField("sizeA", "Item A size", 500, { min: 0.01, step: 1 }),
      selectField(
        "unitA",
        "Item A unit",
        "g",
        options(
          ["g", "Grams"],
          ["kg", "Kilograms"],
          ["ml", "Millilitres"],
          ["l", "Litres"],
          ["piece", "Pieces"],
        ),
      ),
      numberField("priceB", "Item B price", 5.4, { min: 0.01, step: 0.01, unit: "$" }),
      numberField("sizeB", "Item B size", 750, { min: 0.01, step: 1 }),
      selectField(
        "unitB",
        "Item B unit",
        "g",
        options(
          ["g", "Grams"],
          ["kg", "Kilograms"],
          ["ml", "Millilitres"],
          ["l", "Litres"],
          ["piece", "Pieces"],
        ),
      ),
    ],
    exampleInput: {
      priceA: "4",
      sizeA: "500",
      unitA: "g",
      priceB: "5.4",
      sizeB: "750",
      unitB: "g",
    },
  },
}
