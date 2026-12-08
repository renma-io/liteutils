import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { COMMON_WIDTHS, heightForWidth, simplifyRatio } from "./ratio.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const ratio = simplifyRatio(values.width, values.height)
    const targetWidth = Math.round(values.targetWidth)
    const targetHeight =
      targetWidth > 0 ? heightForWidth(values.width, values.height, targetWidth) : 0
    const megapixels = (values.width * values.height) / 1_000_000
    const primaryText = [
      `Aspect ratio: ${ratio.label}`,
      `Source: ${values.width} × ${values.height} px · ${ratio.orientation} · ${megapixels.toFixed(2)} MP`,
      `Decimal: ${ratio.decimal.toFixed(3)}`,
      ...(targetHeight > 0
        ? [`At ${targetWidth} px wide, the matching height is ${targetHeight} px.`]
        : ["Enter a new width to get the matching height."]),
    ].join("\n")
    return {
      primaryText,
      blocks: [
        B.metric("Aspect ratio", ratio.label, {
          caption: `${ratio.orientation} · ${ratio.decimal.toFixed(3)}`,
        }),
        ...(targetHeight > 0
          ? [
              B.metric("Height at the new width", `${targetHeight} px`, {
                caption: `${targetWidth} × ${targetHeight} px`,
              }),
            ]
          : []),
        B.stats([
          ["Orientation", ratio.orientation],
          ["Source", `${fmt.number(values.width, 0)} × ${fmt.number(values.height, 0)} px`],
          ["Megapixels", `${megapixels.toFixed(2)} MP`],
          ["Decimal ratio", ratio.decimal.toFixed(3)],
        ]),
        B.table(
          ["Common width", "Matching height"],
          COMMON_WIDTHS.map((width) => [
            `${width} px`,
            `${heightForWidth(values.width, values.height, width)} px`,
          ]),
          { title: "Common sizes at the same ratio", csvName: "aspect-ratio.csv" },
        ),
      ],
    }
  },
})
