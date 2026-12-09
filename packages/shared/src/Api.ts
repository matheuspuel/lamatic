import * as Schema from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
import * as OpenApi from "effect/http-api/OpenApi"
import { Unauthorized, WorkflowNotFound } from "./Errors.ts"
import { CurrentUser } from "./Rpc.ts"
import { RunWorkflowInput, Workflow, WorkflowId, WorkflowRun } from "./Schemas.ts"

/**
 * Authenticates public API requests using `Authorization: Bearer <api token>`
 * and provides the `CurrentUser` that owns the token.
 */
export class ApiKeyAuth extends HttpApiMiddleware.Service<ApiKeyAuth, {
  provides: CurrentUser
}>()("@lamatic/ApiKeyAuth", {
  error: Unauthorized,
  security: {
    bearer: HttpApiSecurity.bearer.pipe(
      HttpApiSecurity.annotate(
        OpenApi.Description,
        "An API token created in the Lamatic app, sent as `Authorization: Bearer <token>`."
      )
    )
  }
}) {}

export class WorkflowsGroup extends HttpApiGroup.make("workflows")
  .add(
    HttpApiEndpoint.get("list", "/workflows", {
      success: Schema.Array(Workflow).annotate({ description: "The workflows of the token's owner." })
    })
      .annotate(OpenApi.Summary, "List workflows")
      .annotate(OpenApi.Description, "Lists every workflow owned by the user the API token belongs to."),
    HttpApiEndpoint.get("get", "/workflows/:id", {
      params: { id: WorkflowId },
      success: Workflow.annotate({ description: "The workflow." }),
      error: WorkflowNotFound
    })
      .annotate(OpenApi.Summary, "Get a workflow")
      .annotate(OpenApi.Description, "Returns a single workflow by its ID."),
    HttpApiEndpoint.post("run", "/workflows/:id/runs", {
      params: { id: WorkflowId },
      payload: RunWorkflowInput,
      success: WorkflowRun.annotate({ description: "The completed run, with its output and trace." }),
      error: WorkflowNotFound
    })
      .annotate(OpenApi.Summary, "Run a workflow")
      .annotate(
        OpenApi.Description,
        "Runs the workflow on the given input text, applying its steps in order, and records the run."
      )
  )
  .middleware(ApiKeyAuth)
  .prefix("/v1")
  .annotate(OpenApi.Description, "Read and run your workflows.")
{}

/** The public HTTP API used by the SDK. */
export class LamaticApi extends HttpApi.make("LamaticApi")
  .add(WorkflowsGroup)
  .annotate(OpenApi.Title, "Lamatic API")
  .annotate(OpenApi.Version, "1.0.0")
  .annotate(
    OpenApi.Description,
    "The public HTTP API of Lamatic. Authenticate every request with an API token: `Authorization: Bearer <token>`."
  )
{}
