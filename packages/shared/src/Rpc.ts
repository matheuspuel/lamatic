import * as Context from "effect/Context"
import * as Schema from "effect/Schema"
import * as Rpc from "effect/rpc/Rpc"
import * as RpcGroup from "effect/rpc/RpcGroup"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import { ApiTokenNotFound, EmailTaken, InvalidCredentials, Unauthorized, WorkflowNotFound } from "./Errors.ts"
import {
  ApiTokenId,
  ApiTokenInfo,
  AuthSession,
  CreatedApiToken,
  CreateWorkflowInput,
  Email,
  Password,
  User,
  Workflow,
  WorkflowId,
  WorkflowRun
} from "./Schemas.ts"

/** The authenticated user for the current request. */
export class CurrentUser extends Context.Service<CurrentUser, User>()("@lamatic/CurrentUser") {}

/** The login session that authenticated the current request. */
export class CurrentSession extends Context.Service<CurrentSession, {
  readonly id: string
}>()("@lamatic/CurrentSession") {}

/**
 * Authenticates RPC requests using the `Authorization: Bearer <session token>`
 * header and provides the `CurrentUser` and `CurrentSession`.
 */
export class AuthMiddleware extends RpcMiddleware.Service<AuthMiddleware, {
  provides: CurrentUser | CurrentSession
}>()("@lamatic/AuthMiddleware", {
  error: Unauthorized
}) {}

/** Unauthenticated RPCs. */
export class AuthRpcs extends RpcGroup.make(
  Rpc.make("Signup", {
    payload: { email: Email, password: Password },
    success: AuthSession,
    error: EmailTaken
  }),
  Rpc.make("Login", {
    payload: { email: Schema.String, password: Schema.String },
    success: AuthSession,
    error: InvalidCredentials
  })
) {}

/** RPCs that require a logged-in user. */
export class AppRpcs extends RpcGroup.make(
  /** Ends the session that authenticated the request. */
  Rpc.make("Logout"),
  Rpc.make("Me", { success: User }),
  Rpc.make("ListWorkflows", { success: Schema.Array(Workflow) }),
  Rpc.make("CreateWorkflow", { payload: CreateWorkflowInput, success: Workflow }),
  Rpc.make("GetWorkflow", {
    payload: { id: WorkflowId },
    success: Workflow,
    error: WorkflowNotFound
  }),
  Rpc.make("ListRuns", {
    payload: { workflowId: WorkflowId },
    success: Schema.Array(WorkflowRun),
    error: WorkflowNotFound
  }),
  Rpc.make("ListApiTokens", { success: Schema.Array(ApiTokenInfo) }),
  Rpc.make("CreateApiToken", {
    payload: { name: Schema.String.check(Schema.isMinLength(1)) },
    success: CreatedApiToken
  }),
  Rpc.make("RevokeApiToken", {
    payload: { id: ApiTokenId },
    error: ApiTokenNotFound
  })
).middleware(AuthMiddleware) {}

/** Every RPC served to the web client at `/rpc`. */
export const LamaticRpcs = AuthRpcs.merge(AppRpcs)
export type LamaticRpcs = typeof LamaticRpcs
