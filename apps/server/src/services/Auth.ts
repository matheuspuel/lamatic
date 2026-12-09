import { AuthSession, EmailTaken, InvalidCredentials, Unauthorized, User, type UserId } from "@lamatic/shared"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"
import { Crypto } from "./Crypto.ts"
import { dieOnSqlError } from "./Sql.ts"

const SESSION_TOKEN_PREFIX = "lms_"
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

interface UserRow {
  readonly id: string
  readonly email: string
  readonly password_hash: string
  readonly created_at: string
}

const toUser = (row: Pick<UserRow, "id" | "email" | "created_at">) =>
  new User({ id: row.id as UserId, email: row.email, createdAt: row.created_at })

const normalizeEmail = (email: string) => email.trim().toLowerCase()

const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const crypto = yield* Crypto

  const createSession = Effect.fn("Auth.createSession")(function*(user: User) {
    const token = yield* crypto.generateToken(SESSION_TOKEN_PREFIX)
    const tokenHash = yield* crypto.sha256(token)
    const id = yield* crypto.randomId
    const now = yield* crypto.now
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString()
    yield* sql`INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
      VALUES (${id}, ${user.id}, ${tokenHash}, ${expiresAt}, ${now.toISOString()})`
    return new AuthSession({ token, user })
  })

  const signup = Effect.fn("Auth.signup")(function*(input: { readonly email: string; readonly password: string }) {
    const email = normalizeEmail(input.email)
    const existing = yield* sql<{ id: string }>`SELECT id FROM users WHERE email = ${email}`
    if (existing.length > 0) {
      return yield* new EmailTaken({ message: "An account with this email already exists" })
    }
    const id = yield* crypto.randomId
    const passwordHash = yield* crypto.hashPassword(input.password)
    const createdAt = (yield* crypto.now).toISOString()
    yield* sql`INSERT INTO users (id, email, password_hash, created_at)
      VALUES (${id}, ${email}, ${passwordHash}, ${createdAt})`
    return yield* createSession(toUser({ id, email, created_at: createdAt }))
  })

  const login = Effect.fn("Auth.login")(function*(input: { readonly email: string; readonly password: string }) {
    const [row] = yield* sql<UserRow>`SELECT * FROM users WHERE email = ${normalizeEmail(input.email)}`
    const valid = row ? yield* crypto.verifyPassword(input.password, row.password_hash) : false
    if (!row || !valid) {
      return yield* new InvalidCredentials({ message: "Invalid email or password" })
    }
    return yield* createSession(toUser(row))
  })

  const logout = Effect.fn("Auth.logout")(function*(token: string) {
    const tokenHash = yield* crypto.sha256(token)
    yield* sql`DELETE FROM sessions WHERE token_hash = ${tokenHash}`
  })

  const unauthorized = new Unauthorized({ message: "Missing or invalid credentials" })

  const userForSession = Effect.fn("Auth.userForSession")(function*(token: string) {
    const tokenHash = yield* crypto.sha256(token)
    const now = (yield* crypto.now).toISOString()
    const [row] = yield* sql<UserRow>`SELECT users.* FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ${tokenHash} AND sessions.expires_at > ${now}`
    if (!row) return yield* unauthorized
    return toUser(row)
  })

  const userForApiToken = Effect.fn("Auth.userForApiToken")(function*(token: string) {
    const tokenHash = yield* crypto.sha256(token)
    const [row] = yield* sql<UserRow & { token_id: string }>`SELECT users.*, api_tokens.id AS token_id
      FROM api_tokens JOIN users ON users.id = api_tokens.user_id
      WHERE api_tokens.token_hash = ${tokenHash} AND api_tokens.revoked_at IS NULL`
    if (!row) return yield* unauthorized
    const now = (yield* crypto.now).toISOString()
    yield* sql`UPDATE api_tokens SET last_used_at = ${now} WHERE id = ${row.token_id}`
    return toUser(row)
  })

  return {
    signup: (input: { readonly email: string; readonly password: string }) => dieOnSqlError(signup(input)),
    login: (input: { readonly email: string; readonly password: string }) => dieOnSqlError(login(input)),
    logout: (token: string) => dieOnSqlError(logout(token)),
    userForSession: (token: string) => dieOnSqlError(userForSession(token)),
    userForApiToken: (token: string) => dieOnSqlError(userForApiToken(token))
  } as const
})

export class Auth extends Context.Service<Auth, Effect.Success<typeof make>>()("@lamatic/server/Auth") {
  static readonly layer = Layer.effect(Auth)(make)
}
