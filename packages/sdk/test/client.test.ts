import { describe, expect, it } from "@effect/vitest"
import * as Layer from "effect/Layer"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import { createClient, LamaticClient } from "../src/index.ts"

const options = { apiKey: "lmt_test", baseUrl: "https://api.lamatic.test" }

/** A fake API that records requests and answers like the real server. */
const fakeApi = () => {
  const requests: Array<Request> = []
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init)
    requests.push(request)
    if (request.headers.get("authorization") !== "Bearer lmt_test") {
      return Response.json({ _tag: "Unauthorized", message: "nope" }, { status: 401 })
    }
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/v1/workflows/wf_1/runs") {
      const { text } = (await request.json()) as { text: string }
      return Response.json({
        id: "run_1",
        workflowId: "wf_1",
        input: text,
        output: text.toUpperCase(),
        trace: [`uppercase -> ${text.toUpperCase()}`],
        createdAt: "2026-01-01T00:00:00.000Z"
      })
    }
    return Response.json({ _tag: "WorkflowNotFound", workflowId: "x" }, { status: 404 })
  }
  const layer = (apiKey: string) =>
    LamaticClient.layerWithoutHttpClient({ ...options, apiKey }).pipe(
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch))
    )
  return { requests, layer }
}

describe("createClient", () => {
  it("runs a workflow with the API token", async () => {
    const api = fakeApi()
    const client = createClient({ ...options, layer: api.layer("lmt_test") })
    const run = await client.workflows.run("wf_1", { text: "hello" })
    expect(run.output).toBe("HELLO")
    expect(api.requests[0]?.url).toBe("https://api.lamatic.test/v1/workflows/wf_1/runs")
    await client.dispose()
  })

  it("rejects with typed errors", async () => {
    const api = fakeApi()
    const client = createClient({ ...options, layer: api.layer("lmt_test") })
    await expect(client.workflows.get("missing")).rejects.toMatchObject({ _tag: "WorkflowNotFound" })
    const unauthorized = createClient({ ...options, layer: api.layer("lmt_wrong") })
    await expect(unauthorized.workflows.list()).rejects.toMatchObject({ _tag: "Unauthorized" })
    await client.dispose()
    await unauthorized.dispose()
  })
})
