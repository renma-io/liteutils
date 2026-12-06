/**
 * The OPFS worker protocol. Paths are relative to `stacks/`; an empty path is
 * the `stacks/` directory itself.
 */
export type OpfsRequest =
  | {
      readonly id: number
      readonly op: "write"
      readonly path: ReadonlyArray<string>
      readonly file: Blob
    }
  | { readonly id: number; readonly op: "read"; readonly path: ReadonlyArray<string> }
  | { readonly id: number; readonly op: "remove"; readonly path: ReadonlyArray<string> }
  | { readonly id: number; readonly op: "has"; readonly path: ReadonlyArray<string> }

export type OpfsResponse =
  | { readonly id: number; readonly ok: true; readonly value?: File | boolean }
  | { readonly id: number; readonly ok: false; readonly error: string }
