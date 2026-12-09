import { LamaticApi, LamaticRpcs } from "@lamatic/shared"
import * as Layer from "effect/Layer"
import { HttpApiScalar } from "effect/http-api"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcSerialization from "effect/rpc/RpcSerialization"
import * as RpcServer from "effect/rpc/RpcServer"
import { ApiKeyAuthLive, WorkflowsApiLive } from "./handlers/ApiHandlers.ts"
import { AuthMiddlewareLive, RpcHandlersLive } from "./handlers/RpcHandlers.ts"
import { ApiTokens } from "./services/ApiTokens.ts"
import { Auth } from "./services/Auth.ts"
import { Crypto } from "./services/Crypto.ts"
import { Workflows } from "./services/Workflows.ts"

/** Domain services. Requires a `SqlClient` (D1 on Cloudflare, SQLite in tests). */
export const ServicesLive = Layer.mergeAll(Auth.layer, Workflows.layer, ApiTokens.layer).pipe(
  Layer.provideMerge(Crypto.layer)
)

/** Effect RPC endpoint used by the web client. */
export const RpcRoutes = RpcServer.layerHttp({
  group: LamaticRpcs,
  path: "/rpc",
  protocol: "http"
}).pipe(
  Layer.provide([RpcHandlersLive, AuthMiddlewareLive, RpcSerialization.layerNdjson])
)

/** Public HTTP API used by the SDK, plus its OpenAPI document. */
export const ApiRoutes = HttpApiBuilder.layer(LamaticApi, { openapiPath: "/v1/openapi.json" }).pipe(
  Layer.provide(WorkflowsApiLive),
  Layer.provide(ApiKeyAuthLive),
  Layer.provide(HttpServer.layerServices)
)

/**
 * Scalar API reference for the public HTTP API. Scalar is loaded from the CDN
 * rather than bundled, to keep the Worker small.
 */
export const DocsRoute = HttpApiScalar.layerCdn(LamaticApi, { path: "/v1/docs" })

export const HealthRoute = HttpRouter.add("GET", "/health", HttpServerResponse.jsonUnsafe({ status: "ok" }))

export const Cors = HttpRouter.cors({
  allowedOrigins: ["*"],
  allowedMethods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["authorization", "content-type", "traceparent", "b3"],
  maxAge: 86400
})

/**
 * The whole HTTP application, independent of the platform it runs on.
 * The only remaining requirement is `SqlClient`.
 */
export const AppLive = Layer.mergeAll(RpcRoutes, ApiRoutes, DocsRoute, HealthRoute, Cors).pipe(
  Layer.provide(ServicesLive)
)
