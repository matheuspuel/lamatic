import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { Crypto } from "../src/services/Crypto.ts"

describe("Crypto", () => {
  it.effect("hashes and verifies passwords", () =>
    Effect.gen(function*() {
      const crypto = yield* Crypto
      const hash = yield* crypto.hashPassword("correct horse battery staple")
      expect(hash).toMatch(/^\$pbkdf2-sha256\$i=100000,l=32\$[\w+/]+\$[\w+/]+$/)
      expect(yield* crypto.verifyPassword({ password: "correct horse battery staple", stored: hash })).toBe(true)
      expect(yield* crypto.verifyPassword({ password: "wrong password", stored: hash })).toBe(false)
      expect(yield* crypto.verifyPassword({ password: "anything", stored: "garbage" })).toBe(false)
    }).pipe(Effect.provide(Crypto.layer)))

  it.effect("verifies hashes in the legacy pbkdf2$ format", () =>
    Effect.gen(function*() {
      const crypto = yield* Crypto
      const stored = "pbkdf2$1000$MDEyMzQ1Njc4OWFiY2RlZg$WmMyfsmqgbTCCOw5_JVgKpV1zm38vHhVQcw9QUq1bOU"
      expect(yield* crypto.verifyPassword({ password: "legacy password", stored })).toBe(true)
      expect(yield* crypto.verifyPassword({ password: "wrong password", stored })).toBe(false)
      expect(yield* crypto.verifyPassword({ password: "anything", stored: "pbkdf2$1000$!!!$???" })).toBe(false)
      expect(yield* crypto.verifyPassword({ password: "anything", stored: "$pbkdf2-sha256$garbage" })).toBe(false)
    }).pipe(Effect.provide(Crypto.layer)))

  it.effect("uses a random salt for every hash", () =>
    Effect.gen(function*() {
      const crypto = yield* Crypto
      const a = yield* crypto.hashPassword("same password")
      const b = yield* crypto.hashPassword("same password")
      expect(a).not.toBe(b)
    }).pipe(Effect.provide(Crypto.layer)))

  it.effect("generates prefixed random tokens and stable hashes", () =>
    Effect.gen(function*() {
      const crypto = yield* Crypto
      const a = yield* crypto.generateToken("lmt_")
      const b = yield* crypto.generateToken("lmt_")
      expect(a).toMatch(/^lmt_[\w-]{43}$/)
      expect(a).not.toBe(b)
      expect(yield* crypto.randomId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(yield* crypto.sha256(a)).toBe(yield* crypto.sha256(a))
      expect(yield* crypto.sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }).pipe(Effect.provide(Crypto.layer)))
})
