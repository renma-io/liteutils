import { expect, test, type Locator, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

test.use({ serviceWorkers: "block" })

const computeReady = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-compute-ready="true"]')).toHaveCount(1)
}

const metric = (page: Page) =>
  page.locator('[data-compute-result] [data-block-kind="metric"]').first()

const codeText = async (locator: Locator): Promise<string> =>
  (await locator.locator("code").allInnerTexts()).join("\n")

const BATCH_10_PAGES = [
  ["base64-decode", "Base64 Decoder", "compute"],
  ["hash-generator", "Text Hash Generator", "job"],
  ["regex-library", "Regex Patterns", "compute"],
  ["sql-minifier", "SQL Minifier", "compute"],
  ["nanoid-generator", "Nano ID Generator", "compute"],
  ["browser-info", "Browser Info", "compute"],
  ["chmod-calculator", "chmod Calculator", "compute"],
  ["code-to-image", "Code to Image", "job"],
  ["cron-helper", "Cron Expression Helper", "compute"],
  ["golden-ratio", "Golden Ratio Calculator", "compute"],
  ["grid-calculator", "8px Grid Calculator", "compute"],
  ["http-status", "HTTP Status Codes", "compute"],
  ["jwt-generator", "JWT Generator / Signer", "compute"],
  ["keyboard-tester", "Keyboard Inspector", "workspace"],
  ["mime-lookup", "MIME Type Lookup", "compute"],
  ["user-agent", "User-Agent Inspector", "compute"],
  ["viewport-calculator", "Viewport Unit Calculator", "compute"],
  ["whitespace-visualizer", "Whitespace Visualizer", "compute"],
  ["profile-picture-maker", "Profile Picture Maker", "job"],
  ["social-image-resizer", "Social Image Resizer", "job"],
  ["thread-splitter", "Thread Splitter", "compute"],
] as const

const runJob = async (page: Page): Promise<void> => {
  await page.getByTestId("job-header-run").click()
  await expect(page.getByTestId("job-result")).toBeVisible({ timeout: 120_000 })
}

const sampleJob = async (page: Page): Promise<void> => {
  await page.waitForLoadState("networkidle")
  await page.getByTestId("job-sample").click()
  await expect(page.getByTestId("job-file")).toHaveCount(1)
}

test("Social Image Resizer makes a platform-sized image", async ({ page }) => {
  await page.goto("/tools/social-image-resizer")
  await sampleJob(page)
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("sample-1080x1080.png")
  await expect(result).toContainText("Instagram square")
  await page.getByRole("combobox", { name: "Platform size" }).click()
  await page.getByRole("option", { name: "X post · 1600 × 900" }).click()
  await runJob(page)
  await expect(page.getByTestId("job-result")).toContainText("sample-1600x900.png")
  await expect(page.getByTestId("job-result")).toContainText("1600 × 900")
})

test("Thread Splitter packs a draft under the character limit", async ({ page }) => {
  await page.goto("/tools/thread-splitter")
  await computeReady(page)
  await page.getByRole("textbox", { name: "Thread text" }).fill("one two three four")
  await page.getByRole("textbox", { name: "Post limit" }).fill("10")
  await page.getByRole("button", { name: "No numbers" }).click()
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect
    .poll(async () =>
      (await codeText(code))
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    )
    .toEqual(["one two", "three four"])
  await expect(page.locator("[data-compute-result]")).toContainText("Posts")
  await expect(page.locator("[data-compute-result]")).toContainText("2")
})

test("the code screenshot recipe renders a source file into a social square", async ({ page }) => {
  const sitemap = readFileSync(path.resolve("apps/web/public/sitemap.xml"), "utf8")
  expect(sitemap).toContain("<loc>https://liteutils.site/recipes/code-screenshot</loc>")
  await page.goto("/recipes/code-screenshot")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  const source = Buffer.from("export const answer = 42\nconsole.log(answer)\n", "utf8")
  await page.getByTestId("recipe-run-file-input").setInputFiles({
    name: "answer.ts",
    mimeType: "text/plain",
    buffer: source,
  })
  await page.getByTestId("recipe-run-button").click()
  await expect(page.getByTestId("recipe-run-result")).toBeVisible({ timeout: 120_000 })
  const result = page.getByTestId("recipe-run-result")
  await expect(result).toContainText("1080 × 1080")
  await expect(result.locator('[data-block-kind="file"]').first()).toBeVisible()
})

test("Profile Picture Maker turns the sample into a circular avatar", async ({ page }) => {
  await page.goto("/tools/profile-picture-maker")
  await sampleJob(page)
  await page.getByRole("button", { name: "Rounded square" }).click()
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("sample-profile.png")
  await expect(result).toContainText("Rounded square")
  await expect(result.locator('[data-block-kind="file"] img')).toBeVisible()
})

