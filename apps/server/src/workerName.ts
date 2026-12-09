/**
 * Fixed Worker names for the stages with public URLs, so they are predictable
 * (`https://<name>.<subdomain>.workers.dev`):
 *
 * - `prod`: `<base>` (e.g. `lamatic`)
 * - `pr-<n>`: `<base>-pr-<n>` (e.g. `lamatic-pr-42`)
 *
 * Other stages (e.g. `dev_<user>`) return no name, keeping Alchemy's derived
 * per-stage name so they don't collide.
 */
export const workerName = (base: string, stage: string): { name?: string } =>
  stage === "prod"
    ? { name: base }
    : /^pr-\d+$/.test(stage)
    ? { name: `${base}-${stage}` }
    : {}
