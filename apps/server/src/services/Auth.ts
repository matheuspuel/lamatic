import { AuthSession, EmailTaken, InvalidCredentials, Unauthorized, User, type UserId } from "@lamatic/shared"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlClient from "effect/sql/SqlClient"
import { Crypto } from "./Crypto.ts"

const SESSION_TOKEN_PREFIX = "lms_"
const SESSION_TTL_DAYS = 30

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
    const now = yield* DateTime.now
    const expiresAt = DateTime.formatIso(DateTime.add(now, { days: SESSION_TTL_DAYS }))
    yield* sql`INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
      VALUES (${id}, ${user.id}, ${tokenHash}, ${expiresAt}, ${DateTime.formatIso(now)})`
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
    const createdAt = (yield* DateTime.nowAsDate).toISOString()
    yield* sql`INSERT INTO users (id, email, password_hash, created_at)
      VALUES (${id}, ${email}, ${passwordHash}, ${createdAt})`
    return yield* createSession(toUser({ id, email, created_at: createdAt }))
  }, Effect.catchTag("SqlError", Effect.die))

  const login = Effect.fn("Auth.login")(function*(input: { readonly email: string; readonly password: string }) {
    const [row] = yield* sql<UserRow>`SELECT * FROM users WHERE email = ${normalizeEmail(input.email)}`
    const valid = row ? yield* crypto.verifyPassword({ password: input.password, stored: row.password_hash }) : false
    if (!row || !valid) {
      return yield* new InvalidCredentials({ message: "Invalid email or password" })
    }
    return yield* createSession(toUser(row))
  }, Effect.catchTag("SqlError", Effect.die))

  const logout = Effect.fn("Auth.logout")(function*(sessionId: string) {
    yield* sql`DELETE FROM sessions WHERE id = ${sessionId}`
  }, Effect.catchTag("SqlError", Effect.die))

  const unauthorized = new Unauthorized({ message: "Missing or invalid credentials" })

  /** Resolves a session token to its session id and user. */
  const authenticateSession = Effect.fn("Auth.authenticateSession")(function*(token: string) {
    const tokenHash = yield* crypto.sha256(token)
    const now = (yield* DateTime.nowAsDate).toISOString()
    const [row] = yield* sql<UserRow & { session_id: string }>`SELECT users.*, sessions.id AS session_id
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token_hash = ${tokenHash} AND sessions.expires_at > ${now}`
    if (!row) return yield* unauthorized
    return { sessionId: row.session_id, user: toUser(row) }
  }, Effect.catchTag("SqlError", Effect.die))

  const userForApiToken = Effect.fn("Auth.userForApiToken")(function*(token: string) {
    const tokenHash = yield* crypto.sha256(token)
    const [row] = yield* sql<UserRow & { token_id: string }>`SELECT users.*, api_tokens.id AS token_id
      FROM api_tokens JOIN users ON users.id = api_tokens.user_id
      WHERE api_tokens.token_hash = ${tokenHash} AND api_tokens.revoked_at IS NULL`
    if (!row) return yield* unauthorized
    const now = (yield* DateTime.nowAsDate).toISOString()
    yield* sql`UPDATE api_tokens SET last_used_at = ${now} WHERE id = ${row.token_id}`
    return toUser(row)
  }, Effect.catchTag("SqlError", Effect.die))

  return { signup, login, logout, authenticateSession, userForApiToken } as const
})

export class Auth extends Context.Service<Auth, Effect.Success<typeof make>>()("@lamatic/server/Auth") {
  static readonly layer = Layer.effect(Auth)(make)
}
