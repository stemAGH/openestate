# Contributing to OpenEstate

Thanks for considering a contribution. Check existing patterns before
changing authentication, tenancy, the ledger or the plugin boundary.

## Ground rules

- Read the [project constitution](#project-constitution) first. In particular,
  self-hostability, the append-only ledger model, master-driven
  configuration, multi-tenancy, and the security rules are non-negotiable.
- All contributions are licensed under AGPL-3.0-only (see [LICENSE](LICENSE)).
  By submitting a PR you agree your changes are licensed accordingly.
- Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`, ...).

## Getting set up

```bash
pnpm install
pnpm --filter @openestate/db generate
pnpm dev
```

This runs the dev servers (API + both frontends) directly against a local
PostgreSQL/Redis you point `apps/api/.env` at. There is no Docker
anywhere in this repo — you bring Postgres and Redis, the same way a
real install does.

## Before opening a PR

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` needs a real Postgres + Redis — see "Local test
infrastructure" below for the one script that provisions everything else
against them.

Every endpoint needs: a zod DTO, an OpenAPI decorator, a permission guard,
an e2e happy-path test, and one authz-failure test. See the
[definition of done](#definition-of-done-for-any-feature).

**Auth-related PRs specifically** (`apps/api/src/auth/`,
`apps/api/src/portal-auth/`, `apps/web/src/lib/api.ts`,
`apps/portal/src/lib/api.ts`, or anything touching login/2FA/refresh/
password-reset/CSRF): staff and portal auth are mirrored
implementations by design, not by accident, and a fix or change to one
side can break the other.
Before opening the PR, confirm:

- [ ] The equivalent staff-side or portal-side code path was checked
      for the same defect/change, not assumed to be fine.
- [ ] If only one side needed the change, the PR description says
      *why* the other side doesn't (an intentional asymmetry, not an
      oversight).
- [ ] Every session-issuing or token-rotating branch (login, 2FA
      verify, refresh, invite/reset-consume) on the side(s) you
      touched still sets its CSRF cookie — an early return before that
      call is the exact shape both prior incidents took.
- [ ] `apps/web/src/lib/api.ts` and `apps/portal/src/lib/api.ts` were
      diffed against each other if either changed — they're expected
      to stay near-identical.
- [ ] You clicked through the affected flow in a real browser, on
      both staff and portal, before opening the PR — not just ran the
      tests. Every real auth bug found in this codebase so far was
      caught by exercising the flow, none by reading the code or by
      the tests that already existed at the time.

## Local test infrastructure

**There is no Docker in this repo.** OpenEstate installs natively —
systemd + nginx against a PostgreSQL and Redis you run yourself (see
`docs/docs/installation.md` and `deploy/native/`) — and the test suite
follows the same rule: bring your own PostgreSQL 16 and Redis 7.

One script provisions everything else against them:

```bash
./scripts/test-setup.sh   # creates the openestate_test database and its
                          # roles, applies migrations, seeds
source .test-env          # exports DATABASE_URL_TEST* and REDIS_TEST_URL
pnpm test
```

`./scripts/test-setup.sh teardown` drops the test database again. It
refuses to drop anything whose name doesn't end in `_test`.

- Defaults to Postgres on `localhost:5432` and Redis on `localhost:6379`.
  Override with `TEST_PG_HOST` / `TEST_PG_PORT` / `TEST_REDIS_HOST` /
  `TEST_REDIS_PORT`; the generated `.test-env` carries whatever you chose
  through to both the backend suite and `apps/e2e`.
- Connects as an admin either through `sudo -u postgres` (local peer
  auth, the default) or over TCP if you set `PGPASSWORD`.
- Role creation is delegated to `deploy/native/setup-database.sh` — the
  same script a real install runs, parameterized to create
  `openestate_test_app`/`openestate_test_system` here instead of a real
  install's `openestate_app`/`openestate_system` — rather than a second
  copy of the same SQL.
- **Safe to run on a cluster that also hosts a real install.** Test
  provisioning's role names are structurally different from a real
  install's, so there is nothing left to collide — unlike an earlier
  version of this script, which used the same role names as a real
  install and could reset its passwords.

Don't add production-install functionality to these files — that belongs
in `deploy/native/`.

## Reporting bugs / requesting features

Open a GitHub issue. Security issues are handled separately — see
[SECURITY.md](SECURITY.md), do not open a public issue for a vulnerability.

## Plugin contributions

The plugin system shipped in Phase 7. There's no standalone
plugin-development guide yet — read the
[`generic-sales`](https://github.com/stemAGH/openestate/tree/master/plugins/generic-sales)
plugin alongside `packages/plugin-sdk`'s capability-gated `PluginContext`
API; it's the closest thing to one today. Vertical-specific logic belongs
in a plugin, not in core.

## Project constitution

OpenEstate is a self-hosted CRM for Indian real estate. Support other
verticals through configuration and plugins while keeping the core shared.

Older source comments refer to these rules as `CLAUDE.md`. Keep personal
assistant instructions local. The internal decisions log and operational
plans are maintained privately.

### Non-negotiable principles

1. SELF-HOSTABLE FIRST. Everything must run from a single documented
   install command against infrastructure the self-hoster already
   controls — today that's `sudo ./install-native.sh`
   (`deploy/native/`), talking to a PostgreSQL/Redis/nginx the admin
   runs themselves. No mandatory external SaaS dependencies. Optional
   integrations (SMS, email, lead portals) degrade gracefully when not
   configured.
   **Historical note**: this principle originally named
   `docker compose up` — true through Phase 8's release. Native install
   replaced it as the supported production path, and every Docker
   artifact (the compose stack, the three Dockerfiles, and later the
   test-only compose file) was deleted outright afterwards. There is no
   Docker anywhere in this repo now — not for production, not for CI,
   not for tests.
2. LEDGER, NOT MUTATION. Financial records (receipts, payments,
   refunds, commissions) are append-only. Corrections are reversal
   entries, never UPDATE or DELETE on financial rows. Balances are
   always computed from the ledger.
3. MASTER-DRIVEN. No business constant is hard-coded. Tax rates,
   charge types, interest rules, letter templates, inquiry sources,
   follow-up types — all live in database "master" tables that
   admins configure. India-specific values ship as SEED DATA, not
   code, so other countries can replace them.
4. MULTI-TENANT BY DESIGN. Hierarchy: Company → Project → Tower →
   Floor → Unit. Every domain table carries `company_id`. Isolation
   is enforced in the data layer (Postgres row-level security +
   a Prisma middleware guard), never only in controllers.
5. EXTENSIBLE, NOT FORKABLE. Custom fields (EAV/JSONB per entity),
   module enable/disable flags, a plugin API, webhooks, and
   configurable terminology (a "Unit" can be relabelled "Vehicle",
   "Policy", "Plot") are core features. Vertical logic goes in
   plugins.
6. API-FIRST. Every feature is a documented REST endpoint before it
   is a screen. OpenAPI spec is generated from code and must stay
   in sync (CI fails otherwise).

### Stack (do not deviate without asking)

- Monorepo: pnpm workspaces + Turborepo
- Backend: NestJS 10, TypeScript strict mode, Prisma ORM
- Database: PostgreSQL 16 (RLS enabled), Redis 7 (BullMQ queues)
- Frontend: React 18 + Vite + TypeScript, TanStack Query,
  react-hook-form + zod, Tailwind CSS
- Auth: self-hosted JWT (short-lived access + rotating refresh
  tokens), argon2id password hashing, TOTP 2FA
- Files: local disk by default, S3-compatible driver optional (any
  S3-compatible endpoint — MinIO, Ceph, a cloud bucket)
- Docs/PDF: server-side PDF generation for receipts, demand letters,
  statements (use @react-pdf/renderer or pdfmake — pick one, stay
  consistent)
- Tests: Vitest (unit), Supertest (API), Playwright (e2e smoke)
- Lint/format: ESLint + Prettier, enforced in CI (GitHub Actions)

### Repo layout

```text
apps/api        NestJS backend
apps/web        Staff admin SPA
apps/portal     Customer + broker portal SPA (role-routed)
packages/db     Prisma schema, migrations, seed data
packages/shared Types, zod schemas, constants shared FE/BE
packages/sdk    Generated TypeScript API client (from OpenAPI)
plugins/        First-party plugins (lead sources, messaging)
deploy/native/  Production install: install-native.sh, systemd unit,
                nginx config, upgrade/backup/restore/uninstall scripts
docs/           Docusaurus site: install, admin, API, plugin dev
```

### Security rules

- Validate EVERY input with zod at the API boundary; whitelist,
  never blacklist. Reject unknown fields.
- Parameterized queries only (Prisma). Raw SQL requires a comment
  justifying it and must use parameter binding.
- AuthZ: RBAC with permissions checked in guards AND row-level
  security in Postgres. Portal users (customers/brokers) get
  separate, minimal-scope roles; they can only ever read rows
  keyed to their own applicant_id/broker_id.
- Rate limiting on all auth endpoints and portal endpoints
  (@nestjs/throttler + Redis store).
- Account lockout after repeated failed logins: 5 wrong passwords locks
  the account for a flat 15 minutes (not an escalating backoff — the same
  15-minute lock repeats on every subsequent failure until a successful
  login).
- Secrets only via environment variables; ship `.env.example`,
  never a real `.env`. Generate strong defaults in
  `deploy/native/install-native.sh`.
- Security headers via helmet; strict CORS allowlist from env;
  CSRF protection on cookie-based portal sessions.
- File uploads: extension + MIME + magic-byte validation, size
  caps, randomized storage names, never served with user-supplied
  Content-Type, images re-encoded.
- Audit log: every create/update/delete on domain entities writes
  an immutable audit row (actor, entity, before/after diff, IP,
  timestamp). Financial and auth events always audited.
  **Not yet fully true (note added 2026-09-24, v0.7.1):** v0.7.1 fixed
  audit rows being silently dropped on 53 write paths, rows written
  without an actor or IP, and failed audit writes reporting success.
  Still open, tracked in docs/todo.md: UPDATE rows record after-values
  only (before = null); audit_logs is not append-only at the database
  level; writes through updateMany/createMany/deleteMany/upsert on
  audited models (role permissions among them) write no audit row.
- PII: encrypt PAN numbers at rest (AES-256-GCM, key from env);
  mask PAN/phone in list views and logs. NEVER store Aadhaar
  numbers. Structured logger (pino) with a redaction list.
- Sessions: refresh-token rotation with reuse detection; logout
  revokes server-side.
- Dependency hygiene: lockfile committed, `pnpm audit` in CI,
  Dependabot config (npm + github-actions ecosystems).
- No `eval`, no dynamic `require`, no shelling out with user input.

### India-first rules (ship as seed data + pluggable services)

- Currency: INR with lakh/crore digit grouping (₹12,10,000) via a
  shared formatter; all money stored as integer paise (BigInt),
  never floats.
- GST: CGST/SGST/IGST split based on company vs customer state
  codes; GSTIN validation (regex + checksum); HSN/SAC on charge
  masters; GST rate master with effective-date ranges.
- TDS: 194-IA (1% on property transfers above threshold) supported
  via TDS master; thresholds/dates configurable, seeded not coded.
- PAN: format validation, encrypted storage, masked display.
- RERA: project-level RERA registration number + configurable
  compliance fields; shown on letters and portal.
- SMS: DLT-compliant template model (template ID, header/sender ID
  fields) because Indian SMS requires registered templates;
  providers (MSG91, Textlocal, generic HTTP) as plugins.
- Dates: IST default timezone, DD-MM-YYYY display; financial-year
  (Apr–Mar) helpers for reports.
- Compliance posture: design for DPDP Act 2023 — consent capture
  field on leads, data-export endpoint per applicant, retention
  config. Do not claim legal compliance in docs; provide the tools.

### Coding conventions

- TypeScript strict; no `any` without an eslint-disable comment
  explaining why.
- Every module: controller → service → repository layering; business
  logic in services, Prisma calls in repositories.
- Every endpoint: zod DTO, OpenAPI decorator, permission guard,
  e2e test happy path + one authz-failure test.
- Money math only through the shared `Money` utility (paise BigInt).
- Migrations are forward-only; never edit an applied migration.
- Every new migration's folder name must sort after the newest migration on
  master (dependency order = name order on a fresh install).
- Conventional commits. Every phase ends with all tests green and
  `sudo ./deploy/native/install-native.sh` working from scratch.
- Never add Co-Authored-By trailers or "Generated with Claude Code"
  lines to commits or PR descriptions.

### Definition of done for any feature

types → zod schema → migration → service + tests → endpoint +
OpenAPI → UI → seed/demo data → docs page stub → audit logging

Rebuild the API with `pnpm --filter @openestate/api build` before running
HTTP tests locally. They load compiled code from `apps/api/dist`.

Before shipping a feature, a person must complete the affected workflow
in a real browser. API tests alone can miss broken navigation, form
validation and browser cookie enforcement.
