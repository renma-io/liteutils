import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "name,role,score",
  "Ada Lovelace,Engineer,98",
  "Grace Hopper,Admiral,95",
  "Alan Turing,Researcher,92",
].join("\n")

const TSV_SAMPLE = SAMPLE.replaceAll(",", "\t")

export const DELIMITER_OPTIONS = [
  ["comma", "Comma"],
  ["semicolon", "Semicolon"],
  ["tab", "Tab"],
  ["pipe", "Pipe"],
] as const
export type DelimiterKey = (typeof DELIMITER_OPTIONS)[number][0]

export const SOURCE_OPTIONS = [["auto", "Detect automatically"], ...DELIMITER_OPTIONS] as const
export type SourceKey = (typeof SOURCE_OPTIONS)[number][0]

const QUOTE_OPTIONS = [
  ["minimal", "Only when needed"],
  ["all", "Every field"],
] as const
const LINE_ENDING_OPTIONS = [
  ["lf", "LF (Unix)"],
  ["crlf", "CRLF (Windows)"],
] as const

export const meta = defineMeta({
  id: "csv-convert",
  kind: "compute",
  layout: "split-text",
  icon: "table",
  output: "csv",
  accepts: ["csv", "text"],
  fields: {
    text: F.text("CSV or TSV", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".csv", ".tsv", ".txt"],
      placeholder: "Paste delimited rows, or drop a .csv, .tsv or .txt file",
    }),
    mode: F.choice("Mode", "convert", [
      ["convert", "Convert"],
      ["validate", "Validate"],
    ]),
    from: F.choice("From delimiter", "auto", SOURCE_OPTIONS, {
      control: "select",
      hint: "Detect reads the first row. Choose a delimiter when the guess is wrong.",
    }),
    to: F.choice("To delimiter", "comma", DELIMITER_OPTIONS, {
      control: "select",
      visibleWhen: { field: "mode", is: ["convert"] },
    }),
    quote: F.choice("Quoting", "minimal", QUOTE_OPTIONS, {
      visibleWhen: { field: "mode", is: ["convert"] },
      hint: "Minimal quotes only cells that contain a delimiter, a quote or a line break.",
    }),
    lineEnding: F.choice("Line endings", "lf", LINE_ENDING_OPTIONS, {
      control: "select",
      visibleWhen: { field: "mode", is: ["convert"] },
    }),
  },
  presets: [
    {
      slug: "csv-delimiter-converter",
      name: "CSV Delimiter Converter",
      description:
        "Switch CSV rows between comma, semicolon, tab and pipe delimiters while keeping every cell intact.",
      category: "data",
      alsoIn: [],
      keywords: ["csv delimiter", "change delimiter", "comma to semicolon", "csv converter"],
      defaults: { text: SAMPLE, from: "auto", to: "comma", quote: "minimal", lineEnding: "lf" },
      locked: { mode: "convert" },
      copy: {
        example: "name;role → name,role",
        howTo: [
          "Paste the delimited text or drop a file",
          "Pick the delimiter it uses, or leave Detect on",
          "Choose the output delimiter and copy the converted rows",
        ],
        faq: [
          {
            q: "Does it change the cell values?",
            a: "No. Spaces, quotes inside cells and line breaks inside quoted fields are preserved; only delimiter characters outside quotes are replaced.",
          },
          {
            q: "What if detection picks the wrong delimiter?",
            a: "Choose the source delimiter explicitly. Detection counts unquoted candidates on the first row and prefers commas when two candidates tie.",
          },
        ],
      },
    },
    {
      slug: "csv-formatter",
      name: "CSV Formatter",
      description:
        "Normalize CSV quoting, line endings and column layout so a messy export becomes a clean file.",
      category: "data",
      alsoIn: [],
      keywords: ["csv formatter", "format csv", "csv cleanup", "csv line endings"],
      defaults: { text: SAMPLE, from: "auto", to: "comma", quote: "minimal", lineEnding: "lf" },
      locked: { mode: "convert" },
      copy: {
        example: 'a,"b,c" → a,"b,c" with one row per line',
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "Choose quoting and LF or CRLF line endings",
          "Copy the formatted rows as the clean CSV",
        ],
        faq: [
          {
            q: "What counts as formatting?",
            a: "Delimiters, quoting and line endings are normalized. Header names and cell text are kept exactly as typed, including case and spaces.",
          },
          {
            q: "Why are some cells wrapped in quotes?",
            a: "Minimal quoting adds quotes only where a cell contains a delimiter, a double quote or a line break. Every field mode quotes all cells.",
          },
        ],
      },
    },
    {
      slug: "csv-to-tsv",
      name: "CSV to TSV",
      description:
        "Turn comma-separated rows into tab-separated text that pastes cleanly into a spreadsheet.",
      category: "data",
      alsoIn: [],
      keywords: ["csv to tsv", "comma to tab", "tsv converter", "spreadsheet paste"],
      defaults: { text: SAMPLE, from: "comma", to: "tab", quote: "minimal", lineEnding: "lf" },
      locked: { mode: "convert", from: "comma", to: "tab" },
      copy: {
        example: "name,role → name\\trole",
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "Choose the source delimiter if the file is not comma-separated",
          "Copy the tab-separated result into a sheet",
        ],
        faq: [
          {
            q: "Why use tabs instead of commas?",
            a: "Spreadsheet and clipboard formats often treat tabs as column breaks, so TSV pastes into separate columns without an import dialog.",
          },
          {
            q: "Are commas inside cells kept?",
            a: "Yes. A comma inside a quoted cell stays part of that cell; only the delimiter between columns becomes a tab.",
          },
        ],
      },
    },
    {
      slug: "csv-validator",
      name: "CSV Validator",
      description:
        "Check delimited rows for unclosed quotes, ragged columns, duplicate headers and blank lines.",
      category: "data",
      alsoIn: [],
      keywords: ["csv validator", "validate csv", "csv checker", "csv row errors"],
      defaults: { text: SAMPLE, from: "auto" },
      locked: { mode: "validate" },
      copy: {
        example: "a,b\\n1 → row 2 has one column instead of two",
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "Leave Detect on, or name the delimiter",
          "Read the row list and fix the quoted fields or column counts",
        ],
        faq: [
          {
            q: "Does a warning stop the file from opening?",
            a: "No. Ragged rows and duplicate headers are reported as warnings, so you can decide whether to fix them or convert the file anyway.",
          },
          {
            q: "What makes a CSV invalid?",
            a: "An unclosed quoted field is a hard error because the rest of the file cannot be split reliably. Empty input returns a notice too.",
          },
        ],
      },
    },
    {
      slug: "tsv-to-csv",
      name: "TSV to CSV",
      description:
        "Convert tab-separated text into comma-separated rows with correct quoting for every cell.",
      category: "data",
      alsoIn: [],
      keywords: ["tsv to csv", "tab to comma", "convert tsv", "spreadsheet export"],
      defaults: { text: TSV_SAMPLE, from: "tab", to: "comma", quote: "minimal", lineEnding: "lf" },
      locked: { mode: "convert", from: "tab", to: "comma" },
      copy: {
        example: "name\\trole → name,role",
        howTo: [
          "Paste tab-separated rows or drop a .tsv file",
          "Leave the tab source selected and check the comma output",
          "Copy or download the CSV",
        ],
        faq: [
          {
            q: "What happens to tabs inside a cell?",
            a: "A tab inside a quoted cell is kept and the CSV writer quotes that cell so the tab stays part of the value.",
          },
          {
            q: "Can I use semicolons instead?",
            a: "Yes. Unlock the output choice on this page by using the CSV Delimiter Converter, which keeps the same parser and writer.",
          },
        ],
      },
    },
  ],
})
