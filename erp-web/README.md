# NegBuy ERP frontend — HRMS · CMS · CRM

Next.js UI for NegBuy ERP. CRM and CMS are wired to the standalone NegBuy ERP API in `../erp-api`
through the `/api/*` rewrite; HRMS is a "coming soon" placeholder.

## Stack

| Concern         | Choice                                                     |
| --------------- | ---------------------------------------------------------- |
| Framework       | Next.js 16.5 (App Router, Turbopack dev)                   |
| UI              | React 19.3, TypeScript 7 (strict), Tailwind CSS 4.3        |
| State           | Redux Toolkit + React Redux, RTK Query                     |
| Forms           | React Hook Form + Zod 4                                    |
| Icons / charts  | `lucide-react`, hand-rolled SVG charts                     |
| Lint / format   | Biome 2                                                    |
| Unit tests      | Vitest 5 + Testing Library (jsdom)                         |
| E2E             | Playwright                                                 |
| Package manager | pnpm                                                       |
| HTTP            | axios (`withCredentials`, `csrf_token` â†’ `X-CSRF-Token`) |

## Getting started

Start the backend first (it needs PostgreSQL, and Cloudinary/Resend keys for uploads and email):

```bash
cd ../erp-api
cp .env.example .env    # set DATABASE_URL, APP_ORIGIN=http://localhost:3000, Cloudinary, Resend
pnpm install
pnpm prisma:generate
pnpm db:migrate
pnpm db:seed
pnpm dev                # http://localhost:4000
```

Then start the frontend:

```bash
cp .env.example .env.local
pnpm install
pnpm dev                # http://localhost:3000
```

Seeded super-admin: `admin@example.com` / `ChangeMe123!`.

The browser calls `/api/v1/*` on the frontend origin and `next.config.ts` rewrites it to
`API_INTERNAL_URL` (default `http://localhost:4000`). Session cookies and CSRF protection are issued
by the API; `APP_ORIGIN` on the API must match the frontend origin.

## Scripts

```bash
pnpm dev            # dev server on :3000
pnpm build          # production build
pnpm start          # serve the production build
pnpm typecheck      # tsc --noEmit
pnpm lint           # biome check .
pnpm format         # biome format --write .
pnpm test           # vitest run
pnpm e2e            # playwright test (reuses :3000 or boots it; needs the API on :4000 with seeded data)
pnpm dev:api        # start the sibling ../erp-api dev server
pnpm build:api      # build ../erp-api
pnpm typecheck:api  # typecheck ../erp-api
pnpm test:api       # run ../erp-api tests
```

Playwright needs its browser once: `pnpm exec playwright install chromium`. The E2E config reuses an
existing dev server on port 3000 (or boots one with `next dev`) so the browser origin matches the API's
`APP_ORIGIN`. Keep the API running on port 4000 with seeded data; override `API_INTERNAL_URL` if the
backend is elsewhere. E2E sign-in uses the seeded super-admin and is subject to the API login rate
limit, so clear the rate-limit tables if you rerun it repeatedly within 15 minutes.

## Roles

The API is the source of truth for permissions; `toMe` in `src/lib/api-serializers.ts` maps the
authenticated user's module memberships to UI permissions, and `can(me, "permission")` from
`src/lib/permissions.ts` is the single frontend check used by the layout, pages and action buttons.

| Role        | Scope                                                             |
| ----------- | ----------------------------------------------------------------- |
| Super-admin | Everything: CRM, CMS, users, mailboxes                            |
| CMS admin   | Websites, catalogue, brands, blogs, pages, contacts, mailboxes    |
| CRM admin   | Dashboard, teams, emails, templates, tasks, CRM users             |
| Team leader | Own team dashboard, scoped emails, assignment/labelling, tasks    |
| Member      | Assigned emails, templates, own tasks, profile                    |
| Developer   | Module access granted by its memberships, without user management |

## What is implemented

- **Auth**: login, OTP verification (paste support, expiry timer, 60 s resend cooldown), set password,
  forgot password, logout and logout-all, all against the API with cookie sessions and CSRF.
- **Module catalog**: HRMS (coming soon), CMS and CRM cards, locked when not granted.
- **CRM dashboard**: stat cards, website/department/date filters, 14-day trend, lead status donut
  and volume per website, scoped to the signed-in user.
- **Teams**: All/Sales/Purchase tabs, create team, team detail with leader/admin, member open-email
  and open-task counts, add/remove members, deactivate.
- **Emails**: URL-backed filters (website, category, department, label, team, assignee, q, from, to,
  page), pagination, bulk label and assignment, exact row colours (`bg-green-700` / `bg-red-700`)
  with text badges and icons, detail view with assignment history, replies, lead status and
  "Add lead". Email HTML renders only through `<iframe sandbox="" srcDoc>` with a CSP that blocks
  remote images.
- **Templates**: default templates from the API, variable filling, copy to clipboard, and a send
  composer with a confirmation checkbox and a locked button while sending.
- **Tasks**: status tabs, priority/search filters, create/edit status, delete, optional email link.
- **Users**: super-admin sees all users; a CRM admin only sees CRM leaders/members and can create
  those roles. Invites are OTP-based; the creator never types a password. Resend invite supported.
- **CMS**: website picker and workspace tabs for settings, products (JSON import, upload,
  pagination), categories, blogs, page SEO, contacts, mailboxes (gated by `cms.mailboxes`), plus
  shared brands across websites.
- **Profile**: name/phone/avatar (2 MB limit), change password, revoke all sessions.
- **States**: skeleton loading, empty states, error states, `AccessDenied` for missing permissions,
  confirm dialogs before destructive actions, responsive from 360 px.

## Project layout

```text
src/
  app/                 App Router routes (auth, protected, CMS, CRM, admin)
  components/layout/   App shell, sidebar, topbar, module switcher
  components/ui/       Primitives: buttons, modal, table, tabs, charts, toasts, ...
  features/            Feature views, forms and Zod schemas
  lib/                 Permissions, CRM scoping/filtering, formatting, navigation,
                       CSRF bootstrap, API serializers
  store/               Redux store, uiSlice, RTK Query endpoints and axios base query
  types/api.ts         Domain types and permission union
e2e/                   Playwright specs for the critical flows
```

## Notes

- `src/lib/api-serializers.ts` normalises API payloads (dates, counts, joined fields) into the
  frontend domain types shared by pages and tests.
- Charts are small SVG components in `src/components/ui/charts.tsx`; there is no chart library.
- No `next/font`; a system font stack keeps the build offline-safe.
