# Technology stack

| Area                        | Implementation                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Workspace                   | Node.js 24 LTS, pnpm and Turborepo                                                                                              |
| Web                         | Next.js App Router, React, Tailwind CSS v4 and shadcn-compatible UI tokens                                                      |
| Web data and forms          | TanStack Query, React Hook Form and Zod                                                                                         |
| API                         | NestJS modular monolith with Express, class-validator and OpenAPI through Swagger                                               |
| Persistence                 | PostgreSQL 17, Prisma 7 migrations and the Prisma PostgreSQL adapter                                                            |
| Sessions and request limits | JWT access cookies, rotating opaque refresh cookies, PostgreSQL session records, Argon2id passwords and Redis 7.4 rate limiting |
| Development services        | Docker Compose for PostgreSQL and Redis                                                                                         |
| Hosting                     | Vercel for the web app, DigitalOcean for the API and Valkey, Supabase for PostgreSQL. [Deployment](deployment.md)               |
| Verification                | Node.js test runner for unit and database integration suites, Playwright Test for Chromium smoke tests, and GitHub Actions      |

Use the versions pinned in `.nvmrc`, `package.json` and `pnpm-lock.yaml`. The TypeScript and ESLint packages provide the workspace defaults. The API validates HTTP payloads with DTOs and shares authentication limits and formats with web forms through `@qms/validation`.
