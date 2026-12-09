import { AuthMiddleware, CurrentSession, CurrentUser, LamaticRpcs, Unauthorized } from "@lamatic/shared"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ApiTokens } from "../services/ApiTokens.ts"
import { Auth } from "../services/Auth.ts"
import { Workflows } from "../services/Workflows.ts"
import { withUser } from "./CurrentUser.ts"
import { dieOnUnexpected } from "./Unexpected.ts"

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
        const { sessionId, user } = yield* dieOnUnexpected(auth.authenticateSession(token))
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
      Signup: (input) => dieOnUnexpected(auth.signup(input)),
      Login: (input) => dieOnUnexpected(auth.login(input)),
      Logout: () =>
        Effect.gen(function*() {
          const session = yield* CurrentSession
          yield* auth.logout(session.id)
        }).pipe(dieOnUnexpected),
      Me: () => withUser(Effect.succeed),
      ListWorkflows: () => withUser((user) => dieOnUnexpected(workflows.list(user.id))),
      CreateWorkflow: (input) => withUser((user) => dieOnUnexpected(workflows.create({ userId: user.id, input }))),
      GetWorkflow: ({ id }) => withUser((user) => dieOnUnexpected(workflows.get({ userId: user.id, id }))),
      ListRuns: ({ workflowId }) =>
        withUser((user) => dieOnUnexpected(workflows.listRuns({ userId: user.id, id: workflowId }))),
      ListApiTokens: () => withUser((user) => dieOnUnexpected(apiTokens.list(user.id))),
      CreateApiToken: ({ name }) => withUser((user) => dieOnUnexpected(apiTokens.create({ userId: user.id, name }))),
      RevokeApiToken: ({ id }) => withUser((user) => dieOnUnexpected(apiTokens.revoke({ userId: user.id, id })))
    })
  })
)
