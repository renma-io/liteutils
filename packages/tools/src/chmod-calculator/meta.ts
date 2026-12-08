import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "chmod-calculator",
  kind: "compute",
  layout: "form",
  icon: "key",
  output: "text",
  fields: {
    permissions: F.text("Permissions", "644", {
      mono: true,
      placeholder: "644, 4755 or rw-r--r--",
      hint: "Octal digits, or nine symbolic characters with an optional file-type prefix.",
    }),
  },
  presets: [
    {
      slug: "chmod-calculator",
      name: "chmod Calculator",
      description:
        "Convert between octal and symbolic Unix permissions, with read, write and execute broken out by class.",
      category: "developer",
      keywords: [
        "chmod calculator",
        "unix permissions",
        "octal permissions",
        "file mode",
        "chmod 755",
      ],
      copy: {
        example: "755 → rwxr-xr-x, or drwxr-xr-x when the leading directory type is included",
        howTo: [
          "Type an octal mode such as 644, or a symbolic mode such as rw-r--r--",
          "Read the owner, group and other permissions in the table",
          "Copy the chmod command with the path filled in",
        ],
        faq: [
          {
            q: "Does this change any file?",
            a: "No. It is a converter and a command builder only. You still run chmod yourself, on the machine that owns the file.",
          },
          {
            q: "What do the capital S and T mean?",
            a: "A capital S or T means the setuid, setgid or sticky bit is set while the matching execute bit is off. Lowercase s or t means the special bit and the execute bit are both set.",
          },
        ],
      },
    },
  ],
})
