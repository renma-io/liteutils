import { F, defineMeta } from "@liteutils/toolkit"

const CSS_HTML = `<main class="card">
  <p class="eyebrow">Local playground</p>
  <h1>Style this card</h1>
  <p>Change the colours, spacing and radius in the CSS pane.</p>
</main>`

const CSS_STYLE = `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #f4f0e8;
  font-family: system-ui, sans-serif;
}
.card {
  width: min(420px, 86vw);
  padding: 28px;
  border-radius: 20px;
  background: linear-gradient(135deg, #1d2b53, #3d5a80);
  color: #f4f0e8;
  box-shadow: 0 18px 44px rgb(29 43 83 / 24%);
}
.eyebrow {
  margin: 0 0 8px;
  font-size: 11px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  opacity: 0.72;
}
h1 { margin: 0 0 10px; font-size: 30px; line-height: 1.1; }
p { margin: 0; line-height: 1.55; }`

const HTML_MARKUP = `<main class="demo">
  <h1>Counter</h1>
  <p>Press the button. Nothing leaves this preview.</p>
  <button id="bump" type="button">Count: <span id="count">0</span></button>
</main>`

const HTML_STYLE = `body {
  margin: 0;
  padding: 32px;
  font-family: system-ui, sans-serif;
  background: #f4f0e8;
  color: #211d17;
}
.demo { max-width: 420px; }
h1 { margin: 0 0 8px; }
button {
  margin-top: 16px;
  padding: 10px 16px;
  border: 0;
  border-radius: 10px;
  background: #1d2b53;
  color: #f4f0e8;
  font: inherit;
  cursor: pointer;
}`

const HTML_SCRIPT = `const output = document.getElementById("count");
let count = 0;
document.getElementById("bump").addEventListener("click", () => {
  count += 1;
  output.textContent = String(count);
  console.log("Count is now", count);
});`

const JS_MARKUP = `<main id="app">
  <h1>Console playground</h1>
  <p>Write JavaScript and watch the console line at the bottom.</p>
</main>`

const JS_STYLE = `body {
  margin: 0;
  padding: 32px;
  font-family: system-ui, sans-serif;
  background: #f4f0e8;
  color: #211d17;
}`

const JS_SCRIPT = `console.log("Hello from the offline playground");
console.log({ local: true, network: false });`

/**
 * The three playground presets share one generated document. CSS work runs
 * without scripts; an HTML or JavaScript preset with code adds only
 * `sandbox="allow-scripts"`. The page CSP is unchanged, so `eval` and
 * `new Function` stay blocked inside the preview.
 */
export const meta = defineMeta({
  id: "code-playground",
  kind: "compute",
  layout: "form",
  icon: "code",
  output: "html",
  fields: {
    focus: F.choice("Playground", "html", [
      ["css", "CSS"],
      ["html", "HTML / CSS / JS"],
      ["js", "JavaScript"],
    ]),
    html: F.text("HTML", HTML_MARKUP, {
      multiline: true,
      mono: true,
      group: "Preview",
      hint: "Markup for the sandboxed preview. It cannot reach this app's page.",
    }),
    css: F.text("CSS", HTML_STYLE, {
      multiline: true,
      mono: true,
      group: "Preview",
      hint: "Styles for the preview document.",
    }),
    js: F.text("JavaScript", HTML_SCRIPT, {
      multiline: true,
      mono: true,
      group: "Preview",
      visibleWhen: { field: "focus", is: ["html", "js"] },
      hint: "Inline script only. eval and new Function are blocked by the page policy; errors appear in the console line.",
    }),
  },
  presets: [
    {
      slug: "css-playground",
      name: "CSS Playground",
      description:
        "Edit HTML and CSS together and see the styled page update in a sandboxed local preview.",
      category: "developer",
      alsoIn: ["design"],
      keywords: ["css playground", "css editor", "html css preview", "try css online", "live css"],
      defaults: { focus: "css", html: CSS_HTML, css: CSS_STYLE, js: "" },
      locked: { focus: "css" },
      copy: {
        example: ".card { border-radius: 20px } → the preview updates on every keystroke",
        howTo: [
          "Edit the HTML and CSS panes",
          "Watch the sandboxed preview update without a run button",
          "Copy the markup or download the finished page",
        ],
        faq: [
          {
            q: "Does the preview run JavaScript?",
            a: "No. The CSS playground keeps the script-free sandbox; the JavaScript pane is hidden. Open the HTML / CSS / JS playground when you need behaviour.",
          },
          {
            q: "Can the preview read this page?",
            a: "No. It is an iframe with an opaque origin and no same-origin access, so it cannot read the app, your files or storage. It can still render markup and styles you type.",
          },
          {
            q: "Why did external images not load?",
            a: "The page policy allows same-origin, data and blob images only. Data URLs and inline SVG work; third-party URLs are blocked on purpose.",
          },
        ],
      },
    },
    {
      slug: "html-playground",
      name: "HTML / CSS / JS Playground",
      description:
        "Build a small page with HTML, CSS and JavaScript and run it in a sandboxed local preview.",
      category: "developer",
      keywords: [
        "html playground",
        "html editor",
        "css js playground",
        "frontend sandbox",
        "live html preview",
      ],
      defaults: { focus: "html", html: HTML_MARKUP, css: HTML_STYLE, js: HTML_SCRIPT },
      locked: { focus: "html" },
      copy: {
        example: "A button and a click handler → a working counter inside the preview",
        howTo: [
          "Write the markup, styles and script",
          "Press the controls in the preview and read the console line",
          "Copy the document or download it as an HTML file",
        ],
        faq: [
          {
            q: "Is this a full browser?",
            a: "It is a current browser tab with the page policy applied. DOM, CSS, canvas and Web APIs that need no network work; eval, new Function and third-party requests do not.",
          },
          {
            q: "Why is my eval call failing?",
            a: "The app's Content-Security-Policy deliberately omits unsafe-eval. Write the code directly in the pane instead of building it with eval or new Function.",
          },
          {
            q: "Can I use a library from a CDN?",
            a: "No. Third-party origins are blocked at runtime. Paste or bundle the code you need, or keep the demo dependency-free.",
          },
        ],
      },
    },
    {
      slug: "javascript-playground",
      name: "JavaScript Playground",
      description:
        "Run JavaScript against a small DOM and read console output in a sandboxed local preview.",
      category: "developer",
      keywords: [
        "javascript playground",
        "js console",
        "run javascript online",
        "js sandbox",
        "console log",
      ],
      defaults: { focus: "js", html: JS_MARKUP, css: JS_STYLE, js: JS_SCRIPT },
      locked: { focus: "js" },
      copy: {
        example: 'console.log({ local: true }) → "log: { local: true }" in the console line',
        howTo: [
          "Write the script, with optional HTML and CSS around it",
          "Read console output and errors in the dark line at the bottom",
          "Copy the script or download the full page",
        ],
        faq: [
          {
            q: "Where do console.log calls go?",
            a: "They are mirrored into the console line at the bottom of the preview, and the browser console still receives them. The last 200 lines stay visible.",
          },
          {
            q: "Can I use top-level await?",
            a: "Yes. The script runs inside an async wrapper, so await works at the top level as it does in a module.",
          },
          {
            q: "Why is setTimeout with a string blocked?",
            a: "A string timeout is eval in disguise. Pass a function instead; the policy allows the function form and blocks the string form.",
          },
        ],
      },
    },
  ],
})
