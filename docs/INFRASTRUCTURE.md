# RepoScope Infrastructure Inventory

Last reviewed: 12 December 2026

## Project identifiers

- GitHub repository: `theemeraldesign/reposcope`
- Production branch: `main`
- Cloudflare account: Projects Account
- Cloudflare account ID: `c76cbb7dc13126491526912181cae743`
- Cloudflare Pages project: `reposcope`
- Supabase project: `reposcope`
- Supabase project reference: `cwiusrxpnlzewwjnqwtm`
- Supabase region: `eu-west-1`
- Workers.dev subdomain: `reposcope.workers.dev`

## Current production resources

| Resource | Name | Purpose |
| --- | --- | --- |
| Cloudflare Pages | `reposcope` | React + Vite frontend |
| Pages custom domain | `getreposcope.cc.cd` | Production web application |
| Pages fallback URL | `reposcope-cvr.pages.dev` | Cloudflare Pages deployment URL |
| Worker | `reposcope-api` | Authenticated API, GitHub App setup, webhook intake and analysis requests |
| Worker | `reposcope-analysis` | Repository collection, scoring, snapshots and queue processing |
| Queue | `reposcope-events` | GitHub webhook event intake and analysis routing |
| Queue | `reposcope-analysis` | Background analysis jobs |
| API custom domain | `api.getreposcope.cc.cd` | Public API origin |
| Supabase | `cwiusrxpnlzewwjnqwtm` | Authentication and PostgreSQL |

## Web application

The repository is a pnpm workspace. The web package is `apps/web`.

- Install: `pnpm install`
- Development: `pnpm dev`
- Type check: `pnpm typecheck`
- Production build: `pnpm build`
- Pages output directory: `apps/web/dist`
- Pages root directory: repository root
- Production branch: `main`

The frontend uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Never add the Supabase service-role key or GitHub App private key to frontend configuration.

## Worker endpoints

The Workers.dev API endpoints recorded during the initial deployment are:

- Health: https://reposcope-api.reposcope.workers.dev/health
- Authenticated user: https://reposcope-api.reposcope.workers.dev/v1/me
- User repositories: https://reposcope-api.reposcope.workers.dev/v1/repositories
- GitHub installation start: https://reposcope-api.reposcope.workers.dev/auth/github/install
- GitHub installation setup callback: https://reposcope-api.reposcope.workers.dev/auth/github/setup
- GitHub webhook: https://reposcope-api.reposcope.workers.dev/webhooks/github
- Analysis Worker: https://reposcope-analysis.reposcope.workers.dev

The custom API domain is https://api.getreposcope.cc.cd. Confirm active route mappings and the frontend's configured API origin before changing domains or publishing endpoint examples.

## Queues

- The API Worker has the `reposcope-events` producer binding.
- The analysis Worker is attached as a consumer to `reposcope-events` and `reposcope-analysis`.
- Keep queue producers, consumers, retry configuration and dead-letter handling aligned with deployed Worker configuration.

## Supabase database

The initial database inventory contained:

- `profiles`
- `github_installations`
- `repositories`
- `repository_snapshots`
- `analysis_runs`
- `reports`
- `webhook_deliveries`

RLS was enabled on all seven tables during that initial schema review. The webhook delivery table was intended for trusted server-side processing without client policies. This is a historical baseline, not a guaranteed current table count. Check the current migrations and Supabase schema before making schema changes.

## Secrets and provider configuration

The API Worker was configured with GitHub App ID and slug plus server-side private key, state-signing secret, webhook secret and Supabase service credentials. The analysis Worker was configured with the GitHub App ID and Supabase URL plus server-side private key and Supabase service credentials.

Secret values must remain in Cloudflare secret storage. Do not place private keys, webhook secrets or the Supabase service-role key in the Git repository, Pages frontend variables or browser bundles.

## Domain changes

When changing domains, update all related settings in one coordinated release:

- Cloudflare Pages custom domain and Worker routes/custom domains.
- Frontend API origin and Worker CORS allowlist.
- Supabase Auth site URL and redirect URLs.
- Google OAuth authorised redirect configuration.
- GitHub App homepage, callback, setup and webhook URLs.
- Email sender and verification/recovery links.

The frontend source currently contains a Workers.dev API origin. If switching it to the API custom domain, update the frontend origin and CORS configuration together, then test authentication, GitHub installation, webhook intake and analysis.

## Operations and verification

Before a release, verify the Pages build and deployment, Worker health, queue processing, Supabase availability, authentication redirects, GitHub installation and a complete analysis run. Monitor queue backlog, Worker exceptions, webhook delivery and provider rate limits.

The previous inventory noted that Cron Triggers were not configured. Do not document scheduled refresh as active unless the current Worker configuration confirms a deployed Cron Trigger and tested handler. Maintain separate development and production environments and document changes to resource names, domains, bindings and environment variables.
