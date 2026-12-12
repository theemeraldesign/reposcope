# Deployment and Operations

## Production topology

| Component | Production resource |
| --- | --- |
| Frontend | Cloudflare Pages project `reposcope` |
| Primary domain | https://getreposcope.cc.cd |
| Pages fallback URL | https://reposcope-cvr.pages.dev |
| API Worker | `reposcope-api` |
| Analysis Worker | `reposcope-analysis` |
| API custom domain | https://api.getreposcope.cc.cd |
| Background queues | `reposcope-analysis`, `reposcope-events` |
| Database and authentication | Supabase project `cwiusrxpnlzewwjnqwtm` |
| CI | GitHub Actions |

The web workspace is built with pnpm. The web package build command is `pnpm build`, which runs the TypeScript project build and Vite production build. The Pages output directory is `apps/web/dist`.

## Repository and deployment

- Repository: https://github.com/theemeraldesign/reposcope
- Production branch: `main`
- Pages project: `reposcope`
- Keep the Pages build command, root directory and output directory aligned with the workspace configuration.
- GitHub Actions is used for continuous integration and deployment automation. Check the Actions run for the exact result of each release.

## Required configuration

Configure production values in the relevant Cloudflare and Supabase project settings. Do not commit secrets or place privileged credentials in `VITE_*` variables.

Frontend configuration includes:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Server-side configuration includes the GitHub App ID, private key, webhook secret, Supabase server credential and any other provider tokens required by the deployed Worker handlers. Use the exact variable names referenced by the Worker source and keep their values in Cloudflare secrets.

Ensure that:

- Supabase Auth site URL and allowed redirect URLs include the production domain.
- Google OAuth is enabled in Supabase and its provider redirect configuration matches the deployed Supabase callback URL before relying on Google sign-in.
- GitHub App callback, setup and webhook URLs point to the active API domain.
- Worker routes, custom domains, CORS allowlists and frontend API origins agree.
- Queue producers and consumers are connected to the intended production queues.
- Production database migrations and RLS policies are applied before deploying code that depends on them.

## Release verification

After deployment:

1. Confirm the Pages deployment completed successfully.
2. Open the production landing page and verify the main application assets load.
3. Test signup, email verification, sign-in and sign-out.
4. Test Google sign-in only after verifying provider configuration in Supabase.
5. Install or update the GitHub App and confirm the expected repositories appear.
6. Start an analysis and confirm the queue, worker and persisted run state progress correctly.
7. Inspect findings, analysis history and report export.
8. Create a public report link, open it in a signed-out session, then revoke it and confirm it no longer resolves.
9. Check Worker logs and GitHub Actions for errors.

Do not mark an integration as production-verified solely because its UI or OAuth code exists. Record the successful end-to-end test and date.

## Operational notes

Keep development and production credentials separate. Rotate exposed credentials immediately. Monitor queue backlog, failed jobs, Worker exceptions, GitHub rate-limit responses, webhook delivery and Supabase availability. Maintain a tested backup and recovery process before onboarding sensitive or business-critical repositories.
