import {
  checkboxField,
  options,
  selectField,
  textareaField,
  textField,
} from "./_helpers.mjs"

const BEFORE_DIFF = [
  "const total = price * quantity;",
  "if (total > 100) {",
  '  console.log("Large order");',
  "}",
  "return total;",
].join("\n")

const AFTER_DIFF = [
  "const total = price * quantity;",
  "if (total > 100) {",
  "  console.log(`Large order: ${total}`);",
  "}",
  "return total;",
].join("\n")

const SQL_EXAMPLE = [
  "select u.id, u.name, count(o.id) as orders",
  "from users u",
  "left join orders o on o.user_id=u.id",
  "where u.active=true and u.created_at >= '2024-01-01'",
  "group by u.id, u.name",
  "order by orders desc",
  "limit 10;",
].join("\n")

export default {
  "json-format": {
    fields: [
      selectField(
        "indent",
        "Indentation",
        "2",
        options(["2", "2 spaces"], ["4", "4 spaces"], ["tab", "Tab"]),
      ),
      checkboxField("minify", "Minify", false),
    ],
    exampleInput: {
      indent: "2",
      minify: "false",
      text: '{"name":"Liteutils","tools":12,"local":true,"drawers":["code","data"]}',
    },
    featured: true,
  },
  "json-to-csv": {
    fields: [
      selectField(
        "delimiter",
        "CSV delimiter",
        ",",
        options([",", "Comma"], [";", "Semicolon"], ["tab", "Tab"]),
      ),
    ],
    exampleInput: {
      delimiter: ",",
      text: JSON.stringify([
        { name: "Ada Lovelace", age: 36, tags: ["math", "writing"], address: { city: "London" } },
        { name: "Grace Hopper", age: 85, tags: ["compilers"], address: { city: "New York" } },
      ]),
    },
  },
  "csv-to-json": {
    fields: [
      selectField(
        "delimiter",
        "CSV delimiter",
        ",",
        options([",", "Comma"], [";", "Semicolon"], ["tab", "Tab"]),
      ),
      checkboxField("inferTypes", "Infer numbers and booleans", false),
    ],
    exampleInput: {
      delimiter: ",",
      inferTypes: "true",
      text: [
        "name,age,active,note",
        'Ada,36,true,"Wrote the first program."',
        'Grace,85,false,"COBOL, compilers, and ships."',
      ].join("\n"),
    },
  },
  "csv-cleaner": {
    fields: [
      selectField(
        "delimiter",
        "CSV delimiter",
        ",",
        options([",", "Comma"], [";", "Semicolon"], ["tab", "Tab"]),
      ),
      checkboxField("trim", "Trim whitespace", true),
      checkboxField("dropEmpty", "Drop empty rows", true),
      checkboxField("dedupe", "Dedupe rows", true),
      textField("rename", "Rename columns", "", {
        hint: "Comma-separated new headers, in order. Leave blank to keep the originals.",
      }),
      textField("splitColumns", "Columns to split", "", {
        hint: "Comma-separated header names.",
      }),
      textField("splitDelimiter", "Split on", "|", {
        hint: "The delimiter inside the selected columns.",
      }),
    ],
    exampleInput: {
      delimiter: ",",
      trim: "true",
      dropEmpty: "true",
      dedupe: "true",
      rename: "person,role,city,tags",
      splitColumns: "tags",
      splitDelimiter: "|",
      text: [
        " name , role , city , tags ",
        " Ada Lovelace , Engineer , London , math|writing ",
        " Ada Lovelace , Engineer , London , math|writing ",
        " Grace Hopper , Admiral , New York , compilers ",
      ].join("\n"),
    },
  },
  "regex-tester": {
    fields: [
      textField("pattern", "Pattern", "\\d{4}", {
        hint: "JavaScript regular expression source, without the surrounding slashes.",
      }),
      textField("flags", "Flags", "g", {
        hint: "i, m, s, u, y, or g. Matching always finds every result.",
      }),
      textField("replacement", "Replace with", "[$&]", {
        hint: "Optional. Use $1 for a capture group and $& for the whole match.",
      }),
    ],
    exampleInput: {
      pattern: "\\d{4}",
      flags: "g",
      replacement: "[$&]",
      text: "Built in 2024, shipped in 2026. The 2025 draft stayed local.",
    },
  },
  "text-diff": {
    inputMode: "none",
    fields: [
      textareaField("before", "Original", BEFORE_DIFF, { hint: "The version to compare from." }),
      textareaField("after", "Revised", AFTER_DIFF, { hint: "The version to compare against." }),
      checkboxField("ignoreWhitespace", "Ignore whitespace", false, {
        hint: "Trim lines and collapse repeated spaces before comparing.",
      }),
    ],
    exampleInput: {
      before: BEFORE_DIFF,
      after: AFTER_DIFF,
      ignoreWhitespace: "false",
    },
  },
  "hash-generate": {
    inputMode: "files+text",
    sample: "text",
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
      selectField(
        "source",
        "Hash input",
        "text",
        options(["text", "Text in the editor"], ["file", "Staged file"]),
      ),
      textField("secret", "HMAC secret (optional)", "", {
        hint: "Leave blank for a plain digest. A secret switches to HMAC.",
      }),
    ],
    exampleInput: {
      algorithm: "SHA-256",
      source: "text",
      secret: "",
      text: "hello",
    },
  },
  "jwt-decoder": {
    fields: [
      textField("secret", "HMAC secret (optional)", "", {
        hint: "Verifies HS256, HS384, or HS512 when supplied.",
      }),
    ],
    exampleInput: {
      secret: "liteutils-demo",
      text: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImFkbWluIjp0cnVlLCJpYXQiOjE3MzU2ODk2MDAsImV4cCI6MTc2NzIyNTYwMH0.uNqfhSOGUADCLg53k1iOwMkIVJqk0Xpw1XYpbbQntYE",
    },
  },
  base64: {
    fields: [
      selectField("mode", "Mode", "encode", options(["encode", "Encode"], ["decode", "Decode"])),
      checkboxField("urlSafe", "URL-safe alphabet", false, {
        hint: "Uses - and _ instead of + and /, without padding.",
      }),
      checkboxField("dataUrl", "Data URL", false, {
        hint: "Prefixes encoded text with data:text/plain;charset=utf-8;base64,",
      }),
    ],
    exampleInput: {
      mode: "encode",
      urlSafe: "false",
      dataUrl: "false",
      text: "hello",
    },
  },
  "url-encoder": {
    fields: [
      selectField(
        "mode",
        "Scope",
        "component",
        options(["component", "Component or value"], ["full", "Whole URL"]),
      ),
      checkboxField("spaceAsPlus", "Spaces as +", false, {
        hint: "Form-style encoding. Use this for query values, not paths.",
      }),
    ],
    exampleInput: {
      mode: "component",
      spaceAsPlus: "false",
      text: "a b&c",
    },
  },
  "url-decoder": {
    fields: [
      selectField(
        "mode",
        "Scope",
        "component",
        options(["component", "Component or value"], ["full", "Whole URL"]),
      ),
      checkboxField("plusAsSpace", "Treat + as space", true, {
        hint: "Query strings use + for spaces; path segments usually do not.",
      }),
    ],
    exampleInput: {
      mode: "component",
      plusAsSpace: "true",
      text: "a%20b%2Bc",
    },
  },
  "sql-formatter": {
    exampleInput: {
      text: SQL_EXAMPLE,
    },
  },
}
