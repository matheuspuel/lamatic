import { CurrentUser, type User } from "@lamatic/shared"
import * as Effect from "effect/Effect"

/** Runs `f` with the authenticated user provided by the auth middleware. */
export const withUser = <A, E, R>(f: (user: User) => Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const user = yield* CurrentUser
    return yield* f(user)
  })
