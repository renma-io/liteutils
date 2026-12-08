import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { parsePermissions, permissionClasses, specialLabels } from "./chmod.ts"

const yesNo = (value: boolean): string => (value ? "Yes" : "No")

export default defineCompute(meta, {
  compute: (values) => {
    try {
      const permissions = parsePermissions(values.permissions)
      const special = specialLabels(permissions.bits)
      const classes = permissionClasses(permissions.bits)
      const command = `chmod ${permissions.octal} <path>`
      return {
        primaryText: [
          `${permissions.octal} · ${permissions.symbolic}`,
          `Special bits: ${special.length > 0 ? special.join(", ") : "none"}`,
          command,
        ].join("\n"),
        blocks: [
          B.metric("Permissions", permissions.symbolic, {
            caption: `${permissions.octal} · ${permissions.bits} decimal`,
          }),
          B.stats([
            ["Octal", permissions.octal],
            ["Decimal", String(permissions.bits)],
            ["Special bits", special.length > 0 ? special.join(", ") : "None"],
            ["Command", command],
          ]),
          B.table(
            ["Class", "Read", "Write", "Execute"],
            classes.map((entry) => [
              entry.className,
              yesNo(entry.read),
              yesNo(entry.write),
              yesNo(entry.execute),
            ]),
            { title: "Who can do what", csvName: "chmod-permissions.csv" },
          ),
          B.code("text", command, { fileName: "chmod.txt" }),
          B.notice(
            "info",
            "A command, not a change.",
            "This page never touches your files. Replace <path> and run the command in your own terminal.",
          ),
        ],
      }
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "That permission mode could not be read.",
            cause instanceof Error ? cause.message : "Use 644 or rw-r--r--.",
          ),
        ],
      }
    }
  },
})
