import type { WorkflowStep } from "./Schemas.ts"

export interface EngineResult {
  readonly output: string
  readonly trace: ReadonlyArray<string>
}

const applyStep = (step: WorkflowStep, text: string): string => {
  switch (step.type) {
    case "uppercase":
      return text.toUpperCase()
    case "lowercase":
      return text.toLowerCase()
    case "reverse":
      return Array.from(text).reverse().join("")
    case "prefix":
      return step.value + text
    case "suffix":
      return text + step.value
  }
}

export const describeStep = (step: WorkflowStep): string => {
  switch (step.type) {
    case "prefix":
    case "suffix":
      return `${step.type}(${JSON.stringify(step.value)})`
    default:
      return step.type
  }
}

/**
 * The (dummy) workflow engine: applies each step to the input text in order.
 * This is where real AI steps (LLM calls, tools, ...) will plug in later.
 */
export const runSteps = (steps: ReadonlyArray<WorkflowStep>, input: string): EngineResult => {
  const trace: Array<string> = []
  let text = input
  for (const step of steps) {
    text = applyStep(step, text)
    trace.push(`${describeStep(step)} -> ${text}`)
  }
  return { output: text, trace }
}
