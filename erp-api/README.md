# NegBuy ERP API

Standalone backend for the NegBuy ERP frontend in `../erp-web`. It provides the
authentication, CRM, CMS, upload and public website APIs described in the
project specification.

- **Runtime:** Next.js 16 route handlers (Node runtime)
- **Language:** TypeScript 7 (strict)
- **Database:** PostgreSQL via Prisma 7 + `@prisma/adapter-pg`
- **Validation:** `express-validator`
- **Auth:** JWT access tokens + rotating refresh tokens, bcrypt passwords, OTP email
- **Integrations:** Resend (email in/out, webhooks), Cloudinary (assets)
- **Tests:** Vitest (no live database required)

## Requirements

- Node.js 22 or newer
- pnpm 11
- PostgreSQL 14 or newer
- A Resend account and API key
- A Cloudinary account

## Setup

```bash
pnpm install
cp .env.example .env      # then fill in the values
pnpm prisma:generate
pnpm db:deploy            # apply prisma/migrations
pnpm db:seed              # super-admin + 3 default email templates
pnpm db:seed:demo         # optional idempotent NegBuy demo data (CRM + CMS)
pnpm dev                  # http://localhost:4000
```

`pnpm db:migrate` is the development alternative to `db:deploy` and creates a
new migration when the schema changes.

### Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `DATABASE_POOL_MAX` | Optional cap on the shared `pg` pool size. Leave unset for normal PostgreSQL; set to `1` for the embedded Prisma Postgres proxy (it multiplexes clients onto one server session) |
| `APP_ORIGIN` | Exact origin of the NegBuy ERP frontend, used for CORS-free CSRF checks (e.g. `http://localhost:3000`) |
| `JWT_ACCESS_SECRET` | HS256 signing key for access and setup tokens (32+ bytes) |
| `OTP_PEPPER` | Server-side pepper mixed into OTP hashes (32+ bytes) |
| `RESEND_API_KEY` | Resend API key for outbound and inbound email |
| `RESEND_WEBHOOK_SECRET` | Signing secret of the Resend webhook (`whsec_…`) |
| `AUTH_FROM_EMAIL` | Default sender for auth/OTP mail, e.g. `NegBuy ERP <no-reply@example.com>` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Asset storage |
| `SEED_SUPERADMIN_EMAIL` / `SEED_SUPERADMIN_PASSWORD` | Credentials created by `pnpm db:seed` |
| `SEED_SUPERADMIN_NAME` | Optional display name for the seeded super-admin |

Values are validated lazily on first use, so builds and unit tests work without
production secrets.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Development server on port 4000 |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome checks (lint + format) |
| `pnpm test` | Vitest suite |
| `pnpm prisma:generate` | Regenerate the Prisma client into `src/generated/prisma` |
| `pnpm db:migrate` / `pnpm db:deploy` | Create / apply migrations |
| `pnpm db:seed` | Seed super-admin and default templates |
| `pnpm db:seed:demo` | Seed idempotent NegBuy demo data (CRM users, teams, emails, tasks, CMS websites, catalogue and content). Demo accounts use the password `Demo1234!` |
| `pnpm db:clear-rate-limits` | Clear the rate-limit counters (useful before automated sign-in tests) |
| `pnpm db:studio` | Prisma Studio |

## Project layout

```
src/
  app/api/v1/            route handlers (thin: parse → call service → serialise)
    auth/                csrf, login, otp, set-password, refresh, logout, me
    users/               user administration and memberships
    me/                  own profile, avatar, password
    crm/                 dashboard, teams, emails, templates, tasks
    cms/                 websites, nested resources, brands, imports
    uploads/             Cloudinary upload / delete
    public/[domain]/     website-facing read APIs and enquiry form
    webhooks/resend/     signed inbound email webhook
  lib/                   env, db, handler pipeline, auth, rbac, otp, mailer,
                         cloudinary, rate limiting, sanitisation, audit
  modules/               domain services, validators and serialisers
  generated/prisma/      generated Prisma client (git-ignored)
prisma/
  schema.prisma          data model
  migrations/            SQL migrations
  seed.ts                idempotent seed
tests/                   Vitest unit tests
```

### Request pipeline

Every handler is wrapped with `route()` from `src/lib/handler.ts`:

1. **CSRF** — for mutating `/api/v1` requests, `Origin` must equal
   `APP_ORIGIN` and `X-CSRF-Token` must match the `csrf_token` cookie.
   `/public/` and `/webhooks/` are exempt.
2. **Authentication** — handlers call `getSessionUser(req)`; routes without it
   are public by design.
3. **Authorisation** — `src/lib/rbac.ts` checks module membership, role and
   record scope. CMS resources are additionally gated once in
   `modules/cms/resources.ts`, so no nested handler can forget.
4. **Validation** — `validate()` runs the route's `express-validator` chains
   against `{ body, query, params }` and returns only `matchedData`, which
   prevents mass assignment.
