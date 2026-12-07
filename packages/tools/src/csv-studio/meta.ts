import { F, defineMeta } from "@liteutils/toolkit"

const STUDIO_SAMPLE = [
  "name,role,score,city,tags,notes",
  "Ada Lovelace,Engineer,98,London,math|writing,First programmer",
  "Grace Hopper,Admiral,95,New York,compilers,",
  "Alan Turing,Researcher,92,Manchester,logic|cryptography,",
  "Katherine Johnson,Mathematician,97,Hampton,orbits,",
  "Ada Lovelace,Engineer,98,London,math|writing,First programmer",
].join("\n")

const ANALYZE_SAMPLE = [
  "name,role,score,joined",
  "Ada Lovelace,Engineer,98,2024-01-05",
  "Grace Hopper,Admiral,,2023-11-20",
  "Alan Turing,Researcher,92,",
  "Katherine Johnson,Mathematician,97,2022-06-14",
].join("\n")

const CHART_SAMPLE = [
  "month,revenue,orders",
  "Jan,120,12",
  "Feb,90,9",
  "Mar,150,15",
  "Apr,110,11",
].join("\n")

const DEDUPE_SAMPLE = [
  "name,email,plan",
  "Ada Lovelace,ada@example.com,Pro",
  "Grace Hopper,grace@example.com,Team",
  "Ada Lovelace,ada@example.com,Pro",
  "Alan Turing,alan@example.com,Pro",
  "Grace Hopper,grace@example.com,Team",
].join("\n")

const MERGE_SAMPLE = [
  "first,last,city",
  "Ada,Lovelace,London",
  "Grace,Hopper,New York",
  "Alan,Turing,Manchester",
].join("\n")

const MISSING_SAMPLE = [
  "name,email,phone,city",
  "Ada Lovelace,ada@example.com,,London",
  "Grace Hopper,,555-0100,New York",
  "Alan Turing,alan@example.com,,",
  "Katherine Johnson,katherine@example.com,555-0102,Hampton",
].join("\n")

const SORT_SAMPLE = [
  "name,team,score,city",
  "Ada Lovelace,Alpha,98,London",
  "Grace Hopper,Beta,95,New York",
  "Alan Turing,Alpha,92,Manchester",
  "Katherine Johnson,Alpha,97,Hampton",
].join("\n")

const SPLIT_SAMPLE = [
  "name,tags,city",
  "Ada Lovelace,math|writing,London",
  "Grace Hopper,compilers,New York",
  "Alan Turing,logic|cryptography|ai,Manchester",
].join("\n")

export const CSV_STUDIO_SAMPLES = {
  analyze: ANALYZE_SAMPLE,
  chart: CHART_SAMPLE,
  dedupe: DEDUPE_SAMPLE,
  merge: MERGE_SAMPLE,
  missing: MISSING_SAMPLE,
  sort: SORT_SAMPLE,
  split: SPLIT_SAMPLE,
  studio: STUDIO_SAMPLE,
} as const

/**
 * One compute implementation serves the seven CSV studio operations and the
 * general studio page. Every operation is a pure CSV transform, so the
 * proposed workspace row is shipped as a compute page: no sheet state, no
 * worker and no file writer are involved.
 */
