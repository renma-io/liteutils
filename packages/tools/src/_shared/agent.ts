/**
 * User-agent parsing and the browser snapshot used by the local inspection
 * tools. Nothing here reads the network: the values come from the navigator
 * and screen objects the page already has, with safe fallbacks for prerender
 * and Node tests.
 */

export interface ParsedAgent {
  readonly browser: string
  readonly version: string
  readonly engine: string
  readonly os: string
  readonly device: string
  readonly bot: boolean
}

export interface BrowserSnapshot {
  readonly userAgent: string
  readonly language: string
  readonly languages: ReadonlyArray<string>
  readonly platform: string
  readonly vendor: string
  readonly cookieEnabled: boolean | undefined
  readonly hardwareConcurrency: number | undefined
  readonly deviceMemory: number | undefined
  readonly maxTouchPoints: number | undefined
  readonly timezone: string
  readonly screenWidth: number | undefined
  readonly screenHeight: number | undefined
  readonly availWidth: number | undefined
  readonly availHeight: number | undefined
  readonly viewportWidth: number | undefined
  readonly viewportHeight: number | undefined
  readonly devicePixelRatio: number | undefined
  readonly colorScheme: "dark" | "light" | undefined
  readonly online: boolean | undefined
  readonly brands: ReadonlyArray<string>
}

interface UserAgentDataBrand {
  readonly brand: string
  readonly version: string
}

interface NavigatorWithHints extends Navigator {
  readonly userAgentData?: {
    readonly brands?: ReadonlyArray<UserAgentDataBrand>
    readonly mobile?: boolean
    readonly platform?: string
  }
  readonly deviceMemory?: number
}

const BOT_PATTERN =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|google-inspectiontool/iu

const versionAfter = (source: string, token: string): string => {
  const match = new RegExp(`${token}/([\\d.]+)`, "u").exec(source)
  return match?.[1] ?? ""
}

const firstVersion = (source: string, tokens: ReadonlyArray<string>): string => {
  for (const token of tokens) {
    const version = versionAfter(source, token)
    if (version.length > 0) return version
  }
  return ""
}

/**
 * A deliberately small parser: it names the common browsers, engines and
 * platforms and says "Unknown" rather than guessing. A pasted agent string is
 * never trusted for anything except this display.
 */
