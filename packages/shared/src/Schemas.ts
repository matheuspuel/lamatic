import * as Schema from "effect/Schema"

/** ISO-8601 timestamp string, as stored in the database and sent over the wire. */
export const Timestamp = Schema.String

export const UserId = Schema.String.pipe(Schema.brand("UserId"))
export type UserId = typeof UserId.Type

export const WorkflowId = Schema.String.pipe(Schema.brand("WorkflowId"))
export type WorkflowId = typeof WorkflowId.Type

export const WorkflowRunId = Schema.String.pipe(Schema.brand("WorkflowRunId"))
export type WorkflowRunId = typeof WorkflowRunId.Type

export const ApiTokenId = Schema.String.pipe(Schema.brand("ApiTokenId"))
export type ApiTokenId = typeof ApiTokenId.Type

export const Email = Schema.String.check(
  Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: "Invalid email address" })
)

export const Password = Schema.String.check(
  Schema.isMinLength(8, { message: "Password must have at least 8 characters" })
)

export class User extends Schema.Class<User>("User")({
  id: UserId,
  email: Schema.String,
  createdAt: Timestamp
}) {}

// ---------------------------------------------------------------------------
// Workflows (dummy engine: a list of text transformation steps)
// ---------------------------------------------------------------------------

export const WorkflowStep = Schema.Union([
  Schema.Struct({ type: Schema.Literal("uppercase") }),
  Schema.Struct({ type: Schema.Literal("lowercase") }),
  Schema.Struct({ type: Schema.Literal("reverse") }),
  Schema.Struct({ type: Schema.Literal("prefix"), value: Schema.String }),
  Schema.Struct({ type: Schema.Literal("suffix"), value: Schema.String })
])
export type WorkflowStep = typeof WorkflowStep.Type

export const WorkflowSteps = Schema.Array(WorkflowStep)

export const WorkflowName = Schema.String.check(
  Schema.isMinLength(1, { message: "Name is required" }),
  Schema.isMaxLength(100, { message: "Name must have at most 100 characters" })
)

export class Workflow extends Schema.Class<Workflow>("Workflow")({
  id: WorkflowId,
  name: Schema.String,
  steps: WorkflowSteps,
  createdAt: Timestamp
}) {}

export const CreateWorkflowInput = Schema.Struct({
  name: WorkflowName,
  steps: WorkflowSteps
})
export type CreateWorkflowInput = typeof CreateWorkflowInput.Type

export const RunWorkflowInput = Schema.Struct({
  text: Schema.String
})
export type RunWorkflowInput = typeof RunWorkflowInput.Type

export class WorkflowRun extends Schema.Class<WorkflowRun>("WorkflowRun")({
  id: WorkflowRunId,
  workflowId: WorkflowId,
  input: Schema.String,
  output: Schema.String,
  trace: Schema.Array(Schema.String),
  createdAt: Timestamp
}) {}

// ---------------------------------------------------------------------------
// API tokens
// ---------------------------------------------------------------------------

export class ApiTokenInfo extends Schema.Class<ApiTokenInfo>("ApiTokenInfo")({
  id: ApiTokenId,
  name: Schema.String,
  /** First characters of the token, safe to display. */
  prefix: Schema.String,
  createdAt: Timestamp,
  lastUsedAt: Schema.NullOr(Timestamp)
}) {}

export class CreatedApiToken extends Schema.Class<CreatedApiToken>("CreatedApiToken")({
  info: ApiTokenInfo,
  /** The plaintext token. Only returned once, at creation time. */
  token: Schema.String
}) {}

export class AuthSession extends Schema.Class<AuthSession>("AuthSession")({
  token: Schema.String,
  user: User
}) {}
