import { describe, expect, it } from "@effect/vitest"
import { LamaticClient } from "@lamatic/sdk"
import type { WorkflowId } from "@lamatic/shared"
import * as Effect from "effect/Effect"
import { BASE_URL, makeRpcClient, makeTestServer, sdkLayer } from "./harness.ts"

const signup = (fetch: typeof globalThis.fetch, email: string) =>
  Effect.gen(function*() {
    const anonymous = yield* makeRpcClient(fetch)
    const session = yield* anonymous.Signup({ email, password: "password123" })
    const client = yield* makeRpcClient(fetch, session.token)
    return { session, client }
  })

describe("App (RPC + HTTP API)", () => {
  it.effect("serves a health check", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const response = yield* Effect.promise(() => server.fetch(`${BASE_URL}/health`))
      expect(response.status).toBe(200)
      expect(yield* Effect.promise(() => response.json())).toEqual({ status: "ok" })
    }))

  it.effect("serves the Scalar API reference", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const response = yield* Effect.promise(() => server.fetch(`${BASE_URL}/v1/docs`))
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toContain("text/html")
      const html = yield* Effect.promise(() => response.text())
      expect(html).toContain("@scalar/api-reference")
      expect(html).toContain("/v1/workflows")
    }))

  it.effect("signs up, logs in and out", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const { client, session } = yield* signup(server.fetch, "Ada@Example.com")
      expect(session.user.email).toBe("ada@example.com")
      expect((yield* client.Me()).id).toBe(session.user.id)

      const anonymous = yield* makeRpcClient(server.fetch)
      const duplicate = yield* Effect.flip(anonymous.Signup({ email: "ada@example.com", password: "password123" }))
      expect(duplicate._tag).toBe("EmailTaken")

      const wrong = yield* Effect.flip(anonymous.Login({ email: "ada@example.com", password: "nope-nope" }))
      expect(wrong._tag).toBe("InvalidCredentials")

      const login = yield* anonymous.Login({ email: "ADA@example.com", password: "password123" })
      expect(login.user.id).toBe(session.user.id)

      const loggedIn = yield* makeRpcClient(server.fetch, login.token)
      yield* loggedIn.Logout()
      expect((yield* Effect.flip(loggedIn.Me()))._tag).toBe("Unauthorized")
      // Only the session that logged out ends: the signup session still works.
      expect((yield* client.Me()).id).toBe(session.user.id)
    }))

  it.effect("rejects RPCs without a valid session", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const anonymous = yield* makeRpcClient(server.fetch)
      expect((yield* Effect.flip(anonymous.ListWorkflows()))._tag).toBe("Unauthorized")
      const bogus = yield* makeRpcClient(server.fetch, "lms_bogus")
      expect((yield* Effect.flip(bogus.ListWorkflows()))._tag).toBe("Unauthorized")
    }))

  it.effect("creates a workflow in the web app and runs it with the SDK", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const { client } = yield* signup(server.fetch, "ada@example.com")

      const workflow = yield* client.CreateWorkflow({
        name: "Shout",
        steps: [{ type: "uppercase" }, { type: "suffix", value: "!" }]
      })
      expect(yield* client.ListWorkflows()).toHaveLength(1)

      const { token } = yield* client.CreateApiToken({ name: "ci" })
      expect(token).toMatch(/^lmt_/)

      const run = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        const workflows = yield* sdk.workflows.list()
        expect(workflows.map((w) => w.id)).toEqual([workflow.id])
        return yield* sdk.workflows.run({ params: { id: workflow.id }, payload: { text: "hello" } })
      }).pipe(Effect.provide(sdkLayer(server.fetch, token)))

      expect(run.output).toBe("HELLO!")
      expect(run.trace).toEqual(["uppercase -> HELLO", "suffix(\"!\") -> HELLO!"])

      const runs = yield* client.ListRuns({ workflowId: workflow.id })
      expect(runs.map((r) => r.output)).toEqual(["HELLO!"])

      const [info] = yield* client.ListApiTokens()
      expect(info?.lastUsedAt).not.toBeNull()
    }))

  it.effect("isolates workflows and tokens between users", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const ada = yield* signup(server.fetch, "ada@example.com")
      const bob = yield* signup(server.fetch, "bob@example.com")

      const workflow = yield* ada.client.CreateWorkflow({ name: "Private", steps: [{ type: "reverse" }] })
      const adaToken = yield* ada.client.CreateApiToken({ name: "ada" })
      const bobToken = yield* bob.client.CreateApiToken({ name: "bob" })

      // RPC: Bob can't see or read Ada's workflow, or revoke her token.
      expect(yield* bob.client.ListWorkflows()).toEqual([])
      expect((yield* Effect.flip(bob.client.GetWorkflow({ id: workflow.id })))._tag).toBe("WorkflowNotFound")
      expect((yield* Effect.flip(bob.client.ListRuns({ workflowId: workflow.id })))._tag).toBe("WorkflowNotFound")
      expect((yield* Effect.flip(bob.client.RevokeApiToken({ id: adaToken.info.id })))._tag).toBe("ApiTokenNotFound")

      // HTTP API: Bob's token can't run Ada's workflow.
      const bobRun = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        expect(yield* sdk.workflows.list()).toEqual([])
        return yield* Effect.flip(sdk.workflows.run({ params: { id: workflow.id }, payload: { text: "x" } }))
      }).pipe(Effect.provide(sdkLayer(server.fetch, bobToken.token)))
      expect(bobRun._tag).toBe("WorkflowNotFound")

      // Unknown ids are 404 too.
      const missing = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        return yield* Effect.flip(sdk.workflows.get({ params: { id: "missing" as WorkflowId } }))
      }).pipe(Effect.provide(sdkLayer(server.fetch, adaToken.token)))
      expect(missing._tag).toBe("WorkflowNotFound")
    }))

  it.effect("rejects missing, invalid and revoked API tokens", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const { client } = yield* signup(server.fetch, "ada@example.com")

      const noAuth = yield* Effect.promise(() => server.fetch(`${BASE_URL}/v1/workflows`))
      expect(noAuth.status).toBe(401)

      const invalid = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        return yield* Effect.flip(sdk.workflows.list())
      }).pipe(Effect.provide(sdkLayer(server.fetch, "lmt_invalid")))
      expect(invalid._tag).toBe("Unauthorized")

      // A session token is not an API token.
      const listWithSession = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        return yield* Effect.flip(sdk.workflows.list())
      }).pipe(Effect.provide(sdkLayer(server.fetch, (yield* signup(server.fetch, "eve@example.com")).session.token)))
      expect(listWithSession._tag).toBe("Unauthorized")

      const created = yield* client.CreateApiToken({ name: "temp" })
      yield* client.RevokeApiToken({ id: created.info.id })
      expect(yield* client.ListApiTokens()).toEqual([])
      const revoked = yield* Effect.gen(function*() {
        const sdk = yield* LamaticClient
        return yield* Effect.flip(sdk.workflows.list())
      }).pipe(Effect.provide(sdkLayer(server.fetch, created.token)))
      expect(revoked._tag).toBe("Unauthorized")
    }))

  it.effect("answers CORS preflight requests for the web client", () =>
    Effect.gen(function*() {
      const server = yield* makeTestServer
      const response = yield* Effect.promise(() =>
        server.fetch(`${BASE_URL}/rpc`, {
          method: "OPTIONS",
          headers: {
            origin: "https://web.example.com",
            "access-control-request-method": "POST",
            "access-control-request-headers": "authorization,content-type"
          }
        })
      )
      expect(response.status).toBeLessThan(300)
      expect(response.headers.get("access-control-allow-origin")).toBe("*")
      expect(response.headers.get("access-control-allow-headers")).toContain("authorization")
    }))
})
