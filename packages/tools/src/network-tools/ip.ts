/**
 * Pure BigInt address math for the network tools. No host lookup, DNS, socket
 * or clock is involved; every answer is derived from the entered address.
 */

export type IpVersion = 4 | 6

export interface ParsedAddress {
  readonly version: IpVersion
  readonly value: bigint
}

export interface ParsedCidr extends ParsedAddress {
  readonly prefix: number
}

export type AddressResult =
  | { readonly ok: true; readonly address: ParsedAddress }
  | { readonly ok: false; readonly message: string }

export type CidrResult =
  | { readonly ok: true; readonly cidr: ParsedCidr }
  | { readonly ok: false; readonly message: string }

export const bitWidth = (version: IpVersion): bigint => (version === 4 ? 32n : 128n)
export const maxPrefix = (version: IpVersion): number => (version === 4 ? 32 : 128)

export const parseIpv4 = (input: string): bigint | undefined => {
  const parts = input.trim().split(".")
  if (parts.length !== 4) return undefined
  let value = 0n
  for (const part of parts) {
    if (!/^\d{1,3}$/u.test(part)) return undefined
    const octet = Number(part)
    if (octet > 255) return undefined
    value = (value << 8n) | BigInt(octet)
  }
  return value
}

export const formatIpv4 = (value: bigint): string =>
  [24n, 16n, 8n, 0n].map((shift) => String((value >> shift) & 0xffn)).join(".")

const ipv4TailToGroups = (tail: string): ReadonlyArray<string> | undefined => {
  const value = parseIpv4(tail)
  if (value === undefined) return undefined
  return [((value >> 16n) & 0xffffn).toString(16), (value & 0xffffn).toString(16)]
}

const ipv6Groups = (raw: string): ReadonlyArray<string> | undefined => {
  if (raw.length === 0) return []
  const parts = raw.split(":")
  const groups: Array<string> = []
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index] ?? ""
    if (part.length === 0) return undefined
    if (part.includes(".")) {
      if (index !== parts.length - 1) return undefined
      const tail = ipv4TailToGroups(part)
      if (tail === undefined) return undefined
      groups.push(...tail)
      continue
    }
    if (!/^[0-9a-f]{1,4}$/iu.test(part)) return undefined
    groups.push(part)
  }
  return groups
}

export const parseIpv6 = (input: string): bigint | undefined => {
  let text = input.trim().toLowerCase()
  if (text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1)
  if (text.includes("%")) return undefined
  const pieces = text.split("::")
  if (pieces.length > 2) return undefined
  const left = ipv6Groups(pieces[0] ?? "")
  const right = pieces.length === 2 ? ipv6Groups(pieces[1] ?? "") : []
  if (left === undefined || right === undefined) return undefined
  let groups: ReadonlyArray<string>
  if (pieces.length === 2) {
    const fill = 8 - left.length - right.length
    if (fill < 1) return undefined
    groups = [...left, ...Array.from({ length: fill }, () => "0"), ...right]
  } else {
    if (left.length !== 8) return undefined
    groups = left
  }
  if (groups.length !== 8) return undefined
  let value = 0n
  for (const group of groups) {
    value = (value << 16n) | BigInt(Number.parseInt(group, 16))
  }
  return value
}

export const formatIpv6 = (value: bigint): string => {
  const groups = Array.from({ length: 8 }, (_, index) =>
    ((value >> BigInt(16 * (7 - index))) & 0xffffn).toString(16),
  )
  let bestStart = -1
  let bestLength = 0
  let index = 0
  while (index < groups.length) {
    if (groups[index] !== "0") {
      index += 1
      continue
    }
    let end = index
    while (end < groups.length && groups[end] === "0") end += 1
    const length = end - index
    if (length >= 2 && length > bestLength) {
      bestStart = index
      bestLength = length
    }
    index = end
  }
  if (bestLength < 2) return groups.join(":")
  const before = groups.slice(0, bestStart).join(":")
  const after = groups.slice(bestStart + bestLength).join(":")
  if (before.length === 0 && after.length === 0) return "::"
  if (before.length === 0) return `::${after}`
  if (after.length === 0) return `${before}::`
  return `${before}::${after}`
}

export const expandIpv6 = (value: bigint): string =>
  Array.from({ length: 8 }, (_, index) =>
    ((value >> BigInt(16 * (7 - index))) & 0xffffn).toString(16).padStart(4, "0"),
  ).join(":")

export const parseAddress = (input: string): AddressResult => {
  const text = input.trim()
  if (text.length === 0) return { ok: false, message: "Enter an IP address first." }
  const ipv4 = parseIpv4(text)
  if (ipv4 !== undefined) return { ok: true, address: { version: 4, value: ipv4 } }
  const ipv6 = parseIpv6(text)
  if (ipv6 !== undefined) return { ok: true, address: { version: 6, value: ipv6 } }
  return {
    ok: false,
    message: `“${text}” is not an IPv4 or IPv6 address. Check the four octets or the eight hexadecimal groups.`,
  }
}

