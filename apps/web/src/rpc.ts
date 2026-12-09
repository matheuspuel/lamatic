import { LamaticRpcs } from "@lamatic/shared"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as RpcClient from "effect/rpc/RpcClient"
import * as RpcSerialization from "effect/rpc/RpcSerialization"

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")

// ---------------------------------------------------------------------------
// Session token storage
// ---------------------------------------------------------------------------

const TOKEN_KEY = "lamatic.session"

export const sessionToken = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY)
}

// ---------------------------------------------------------------------------
// Effect RPC client
// ---------------------------------------------------------------------------

const makeClient = RpcClient.make(LamaticRpcs)
type Client = Effect.Success<typeof makeClient>

class Rpc extends Context.Service<Rpc, Client>()("@lamatic/web/Rpc") {}

const ProtocolLive = RpcClient.layerProtocolHttp({
  url: `${API_URL}/rpc`,
  // Attach the current session token (if any) to every request.
  transformClient: (client) =>
    HttpClient.mapRequest(client, (request) => {
      const token = sessionToken.get()
      return token ? HttpClientRequest.bearerToken(request, token) : request
    })
}).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]))

const RpcLive = Layer.effect(Rpc)(makeClient).pipe(Layer.provide(ProtocolLive))

const runtime = ManagedRuntime.make(RpcLive)

/**
 * Calls the API through Effect RPC and returns a Promise, so it can be used
 * from TanStack Query. Typed RPC errors (e.g. `WorkflowNotFound`) reject the
 * Promise with the error instance, which carries its `_tag`.
 */
export const rpc = <A, E>(f: (client: Client) => Effect.Effect<A, E>): Promise<A> =>
  runtime.runPromise(Effect.flatMap(Effect.service(Rpc), f))

export const errorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    if ("message" in error && typeof error.message === "string" && error.message.length > 0) {
      return error.message
    }
    if ("_tag" in error && typeof error._tag === "string") return error._tag
  }
  return "Something went wrong"
}

export const isUnauthorized = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "_tag" in error && error._tag === "Unauthorized"
