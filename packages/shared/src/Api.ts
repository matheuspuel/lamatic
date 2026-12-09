import * as Schema from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import * as HttpApiSecurity from "effect/http-api/HttpApiSecurity"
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
  security: { bearer: HttpApiSecurity.bearer }
}) {}

export class WorkflowsGroup extends HttpApiGroup.make("workflows")
  .add(
    HttpApiEndpoint.get("list", "/workflows", {
      success: Schema.Array(Workflow)
    }),
    HttpApiEndpoint.get("get", "/workflows/:id", {
      params: { id: WorkflowId },
      success: Workflow,
      error: WorkflowNotFound
    }),
    HttpApiEndpoint.post("run", "/workflows/:id/runs", {
      params: { id: WorkflowId },
      payload: RunWorkflowInput,
      success: WorkflowRun,
      error: WorkflowNotFound
    })
  )
  .middleware(ApiKeyAuth)
  .prefix("/v1")
{}

/** The public HTTP API used by the SDK. */
export class LamaticApi extends HttpApi.make("LamaticApi").add(WorkflowsGroup) {}
