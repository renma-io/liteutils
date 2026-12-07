import { B, defineCompute } from "@liteutils/toolkit"
import { generateCss } from "./generators.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const artifact = generateCss(values)
    const blocks = [
      B.code("css", artifact.css, { fileName: artifact.fileName }),
      B.stats(artifact.stats),
      B.swatches(artifact.colors),
    ]
    return {
      primaryText: artifact.css,
      blocks,
    }
  },
})
