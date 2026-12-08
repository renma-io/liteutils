/**
 * Local barcode encoders for Code 128 (subset B), EAN-13 and UPC-A.
 *
 * The tables are the published symbol patterns, not a dependency: each symbol
 * is a run-length row of bars and spaces. Rendering is one SVG path so a
 * barcode stays crisp at any size, and the copy never leaves the tab.
 */

export type BarcodeFormat = "code128" | "ean13" | "upca"

export interface EncodedBarcode {
  readonly format: BarcodeFormat
  readonly data: string
  readonly human: string
  readonly modules: string
  readonly checkDigit: string | undefined
  readonly symbology: string
}

export type BarcodeInput = {
  readonly format: string
  readonly data: string
}

export type BarcodeResult =
  | { readonly ok: true; readonly value: EncodedBarcode }
  | { readonly ok: false; readonly error: string }

const CODE128_PATTERNS = [
  "212222",
  "222122",
  "222221",
  "121223",
  "121322",
  "131222",
  "122213",
  "122312",
  "132212",
  "221213",
  "221312",
  "231212",
  "112232",
  "122132",
  "122231",
  "113222",
  "123122",
  "123221",
  "223211",
  "221132",
  "221231",
  "213212",
  "223112",
  "312131",
  "311222",
  "321122",
  "321221",
  "312212",
  "322112",
  "322211",
  "212123",
  "212321",
  "232121",
  "111323",
  "131123",
  "131321",
  "112313",
  "132113",
  "132311",
  "211313",
  "231113",
  "231311",
  "112133",
  "112331",
  "132131",
  "113123",
  "113321",
  "133121",
  "313121",
  "211331",
  "231131",
  "213113",
  "213311",
  "213131",
  "311123",
  "311321",
  "331121",
  "312113",
  "312311",
  "332111",
  "314111",
  "221411",
  "431111",
  "111224",
  "111422",
  "121124",
  "121421",
  "141122",
  "141221",
  "112214",
  "112412",
  "122114",
  "122411",
  "142112",
  "142211",
  "241211",
  "221114",
  "413111",
  "241112",
  "134111",
  "111242",
  "121142",
  "121241",
  "114212",
  "124112",
  "124211",
  "411212",
  "421112",
  "421211",
  "212141",
  "214121",
  "412121",
  "111143",
  "111341",
  "131141",
  "114113",
  "114311",
  "411113",
  "411311",
  "113141",
  "114131",
  "311141",
  "411131",
  "211412",
  "211214",
  "211232",
  "2331112",
] as const

const EAN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
] as const

const EAN_G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
] as const

const EAN_R = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
] as const

const EAN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
] as const

export const CODE128_MAX_CHARACTERS = 80

const patternBits = (pattern: string): string => {
  let bits = ""
  for (let index = 0; index < pattern.length; index += 1) {
    const width = pattern[index] ?? "0"
    bits += (index % 2 === 0 ? "1" : "0").repeat(Number(width))
  }
  return bits
}

const code128Symbol = (value: number): string => {
  const pattern = CODE128_PATTERNS[value]
  if (pattern === undefined) throw new Error(`Code 128 symbol ${value} is outside the table.`)
  return patternBits(pattern)
}

const digitsOnly = (data: string): boolean => /^\d+$/u.test(data)

const ean13Check = (firstTwelve: string): string => {
  let sum = 0
  for (let index = 0; index < firstTwelve.length; index += 1) {
    sum += Number(firstTwelve[index]) * (index % 2 === 0 ? 1 : 3)
  }
  return String((10 - (sum % 10)) % 10)
}

const upcCheck = (firstEleven: string): string => {
  let sum = 0
  for (let index = 0; index < firstEleven.length; index += 1) {
    sum += Number(firstEleven[index]) * (index % 2 === 0 ? 3 : 1)
  }
  return String((10 - (sum % 10)) % 10)
}

const encodeCode128 = (data: string): BarcodeResult => {
  if (data.length === 0) return { ok: false, error: "Enter the text or digits to encode." }
  if (data.length > CODE128_MAX_CHARACTERS) {
    return {
      ok: false,
      error: `Code 128 in this tool holds up to ${CODE128_MAX_CHARACTERS} characters. Shorten the data or split it into two labels.`,
    }
  }
  const values: Array<number> = []
  for (let index = 0; index < data.length; index += 1) {
    const code = data.codePointAt(index) ?? 0
    if (code < 32 || code > 126) {
      return {
        ok: false,
        error:
          "Code 128 in this tool accepts printable ASCII only. Remove control characters and accented letters.",
      }
    }
    values.push(code - 32)
  }
  const start = 104
  let checksum = start
  for (const [index, value] of values.entries()) checksum += value * (index + 1)
  const check = checksum % 103
  const modules =
    code128Symbol(start) +
    values.map((value) => code128Symbol(value)).join("") +
    code128Symbol(check) +
    code128Symbol(106)
  return {
    ok: true,
    value: {
      format: "code128",
      data,
      human: data,
      modules,
      checkDigit: String(check),
      symbology: "Code 128 B",
    },
  }
}

