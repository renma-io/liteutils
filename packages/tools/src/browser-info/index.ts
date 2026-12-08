import { B, defineCompute } from "@liteutils/toolkit"
import { parseUserAgent, readBrowserSnapshot } from "../_shared/agent.ts"
import { meta } from "./meta.ts"

const yesNo = (value: boolean | undefined): string =>
  value === undefined ? "Not reported" : value ? "Enabled" : "Disabled"

const numberText = (value: number | undefined, unit = ""): string =>
  value === undefined || !Number.isFinite(value) ? "Not reported" : `${value}${unit}`

const orUnknown = (value: string): string => (value.trim().length > 0 ? value : "Not reported")

export default defineCompute(meta, {
  compute: () => {
    const snapshot = readBrowserSnapshot()
    const parsed = parseUserAgent(snapshot.userAgent)
    const browser = `${parsed.browser}${parsed.version.length > 0 ? ` ${parsed.version}` : ""}`
    const languages =
      snapshot.languages.length > 0 ? snapshot.languages.join(", ") : orUnknown(snapshot.language)
    const viewport =
      snapshot.viewportWidth === undefined || snapshot.viewportHeight === undefined
        ? "Not reported"
        : `${snapshot.viewportWidth} × ${snapshot.viewportHeight} px`
    const screenSize =
      snapshot.screenWidth === undefined || snapshot.screenHeight === undefined
        ? "Not reported"
        : `${snapshot.screenWidth} × ${snapshot.screenHeight} px`
    const summary = [
      `Browser: ${browser}`,
      `Engine: ${parsed.engine}`,
      `System: ${parsed.os} · ${parsed.device}`,
      `Language: ${languages}`,
      `Timezone: ${snapshot.timezone}`,
      `Viewport: ${viewport}`,
      `Screen: ${screenSize}`,
      `Pixel ratio: ${numberText(snapshot.devicePixelRatio)}`,
      `Colour scheme: ${snapshot.colorScheme ?? "Not reported"}`,
      `Cookies: ${yesNo(snapshot.cookieEnabled)}`,
      `Online: ${yesNo(snapshot.online)}`,
      `CPU cores: ${numberText(snapshot.hardwareConcurrency)}`,
    ].join("\n")

    return {
      primaryText: summary,
      blocks: [
        B.metric("Browser", browser, {
          caption: `${parsed.os} · ${parsed.device} · ${parsed.engine}`,
        }),
        B.stats([
          ["Engine", parsed.engine],
          ["System", `${parsed.os} · ${parsed.device}`],
          ["Language", languages],
          ["Timezone", snapshot.timezone],
          ["Viewport", viewport],
          ["Screen", screenSize],
          ["Pixel ratio", numberText(snapshot.devicePixelRatio)],
          ["Colour scheme", snapshot.colorScheme ?? "Not reported"],
          ["Touch points", numberText(snapshot.maxTouchPoints)],
          ["Cookies", yesNo(snapshot.cookieEnabled)],
          ["CPU cores", numberText(snapshot.hardwareConcurrency)],
          ["Device memory", numberText(snapshot.deviceMemory, " GB")],
        ]),
        B.code("text", snapshot.userAgent.length > 0 ? snapshot.userAgent : "Not reported", {
          fileName: "user-agent.txt",
        }),
        B.notice(
          "info",
          "Read in this tab.",
          "These values come from your browser and screen objects. Nothing is sent, stored or added to the URL.",
        ),
      ],
    }
  },
})