export const meta = defineMeta({
  id: "csv-studio",
  kind: "compute",
  layout: "split-text",
  icon: "table",
  output: "csv",
  accepts: ["csv", "text"],
  fields: {
    text: F.text("CSV rows", STUDIO_SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".csv", ".tsv", ".txt"],
      placeholder: "Paste CSV rows, or drop a .csv or .txt file",
    }),
    delimiter: F.choice("CSV delimiter", ",", [
      [",", "Comma"],
      [";", "Semicolon"],
      ["tab", "Tab"],
    ]),
    operation: F.choice(
      "Operation",
      "analyze",
      [
        ["analyze", "Profile columns"],
        ["chart", "Chart a column"],
        ["dedupe", "Find duplicate rows"],
        ["merge", "Merge columns"],
        ["missing", "Missing values"],
        ["sort", "Sort & filter"],
        ["split", "Split a column"],
      ],
      {
        control: "select",
        hint: "Each operation reads the same CSV rows and returns a CSV answer in this tab.",
      },
    ),
    trim: F.toggle("Trim whitespace", true, {
      hint: "Applies to headers and cells before any operation runs.",
    }),

    keyColumns: F.text("Match on columns", "", {
      visibleWhen: { field: "operation", is: ["dedupe"] },
      hint: "Comma-separated header names. Leave blank to compare every cell.",
    }),
    keepRow: F.choice(
      "Keep",
      "first",
      [
        ["first", "First occurrence"],
        ["last", "Last occurrence"],
      ],
      {
        visibleWhen: { field: "operation", is: ["dedupe"] },
      },
    ),
    matchCase: F.toggle("Match case", true, {
      visibleWhen: { field: "operation", is: ["dedupe"] },
    }),

    mergeColumns: F.text("Columns to merge", "", {
      visibleWhen: { field: "operation", is: ["merge"] },
      hint: "Two or more comma-separated header names, in output order.",
    }),
    mergeHeader: F.text("New column name", "", {
      visibleWhen: { field: "operation", is: ["merge"] },
      hint: "Leave blank to join the first and last source header with a space.",
    }),
    mergeSeparator: F.text("Separator", " ", {
      visibleWhen: { field: "operation", is: ["merge"] },
    }),
    mergeKeepSources: F.toggle("Keep source columns", false, {
      visibleWhen: { field: "operation", is: ["merge"] },
    }),
    mergeSkipEmpty: F.toggle("Skip empty values", true, {
      visibleWhen: { field: "operation", is: ["merge"] },
    }),

    missingColumns: F.text("Columns to check", "", {
      visibleWhen: { field: "operation", is: ["missing"] },
      hint: "Comma-separated header names. Leave blank to check every column.",
    }),
    missingAction: F.choice(
      "Action",
      "report",
      [
        ["report", "Report only"],
        ["fill", "Fill blanks"],
      ],
      {
        visibleWhen: { field: "operation", is: ["missing"] },
      },
    ),
    fillValue: F.text("Fill with", "0", {
      visibleWhen: { field: "operation", is: ["missing"] },
      hint: "Only used when Action is Fill blanks.",
    }),

    chartColumn: F.text("Numeric column", "", {
      visibleWhen: { field: "operation", is: ["chart"] },
      hint: "Leave blank to use the first column whose filled cells are all numbers.",
    }),
    chartLabel: F.text("Label column", "", {
      visibleWhen: { field: "operation", is: ["chart"] },
      hint: "Leave blank to use the first text column, or row numbers when none exists.",
    }),
    chartType: F.choice(
      "Chart type",
      "bar",
      [
        ["bar", "Bar"],
        ["line", "Line"],
        ["pie", "Pie"],
      ],
      {
        visibleWhen: { field: "operation", is: ["chart"] },
      },
    ),
    chartAggregate: F.choice(
      "Combine repeated labels",
      "sum",
      [
        ["sum", "Sum"],
        ["average", "Average"],
        ["count", "Count"],
      ],
      {
        visibleWhen: { field: "operation", is: ["chart"] },
        hint: "Rows with a blank or non-numeric value are skipped and counted.",
      },
    ),

    sortColumn: F.text("Sort by", "", {
      visibleWhen: { field: "operation", is: ["sort"] },
      hint: "One header name. Leave blank to keep the input order.",
    }),
    sortDirection: F.choice(
      "Direction",
      "asc",
      [
        ["asc", "Ascending"],
        ["desc", "Descending"],
      ],
      {
        visibleWhen: { field: "operation", is: ["sort"] },
      },
    ),
    sortNumeric: F.toggle("Compare numbers numerically", false, {
      visibleWhen: { field: "operation", is: ["sort"] },
    }),
    filterColumn: F.text("Filter column", "", {
      visibleWhen: { field: "operation", is: ["sort"] },
      hint: "One header name. Leave blank to keep every row.",
    }),
    filterMode: F.choice(
      "Filter",
      "contains",
      [
        ["contains", "Contains"],
        ["equals", "Equals"],
        ["not-equals", "Does not equal"],
        ["empty", "Is empty"],
        ["not-empty", "Is not empty"],
      ],
      {
        visibleWhen: { field: "operation", is: ["sort"] },
      },
    ),
    filterValue: F.text("Filter value", "", {
      visibleWhen: { field: "operation", is: ["sort"] },
      hint: "Ignored by Is empty and Is not empty.",
    }),
    filterCaseSensitive: F.toggle("Match filter case", false, {
      visibleWhen: { field: "operation", is: ["sort"] },
    }),

    splitColumn: F.text("Column to split", "", {
      visibleWhen: { field: "operation", is: ["split"] },
      hint: "One header name. Leave blank to split the first column.",
    }),
    splitOn: F.text("Split on", "|", {
      visibleWhen: { field: "operation", is: ["split"] },
      hint: "The exact text inside the chosen cells.",
    }),
  },
  presets: [
    {
      slug: "csv-analyzer",
      name: "CSV Analyzer",
      description:
        "Profile every CSV column: inferred types, filled and missing cells, unique values and examples.",
      category: "data",
      keywords: ["csv analyzer", "csv profile", "column stats", "data profiling", "csv summary"],
      defaults: { text: ANALYZE_SAMPLE, operation: "analyze" },
      locked: { operation: "analyze" },
      copy: {
        example:
          "4 rows × 4 columns → score is a number with one blank; joined is a date with one blank",
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "The profile counts filled, missing and unique cells for every column",
          "Read the inferred types, or copy the profile as a CSV",
        ],
        faq: [
          {
            q: "How is a column type decided?",
            a: "A column is a number when every filled cell parses as one, a date when every filled cell is a valid YYYY-MM-DD date, and text otherwise. One mixed value keeps the column as text.",
          },
          {
            q: "Is the profile uploaded anywhere?",
            a: "No. The rows are parsed and counted in this tab, and the page makes no request for your data.",
          },
        ],
      },
    },
    {
      slug: "csv-chart",
      name: "CSV Charts",
      description:
        "Turn a numeric CSV column into a local bar, line or pie chart with a plain-text summary.",
      category: "data",
      keywords: ["csv chart", "csv graph", "chart csv", "bar chart csv", "csv visualization"],
      defaults: {
        text: CHART_SAMPLE,
        operation: "chart",
        chartColumn: "revenue",
        chartLabel: "month",
        chartType: "bar",
        chartAggregate: "sum",
      },
      locked: { operation: "chart" },
      copy: {
        example: "month,revenue → Jan 120 · Feb 90 · Mar 150 · Apr 110",
        howTo: [
          "Paste rows with one label column and one numeric column",
          "Name the columns, then choose bar, line or pie",
          "Read the chart and copy its CSV summary",
        ],
        faq: [
          {
            q: "Which chart type should I pick?",
            a: "Bar suits comparisons between a few categories, line suits an ordered run such as months, and pie suits parts of one whole with non-negative values.",
          },
          {
            q: "What happens to blank numbers?",
            a: "Rows with an empty or non-numeric value are skipped and counted in the summary instead of being treated as zero.",
          },
        ],
      },
    },
    {
      slug: "csv-duplicates",
      name: "Duplicate Row Finder",
      description:
        "Find repeated CSV rows by any key columns, compare duplicates side by side and remove them.",
      category: "data",
      keywords: [
        "duplicate rows",
        "csv duplicates",
        "dedupe csv",
        "find duplicates",
        "remove duplicate rows",
      ],
      defaults: {
        text: DEDUPE_SAMPLE,
        operation: "dedupe",
        keyColumns: "email",
        keepRow: "first",
        matchCase: false,
      },
      locked: { operation: "dedupe" },
      copy: {
        example: "Two identical email rows → one is kept and the second is listed as a copy",
        howTo: [
          "Paste the CSV and choose the columns that identify a row",
          "Pick which copy to keep, then review the duplicate list",
          "Copy the deduplicated CSV",
        ],
        faq: [
          {
            q: "What makes two rows duplicates?",
            a: "Only the selected key columns are compared. Leave the key blank to compare the whole row. With Match case off, email@example.com and EMAIL@example.com count as the same key.",
          },
          {
            q: "Which copy is kept?",
            a: "First occurrence keeps the earliest matching row, and Last occurrence keeps the latest. The other copies are listed with their original row numbers.",
          },
        ],
      },
    },
    {
      slug: "csv-merge-columns",
      name: "Column Merger",
      description:
        "Join two or more CSV columns into one value with the separator and header you choose.",
      category: "data",
      keywords: [
        "merge columns",
        "join columns",
        "csv merge",
        "concatenate columns",
        "combine columns",
      ],
      defaults: {
        text: MERGE_SAMPLE,
        operation: "merge",
        mergeColumns: "first,last",
        mergeHeader: "full name",
        mergeSeparator: " ",
        mergeKeepSources: false,
        mergeSkipEmpty: true,
      },
      locked: { operation: "merge" },
      copy: {
        example: "first,last → full name: Ada Lovelace",
        howTo: [
          "Paste the CSV and list the columns to merge, in order",
          "Choose a separator and a name for the new column",
          "Keep or remove the source columns, then copy the result",
        ],
        faq: [
          {
            q: "Can I keep the original columns?",
            a: "Yes. Turn on Keep source columns and the merged value is added after the last source column instead of replacing them.",
          },
          {
            q: "What happens to an empty cell in a merge?",
            a: "Skip empty values is on by default, so blank parts are dropped rather than leaving doubled separators. Turn it off to join every cell exactly as written.",
          },
        ],
      },
    },
    {
      slug: "csv-missing",
      name: "Missing Value Analyzer",
      description:
        "Count blank CSV cells in every column, inspect the affected rows and fill gaps with one value.",
      category: "data",
      keywords: [
        "missing values",
        "blank cells",
        "csv missing",
        "fill blanks",
        "data completeness",
      ],
      defaults: {
        text: MISSING_SAMPLE,
        operation: "missing",
        missingColumns: "",
        missingAction: "report",
        fillValue: "0",
      },
      locked: { operation: "missing" },
      copy: {
        example: "phone has 2 blanks · email has 1 · city has 1 → 4 missing cells",
        howTo: [
          "Paste the CSV and optionally name the columns to check",
          "Read the missing count and percentage for each column",
          "Switch to Fill blanks to replace every gap with one value",
        ],
        faq: [
          {
            q: "Does whitespace count as missing?",
            a: "Yes. A cell containing only spaces is treated as missing, even when Trim whitespace is off, because it carries no visible value.",
          },
          {
            q: "Can I fill only some columns?",
            a: "Yes. List those headers under Columns to check; the report, row list and fill action all stay inside that selection.",
          },
        ],
      },
    },
    {
      slug: "csv-sort-filter",
      name: "Sort & Filter Data",
      description: "Sort CSV rows by a column and keep only the rows that match your filter.",
      category: "data",
      keywords: ["sort csv", "filter csv", "csv sort", "csv filter", "row filter"],
      defaults: {
        text: SORT_SAMPLE,
        operation: "sort",
        sortColumn: "score",
        sortDirection: "desc",
        sortNumeric: true,
        filterColumn: "team",
        filterMode: "equals",
        filterValue: "Alpha",
        filterCaseSensitive: false,
      },
      locked: { operation: "sort" },
      copy: {
        example: "team = Alpha, sorted by score high to low → Ada 98, Katherine 97, Alan 92",
        howTo: [
          "Paste the CSV and name the sort column",
          "Add a filter column, match mode and value if you need a subset",
          "Copy the filtered and sorted CSV",
        ],
        faq: [
          {
            q: "Are numbers compared as text?",
            a: "Not when Compare numbers numerically is on. Then 9 sorts before 10, and rows with a blank or non-numeric value stay at the end in both directions.",
          },
          {
            q: "In which order do filter and sort run?",
            a: "Filtering always happens first, then the remaining rows are sorted. Sort by can stay blank when you only need a filter.",
          },
        ],
      },
    },
    {
      slug: "csv-split-column",
      name: "Column Splitter",
      description: "Split one CSV column into clean numbered columns on the separator you choose.",
      category: "data",
      keywords: [
        "split column",
        "csv split",
        "separate column",
        "delimited column",
        "column splitter",
      ],
      defaults: {
        text: SPLIT_SAMPLE,
        operation: "split",
        splitColumn: "tags",
        splitOn: "|",
      },
      locked: { operation: "split" },
      copy: {
        example: "tags: logic|cryptography|ai → tags 1, tags 2, tags 3",
        howTo: [
          "Paste the CSV and name the column to split",
          "Enter the exact text that separates the parts",
          "Copy the CSV; the source column becomes numbered columns",
        ],
        faq: [
          {
            q: "How many new columns are made?",
            a: "The widest cell decides. Every row is padded with blanks to that width, so the output keeps a rectangular shape.",
          },
          {
            q: "What if a cell does not contain the separator?",
            a: "It lands in the first numbered column and the remaining parts stay blank. The original column is replaced rather than copied.",
          },
        ],
      },
    },
    {
      slug: "csv-studio",
      name: "CSV Studio",
      description:
        "Profile, chart, dedupe, merge, fill, sort or split CSV rows in one local workbench.",
      category: "data",
      keywords: ["csv studio", "csv editor", "csv toolkit", "csv workbench", "csv data"],
      defaults: { text: STUDIO_SAMPLE, operation: "analyze" },
      copy: {
        example: "One table → a column profile, a chart, a deduplicated copy or a cleaned split",
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "Pick an operation; only its options appear",
          "Copy the CSV answer or read the chart and summary",
        ],
        faq: [
          {
            q: "Where does my CSV go?",
            a: "Nowhere. Parsing, profiling, charting and every transform run in this tab, and refresh clears the rows.",
          },
          {
            q: "Can I switch operations on the same table?",
            a: "Yes. The rows stay in the pane while you move between profile, chart, duplicates, merge, missing, sort and split, so each view sees the same input.",
          },
        ],
      },
    },
  ],
})

export const EXPECTED_PRESET_SLUGS = [
  "csv-analyzer",
  "csv-chart",
  "csv-duplicates",
  "csv-merge-columns",
  "csv-missing",
  "csv-sort-filter",
  "csv-split-column",
  "csv-studio",
] as const
