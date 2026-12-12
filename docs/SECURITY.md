# Security Requirements and Current Controls

## Security model

RepoScope connects to GitHub through a GitHub App and stores account and repository intelligence data in a dedicated Supabase project. The API and background processing run in Cloudflare Workers. Private repository access must be authorised on the server for every request.

## Required controls

### Identity and access

- Authenticate users through Supabase Auth.
- Enforce authorisation in Worker handlers, not only in the frontend.
- Verify that a user has an active GitHub App installation with access to the requested repository.
- Apply Supabase Row Level Security to all user-owned and tenant-scoped records.
- Test cross-user access for repositories, analysis runs, reports, settings and shared links.

### Secrets

- Never commit credentials, tokens, private keys or local environment files.
- Store GitHub App private keys, webhook secrets and Supabase service credentials in Cloudflare's server-side secret store.
- Never expose privileged credentials through `VITE_*` variables or browser bundles.
- Do not log access tokens, webhook secrets or private repository payloads.
- Rotate credentials if exposure is suspected.

### GitHub webhooks and background work

- Verify GitHub webhook HMAC signatures before accepting events.
- Deduplicate delivery IDs and make event processing idempotent.
- Apply bounded retries and backoff for transient GitHub and provider failures.
- Validate queue payloads and avoid trusting repository-supplied content as instructions.

### Private data and report sharing

- Keep private repository reports private by default.
- Require an explicit owner action to create a public report link.
- Sanitise public report data. Do not expose private source content, credentials, internal URLs, account identifiers or unrelated workspace records.
- Allow the report owner to revoke public links.
- Recheck ownership and visibility before returning private records.

### Untrusted repository content

Repository files, README content, issue descriptions, pull request text, commit messages and metadata are untrusted input. They must not override application instructions, trigger privileged actions or cause repository modifications.

## Current production context

- Frontend: Cloudflare Pages, project `reposcope`.
- API Worker: `reposcope-api`.
- Analysis Worker: `reposcope-analysis`.
- Database and authentication: Supabase project `cwiusrxpnlzewwjnqwtm`.
- Public application domain: https://getreposcope.cc.cd.
- API domain: https://api.getreposcope.cc.cd.

These resource identifiers document the current deployment. They are not a substitute for reviewing live provider configuration or testing access controls.

## Verification checklist

Before each production release, verify:

- [ ] Authentication and session handling.
- [ ] Cross-user RLS and API ownership isolation.
- [ ] GitHub installation and repository-level authorisation.
- [ ] Webhook signature verification and delivery deduplication.
- [ ] Queue retry, duplicate and failure behaviour.
- [ ] Private report access and public-link revocation.
- [ ] No secrets in frontend bundles, source control or logs.
- [ ] Rate limits, request validation and abuse controls.
- [ ] Dependency and build checks in CI.

## Vulnerability reporting

Report suspected security issues privately to support@getreposcope.cc.cd. Include concise reproduction steps and avoid publishing exploit details before the issue has been investigated.

## Scope limitation

RepoScope's repository health scoring is heuristic. It is not a penetration test, vulnerability scanner, compliance audit or security certification. Do not rely on a RepoScope score as the sole security control or release gate.
