import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { pairingsFor, pairingCss, pairingPreview, type PairingMood } from "./pairings.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const mood = values.mood as PairingMood
    const pairings = pairingsFor(mood)
    const css = pairingCss(pairings)
    const names = pairings.map((pairing) => pairing.name).join(", ")
    return {
      primaryText: [
        `Font pairings · ${mood}`,
        `Options: ${names}`,
        "",
        ...pairings.flatMap((pairing) => [
          `${pairing.name}`,
          `  heading: ${pairing.heading}`,
          `  body: ${pairing.body}`,
          `  ${pairing.note}`,
        ]),
        "",
        css,
      ].join("\n"),
      blocks: [
        B.html(
          pairingPreview(
            pairings,
            values.headline,
            values.body,
            values.headingSize,
            values.bodySize,
          ),
        ),
        B.table(
          ["Pairing", "Heading stack", "Body stack"],
          pairings.map((pairing) => [pairing.name, pairing.heading, pairing.body]),
          { title: `Three ${mood} pairings`, csvName: "font-pairings.csv" },
        ),
        B.code("css", css, { fileName: "font-pairings.css" }),
      ],
    }
  },
})
