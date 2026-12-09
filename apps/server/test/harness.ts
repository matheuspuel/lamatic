import { SqliteClient } from "@effect/sql-sqlite-node"
import { LamaticRpcs } from "@lamatic/shared"
import { LamaticClient } from "@lamatic/sdk"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpRouter from "effect/http/HttpRouter"
import * as RpcClient from "effect/rpc/RpcClient"
import * as RpcSerialization from "effect/rpc/RpcSerialization"
import * as SqlClient from "effect/sql/SqlClient"
import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { AppLive } from "../src/App.ts"

const migrationsDir = fileURLToPath(new URL("../migrations", import.meta.url))

/**
 * An in-memory SQLite database with the same migrations that Alchemy applies
 * to D1 on deploy, so tests run exactly the production SQL.
 */
export const TestDatabase = Layer.effectDiscard(
  Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    const files = readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort()
    for (const file of files) {
      const statements = readFileSync(`${migrationsDir}/${file}`, "utf8")
        .split(";")
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0)
      for (const statement of statements) {
        yield* sql.unsafe(statement)
      }
    }
  })
).pipe(Layer.provideMerge(SqliteClient.layer({ filename: ":memory:" })))

export const BASE_URL = "http://lamatic.test"

/**
 * Serves the full application (RPC + HTTP API) from an in-memory web handler
 * backed by a fresh database, and returns a `fetch` that talks to it.
 */
export const makeTestServer = Effect.acquireRelease(
  Effect.sync(() => {
    const { handler, dispose } = HttpRouter.toWebHandler(AppLive.pipe(Layer.provide(TestDatabase)), {
      disableLogger: true
    })
    const fetch: typeof globalThis.fetch = (input, init) => handler(new Request(input, init))
    return { fetch, dispose }
  }),
  ({ dispose }) => Effect.promise(() => dispose())
)

const httpClientLayer = (fetch: typeof globalThis.fetch) =>
  FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))

/** An Effect RPC client (same setup as the web app) talking to the test server. */
export const makeRpcClient = (fetch: typeof globalThis.fetch, sessionToken?: string) =>
  RpcClient.make(LamaticRpcs).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        url: `${BASE_URL}/rpc`,
        transformClient: (client) =>
          sessionToken
            ? HttpClient.mapRequest(client, HttpClientRequest.bearerToken(sessionToken))
            : client
      }).pipe(Layer.provide([RpcSerialization.layerNdjson, httpClientLayer(fetch)]))
    )
  )

/** The real SDK, pointed at the test server. */
export const sdkLayer = (fetch: typeof globalThis.fetch, apiKey: string) =>
  LamaticClient.layerWithoutHttpClient({ apiKey, baseUrl: BASE_URL }).pipe(
    Layer.provide(httpClientLayer(fetch))
  )
