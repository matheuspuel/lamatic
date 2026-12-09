import * as Schema from "effect/Schema"

/** ISO-8601 timestamp string, as stored in the database and sent over the wire. */
export const Timestamp = Schema.String.annotate({
  title: "Timestamp",
  description: "ISO-8601 timestamp in UTC.",
  format: "date-time",
  examples: ["2026-01-15T12:34:56.789Z"]
})

export const UserId = Schema.String.annotate({
  description: "Unique identifier of a user.",
  format: "uuid",
  examples: ["0b5c1f9e-3d2a-4c7b-9e1f-6a8d2b4c7e10"]
}).pipe(Schema.brand("UserId"))
export type UserId = typeof UserId.Type

export const WorkflowId = Schema.String.annotate({
  description: "Unique identifier of a workflow.",
  format: "uuid",
  examples: ["7d2f4a1c-8b3e-4f5a-9c6d-1e2b3a4c5d6e"]
}).pipe(Schema.brand("WorkflowId"))
export type WorkflowId = typeof WorkflowId.Type

export const WorkflowRunId = Schema.String.annotate({
  description: "Unique identifier of a workflow run.",
  format: "uuid",
  examples: ["c4e8a2b6-1f3d-4a5c-8e7b-9d0f1a2b3c4d"]
}).pipe(Schema.brand("WorkflowRunId"))
export type WorkflowRunId = typeof WorkflowRunId.Type

export const ApiTokenId = Schema.String.annotate({
  description: "Unique identifier of an API token.",
  format: "uuid",
  examples: ["e1a2b3c4-d5e6-4f70-8a9b-0c1d2e3f4a5b"]
}).pipe(Schema.brand("ApiTokenId"))
export type ApiTokenId = typeof ApiTokenId.Type

export const Email = Schema.String.check(
  Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: "Invalid email address" })
).annotate({ description: "Email address.", format: "email", examples: ["ada@example.com"] })

export const Password = Schema.String.check(
  Schema.isMinLength(8, { message: "Password must have at least 8 characters" })
).annotate({ description: "Password, at least 8 characters long.", format: "password", writeOnly: true })

export class User extends Schema.Class<User>("User")(
  Schema.Struct({
    id: UserId,
    email: Schema.String.annotate({
      description: "Email address, normalized to lowercase.",
      examples: ["ada@example.com"]
    }),
    createdAt: Timestamp.annotate({ description: "When the user signed up." })
  }).annotate({
    identifier: "User",
    description: "A Lamatic user account."
  })
) {}

// ---------------------------------------------------------------------------
// Workflows (dummy engine: a list of text transformation steps)
// ---------------------------------------------------------------------------

export const WorkflowStep = Schema.Union([
  Schema.Struct({ type: Schema.Literal("uppercase") }).annotate({
    title: "Uppercase",
    description: "Converts the text to uppercase."
  }),
  Schema.Struct({ type: Schema.Literal("lowercase") }).annotate({
    title: "Lowercase",
    description: "Converts the text to lowercase."
  }),
  Schema.Struct({ type: Schema.Literal("reverse") }).annotate({
    title: "Reverse",
    description: "Reverses the characters of the text."
  }),
  Schema.Struct({
    type: Schema.Literal("prefix"),
    value: Schema.String.annotate({ description: "Text to prepend.", examples: ["Hello, "] })
  }).annotate({
    title: "Prefix",
    description: "Prepends `value` to the text."
  }),
  Schema.Struct({
    type: Schema.Literal("suffix"),
    value: Schema.String.annotate({ description: "Text to append.", examples: ["!"] })
  }).annotate({
    title: "Suffix",
    description: "Appends `value` to the text."
  })
]).annotate({
  identifier: "WorkflowStep",
  description: "A text transformation step, selected by its `type`."
})
export type WorkflowStep = typeof WorkflowStep.Type

