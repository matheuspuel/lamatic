import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import * as State from "alchemy/State"
import * as Effect from "effect/Effect"
import Api from "./apps/server/src/worker.ts"

/**
 * Infrastructure for one stage (`prod`, `pr-<number>`, `dev_<user>`, ...):
 *
 * - `Api`: Cloudflare Worker serving Effect RPC + the public HTTP API, backed by D1.
 * - `Web`: the React app (Vite), deployed as a static-assets Worker.
 *
 * State is kept in the Cloudflare state store (bootstrapped once per account
 * with `pnpm alchemy state bootstrap`). Set `ALCHEMY_LOCAL_STATE=1` to keep
 * state on disk in `.alchemy/` instead — used by the e2e tests, which only run
 * the stack locally with `alchemy dev`.
 */
export default Alchemy.Stack(
  "lamatic",
  {
    providers: Cloudflare.providers(),
    state: process.env.ALCHEMY_LOCAL_STATE === "1" ? State.localState() : Cloudflare.state()
  },
  Effect.gen(function*() {
    const api = yield* Api

    const web = yield* Cloudflare.Website.Vite("Web", {
      rootDir: "apps/web",
      dev: { port: 5173, strictPort: true },
      env: {
        VITE_API_URL: api.url.as<string>()
      }
    })

    return {
      apiUrl: api.url,
      webUrl: web.url
    }
  })
)
