import * as Effect from "effect/Effect"
import { CryptoError } from "effect/crypto"
import * as Schema from "effect/Schema"
import * as SqlError from "effect/sql/SqlError"

/**
 * Infrastructure failures (database, crypto, decoding stored data) that a
 * client can neither cause nor recover from. Services keep them in their error
 * channel; the handlers turn them into defects at the edge of the app.
 */
export type UnexpectedError = SqlError.SqlError | CryptoError.CryptoError | Schema.SchemaError

const isUnexpectedError = (error: unknown): error is UnexpectedError =>
  SqlError.isSqlError(error) || CryptoError.isCryptoError(error) || Schema.isSchemaError(error)

/** Turns the `UnexpectedError`s of `self` into defects, keeping its domain errors. */
export const dieOnUnexpected = <A, E, R>(
  self: Effect.Effect<A, E, R>
): Effect.Effect<A, Exclude<E, Extract<E, UnexpectedError>>, R> =>
  Effect.catchIf(
    self,
    (error): error is Extract<E, UnexpectedError> => isUnexpectedError(error),
    Effect.die,
    Effect.fail
  )
