import { ApiKeyAuth, CurrentUser, LamaticApi } from "@lamatic/shared"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Auth } from "../services/Auth.ts"
import { Workflows } from "../services/Workflows.ts"
import { withUser } from "./CurrentUser.ts"

/** Server side of `ApiKeyAuth`: resolves the API token to its owner. */
export const ApiKeyAuthLive = Layer.effect(ApiKeyAuth)(
  Effect.gen(function*() {
    const auth = yield* Auth
    return {
      bearer: (httpEffect, { credential }) =>
        Effect.flatMap(
          auth.userForApiToken(Redacted.value(credential)),
          (user) => Effect.provideService(httpEffect, CurrentUser, user)
        )
    }
  })
)

export const WorkflowsApiLive = HttpApiBuilder.group(
  LamaticApi,
  "workflows",
  Effect.fnUntraced(function*(handlers) {
    const workflows = yield* Workflows
    return handlers
      .handle("list", () => withUser((user) => workflows.list(user.id)))
      .handle("get", ({ params }) => withUser((user) => workflows.get({ userId: user.id, id: params.id })))
      .handle("run", ({ params, payload }) =>
        withUser((user) => workflows.run({ userId: user.id, id: params.id, text: payload.text })))
  })
)
