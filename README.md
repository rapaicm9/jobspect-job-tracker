# Jobspect

[![CI](https://github.com/rapaicm9/jobspect-job-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/rapaicm9/jobspect-job-tracker/actions/workflows/ci.yml)

A job-application tracker for people running a serious search. You record each application
yourself; there is no scraping and no external data source. Each one moves through a fixed
pipeline and carries its context with it: the company, the people you spoke to, the interview
rounds, the notes, the deadlines. On top of that sit trends and analytics, reminders that fire
in your own timezone, and fields you define yourself.

The repository holds the whole system:

- **A .NET 10 backend**, built as a modular monolith. Five bounded contexts share one Postgres
  database and nothing else: a schema each, a `DbContext` each, and no module reading another's
  tables. It runs as an HTTP API and a background worker.
- **A Next.js web client**, which keeps the API tokens on its server and gives the browser only a
  session cookie. Its API types are generated from the contract the backend publishes.

Aspire starts everything locally with one command. Both halves are feature-complete and run on a
developer's machine; [nothing is deployed yet](#deployment).

---

## Contents

- [The product](#the-product)
- [Architecture](#architecture)
- [The web client](#the-web-client)
- [Repository layout](#repository-layout)
- [Stack](#stack)
- [API surface](#api-surface)
- [Cross-cutting behaviour](#cross-cutting-behaviour)
- [Getting started](#getting-started)
- [Development](#development)
- [Testing](#testing)
- [Deployment](#deployment)
- [Configuration reference](#configuration-reference)
- [Architecture decision records](#architecture-decision-records)
- [What's next](#whats-next)

---

## The product

### The pipeline

An application sits in exactly one stage. Four stages are **active** and ordered. The other four
are **terminal**: outcomes, with no order among themselves.

```
Active     Applied → Screening → Interview → Offer
Terminal   Accepted | Rejected | Withdrawn | Ghosted
```

A move is a `POST /applications/{id}/transition` rather than a patch of a stage field, and the
aggregate checks it against the state machine. There are five kinds of legal move, and the
activity log records which one happened:

| Kind | Move |
| --- | --- |
| **Advance** | To any later active stage. Skipping stages is allowed. |
| **Step back** | To any earlier active stage, for a move made by mistake. |
| **Terminal** | From an active stage to an outcome. Accepted is reachable from Offer only. |
| **Reopen** | From an outcome back to any active stage. |
| **Reclassify** | From one outcome to another, for the ghost that finally sends a rejection. Never to Accepted. |

Anything else is a `422`.

### What you can record

| | |
| --- | --- |
| **Applications** | Role, company, compensation (amount and currency), location, work mode, posting URL, source, applied date, application and offer-decision deadlines, CV and cover-letter labels. Lists filter by stage, campaign and custom field, and sort by applied date, deadline or custom field. |
| **Companies** | Created as you file an application, or chosen from the ones you already have. |
| **Contacts** | People, with a role, linked to a company, an application or both. |
| **Interviews** | Rounds on an application, each with a type, a format, a scheduled time and an outcome. |
| **Activity** | Your notes and an automatic log of every stage change, in one timeline per application. |
| **Custom fields** | Fields you define: text, number, date, checkbox, single-select, multi-select, URL. Number, date and select fields can be charted. |
| **Campaigns** | Separate searches with separate figures. Every account starts with one. |
| **Analytics** | A pipeline overview, then a funnel, response rates, time in stage, a weekly trend, breakdowns by source and work mode, custom-field charts, and a weekly goal. |
| **Reminders** | For an interview: the morning before and an hour before. For an application deadline: three days before and that morning. For an offer decision: three days before, the day before and that morning. Optionally, a follow-up for an application still in Applied after the number of days you choose. |

### Free and Pro

Freemium, no ads. Free covers unlimited applications with their contacts, interviews, notes and
reminders, and the pipeline overview. Pro is a **one-time unlock** of five capabilities:

| Entitlement | Unlocks |
| --- | --- |
| `CustomFields` | Defining custom fields and answering them. |
| `FullAnalytics` | Everything in analytics beyond the overview, including the weekly goal. |
| `FollowUpRules` | Automatic follow-up reminders. |
| `MultipleCampaigns` | More than one campaign. |
| `Export` | Downloading the whole account as one JSON file. |

Payment is mocked behind an `IBillingProvider` interface and no real money moves. Billing is here
to demonstrate the design; there are no plans to commercialize the app.

Entitlements are named for the feature rather than the tier. The server checks them twice, once as
a `Feature:*` authorization policy on the endpoint and again inside the handler.

They gate creating things, not getting at what is already there. An account without Pro can still
read the custom fields and answers it holds, rename or delete its campaigns, and clear a goal or a
follow-up rule. Deleting an account, and all its data with it, is free on every plan.

---

## Architecture

```
Browser ──session cookie──▶ Jobspect.Web ──bearer token──▶ Jobspect.Api ──▶ PostgreSQL
                                 │                              │               ▲
                                 └────────▶  Redis  ◀───────────┘               │
                                                                         Jobspect.Worker
```

### Modules

**One module = one bounded context = one Postgres schema = one `DbContext`.** No query or join
crosses a schema. A module's implementation is `internal`; other modules see only its `Contracts`
assembly, or the events it publishes.

| Module | Schema | Owns |
| --- | --- | --- |
| **Identity** | `identity` | Accounts, credentials, refresh tokens, timezone, account export and erasure. |
| **Applications** | `applications` | The core aggregate and its pipeline, plus campaigns, companies, contacts, interviews, activity and custom fields. |
| **Analytics** | `analytics` | A read model built from Applications' events. |
| **Notifications** | `notifications` | The reminder engine, the reminder feed and the follow-up rule. |
| **Billing** | `billing` | Plans and entitlements, the `Feature:*` policies, the mocked provider. |

Inside a module, code is organised in **vertical slices**: one folder per feature holding the
endpoint, its request and response, the handler and the validator. There is no MediatR and no
AutoMapper. Handlers are plain DI-registered classes, and mapping is hand-written.

### How modules talk

**By event, where nothing has to wait for the answer.** Applications never calls Analytics or
Notifications; they consume what it publishes. Events go through a **transactional outbox**: each
is written in the same transaction as the change it describes, dispatched afterwards, and marked
processed only once every handler has succeeded. A failure is retried with backoff. An event that
is safe to lose skips the outbox and is dispatched in process.

Delivery is **at-least-once and unordered**, so events state whole facts rather than deltas: a
stage change names both the stage it left and the stage it reached. Consumers apply an event by
when it happened, not when it arrived, so a late or repeated one cannot overwrite newer state.

**By a narrow query, where something does.** Apart from the identity of the caller, three
synchronous reads cross a module boundary:

- whether an account holds an entitlement, from Billing;
- an account's timezone, from Identity;
- the figures behind a custom-field chart, from Applications. It returns aggregates, so no
  individual answer leaves the module.

### Services

| Project | Role |
| --- | --- |
| `Jobspect.Web` | The Next.js web client and its server. The only service a browser talks to. |
| `Jobspect.Api` | The HTTP API. Hosts all five modules, issues and validates tokens, dispatches the outbox. |
| `Jobspect.Worker` | Runs the Quartz schedule that fires reminders and looks for overdue follow-ups. It serves no HTTP. |
| `Jobspect.MigrationService` | Applies every module's migrations, then exits. The API and the worker wait for it to succeed. |
| `Jobspect.AppHost` | Aspire orchestration: starts all of the above for development and renders the Docker Compose topology. |

### The boundaries are tested

An ArchUnitNET suite runs in CI and fails the build when:

- a module depends on another module's implementation, or on a host;
- a `Contracts` assembly depends on any implementation;
- a module's `DbContext` is reachable from outside it;
- anything but Notifications refers to the scheduler;
- the shared kernel depends on anything else in the solution.

A change that cannot pass needs a different design, not a relaxed rule.

---

## The web client

`src/Jobspect.Web` is a Next.js App Router application, and it covers the whole product. Two things
the API offers have no control on screen yet: signing out of every device at once, and picking a
company from the ones already recorded. Companies are typed by name instead.

| Screen | What it does |
| --- | --- |
| **Board** | The four active stages as columns. Drag a card to move it, forwards or back, or use the menu on it, which works from a keyboard and a phone too. Closing an application is a separate place to drop it that asks for the outcome. |
| **Applications** | A dense table, or cards on a phone. Filters and sorting live in the URL, so a view can be bookmarked. |
| **Application** | Everything about one application: its details, interviews, contacts, custom fields and timeline, with every legal move in a menu. |
| **Analytics** | The overview, funnel, rates, timing, trend and breakdowns, custom-field charts and the weekly goal. |
| **Reminders** | The feed, with an unread count in the navigation. |
| **Settings** | Timezone, theme, plan, custom fields, campaigns, follow-ups, data export and account deletion. |

A campaign switcher in the header scopes the board, the list and the figures. `Ctrl+K` or `Cmd+K`
opens a command palette from any signed-in screen. Signed-out visitors get a landing page, sign-in
and registration.

### The browser never holds a token

The Next.js server sits between the browser and the API. Signing in stores the access and refresh
tokens in Redis and gives the browser an HttpOnly, `Secure`, `SameSite=Lax` cookie holding a random
session id. Redis stores only a hash of that id, so a dump of it cannot be replayed as cookies.

Refresh needs care, because the API treats a reused refresh token as theft and revokes every token
descended from the same sign-in. Two tabs refreshing at once would sign the user out. So a refresh
takes a lock in Redis: one request exchanges the token, and the others wait for its result.

### Reads and writes

- **Server Components read.** Pages call the API during the server render. Only a few parts fetch
  from the browser, through the Next.js server: "load more" on long lists, and the unread count.
- **Server Actions write.** An action returns what the screen needs to show the result, so there is
  no second request that could fail and leave the page out of date.
- **An edit sends the whole record.** The API's `PUT` replaces rather than patches, so each form
  starts from the stored record and one function builds the complete request.
- **Creating twice is prevented.** The browser generates an idempotency key for each submission and
  reuses it on a retry, so a double click or a dropped connection makes one application, not two.

### Types follow the contract

`openapi-typescript` generates types from `docs/openapi/openapi.yaml`, and `openapi-fetch` makes the
calls. CI regenerates the types and fails if they differ from the committed ones, so a backend
change that breaks the client shows up in the same pull request. Generated types stay inside
`src/server/api`; screens work with view models.

ESLint enforces that and four other boundaries: features import each other only through their index
files, the design system imports neither features nor server code, every server module is marked
`server-only`, and the route folder holds only routes.

### When something is missing

- **Absent is not zero.** An account with no response rate yet is told so, not shown 0%.
- **Failures stay local.** A panel that cannot load says so and the rest of the page still works. A
  board column that failed never looks like an empty one.
- **Times are shown in the account's timezone**, not the browser's, so they agree with the
  reminders.

### Accessibility and design

The target is WCAG 2.2 AA. axe checks the screens in CI, and a separate test measures the contrast
of the colour tokens in both themes. The board works without a pointer, every chart has a table
beside it, and touch targets grow to 44px on touch screens. Dark is the default theme and light is a
setting.

Components are shadcn/ui on Base UI, copied into `src/ui` and owned here. Tailwind's default palette
is removed, so a colour outside the design tokens has no effect.

### Security headers and telemetry

Pages carry a Content-Security-Policy with a fresh nonce per request and, in production, no
`unsafe-inline`. Traces start at the Next.js server and continue through the API to its database
queries. Every span passes an allowlist before it is sent. Page addresses, query strings, record ids
and error messages are left out, because any of them could say who somebody applied to.

---

## Repository layout

```
Jobspect.AppHost/              Aspire orchestration and Compose publishing
docs/
  adr/                         Backend decision records
  openapi/openapi.yaml         The committed API contract
src/
  Jobspect.Api/                HTTP host: composition root and cross-cutting middleware
  Jobspect.Worker/             Background host: the reminder schedule
  Jobspect.MigrationService/   One-shot migration runner
  Jobspect.Infrastructure/     Event bus, outbox, shared persistence helpers
  Jobspect.SharedKernel/       Ids, results, money, event abstractions, paging
  Jobspect.ServiceDefaults/    OpenTelemetry, health checks, resilience, discovery
  Modules/<Module>/
    Jobspect.Modules.<Module>/           Domain, Features (vertical slices), Persistence
    Jobspect.Modules.<Module>.Contracts/ The only part other modules may reference
  Jobspect.Web/                The Next.js web client
    src/app/                   Routes, and nothing else
    src/features/              One folder per feature: components, queries, actions
    src/server/                API client, sessions, telemetry. Never reaches the browser
    src/ui/, src/styles/       Design system and tokens
    src/lib/                   Dates, money, enums and other shared helpers
    test/, e2e/                Vitest and Playwright suites
    docs/adr/                  Web client decision records
tests/
  Jobspect.ArchitectureTests/  The boundary rules, executable
  Jobspect.IntegrationTests/   The real API against real Postgres and Redis
  Jobspect.Modules.*.Tests/    Per-module unit tests
  Jobspect.Infrastructure.Tests/, Jobspect.SharedKernel.Tests/
```

---

## Stack

### Backend

| | |
| --- | --- |
| **Runtime** | .NET 10, C# 14. SDK pinned in `global.json`. |
| **Web** | ASP.NET Core 10 Minimal APIs, no controllers. `TypedResults` unions, URL-segment versioning, OpenAPI 3.1. |
| **Data** | EF Core 10 and Npgsql 10 over PostgreSQL 18. UUIDv7 keys; snake_case columns via `EFCore.NamingConventions`. |
| **Redis** | StackExchange.Redis. Holds the idempotency replay cache and the Data Protection key ring. |
| **Background** | Quartz.NET with a persistent job store in PostgreSQL. |
| **Orchestration** | Aspire 13, for development and for rendering Docker Compose. |
| **Observability** | OpenTelemetry over OTLP, viewed in the Aspire dashboard. |
| **Testing** | xUnit v3, Shouldly, ArchUnitNET, Testcontainers. |

### Web client

| | |
| --- | --- |
| **Framework** | Next.js 16.3 (App Router), React 19.2, TypeScript, Node 24. |
| **API** | `openapi-typescript` and `openapi-fetch`. |
| **Sessions** | Redis, through `ioredis`. |
| **State and forms** | TanStack Query for long lists and polling, `nuqs` for URL state, React Hook Form with Zod 4. |
| **Interface** | Tailwind CSS 4, shadcn/ui on Base UI, Lucide icons, the Geist typeface, dnd-kit, Recharts. |
| **Observability** | OpenTelemetry through `@vercel/otel`. |
| **Testing** | Vitest, Testing Library, MSW, Playwright, axe. |

Dependencies are limited to permissive licences such as MIT and Apache 2.0. In the web client CI
enforces it: anything else fails the build unless `scripts/check-licences.mjs` names it with a
reason.

The backend build has been strict since the first commit: nullable enabled, warnings as errors,
analyzers at `latest`, code style enforced. That makes `CA1848` an error, which is why every log
call is a source-generated `[LoggerMessage]` method.

---

## API surface

Every route is versioned (`/api/v1/…`) and scoped to the calling account. **A resource owned by
another user is reported as absent, not forbidden**: the ownership check is part of the query, and
a `403` would confirm that the row exists. Every error is RFC 9457 ProblemDetails; stack traces and
EF exceptions never leave the host.

| Resource | Endpoints |
| --- | --- |
| Identity | `POST /identity/register`, `/login`, `/refresh`, `/logout`, `/logout-all` |
| Account | `GET`/`PUT`/`DELETE /account`, `GET /account/export` |
| Billing | `GET /billing/plan`, `POST /billing/purchase` |
| Applications | `GET`/`POST /applications`, `GET`/`PUT`/`DELETE /applications/{id}`, `POST /applications/{id}/transition`, `POST /applications/transitions` |
| Companies | `GET /companies` (type-ahead) |
| Contacts | `GET`/`POST /contacts`, `GET`/`PUT /contacts/{id}` |
| Interviews | `GET`/`POST /applications/{applicationId}/interviews`, `GET`/`PUT /…/interviews/{interviewId}` |
| Activity | `GET`/`POST /applications/{applicationId}/activity` |
| Custom fields | `GET`/`POST /custom-fields`, `GET`/`PUT /custom-fields/{id}` |
| Campaigns | `GET`/`POST /campaigns`, `GET`/`PUT`/`DELETE /campaigns/{id}` |
| Analytics | `GET /analytics/overview`, `/analytics/insights`, `/analytics/custom-fields/{definitionId}`, `GET`/`PUT`/`DELETE /analytics/goal` |
| Reminders | `GET /reminders`, `GET /reminders/unread-count`, `POST /reminders/{id}/dismiss`, `GET`/`PUT`/`DELETE /reminder-rule` |

### The contract

`docs/openapi/openapi.yaml` is generated, not written by hand: the integration suite boots the real
API and saves what it serves. A test fails if the committed file and the running API disagree, so a
contract change always shows up as a diff in the pull request. To regenerate it:

```bash
JOBSPECT_WRITE_OPENAPI=1 dotnet test tests/Jobspect.IntegrationTests
```

```powershell
$env:JOBSPECT_WRITE_OPENAPI = '1'; dotnet test tests/Jobspect.IntegrationTests; Remove-Item Env:JOBSPECT_WRITE_OPENAPI
```

Then run `pnpm api:generate` in `src/Jobspect.Web` to bring the client's types into line.

In Development the API also serves the document at `/openapi/v1.json` and `/openapi/v1.yaml`, with a
reference UI at **`/scalar`** that calls the real API. Neither exists in other environments, because
the document describes everything the host maps, developer shortcuts included.

Numbers are strict: unlike the ASP.NET Core default, a quoted number in a JSON body is refused.
Accepting both would turn every integer in the contract, and in every generated client, into
"integer or string".

---

## Cross-cutting behaviour

This section covers the backend. The web client's equivalents are [described above](#the-web-client).

**Authentication.** ASP.NET Core Identity supplies the user store and password hashing; the API
issues its own tokens. The access token is a ten-minute JWT signed with **ES256**, so another
service could validate it with the public key alone. It carries an opaque user id and a token
version, and no personal data. The refresh token is an opaque 256-bit value, stored hashed and
replaced on every use; presenting one that was already replaced revokes the whole chain. Logging out
deletes the device's token, and logging out everywhere invalidates every token the account has.

**Idempotency.** Any authenticated `POST` honours an `Idempotency-Key` header, backed by a per-user
replay cache in Redis. The key is claimed atomically, so two simultaneous requests cannot both
proceed. It is tied to the method, path and body, so reusing it for a *different* request is refused
rather than answered with the first one's result. `PUT` and `DELETE` are idempotent already and take
no key. If Redis is unreachable the request fails rather than running without the guarantee it asked
for.

**Pagination.** Every paged list uses keyset cursors in one shared envelope. Each list sorts by its
natural key and then by id, so nothing repeats or vanishes at a page edge. A cursor is opaque, and
one taken from a different list or sort order is refused. There is no total count, by design.

**Reminders.** Each reminder is a row holding the UTC instant it is due, computed from the owner's
IANA timezone. Changing a date or closing an application withdraws the reminders that no longer
apply, and an event arriving late or twice cannot bring one back. A database constraint, rather than
a check that could race, stops the same reminder being delivered twice.

**Edge hardening.** Responses carry strict security headers (`default-src 'none'`, relaxed only for
the Development reference page) and no `Server` banner. CORS refuses every origin not listed, and
none needs to be, since browsers talk to the web client instead. Rate limits are per IP address and
apply before authentication, with a tighter limit on the identity routes.

**Privacy.** Tokens and request bodies stay out of the logs, since bodies carry users' own notes. In
an account export, each module contributes the data it owns. Erasure is recorded in the outbox in the
same transaction that accepts it and retried until every module has finished, so a crash midway does
not leave data behind.

**Observability and health.** The API and the worker export traces, metrics and logs over OTLP, with
database queries included in each request's trace. The API and the web client both answer
`/health/ready` and `/health/live` with a bare status and no detail.

---

## Getting started

### Prerequisites

- **.NET 10 SDK**, `10.0.400` or a later patch of that band (pinned in `global.json`).
- **Node.js 24** or later, and **pnpm 11**, for the web client.
- **Docker.** Aspire runs Postgres and Redis as containers, and so do the integration tests.
- **OpenSSL**, to create the local keys below. On Windows, Git Bash includes it.
- The **Aspire CLI**, only if you prefer `aspire run` or want to publish.

### 1. Create the local secrets

The system needs an ES256 key pair, which the API signs access tokens with, and a random key that
Next.js encrypts Server Action data with. The AppHost declares all three values as secret parameters
and reads them from its own user-secrets store, so none of them lands in a tracked file.

From the repository root, using Git Bash on Windows:

```bash
export MSYS_NO_PATHCONV=1   # stops Git Bash rewriting a key that starts with "/"; harmless elsewhere

openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out jwt.key
openssl ec -in jwt.key -pubout -out jwt.pub

dotnet user-secrets --project Jobspect.AppHost set "Parameters:identity-jwt-private-key" "$(cat jwt.key)"
dotnet user-secrets --project Jobspect.AppHost set "Parameters:identity-jwt-public-key"  "$(cat jwt.pub)"
dotnet user-secrets --project Jobspect.AppHost set "Parameters:web-server-actions-encryption-key" "$(openssl rand -base64 32)"

rm jwt.key jwt.pub
```

Use a separate key pair for every environment, or one environment's tokens will be accepted by
another. Replacing the pair invalidates access tokens but not refresh tokens, so signed-in users
recover on their next refresh.

### 2. Run it

```bash
dotnet run --project Jobspect.AppHost
```

Aspire starts Postgres and Redis, applies the migrations, then starts the API, the worker and the
web client, installing the client's packages first. It generates the Postgres and Redis passwords
and keeps them in the same user-secrets store.

| | |
| --- | --- |
| Web client | `http://localhost:3000` |
| API | `https://localhost:7065` and `http://localhost:5001` |
| API reference | `https://localhost:7065/scalar` |
| Aspire dashboard | printed on startup |

Open the web client and create an account. To try the Pro features, unlock them under
**Settings → Plan**; no payment is taken. When working against the API alone,
`POST /api/v1/billing/dev/grant-pro` does the same and exists in Development only.

The Postgres and Redis containers keep running after you stop the AppHost, and the next run reuses
them. Development data lives in a Docker volume.

---

## Development

### Backend

From the repository root:

```bash
dotnet build                                # analyzers run here; warnings are errors
dotnet format                               # fix formatting
dotnet test                                 # unit, integration and architecture tests (needs Docker)
```

Each module owns its migrations, inside its own schema:

```bash
dotnet ef migrations add <Name> \
  --project src/Modules/<Module>/Jobspect.Modules.<Module> \
  --context <Module>DbContext \
  -o Persistence/Migrations
```

The migration service applies them. The hosts never migrate on startup, because two instances racing
to alter one schema would break a deployment.

### Web client

From `src/Jobspect.Web`:

```bash
pnpm install
pnpm typecheck
pnpm lint                                   # includes the import boundaries
pnpm format                                 # fix formatting
pnpm test                                   # unit tests
pnpm api:generate                           # regenerate types after a contract change

pnpm exec playwright install chromium       # once
pnpm test:e2e                               # public pages, theme and accessibility
pnpm test:e2e:auth                          # signed-in screens (needs Docker)
```

Run the client through the AppHost rather than with `pnpm dev`, which lacks the API address and the
Redis connection string the AppHost supplies.

### CI

`.github/workflows/ci.yml` runs two parallel jobs on every pull request and every push to `main`:

- **build** restores, builds in Release, verifies formatting and runs the full .NET test suite
  against real containers.
- **web** type-checks, lints, verifies formatting and dependency licences, runs the unit tests,
  checks the generated types against the contract, and runs both Playwright suites against a
  production build.

---

## Testing

| Suite | What it covers |
| --- | --- |
| `Jobspect.Modules.*.Tests` | Domain and handler logic per module. The pipeline is covered exhaustively: every pair of stages, legal or not. |
| `Jobspect.IntegrationTests` | The real API against real PostgreSQL and Redis through Testcontainers, never EF's in-memory provider. Includes the contract check and recovery from failed event delivery. |
| `Jobspect.ArchitectureTests` | The module boundaries, as executable rules. |
| `Jobspect.Infrastructure.Tests`, `Jobspect.SharedKernel.Tests` | The event bus, outbox event registration, paging cursors, local dates. |
| `Jobspect.Web/test` | The client's logic: session refresh, request building, date and money handling, board moves, error mapping. |
| `Jobspect.Web/e2e` | A browser against the production build. The public suite covers security headers, colour contrast and accessibility. The signed-in suite drives every screen with a real Redis and a stand-in API typed from the contract. |

No test calls an external service. No automated test yet runs the web client against the real API;
the shared contract is what holds the two together.

---

## Deployment

**Nothing is deployed yet.** The system has only run locally, and the topology below has been
generated but not started. The web image is known to be unfinished: the Dockerfile Aspire writes for
it copies a `public/` folder the project does not have, and it does not pass the Server Actions key
to `next build`, which is when Next.js needs it.

```bash
aspire publish
```

This renders the AppHost graph into `Jobspect.AppHost/aspire-output/` as a Docker Compose topology:
the Aspire dashboard, Postgres, Redis, the migration service, the API, the worker and the web
client. The API and the worker start only after the migrations succeed. The web client is published
on port 3000; the API is reachable only from inside the Compose network.

The output is git-ignored. `AppHost.cs` is the source of truth, so publish again rather than editing
the result.

Beside the topology, publishing writes an `.env` listing every value the deployment has to supply:

- image names for the API, the worker, the migration service and the web client;
- the API's port;
- the Postgres and Redis passwords;
- the ES256 key pair and the Server Actions key, created as in
  [Getting started](#1-create-the-local-secrets) and unique to that environment.

The two PEM keys span several lines, so wrap each in single quotes. Keep the filled-in file on the
deployment host.

Before the web client is exposed to real traffic, two things need attention. It expects a reverse
proxy in front of it to terminate TLS. And because it makes every API call from its own address, all
of its users share one per-IP rate limit, so the API's limits have to be raised to match.

---

## Configuration reference

Aspire supplies the connection strings, keys and addresses, both locally and in the generated
Compose file. The rest are optional.

### API and worker

| Key | Meaning |
| --- | --- |
| `ConnectionStrings__jobspect` | PostgreSQL. |
| `ConnectionStrings__cache` | Redis. |
| `Identity__Jwt__PrivateKeyPem` | ES256 private key, PEM. API only. |
| `Identity__Jwt__PublicKeyPem` | ES256 public key, PEM. API only. |
| `RateLimiting__GlobalPermitLimit` | Requests per minute per IP address. Default 100; 1000 in Development. |
| `RateLimiting__AuthPermitLimit` | The same for the identity routes. Default 10; 100 in Development. |
| `ReverseProxy__KnownNetworks__0`, `__1`, … | Networks, in CIDR form, whose forwarded client addresses the API trusts. |
| `Cors__AllowedOrigins__0`, `__1`, … | Origins allowed to call the API from a browser. The web client does not need an entry. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Telemetry collector. Nothing is exported without it. |

### Web client

| Key | Meaning |
| --- | --- |
| `JOBSPECT_API_BASE_URL` | Address of the API. The server refuses to start without it. |
| `ConnectionStrings__cache` | Redis, in StackExchange.Redis or `redis://` form. |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Base64 key of 16, 24 or 32 bytes. Every instance must share it, and `next build` needs it too. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Telemetry collector, over OTLP/HTTP. Nothing is exported without it. |
| `JOBSPECT_SITE_URL` | Public address of the site, for link previews, canonical links and the sitemap. Taken from each request when it is not set. |
| `GIT_SHA`, `DEPLOYMENT_VERSION` | Build and deployment ids, for running several instances. |

---

## Architecture decision records

The reasoning behind anything surprising above is recorded in two logs, one for the backend and one
for the web client. Each has one record per topic, amended in place. Numbers are retired rather than
reused, so gaps are expected.

### Backend

| | |
| --- | --- |
| [0000](docs/adr/0000-record-architecture-decisions.md) | Record architecture decisions |
| [0001](docs/adr/0001-modular-monolith-vertical-slices.md) | Modular monolith with vertical slices and enforced boundaries |
| [0002](docs/adr/0002-platform-and-library-baseline.md) | Platform and library baseline |
| [0003](docs/adr/0003-authentication-and-token-model.md) | Authentication and token model |
| [0004](docs/adr/0004-custom-field-storage.md) | Custom field storage and querying |
| [0005](docs/adr/0005-entitlements-and-mocked-billing.md) | Entitlements and mocked billing |
| [0006](docs/adr/0006-reminder-scheduling-and-delivery.md) | Reminder scheduling and delivery |
| [0007](docs/adr/0007-testing-stack.md) | Testing stack |
| [0008](docs/adr/0008-list-pagination.md) | List pagination |
| [0009](docs/adr/0009-durable-event-delivery.md) | Durable event delivery |
| [0011](docs/adr/0011-idempotent-mutations.md) | Idempotent mutations |
| [0016](docs/adr/0016-analytics-read-model.md) | Analytics read model |
| [0017](docs/adr/0017-custom-field-charts-across-the-boundary.md) | Custom-field charts across the module boundary |
| [0018](docs/adr/0018-the-committed-api-contract.md) | The committed API contract and client generation |
| [0019](docs/adr/0019-moving-several-applications-at-once.md) | Moving several applications in one request |

### Web client

| | |
| --- | --- |
| [0000](src/Jobspect.Web/docs/adr/0000-frontend-decision-records.md) | Frontend decision records |
| [0001](src/Jobspect.Web/docs/adr/0001-board-holds-four-columns.md) | The board holds four columns, not eight |
| [0002](src/Jobspect.Web/docs/adr/0002-design-token-architecture.md) | Design tokens |
| [0003](src/Jobspect.Web/docs/adr/0003-full-replace-writes.md) | Full-replace writes |
| [0004](src/Jobspect.Web/docs/adr/0004-instants-in-the-accounts-timezone.md) | Instants in the account's timezone |
| [0005](src/Jobspect.Web/docs/adr/0005-a-write-shows-its-own-result.md) | A write shows its own result |
| [0006](src/Jobspect.Web/docs/adr/0006-how-the-analytics-charts-are-drawn.md) | How the analytics charts are drawn |
| [0007](src/Jobspect.Web/docs/adr/0007-what-telemetry-may-carry.md) | What telemetry may carry |

---

## What's next

- **A first deployment.** Finish the web image, put a reverse proxy in front, and add backups,
  alerting and a test run against the deployed system.
- **A Flutter mobile client**, generated from the same contract, with tokens in the phone's secure
  storage.
- **Push notifications for reminders**, which arrive with the mobile client. Today reminders appear
  in the app only.
- **Passkeys** (WebAuthn/FIDO2) as an additional way to secure an account.
