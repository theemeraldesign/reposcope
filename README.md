# RepoScope

**Repository intelligence for engineering teams.**

RepoScope connects to GitHub and turns repository signals into explainable health assessments, historical comparisons and shareable reports.

Production: https://getreposcope.cc.cd

## Available in the current release

- GitHub App connection and repository selection.
- Repository inventory with visibility, stars, forks, open issues and default branch metadata.
- On-demand repository health analysis processed by background workers.
- Evidence-aware score breakdowns and findings with severity classifications.
- Analysis history and dimension-by-dimension comparisons.
- Workspace score trends and repository momentum from recorded snapshots.
- Current findings overview based on each repository's latest completed analysis.
- Private saved reports, expandable report details, JSON export and print-to-PDF.
- Optional public report links with revocation.
- Email verification, Google sign-in and account profile settings.
- Activity history with status filters and detailed run inspection.

## How analysis should be interpreted

RepoScope currently uses heuristic scoring based on the GitHub evidence collected by its workers. It is a repository health and maintenance signal tool. It is not a full static-analysis engine, software composition analysis service, penetration test, vulnerability database, compliance audit or security certification.

A missing signal is not always proof of a defect. Some checks can be unavailable when GitHub does not expose enough evidence. Review each finding and its evidence before acting on it. Do not use the overall score as the sole basis for a security or release decision.

## Privacy and access

- Repository access is granted through the GitHub App installation screen. Choose only repositories you are authorised to connect.
- Reports are private by default.
- Public report links are opt-in and can be revoked by the report owner.
- Server credentials belong in Cloudflare Worker secrets, never in browser code or source control.
- User-owned records must remain protected by Supabase Row Level Security and server-side ownership checks.

Review the [security notes](docs/SECURITY.md), [privacy policy](https://getreposcope.cc.cd/privacy), and [terms](https://getreposcope.cc.cd/terms) before connecting production repositories.

## Local development

Requirements: Node.js supported by the lockfile and pnpm.

1. Copy `apps/web/.env.example` to `apps/web/.env.local`.
2. Set the Supabase project URL and publishable key.
3. Install dependencies with `pnpm install`.
4. Start the workspace with `pnpm dev`.

Never put a Supabase service-role key, GitHub App private key, webhook secret or other server credential in a `VITE_*` variable.

## Before commercial rollout

The current production release is an operational product foundation, not a claim of enterprise readiness. Before charging customers or onboarding sensitive business repositories, complete and document:

- Independent security review, threat model and incident-response process.
- End-to-end tests for signup, sign-in, repository installation, analysis, report sharing and revocation.
- Verified tenant-isolation tests for every database and API route.
- Data export, account deletion and retention workflows.
- Published service limits, acceptable-use rules, support response expectations and pricing.
- Monitoring and alerting for queue failures, worker errors, webhook delivery and database availability.
- Clear analysis coverage documentation and tests for false positives, unavailable evidence and scoring changes.
- Backup and recovery procedures, plus a tested restoration process.

Do not describe RepoScope as a security scanner or compliance product until those capabilities exist and have been independently validated.

## Project links

- [Production app](https://getreposcope.cc.cd)
- [Source code](https://github.com/theemeraldesign/reposcope)
- [Issue tracker](https://github.com/theemeraldesign/reposcope/issues)
- [Implementation status](docs/IMPLEMENTATION_STATUS.md)
- [Infrastructure inventory](docs/INFRASTRUCTURE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Security notes](docs/SECURITY.md)
- [Terms of service](https://getreposcope.cc.cd/terms)
- [Privacy policy](https://getreposcope.cc.cd/privacy)
- [Support](mailto:support@getreposcope.cc.cd)
- [Emerald Designs](https://emeralddesigns.cc.cd)

---
RepoScope is developed under Emerald Designs.
