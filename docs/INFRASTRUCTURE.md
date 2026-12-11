# RepoScope Infrastructure Inventory

Cloudflare account: Projects Account
Cloudflare account ID: c76cbb7dc13126491526912181cae743
GitHub repository: theemeraldesign/reposcope
Supabase project: reposcope
Supabase project ref: cwiusrxpnlzewwjnqwtm
Supabase region: eu-west-1
Workers.dev subdomain: reposcope.workers.dev
Cloudflare Pages project: reposcope
Cloudflare Pages URL: https://reposcope-cvr.pages.dev

## Provisioned resources

| Resource | Name | Purpose | Verified status |
|---|---|---|---|
| Worker | reposcope-api | Authenticated API, GitHub App setup, webhook intake, analysis requests | Deployed |
| Worker | reposcope-analysis | Repository collection, scoring, snapshots, queue processing | Deployed |
| Queue | reposcope-events | GitHub webhook event intake and analysis routing | API producer and analysis consumer attached |
| Queue | reposcope-analysis | Background analysis jobs | Analysis consumer attached |
| Supabase | reposcope | Auth and PostgreSQL database | Active, schema deployed |
| Pages | reposcope | React + Vite frontend | GitHub-connected, production deployment succeeded |

## Worker endpoints

- API health: https://reposcope-api.reposcope.workers.dev/health
- Authenticated user endpoint: https://reposcope-api.reposcope.workers.dev/v1/me
- User-scoped repository endpoint: https://reposcope-api.reposcope.workers.dev/v1/repositories
- GitHub installation start: https://reposcope-api.reposcope.workers.dev/auth/github/install
- GitHub installation setup callback: https://reposcope-api.reposcope.workers.dev/auth/github/setup
- GitHub webhook: https://reposcope-api.reposcope.workers.dev/webhooks/github
- Analysis Worker: https://reposcope-analysis.reposcope.workers.dev

## GitHub App and Worker configuration

The API Worker has the GitHub App ID and slug as plain-text configuration, plus the private key, state-signing secret, webhook secret, and Supabase service-role key as Cloudflare secrets.

The analysis Worker has the GitHub App ID and Supabase URL as plain-text configuration, plus the private key and Supabase service-role key as Cloudflare secrets.

The API Worker also has the Supabase URL and publishable key configured. Its `EVENTS_QUEUE` producer binding points to `reposcope-events`.

Secret values must remain server-side. Do not place private keys or the Supabase service-role key in the frontend or Git repository.

## Database foundation

The initial schema contains seven public tables:

- `profiles`
- `github_installations`
- `repositories`
- `repository_snapshots`
- `analysis_runs`
- `reports`
- `webhook_deliveries`

Row Level Security is enabled on all seven tables. The webhook delivery table has no client policies by design and is intended for trusted server-side processing only.

## Frontend hosting

Cloudflare Pages project `reposcope` is connected to GitHub repository `theemeraldesign/reposcope`.

- Production branch: `main`
- Build command: `pnpm build`
- Output directory: `apps/web/dist`
- Root directory: repository root
- Production URL: https://reposcope-cvr.pages.dev
- Latest verified production deployment: 10 December 2026, successful

The Pages preview and production environments contain the public Supabase URL and publishable key. No service-role key belongs in Pages frontend variables.

## Remaining verification and work

- Complete a real GitHub App installation using a signed-in RepoScope account.
- Confirm selected repositories sync into Supabase.
- Run a real analysis and verify the saved run, repository snapshot, score, and findings.
- Add queue-processing integration tests and robust retry/error handling.
- Implement reports, PDF exports, and share links.
- Add and verify a production custom domain.
- Add Cron Triggers only after scheduled refresh handlers are implemented and tested.

No Cron Triggers are currently configured. A successful deployment and configured credentials do not by themselves prove the full GitHub-to-database analysis flow works end to end.
