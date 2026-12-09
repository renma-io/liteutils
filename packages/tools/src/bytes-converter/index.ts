import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const FACTORS = {
  B: 1,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4,
} as const

type Unit = keyof typeof FACTORS

const UNITS: ReadonlyArray<{ readonly unit: Unit; readonly label: string }> = [
  { unit: "B", label: "Bytes" },
  { unit: "KB", label: "Kilobytes (decimal)" },
  { unit: "MB", label: "Megabytes (decimal)" },
  { unit: "GB", label: "Gigabytes (decimal)" },
  { unit: "TB", label: "Terabytes (decimal)" },
  { unit: "KiB", label: "Kibibytes (binary)" },
  { unit: "MiB", label: "Mebibytes (binary)" },
  { unit: "GiB", label: "Gibibytes (binary)" },
  { unit: "TiB", label: "Tebibytes (binary)" },
]

const amount = (value: number): string =>
  Number.isInteger(value) ? fmt.number(value, 0) : fmt.number(value, 6)

export default defineCompute(meta, {
  compute: (values) => {
    try {
      if (!Number.isFinite(values.value)) throw new Error("Enter a finite amount.")
      if (values.value < 0) throw new Error("A data size cannot be negative.")
      const bytes = values.value * FACTORS[values.unit]
      if (!Number.isFinite(bytes)) throw new Error("That size is too large for this page.")
      const table = UNITS.map((row) => {
        const converted = bytes / FACTORS[row.unit]
        return [row.label, `${amount(converted)} ${row.unit}`]
      })
      return {
        primaryText: `${fmt.number(bytes, 0)} B`,
        blocks: [
          B.metric("Bytes", `${fmt.number(bytes, 0)} B`, {
            caption: `${amount(values.value)} ${values.unit}`,
          }),
          B.stats([
            ["Bits", fmt.number(bytes * 8, 0)],
            ["Decimal megabytes", `${amount(bytes / FACTORS.MB)} MB`],
            ["Binary mebibytes", `${amount(bytes / FACTORS.MiB)} MiB`],
            ["Gigabytes", `${amount(bytes / FACTORS.GB)} GB`],
          ]),
          B.table([{ label: "Unit" }, { label: "Size", align: "end" }], table, {
            title: "The same size in every unit",
            csvName: "bytes.csv",
          }),
          B.notice(
            "info",
            "Decimal and binary units differ.",
            "KB, MB, GB and TB use powers of 1000. KiB, MiB, GiB and TiB use powers of 1024, so the binary rows are slightly larger units.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "Check the size.",
            cause instanceof Error ? cause.message : "The size could not be converted.",
          ),
        ],
      }
    }
  },
})
