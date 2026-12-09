import { AuthMiddleware, CurrentSession, CurrentUser, LamaticRpcs, Unauthorized } from "@lamatic/shared"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ApiTokens } from "../services/ApiTokens.ts"
import { Auth } from "../services/Auth.ts"
import { Workflows } from "../services/Workflows.ts"
import { withUser } from "./CurrentUser.ts"

/** Extracts the token from an `Authorization: Bearer <token>` header. */
export const bearerToken = (header: string | undefined): string | undefined => {
  const match = header?.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim()
}

/** Server side of `AuthMiddleware`: resolves the session token to a user. */
export const AuthMiddlewareLive = Layer.effect(AuthMiddleware)(
  Effect.gen(function*() {
    const auth = yield* Auth
    return (effect, { headers }) =>
      Effect.gen(function*() {
        const token = bearerToken(headers["authorization"])
        if (!token) return yield* new Unauthorized({ message: "Missing session token" })
        const { sessionId, user } = yield* auth.authenticateSession(token)
        return yield* effect.pipe(
          Effect.provideService(CurrentUser, user),
          Effect.provideService(CurrentSession, { id: sessionId })
        )
      })
  })
)

export const RpcHandlersLive = LamaticRpcs.toLayer(
  Effect.gen(function*() {
    const auth = yield* Auth
    const workflows = yield* Workflows
    const apiTokens = yield* ApiTokens

    return LamaticRpcs.of({
      Signup: (input) => auth.signup(input),
      Login: (input) => auth.login(input),
      Logout: () =>
        Effect.gen(function*() {
          const session = yield* CurrentSession
          yield* auth.logout(session.id)
        }),
      Me: () => withUser(Effect.succeed),
      ListWorkflows: () => withUser((user) => workflows.list(user.id)),
      CreateWorkflow: (input) => withUser((user) => workflows.create({ userId: user.id, input })),
      GetWorkflow: ({ id }) => withUser((user) => workflows.get({ userId: user.id, id })),
      ListRuns: ({ workflowId }) =>
        withUser((user) => workflows.listRuns({ userId: user.id, id: workflowId })),
      ListApiTokens: () => withUser((user) => apiTokens.list(user.id)),
      CreateApiToken: ({ name }) => withUser((user) => apiTokens.create({ userId: user.id, name })),
      RevokeApiToken: ({ id }) => withUser((user) => apiTokens.revoke({ userId: user.id, id }))
    })
  })
)
