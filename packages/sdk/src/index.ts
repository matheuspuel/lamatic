/**
 * Lamatic TypeScript SDK.
 *
 * Two flavours of the same client:
 *
 * - `LamaticClient` – an Effect service, for Effect applications.
 * - `createClient` – a plain Promise-based client, for everybody else.
 *
 * Both authenticate with an API token generated in the Lamatic web app.
 */
import { LamaticApi, type RunWorkflowInput, type Workflow, type WorkflowRun } from "@lamatic/shared"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

export {
  ApiTokenNotFound,
  RunWorkflowInput,
  Unauthorized,
  Workflow,
  WorkflowId,
  WorkflowNotFound,
  WorkflowRun,
  WorkflowStep
} from "@lamatic/shared"

export interface LamaticClientOptions {
  /** An API token (`lmt_...`) created in the Lamatic web app. */
  readonly apiKey: string
  /** Base URL of the Lamatic API, e.g. `https://api.example.com`. */
  readonly baseUrl: string
}

const makeClient = (options: LamaticClientOptions) =>
  HttpApiClient.make(LamaticApi, {
    baseUrl: options.baseUrl,
    transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(options.apiKey))
  })

export type LamaticApiClient = Effect.Success<ReturnType<typeof makeClient>>

/** The typed Effect client for the Lamatic HTTP API. */
export class LamaticClient extends Context.Service<LamaticClient, LamaticApiClient>()("@lamatic/sdk/LamaticClient") {
  /** Requires an `HttpClient` (see `layer` for a ready-to-use variant). */
  static readonly layerWithoutHttpClient = (options: LamaticClientOptions) =>
    Layer.effect(LamaticClient)(makeClient(options))

  /** Uses the global `fetch` as the HTTP client. */
  static readonly layer = (options: LamaticClientOptions) =>
    LamaticClient.layerWithoutHttpClient(options).pipe(Layer.provide(FetchHttpClient.layer))
}

/** A Promise-based client, for applications that don't use Effect. */
export interface PromiseClient {
  readonly workflows: {
    readonly list: () => Promise<ReadonlyArray<Workflow>>
    readonly get: (id: string) => Promise<Workflow>
    readonly run: (id: string, input: RunWorkflowInput | { readonly text: string }) => Promise<WorkflowRun>
  }
  /** Releases the client's resources. */
  readonly dispose: () => Promise<void>
}

export const createClient = (
  options: LamaticClientOptions & {
    /** Override the client layer (useful for tests or custom HTTP clients). */
    readonly layer?: Layer.Layer<LamaticClient>
  }
): PromiseClient => {
  const runtime = ManagedRuntime.make(options.layer ?? LamaticClient.layer(options))
  const run = <A, E>(f: (client: LamaticApiClient) => Effect.Effect<A, E>) =>
    runtime.runPromise(Effect.flatMap(Effect.service(LamaticClient), f))

  return {
    workflows: {
      list: () => run((client) => client.workflows.list()),
      get: (id) => run((client) => client.workflows.get({ params: { id: id as Workflow["id"] } })),
      run: (id, input) =>
        run((client) =>
          client.workflows.run({ params: { id: id as Workflow["id"] }, payload: { text: input.text } })
        )
    },
    dispose: () => runtime.dispose()
  }
}
