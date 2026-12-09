import * as Cloudflare from "@alchemy.run/cloudflare"

/**
 * The D1 database. Alchemy applies `apps/server/migrations/*.sql` on every
 * deploy (and in `alchemy dev`), tracking applied files in `__alchemy_migrations`.
 *
 * The path is resolved from the working directory, so Alchemy commands must
 * run from the repository root (as the root `package.json` scripts do).
 */
export const Database = Cloudflare.D1.Database("Database", {
  migrations: "apps/server/migrations"
})
