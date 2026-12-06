import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi
const CARD_PATTERN = /\b(?:\d[ -]?){12,18}\d\b/g
const PHONE_PATTERN = /(?<![\d])(?:\+?\d[\d\s().-]{5,18}\d)(?![\d])/g
const NAME_PATTERN =
  /\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?[ \t]+[A-Z][a-z'’-]+(?:[ \t]+[A-Z][a-z'’-]+)?\b|\b[A-Z][a-z'’-]+[ \t]+[A-Z][a-z'’-]+(?:[ \t]+[A-Z][a-z'’-]+)?\b/g

const NAME_STOPWORDS = new Set([
  "The",
  "This",
  "That",
  "These",
  "Those",
  "A",
  "An",
  "And",
  "But",
  "Or",
  "If",
  "When",
  "Where",
  "While",
  "With",
  "From",
  "Into",
  "Over",
  "Under",
  "After",
  "Before",
  "Every",
  "Each",
  "Some",
  "Any",
  "All",
  "No",
  "Not",
  "Our",
  "Your",
  "Their",
  "Its",
  "It",
  "We",
  "You",
  "They",
  "He",
  "She",
  "His",
  "Her",
  "Contact",
  "Email",
  "Phone",
  "Call",
  "Text",
  "File",
  "Image",
  "Password",
  "Passphrase",
  "Keep",
  "Make",
  "Use",
  "Open",
  "Close",
  "Run",
  "Copy",
  "Paste",
  "Add",
  "Remove",
  "Read",
  "Write",
  "Liteutils",
  "Signal",
  "Northstar",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
])

const isCardPattern = (value: string): boolean => {
  const digits = value.replaceAll(/\D/g, "")
  return digits.length >= 13 && digits.length <= 19
}

const redactNames = (value: string): { readonly text: string; readonly count: number } => {
  let count = 0
  const text = value.replace(NAME_PATTERN, (match) => {
    const words = match.split(/[ \t]+/u).filter((word) => word.length > 0)
    const titled = /^(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?$/iu.test(words[0] ?? "")
    if (titled && words.length >= 2) {
      count += 1
      return "[name]"
    }
    let start = 0
    while (start < words.length - 1 && NAME_STOPWORDS.has(words[start] ?? "")) start += 1
    if (words.length - start < 2) return match
    count += 1
    const prefix = words.slice(0, start).join(" ")
    return prefix.length === 0 ? "[name]" : `${prefix} [name]`
  })
  return { text, count }
}

interface Counts {
  email: number
  phone: number
  card: number
  name: number
}

/** Copied from the frozen legacy redactor, including its replacement order. */
const redact = (
  text: string,
  flags: Readonly<Record<keyof Counts, boolean>>,
): { readonly text: string; readonly counts: Counts } => {
  const counts: Counts = { email: 0, phone: 0, card: 0, name: 0 }
  let output = text

  if (flags.email) {
    output = output.replace(EMAIL_PATTERN, () => {
      counts.email += 1
      return "[email]"
    })
  }
  if (flags.card) {
    output = output.replace(CARD_PATTERN, (match) => {
      if (!isCardPattern(match)) return match
      counts.card += 1
      return "[card]"
    })
  }
  if (flags.phone) {
    output = output.replace(PHONE_PATTERN, (match) => {
      const digits = match.replaceAll(/\D/g, "")
      if (digits.length < 7 || digits.length > 15) return match
      if (/^\d{4}-\d{2}-\d{2}$/u.test(match)) return match
      if (/^(?:\d{1,3}\.){3}\d{1,3}$/u.test(match)) return match
      counts.phone += 1
      return "[phone]"
    })
  }
  if (flags.name) {
    const names = redactNames(output)
    output = names.text
    counts.name = names.count
  }

  return { text: output, counts }
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Paste the text you want to redact first.",
            "The redactor needs some text before it can replace anything.",
          ),
        ],
      }
    }

    const { text: output, counts } = redact(values.text, {
      email: values.redactEmails,
      phone: values.redactPhones,
      card: values.redactCards,
      name: values.redactNames,
    })
    const total = counts.email + counts.phone + counts.card + counts.name
    const primaryText = [
      `Redacted ${total} ${total === 1 ? "match" : "matches"}`,
      `email ${counts.email} · phone ${counts.phone} · card ${counts.card} · name ${counts.name}`,
      "",
      output,
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.code("text", output, { fileName: "redacted.txt" }),
        B.stats([
          ["Matches", String(total)],
          ["Emails", String(counts.email)],
          ["Phones", String(counts.phone)],
          ["Cards", String(counts.card)],
          ["Names", String(counts.name)],
        ]),
      ],
    }
  },
})
