import { describe, expect, it } from "@effect/vitest"
import { workerName } from "../src/workerName.ts"

describe("workerName", () => {
  it("uses the base name in production", () => {
    expect(workerName("lamatic", "prod")).toEqual({ name: "lamatic" })
  })

  it("appends the stage for pull request previews", () => {
    expect(workerName("lamatic-api", "pr-42")).toEqual({ name: "lamatic-api-pr-42" })
  })

  it("leaves other stages to Alchemy's derived name", () => {
    expect(workerName("lamatic", "dev_alice")).toEqual({})
    expect(workerName("lamatic", "pr-x")).toEqual({})
  })
})
