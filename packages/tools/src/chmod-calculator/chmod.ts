/**
 * Unix permission bits without a shell. The parser accepts the two forms a
 * person actually has at hand: an octal mode such as 755 or 4755, or a
 * symbolic mode such as rwxr-xr-x (an optional leading file type is ignored).
 */

export interface Permissions {
  readonly bits: number
  readonly octal: string
  readonly symbolic: string
}

const SYMBOLIC = /^[-dlcbps]?[rwxStTs-]{9}$/u
const OCTAL = /^[0-7]{1,4}$/u

const classSymbolic = (
  bits: number,
  read: number,
  write: number,
  execute: number,
  special: number,
  specialLetter: string,
): string => {
  const r = (bits & read) !== 0 ? "r" : "-"
  const w = (bits & write) !== 0 ? "w" : "-"
  const hasExecute = (bits & execute) !== 0
  const hasSpecial = (bits & special) !== 0
  const x = hasSpecial
    ? hasExecute
      ? specialLetter
      : specialLetter.toUpperCase()
    : hasExecute
      ? "x"
      : "-"
  return `${r}${w}${x}`
}

export const symbolicOf = (bits: number): string =>
  [
    classSymbolic(bits, 0o400, 0o200, 0o100, 0o4000, "s"),
    classSymbolic(bits, 0o040, 0o020, 0o010, 0o2000, "s"),
    classSymbolic(bits, 0o004, 0o002, 0o001, 0o1000, "t"),
  ].join("")

export const octalOf = (bits: number): string => bits.toString(8).padStart(3, "0")

const parseSymbolic = (value: string): number => {
  const text = value.length === 10 ? value.slice(1) : value
  if (!/^[rwxStTs-]{9}$/u.test(text)) {
    throw new Error(
      "Use nine permission characters such as rwxr-xr-x, or an octal mode such as 755.",
    )
  }
  let bits = 0
  const classes: ReadonlyArray<{
    readonly offset: number
    readonly read: number
    readonly write: number
    readonly execute: number
    readonly special: number
    readonly specialLetters: string
  }> = [
    { offset: 0, read: 0o400, write: 0o200, execute: 0o100, special: 0o4000, specialLetters: "sS" },
    { offset: 3, read: 0o040, write: 0o020, execute: 0o010, special: 0o2000, specialLetters: "sS" },
    { offset: 6, read: 0o004, write: 0o002, execute: 0o001, special: 0o1000, specialLetters: "tT" },
  ]
  for (const group of classes) {
    const r = text[group.offset]
    const w = text[group.offset + 1]
    const x = text[group.offset + 2]
    if (r !== "r" && r !== "-") throw new Error(`“${String(r)}” is not a read permission.`)
    if (w !== "w" && w !== "-") throw new Error(`“${String(w)}” is not a write permission.`)
    if (r === "r") bits |= group.read
    if (w === "w") bits |= group.write
    if (x === "x") bits |= group.execute
    else if (x !== undefined && group.specialLetters.includes(x)) {
      bits |= group.special
      if (x === x.toLowerCase()) bits |= group.execute
    } else if (x !== "-") {
      throw new Error(`“${String(x)}” is not an execute or special permission.`)
    }
  }
  return bits
}

export const parsePermissions = (input: string): Permissions => {
  const text = input.trim()
  if (text.length === 0) {
    throw new Error("Enter permission bits, for example 644 or rw-r--r--.")
  }
  let bits: number
  if (OCTAL.test(text)) {
    bits = Number.parseInt(text, 8)
    if (!Number.isInteger(bits) || bits < 0 || bits > 0o7777) {
      throw new Error("An octal mode has one to four digits from 0 to 7.")
    }
  } else if (SYMBOLIC.test(text)) {
    bits = parseSymbolic(text)
  } else {
    throw new Error(
      "Use an octal mode such as 755 or 4755, or nine permission characters such as rwxr-xr-x.",
    )
  }
  return { bits, octal: octalOf(bits), symbolic: symbolicOf(bits) }
}

export const permissionClasses = (
  bits: number,
): ReadonlyArray<{
  readonly className: string
  readonly read: boolean
  readonly write: boolean
  readonly execute: boolean
}> => [
  {
    className: "Owner",
    read: (bits & 0o400) !== 0,
    write: (bits & 0o200) !== 0,
    execute: (bits & 0o100) !== 0,
  },
  {
    className: "Group",
    read: (bits & 0o040) !== 0,
    write: (bits & 0o020) !== 0,
    execute: (bits & 0o010) !== 0,
  },
  {
    className: "Other",
    read: (bits & 0o004) !== 0,
    write: (bits & 0o002) !== 0,
    execute: (bits & 0o001) !== 0,
  },
]

export const specialLabels = (bits: number): ReadonlyArray<string> => {
  const labels: Array<string> = []
  if ((bits & 0o4000) !== 0) labels.push("setuid")
  if ((bits & 0o2000) !== 0) labels.push("setgid")
  if ((bits & 0o1000) !== 0) labels.push("sticky")
  return labels
}
