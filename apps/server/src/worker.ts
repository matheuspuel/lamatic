import * as Cloudflare from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as HttpRouter from "effect/http/HttpRouter"
import { AppLive } from "./App.ts"
import { Database } from "./Database.ts"

/**
 * The API Worker: serves Effect RPC at `/rpc` (web client) and the public
 * HTTP API at `/v1/*` (SDK), backed by D1.
 */
export default Cloudflare.Worker(
  "Api",
  {
    main: import.meta.url,
    compatibility: { flags: ["nodejs_compat"] },
    // `alchemy dev` serves the API here (the e2e tests rely on fixed ports).
    dev: { port: 1337, strictPort: true }
  },
  Effect.gen(function*() {
    // Construction phase: runs once per isolate (and at deploy time to
    // collect bindings).
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
    const fetch = yield* HttpRouter.toHttpEffect(AppLive.pipe(Layer.provide(SQL.D1Layer(d1))))
    return { fetch }
  }).pipe(Effect.provide(Cloudflare.D1.QueryDatabaseBinding))
)
