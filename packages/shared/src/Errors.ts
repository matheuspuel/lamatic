import * as Schema from "effect/Schema"

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  { message: Schema.String.annotate({ description: "Why the request was rejected." }) },
  { httpApiStatus: 401, description: "The credentials are missing or invalid." }
) {}

export class InvalidCredentials extends Schema.TaggedError<InvalidCredentials>()(
  "InvalidCredentials",
  { message: Schema.String },
  { httpApiStatus: 401, description: "The email or password is wrong." }
) {}

export class EmailTaken extends Schema.TaggedError<EmailTaken>()(
  "EmailTaken",
  { message: Schema.String },
  { httpApiStatus: 409, description: "An account with this email already exists." }
) {}

export class WorkflowNotFound extends Schema.TaggedError<WorkflowNotFound>()(
  "WorkflowNotFound",
  { workflowId: Schema.String.annotate({ description: "The ID that was requested." }) },
  { httpApiStatus: 404, description: "No workflow with this ID exists for the current user." }
) {}

export class ApiTokenNotFound extends Schema.TaggedError<ApiTokenNotFound>()(
  "ApiTokenNotFound",
  { tokenId: Schema.String },
  { httpApiStatus: 404, description: "No API token with this ID exists for the current user." }
) {}
