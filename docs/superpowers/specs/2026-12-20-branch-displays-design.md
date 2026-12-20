# Branch display screens and booking links

## Why

A business with several branches has one booking page listing every branch's
queues together, and a TV link per queue. A waiting area usually serves a whole
branch, so it needs one screen for all of that branch's queues, and each branch
wants its own booking link and QR code to put up at the door.

## Goals

- One private TV link per branch that shows every active queue in the branch.
- Per-queue TV links keep working alongside branch links (a room or doctor
  screen).
- A booking link and QR per branch: `/c/<business>?branch=<branch-slug>` shows
  only that branch's queues.
- The main booking page groups queues by branch.

## Non-goals

- Display layout settings (which queues, order, theme).
- Server-side filtering of the public listing; it is public data already.

## Approaches

- **Chosen:** branch links sit alongside queue links. Kept separate rooms
  working and gave the waiting area one screen.
- Replace queue links with branch links: simpler settings but crowded screens
  and loses per-room screens.
- Path `/c/<business>/<branch>`: clashes with the existing `/book` and
  `/confirmed` routes, so a query parameter is used.

## Design

- `branch_displays` table: `branch_id` (primary key), `organization_id`,
  `key_hash` (unique), linked to the branch on `(organization_id, branch_id)`.
- `GET|POST|DELETE organizations/:id/branches/:branchId/display`, same
  permission (`queues:configure`) and branch-scope checks as queue displays;
  audit `branch.display.issued` / `branch.display.revoked`.
- `GET /public/display` accepts either credential. The snapshot becomes
  `{ organizationName, branchName, timezone, booking, queues: [{ id, name,
status, serving, upcoming }] }`; a queue link returns one queue. Booking QR:
  the queue link for a queue display, the branch link for a branch display when
  any of its queues takes online bookings.
- TV: one queue keeps today's layout; several queues show one column per
  queue with its calls and next tokens. Announcements say the queue name when
  no provider is set.
- Display settings: the picker lists "All queues" per branch above that
  branch's queues.
- Public listing adds `branch.slug`; the booking page filters by `?branch=`,
  shows the branch name, and links to all branches. Unknown slugs show
  everything.
- Queue settings: each branch heading gets a "Branch booking link & QR"
  button when there are several branches.

## Left to the builder

Column styling on the TV, the empty-branch message, test layout.
