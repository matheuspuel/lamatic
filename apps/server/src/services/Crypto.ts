import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Digest, Kdf, Password, SecureRandom } from "effect/crypto"
import * as Base64Url from "effect/encoding/Base64Url"

/** PBKDF2 iterations. 100k is the maximum supported by Cloudflare Workers. */
const ITERATIONS = 100_000
const TOKEN_BYTES = 32

const PASSWORD_ALGORITHM = Kdf.pbkdf2({ hash: Digest.sha256, iterations: ITERATIONS })

const encoder = new TextEncoder()

const make = Effect.gen(function*() {
  const password = yield* Password.Password
  const digest = yield* Digest.Digest
  const random = yield* SecureRandom.SecureRandom

  return {
    /** Hashes a password as a PHC string: `$pbkdf2-sha256$i=<iterations>,l=32$<salt>$<hash>`. */
    hashPassword: (plain: string) => password.hash(plain).pipe(Effect.orDie),

    /** Checks a password against a stored PHC string. Malformed hashes never match. */
    verifyPassword: ({ password: plain, stored }: { readonly password: string; readonly stored: string }) =>
      password.verify(plain, stored).pipe(Effect.catchTag("CryptoError", () => Effect.succeed(false))),

    /** A random, URL-safe secret token with a recognizable prefix. */
    generateToken: (prefix: string) =>
      random.randomBytes(TOKEN_BYTES).pipe(Effect.map((bytes) => `${prefix}${Base64Url.encode(bytes)}`)),

    /** Tokens are stored as SHA-256 hashes, never in plaintext. */
    sha256: (value: string) => digest.digestHex(Digest.sha256, encoder.encode(value)),

    randomId: random.uuidV4()
  }
})

export class Crypto extends Context.Service<Crypto, Effect.Success<typeof make>>()("@lamatic/server/Crypto") {
  static readonly layer = Layer.effect(Crypto)(make).pipe(
    Layer.provide(Password.layer({ algorithm: PASSWORD_ALGORITHM })),
    Layer.provide([Kdf.layerWebCrypto, Digest.layerWebCrypto, SecureRandom.layerWebCrypto])
  )
}
