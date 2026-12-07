import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  expandIpv6,
  firstHost,
  formatAddress,
  formatCidr,
  formatIpv4,
  formatIpv6,
  hostCount,
  lastHost,
  maxPrefix,
  parseAddress,
  parseCidr,
  parseIpv4,
  rangeToCidrs,
  splitCidr,
  subnetOf,
  type ParsedCidr,
} from "./ip.ts"
import { meta } from "./meta.ts"

type NetworkValues = ValuesOf<typeof meta.fields>

const MAX_SPLIT = 4096

const failure = (title: string, body?: string): Result => ({
  blocks: [B.notice("error", title, body)],
  primaryText: title,
})

const numberText = (value: bigint): string => value.toString()

const subnet = (values: NetworkValues): Result => {
  const parsed = parseCidr(values.address, values.prefix)
  if (!parsed.ok) return failure("Check the address.", parsed.message)
  if (parsed.cidr.version !== 4) {
    return failure(
      "Use the IPv6 Calculator.",
      "This page reports an IPv4 broadcast and dotted netmask. IPv6 has no broadcast address; switch to the IPv6 preset for that math.",
    )
  }
  const cidr = parsed.cidr
  const range = subnetOf(cidr)
  const networkCidr = formatCidr({ ...cidr, value: range.network })
  const first = firstHost(cidr)
  const last = lastHost(cidr)
  const hosts = hostCount(cidr)
  return {
    primaryText: networkCidr,
    blocks: [
      B.metric("Network", networkCidr, { caption: `Usable hosts: ${numberText(hosts)}` }),
      B.stats([
        ["Broadcast", formatIpv4(range.last)],
        ["First host", formatIpv4(first)],
        ["Last host", formatIpv4(last)],
        ["Usable hosts", numberText(hosts)],
        ["Netmask", formatIpv4(range.mask)],
        ["Wildcard", formatIpv4(range.wildcard)],
      ]),
      B.table(
        ["Field", "Value"],
        [
          ["Address", formatAddress(cidr)],
          ["Prefix", `/${cidr.prefix}`],
          ["Network", formatIpv4(range.network)],
          ["Broadcast", formatIpv4(range.last)],
          ["Mask bits", `/${cidr.prefix}`],
        ],
        { title: "Subnet facts", csvName: "subnet.csv" },
      ),
    ],
  }
}

const split = (values: NetworkValues): Result => {
  const parsed = parseCidr(values.address, values.prefix)
  if (!parsed.ok) return failure("Check the address.", parsed.message)
  const cidr = parsed.cidr
  const max = maxPrefix(cidr.version)
  const target = Math.trunc(values.splitPrefix)
  if (target > max) {
    return failure(
      "The new prefix is too long.",
      `An IPv${cidr.version} address allows at most /${max}.`,
    )
  }
  if (target <= cidr.prefix) {
    return failure(
      "Choose a longer prefix.",
      `The source is /${cidr.prefix}; the split prefix must be between /${cidr.prefix + 1} and /${max}.`,
    )
  }
  const result = splitCidr(cidr, target, MAX_SPLIT)
  const rows = result.cidrs.map((block) => {
    const range = subnetOf(block)
    return [
      formatCidr(block),
      formatAddress({ ...block, value: range.network }),
      addressText(block.version, firstHost(block)),
      addressText(block.version, lastHost(block)),
      numberText(hostCount(block)),
    ]
  })
  const total = numberText(result.total)
  return {
    primaryText: result.cidrs.map((block) => formatCidr(block)).join("\n"),
    blocks: [
      B.table(["Subnet", "Network", "First", "Last", "Hosts"], rows, {
        title: `${numberText(BigInt(result.cidrs.length))} of ${total} subnet${result.total === 1n ? "" : "s"}`,
        csvName: "subnets.csv",
      }),
      B.stats([
        ["Source", formatCidr(cidr)],
        ["New prefix", `/${target}`],
        ["Subnets", total],
        ["Shown", String(result.cidrs.length)],
      ]),
      ...(result.truncated
        ? [
            B.notice(
              "warn",
              "The list is capped.",
              `This split has ${total} subnet${result.total === 1n ? "" : "s"}; the first ${MAX_SPLIT.toLocaleString()} are shown. Choose a shorter target prefix for a complete list.`,
            ),
          ]
        : []),
    ],
  }
}

