# QMS workspace instructions

QMS is a multi-tenant queue management system for clinics and other healthcare establishments; see `docs/product-vision.md`. Work from the `qms-app` repository root. Read `README.md`, `docs/architecture.md`, and the nearest app's `AGENTS.md` before changing an app.

## Branch workflow

1. Before starting any task, run `git status --short --branch` and inspect the current changes. Keep existing user work intact. Fetch `origin` before starting a new task.
2. Start each new task on a fresh branch from the latest `origin/staging`, for example `git switch -c feature/database-foundation origin/staging`. Use the existing task branch only when continuing the same task.
3. Make and commit changes on the task branch. Keep `main` and `staging` for integration, with no direct edits, commits, or pushes to either branch.
4. Push the finished task branch and open a pull request into `staging`. Review the diff, run relevant local checks, and merge after CI and any repository-required reviews pass.
5. Every PR into `main` must come from `staging`. Promote staging only when the user requests a release. After a task merges, branch from the updated `origin/staging` for the next task.

Preserve unrelated changes and keep each PR focused. Avoid force-pushing shared branches or rewriting published history. Review what is staged before committing.

Keep commit messages to 1–2 simple lines with no detailed explanation, and never mention AI, models, assistants, or `Co-Authored-By` trailers.

## Workspace conventions

- Use the Node version in `.nvmrc`, the pnpm version in the root `package.json`, and the existing Turborepo tasks. Use `workspace:*` for internal `@qms/*` dependencies.
- Keep business logic in the owning app. Use `packages/types` for shared public contracts and `packages/validation` for shared Zod schemas. Keep Prisma schema, migrations, and client generation in `packages/database`.
- Keep real secrets and data out of commits, logs, and fixtures. Commit configuration names and placeholders in `.env.example`. Commit lockfile updates and reviewed migrations. Keep dependency stores, build outputs, and the generated Prisma client out of Git.
- Review migrations for tenant ownership and data loss. Test them against local or disposable databases. Get explicit authorization before running migrations or seeds against shared environments.
- Before merging, run checks that cover the change. For application or cross-package changes, run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. For schema changes, also generate the Prisma client and verify the migration against local PostgreSQL. Report any check you could not run.
