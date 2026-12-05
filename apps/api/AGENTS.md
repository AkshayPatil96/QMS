# QMS API instructions

Follow the root [workspace instructions](../../AGENTS.md). The API is a NestJS modular monolith under `src/modules`. HTTP routes use `/api/v1`.

- Keep controllers focused on requests, responses, and Swagger contracts. Put business rules in services and reuse the shared HTTP error handling, validation, and request correlation utilities.
- Require authentication by default. Use `@Public()` only for deliberately public endpoints. For tenant routes, resolve the organization from the route and authorize the caller's active membership before accessing data. Scope queries and mutations to the verified organization, and keep platform permissions separate.
- Use the NestJS infrastructure providers for Prisma and Redis. Validate environment settings in `src/config/environment.ts` and update the root env template when keys change. Keep secrets, raw session tokens, and sensitive customer data out of responses and logs.
- Use explicit `.js` extensions on relative TypeScript imports for Node ESM. For access-control changes, exercise denial paths as well as the intended success path, including cross-tenant requests.
