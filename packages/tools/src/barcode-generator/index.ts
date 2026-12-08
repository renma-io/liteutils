import { B, defineCompute } from "@liteutils/toolkit"
import { barcodeSvg, encodeBarcode } from "./encode.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const encoded = encodeBarcode({ format: values.format, data: values.data })
    if (!encoded.ok) {
      return {
        blocks: [B.notice("error", "Could not build this barcode", encoded.error)],
      }
    }
    const barcode = encoded.value
    const svg = barcodeSvg(barcode, {
      moduleWidth: values.moduleWidth,
      height: values.height,
      quietZone: values.quietZone,
      showText: values.showText,
    })
    const fileName = `${barcode.format}-${barcode.human.replaceAll(/[^a-z0-9-]+/giu, "-")}.svg`
    return {
      primaryText: svg,
      blocks: [
        B.svg(svg, `${barcode.symbology} barcode for ${barcode.human}`, { fileName }),
        B.stats([
          ["Symbology", barcode.symbology],
          ["Modules", String(barcode.modules.length)],
          ...(barcode.checkDigit === undefined
            ? []
            : [["Check digit", barcode.checkDigit] as const]),
          ["Width", `${barcode.modules.length + Math.max(0, values.quietZone) * 2} modules`],
        ]),
        B.text(
          `${barcode.symbology} for ${barcode.human}. Keep the white quiet zone clear when placing this SVG on a label.`,
        ),
      ],
    }
  },
})
