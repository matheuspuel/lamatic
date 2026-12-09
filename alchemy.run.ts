import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import * as State from "alchemy/State"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import Api from "./apps/server/src/worker.ts"

/**
 * Infrastructure for one stage (`prod`, `pr-<number>`, `dev_<user>`, ...):
 *
 * - `Api`: Cloudflare Worker serving Effect RPC + the public HTTP API, backed by D1.
 * - `Web`: the React app (Vite), deployed as a static-assets Worker.
 * - On pull requests (CI): a comment on the PR with the preview URLs.
 *
 * State is kept in the Cloudflare state store (bootstrapped once per account
 * with `pnpm alchemy state bootstrap`). Set `ALCHEMY_LOCAL_STATE=1` to keep
 * state on disk in `.alchemy/` instead — used by the e2e tests, which only run
 * the stack locally with `alchemy dev`.
 */
export default Alchemy.Stack(
  "lamatic",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: process.env.ALCHEMY_LOCAL_STATE === "1" ? State.localState() : Cloudflare.state()
  },
  Effect.gen(function*() {
    const stage = yield* Alchemy.Stage
    const api = yield* Api

    const web = yield* Cloudflare.Website.Vite("Web", {
      // Fixed name in production (https://lamatic.matheuspuel.workers.dev);
      // other stages keep Alchemy's derived per-stage name so they don't collide.
      ...(stage === "prod" ? { name: "lamatic" } : {}),
      rootDir: "apps/web",
      dev: { port: 5173, strictPort: true },
      env: {
        VITE_API_URL: api.url.as<string>()
      }
    })

    // Preview comment on the pull request. CI sets `PULL_REQUEST` (and GitHub
    // Actions sets `GITHUB_REPOSITORY` and provides `GITHUB_TOKEN`). The
    // logical id is stable, so every push updates the same comment in place.
    const pullRequest = process.env.PULL_REQUEST
    const [owner, repository] = (process.env.GITHUB_REPOSITORY ?? "").split("/")
    if (pullRequest && owner && repository) {
      const commit = process.env.PR_HEAD_SHA?.slice(0, 7) ?? "unknown"
      yield* GitHub.Comment("preview-comment", {
        owner,
        repository,
        issueNumber: Number(pullRequest),
        body: Output.interpolate`
          ## Preview deployed: \`${stage}\`

          | | URL |
          |---|---|
          | Web | ${web.url} |
          | API | ${api.url} |

          Built from commit ${commit}

          ---
          _This comment updates automatically with each push._
        `
      })
    }

    return {
      apiUrl: api.url,
      webUrl: web.url
    }
  })
)