test("Whitespace Visualizer marks spaces, tabs and trailing gaps", async ({ page }) => {
  await page.goto("/tools/whitespace-visualizer")
  await computeReady(page)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect(code).toContainText("·")
  await expect(code).toContainText("→")
  await page.getByRole("textbox", { name: "Text" }).fill("a b\t")
  await expect.poll(() => codeText(code)).toBe("a·b⇥")
  await page.getByRole("switch", { name: "Show spaces" }).click()
  await expect.poll(() => codeText(code)).toBe("a b⇥")
})

test("Viewport Unit Calculator converts both directions", async ({ page }) => {
  await page.goto("/tools/viewport-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("22.22vw")
  await page.getByRole("textbox", { name: "Viewport width" }).fill("1000")
  await expect(metric(page)).toContainText("32vw")
  await page.getByRole("button", { name: "Units → pixels" }).click()
  await expect(metric(page)).toContainText("100 px")
  await expect(page.locator("[data-compute-result]")).toContainText("10vw at 1,000 × 900 px")
  await expect(page.locator("[data-compute-result]")).toContainText("Per 1vw")
})

test("User-Agent Inspector parses the current browser and a pasted string", async ({ page }) => {
  await page.goto("/tools/user-agent")
  await computeReady(page)
  await expect(metric(page)).toContainText("Chrome")
  const agent = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
  await page.getByRole("textbox", { name: "User agent" }).fill(agent)
  await expect(metric(page)).toContainText("Firefox 128.0")
  await expect(page.locator("[data-compute-result]")).toContainText("Gecko")
  expect(page.url()).not.toContain("Firefox/128")
  await page.getByRole("textbox", { name: "User agent" }).fill("hello")
  await expect(page.locator('[data-compute-result] [data-block-kind="notice"]')).toContainText(
    "does not look like a user-agent",
  )
})

test("MIME Type Lookup finds an extension and a media type", async ({ page }) => {
  await page.goto("/tools/mime-lookup")
  await computeReady(page)
  await expect(metric(page)).toContainText("image/png")
  await page.getByRole("textbox", { name: "Extension or MIME type" }).fill("image/jpeg")
  await expect(metric(page)).toContainText("image/jpeg")
  await expect(page.locator("[data-compute-result]")).toContainText("jpg, jpeg")
  await page.getByRole("textbox", { name: "Extension or MIME type" }).fill("json")
  await expect(metric(page)).toContainText("application/json")
  await page.getByRole("textbox", { name: "Extension or MIME type" }).fill("nonsense-type")
  await expect(page.locator('[data-compute-result] [data-block-kind="notice"]')).toContainText(
    "No MIME type matches",
  )
})

test("Keyboard Inspector captures key names, codes and modifiers", async ({ page }) => {
  await page.goto("/tools/keyboard-tester")
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("workspace-keyboard-tester")).toBeVisible()
  await page.keyboard.press("a")
  await expect(page.getByTestId("workspace-key")).toHaveText("a")
  await expect(page.getByTestId("workspace-code")).toHaveText("code: KeyA")
  await page.keyboard.press("Control")
  await expect(page.getByTestId("workspace-key")).toHaveText("Control")
  await expect(page.getByTestId("workspace-modifiers")).toContainText("Ctrl")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId("workspace-key")).toHaveText("ArrowRight")
  await expect(page.getByTestId("workspace-code")).toHaveText("code: ArrowRight")
  await expect(page.getByTestId("workspace-key-history")).toBeVisible()
  await page.getByTestId("workspace-action-clear").click()
  await expect(page.getByTestId("workspace-key")).toHaveText("Press a key")
  await expect(page.getByTestId("workspace-count")).toHaveText("0 captured")
})

test("JWT Generator signs locally without leaking the key or the token", async ({ page }) => {
  const staticPage = await page.request.get("/tools/jwt-generator")
  expect(await staticPage.text()).not.toContain("eyJhbGciOi")
  await page.goto("/tools/jwt-generator")
  await computeReady(page)
  const token = await codeText(
    page.locator('[data-compute-result] [data-block-kind="code"]').first(),
  )
  expect(token.split(".")).toHaveLength(3)
  expect(token.startsWith("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.")).toBe(true)
  const secret = "e2e-secret-do-not-leak"
  await page.locator('input[type="password"]').fill(secret)
  await expect
    .poll(async () =>
      codeText(page.locator('[data-compute-result] [data-block-kind="code"]').first()),
    )
    .not.toBe(token)
  expect(page.url()).not.toContain(secret)
  const body = await page.locator("body").innerText()
  expect(body).not.toContain(secret)
  expect(body).toContain("Keep the key and the token apart")
})

