/**
 * One-off "GitHub" stack: mints the scoped Cloudflare API token that CI deploys
 * with, and pushes it and the account ID to this repository's GitHub Actions
 * settings.
 *
 * Deploy it with the `admin` profile, whose Cloudflare credential can create
 * API tokens and whose GitHub credential can write repository secrets:
 *
 *   pnpm run deploy:github
 *
 * Re-run it only to rotate the token or change its permissions. See the
 * "One-time setup" section of the README.
 */
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

const owner = "matheuspuel"
const repository = "lamatic"

export default Alchemy.Stack(
  "lamatic-github",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: Cloudflare.state()
  },
  Effect.gen(function*() {
    // The account of the profile we deploy with; no CLOUDFLARE_ACCOUNT_ID needed.
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment

    // Least-privilege token for `alchemy deploy` / `alchemy destroy` in CI:
    // - Workers Scripts: the Api and Web Workers (and the state store Worker)
    // - D1: the database and its migrations
    // - Secrets Store + Account Settings: read the Cloudflare state store
    // - Workers Tail: stream logs
    const ciToken = yield* Cloudflare.ApiToken.AccountApiToken("CIToken", {
      name: "lamatic-ci",
      accountId,
      policies: [
        {
          effect: "allow",
          permissionGroups: [
            "Workers Scripts Write",
            "D1 Write",
            "Secrets Store Write",
            "Account Settings Write",
            "Workers Tail Read"
          ],
          resources: { [`com.cloudflare.api.account.${accountId}`]: "*" }
        }
      ]
    })

    // The token is sensitive: an encrypted Actions secret (`secrets.*`).
    yield* GitHub.Secret("cf-api-token", {
      owner,
      repository,
      name: "CLOUDFLARE_API_TOKEN",
      value: ciToken.value
    })

    // The account ID isn't sensitive: a plain Actions variable (`vars.*`).
    yield* GitHub.Variable("cf-account-id", {
      owner,
      repository,
      name: "CLOUDFLARE_ACCOUNT_ID",
      value: accountId
    })

    return { tokenId: ciToken.tokenId, accountId }
  })
)
