# Monorepo structure

```text
qms-app/
├── apps/
│   ├── api/                  NestJS routes, authorization, services and integrations
│   └── web/                  Next.js auth, platform and organization workspaces, clinic websites
├── packages/
│   ├── database/             Prisma client, schema, migrations and demo seed
│   ├── eslint-config/        Common ESLint rules
│   ├── types/                Public API contracts
│   ├── typescript-config/    Strict TypeScript defaults
│   └── validation/           Shared Zod schemas and validation limits
├── tests/e2e/                Playwright tests and the local test API entry point
├── docs/                     Architecture, setup, API and testing guides
├── .do/app.yaml              DigitalOcean app for the API
├── .github/workflows/ci.yml   Pull request and push verification
├── Dockerfile                Container for the API and the migrations
├── docker-compose.yml        Loopback-only PostgreSQL and Redis services
└── turbo.json                Workspace tasks and build dependencies
```

The API owns authorization and persistence. The web app uses public contracts and calls the API over HTTP. Prisma models and credential fields stay on the server. The shared validation package builds a Node-compatible module and Next.js bundles the same exports for forms.

## Custom websites

A website designed for one clinic is a folder in `apps/web/src/custom-sites`. It holds everything of its own, so the folder can be handed over if the clinic buys its website out:

| File         | Contents                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `site.tsx`   | Draws every page. It must not import styles or client components, because Next.js would send them to the visitors of every clinic |
| `skin.tsx`   | A client component with the styles and fonts                                                                                      |
| `content.ts` | The pages and text the design was made with, which the clinic can load into its draft                                             |
| `photos/`    | Its photos, with their sources in `CREDITS.md`                                                                                    |

To add one, name it in `customSites` of `@qms/validation` and in the lists of `index.tsx`, `skins.tsx` and `content.ts`. TypeScript reports a list that misses it. Then connect it to the clinic on its organization page.

Use [AGENTS.md](../AGENTS.md) and the nearest app’s `AGENTS.md` for branch, code and verification conventions.