const encodeEan13 = (raw: string): BarcodeResult => {
  const data = raw.trim()
  if (!digitsOnly(data)) {
    return { ok: false, error: "EAN-13 uses 12 digits plus a check digit, or 13 digits." }
  }
  if (data.length !== 12 && data.length !== 13) {
    return {
      ok: false,
      error: `EAN-13 needs 12 digits to calculate the check digit or all 13 digits. This value has ${data.length}.`,
    }
  }
  const firstTwelve = data.slice(0, 12)
  const expected = ean13Check(firstTwelve)
  if (data.length === 13 && data[12] !== expected) {
    return {
      ok: false,
      error: `The check digit should be ${expected}, not ${data[12]}. Remove the last digit to let the tool calculate it.`,
    }
  }
  const full = `${firstTwelve}${expected}`
  const parity = EAN_PARITY[Number(full[0])] ?? EAN_PARITY[0]
  let left = ""
  for (let index = 0; index < 6; index += 1) {
    const digit = Number(full[index + 1])
    left += parity?.[index] === "G" ? (EAN_G[digit] ?? "") : (EAN_L[digit] ?? "")
  }
  let right = ""
  for (let index = 0; index < 6; index += 1) {
    right += EAN_R[Number(full[index + 7])] ?? ""
  }
  return {
    ok: true,
    value: {
      format: "ean13",
      data: full,
      human: full,
      modules: `101${left}01010${right}101`,
      checkDigit: expected,
      symbology: "EAN-13",
    },
  }
}

const encodeUpcA = (raw: string): BarcodeResult => {
  const data = raw.trim()
  if (!digitsOnly(data)) {
    return { ok: false, error: "UPC-A uses 11 digits plus a check digit, or all 12 digits." }
  }
  if (data.length !== 11 && data.length !== 12) {
    return {
      ok: false,
      error: `UPC-A needs 11 digits to calculate the check digit or all 12 digits. This value has ${data.length}.`,
    }
  }
  const firstEleven = data.slice(0, 11)
  const expected = upcCheck(firstEleven)
  if (data.length === 12 && data[11] !== expected) {
    return {
      ok: false,
      error: `The check digit should be ${expected}, not ${data[11]}. Remove the last digit to let the tool calculate it.`,
    }
  }
  const full = `${firstEleven}${expected}`
  let left = ""
  for (let index = 0; index < 6; index += 1) left += EAN_L[Number(full[index])] ?? ""
  let right = ""
  for (let index = 6; index < 12; index += 1) right += EAN_R[Number(full[index])] ?? ""
  return {
    ok: true,
    value: {
      format: "upca",
      data: full,
      human: full,
      modules: `101${left}01010${right}101`,
      checkDigit: expected,
      symbology: "UPC-A",
    },
  }
}

export const encodeBarcode = (input: BarcodeInput): BarcodeResult => {
  switch (input.format) {
    case "code128":
      return encodeCode128(input.data.trim())
    case "ean13":
      return encodeEan13(input.data)
    case "upca":
      return encodeUpcA(input.data)
    default:
      return { ok: false, error: "Choose Code 128, EAN-13 or UPC-A." }
  }
}

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")

export interface SvgOptions {
  readonly moduleWidth: number
  readonly height: number
  readonly quietZone: number
  readonly showText: boolean
}

export const barcodeSvg = (barcode: EncodedBarcode, options: SvgOptions): string => {
  const moduleWidth = Math.min(10, Math.max(1, options.moduleWidth))
  const height = Math.min(200, Math.max(40, options.height))
  const quiet = Math.min(30, Math.max(0, options.quietZone))
  const totalModules = barcode.modules.length + quiet * 2
  const textHeight = options.showText ? 22 : 0
  const width = totalModules * moduleWidth
  const svgHeight = height + textHeight
  let path = ""
  let x = quiet * moduleWidth
  for (const bit of barcode.modules) {
    if (bit === "1") path += `M${x} 0h${moduleWidth}v${height}h-${moduleWidth}z`
    x += moduleWidth
  }
  const text = options.showText
    ? `<text x="${width / 2}" y="${height + 16}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" fill="#111">${escapeXml(barcode.human)}</text>`
    : ""
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${svgHeight}" viewBox="0 0 ${width} ${svgHeight}" role="img" aria-label="${escapeXml(barcode.symbology)} barcode for ${escapeXml(barcode.human)}"><rect width="${width}" height="${svgHeight}" fill="#fff"/><path d="${path}" fill="#111" shape-rendering="crispEdges"/>${text}</svg>`
}
