import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DURATION = 300
const DEFAULT_BREAK = 300
const DEFAULT_SESSIONS = 4

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

const isMode = (value: string | undefined): value is "timer" | "pomodoro" | "stopwatch" =>
  value === "timer" || value === "pomodoro" || value === "stopwatch"

/**
 * A live clock is not a pure compute result, so this is a workspace with no
 * staged files and no batch: the visitor starts, pauses and resets it. The
 * three presets lock a mode and share one timer component.
 */
export const meta = defineMeta({
  id: "timer",
  kind: "workspace",
  icon: "clock",
  chain: false,
  fields: {
    mode: F.choice(
      "Mode",
      "timer",
      [
        ["timer", "Countdown"],
        ["pomodoro", "Pomodoro"],
        ["stopwatch", "Stopwatch"],
      ],
      { control: "select" },
    ),
    duration: F.number("Timer length", DEFAULT_DURATION, {
      min: 1,
      max: 86_400,
      step: 1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["timer", "pomodoro"] },
      hint: "Seconds. Ten minutes is 600.",
    }),
    breakDuration: F.number("Break length", DEFAULT_BREAK, {
      min: 1,
      max: 3_600,
      step: 1,
      unit: "s",
      visibleWhen: { field: "mode", is: ["pomodoro"] },
      hint: "The break starts automatically after each focus block.",
    }),
    sessions: F.number("Focus sessions", DEFAULT_SESSIONS, {
      min: 1,
      max: 24,
      step: 1,
      visibleWhen: { field: "mode", is: ["pomodoro"] },
      hint: "The timer stops after this many focus blocks, not counting breaks.",
    }),
    sound: F.toggle("Chime when a block ends", true, {
      hint: "A short local tone; no sound file is downloaded.",
    }),
  },
  presets: [
    {
      slug: "timer",
      name: "Countdown Timer",
      description: "Count down from a chosen length and keep the remaining time in view.",
      category: "utilities",
      keywords: ["countdown timer", "timer online", "count down", "egg timer", "minutes timer"],
      locked: { mode: "timer" },
      defaults: { duration: DEFAULT_DURATION, sound: true },
      copy: {
        example: "600 seconds → a ten-minute countdown",
        howTo: [
          "Set the countdown length in seconds",
          "Press Start and keep the tab visible while it runs",
          "Pause or reset at any time; the clock stays in this tab",
        ],
        faq: [
          {
            q: "Will it keep counting in a background tab?",
            a: "Browsers throttle timers in hidden tabs. Keep this tab visible when the exact endpoint matters; the remaining time is recalculated on each visible tick rather than trusting a hidden counter.",
          },
          {
            q: "Does the timer need an account or a server?",
            a: "No. It runs entirely in this tab, and no duration or state leaves your device.",
          },
        ],
      },
    },
    {
      slug: "pomodoro-timer",
      name: "Pomodoro Timer",
      description: "Run focus and break blocks, count finished sessions and stay on schedule.",
      category: "utilities",
      keywords: ["pomodoro timer", "focus timer", "25 minute timer", "study timer", "work break"],
      locked: { mode: "pomodoro" },
      defaults: {
        duration: 1_500,
        breakDuration: 300,
        sessions: 4,
        sound: true,
      },
      copy: {
        example: "25 minutes focus, 5 minutes break, four sessions",
        howTo: [
          "Choose the focus length, break length and number of sessions",
          "Press Start; breaks begin automatically after each focus block",
          "Pause or reset whenever the plan changes",
        ],
        faq: [
          {
            q: "What does a session mean here?",
            a: "One completed focus block. The break after it does not count, and the timer stops after the requested number of focus blocks.",
          },
          {
            q: "Can I use a different focus length?",
            a: "Yes. The classic Pomodoro is 25 minutes with a 5-minute break, but the two length fields accept any value from one second to a full day.",
          },
        ],
      },
    },
    {
      slug: "stopwatch",
      name: "Stopwatch",
      description: "Time a task with a simple start, pause and reset stopwatch.",
      category: "utilities",
      keywords: ["stopwatch", "stopwatch online", "time a task", "elapsed time", "timer"],
      locked: { mode: "stopwatch" },
      defaults: { sound: false },
      copy: {
        example: "Start, work, pause → the elapsed time stays on screen",
        howTo: [
          "Press Start when the task begins",
          "Pause when it ends; the elapsed time stays visible",
          "Reset to zero before the next run",
        ],
        faq: [
          {
            q: "Does pausing stop the clock?",
            a: "Yes. Resume continues from the same elapsed time. Reset returns to zero and clears the running state.",
          },
          {
            q: "Why does the displayed second sometimes skip?",
            a: "The page ticks once per second. A busy tab can deliver ticks late, so the display follows the browser clock rather than a precise hardware stopwatch.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: isMode(options["mode"]) ? options["mode"] : "timer",
    duration: Math.min(
      86_400,
      Math.max(1, Math.round(numberOption(options["duration"], DEFAULT_DURATION))),
    ),
    breakDuration: Math.min(
      3_600,
      Math.max(1, Math.round(numberOption(options["breakDuration"], DEFAULT_BREAK))),
    ),
    sessions: Math.min(
      24,
      Math.max(1, Math.round(numberOption(options["sessions"], DEFAULT_SESSIONS))),
    ),
    sound: booleanOption(options["sound"], true),
  }),
})
