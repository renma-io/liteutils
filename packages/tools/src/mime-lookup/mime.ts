/** Common file extensions and their media types. Descriptions are our own. */

export interface MimeEntry {
  readonly ext: string
  readonly mime: string
  readonly description: string
  readonly type: string
}

const TEXT = "Text"
const IMAGE = "Image"
const AUDIO = "Audio"
const VIDEO = "Video"
const ARCHIVE = "Archive"
const FONT = "Font"
const DOCUMENT = "Document"
const APPLICATION = "Application"

export const MIME_ENTRIES: ReadonlyArray<MimeEntry> = [
  { ext: "png", mime: "image/png", description: "Portable Network Graphics image", type: IMAGE },
  { ext: "jpg", mime: "image/jpeg", description: "JPEG image", type: IMAGE },
  { ext: "jpeg", mime: "image/jpeg", description: "JPEG image", type: IMAGE },
  { ext: "gif", mime: "image/gif", description: "GIF image, often animated", type: IMAGE },
  { ext: "webp", mime: "image/webp", description: "WebP image", type: IMAGE },
  { ext: "avif", mime: "image/avif", description: "AVIF image", type: IMAGE },
  { ext: "svg", mime: "image/svg+xml", description: "Scalable Vector Graphics image", type: IMAGE },
  { ext: "ico", mime: "image/x-icon", description: "Windows icon image", type: IMAGE },
  { ext: "bmp", mime: "image/bmp", description: "Bitmap image", type: IMAGE },
  { ext: "tif", mime: "image/tiff", description: "TIFF image", type: IMAGE },
  { ext: "tiff", mime: "image/tiff", description: "TIFF image", type: IMAGE },
  {
    ext: "heic",
    mime: "image/heic",
    description: "High-efficiency image from Apple devices",
    type: IMAGE,
  },
  { ext: "pdf", mime: "application/pdf", description: "Portable Document Format", type: DOCUMENT },
  { ext: "txt", mime: "text/plain", description: "Plain text file", type: TEXT },
  { ext: "md", mime: "text/markdown", description: "Markdown document", type: TEXT },
  { ext: "csv", mime: "text/csv", description: "Comma-separated values table", type: TEXT },
  {
    ext: "tsv",
    mime: "text/tab-separated-values",
    description: "Tab-separated values table",
    type: TEXT,
  },
  { ext: "json", mime: "application/json", description: "JSON data", type: TEXT },
  {
    ext: "jsonl",
    mime: "application/x-ndjson",
    description: "Newline-delimited JSON records",
    type: TEXT,
  },
  { ext: "xml", mime: "application/xml", description: "XML document", type: TEXT },
  { ext: "yaml", mime: "application/yaml", description: "YAML document", type: TEXT },
  { ext: "yml", mime: "application/yaml", description: "YAML document", type: TEXT },
  { ext: "html", mime: "text/html", description: "HTML page", type: TEXT },
  { ext: "htm", mime: "text/html", description: "HTML page", type: TEXT },
  { ext: "css", mime: "text/css", description: "Cascading Style Sheets", type: TEXT },
  { ext: "js", mime: "text/javascript", description: "JavaScript module or script", type: TEXT },
  { ext: "mjs", mime: "text/javascript", description: "JavaScript module", type: TEXT },
  { ext: "cjs", mime: "text/javascript", description: "CommonJS JavaScript file", type: TEXT },
  { ext: "map", mime: "application/json", description: "Source map, stored as JSON", type: TEXT },
  {
    ext: "ts",
    mime: "text/plain",
    description: "TypeScript source, served as plain text",
    type: TEXT,
  },
  { ext: "jsx", mime: "text/plain", description: "React JSX source", type: TEXT },
  { ext: "tsx", mime: "text/plain", description: "TypeScript JSX source", type: TEXT },
  { ext: "sql", mime: "text/plain", description: "SQL source, served as plain text", type: TEXT },
  { ext: "sh", mime: "text/x-shellscript", description: "Shell script", type: TEXT },
  { ext: "py", mime: "text/x-python", description: "Python source", type: TEXT },
  { ext: "rb", mime: "text/x-ruby", description: "Ruby source", type: TEXT },
  { ext: "go", mime: "text/plain", description: "Go source", type: TEXT },
  { ext: "rs", mime: "text/plain", description: "Rust source", type: TEXT },
  { ext: "java", mime: "text/plain", description: "Java source", type: TEXT },
  { ext: "c", mime: "text/plain", description: "C source", type: TEXT },
  { ext: "h", mime: "text/plain", description: "C or C++ header", type: TEXT },
  { ext: "cpp", mime: "text/plain", description: "C++ source", type: TEXT },
  { ext: "hpp", mime: "text/plain", description: "C++ header", type: TEXT },
  { ext: "php", mime: "text/plain", description: "PHP source", type: TEXT },
  { ext: "tex", mime: "application/x-tex", description: "LaTeX source", type: TEXT },
  { ext: "rtf", mime: "application/rtf", description: "Rich Text Format document", type: DOCUMENT },
  { ext: "epub", mime: "application/epub+zip", description: "EPUB ebook", type: DOCUMENT },
  { ext: "zip", mime: "application/zip", description: "ZIP archive", type: ARCHIVE },
  { ext: "gz", mime: "application/gzip", description: "Gzip-compressed file", type: ARCHIVE },
  { ext: "tar", mime: "application/x-tar", description: "Tar archive", type: ARCHIVE },
  { ext: "7z", mime: "application/x-7z-compressed", description: "7-Zip archive", type: ARCHIVE },
  { ext: "rar", mime: "application/vnd.rar", description: "RAR archive", type: ARCHIVE },
  { ext: "bz2", mime: "application/x-bzip2", description: "Bzip2-compressed file", type: ARCHIVE },
  { ext: "xz", mime: "application/x-xz", description: "XZ-compressed file", type: ARCHIVE },
  { ext: "zst", mime: "application/zstd", description: "Zstandard-compressed file", type: ARCHIVE },
  { ext: "mp3", mime: "audio/mpeg", description: "MPEG audio", type: AUDIO },
  { ext: "wav", mime: "audio/wav", description: "Waveform audio", type: AUDIO },
  { ext: "ogg", mime: "audio/ogg", description: "Ogg audio", type: AUDIO },
  { ext: "oga", mime: "audio/ogg", description: "Ogg audio", type: AUDIO },
  { ext: "flac", mime: "audio/flac", description: "FLAC lossless audio", type: AUDIO },
  { ext: "aac", mime: "audio/aac", description: "AAC audio", type: AUDIO },
  { ext: "m4a", mime: "audio/mp4", description: "AAC audio in an MP4 container", type: AUDIO },
  { ext: "opus", mime: "audio/opus", description: "Opus audio", type: AUDIO },
  { ext: "mp4", mime: "video/mp4", description: "MPEG-4 video", type: VIDEO },
  { ext: "webm", mime: "video/webm", description: "WebM video", type: VIDEO },
  { ext: "mov", mime: "video/quicktime", description: "QuickTime video", type: VIDEO },
  { ext: "avi", mime: "video/x-msvideo", description: "AVI video", type: VIDEO },
  { ext: "mkv", mime: "video/x-matroska", description: "Matroska video", type: VIDEO },
  { ext: "ogv", mime: "video/ogg", description: "Ogg video", type: VIDEO },
  { ext: "m4v", mime: "video/x-m4v", description: "MPEG-4 video", type: VIDEO },
  { ext: "woff", mime: "font/woff", description: "Web Open Font Format", type: FONT },
  { ext: "woff2", mime: "font/woff2", description: "Web Open Font Format 2", type: FONT },
  { ext: "ttf", mime: "font/ttf", description: "TrueType font", type: FONT },
  { ext: "otf", mime: "font/otf", description: "OpenType font", type: FONT },
  {
    ext: "eot",
    mime: "application/vnd.ms-fontobject",
    description: "Embedded OpenType font",
    type: FONT,
  },
  { ext: "doc", mime: "application/msword", description: "Legacy Word document", type: DOCUMENT },
  {
    ext: "docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    description: "Word document",
    type: DOCUMENT,
  },
  {
    ext: "xls",
    mime: "application/vnd.ms-excel",
    description: "Legacy Excel workbook",
    type: DOCUMENT,
  },
  {
    ext: "xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    description: "Excel workbook",
    type: DOCUMENT,
  },
  {
    ext: "ppt",
    mime: "application/vnd.ms-powerpoint",
    description: "Legacy PowerPoint presentation",
    type: DOCUMENT,
  },
  {
    ext: "pptx",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    description: "PowerPoint presentation",
    type: DOCUMENT,
  },
  {
    ext: "odt",
    mime: "application/vnd.oasis.opendocument.text",
    description: "OpenDocument text",
    type: DOCUMENT,
  },
  {
    ext: "ods",
    mime: "application/vnd.oasis.opendocument.spreadsheet",
    description: "OpenDocument spreadsheet",
    type: DOCUMENT,
  },
  {
    ext: "odp",
    mime: "application/vnd.oasis.opendocument.presentation",
    description: "OpenDocument presentation",
    type: DOCUMENT,
  },
  { ext: "wasm", mime: "application/wasm", description: "WebAssembly module", type: APPLICATION },
]