export const parseUserAgent = (raw: string): ParsedAgent => {
  const ua = raw.trim()
  const bot = BOT_PATTERN.test(ua)

  let browser = "Unknown"
  let version = ""
  if (ua.length > 0) {
    if (/Googlebot/iu.test(ua)) {
      browser = "Googlebot"
      version = versionAfter(ua, "Googlebot")
    } else if (/bingbot/iu.test(ua)) {
      browser = "Bingbot"
      version = versionAfter(ua, "bingbot")
    } else if (/EdgA?\//u.test(ua) || /EdgiOS\//u.test(ua)) {
      browser = "Edge"
      version = firstVersion(ua, ["Edg", "EdgA", "EdgiOS"])
    } else if (/OPR\//u.test(ua) || /Opera[ /]/u.test(ua)) {
      browser = "Opera"
      version = firstVersion(ua, ["OPR", "Opera"])
    } else if (/SamsungBrowser\//u.test(ua)) {
      browser = "Samsung Internet"
      version = versionAfter(ua, "SamsungBrowser")
    } else if (/CriOS\//u.test(ua)) {
      browser = "Chrome"
      version = versionAfter(ua, "CriOS")
    } else if (/FxiOS\//u.test(ua)) {
      browser = "Firefox"
      version = versionAfter(ua, "FxiOS")
    } else if (/Firefox\//u.test(ua)) {
      browser = "Firefox"
      version = versionAfter(ua, "Firefox")
    } else if (/Chrome\//u.test(ua) || /Chromium\//u.test(ua)) {
      browser = /Chromium\//u.test(ua) && !/Chrome\//u.test(ua) ? "Chromium" : "Chrome"
      version = firstVersion(ua, ["Chrome", "Chromium"])
    } else if (/Safari\//u.test(ua) && /Version\//u.test(ua)) {
      browser = "Safari"
      version = versionAfter(ua, "Version")
    } else if (/MSIE |Trident\//u.test(ua)) {
      browser = "Internet Explorer"
      version = /rv:([\d.]+)/u.exec(ua)?.[1] ?? versionAfter(ua, "MSIE")
    } else if (/curl\//u.test(ua)) {
      browser = "curl"
      version = versionAfter(ua, "curl")
    } else if (/Wget\//u.test(ua)) {
      browser = "Wget"
      version = versionAfter(ua, "Wget")
    } else if (/Node\.js\//u.test(ua)) {
      browser = "Node.js"
      version = versionAfter(ua, "Node.js")
    } else if (/python-requests\//u.test(ua)) {
      browser = "Python requests"
      version = versionAfter(ua, "python-requests")
    } else if (/^Mozilla\/|^Opera\//u.test(ua)) {
      browser = "Unknown browser"
    }
  }

  const engine =
    browser === "Edge" || browser === "Chrome" || browser === "Chromium" || browser === "Opera"
      ? "Blink"
      : browser === "Samsung Internet"
        ? "Blink"
        : browser === "Firefox"
          ? "Gecko"
          : browser === "Safari"
            ? "WebKit"
            : browser === "Internet Explorer"
              ? "Trident"
              : "—"

  let os = "Unknown"
  if (/Windows NT 10\.0/u.test(ua)) os = "Windows 10/11"
  else if (/Windows NT 6\.3/u.test(ua)) os = "Windows 8.1"
  else if (/Windows NT 6\.2/u.test(ua)) os = "Windows 8"
  else if (/Windows NT 6\.1/u.test(ua)) os = "Windows 7"
  else if (/Android/u.test(ua)) {
    const androidVersion = /Android[ /]([\d.]+)/u.exec(ua)?.[1] ?? ""
    os = androidVersion.length > 0 ? `Android ${androidVersion}` : "Android"
  } else if (/iPhone|iPad|iPod/u.test(ua)) {
    const iosVersion = /OS (\d+(?:_\d+)*)/u.exec(ua)?.[1]?.replaceAll("_", ".") ?? ""
    os = iosVersion.length > 0 ? `iOS ${iosVersion}` : "iOS"
  } else if (/Mac OS X/u.test(ua)) {
    const macVersion = /Mac OS X (\d+(?:[_.]\d+)*)/u.exec(ua)?.[1]?.replaceAll("_", ".")
    os = macVersion === undefined ? "macOS" : `macOS ${macVersion}`
  } else if (/CrOS/u.test(ua)) os = "ChromeOS"
  else if (/Linux/u.test(ua)) os = "Linux"

  let device = "Unknown"
  if (bot) device = "Bot"
  else if (/iPad|Tablet/u.test(ua)) device = "Tablet"
  else if (/Mobi|iPhone|iPod/u.test(ua) || /Android.*Mobile/u.test(ua)) device = "Mobile"
  else if (/Android/u.test(ua)) device = "Tablet"
  else if (/Windows|Macintosh|Linux|CrOS/u.test(ua)) device = "Desktop"
  else if (/curl|Wget|Node\.js|python-requests/u.test(ua)) device = "Command line"

  return {
    browser,
    version,
    engine,
    os,
    device,
    bot,
  }
}

const navigatorOf = (): NavigatorWithHints | undefined =>
  typeof navigator === "undefined" ? undefined : (navigator as NavigatorWithHints)

/** The current tab's values, read once per compute call. */
export const readBrowserSnapshot = (): BrowserSnapshot => {
  const nav = navigatorOf()
  const view = typeof window === "undefined" ? undefined : window
  const screenLike = typeof screen === "undefined" ? undefined : screen
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const brands =
    nav?.userAgentData?.brands?.map((brand) => `${brand.brand} ${brand.version}`) ?? []
  let colorScheme: "dark" | "light" | undefined
  if (view !== undefined && typeof view.matchMedia === "function") {
    colorScheme = view.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  }
  return {
    userAgent: nav?.userAgent ?? "",
    language: nav?.language ?? "",
    languages: nav?.languages === undefined ? [] : [...nav.languages],
    platform: nav?.userAgentData?.platform ?? nav?.platform ?? "",
    vendor: nav?.vendor ?? "",
    cookieEnabled: nav?.cookieEnabled,
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemory: nav?.deviceMemory,
    maxTouchPoints: nav?.maxTouchPoints,
    timezone,
    screenWidth: screenLike?.width,
    screenHeight: screenLike?.height,
    availWidth: screenLike?.availWidth,
    availHeight: screenLike?.availHeight,
    viewportWidth: view?.innerWidth,
    viewportHeight: view?.innerHeight,
    devicePixelRatio: view?.devicePixelRatio,
    colorScheme,
    online: nav?.onLine,
    brands,
  }
}
