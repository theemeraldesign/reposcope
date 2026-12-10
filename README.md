# RepoScope

**GitHub intelligence for understanding repository activity, engineering health and project progress.**

RepoScope is a developer-focused project intended to turn GitHub repository data into understandable reports and ongoing project insights. It aims to help individuals and teams see what is happening across their codebases, identify maintenance risks and make better-informed engineering decisions.

## Product direction

- Connect GitHub accounts and authorised repositories through a GitHub App.
- Analyse repository activity, contributors, issues and pull requests.
- Review dependency and maintenance signals.
- Produce explainable repository health assessments.
- Monitor selected repositories over time.
- Generate reports with evidence, recommendations and share controls.

## Architecture

The repository's current implementation foundation includes React, Vite and TypeScript; Supabase Auth and PostgreSQL; Cloudflare Workers, Queues and Cron Triggers; GitHub App and GitHub APIs; and pnpm workspaces.

## Current implementation status

The repository documentation records this progress:
- Supabase project connected and initial database schema deployed.
- React + Vite application shell and authentication screens committed.
- GitHub App integration, repository authorisation, data collection, analysis processing and production deployment remain in progress.

This is a work in progress. Planned features are not represented as production-ready capabilities.

## Local development

1. Copy `apps/web/.env.example` to `apps/web/.env.local`.
2. Configure the Supabase project URL and publishable key.
3. Install dependencies with `pnpm install`.
4. Start the application with `pnpm dev`.

Never expose Supabase secret or service-role keys in browser code.

## Security principles

- Request only the GitHub permissions required for each feature.
- Keep private repository data private.
- Enforce authorisation on trusted server-side code.
- Apply database access policies to user-owned data.
- Never commit credentials, tokens or production secrets.

## Links

- [Source code](https://github.com/theemeraldesign/reposcope)
- [Issues](https://github.com/theemeraldesign/reposcope/issues)
- [Emerald Designs](https://emeralddesigns.cc.cd)

---
RepoScope is developed under the Emerald Designs project portfolio.