export const WorkflowSteps = Schema.Array(WorkflowStep).annotate({
  description: "Steps applied in order to the input text.",
  examples: [[{ type: "uppercase" }, { type: "suffix", value: "!" }]]
})

export const WorkflowName = Schema.String.check(
  Schema.isMinLength(1, { message: "Name is required" }),
  Schema.isMaxLength(100, { message: "Name must have at most 100 characters" })
).annotate({ description: "Name of the workflow, 1 to 100 characters.", examples: ["Shout"] })

export class Workflow extends Schema.Class<Workflow>("Workflow")(
  Schema.Struct({
    id: WorkflowId,
    name: Schema.String.annotate({ description: "Name of the workflow.", examples: ["Shout"] }),
    steps: WorkflowSteps,
    createdAt: Timestamp.annotate({ description: "When the workflow was created." })
  }).annotate({
    identifier: "Workflow",
    description: "A workflow: a named list of steps that transform input text."
  })
) {}

export class CreateWorkflowInput extends Schema.Opaque<CreateWorkflowInput>()(Schema.Struct({
  name: WorkflowName,
  steps: WorkflowSteps
}).annotate({ identifier: "CreateWorkflowInput", description: "Input for creating a workflow." })) {}

export class RunWorkflowInput extends Schema.Opaque<RunWorkflowInput>()(Schema.Struct({
  text: Schema.String.annotate({ description: "Input text the workflow steps are applied to.", examples: ["hello"] })
}).annotate({ identifier: "RunWorkflowInput", description: "Input for running a workflow." })) {}

export class WorkflowRun extends Schema.Class<WorkflowRun>("WorkflowRun")(
  Schema.Struct({
    id: WorkflowRunId,
    workflowId: WorkflowId.annotate({ description: "The workflow that was run." }),
    input: Schema.String.annotate({ description: "Input text of the run.", examples: ["hello"] }),
    output: Schema.String.annotate({ description: "Text produced by applying every step.", examples: ["HELLO!"] }),
    trace: Schema.Array(Schema.String).annotate({
      description: "The steps applied, in order, one entry per step.",
      examples: [["uppercase", "suffix(\"!\")"]]
    }),
    createdAt: Timestamp.annotate({ description: "When the run happened." })
  }).annotate({
    identifier: "WorkflowRun",
    description: "The result of running a workflow on some input text."
  })
) {}

// ---------------------------------------------------------------------------
// API tokens
// ---------------------------------------------------------------------------

export class ApiTokenInfo extends Schema.Class<ApiTokenInfo>("ApiTokenInfo")(
  Schema.Struct({
    id: ApiTokenId,
    name: Schema.String.annotate({ description: "Name given to the token.", examples: ["CI"] }),
    /** First characters of the token, safe to display. */
    prefix: Schema.String.annotate({
      description: "First characters of the token, safe to display.",
      examples: ["lmt_a1b2c3"]
    }),
    createdAt: Timestamp.annotate({ description: "When the token was created." }),
    lastUsedAt: Schema.NullOr(Timestamp).annotate({ description: "When the token was last used, or `null` if never." })
  }).annotate({
    identifier: "ApiTokenInfo",
    description: "An API token, without its secret value."
  })
) {}

export class CreatedApiToken extends Schema.Class<CreatedApiToken>("CreatedApiToken")(
  Schema.Struct({
    info: ApiTokenInfo,
    /** The plaintext token. Only returned once, at creation time. */
    token: Schema.String.annotate({ description: "The plaintext token. Only returned once, at creation time." })
  }).annotate({
    identifier: "CreatedApiToken",
    description: "A newly created API token, including its secret value."
  })
) {}

export class AuthSession extends Schema.Class<AuthSession>("AuthSession")(
  Schema.Struct({
    token: Schema.String.annotate({ description: "Session token for the web client." }),
    user: User
  }).annotate({
    identifier: "AuthSession",
    description: "A logged-in session."
  })
) {}
