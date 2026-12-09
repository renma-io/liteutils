import { B, defineCompute } from "@liteutils/toolkit"
import { parseUserAgent, readBrowserSnapshot } from "../_shared/agent.ts"
import { meta } from "./meta.ts"

const looksLikeAgent = (value: string): boolean =>
  value.length >= 8 && (value.includes("/") || value.startsWith("Mozilla"))

const yesNo = (value: boolean): string => (value ? "Yes" : "No")

export default defineCompute(meta, {
  compute: (values) => {
    const explicit = values.agent.trim()
    const snapshot = readBrowserSnapshot()
    const agent = explicit.length > 0 ? explicit : snapshot.userAgent
    if (agent.length === 0) {
      return {
        blocks: [
          B.notice(
            "info",
            "No user-agent string was reported.",
            "Paste one above to parse it. This browser did not expose a navigator.userAgent value.",
          ),
        ],
      }
    }
    if (explicit.length > 0 && !looksLikeAgent(explicit)) {
      return {
        blocks: [
          B.notice(
            "error",
            "That does not look like a user-agent string.",
            "A user agent usually contains a product token and a version, such as Mozilla/5.0 or curl/8.5.",
          ),
        ],
      }
    }
    const parsed = parseUserAgent(agent)
    const browser = `${parsed.browser}${parsed.version.length > 0 ? ` ${parsed.version}` : ""}`
    const current = explicit.length === 0
    const details = current && values.showDetails
    const stats: Array<readonly [string, string]> = [
      ["Engine", parsed.engine],
      ["Operating system", parsed.os],
      ["Device", parsed.device],
      ["Bot", yesNo(parsed.bot)],
    ]
    if (details) {
      stats.push(
        ["Language", snapshot.languages.join(", ") || snapshot.language || "Not reported"],
        ["Platform", snapshot.platform || "Not reported"],
        ["Timezone", snapshot.timezone],
        [
          "CPU cores",
          snapshot.hardwareConcurrency === undefined
            ? "Not reported"
            : String(snapshot.hardwareConcurrency),
        ],
        [
          "Touch points",
          snapshot.maxTouchPoints === undefined ? "Not reported" : String(snapshot.maxTouchPoints),
        ],
      )
    }
    const summary = [
      `Browser: ${browser}`,
      `Engine: ${parsed.engine}`,
      `System: ${parsed.os} · ${parsed.device}`,
      `Bot: ${yesNo(parsed.bot)}`,
      ...(details
        ? [`Language: ${snapshot.languages.join(", ") || snapshot.language || "Not reported"}`]
        : []),
    ].join("\n")
    return {
      primaryText: summary,
      blocks: [
        B.metric("Browser", browser, {
          caption: `${parsed.os} · ${parsed.device}`,
          tone: parsed.bot ? "warn" : "neutral",
        }),
        B.stats(stats.map(([label, value]) => ({ label, value }))),
        B.code("text", agent, { fileName: "user-agent.txt" }),
        B.notice(
          "info",
          current ? "Read in this tab." : "Pasted string only.",
          current
            ? "The values come from this browser's navigator object. Nothing is sent, stored or added to the URL."
            : "This is the string you pasted, not a reading of your device. It was not sent anywhere.",
        ),
      ],
    }
  },
})