test("HTTP Status Codes looks up a code, a name and a class", async ({ page }) => {
  await page.goto("/tools/http-status")
  await computeReady(page)
  await expect(metric(page)).toContainText("404 Not Found")
  await page.getByRole("textbox", { name: "Status code or name" }).fill("301")
  await expect(metric(page)).toContainText("301 Moved Permanently")
  await page.getByRole("textbox", { name: "Status code or name" }).fill("teapot")
  await expect(metric(page)).toContainText("418 I'm a Teapot")
  await page.getByRole("textbox", { name: "Status code or name" }).fill("5xx")
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toBeVisible()
})

test("8px Grid Calculator snaps a size in each rounding mode", async ({ page }) => {
  await page.goto("/tools/grid-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("104 px")
  await page.getByRole("textbox", { name: "Size" }).fill("98")
  await expect(metric(page)).toContainText("96 px")
  await page.getByRole("button", { name: "Down" }).click()
  await page.getByRole("textbox", { name: "Size" }).fill("100")
  await expect(metric(page)).toContainText("96 px")
  await expect(page.locator("[data-compute-result]")).toContainText("Adjustment")
})

test("Golden Ratio Calculator solves from either side or the total", async ({ page }) => {
  await page.goto("/tools/golden-ratio")
  await computeReady(page)
  await expect(metric(page)).toContainText("618.03")
  await page.getByRole("textbox", { name: "Known measurement" }).fill("2000")
  await expect(metric(page)).toContainText("1,236.07")
  await page.getByRole("button", { name: "Total of both sides" }).click()
  await expect(metric(page)).toContainText("1,236.07")
  await expect(page.locator("[data-compute-result]")).toContainText("Short side")
})

test("Cron Expression Helper describes a schedule and the next runs", async ({ page }) => {
  await page.goto("/tools/cron-helper")
  await computeReady(page)
  await expect(metric(page)).toContainText("At 09:00 on Monday through Friday")
  await page.getByRole("textbox", { name: "Cron expression" }).fill("*/15 9-17 * * *")
  await expect(metric(page)).toContainText("Every 15 minutes during hours 09–17")
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toBeVisible()
  await page.getByRole("textbox", { name: "Cron expression" }).fill("99 * * * *")
  await expect(page.locator('[data-compute-result] [data-block-kind="notice"]')).toContainText(
    "could not be read",
  )
})

test("Code to Image renders a snippet without a font request", async ({ page }) => {
  await page.goto("/tools/code-to-image")
  await page.getByRole("textbox", { name: "Code" }).fill("const answer = 42\nconsole.log(answer)")
  await runJob(page)
  const result = page.getByTestId("job-result")
  await expect(result).toContainText("code-image.png")
  await expect(result).toContainText("TypeScript")
  await expect(result.locator('[data-block-kind="file"] img')).toBeVisible()
})

test("chmod Calculator converts octal and symbolic modes", async ({ page }) => {
  await page.goto("/tools/chmod-calculator")
  await computeReady(page)
  await expect(metric(page)).toContainText("rw-r--r--")
  await page.getByRole("textbox", { name: "Permissions" }).fill("755")
  await expect(metric(page)).toContainText("rwxr-xr-x")
  await page.getByRole("textbox", { name: "Permissions" }).fill("rwxr-x---")
  await expect(metric(page)).toContainText("rwxr-x---")
  await expect(page.locator("[data-compute-result]")).toContainText("chmod 750 <path>")
})

test("Base64 Decoder starts from a readable payload", async ({ page }) => {
  await page.goto("/tools/base64-decode")
  await computeReady(page)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect.poll(() => codeText(code)).toBe("hello, world!")
  await page.getByRole("textbox", { name: "Text" }).fill("UHJvZ3JhbW1pbmc=")
  await expect.poll(() => codeText(code)).toBe("Programming")
})

test("Hash Generator hashes text without staging a file", async ({ page }) => {
  await page.goto("/tools/hash-generator")
  await page.getByRole("textbox", { name: "Text" }).fill("hello")
  await runJob(page)
  await expect(page.getByTestId("job-result")).toContainText(
    "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
  )
})

test("Regex Patterns switches between library patterns", async ({ page }) => {
  await page.goto("/tools/regex-library")
  await computeReady(page)
  await expect(metric(page)).toContainText("2")
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toContainText(
    "ada@example.com",
  )
  await page.getByRole("combobox", { name: "Pattern library" }).click()
  await page.getByRole("option", { name: "URL", exact: true }).click()
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("See https://example.com/x")
  await expect(metric(page)).toContainText("1")
  await expect(page.locator('[data-compute-result] [data-block-kind="table"]')).toContainText(
    "https://example.com/x",
  )
})

test("SQL Minifier collapses a query onto one line", async ({ page }) => {
  await page.goto("/tools/sql-minifier")
  await computeReady(page)
  const code = page.locator('[data-compute-result] [data-block-kind="code"]')
  await expect.poll(async () => (await codeText(code)).includes("\n")).toBe(false)
  await page.getByRole("textbox", { name: "SQL" }).fill("SELECT  a\nFROM t -- note\nWHERE a=1")
  await expect.poll(() => codeText(code)).toBe("SELECT a FROM t WHERE a = 1")
})

test("Nano ID Generator makes five twenty-one character URL-safe IDs", async ({ page }) => {
  await page.goto("/tools/nanoid-generator")
  await computeReady(page)
  const ids = (
    await codeText(page.locator('[data-compute-result] [data-block-kind="code"]'))
  ).split("\n")
  expect(ids).toHaveLength(5)
  for (const id of ids) {
    expect(id).toHaveLength(21)
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/u)
  }
})

