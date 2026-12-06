import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { decryptText } from "../_shared/crypto.ts"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const SAMPLE_TEXT = "The launch code is 0421. Share it only with the desk."
const SAMPLE_PASSPHRASE = "paper lantern"
const LEGACY_MESSAGE =
  "enc1:V3UaMAwV2QBociZiIfMMfDfPgJMwIc9VgFoFqxEVRt0bDWbxs22F3isuS7npf+NPmEAvh2T5/ki4anKSsY3EHG9oG3WjiXfiQfT5Imnv5yKiEfnnXbcgdpAN3bmIZemx7A=="
const CONSTANT_ONE_HALF_CIPHERTEXT =
  "enc1:gICAgICAgICAgICAgICAgICAgICAgICAgICAgMQKEDNkLl+sFvlBCmIcY+1+XE4seR2JM8vdd4+i2XgyagrDtU/MG4OZ95f1SGIORcLhrK9TFa0rpRLqHHrxHLVxM6JQvw=="

const now = new Date("2026-01-02T03:04:05.000Z")
const random = () => 0.5

const computeDecrypt = (text: string, passphrase: string) =>
  definition.compute(
    { text, passphrase },
    { now, random, presetSlug: "decrypt-text", locale: "en-US" },
  )

const computeEncrypt = (text: string, passphrase: string) =>
  definition.compute(
    { text, passphrase },
    { now, random, presetSlug: "encrypt-text", locale: "en-US" },
  )

describe("encryptor", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { now, random })
    expect(results).toHaveLength(2)
    const [encrypted, decrypted] = results
    if (encrypted === undefined || decrypted === undefined) {
      throw new Error("a preset produced no result")
    }

    expect(encrypted.primaryText).toBe(CONSTANT_ONE_HALF_CIPHERTEXT)
    expect(encrypted.blocks[0]).toMatchObject({
      kind: "code",
      language: "text",
      code: CONSTANT_ONE_HALF_CIPHERTEXT,
      fileName: "locked.txt",
    })
    expect(decrypted.primaryText).toBe(SAMPLE_TEXT)
    expect(decrypted.blocks[0]).toMatchObject({
      kind: "code",
      language: "text",
      code: SAMPLE_TEXT,
      fileName: "unlocked.txt",
    })
  })

  it("decrypts the frozen legacy enc1 fixture exactly", () => {
    const result = computeDecrypt(LEGACY_MESSAGE, SAMPLE_PASSPHRASE)
    expect(result.primaryText).toBe(SAMPLE_TEXT)
    expect(result.blocks[0]).toMatchObject({ kind: "code", code: SAMPLE_TEXT })

    const padded = computeDecrypt(`\n  ${LEGACY_MESSAGE}  \n`, SAMPLE_PASSPHRASE)
    expect(padded.primaryText).toBe(SAMPLE_TEXT)
  })

  it("takes a fresh salt and nonce from the injected random source", () => {
    let calls = 0
    const countingRandom = () => {
      calls += 1
      return 0.5
    }
    const result = definition.compute(
      { text: SAMPLE_TEXT, passphrase: SAMPLE_PASSPHRASE },
      { now, random: countingRandom, presetSlug: "encrypt-text", locale: "en-US" },
    )

    expect(calls).toBe(28)
    expect(result.primaryText).toBe(CONSTANT_ONE_HALF_CIPHERTEXT)
    expect(decryptText(result.primaryText ?? "", SAMPLE_PASSPHRASE)).toBe(SAMPLE_TEXT)

    const other = computeWith(
      definition,
      { text: SAMPLE_TEXT, passphrase: SAMPLE_PASSPHRASE },
      { now, random: () => 0.25 },
    )
    expect(other.primaryText).not.toBe(result.primaryText)
    expect(decryptText(other.primaryText ?? "", SAMPLE_PASSPHRASE)).toBe(SAMPLE_TEXT)
  })

  it("keeps the legacy notices for missing text, passphrase and bad payloads", () => {
    expect(computeEncrypt("", SAMPLE_PASSPHRASE).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add the text you want to lock first.",
    })
    expect(computeEncrypt("", "").blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add the text you want to lock first.",
    })
    expect(computeEncrypt(SAMPLE_TEXT, "").blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add a passphrase first. It is the only key to this file or message.",
    })
    expect(computeDecrypt("", "").blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add a passphrase first. It is the only key to this file or message.",
    })
    expect(computeDecrypt(LEGACY_MESSAGE, "").blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add a passphrase first. It is the only key to this file or message.",
    })
    expect(computeDecrypt("not locked", SAMPLE_PASSPHRASE).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "This is not a Text Lock message. It should start with enc1:.",
    })
    expect(computeDecrypt("enc1:!!!!", SAMPLE_PASSPHRASE).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The Text Lock payload is not valid Base64. Check for a missing character.",
    })
    expect(computeDecrypt(LEGACY_MESSAGE, "wrong passphrase").blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title:
        "Wrong passphrase or the encrypted message is damaged. Check the passphrase and try again.",
    })
  })

  it("maps both legacy slugs to their old option values", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("encryptor has no legacyOptions")

    expect(legacyOptions({}, "encrypt-text")).toEqual({ text: "", passphrase: "" })
    expect(legacyOptions({}, "decrypt-text")).toEqual({ text: "", passphrase: "" })
    expect(
      legacyOptions({ text: LEGACY_MESSAGE, passphrase: SAMPLE_PASSPHRASE }, "decrypt-text"),
    ).toEqual({ text: LEGACY_MESSAGE, passphrase: SAMPLE_PASSPHRASE })
    expect(legacyOptions({ text: "", passphrase: "" }, "encrypt-text")).toEqual({
      text: "",
      passphrase: "",
    })
  })

  it("ships both presets with the old fields, original copy and text output", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.id).toBe("encryptor")
    expect(meta.kind).toBe("compute")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.layout).toBe("split-text")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text"])
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["encrypt-text", "decrypt-text"])

    expect(meta.fields.text).toMatchObject({
      type: "text",
      default: "",
      primary: true,
      multiline: true,
      mono: true,
    })
    expect(meta.fields.passphrase).toMatchObject({
      type: "text",
      default: "",
      placeholder: "A phrase only you know",
    })

    const [encrypt, decrypt] = meta.presets
    expect(encrypt).toMatchObject({
      name: "Encrypt Text",
      category: "security",
      alsoIn: ["text"],
      defaults: { text: SAMPLE_TEXT, passphrase: SAMPLE_PASSPHRASE },
    })
    expect(decrypt).toMatchObject({
      name: "Decrypt Text",
      category: "security",
      alsoIn: ["text"],
      defaults: { text: LEGACY_MESSAGE, passphrase: SAMPLE_PASSPHRASE },
    })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })
})
