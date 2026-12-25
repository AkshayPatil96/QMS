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

Use [AGENTS.md](../AGENTS.md) and the nearest app’s `AGENTS.md` for branch, code and verification conventions.
