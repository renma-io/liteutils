import { F, type FieldIssue } from "@liteutils/toolkit"
import { rawValues } from "../fields/model.ts"

/** The interactive gallery fields: at least one of every `FieldSpec` type. */
export const FIELD_GALLERY_FIELDS = {
  quantity: F.number("Quantity", 12, {
    min: 1,
    max: 50,
    step: 1,
    unit: "units",
    hint: "Packaging units in the order, between 1 and 50.",
  }),
  quality: F.number("Quality", 72, {
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
    control: "slider",
    hint: "Higher values keep more detail.",
  }),
  title: F.text("Title", "Weekly summary", {
    placeholder: "Name this output",
    maxLength: 64,
    hint: "Shown on the copied receipt.",
  }),
  notes: F.text("Notes", "A short note about this run.", {
    multiline: true,
    mono: true,
    placeholder: "Add a note",
    hint: "Monospace text keeps columns aligned.",
  }),
  body: F.text("Text to transform", "Paste text here, or drop a .txt or .md file.", {
    multiline: true,
    primary: true,
    placeholder: "Paste or drop text",
    acceptFiles: [".txt", ".md"],
    hint: "The primary pane is large enough for a dropped text file.",
  }),
  mode: F.choice(
    "Mode",
    "clean",
    [
      ["clean", "Clean"],
      ["sort", "Sort"],
      ["count", "Count"],
    ],
    { hint: "Three choices fit a segmented control." },
  ),
  format: F.choice(
    "Output format",
    "json",
    [
      ["json", "JSON"],
      ["csv", "CSV"],
      ["tsv", "TSV"],
      ["yaml", "YAML"],
      ["xml", "XML"],
    ],
    { control: "select", hint: "More than four choices open a select." },
  ),
  tone: F.choice(
    "Tone",
    "plain",
    [
      ["plain", "Plain"],
      ["formal", "Formal"],
      ["playful", "Playful"],
    ],
    { control: "chips", hint: "Chips wrap when the label column is narrow." },
  ),
  trim: F.toggle("Trim leading spaces", true, {
    hint: "Remove indentation before each line.",
  }),
  ink: F.color("Ink", "#1d4ed8", {
    alpha: true,
    hint: "The opacity slider writes an eight-digit hex color.",
  }),
  start: F.date("Start date", "today", { hint: "Defaults to today in this browser." }),
  startAt: F.date("Starts at", "2026-12-06T09:00", {
    withTime: true,
    hint: "A calendar day plus a wall-clock time.",
  }),
  rows: F.list(
    "Line items",
    {
      description: F.text("Description", "", {
        placeholder: "What is this line for?",
      }),
      quantity: F.number("Quantity", 1, { min: 1, max: 99, step: 1 }),
      unit: F.choice("Unit", "each", [
        ["each", "Each"],
        ["box", "Box"],
        ["kg", "kg"],
      ]),
    },
    [{ description: "Notebook", quantity: 2, unit: "box" }],
    {
      itemLabel: "Line",
      min: 1,
      max: 4,
      hint: "Add and remove rows, or move one with its handle.",
    },
  ),
} as const

/** The initial interactive raw values, with a few non-default examples. */
export const FIELD_GALLERY_DEFAULTS: Readonly<Record<string, unknown>> = rawValues(
  FIELD_GALLERY_FIELDS,
  {
    startAt: "2026-12-06T09:00",
  },
)

/** One field of every type, all deliberately invalid at first render. */
export const FIELD_ISSUE_FIELDS = {
  issueAmount: F.number("Amount", 5, {
    min: 1,
    max: 10,
    unit: "units",
    hint: "This one starts above its maximum.",
  }),
  issueTitle: F.text("Title", "", { maxLength: 12, hint: "This one starts too long." }),
  issueMode: F.choice(
    "Mode",
    "one",
    [
      ["one", "One"],
      ["two", "Two"],
    ],
    { hint: "This one starts outside its options." },
  ),
  issueActive: F.toggle("Active", false, { hint: "This one starts with a preset error." }),
  issueInk: F.color("Ink", "#000000", { hint: "This one starts with an invalid color." }),
  issueDay: F.date("Day", "today", {
    hint: "This one starts on a calendar date that does not exist.",
  }),
  issueLines: F.list(
    "Lines",
    {
      description: F.text("Description", ""),
      quantity: F.number("Quantity", 1, { min: 1, max: 99 }),
      unit: F.choice("Unit", "each", [
        ["each", "Each"],
        ["box", "Box"],
      ]),
    },
    [{ description: "Notebook", quantity: 2, unit: "each" }],
    { itemLabel: "Line", min: 1, max: 4, hint: "This one starts with a bad row." },
  ),
} as const

export const FIELD_ISSUE_VALUES: Readonly<Record<string, unknown>> = rawValues(FIELD_ISSUE_FIELDS, {
  issueAmount: "999",
  issueTitle: "A title that is far too long",
  issueMode: "mystery",
  issueActive: false,
  issueInk: "octarine",
  issueDay: "2026-02-31",
  issueLines: [{ description: "Notebook", quantity: "many", unit: "crate" }],
})

/**
 * Issues the toolkit cannot produce for a text or a toggle: the control still
 * has to show a host-level validation message, so the demo includes both.
 */
export const FIELD_ISSUE_EXTRA: ReadonlyArray<FieldIssue> = [
  {
    field: "issueTitle",
    message: "Shorten this title to 12 characters or fewer.",
  },
  {
    field: "issueActive",
    message: "This switch is locked by the selected preset.",
  },
]
