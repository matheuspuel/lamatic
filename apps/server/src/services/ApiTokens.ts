import {
  type ApiTokenId,
  ApiTokenInfo,
  ApiTokenNotFound,
  CreatedApiToken,
  type UserId
} from "@lamatic/shared"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"
import { Crypto } from "./Crypto.ts"

export const API_TOKEN_PREFIX = "lmt_"

interface ApiTokenRow {
  readonly id: string
  readonly name: string
  readonly token_prefix: string
  readonly created_at: string
  readonly last_used_at: string | null
}

const toInfo = (row: ApiTokenRow) =>
  new ApiTokenInfo({
    id: row.id as ApiTokenId,
    name: row.name,
    prefix: row.token_prefix,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at
  })

/** API tokens used by the SDK / HTTP API. Only SHA-256 hashes are stored. */
const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const crypto = yield* Crypto

  const list = Effect.fn("ApiTokens.list")(function*(userId: UserId) {
    const rows = yield* sql<ApiTokenRow>`SELECT id, name, token_prefix, created_at, last_used_at
      FROM api_tokens WHERE user_id = ${userId} AND revoked_at IS NULL
      ORDER BY created_at DESC, id`
    return rows.map(toInfo)
  }, Effect.catchTag("SqlError", Effect.die))

  const create = Effect.fn("ApiTokens.create")(function*({ userId, name }: { readonly userId: UserId; readonly name: string }) {
    const token = yield* crypto.generateToken(API_TOKEN_PREFIX)
    const tokenHash = yield* crypto.sha256(token)
    const id = yield* crypto.randomId
    const createdAt = (yield* DateTime.nowAsDate).toISOString()
    const prefix = token.slice(0, API_TOKEN_PREFIX.length + 6)
    yield* sql`INSERT INTO api_tokens (id, user_id, name, token_prefix, token_hash, created_at)
      VALUES (${id}, ${userId}, ${name}, ${prefix}, ${tokenHash}, ${createdAt})`
    return new CreatedApiToken({
      token,
      info: toInfo({ id, name, token_prefix: prefix, created_at: createdAt, last_used_at: null })
    })
  }, Effect.catchTag("SqlError", Effect.die))

  const revoke = Effect.fn("ApiTokens.revoke")(function*({ userId, id }: { readonly userId: UserId; readonly id: ApiTokenId }) {
    const [row] = yield* sql<{ id: string }>`SELECT id FROM api_tokens
      WHERE id = ${id} AND user_id = ${userId} AND revoked_at IS NULL`
    if (!row) return yield* new ApiTokenNotFound({ tokenId: id })
    const now = (yield* DateTime.nowAsDate).toISOString()
    yield* sql`UPDATE api_tokens SET revoked_at = ${now} WHERE id = ${id} AND user_id = ${userId}`
  }, Effect.catchTag("SqlError", Effect.die))

  return { list, create, revoke } as const
})

export class ApiTokens extends Context.Service<ApiTokens, Effect.Success<typeof make>>()("@lamatic/server/ApiTokens") {
  static readonly layer = Layer.effect(ApiTokens)(make)
}
