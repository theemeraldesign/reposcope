# RepoScope Architecture

## Current implementation

RepoScope is a GitHub repository intelligence platform. It connects to repositories through a GitHub App, collects repository signals, runs asynchronous analysis, and presents evidence-based health findings, history and reports.

The production system uses:

- Web application: React 19, TypeScript, Vite and CSS.
- Authentication and data: Supabase Auth and PostgreSQL, with Row Level Security (RLS).
- API and integrations: Cloudflare Workers.
- Background processing: Cloudflare Workers Queues.
- Scheduled work: Cloudflare Cron Triggers where configured.
- Repository data: GitHub REST and GraphQL APIs through the RepoScope GitHub App.
- Hosting: Cloudflare Pages.
- CI: GitHub Actions.

## Production services

| Service | Current identifier |
| --- | --- |
| Web application | https://getreposcope.cc.cd |
| Cloudflare Pages project | `reposcope` |
| Pages fallback URL | https://reposcope-cvr.pages.dev |
| API Worker | `reposcope-api` |
| Analysis Worker | `reposcope-analysis` |
| API custom domain | https://api.getreposcope.cc.cd |
| Supabase project | `cwiusrxpnlzewwjnqwtm` |

The frontend currently contains API calls to the Worker deployment hostname. Keep the configured production API origin consistent across the frontend, Worker routes, CORS policy and custom domain when changing deployment configuration.

## Main data flow

1. A user signs in through Supabase Auth using an enabled authentication provider.
2. The user installs the RepoScope GitHub App and selects the repositories to grant.
3. The API validates the Supabase session and checks the user's access to the requested repository.
4. Repository collection and analysis work is dispatched to Cloudflare Queues.
5. The analysis Worker collects permitted GitHub evidence and persists repository records, snapshots, analysis runs and findings.
6. The web application reads account-scoped data from Supabase and displays repository status, activity, analysis history, findings and reports.
7. A user can explicitly create a public report link. Shared reports are served through a read-only public endpoint and can be revoked by their owner.

## Application areas

The signed-in workspace currently includes Overview, Repositories, Activity, Reports, Settings and Help Centre. Public routes include the landing page and policy pages at `/privacy`, `/terms`, `/security` and `/cookies`. Shared reports use the `/shared/:token` route.

## Security boundaries

- Supabase RLS protects user-owned database records. API handlers must also enforce authentication, ownership and repository installation access.
- GitHub App credentials, webhook secrets and Supabase service credentials belong in server-side secret storage. Never expose them through frontend variables or commit them.
- Verify GitHub webhook signatures and deduplicate delivery IDs before processing events.
- Treat repository content, issues, pull requests and commit messages as untrusted input.
- Reports remain private unless the owner explicitly enables sharing.
- Public report payloads must be sanitised and must not disclose private credentials, account identifiers or unrelated workspace data.
- Recheck ownership and visibility on every private-data request.

## Reliability and cost controls

- Use Queues for asynchronous work rather than holding browser requests open during full analysis.
- Respect GitHub API rate limits and use bounded retries with backoff.
- Make webhook and queue processing idempotent.
- Track queued, running, completed and failed analysis states.
- Keep collection depth, request sizes, retries and scheduled workloads bounded.
- Prefer free-tier infrastructure where practical, but do not assume provider quotas are unlimited.

## Product limitations

RepoScope's health scores are heuristic indicators derived from available GitHub evidence. They are not a full static-analysis engine, penetration test, software composition analysis service, vulnerability database, compliance audit or security certification. Missing evidence is not proof that a repository has no issue. Review findings before making security or release decisions.
