import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  expandIpv6,
  formatIpv4,
  formatIpv6,
  hostCount,
  parseCidr,
  parseIpv4,
  parseIpv6,
  rangeToCidrs,
  splitCidr,
  subnetOf,
} from "./ip.ts"

const textOf = (result: ReturnType<typeof computeWith>): string => result.primaryText ?? ""
const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("network-tools", () => {
  it("declares the exact inventory presets, categories and locks", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["cidr-splitter", "Subnet Splitter", "developer"],
      ["ip-converter", "IP Address Converter", "developer"],
      ["ip-range-to-cidr", "IP Range to CIDR", "developer"],
      ["ipv6-calculator", "IPv6 Calculator", "developer"],
      ["subnet-calculator", "Subnet / CIDR Calculator", "developer"],
    ])
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.locked).toEqual({
        mode:
          preset.slug === "cidr-splitter"
            ? "split"
            : preset.slug === "ip-converter"
              ? "convert"
              : preset.slug === "ip-range-to-cidr"
                ? "range"
                : preset.slug === "ipv6-calculator"
                  ? "ipv6"
                  : "subnet",
      })
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.accepts).toEqual([])
    expect(meta.output).toBe("text")
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(5)
    expect(textOf(results[0] ?? { blocks: [] })).toContain("192.168.1.0/26")
    expect(textOf(results[1] ?? { blocks: [] })).toContain("3232235786")
    expect(textOf(results[2] ?? { blocks: [] })).toContain("192.168.1.10/31")
    expect(textOf(results[3] ?? { blocks: [] })).toBe("2001:db8::/64")
    expect(textOf(results[4] ?? { blocks: [] })).toBe("192.168.1.0/24")
  })

  it("calculates IPv4 subnet facts, including /31 and /32", () => {
    const result = computeWith(definition, { mode: "subnet", address: "192.168.1.10/24" })
    expect(textOf(result)).toBe("192.168.1.0/24")
    const stats = result.blocks.find((block) => block.kind === "stats")
    expect(stats?.kind).toBe("stats")
    if (stats?.kind === "stats") {
      expect(stats.items).toEqual([
        { label: "Broadcast", value: "192.168.1.255" },
        { label: "First host", value: "192.168.1.1" },
        { label: "Last host", value: "192.168.1.254" },
        { label: "Usable hosts", value: "254" },
        { label: "Netmask", value: "255.255.255.0" },
        { label: "Wildcard", value: "0.0.0.255" },
      ])
    }
    const pointToPoint = parseCidr("10.0.0.0/31", 31)
    expect(pointToPoint.ok).toBe(true)
    if (pointToPoint.ok) {
      expect(hostCount(pointToPoint.cidr)).toBe(2n)
      expect(subnetOf(pointToPoint.cidr).network).toBe(167772160n)
      expect(subnetOf(pointToPoint.cidr).last).toBe(167772161n)
    }
    const single = parseCidr("10.0.0.7/32", 32)
    expect(single.ok).toBe(true)
    if (single.ok) expect(hostCount(single.cidr)).toBe(1n)
    expect(
      noticeOf(computeWith(definition, { mode: "subnet", address: "192.168.1.0", prefix: 33 }))
        ?.tone,
    ).toBe("error")
  })

  it("converts IPv4 and IPv6 forms exactly", () => {
    const result = computeWith(definition, { mode: "convert", address: "192.168.1.10" })
    expect(textOf(result)).toContain("Decimal: 3232235786")
    expect(textOf(result)).toContain("Hexadecimal: 0xc0a8010a")
    expect(textOf(result)).toContain("Binary: 11000000101010000000000100001010")
    expect(textOf(result)).toContain("Compressed: 192.168.1.10")

    expect(parseIpv4("255.255.255.255")).toBe(4294967295n)
    expect(parseIpv4("256.0.0.1")).toBeUndefined()
    expect(formatIpv4(3232235786n)).toBe("192.168.1.10")
    expect(parseIpv6("2001:0db8:0000:0000:0000:ff00:0042:8329")).toBe(
      0x20010db8000000000000ff0000428329n,
    )
    expect(formatIpv6(0x20010db8000000000000ff0000428329n)).toBe("2001:db8::ff00:42:8329")
    expect(expandIpv6(1n)).toBe("0000:0000:0000:0000:0000:0000:0000:0001")
    expect(parseIpv6("::")).toBe(0n)
    expect(parseIpv6("::1")).toBe(1n)
    expect(parseIpv6("::ffff:192.0.2.1")).toBe(0xffffc0000201n)
    expect(parseIpv6("1::2::3")).toBeUndefined()
    expect(parseIpv6("fe80::1%eth0")).toBeUndefined()
    expect(parseIpv6("12345::1")).toBeUndefined()
  })

  it("splits a subnet into equal blocks and caps the visible list", () => {
    const result = computeWith(definition, {
      mode: "split",
      address: "192.168.1.0/24",
      splitPrefix: 26,
    })
    expect(textOf(result)).toBe(
      "192.168.1.0/26\n192.168.1.64/26\n192.168.1.128/26\n192.168.1.192/26",
    )
    const table = result.blocks.find((block) => block.kind === "table")
    expect(table?.kind).toBe("table")
    if (table?.kind === "table") {
      expect(table.rows[0]).toEqual([
        "192.168.1.0/26",
        "192.168.1.0",
        "192.168.1.1",
        "192.168.1.62",
        "62",
      ])
      expect(table.rows).toHaveLength(4)
    }
    const tooShort = computeWith(definition, {
      mode: "split",
      address: "192.168.1.0/24",
      splitPrefix: 24,
    })
    expect(noticeOf(tooShort)?.title).toBe("Choose a longer prefix.")
    const capped = computeWith(definition, {
      mode: "split",
      address: "10.0.0.0/8",
      splitPrefix: 24,
    })
    expect(noticeOf(capped)?.tone).toBe("warn")
    expect(noticeOf(capped)?.body).toContain("4,096")
  })

  it("computes IPv6 network facts with big integers", () => {
    const result = computeWith(definition, { mode: "ipv6", address: "2001:db8::1/64" })
    expect(textOf(result)).toBe("2001:db8::/64")
    const stats = result.blocks.find((block) => block.kind === "stats")
    expect(stats?.kind).toBe("stats")
    if (stats?.kind === "stats") {
      expect(stats.items).toContainEqual({ label: "Last", value: "2001:db8::ffff:ffff:ffff:ffff" })
      expect(stats.items).toContainEqual({
        label: "Addresses",
        value: "18446744073709551616",
      })
    }
    expect(
      noticeOf(computeWith(definition, { mode: "ipv6", address: "192.168.1.1/24" }))?.title,
    ).toBe("That is an IPv4 address.")
  })

  it("turns an inclusive IPv4 range into a minimal CIDR list", () => {
    expect(rangeToCidrs(0xc0a8010an, 0xc0a80164n)).toEqual({
      cidrs: [
        "192.168.1.10/31",
        "192.168.1.12/30",
        "192.168.1.16/28",
        "192.168.1.32/27",
        "192.168.1.64/27",
        "192.168.1.96/30",
        "192.168.1.100/32",
      ],
      truncated: false,
    })
    const result = computeWith(definition, {
      mode: "range",
      start: "192.168.1.10",
      end: "192.168.1.100",
    })
    expect(textOf(result)).toContain("192.168.1.32/27")
    expect(noticeOf(result)).toBeUndefined()
    expect(
      noticeOf(
        computeWith(definition, { mode: "range", start: "192.168.1.100", end: "192.168.1.10" }),
      )?.title,
    ).toBe("The range is backwards.")
    const capped = rangeToCidrs(1n, 0xffffffffn, 10)
    expect(capped.cidrs).toHaveLength(10)
    expect(capped.truncated).toBe(true)
  })

  it("rejects malformed addresses and split results exceed the version", () => {
    expect(
      noticeOf(computeWith(definition, { mode: "convert", address: "999.1.1.1" }))?.title,
    ).toBe("Check the address.")
    expect(
      noticeOf(computeWith(definition, { mode: "subnet", address: "2001:db8::/64" }))?.title,
    ).toBe("Use the IPv6 Calculator.")
    expect(
      noticeOf(
        computeWith(definition, { mode: "split", address: "192.168.1.0/24", splitPrefix: 33 }),
      )?.title,
    ).toBe("The new prefix is too long.")
  })
})