const addressText = (version: 4 | 6, value: bigint): string =>
  version === 4 ? formatIpv4(value) : formatIpv6(value)

const convert = (values: NetworkValues): Result => {
  const parsed = parseAddress(values.address)
  if (!parsed.ok) return failure("Check the address.", parsed.message)
  const address = parsed.address
  const bits = address.version === 4 ? 32 : 128
  const hexWidth = address.version === 4 ? 8 : 32
  const compressed = formatAddress(address)
  const expanded = address.version === 4 ? compressed : expandIpv6(address.value)
  const hex = `0x${address.value.toString(16).padStart(hexWidth, "0")}`
  const binary = address.value.toString(2).padStart(bits, "0")
  const decimal = address.value.toString()
  const forms: ReadonlyArray<readonly [string, string]> = [
    ["Decimal", decimal],
    ["Hexadecimal", hex],
    ["Binary", binary],
    ["Compressed", compressed],
    ["Expanded", expanded],
  ]
  return {
    primaryText: forms.map(([label, value]) => `${label}: ${value}`).join("\n"),
    blocks: [
      B.metric(address.version === 4 ? "IPv4 address" : "IPv6 address", compressed, {
        caption: `${bits}-bit · decimal ${decimal}`,
      }),
      B.table(
        ["Form", "Value"],
        forms.map(([label, value]) => [label, value]),
        {
          title: "Address forms",
          csvName: "address-forms.csv",
        },
      ),
    ],
  }
}

const range = (values: NetworkValues): Result => {
  const start = parseIpv4(values.start)
  const end = parseIpv4(values.end)
  if (start === undefined || end === undefined) {
    return failure(
      "Check the range.",
      "Range to CIDR works with IPv4 addresses. Enter four decimal octets for both ends.",
    )
  }
  if (start > end) {
    return failure(
      "The range is backwards.",
      "The start address must not be after the end address.",
    )
  }
  const result = rangeToCidrs(start, end, MAX_SPLIT)
  const count = end - start + 1n
  return {
    primaryText: result.cidrs.join("\n"),
    blocks: [
      B.code("text", result.cidrs.join("\n"), { fileName: "range-cidrs.txt" }),
      B.stats([
        ["Start", formatIpv4(start)],
        ["End", formatIpv4(end)],
        ["Addresses", numberText(count)],
        ["Blocks", String(result.cidrs.length)],
      ]),
      ...(result.truncated
        ? [
            B.notice(
              "warn",
              "The block list is capped.",
              `The range is ${numberText(count)} addresses and needs more than ${MAX_SPLIT.toLocaleString()} blocks; the list stops at the cap. Choose a smaller range.`,
            ),
          ]
        : []),
    ],
  }
}

const ipv6 = (values: NetworkValues): Result => {
  const parsed = parseCidr(values.address, values.prefix)
  if (!parsed.ok) return failure("Check the address.", parsed.message)
  if (parsed.cidr.version !== 6) {
    return failure(
      "That is an IPv4 address.",
      "The IPv6 Calculator expects an address such as 2001:db8::1/64. Use the subnet calculator for IPv4.",
    )
  }
  const cidr = parsed.cidr
  const range = subnetOf(cidr)
  const network = formatCidr({ ...cidr, value: range.network })
  const total = hostCount(cidr)
  return {
    primaryText: network,
    blocks: [
      B.metric("Network", network, { caption: `/${cidr.prefix} · ${numberText(total)} addresses` }),
      B.stats([
        ["Prefix", `/${cidr.prefix}`],
        ["First", formatIpv6(range.network)],
        ["Last", formatIpv6(range.last)],
        ["Addresses", numberText(total)],
        ["Expanded", expandIpv6(range.network)],
      ]),
      B.table(
        ["Form", "Value"],
        [
          ["Compressed network", formatIpv6(range.network)],
          ["Expanded network", expandIpv6(range.network)],
          ["Entered address", formatIpv6(cidr.value)],
          ["Network CIDR", network],
        ],
        { title: "IPv6 network", csvName: "ipv6-network.csv" },
      ),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    switch (values.mode) {
      case "split":
        return split(values)
      case "convert":
        return convert(values)
      case "range":
        return range(values)
      case "ipv6":
        return ipv6(values)
      case "subnet":
        return subnet(values)
    }
  },
})
