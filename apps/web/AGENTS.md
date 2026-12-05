# QMS web instructions

Follow the root [workspace instructions](../../AGENTS.md). The web app uses Next.js App Router. Keep routes in `src/app`, product features in `src/features`, and reusable UI in `src/components`.

- Use Server Components by default. Add client boundaries for interaction, browser APIs, or client state. Reuse the existing TanStack Query provider for server state in client components.
- Reuse Tailwind and shadcn UI conventions. Use React Hook Form and shared Zod schemas where forms need client validation. Include accessible labels, keyboard focus, and loading, empty, and error states when applicable.
- Use shared API contracts and keep authorization in NestJS. Use the approved cookie-based session flow when available. Keep tokens out of browser storage and keep database clients, credentials, and server-only modules out of client bundles.
- Preserve the Next.js-managed guidance blocks below.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