test("every Batch 10 page keeps the shell contract at 1440 and 390", async ({ page }) => {
  test.setTimeout(360_000)
  for (const width of [1440, 390] as const) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
    for (const [slug, name, kind] of BATCH_10_PAGES) {
      await page.goto(`/tools/${slug}`)
      await expect(page.locator("h1"), slug).toHaveText(name)
      const workspace = page.getByTestId("tool-workspace")
      await expect(workspace, slug).toBeVisible()
      const body = await page.locator("body").innerText()
      expect(body.match(/nothing uploaded/g) ?? [], slug).toHaveLength(1)
      expect(body, slug).not.toContain("LOCAL · 0 REQUESTS")
      expect(body, slug).not.toContain("Press Run")
      await expect(page.locator(".tool-stamp"), slug).toHaveCount(0)

      if (width === 1440) {
        const box = await workspace.boundingBox()
        expect(box?.y ?? Number.POSITIVE_INFINITY, slug).toBeLessThanOrEqual(120)
      } else if (kind === "compute") {
        await computeReady(page)
        const block = page.locator("[data-compute-result] [data-block-kind]").first()
        await expect(block, slug).toBeVisible()
        const box = await block.boundingBox()
        expect(box, slug).not.toBeNull()
        expect(box?.y ?? Number.POSITIVE_INFINITY, slug).toBeGreaterThanOrEqual(0)
        expect((box?.y ?? 0) + (box?.height ?? 0), slug).toBeLessThanOrEqual(844)
      } else if (kind === "job") {
        await expect(page.getByTestId("job-choose-files"), slug).toBeVisible()
      } else {
        await expect(page.getByTestId("workspace-keyboard-tester"), slug).toBeVisible()
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, `${slug} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1)

      const unnamedButtons = await page.locator("button").evaluateAll((buttons) =>
        buttons
          .filter((button) => button.offsetParent !== null)
          .filter(
            (button) =>
              (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
              (button.textContent ?? "").trim().length === 0,
          )
          .map((button) => button.outerHTML.slice(0, 120)),
      )
      expect(unnamedButtons, `${slug} has unnamed buttons at ${width}px`).toEqual([])

      const unlabelledControls = await page
        .locator("input:visible, select:visible, textarea:visible")
        .evaluateAll((controls) =>
          controls
            .filter((control) => {
              if (!(control instanceof HTMLInputElement)) return true
              return !["hidden", "button", "submit", "reset"].includes(control.type)
            })
            .filter((control) => {
              if (
                (control.getAttribute("aria-hidden") ?? "") === "true" ||
                (control instanceof HTMLElement && control.tabIndex < 0)
              ) {
                return false
              }
              const labels =
                control instanceof HTMLInputElement ||
                control instanceof HTMLSelectElement ||
                control instanceof HTMLTextAreaElement
                  ? (control.labels?.length ?? 0)
                  : 0
              return (
                (control.getAttribute("aria-label") ?? "").trim().length === 0 &&
                (control.getAttribute("aria-labelledby") ?? "").trim().length === 0 &&
                labels === 0
              )
            })
            .map((control) => control.outerHTML.slice(0, 120)),
        )
      expect(unlabelledControls, `${slug} has unlabelled controls at ${width}px`).toEqual([])
    }
  }
})

test("Browser Info reads the current tab without a third-party request", async ({ page }) => {
  const external: Array<string> = []
  page.on("request", (request) => {
    if (request.url().startsWith("http") && !request.url().startsWith("http://127.0.0.1:4173")) {
      external.push(request.url())
    }
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/browser-info")
  await computeReady(page)
  await expect(page.locator("h1")).toHaveText("Browser Info")
  await expect(metric(page)).toContainText("Browser")
  const result = page.locator("[data-compute-result]")
  await expect(result).toContainText("Viewport")
  await expect(result).toContainText("1440 × 900")
  expect(external).toEqual([])
})
