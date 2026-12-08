import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ALGORITHM = "ec-p256"
const DEFAULT_VIEW = "pem"
const DEFAULT_COMMENT = "user@liteutils"
const ALGORITHMS = [
  ["ec-p256", "ECDSA P-256"],
  ["rsa-2048", "RSA 2048"],
  ["rsa-3072", "RSA 3072"],
  ["rsa-4096", "RSA 4096"],
  ["ed25519", "Ed25519"],
] as const
const VIEWS = [
  ["pem", "PEM"],
  ["ssh", "SSH / OpenSSH"],
] as const

/**
 * Key generation is asynchronous WebCrypto, so the implementation is a
 * zero-file job rather than a compute page: the compute contract is a pure
 * synchronous function, and an RSA keygen cannot honestly be one. The job
 * still chains as text, but `chain: false` keeps private key material out of
 * recipes and stacks.
 */
export const meta = defineMeta({
  id: "key-generator",
  kind: "job",
  icon: "key",
  chain: false,
  accepts: {
    tokens: [],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 0,
    max: 0,
  },
  primaryAction: "Generate",
  produces: { type: "text", format: "text" },
  fields: {
    algorithm: F.choice("Algorithm", DEFAULT_ALGORITHM, ALGORITHMS, {
      hint: "ECDSA P-256 is a compact, widely supported modern default. RSA 3072 matches common compliance baselines.",
    }),
    view: F.choice("Output", DEFAULT_VIEW, VIEWS, {
      control: "segmented",
      hint: "PEM is PKCS#8 and SPKI. SSH adds an unencrypted OpenSSH private key and an authorized_keys line.",
    }),
    comment: F.text("SSH comment", DEFAULT_COMMENT, {
      visibleWhen: { field: "view", is: ["ssh"] },
      hint: "Appears at the end of the public key line, usually user@host.",
    }),
  },
  presets: [
    {
      slug: "key-pair-generator",
      name: "Key Pair Generator",
      description:
        "Generate an ECDSA, RSA or Ed25519 key pair in this tab and get PEM or OpenSSH text.",
      category: "developer",
      alsoIn: ["security"],
      keywords: [
        "key pair generator",
        "generate public private key",
        "ecdsa key",
        "ed25519 key",
        "browser keygen",
      ],
      defaults: { algorithm: DEFAULT_ALGORITHM, view: DEFAULT_VIEW, comment: DEFAULT_COMMENT },
      copy: {
        example: "ECDSA P-256 → a PKCS#8 private key and an SPKI public key",
        howTo: [
          "Choose an algorithm and PEM or SSH output",
          "Press Generate; WebCrypto runs in a pooled worker",
          "Copy or download each key and store the private key safely",
        ],
        faq: [
          {
            q: "Is the private key sent anywhere?",
            a: "No. WebCrypto generates the pair in this tab and the text is returned to the result. There is no network request, no local storage and no account.",
          },
          {
            q: "Which algorithm should I pick?",
            a: "Ed25519 is small and fast, ECDSA P-256 is broadly supported, and RSA 3072 or 4096 is the interoperable fallback for older systems. Match what the destination accepts.",
          },
          {
            q: "Can I recover a key I forgot to copy?",
            a: "No. A private key exists only in the result you copy or download. Generate a new pair and retire the old public key if it was lost.",
          },
        ],
      },
    },
    {
      slug: "rsa-key-generator",
      name: "RSA Key Generator",
      description: "Generate an RSA 3072 key pair locally and export PKCS#8, SPKI or OpenSSH text.",
      category: "developer",
      alsoIn: ["security"],
      keywords: ["rsa key generator", "rsa 3072", "pkcs8", "spki", "generate rsa key pair"],
      locked: { algorithm: "rsa-3072" },
      defaults: { view: DEFAULT_VIEW, comment: DEFAULT_COMMENT },
      copy: {
        example: "RSA 3072 → a 1,704-byte PKCS#8 private key and a 422-byte SPKI public key",
        howTo: [
          "Pick PEM for PKCS#8/SPKI or SSH for OpenSSH text",
          "Press Generate and wait for the RSA keygen",
          "Copy both keys and keep the private one secret",
        ],
        faq: [
          {
            q: "Why 3072 bits?",
            a: "RSA 3072 is the common modern baseline: about 128-bit security and much smaller than 4096 while still accepted by most legacy systems. Use the general Key Pair Generator for 2048 or 4096.",
          },
          {
            q: "Why is generation slower than Ed25519?",
            a: "RSA must find two large random primes and run a primality test. It can take a moment on a slow device; the worker keeps the rest of the page responsive.",
          },
          {
            q: "Are the keys encrypted?",
            a: "No. The private key is unencrypted, exactly as shown. That is convenient for a local test and risky for production; add a passphrase with your own tooling before storing it.",
          },
        ],
      },
    },
    {
      slug: "ssh-key-generator",
      name: "SSH Key Generator",
      description:
        "Generate an Ed25519 SSH key pair with an OpenSSH private key and an authorized_keys line.",
      category: "developer",
      alsoIn: ["security"],
      keywords: [
        "ssh key generator",
        "ssh ed25519",
        "openssh private key",
        "authorized_keys",
        "id_ed25519",
      ],
      locked: { algorithm: "ed25519", view: "ssh" },
      defaults: { comment: DEFAULT_COMMENT },
      copy: {
        example: "Ed25519 → an id_ed25519 OpenSSH key and an ssh-ed25519 public line",
        howTo: [
          "Set the comment, usually user@host",
          "Press Generate to create the Ed25519 pair",
          "Save the private key as id_ed25519 and add the public line to authorized_keys",
        ],
        faq: [
          {
            q: "Is the OpenSSH private key encrypted?",
            a: "No. It uses the OpenSSH container with the none cipher, so it has no passphrase. Run ssh-keygen -p on it before storing it on a shared machine.",
          },
          {
            q: "How do I use the public line?",
            a: "Append the ssh-ed25519 line to ~/.ssh/authorized_keys on the destination, or paste it into the SSH key field of a code host. The comment is only a label.",
          },
          {
            q: "What are the file permissions?",
            a: "OpenSSH refuses a private key that others can read. Use chmod 600 id_ed25519 and keep the .pub file at 644.",
          },
        ],
      },
    },
  ],
})
