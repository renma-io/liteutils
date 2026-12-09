import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "bytes-converter",
  kind: "compute",
  layout: "form",
  icon: "archive",
  output: "text",
  fields: {
    value: F.number("Amount", 1, {
      min: 0,
      max: 1_000_000_000_000_000,
      step: 1,
      hint: "A number of the unit you choose below.",
    }),
    unit: F.choice(
      "Unit",
      "MiB",
      [
        ["B", "Bytes (B)"],
        ["KB", "Kilobytes (KB)"],
        ["MB", "Megabytes (MB)"],
        ["GB", "Gigabytes (GB)"],
        ["TB", "Terabytes (TB)"],
        ["KiB", "Kibibytes (KiB)"],
        ["MiB", "Mebibytes (MiB)"],
        ["GiB", "Gibibytes (GiB)"],
        ["TiB", "Tebibytes (TiB)"],
      ],
      { control: "select" },
    ),
  },
  presets: [
    {
      slug: "bytes-converter",
      name: "Bytes Converter",
      description:
        "Convert a data size between bytes, decimal KB to TB and binary KiB to TiB, with every unit in one table.",
      category: "utilities",
      keywords: [
        "bytes converter",
        "mb to gb",
        "kib to kb",
        "data size converter",
        "byte calculator",
      ],
      copy: {
        example: "1 MiB → 1,048,576 bytes, 1.048576 MB and 1,024 KiB",
        howTo: [
          "Enter the amount and choose its unit",
          "Read the size in bytes first",
          "Compare the decimal and binary rows in the table",
        ],
        faq: [
          {
            q: "Why are KB and KiB different?",
            a: "KB is a decimal unit of 1,000 bytes, while KiB is a binary unit of 1,024 bytes. Disk makers usually use decimal units and operating systems often show binary ones, which is why the same file can look smaller on one screen.",
          },
          {
            q: "Which unit should I use for a file size?",
            a: "Use bytes when you need an exact count, KB or MB for decimal storage sizes, and KiB or MiB when a tool reports powers of 1024.",
          },
          {
            q: "Are the results rounded?",
            a: "The byte count is shown whole. Larger units are rounded for display only; the exact byte count stays in the first metric and the table.",
          },
        ],
      },
    },
  ],
})
