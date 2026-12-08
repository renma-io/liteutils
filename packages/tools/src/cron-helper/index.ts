import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { describeCron, formatRun, nextRuns, parseCron } from "./cron.ts"

export default defineCompute(meta, {
  compute: (values, ctx) => {
    const parsed = parseCron(values.expression)
    if (!parsed.ok) {
      return {
        blocks: [B.notice("error", "That cron expression could not be read.", parsed.message)],
      }
    }
    const description = describeCron(parsed.schedule)
    const runs = nextRuns(parsed.schedule, ctx.now, values.timezone, Math.round(values.count))
    if (runs.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "No run was found in the next eight years.",
            `${description}. Check the day and month fields; for example, 31 February never exists.`,
          ),
        ],
      }
    }
    const timezoneLabel = values.timezone === "utc" ? "UTC" : "local time"
    return {
      primaryText: [
        description,
        ...runs.map(
          (run, index) => `${index + 1}. ${formatRun(run, values.timezone)} (${timezoneLabel})`,
        ),
      ].join("\n"),
      blocks: [
        B.metric("Schedule", description, {
          caption: `${runs.length} upcoming run${runs.length === 1 ? "" : "s"} · ${timezoneLabel}`,
        }),
        B.stats([
          ["Next run", formatRun(runs[0] ?? ctx.now, values.timezone)],
          ["Timezone", timezoneLabel],
          ["Runs found", String(runs.length)],
          ["Search window", "8 years"],
        ]),
        B.table(
          ["#", "Date and time", "Zone"],
          runs.map((run, index) => [
            String(index + 1),
            formatRun(run, values.timezone),
            values.timezone === "utc" ? "UTC" : "Local",
          ]),
          { title: "Next runs", csvName: "cron-runs.csv" },
        ),
        B.notice(
          "info",
          "Times are calculated, not scheduled.",
          "This page has no scheduler. Copy the expression into the system that will run it, and check that system's own timezone.",
        ),
      ],
    }
  },
})
