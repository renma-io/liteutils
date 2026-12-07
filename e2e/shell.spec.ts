import { expect, test } from "@playwright/test"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { CATEGORIES } from "@liteutils/domain"

import { GENERATED_INDEX as index } from "./generatedIndex.ts"

const tools = index.filter((entry) => entry.kind !== "recipe")
const countFor = (category: string): number =>
  tools.filter((entry) => entry.category === category || (entry.alsoIn ?? []).includes(category))
    .length

const TOOL_PAGES = ["json-formatter", "pdf-merge", "pdf-organizer", "word-count"] as const

test.use({ serviceWorkers: "block" })

test("the sidebar lists every category with its live count", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")

  const sidebar = page.getByTestId("sidebar")
  await expect(sidebar).toBeVisible()
  await expect(sidebar.locator(".sidebar-category")).toHaveCount(CATEGORIES.length)

  for (const category of CATEGORIES) {
    const row = sidebar.locator(`[data-category="${category.id}"]`)
    await expect(row).toContainText(category.name)
    await expect(row.locator(`[data-category-count="${category.id}"]`)).toHaveText(
      String(countFor(category.id)),
    )
  }

  const clipped = await sidebar
    .locator("[data-nav-label]")
    .evaluateAll((labels) =>
      labels
        .filter((label) => label.scrollWidth > label.clientWidth)
        .map((label) => label.textContent ?? ""),
    )
  expect(clipped).toEqual([])

  // The active category expands to its featured tools and the all-page link.
  // Scope to the category nav: the same tool may also appear in the personal
  // Recent list after the earlier visits in this test.
  const categories = sidebar.getByRole("navigation", { name: "Categories" })
  const pdfTools = tools.filter(
    (entry) => entry.category === "pdf" || (entry.alsoIn ?? []).includes("pdf"),
  )
  const expanded = pdfTools.filter((entry) => entry.featured === true).slice(0, 4)
  for (const tool of expanded.length > 0 ? expanded.slice(0, 2) : pdfTools.slice(0, 3)) {
    await page.goto(`/tools/${tool.slug}`)
    await expect(sidebar.locator(`[data-category="pdf"]`)).toHaveAttribute("aria-current", "page")
    await expect(categories.getByRole("link", { name: tool.name, exact: true })).toBeVisible()
  }
})

