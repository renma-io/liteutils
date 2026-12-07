import { F, defineMeta } from "@liteutils/toolkit"

const MODE_OPTIONS = [
  ["query", "Build a query string"],
  ["parse", "Parse"],
  ["clean", "Clean a URL"],
  ["utm", "Build a UTM link"],
] as const

const PARSE_VIEW_OPTIONS = [
  ["url", "Full URL"],
  ["query", "Query string"],
] as const

const CLEAN_VIEW_OPTIONS = [
  ["tracking", "All tracking parameters"],
  ["utm", "UTM parameters only"],
] as const

const QUERY_ACTION_OPTIONS = [
  ["replace", "Replace the existing query"],
  ["append", "Append to the existing query"],
] as const

/**
 * One compute implementation serves the six inventory URL utilities. The
 * presets lock `mode`; the two parse pages split on `parseView`, and the two
 * cleaner pages split on `cleanView`. Everything is pure string and URL
 * parsing or building: no fetch, request, DNS lookup or redirect is made.
 */
export const meta = defineMeta({
  id: "url-tools",
  kind: "compute",
  layout: "form",
  icon: "link",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    mode: F.choice("Mode", "parse", MODE_OPTIONS),
    parseView: F.choice("Parse as", "url", PARSE_VIEW_OPTIONS, {
      visibleWhen: { field: "mode", is: ["parse"] },
      hint: "A full URL exposes its scheme, host, path and fragment. A query string exposes its decoded parameters.",
    }),
    cleanView: F.choice("Remove", "tracking", CLEAN_VIEW_OPTIONS, {
      visibleWhen: { field: "mode", is: ["clean"] },
      hint: "URL Cleaner removes click and campaign tracking; UTM Cleaner removes only utm_* fields.",
    }),
    input: F.text("URL or query string", "https://example.com/search?q=caf%C3%A9&tag=one&tag=two#results", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "https://example.com/page?q=one&q=two#top",
      hint: "Paste an absolute URL or a query string. Everything stays in this tab.",
    }),
    params: F.text("Parameters", "q=hello world\npage=2", {
      multiline: true,
      mono: true,
      placeholder: "q=hello world\npage=2",
      visibleWhen: { field: "mode", is: ["query"] },
      hint: "One key=value pair per line. Duplicate keys are kept; values are encoded automatically.",
    }),
    queryAction: F.choice("Existing query", "replace", QUERY_ACTION_OPTIONS, {
      visibleWhen: { field: "mode", is: ["query"] },
      hint: "Replace drops the input URL's current query. Append keeps its order and repeated keys.",
    }),
    spaceAsPlus: F.toggle("Spaces as +", false, {
      visibleWhen: { field: "mode", is: ["query", "utm"] },
      hint: "Form-style encoders use + for spaces. Leave it off for %20 in paths and modern URLs.",
    }),
    plusAsSpace: F.toggle("Decode + as space", true, {
      visibleWhen: { field: "parseView", is: ["query"] },
      hint: "Query strings from forms use + for spaces. Turn this off when plus is a literal character.",
    }),
    sortParams: F.toggle("Sort parameters", false, {
      visibleWhen: { field: "mode", is: ["query", "clean"] },
      hint: "Sorts by decoded key and keeps repeated keys in their original order.",
    }),
    removeEmpty: F.toggle("Remove empty parameters", false, {
      visibleWhen: { field: "mode", is: ["clean"] },
      hint: "Drops parameters such as ref= with no value. Off by default so a deliberate empty value survives.",
    }),
    removeFragment: F.toggle("Remove fragment", false, {
      visibleWhen: { field: "mode", is: ["clean"] },
      hint: "Drops everything from # onwards. The fragment is kept by default.",
    }),
    utmSource: F.text("Campaign source", "newsletter", {
      placeholder: "newsletter",
      visibleWhen: { field: "mode", is: ["utm"] },
      hint: "Required. The referrer, such as newsletter, google or a publication name.",
    }),
    utmMedium: F.text("Campaign medium", "email", {
      placeholder: "email",
      visibleWhen: { field: "mode", is: ["utm"] },
      hint: "Required. The channel, such as email, cpc, social or referral.",
    }),
    utmCampaign: F.text("Campaign name", "launch-2026", {
      placeholder: "launch-2026",
      visibleWhen: { field: "mode", is: ["utm"] },
      hint: "Required. The campaign or promotion name shared by every link in the set.",
    }),
    utmTerm: F.text("Campaign term", "", {
      placeholder: "running shoes",
      visibleWhen: { field: "mode", is: ["utm"] },
      hint: "Optional. The paid keyword or audience term.",
    }),
    utmContent: F.text("Campaign content", "", {
      placeholder: "hero-link",
      visibleWhen: { field: "mode", is: ["utm"] },
      hint: "Optional. Distinguishes two links inside the same campaign.",
    }),
  },
  presets: [
    {
      slug: "query-string-builder",
      name: "Query String Builder",
      description:
        "Build a query string from key/value lines, with replace or append, sorting and percent-encoding.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "query string builder",
        "url parameters",
        "build query",
        "append query",
        "url query generator",
      ],
      defaults: {
        mode: "query",
        input: "https://example.com/search?old=1#top",
        params: "q=hello world\npage=2\npage=3",
        queryAction: "replace",
        spaceAsPlus: false,
        sortParams: false,
      },
      locked: { mode: "query" },
      copy: {
        example: "q=hello world + page=2 → ?q=hello%20world&page=2",
        howTo: [
          "Paste the URL or query string that the parameters belong to",
          "Type one key=value pair per line and choose replace or append",
          "Copy the built URL, or read the query table first",
        ],
        faq: [
          {
            q: "Are values encoded automatically?",
            a: "Yes. Type the decoded value, including spaces and accents, and the builder percent-encodes it. A literal percent sign becomes %25, so do not paste an already encoded value.",
          },
          {
            q: "What happens to repeated keys?",
            a: "Each line is one parameter, so repeating a key is allowed and the order is kept. Append preserves the input URL's existing parameters before the new lines.",
          },
          {
            q: "Does the builder call the URL?",
            a: "No. It never requests, redirects or resolves the address. It only assembles the text and leaves the path, existing query and fragment as they were, except for the query change you chose.",
          },
        ],
      },
    },
    {
      slug: "query-string-parser",
      name: "Query String Parser",
      description:
        "Parse a query string or full URL into decoded keys and values, preserving repeated parameters.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "query string parser",
        "url parameters",
        "parse query",
        "decode query",
        "query param decoder",
      ],
      defaults: {
        mode: "parse",
        parseView: "query",
        input: "?q=caf%C3%A9&tag=one&tag=two&empty=#results",
        plusAsSpace: true,
      },
      locked: { mode: "parse", parseView: "query" },
      copy: {
        example: "?q=caf%C3%A9&tag=one&tag=two → q café, tag one, tag two",
        howTo: [
          "Paste a query string or a full URL",
          "Choose whether + means a space",
          "Read the decoded key/value table and copy the decoded query",
        ],
        faq: [
          {
            q: "Why do repeated keys stay separate?",
            a: "A plain object cannot hold two values for the same key. This parser keeps every pair in order and shows one row per occurrence, so tag=one&tag=two is not silently collapsed.",
          },
          {
            q: "How are malformed escapes handled?",
            a: "A broken escape such as %E0%A4%A is kept literally and marked with a warning instead of crashing the page. The other parameters still decode normally.",
          },
          {
            q: "Is the fragment part of the query?",
            a: "No. If you paste a full URL, parsing stops at # and the fragment is ignored here. The URL Parser page shows the fragment separately.",
          },
        ],
      },
    },
    {
      slug: "url-cleaner",
      name: "URL Cleaner",
      description:
        "Remove tracking parameters such as UTM tags, gclid and fbclid while keeping the path, other parameters and fragment.",
      category: "developer",
      alsoIn: ["security", "social"],
      keywords: [
        "url cleaner",
        "remove tracking",
        "strip utm",
        "remove fbclid",
        "clean link",
      ],
      defaults: {
        mode: "clean",
        cleanView: "tracking",
        input:
          "https://example.com/article?utm_source=news&utm_medium=email&fbclid=abc&id=42&tag=a&tag=b#comments",
        sortParams: false,
        removeEmpty: false,
        removeFragment: false,
      },
      locked: { mode: "clean", cleanView: "tracking" },
      copy: {
        example: "…?utm_source=news&fbclid=abc&id=42#comments → …?id=42#comments",
        howTo: [
          "Paste a link with tracking parameters",
          "Choose whether empty parameters and the fragment should also go",
          "Copy the cleaned URL and the list of removed parameters",
        ],
        faq: [
          {
            q: "Which parameters are removed?",
            a: "Every utm_* field plus common click identifiers: gclid, gclsrc, dclid, fbclid, msclkid, twclid, ttclid, igshid, yclid, mc_cid, mc_eid, _ga and _gl. Ordinary parameters such as id, page and ref are kept.",
          },
          {
            q: "Are repeated parameters preserved?",
            a: "Yes. The cleaner edits the query in place and leaves every kept pair, its order and its original percent-encoding untouched. Sorting is optional.",
          },
          {
            q: "Does it open or check the link?",
            a: "No. The address is parsed as text with the browser's URL parser and never requested. Nothing about the destination is fetched, so a cleaned URL can still be broken or malicious.",
          },
        ],
      },
    },
    {
      slug: "url-parser",
      name: "URL Parser",
      description:
        "Break an absolute URL into its scheme, host, port, path, query parameters and fragment without a network call.",
      category: "developer",
      alsoIn: [],
      keywords: ["url parser", "parse url", "url components", "query parameters", "url breakdown"],
      defaults: {
        mode: "parse",
        parseView: "url",
        input: "https://example.com:8443/caf%C3%A9?q=one+two&tag=a&tag=b#top",
      },
      locked: { mode: "parse", parseView: "url" },
      copy: {
        example: "https://example.com:8443/caf%C3%A9?q=one+two#top → scheme https, port 8443, q one two",
        howTo: [
          "Paste an absolute URL with a scheme such as https://",
          "Read the scheme, host, port, path, query and fragment rows",
          "Copy the normalized URL or the decoded query table",
        ],
        faq: [
          {
            q: "Why is a relative URL rejected?",
            a: "A relative link has no scheme or host to report, and guessing a base would hide the ambiguity. This page returns a notice instead. Use Query String Parser for a bare ?key=value string.",
          },
          {
            q: "Does the parser normalize Unicode?",
            a: "It uses the browser's URL parser, so international host names become punycode and path or query characters are percent-encoded in the normalized URL. The decoded query table shows the original characters.",
          },
          {
            q: "What does it do with credentials?",
            a: "A username and password in the URL are shown separately and are never sent anywhere. Avoid sharing links that contain real credentials, because the URL itself still carries them.",
          },
        ],
      },
    },
    {
      slug: "utm-builder",
      name: "UTM Link Builder",
      description:
        "Add a complete UTM campaign to any URL, replacing old UTM tags and keeping other parameters and the fragment.",
      category: "developer",
      alsoIn: ["business", "social"],
      keywords: ["utm builder", "utm link", "campaign url", "tracking link", "utm parameters"],
      defaults: {
        mode: "utm",
        input: "https://example.com/launch?ref=home&utm_source=old#top",
        utmSource: "newsletter",
        utmMedium: "email",
        utmCampaign: "launch-2026",
        utmTerm: "",
        utmContent: "",
        spaceAsPlus: false,
      },
      locked: { mode: "utm" },
      copy: {
        example: "newsletter + email + launch-2026 → utm_source=newsletter&utm_medium=email&utm_campaign=launch-2026",
        howTo: [
          "Paste the destination URL",
          "Fill in source, medium and campaign; term and content are optional",
          "Copy the tagged link and send it to the campaign",
        ],
        faq: [
          {
            q: "Which fields are required?",
            a: "Source, medium and campaign. Term and content are added only when they have a value, so the link stays shorter when they are not needed.",
          },
          {
            q: "What happens to old UTM tags?",
            a: "Every existing utm_* parameter is replaced with the new set, so a link cannot carry two campaign names. Other parameters, their order and repeated keys are kept, and the fragment stays at the end.",
          },
          {
            q: "Is the link tested?",
            a: "No. The builder only assembles the URL. It does not check that the destination exists or that the analytics platform accepts the campaign values.",
          },
        ],
      },
    },
    {
      slug: "utm-cleaner",
      name: "UTM Cleaner",
      description:
        "Strip utm_source, utm_medium and every other UTM parameter from a link, leaving all other parameters intact.",
      category: "developer",
      alsoIn: [],
      keywords: ["utm cleaner", "remove utm", "strip campaign tags", "clean utm link", "untag url"],
      defaults: {
        mode: "clean",
        cleanView: "utm",
        input: "https://example.com/launch?utm_source=newsletter&utm_medium=email&id=42&id=43#top",
        sortParams: false,
        removeEmpty: false,
        removeFragment: false,
      },
      locked: { mode: "clean", cleanView: "utm" },
      copy: {
        example: "…?utm_source=newsletter&utm_medium=email&id=42 → …?id=42",
        howTo: [
          "Paste a UTM-tagged link",
          "Leave the UTM-only filter in place",
          "Copy the untagged URL; id, page and every other parameter stay",
        ],
        faq: [
          {
            q: "How is this different from URL Cleaner?",
            a: "UTM Cleaner removes only names beginning with utm_. Click identifiers such as fbclid or gclid stay put. URL Cleaner removes those too.",
          },
          {
            q: "Are other parameters changed?",
            a: "No. Kept parameters keep their order and original encoding, including repeated keys. Only the fragment is optional, and it is preserved by default.",
          },
          {
            q: "Is the link fetched?",
            a: "No. The tag removal is a local text edit after the browser validates the absolute URL. Nothing is uploaded, requested or resolved.",
          },
        ],
      },
    },
  ],
})
