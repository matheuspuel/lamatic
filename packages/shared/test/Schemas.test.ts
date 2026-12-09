import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { CreateWorkflowInput, Email, Password, WorkflowStep } from "../src/Schemas.ts"

describe("Schemas", () => {
  it.effect("decodes a valid workflow definition", () =>
    Effect.gen(function*() {
      const input = yield* Schema.decodeUnknownEffect(CreateWorkflowInput)({
        name: "Shout",
        steps: [{ type: "uppercase" }, { type: "suffix", value: "!" }]
      })
      expect(input.steps).toHaveLength(2)
    }))

  it.effect("rejects unknown step types and empty names", () =>
    Effect.gen(function*() {
      const badStep = yield* Effect.exit(Schema.decodeUnknownEffect(WorkflowStep)({ type: "explode" }))
      expect(Exit.isFailure(badStep)).toBe(true)
      const badName = yield* Effect.exit(
        Schema.decodeUnknownEffect(CreateWorkflowInput)({ name: "", steps: [] })
      )
      expect(Exit.isFailure(badName)).toBe(true)
    }))

  it("validates emails and passwords", () => {
    expect(Schema.is(Email)("user@example.com")).toBe(true)
    expect(Schema.is(Email)("nope")).toBe(false)
    expect(Schema.is(Password)("long-enough")).toBe(true)
    expect(Schema.is(Password)("short")).toBe(false)
  })
})
