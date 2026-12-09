# Lamatic

Build AI workflows in the browser, then run them from your code through the HTTP API or the TypeScript SDK.

**Production:** https://lamatic.matheuspuel.workers.dev

**HTTP API docs:** https://lamatic-api.matheuspuel.workers.dev/v1/docs

> **Status:** scaffold. A workflow is currently a list of text transformation steps (`uppercase`, `suffix`, ...). The dummy engine in `packages/shared/src/Engine.ts` is where real AI steps will go.

## Architecture

```
apps/
  server/   @lamatic/server  Cloudflare Worker: Effect RPC (/rpc) + HTTP API (/v1) + D1
  web/      @lamatic/web     React + Vite + Tailwind + TanStack Query, talks Effect RPC
packages/
  shared/   @lamatic/shared  Contracts: schemas, errors, RPC group, HttpApi, workflow engine
  sdk/      @lamatic/sdk     TypeScript SDK (Effect service + Promise client) over the HTTP API
e2e/        @lamatic/e2e     Playwright tests
alchemy.run.ts               Infrastructure (Alchemy v2), one stack per stage
```

```
 Browser (Web Worker, static assets) ──Effect RPC──▶ Api Worker ──▶ D1
 SDK / curl ──────────────────────────HTTP API (/v1)──▶ Api Worker
```

- **Effect v4** everywhere. The server has two entry points:
  - The web client uses **Effect RPC** (`LamaticRpcs` in `packages/shared/src/Rpc.ts`).
  - The SDK uses **Effect HttpApi** (`LamaticApi` in `packages/shared/src/Api.ts`), with an OpenAPI document at `/v1/openapi.json` and a Scalar API reference at `/v1/docs`.
- **Auth:**
  - Users sign up with email and password, hashed with PBKDF2-SHA256.
  - The web app gets a session token (`lms_...`).
  - For the SDK and HTTP API, users create API tokens (`lmt_...`) in the web app.
  - Only SHA-256 hashes of tokens are stored.
  - Every query is scoped to the owning user.
- **Infrastructure:** [Alchemy v2](https://alchemy.run) deploys two Cloudflare Workers (`Api`, `Web`) and a D1 database. Migrations live in `apps/server/migrations` and are applied on deploy.

## Requirements

- Node `24.13.1` (see `.nvmrc`)
- pnpm `12.28.0` (see `packageManager`)

```bash
pnpm install
```

## Development

```bash
pnpm dev
```

This runs `alchemy dev`. The `Api` Worker runs locally in `workerd` with a local D1 on http://localhost:1337, and the web app runs with Vite HMR on http://localhost:5173.

`alchemy dev` doesn't call the Cloudflare API, but it does read and write stack state. By default, state lives in the Cloudflare state store (see [Deployment](#deployment)). To keep everything on your machine instead, use local state:

```bash
ALCHEMY_LOCAL_STATE=1 CLOUDFLARE_ACCOUNT_ID=00000000000000000000000000000000 pnpm dev
```

## Tests

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm test:e2e
```

- **`pnpm test`** runs the unit and integration tests (Vitest + `@effect/vitest`). The server tests run the whole app, RPC and HTTP API, in memory. They use SQLite (`node:sqlite`) with the same migrations as D1, and exercise it through the real RPC client and the real SDK.
- **`pnpm test:e2e`** runs Playwright. It starts the stack with `alchemy dev` and local state, so it needs no Cloudflare credentials. Install a browser first with `pnpm --filter @lamatic/e2e exec playwright install chromium`. To test a deployed stage, set `E2E_BASE_URL` and `E2E_API_URL`.

## SDK

```ts
import { createClient } from "@lamatic/sdk"

const lamatic = createClient({ apiKey: process.env.LAMATIC_API_KEY!, baseUrl: "https://<api-worker-url>" })
const run = await lamatic.workflows.run("<workflow-id>", { text: "hello" })
console.log(run.output)
```

Effect users can use the `LamaticClient` service instead (`LamaticClient.layer({ apiKey, baseUrl })`).

`pnpm build:sdk` bundles the SDK, with the shared contracts inlined, into `packages/sdk/dist`.

## Deployment

Stages:

| Trigger | Stage | |
|---|---|---|
| push to `main` | `prod` | deployed after typecheck, tests and e2e pass |
| pull request | `pr-<number>` | preview, deployed after the checks pass; Alchemy posts the URLs as a PR comment |
| pull request closed | `pr-<number>` | destroyed |

All of this lives in `.github/workflows/ci.yml`.

The preview comment is a `GitHub.Comment` resource in `alchemy.run.ts`. It is declared only when `PULL_REQUEST` and `GITHUB_REPOSITORY` are set, which CI does for pull requests. Because it has a stable id, each push updates the same comment instead of adding a new one. It authenticates with the workflow's built-in `GITHUB_TOKEN` (the jobs have `pull-requests: write`), so it needs no extra secret. When the preview is destroyed, Alchemy keeps the comment on the PR as history.

### One-time setup

1. Log in locally and bootstrap Alchemy's Cloudflare state store. It is a Worker plus Durable Object in your account that holds stack state for every stage. CI fails if the store doesn't exist.
   ```bash
   pnpm alchemy profile edit --add Cloudflare
   ```
   ```bash
   pnpm alchemy state bootstrap
   ```
2. Create an `admin` profile. Its Cloudflare credential must be able to create API tokens, so choose **API Token or API Key** at the prompt, not OAuth. Use either the Global API Key with your email, or a token with `User > API Tokens > Write` and `Account > API Tokens > Write`. For GitHub, choose the GitHub CLI (`gh auth login` first) or a personal access token with the `repo` scope.
   ```bash
   pnpm alchemy profile create admin
   ```
   ```bash
   pnpm alchemy profile edit --profile admin --add Cloudflare --add GitHub --config stacks/github.ts
   ```
   This credential can mint tokens with any scope, so treat it like root. Keep the `default` profile on a narrowly scoped credential for everyday deploys, and use `admin` only for the GitHub stack.
3. Deploy the GitHub stack (`stacks/github.ts`):
   ```bash
   pnpm run deploy:github
   ```
   This creates a least-privilege Cloudflare token, `lamatic-ci`, for Workers, D1, the Secrets Store, Account Settings and Workers Tail. It then writes it to the repository as the Actions secret `CLOUDFLARE_API_TOKEN`, and writes the account ID as the Actions variable `CLOUDFLARE_ACCOUNT_ID`. The stack's state is in the Cloudflare state store under the `prod` stage, so any admin who re-runs it updates the same token. Re-run it only to rotate the token or change its permissions. `alchemy destroy --config stacks/github.ts --profile admin --stage prod` revokes the token and removes the secret and the variable.
4. In the GitHub repository settings, create the environments `preview` and `production`. Add protection rules to `production` if you want manual approval.

### Manual deploys

```bash
pnpm run deploy --stage prod
```

```bash
pnpm run destroy --stage pr-123
```

Run Alchemy commands from the repository root: the D1 migrations path is resolved from the working directory.
