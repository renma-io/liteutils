/**
 * The playground document builder. The preview always runs in a sandboxed
 * iframe with an opaque origin; when the visitor supplies JavaScript the
 * sandbox gains `allow-scripts`, but the page CSP still forbids `eval` and
 * `new Function` and the iframe cannot reach this app's DOM or storage.
 */

export type PlaygroundFocus = "css" | "html" | "js"

export interface PreviewDocument {
  readonly document: string
  readonly allowScripts: boolean
}

const escapeClosingScript = (code: string): string => code.replaceAll("</script", "<\\/script")

const scriptedDocument = (html: string, css: string, js: string): string => {
  const code = escapeClosingScript(js)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>
</head>
<body>
${html}
<pre id="__liteutils_console" aria-live="polite" style="position:fixed;left:0;right:0;bottom:0;max-height:38%;overflow:auto;margin:0;padding:8px 10px;background:#111;color:#f4f0e8;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;z-index:2147483647"></pre>
<script>
(() => {
  const output = document.getElementById("__liteutils_console");
  const lines = [];
  const format = (value) => {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return String(value); }
  };
  const write = (level, values) => {
    lines.push(level + ": " + values.map(format).join(" "));
    if (output !== null) output.textContent = lines.slice(-200).join("\\n");
  };
  for (const level of ["log", "info", "warn", "error"]) {
    const original = console[level].bind(console);
    console[level] = (...values) => { write(level, values); original(...values); };
  }
  window.addEventListener("error", (event) => write("error", [event.message]));
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    write("error", [reason && reason.message ? reason.message : String(reason)]);
  });
  (async () => {
    try {
${code
  .split("\n")
  .map((line) => `      ${line}`)
  .join("\n")}
    } catch (error) {
      write("error", [error && error.name ? error.name + ": " + error.message : String(error)]);
    }
  })();
})();
</script>
</body>
</html>`
}

const staticDocument = (html: string, css: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>
</head>
<body>
${html}
</body>
</html>`

export const buildPreview = (input: {
  readonly focus: PlaygroundFocus
  readonly html: string
  readonly css: string
  readonly js: string
}): PreviewDocument => {
  const css = input.css
  const html = input.html
  const js = input.focus === "css" ? "" : input.js
  if (js.trim().length === 0) {
    return { document: staticDocument(html, css), allowScripts: false }
  }
  return { document: scriptedDocument(html, css, js), allowScripts: true }
}
