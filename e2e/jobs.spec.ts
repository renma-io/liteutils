import { expect, test } from "@playwright/test"

test.use({ serviceWorkers: "block" })

test("pdf merge runs in a pooled worker without main-thread long tasks", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/tools/pdf-merge")
  for (let index = 0; index < 2; index += 1) {
    await page.getByTestId("use-example").click()
    await expect(page.locator(".staged-list li")).toHaveCount(index + 1)
  }

  const startedAt = await page.evaluate(() => {
    const durations: Array<number> = []
    Reflect.set(window, "__liteutilsLongTaskDurations", durations)
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) durations.push(entry.duration)
    })
    observer.observe({ entryTypes: ["longtask"] })
    Reflect.set(window, "__liteutilsLongTaskObserver", observer)
    return performance.now()
  })

  await page.getByTestId("run-tool").click()
  await expect(page.locator('[data-testid="tool-result"], .output-list a').first()).toBeVisible({
    timeout: 150_000,
  })
  await page.waitForTimeout(250)

  const evidence = await page.evaluate((since) => {
    const observer = Reflect.get(window, "__liteutilsLongTaskObserver")
    if (observer instanceof PerformanceObserver) observer.disconnect()
    const observed = Reflect.get(window, "__liteutilsLongTaskDurations")
    const observedDurations = Array.isArray(observed)
      ? observed.filter((value): value is number => typeof value === "number")
      : []
    const timeline = performance
      .getEntriesByType("longtask")
      .filter((entry) => entry.startTime >= since)
      .map((entry) => entry.duration)
    const starts = Reflect.get(window, "__liteutilsJobWorkerStarts")
    return {
      durations: timeline.length > 0 ? timeline : observedDurations,
      workerStarts: typeof starts === "number" ? starts : 0,
    }
  }, startedAt)

  const total = evidence.durations.reduce((sum, duration) => sum + duration, 0)
  expect(evidence.workerStarts, "the merge must start a pooled worker").toBeGreaterThan(0)
  expect(total, `main-thread long tasks: ${evidence.durations.join(", ")} ms`).toBeLessThan(200)
})
