import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "time-calculator",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  fields: {
    mode: F.choice("Mode", "sum", [
      ["sum", "Add or subtract times"],
      ["between", "Between two times"],
      ["decimal", "Decimal hours"],
    ]),
    a: F.text("First time", "1:30:00", {
      placeholder: "1:30:00",
      hint: "H:MM:SS, MM:SS, or a duration such as 1h 30m.",
      visibleWhen: { field: "mode", is: ["sum", "between"] },
    }),
    b: F.text("Second time", "0:45:00", {
      placeholder: "0:45:00",
      hint: "The same formats as the first time.",
      visibleWhen: { field: "mode", is: ["sum"] },
    }),
    operation: F.choice(
      "Operation",
      "add",
      [
        ["add", "Add"],
        ["subtract", "Subtract"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["sum"] } },
    ),
    end: F.text("End time", "17:30", {
      placeholder: "17:30",
      hint: "A clock time from 00:00 to 23:59.",
      visibleWhen: { field: "mode", is: ["between"] },
    }),
    overnight: F.toggle("Overnight", false, {
      hint: "When the end is earlier than the start, count through midnight.",
      visibleWhen: { field: "mode", is: ["between"] },
    }),
    decimalHours: F.number("Decimal hours", 2.5, {
      min: 0,
      max: 1_000_000,
      step: 0.01,
      unit: "h",
      visibleWhen: { field: "mode", is: ["decimal"] },
    }),
  },
  presets: [
    {
      slug: "time-calculator",
      name: "Time Calculator",
      description:
        "Add or subtract durations, find the time between two clock times, or turn decimal hours into h:mm:ss.",
      category: "utilities",
      keywords: [
        "time calculator",
        "add times",
        "time difference",
        "duration calculator",
        "decimal hours to time",
      ],
      copy: {
        example: "1:30:00 + 0:45:00 = 2:15:00 · 09:00 to 17:30 = 8:30:00 · 2.5 h = 2:30:00",
        howTo: [
          "Choose whether to add times, compare two clock times or convert decimal hours",
          "Enter the values in H:MM:SS or a duration such as 1h 30m",
          "Read the result in h:mm:ss and the equivalent decimal hours",
        ],
        faq: [
          {
            q: "Can a result be longer than 24 hours?",
            a: "Yes. Adding durations is not a clock, so 26:00:00 stays 26 hours rather than wrapping to 2:00. The Between mode is the one that uses a 24-hour clock.",
          },
          {
            q: "What happens when the end time is earlier than the start?",
            a: "The page asks you to turn on Overnight if the range crosses midnight. Without it, an end before the start is rejected instead of silently returning a negative clock time.",
          },
          {
            q: "Which duration formats are accepted?",
            a: "H:MM:SS, H:MM, MM:SS, and written durations such as 1h 30m, 90m or 45s. Minutes and seconds in clock form must be 0 to 59.",
          },
        ],
      },
    },
  ],
})
