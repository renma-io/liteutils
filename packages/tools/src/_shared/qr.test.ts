import { describe, expect, it, vi } from "vitest"
import { toString as qrToString } from "qrcode"
import { renderQrSvg } from "./qr.ts"

const pathOf = (svg: string): string | undefined => {
  const match = /<path fill="none" stroke="#[0-9A-F]{6}"[^>]* d="([^"]+)"/u.exec(svg)
  return match?.[1]
}

describe("shared QR renderer", () => {
  it("renders deterministic SVG without random or clock sources", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("QR rendering must not use Math.random")
    })
    try {
      const first = renderQrSvg("https://liteutils.site")
      const second = renderQrSvg("https://liteutils.site")
      expect(first).toBe(second)
      expect(first.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
      expect(first).toContain('aria-label="QR code"')
      expect(first).toContain("<title>https://liteutils.site</title>")
      expect(pathOf(first)).toBeDefined()
    } finally {
      random.mockRestore()
    }
  })

  it("uses the same module path as the qrcode renderer", async () => {
    const payload = "WIFI:T:WPA;S:Liteutils;P:paper lantern;;"
    const ours = renderQrSvg(payload, { errorCorrectionLevel: "Q", margin: 4 })
    const reference = await qrToString(payload, {
      type: "svg",
      errorCorrectionLevel: "Q",
      margin: 4,
      color: { dark: "#000000ff", light: "#ffffffff" },
    })
    const referencePaths = [...reference.matchAll(/<path[^>]* d="([^"]+)"/gu)]
    expect(pathOf(ours)).toBe(referencePaths.at(-1)?.[1])
  })

  it("applies output size, quiet zone, colors and transparency", () => {
    const colorful = renderQrSvg("quiet", {
      width: 512.4,
      margin: 0,
      dark: "#211D17ff",
      light: "#ffffffff",
    })
    expect(colorful).toContain('width="512" height="512"')
    expect(colorful).toContain('viewBox="0 0 21 21"')
    expect(colorful).toContain('fill="none" stroke="#211D17" stroke-width="1"')
    expect(colorful).toContain('fill="#FFFFFF"')
    expect(colorful).not.toContain("opacity")

    const transparent = renderQrSvg("quiet", { light: "#ffffff00" })
    expect(transparent).not.toContain("<rect")
    expect(transparent).toContain('viewBox="0 0 29 29"')

    const translucent = renderQrSvg("quiet", { dark: "#211D1780", light: "#ffffff80" })
    expect(translucent).toContain('fill="#FFFFFF" fill-opacity="0.502"')
    expect(translucent).toContain('stroke="#211D17" stroke-width="1" stroke-opacity="0.502"')
  })

  it("rejects empty payloads and unsafe colors", () => {
    expect(() => renderQrSvg("")).toThrow(/Add text or a URL/)
    expect(() => renderQrSvg("x", { dark: "red" })).toThrow(/not a hex color/)
    expect(() => renderQrSvg("x", { dark: '"><script>' })).toThrow(/not a hex color/)
  })
})
