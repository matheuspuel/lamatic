import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/** PBKDF2 iterations. 100k is the maximum supported by Cloudflare Workers. */
const ITERATIONS = 100_000
const SALT_BYTES = 16
const KEY_BITS = 256

const encoder = new TextEncoder()

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const fromBase64Url = (value: string): Uint8Array => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/")
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("")

const timingSafeEqual = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

const derive = (
  { password, salt, iterations }: { readonly password: string; readonly salt: Uint8Array; readonly iterations: number }
) =>
  Effect.promise(async () => {
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"])
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: salt as Uint8Array<ArrayBuffer>, iterations },
      key,
      KEY_BITS
    )
    return new Uint8Array(bits)
  })

const make = {
  /** Hashes a password as `pbkdf2$<iterations>$<salt>$<hash>`. */
  hashPassword: (password: string) =>
    Effect.gen(function*() {
      const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
      const hash = yield* derive({ password, salt, iterations: ITERATIONS })
      return `pbkdf2$${ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`
    }),

  verifyPassword: ({ password, stored }: { readonly password: string; readonly stored: string }) =>
    Effect.gen(function*() {
      const [scheme, iterations, salt, hash] = stored.split("$")
      if (scheme !== "pbkdf2" || !iterations || !salt || !hash) return false
      const expected = fromBase64Url(hash)
      const actual = yield* derive({ password, salt: fromBase64Url(salt), iterations: Number(iterations) })
      return timingSafeEqual(actual, expected)
    }),

  /** A random, URL-safe secret token with a recognizable prefix. */
  generateToken: (prefix: string) =>
    Effect.sync(() => `${prefix}${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`),

  /** Tokens are stored as SHA-256 hashes, never in plaintext. */
  sha256: (value: string) =>
    Effect.promise(() => crypto.subtle.digest("SHA-256", encoder.encode(value))).pipe(Effect.map(toHex)),

  randomId: Effect.sync(() => crypto.randomUUID())
}

export class Crypto extends Context.Service<Crypto, typeof make>()("@lamatic/server/Crypto") {
  static readonly layer = Layer.succeed(Crypto)(make)
}