for (const slug of TOOL_PAGES) {
  const entry = index.find((candidate) => candidate.slug === slug)
  if (entry === undefined) throw new Error(`Missing fixture slug ${slug}`)

  test(`${slug}: the workspace starts at the top and the proof appears once`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/tools/${slug}`)

    const workspace = page.getByTestId("tool-workspace")
    await expect(workspace).toBeVisible()
    const box = await workspace.boundingBox()
    expect(box).not.toBeNull()
    expect(box?.y ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(120)

    await expect(page.locator("h1")).toHaveText(entry.name)
    const status = page.getByTestId("status-line")
    await expect(status).toContainText("Runs in this browser · nothing uploaded")

    const body = await page.locator("body").innerText()
    expect(body.match(/nothing uploaded/g) ?? []).toHaveLength(1)
    expect(body).not.toContain("LOCAL · 0 REQUESTS")
    expect(body).not.toContain("Press Run")
    await expect(page.locator(".tool-stamp")).toHaveCount(0)

    // Every visible shell control has a name for assistive tech. The frozen
    // legacy workbench still has unnamed controls of its own; Phase 4 replaces
    // that host, so this check deliberately covers the shell chrome only.
    const unnamed = await page.locator("button").evaluateAll(
      (buttons) =>
        buttons.filter((button) => {
          if (!(button instanceof HTMLElement)) return false
          if (button.offsetParent === null) return false
          if (button.closest('[data-testid="tool-workspace"]') !== null) return false
          return (
            (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
            (button.textContent ?? "").trim().length === 0
          )
        }).length,
    )
    expect(unnamed).toBe(0)
  })
}

test("at 390 px the file picker and the first result block are visible without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })

  await page.goto("/tools/pdf-merge")
  const choose = page.getByRole("button", { name: "Choose files" })
  await expect(choose).toBeVisible()
  const chooseBox = await choose.boundingBox()
  expect(chooseBox?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(844)

  await page.goto("/tools/pdf-organizer")
  const workspaceChoose = page.getByTestId("workspace-choose-files")
  await expect(workspaceChoose).toBeVisible()
  const workspaceChooseBox = await workspaceChoose.boundingBox()
  expect(workspaceChooseBox?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(844)

  await page.goto("/tools/json-formatter")
  const output = page.locator("[data-result-blocks] > [data-block-kind]").first()
  await expect(output).toBeVisible()
  const outputBox = await output.boundingBox()
  expect(outputBox?.y ?? Number.POSITIVE_INFINITY).toBeGreaterThanOrEqual(0)
  expect((outputBox?.y ?? 0) + (outputBox?.height ?? 0)).toBeLessThanOrEqual(844)

  // The mobile top bar opens the same sidebar as a kit Drawer.
  await page.getByRole("button", { name: "Open navigation" }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(page.getByRole("dialog").locator(".sidebar-category")).toHaveCount(CATEGORIES.length)
  await page.getByRole("button", { name: "Close navigation" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("at 390 px every split-text result block is fully visible", async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 390, height: 844 })
  const root = path.resolve("apps/web/dist/tools")
  const splitPages = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((slug) => {
      try {
        return readFileSync(path.join(root, slug, "index.html"), "utf8").includes(
          'class="split-text"',
        )
      } catch {
        return false
      }
    })
  expect(splitPages.length).toBeGreaterThan(0)

  for (const slug of splitPages) {
    await page.goto(`/tools/${slug}`)
    await page
      .locator('[data-compute-ready="true"]')
      .waitFor({ state: "attached", timeout: 10_000 })
    const block = page.locator("[data-result-blocks] > [data-block-kind]").first()
    await expect(block, slug).toBeVisible()
    const box = await block.boundingBox()
    expect(box, slug).not.toBeNull()
    expect(box?.y ?? Number.POSITIVE_INFINITY, slug).toBeGreaterThanOrEqual(0)
    expect((box?.y ?? 0) + (box?.height ?? 0), slug).toBeLessThanOrEqual(844)
  }
})

test("keyboard only: the first Tab after the H1 enters the workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/tools/loan-calculator")

  const heading = page.locator("h1")
  await expect(heading).toHaveAttribute("tabindex", "-1")
  await heading.focus()
  await page.keyboard.press("Tab")

  const focused = await page.evaluate(() => {
    const element = document.activeElement
    return {
      inWorkspace: element?.closest('[data-testid="tool-workspace"]') !== null,
      name: element?.getAttribute("aria-label") ?? element?.textContent?.trim() ?? "",
    }
  })
  expect(focused.inWorkspace).toBe(true)
  expect(focused.name).toBe("Reset inputs")
})

test("Batch 2 sign-off pages keep the shell proof, names and phone result", async ({ page }) => {
  const toolPages = ["pin-generator", "speed-converter"] as const
  for (const slug of toolPages) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/tools/${slug}`)
    await page.locator('[data-compute-ready="true"]').waitFor({ state: "attached" })

    const heading = page.locator("h1")
    await expect(heading).toHaveAttribute("tabindex", "-1")
    const status = page.getByTestId("status-line")
    await expect(status).toContainText("Runs in this browser · nothing uploaded")

    const body = await page.locator("body").innerText()
    expect(body.match(/nothing uploaded/g) ?? []).toHaveLength(1)
    expect(body).not.toContain("LOCAL · 0 REQUESTS")
    expect(body).not.toContain("Press Run")

    const block = page.locator("[data-result-blocks] > [data-block-kind]").first()
    await expect(block, slug).toBeVisible()
    const box = await block.boundingBox()
    expect(box, slug).not.toBeNull()
    expect((box?.y ?? 0) + (box?.height ?? 0), slug).toBeLessThanOrEqual(844)

    const unnamed = await page.locator("button").evaluateAll(
      (buttons) =>
        buttons.filter((button) => {
          if (!(button instanceof HTMLElement)) return false
          if (button.offsetParent === null) return false
          return (
            (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
            (button.textContent ?? "").trim().length === 0
          )
        }).length,
    )
    expect(unnamed, slug).toBe(0)
    await expect(page.locator("h1")).toHaveCount(1)

    const unlabelled = await page.locator("input, select, textarea").evaluateAll((controls) =>
      controls.filter((control) => {
        if (!(control instanceof HTMLElement)) return false
        if (control.offsetParent === null) return false
        if (control.getAttribute("aria-hidden") === "true") return false
        if (control.tabIndex < 0) return false
        if (control instanceof HTMLInputElement && control.type === "hidden") return false
        if ((control.getAttribute("aria-label") ?? "").trim().length > 0) return false
        if ((control.getAttribute("aria-labelledby") ?? "").trim().length > 0) return false
        if (control.closest("label") !== null) return false
        if (control instanceof HTMLInputElement && control.labels !== null) {
          return control.labels.length === 0
        }
        if (control instanceof HTMLSelectElement && control.labels !== null) {
          return control.labels.length === 0
        }
        return control.id.length === 0
      }),
    )
    expect(unlabelled.length, slug).toBe(0)
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/recipes/audio-cleanup")
  await expect(page.locator('[data-recipe-run-ready="true"]')).toBeVisible()
  await expect(page.locator("h1")).toHaveText("Audio Cleanup")
  const recipeText = await page.locator("body").innerText()
  expect(recipeText).not.toContain("Press Run")
  const recipeUnnamed = await page.locator("button").evaluateAll(
    (buttons) =>
      buttons.filter((button) => {
        if (!(button instanceof HTMLElement)) return false
        if (button.offsetParent === null) return false
        return (
          (button.getAttribute("aria-label") ?? "").trim().length === 0 &&
          (button.textContent ?? "").trim().length === 0
        )
      }).length,
  )
  expect(recipeUnnamed).toBe(0)
})

test("keyboard only: ⌘K opens search and Enter opens the first result", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")

  const dialog = page.getByRole("dialog")
  await expect
    .poll(async () => {
      await page.keyboard.press("Control+k")
      return dialog.count()
    })
    .toBe(1)

  const search = page.getByRole("searchbox")
  await expect(search).toBeFocused()
  await search.fill("json")
  await expect(page.locator("[data-first-result]")).toHaveAttribute("href", "/tools/json-formatter")
  await page.keyboard.press("Enter")

  await expect(page).toHaveURL(/\/tools\/json-formatter\/?$/)
  await expect(page.locator("h1")).toHaveText("JSON Formatter")
})
