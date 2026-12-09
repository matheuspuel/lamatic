import { describe, expect, it } from "@effect/vitest"
import { runSteps } from "../src/Engine.ts"

describe("Engine.runSteps", () => {
  it("returns the input unchanged when there are no steps", () => {
    expect(runSteps([], "hello")).toEqual({ output: "hello", trace: [] })
  })

  it("applies every step in order and records a trace", () => {
    const result = runSteps(
      [
        { type: "uppercase" },
        { type: "prefix", value: ">> " },
        { type: "suffix", value: "!" },
        { type: "reverse" },
        { type: "lowercase" }
      ],
      "hello"
    )
    expect(result.output).toBe("!olleh >>")
    expect(result.trace).toEqual([
      "uppercase -> HELLO",
      "prefix(\">> \") -> >> HELLO",
      "suffix(\"!\") -> >> HELLO!",
      "reverse -> !OLLEH >>",
      "lowercase -> !olleh >>"
    ])
  })
})