const CHARSET_MIMES = new Set([
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/tab-separated-values",
  "text/html",
  "text/css",
  "text/javascript",
  "text/x-shellscript",
  "text/x-python",
  "text/x-ruby",
  "application/json",
  "application/x-ndjson",
  "application/xml",
  "application/yaml",
  "application/x-tex",
  "application/rtf",
  "image/svg+xml",
])

const COMPRESSIBLE_MIMES = new Set([
  ...CHARSET_MIMES,
  "application/zip",
  "application/x-tar",
  "font/woff",
  "font/woff2",
  "font/ttf",
  "font/otf",
])

export const charsetOf = (mime: string): string =>
  CHARSET_MIMES.has(mime) ? "UTF-8 text" : "Binary"

export const isCompressible = (mime: string): boolean => COMPRESSIBLE_MIMES.has(mime)

export const normalizeQuery = (query: string): string =>
  query.trim().toLowerCase().replace(/^\./u, "")

export interface MimeLookup {
  readonly exact: MimeEntry | undefined
  readonly matches: ReadonlyArray<MimeEntry>
  readonly extensions: ReadonlyArray<string>
}

export const lookupMime = (query: string): MimeLookup => {
  const text = normalizeQuery(query)
  if (text.length === 0) {
    return { exact: undefined, matches: MIME_ENTRIES, extensions: [] }
  }
  const exact =
    MIME_ENTRIES.find((entry) => entry.ext === text) ??
    MIME_ENTRIES.find((entry) => entry.mime === text)
  const matches = MIME_ENTRIES.filter(
    (entry) =>
      entry.ext.includes(text) ||
      entry.mime.includes(text) ||
      entry.description.toLowerCase().includes(text),
  )
  const extensions =
    exact === undefined
      ? []
      : [
          ...new Set(
            MIME_ENTRIES.filter((entry) => entry.mime === exact.mime).map((entry) => entry.ext),
          ),
        ]
  return { exact, matches, extensions }
}
