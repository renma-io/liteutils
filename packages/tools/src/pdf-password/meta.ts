import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "pdf-password",
  kind: "job",
  icon: "lock",
  fields: {
    mode: F.choice(
      "Task",
      "protect",
      [
        ["protect", "Protect with a password"],
        ["unlock", "Remove a password"],
        ["change", "Change the passwords"],
        ["restrict", "Restrict permissions"],
      ],
      { control: "select" },
    ),
    userPassword: F.text("User password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["protect"] },
      hint: "Anyone who opens the PDF types this password. It is never saved or sent.",
      placeholder: "Password to open the PDF",
    }),
    ownerPassword: F.text("Owner password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["protect", "restrict"] },
      hint: "Required. Keep it somewhere safe: Liteutils cannot recover it.",
      placeholder: "Password for permissions",
    }),
    password: F.text("Current password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["unlock"] },
      hint: "The user or owner password that opens this PDF today.",
      placeholder: "Current PDF password",
    }),
    confirmPassword: F.text("Repeat current password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["unlock"] },
      hint: "Type the same password again. This catches a typo before the file is rewritten.",
      placeholder: "Current PDF password",
    }),
    currentPassword: F.text("Current owner password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["change"] },
      hint: "Changing permissions is an owner operation, so the user password is not enough.",
      placeholder: "Current owner password",
    }),
    confirmCurrentPassword: F.text("Repeat current owner password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["change"] },
      hint: "Type the same owner password again.",
      placeholder: "Current owner password",
    }),
    newUserPassword: F.text("New user password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["change"] },
      hint: "The password people will type to open the rewritten PDF.",
      placeholder: "New password to open the PDF",
    }),
    newOwnerPassword: F.text("New owner password", "", {
      secret: true,
      visibleWhen: { field: "mode", is: ["change"] },
      hint: "Required. Liteutils cannot recover this password if it is lost.",
      placeholder: "New password for permissions",
    }),
    allowPrint: F.toggle("Allow printing", true, {
      visibleWhen: { field: "mode", is: ["change", "restrict"] },
    }),
    allowModify: F.toggle("Allow editing", true, {
      visibleWhen: { field: "mode", is: ["change", "restrict"] },
      hint: "Comments, form fields, signing and page assembly are part of editing.",
    }),
    allowExtract: F.toggle("Allow copying text and images", true, {
      visibleWhen: { field: "mode", is: ["change", "restrict"] },
    }),
    outputName: F.text("Output name", "", {
      hint: "Used for one PDF. A multi-file run names every output from its input.",
      placeholder: "Leave blank for an automatic name",
    }),
  },
  // Passwords must never enter a recipe, a share link or stack metadata, so
  // this implementation opts out of chaining and stacking entirely. It still
  // takes several files in one run: the passwords stay in this tab's memory.
  chain: false,
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
    max: 50,
  },
  sample: "pdf",
  primaryAction: "Process",
  produces: { type: "files", tokens: ["pdf"], arity: "many" },
  presets: [
    {
      slug: "pdf-protect",
      name: "Protect PDF",
      description:
        "Add AES-256 password protection to one or more PDFs, with separate user and owner passwords.",
      category: "pdf",
      alsoIn: ["security"],
      keywords: ["protect pdf", "password protect pdf", "encrypt pdf", "pdf password", "aes 256"],
      featured: true,
      locked: { mode: "protect" },
      copy: {
        example: "contract.pdf, invoice.pdf → protected copies",
        howTo: [
          "Drop one or more PDFs you want to lock",
          "Enter a user password people will type to open them",
          "Enter a different owner password; the same pair applies to every PDF",
          "Protect and download the copies",
        ],
        faq: [
          {
            q: "Can I open the protected file in any PDF reader?",
            a: "Yes if the reader supports standard PDF AES-256 encryption. The file is not wrapped in a Liteutils format.",
          },
          {
            q: "Do all PDFs get the same password?",
            a: "Yes. A multi-file run applies one user password and one owner password to every PDF. Run separate groups if they need different passwords.",
          },
          {
            q: "What happens if I lose the owner password?",
            a: "There is no recovery. Liteutils never stores the password, so keep the owner password safe before you download the file.",
          },
          {
            q: "Will protecting a PDF break its digital signature?",
            a: "Yes. Encryption rewrites the file, so any existing signature is invalidated.",
          },
          {
            q: "Are passwords sent anywhere?",
            a: "No. The PDF engine runs in this tab and the password stays in the page's memory for the run.",
          },
        ],
      },
    },
    {
      slug: "pdf-unlock",
      name: "Unlock PDF",
      description:
        "Remove standard PDF encryption from one or more PDFs when you know the current password.",
      category: "pdf",
      alsoIn: ["security"],
      keywords: [
        "unlock pdf",
        "remove pdf password",
        "decrypt pdf",
        "pdf password remover",
        "unlock protected pdf",
        "unlock multiple pdfs",
        "bulk unlock pdf",
        "batch unlock pdf",
      ],
      locked: { mode: "unlock" },
      copy: {
        example: "jan-statement.pdf, feb-statement.pdf → unlocked copies",
        howTo: [
          "Drop one or more encrypted PDFs that share a password",
          "Enter that password twice",
          "Unlock and download the decrypted copies; use Download all (ZIP) for several",
        ],
        faq: [
          {
            q: "Can this crack or recover a password?",
            a: "No. It removes encryption only when you supply the current password. Liteutils does not guess, brute-force or recover passwords.",
          },
          {
            q: "Can I unlock several PDFs at once?",
            a: "Yes, when they share the same password. One unreadable or differently protected file is listed with the reason and the rest still finish. Run another group for a different password.",
          },
          {
            q: "Are the unlocked copies still protected?",
            a: "No. Unlocking writes plain PDFs. Keep the originals encrypted, and delete or store the unlocked copies somewhere secure once you have used them.",
          },
          {
            q: "Are digital signatures still valid after unlocking?",
            a: "No. Removing encryption rewrites the file, so every signature it carried is invalidated. Ask the signer for a new signature if you need one.",
          },
          {
            q: "Why do I have to type the password twice?",
            a: "The second entry confirms the shared password before any file is rewritten. Liteutils cannot recover a typo or a lost password.",
          },
          {
            q: "The PDF asks for no password but has restrictions. What do I enter?",
            a: "Enter its owner password. A file made by Restrict PDF has an empty user password and a non-empty owner password, and the owner password unlocks it here.",
          },
        ],
      },
    },
    {
      slug: "pdf-change-password",
      name: "Change PDF Password",
      description:
        "Replace the user and owner passwords on one or more PDFs and set their permission flags.",
      category: "pdf",
      alsoIn: ["security"],
      keywords: [
        "change pdf password",
        "pdf password change",
        "update pdf password",
        "pdf owner password",
        "re-encrypt pdf",
      ],
      locked: { mode: "change" },
      copy: {
        example: "handbook.pdf, manual.pdf → re-encrypted copies",
        howTo: [
          "Drop one or more PDFs and enter their current owner password twice",
          "Choose the new user and owner passwords; the same set applies to every PDF",
          "Set the permissions, then download the re-encrypted copies",
        ],
        faq: [
          {
            q: "Do I need the user password or the owner password?",
            a: "The owner password. Changing permissions is an owner operation; a user password alone is refused.",
          },
          {
            q: "Do all PDFs need the same current owner password?",
            a: "Yes. A multi-file run applies one current owner password and one set of new passwords to every PDF. Run separate groups when the current passwords differ.",
          },
          {
            q: "What encryption does the new file use?",
            a: "AES-256. An older RC4 or AES-128 file is upgraded when it is rewritten.",
          },
          {
            q: "Are signatures kept?",
            a: "No. Any rewrite invalidates existing digital signatures.",
          },
          {
            q: "What if I forget the new owner password?",
            a: "Liteutils does not store it and cannot recover it. Save it somewhere safe before downloading.",
          },
          {
            q: "Are the permission flags enforceable?",
            a: "They are standard PDF flags. Many readers honour them, but they are advisory rather than DRM.",
          },
        ],
      },
    },
    {
      slug: "pdf-restrict",
      name: "Restrict PDF Permissions",
      description:
        "Set print, copy and edit permissions on one or more PDFs with an owner password.",
      category: "pdf",
      alsoIn: ["security"],
      keywords: [
        "restrict pdf",
        "pdf permissions",
        "prevent pdf printing",
        "disable pdf copying",
        "pdf owner password",
      ],
      locked: { mode: "restrict" },
      copy: {
        example: "preview.pdf, draft.pdf → restricted copies",
        howTo: [
          "Drop one or more PDFs",
          "Enter an owner password and choose which permissions to allow",
          "Restrict and download the copies; anyone can open them without a password",
        ],
        faq: [
          {
            q: "Will this stop someone from copying the content?",
            a: "No. PDF permissions are advisory flags. Many viewers honour them, but they are not DRM and cannot stop a determined person or a screenshot.",
          },
          {
            q: "Do all PDFs get the same permissions?",
            a: "Yes. A multi-file run applies one owner password and one set of print, copy and edit flags to every PDF. Run separate groups if they need different permissions.",
          },
          {
            q: "Does the restricted file need a password to open?",
            a: "No. Restrict uses an empty user password, so anyone can open the file. The owner password protects the permission settings, not the content.",
          },
          {
            q: "Can I restrict accessibility?",
            a: "No. This page does not expose accessibility as a restriction; modern PDF encryption ignores it and locking out assistive technology is not a goal.",
          },
          {
            q: "Are signatures invalidated?",
            a: "Yes. Adding encryption rewrites the file and invalidates existing signatures.",
          },
        ],
      },
    },
  ],
})