5. **Service** — domain logic in `src/modules/**`.
6. **Response** — `json()` / `paged()` produce `{ data, meta }`; thrown
   `ApiError`s become `{ error: { code, message, details } }`.

Responses are always `Cache-Control: no-store`.

### Status codes

`400` bad JSON/webhook payload · `401` unauthenticated · `403` forbidden/CSRF ·
`404` not found or out of scope · `409` conflict (duplicate, category/brand in
use, missing mailbox) · `413` payload too large · `415` unsupported media type ·
`422` validation error · `429` rate/OTP limit · `502` upstream failure.

## Authentication

- `POST /api/v1/auth/login` sets an httpOnly `access_token` (15 min) and
  `refresh_token` (7 days) plus a readable `csrf_token` cookie.
- Refresh tokens are hashed in the database and **rotate on every use**. Reuse
  of a rotated token revokes the whole token family.
- `POST /api/v1/auth/logout` revokes the current family;
  `logout-all` revokes every family for the user.
- Passwords are bcrypt (cost 12). OTP codes are HMAC-hashed with `OTP_PEPPER`,
  expire after 10 minutes, allow 5 attempts, have a 60-second resend cooldown
  and a cap of 5 sends per user per hour.
- Invited users verify via OTP, then receive a short-lived setup token to set a
  password.

## CRM

- Dashboard aggregates leads, enquiries, unassigned mail, open tasks, per-team
  counts, status breakdown and a daily series.
- Emails are scoped by role: admins see everything, team leaders see their
  teams, members see only records assigned to them. Out-of-scope records return
  `404`; bulk operations verify every id before changing anything.
- Emails can be labelled (`LEAD` / `ENQUIRY`), assigned, edited and replied to
  from a template. Sending uses the website mailbox that matches the email's
  site/department (falling back to the template department, then the first
  active mailbox) and returns `409 NO_MAILBOX` when none exists.
- Attachments are served through short-lived Cloudinary private download URLs.

## CMS

- Websites own products, categories, blogs, pages, socials, contacts, addresses
  and mailboxes. `DELETE /api/v1/cms/websites/:id` removes the website and its
  children in one transaction; `PATCH { isActive: false }` takes it offline
  without removing its catalogue or content.
- Products and categories also have global `/api/v1/cms/products` and
  `/api/v1/cms/categories` endpoints that accept a `websiteId` query/body value
  for managing any website's catalogue.
- `POST /api/v1/cms/websites/:id/api-key` returns a new plaintext API key once;
  only its SHA-256 hash is stored.
- Products reference categories within the same website and brands globally.
  Deleting a category or brand that still has products returns `409`.
- Blog HTML is sanitised with `sanitize-html` on write.
- Uploads accept `multipart/form-data` with `file` and `folder`
  (`products`, `categories`, `blogs`, `pages`, `logos`, `datasheets` or
  `avatars`).
  MIME type is detected from bytes, and temp files are always cleaned up.
  `DELETE /api/v1/uploads` refuses public IDs outside the `erp/` namespace.
- Product and category imports accept a bare JSON array (max 500 rows); brand
  imports accept `{ brands, appMap }` (or a bare array). Rows are upserted by
  `(websiteId, slug)` or brand name, and failures are reported per row while
  valid rows still save.
- `DELETE` on nested resources also removes their Cloudinary assets.

## Public API

All routes are under `/api/v1/public/:domain` and require an active website:

- `GET /site`
- `GET /products` (`page`, `limit`, `q`, `categorySlug`, `typeSlug`)
- `GET /products/:slug`
- `GET /categories`
- `GET /brands`
- `GET /blogs` (`page`, `limit`, `q`) — published posts only
- `GET /blogs/:slug`
- `GET /pages?path=/…` (omit `path` to list page metadata)
- `POST /enquiries` — requires `X-Api-Key` matching the website hash; supports a
  honeypot (`company` or `honeypot`) and is rate-limited to 10 requests per IP
  per hour.

## Inbound email

`POST /api/v1/webhooks/resend` verifies the Svix signature against the raw body
and handles `email.received`. Because webhooks carry metadata only, the message
and attachments are fetched from Resend, HTML is sanitised, leads are
classified and the message is upserted on `resendEmailId` (idempotent). Mail
for an unknown or inactive mailbox is skipped. Attachments are copied to
Cloudinary when ≤10 MB and of an allowed type; a storage failure returns `502`
so Resend retries, and already-stored attachments are not duplicated.

## Testing

```bash
pnpm test
```

The suite covers the role/permission matrix, email access rules, OTP expiry and
attempt limits, refresh-token rotation and reuse detection, HTML sanitisation
and lead classification, import validation, serialisers, webhook signature
verification, inbound idempotency/attachment rules and upload temp-file
cleanup. Tests use mocked Prisma/mailer/Cloudinary modules, so no database or
network access is required.
