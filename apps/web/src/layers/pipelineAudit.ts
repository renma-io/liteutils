/**
 * A tiny, dependency-free seam that lets an e2e test prove a compute page
 * never built the legacy tool pipeline actor. The window property is a count,
 * not user data; it stays absent until a pipeline layer is actually built.
 */
const ACTIVATIONS = "__liteutilsPipelineActivations"

const readCount = (): number | undefined => {
  const value = Reflect.get(globalThis, ACTIVATIONS)
  return typeof value === "number" ? value : undefined
}

export const recordPipelineActivation = (): void => {
  Reflect.set(globalThis, ACTIVATIONS, (readCount() ?? 0) + 1)
}

export const pipelineActivationCount = (): number => readCount() ?? 0

export const resetPipelineActivations = (): void => {
  Reflect.set(globalThis, ACTIVATIONS, 0)
}
