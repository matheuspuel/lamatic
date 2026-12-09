import * as Cloudflare from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as HttpRouter from "effect/http/HttpRouter"
import { AppLive } from "./App.ts"
import { Database } from "./Database.ts"

/**
 * The API Worker: serves Effect RPC at `/rpc` (web client) and the public
 * HTTP API at `/v1/*` (SDK), backed by D1.
 */
export default Cloudflare.Worker(
  "Api",
  Effect.map(Effect.serviceOption(Alchemy.Stage), (stage) => ({
    // Fixed name in production (https://lamatic-api.<subdomain>.workers.dev);
    // other stages keep Alchemy's derived per-stage name so they don't collide.
    ...(Option.contains(stage, "prod") ? { name: "lamatic-api" } : {}),
    main: import.meta.url,
    // `alchemy dev` serves the API here (the e2e tests rely on fixed ports).
    dev: { port: 1337, strictPort: true }
  })),
  Effect.gen(function*() {
    // Construction phase: runs once per isolate (and at deploy time to
    // collect bindings).
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
    const fetch = yield* HttpRouter.toHttpEffect(AppLive.pipe(Layer.provide(SQL.D1Layer(d1))))
    return { fetch }
  }).pipe(Effect.provide(Cloudflare.D1.QueryDatabaseBinding))
)