export const parseCidr = (input: string, fallbackPrefix: number): CidrResult => {
  const text = input.trim()
  if (text.length === 0) return { ok: false, message: "Enter an IP address or CIDR block." }
  const slash = text.lastIndexOf("/")
  const addressText = slash === -1 ? text : text.slice(0, slash)
  const parsed = parseAddress(addressText)
  if (!parsed.ok) return { ok: false, message: parsed.message }
  const max = maxPrefix(parsed.address.version)
  let prefix = fallbackPrefix
  if (slash !== -1) {
    const raw = text.slice(slash + 1).trim()
    if (!/^\d{1,3}$/u.test(raw)) {
      return { ok: false, message: "The prefix length must be a whole number after the slash." }
    }
    prefix = Number(raw)
  }
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > max) {
    return {
      ok: false,
      message: `This is an IPv${parsed.address.version} address, so the prefix must be between 0 and ${max}.`,
    }
  }
  return { ok: true, cidr: { ...parsed.address, prefix } }
}

export const formatAddress = (address: ParsedAddress): string =>
  address.version === 4 ? formatIpv4(address.value) : formatIpv6(address.value)

export const formatCidr = (address: ParsedCidr): string =>
  `${formatAddress(address)}/${address.prefix}`

export const maskFor = (version: IpVersion, prefix: number): bigint => {
  const bits = bitWidth(version)
  if (prefix <= 0) return 0n
  const shift = bits - BigInt(prefix)
  return (((1n << bits) - 1n) >> shift) << shift
}

export interface SubnetRange {
  readonly network: bigint
  readonly last: bigint
  readonly mask: bigint
  readonly wildcard: bigint
}

export const subnetOf = (address: ParsedCidr): SubnetRange => {
  const bits = bitWidth(address.version)
  const mask = maskFor(address.version, address.prefix)
  const network = address.value & mask
  const wildcard = (1n << bits) - 1n - mask
  return { network, last: network | wildcard, mask, wildcard }
}

export const hostCount = (address: ParsedCidr): bigint => {
  if (address.version === 6) return 1n << (128n - BigInt(address.prefix))
  if (address.prefix >= 31) return 1n << (32n - BigInt(address.prefix))
  return (1n << (32n - BigInt(address.prefix))) - 2n
}

export const firstHost = (address: ParsedCidr): bigint => {
  const range = subnetOf(address)
  if (address.version === 6) return range.network
  return address.prefix >= 31 ? range.network : range.network + 1n
}

export const lastHost = (address: ParsedCidr): bigint => {
  const range = subnetOf(address)
  if (address.version === 6) return range.last
  return address.prefix >= 31 ? range.last : range.last - 1n
}

export interface SplitResult {
  readonly cidrs: ReadonlyArray<ParsedCidr>
  readonly total: bigint
  readonly truncated: boolean
}

export const splitCidr = (address: ParsedCidr, targetPrefix: number, cap: number): SplitResult => {
  if (targetPrefix < address.prefix) {
    return { cidrs: [], total: 0n, truncated: false }
  }
  const total = 1n << BigInt(targetPrefix - address.prefix)
  const count = total > BigInt(cap) ? cap : Number(total)
  const step = 1n << (bitWidth(address.version) - BigInt(targetPrefix))
  const cidrs: Array<ParsedCidr> = []
  for (let index = 0; index < count; index += 1) {
    const network =
      (address.value & maskFor(address.version, address.prefix)) + BigInt(index) * step
    cidrs.push({ version: address.version, value: network, prefix: targetPrefix })
  }
  return { cidrs, total, truncated: total > BigInt(cap) }
}

export interface RangeResult {
  readonly cidrs: ReadonlyArray<string>
  readonly truncated: boolean
}

/** Minimal aligned CIDR list covering an inclusive IPv4 range. */
export const rangeToCidrs = (start: bigint, end: bigint, cap = 4096): RangeResult => {
  if (start > end) return { cidrs: [], truncated: false }
  const cidrs: Array<string> = []
  let current = start
  while (current <= end) {
    if (cidrs.length >= cap) return { cidrs, truncated: true }
    const remaining = end - current + 1n
    let suffix = 0
    while (suffix < 32) {
      const size = 1n << BigInt(suffix + 1)
      if (current % size !== 0n || size > remaining) break
      suffix += 1
    }
    cidrs.push(`${formatIpv4(current)}/${32 - suffix}`)
    current += 1n << BigInt(suffix)
  }
  return { cidrs, truncated: false }
}
