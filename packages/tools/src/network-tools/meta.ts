import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "192.168.1.10/24"
const RANGE_START = "192.168.1.10"
const RANGE_END = "192.168.1.100"
const IPV6_SAMPLE = "2001:db8::1/64"

export const meta = defineMeta({
  id: "network-tools",
  kind: "compute",
  layout: "form",
  icon: "link",
  output: "text",
  accepts: [],
  fields: {
    mode: F.choice(
      "Mode",
      "subnet",
      [
        ["subnet", "Subnet calculator"],
        ["split", "Split a subnet"],
        ["convert", "Convert an address"],
        ["range", "Range to CIDR"],
        ["ipv6", "IPv6 calculator"],
      ],
      { control: "select" },
    ),
    address: F.text("IP address or CIDR", SAMPLE, {
      primary: true,
      mono: true,
      placeholder: "192.168.1.10/24 or 2001:db8::1/64",
      hint: "A missing slash uses the prefix length below.",
    }),
    prefix: F.number("Prefix length", 24, {
      min: 0,
      max: 128,
      step: 1,
      visibleWhen: { field: "mode", is: ["subnet", "split", "ipv6"] },
    }),
    splitPrefix: F.number("Split into /", 26, {
      min: 0,
      max: 128,
      step: 1,
      visibleWhen: { field: "mode", is: ["split"] },
      hint: "The new prefix must be longer than the source prefix. Results are capped at 4,096 blocks.",
    }),
    start: F.text("Range start", RANGE_START, {
      mono: true,
      visibleWhen: { field: "mode", is: ["range"] },
    }),
    end: F.text("Range end", RANGE_END, {
      mono: true,
      visibleWhen: { field: "mode", is: ["range"] },
    }),
  },
  presets: [
    {
      slug: "cidr-splitter",
      name: "Subnet Splitter",
      description:
        "Split an IPv4 or IPv6 CIDR block into smaller equal subnets, with the network and host range for each.",
      category: "developer",
      alsoIn: [],
      keywords: ["subnet splitter", "cidr split", "split subnet", "vlsm calculator"],
      defaults: { mode: "split", address: "192.168.1.0/24", splitPrefix: 26 },
      locked: { mode: "split" },
      copy: {
        example: "192.168.1.0/24 with /26 → four blocks from .0 to .255",
        howTo: [
          "Enter the source network in CIDR form",
          "Choose the longer prefix for the new blocks",
          "Read the network, first and last address for each block",
        ],
        faq: [
          {
            q: "Why are the new blocks equal?",
            a: "Every block uses the same prefix length, which is the standard way to split one network into equal subnets. Variable-length splitting needs separate runs.",
          },
          {
            q: "What if the split prefix is too short?",
            a: "A new prefix must be longer than the source prefix. A shorter one would merge networks rather than split them, so it returns a notice.",
          },
        ],
      },
    },
    {
      slug: "ip-converter",
      name: "IP Address Converter",
      description:
        "Show one IPv4 or IPv6 address in decimal, hexadecimal, binary, compressed and expanded forms.",
      category: "developer",
      alsoIn: [],
      keywords: ["ip converter", "ipv4 to decimal", "ip to hex", "ip to binary", "ipv6 expanded"],
      defaults: { mode: "convert", address: "192.168.1.10" },
      locked: { mode: "convert" },
      copy: {
        example: "192.168.1.10 → 3232235786 · 0xC0A8010A · 11000000…",
        howTo: [
          "Paste an IPv4 or IPv6 address",
          "Read the decimal, hexadecimal and binary forms",
          "Copy the representation your code or device expects",
        ],
        faq: [
          {
            q: "Why is the IPv6 decimal so long?",
            a: "An IPv6 address is a 128-bit number, so its decimal form can have up to 39 digits. The hexadecimal and expanded forms are usually easier to read.",
          },
          {
            q: "Does the converter contact a DNS server?",
            a: "No. It parses the text locally and performs integer conversion only; no lookup, request or network access happens.",
          },
        ],
      },
    },
    {
      slug: "ip-range-to-cidr",
      name: "IP Range to CIDR",
      description:
        "Turn an inclusive IPv4 start and end address into the shortest list of aligned CIDR blocks.",
      category: "developer",
      alsoIn: [],
      keywords: ["ip range to cidr", "range to subnet", "cidr range", "ip range calculator"],
      defaults: { mode: "range", start: RANGE_START, end: RANGE_END },
      locked: { mode: "range" },
      copy: {
        example: "192.168.1.10 – 192.168.1.100 → a short CIDR list",
        howTo: [
          "Enter the first and last address in the range",
          "Read the aligned CIDR blocks that cover it exactly",
          "Copy the list into a firewall or routing rule",
        ],
        faq: [
          {
            q: "Why is the range not one CIDR block?",
            a: "CIDR blocks are powers of two and must start at an aligned address. A range that does not fit one block is covered by several smaller blocks instead.",
          },
          {
            q: "Are addresses outside the range included?",
            a: "No. The greedy algorithm picks the largest aligned block that stays inside the remaining range, so every generated block is fully inside it.",
          },
        ],
      },
    },
    {
      slug: "ipv6-calculator",
      name: "IPv6 Calculator",
      description:
        "Find the network, address range and size of an IPv6 prefix, with compressed and expanded forms.",
      category: "developer",
      alsoIn: [],
      keywords: ["ipv6 calculator", "ipv6 subnet", "ipv6 prefix", "ipv6 range", "ipv6 expand"],
      defaults: { mode: "ipv6", address: IPV6_SAMPLE, prefix: 64 },
      locked: { mode: "ipv6" },
      copy: {
        example: "2001:db8::1/64 → network 2001:db8:: and 2^64 addresses",
        howTo: [
          "Enter an IPv6 address with a prefix, or use the prefix field",
          "Read the network, last address and the compressed and expanded forms",
          "Copy the network CIDR into your configuration",
        ],
        faq: [
          {
            q: "How many addresses does a /64 have?",
            a: "Exactly 2^64, which is 18,446,744,073,709,551,616. The calculator prints the power and the full integer without rounding.",
          },
          {
            q: "Does a /127 or /128 have usable hosts?",
            a: "IPv6 has no broadcast address, so every address in the prefix belongs to the network. A /128 is one address and a /127 is two.",
          },
        ],
      },
    },
    {
      slug: "subnet-calculator",
      name: "Subnet / CIDR Calculator",
      description:
        "Calculate the network, broadcast, mask and usable host range for any IPv4 CIDR block.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "subnet calculator",
        "cidr calculator",
        "network address",
        "broadcast address",
        "netmask",
      ],
      defaults: { mode: "subnet", address: SAMPLE, prefix: 24 },
      locked: { mode: "subnet" },
      copy: {
        example: "192.168.1.10/24 → 192.168.1.0 – 192.168.1.255",
        howTo: [
          "Enter an address with a prefix, or set the prefix separately",
          "Read the network, broadcast, mask and usable host range",
          "Copy the network CIDR or the dotted netmask",
        ],
        faq: [
          {
            q: "Are the network and broadcast addresses usable hosts?",
            a: "On a /24 they are not counted as usable hosts. The /31 point-to-point case keeps both addresses and a /32 keeps its single address.",
          },
          {
            q: "Can I calculate an IPv6 subnet here?",
            a: "Use the IPv6 Calculator preset for IPv6. This page is intentionally IPv4-only so the broadcast and host columns stay meaningful.",
          },
        ],
      },
    },
  ],
})
