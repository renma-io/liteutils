import {
  checkboxField,
  numberField,
  options,
  selectField,
  textField,
  textareaField,
} from "./_helpers.mjs"

export default {
  "zip-create": {
    fields: [
      textField("archiveName", "Archive name", "archive.zip", {
        hint: "A .zip extension is added when you leave it off.",
      }),
      selectField(
        "level",
        "Compression",
        "6",
        options(["1", "Fastest"], ["6", "Balanced"], ["9", "Smallest"]),
        { hint: "Deflate level. Balanced is a good default for mixed files." },
      ),
    ],
    exampleInput: { archiveName: "desk-bundle.zip", level: "6" },
  },
  "zip-tool": {
    fields: [
      textareaField("entries", "Entries to extract", "", {
        hint: "Leave blank for every entry. Paste the [x] lines from the receipt, one entry per line.",
        placeholder: "notes/readme.txt\ndata/people.csv",
      }),
    ],
    exampleInput: {
      entries: "[x] notes/readme.txt\n[x] notes/recipe.txt\n[ ] data/people.csv",
    },
  },
  "batch-rename": {
    fields: [
      textField("pattern", "Name pattern", "{name}-{index}.{ext}", {
        hint: "Use {name}, {index}, and {ext}. The index is padded to the width below.",
      }),
      numberField("start", "Start index", 1, { min: 1, step: 1 }),
      numberField("padding", "Index width", 3, { min: 1, max: 8, step: 1 }),
      textField("archiveName", "Archive name", "renamed.zip", {
        hint: "A .zip extension is added when you leave it off.",
      }),
    ],
    exampleInput: {
      pattern: "trip-{index}.{ext}",
      start: "1",
      padding: "3",
      archiveName: "trip-photos.zip",
    },
  },
  "duplicate-files": {
    fields: [
      selectField(
        "algorithm",
        "Hash",
        "SHA-256",
        options(["SHA-256", "SHA-256"], ["SHA-512", "SHA-512"], ["SHA-1", "SHA-1"]),
        { hint: "Content hash only. File names are never compared." },
      ),
    ],
    exampleInput: { algorithm: "SHA-256" },
  },
  "file-compare": {
    fields: [],
    exampleInput: {},
  },
  "file-inspector": {
    fields: [],
    exampleInput: {},
  },
  "file-type-detector": {
    fields: [],
    exampleInput: {},
  },
  "zip-browser": {
    fields: [
      numberField("maxEntries", "Entries to show", 200, {
        min: 10,
        max: 2000,
        step: 10,
        hint: "Stops very large archives from flooding the receipt.",
      }),
    ],
    exampleInput: { maxEntries: "200" },
  },
  "folder-inspector": {
    fields: [
      selectField(
        "sortBy",
        "Sort table by",
        "count",
        options(["count", "Files"], ["size", "Size"], ["name", "Extension"]),
      ),
    ],
    exampleInput: { sortBy: "count" },
  },
  "file-hash": {
    fields: [
      selectField(
        "algorithm",
        "Algorithm",
        "SHA-256",
        options(
          ["SHA-1", "SHA-1"],
          ["SHA-256", "SHA-256"],
          ["SHA-384", "SHA-384"],
          ["SHA-512", "SHA-512"],
        ),
      ),
      checkboxField("uppercase", "Uppercase hex", false),
    ],
    exampleInput: { algorithm: "SHA-256", uppercase: "false" },
  },
  "hex-viewer": {
    fields: [
      textField("search", "Search", "", {
        hint: "Plain text or hex bytes such as 89 50 4E 47. Scans the first 4 KB.",
        placeholder: "PNG",
      }),
      numberField("bytes", "Bytes to show", 256, {
        min: 16,
        max: 4096,
        step: 16,
        hint: "The dump never reads past the first 4 KB of the file.",
      }),
    ],
    exampleInput: { search: "PK", bytes: "256" },
  },
  "batch-images": {
    sample: "image",
    fields: [
      textField("archiveName", "Archive name", "batch-images.zip", {
        hint: "A .zip extension is added when you leave it off.",
      }),
      selectField(
        "format",
        "Output format",
        "webp",
        options(["webp", "WebP"], ["jpeg", "JPEG"], ["png", "PNG"]),
      ),
      numberField("maxWidth", "Maximum width", 1600, {
        min: 16,
        max: 10000,
        step: 16,
        unit: "px",
        hint: "Images are scaled down to fit. Smaller images are not enlarged.",
      }),
      numberField("quality", "Quality", 80, {
        min: 1,
        max: 100,
        step: 1,
        unit: "%",
        hint: "Used by WebP and JPEG. PNG stays lossless.",
      }),
    ],
    exampleInput: {
      archiveName: "snapshots-webp.zip",
      format: "webp",
      maxWidth: "1280",
      quality: "80",
    },
  },
}
