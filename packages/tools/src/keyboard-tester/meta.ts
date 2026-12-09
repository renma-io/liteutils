import { defineMeta } from "@liteutils/toolkit"

/**
 * A live key inspector has no file or text result to hand to another step. It
 * is a workspace because the visitor manipulates the page directly, and
 * `chain: false` keeps a stream of keystrokes out of recipes and stacks.
 */
export const meta = defineMeta({
  id: "keyboard-tester",
  kind: "workspace",
  icon: "terminal",
  chain: false,
  fields: {},
  presets: [
    {
      slug: "keyboard-tester",
      name: "Keyboard Inspector",
      description:
        "Press any key to see its name, code and modifier state, with the last eight events in a local log.",
      category: "developer",
      keywords: [
        "keyboard tester",
        "key code check",
        "key inspector",
        "event.code",
        "keyboard keys",
      ],
      copy: {
        example: "Shift + K → key “K”, code “KeyK”, modifiers Shift",
        howTo: [
          "Press the key combination you want to inspect",
          "Read the key name, physical code and modifier chips",
          "Check the last eight events in the log, or clear it from the header",
        ],
        faq: [
          {
            q: "What is the difference between key and code?",
            a: "The key is the character or action the browser reports after the layout and modifiers are applied. The code names the physical key position, so it stays KeyA on a QWERTY, AZERTY or Dvorak layout.",
          },
          {
            q: "Does this page record my typing?",
            a: "Only the last eight key events stay in this tab's memory for the log. Nothing is sent, written to storage or added to the URL, and a reload clears it.",
          },
          {
            q: "Why do Tab and the arrow keys move focus?",
            a: "The page listens without cancelling the browser's default behaviour, so keyboard navigation still works. Press the same keys and read the log to see what the browser reported.",
          },
        ],
      },
    },
  ],
})
