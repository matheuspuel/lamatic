import * as Effect from "effect/Effect"
import type { SqlError } from "effect/sql/SqlError"

/**
 * Database failures are unexpected for callers (they become defects / 500s),
 * which keeps the typed error channel for domain errors only.
 */
export const dieOnSqlError = <A, E, R>(effect: Effect.Effect<A, E | SqlError, R>): Effect.Effect<A, Exclude<E, SqlError>, R> =>
  Effect.catchTag(effect as Effect.Effect<A, SqlError, R>, "SqlError", Effect.die) as Effect.Effect<A, Exclude<E, SqlError>, R>
