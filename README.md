# FeeDesk

For the shortest setup, see [INSTRUCTIONS.md](INSTRUCTIONS.md). The [submission guide](SUBMISSION.md) includes the full walkthrough.

A multi-school fee collection workspace with NestJS, Next.js, MongoDB, Mongoose and strict TypeScript. The gateway is simulated locally. No real money or card data is involved.

## Start locally

Install Docker with Compose, then run

```bash
docker compose up --build
```

Open [the workspace](http://localhost:3000), [Swagger](http://localhost:3001/api/docs), or [OpenAPI JSON](http://localhost:3001/api/docs-json). Readiness is available at [the API health endpoint](http://localhost:3001/api/health/ready). Compose initializes a single-node MongoDB replica set for transactions. Data persists in the named volume across restarts.

## Seed a demo

Copy `.env.example` to `.env` and set unique 12–128 character values for `SEED_PLATFORM_PASSWORD` and `SEED_DEMO_PASSWORD`. The platform email defaults to `platform@feedesk.local`. Keep the file private.

```bash
docker compose --profile tools run --build --rm seed-demo
docker compose --profile tools run --rm seed-demo npm run seed:demo -w @feedesk/api -- --invoices 100000
```

The seed creates one platform admin, Maple Academy and River School, one admin and two parents per school, and five students per school linked to both parents. It creates the requested total number of issued invoices across both schools. The default is 10. Use `admin.maple@example.test`, `parent1.maple@example.test`, or the corresponding `river` addresses. New accounts must change their temporary passwords on first login. Repeating the seed preserves existing credentials and invoices. Seeding is disabled in production. Large seeds write in batches of 500 and can take several minutes.

To provision only a platform admin, run `docker compose --profile tools run --build --rm seed-platform`. Platform admins can create schools and initial admins through the UI.

## School administration and platform recovery

School admins see their signed-in email in the workspace. Platform admins can open a school from the directory to view its administrators and reset an active school administrator's password. A reset requires the platform admin's current password, invalidates the target's sessions and requires a password change at next login. The reset is audited.

There is no shared default password. If the platform password is forgotten, an operator with server and database access can run the offline recovery command. It resets an existing active platform account only. Set the variables temporarily in your private shell, using a unique 12–128 character temporary password.

```bash
export ALLOW_PLATFORM_PASSWORD_RECOVERY=true
export RECOVERY_PLATFORM_EMAIL=platform@feedesk.local
read -r -s RECOVERY_PLATFORM_PASSWORD
export RECOVERY_PLATFORM_PASSWORD
docker compose --profile tools run --rm \
  -e ALLOW_PLATFORM_PASSWORD_RECOVERY -e RECOVERY_PLATFORM_EMAIL -e RECOVERY_PLATFORM_PASSWORD \
  seed-platform npm run recover:platform -w @feedesk/api
unset ALLOW_PLATFORM_PASSWORD_RECOVERY RECOVERY_PLATFORM_EMAIL RECOVERY_PLATFORM_PASSWORD
```

The command requires the updated image. Rebuild the tools image with `docker compose --profile tools build seed-platform` after code changes. For a managed deployment, run `npm run recover:platform` from the built API workspace with the deployment's database and secrets. Recovery never runs automatically at startup. Remove recovery secrets after use and change the temporary password at login.

## Use the workspace

1. Sign in as the platform admin and change the temporary password. Create a school if desired.
2. Sign in as a school admin, change the temporary password, and manage students, parents and invoices. Issue a draft to make it visible to linked parents.
3. Sign in as a linked parent, change the temporary password, open an invoice and pay all or part of the balance. Use the mock gateway controls to simulate success, failure, duplicate delivery or delayed delivery.
4. Review the payment timeline, download a PDF receipt, request a refund as the school admin, and inspect the dashboard, reconciliation and audit screens.

Student CSV import accepts up to 1,000 records with the header `name,class,rollNumber`. The UI and `POST /api/students/import` return per-row errors. Valid rows are created independently. CSV imports do not link parents.

## API and webhook tools

Import [the Postman collection](postman/FeeDesk.postman_collection.json). Set the email and password variables, run Login and use Change temporary password if needed. Login stores the bearer token and school ID in collection variables. Switch accounts by logging in again. Supply IDs from list responses or run the create requests in order. The signed replay request requires the local `webhookSecret` variable and an existing order.

The CLI signs the exact bytes it sends. Set `WEBHOOK_SECRET` to the API's secret in the environment or private `.env`. Obtain the order and payment IDs from `GET /api/gateway/orders/:id` while signed in as the parent.

```bash
node --env-file-if-exists=.env scripts/send-webhook.cjs \
  --order-id "$ORDER_ID" --payment-id "$PAYMENT_ID" --amount 125000 --repeat 10 --parallel
node --env-file-if-exists=.env scripts/send-webhook.cjs --body event.json --repeat 10 --parallel
```

The CLI defaults to the local webhook URL. Use `--help` for options. Replays reuse the same event ID and raw bytes. The command exits unsuccessfully if any delivery is rejected.

## Security and tenant boundaries

JWTs use HS256, issuer and audience checks, expiry and a database-backed session version. Passwords are salted with scrypt and expensive work is bounded. Login and password changes are rate limited. Browser sessions use HttpOnly, SameSite cookies and a matching CSRF token and origin for mutations. API clients can use bearer tokens. Password changes and logout invalidate existing sessions.

School routes require `X-School-Id` to match the verified user's school. This header is convenient for API clients and keeps tenant selection explicit. The server derives the actual scope from the authenticated identity. A mismatch or foreign resource returns 404. The tenant repository injects the school predicate into queries and writes. Parent access additionally checks current student links. Global identity and gateway lookups are limited to authentication, provisioning and resolving signed events.

## Money and webhook safety

Amounts are integer paise. An invoice's paid projection equals the sum of its invoice-linked signed ledger entries. Captures and refunds append entries and update the projection in the same MongoDB transaction. A unique ledger source key prevents duplicate effects.

Starting a payment conditionally claims the invoice, so concurrent parents cannot create two active orders. Orders expire after 15 minutes using persisted deadlines and a restart-safe worker. Cancellation requires an issued invoice with no prior capture and atomically cancels its pending order. A late capture is recorded in suspense and appears under Needs refund. It never revives a cancelled invoice.

The webhook endpoint checks the HMAC of the raw body before validating or persisting it. A unique event ID and body hash make simultaneous duplicates safe. The endpoint acknowledges after a durable inbox write. A leased worker resolves the stored order, checks identity and amount, and settles the event transactionally. Failures after capture are ignored. Refunds reserve available funds before dispatch and consume the reservation on confirmation. Optional idempotency keys make retried refund requests stable. Out-of-order events wait for dependencies or are quarantined for review.

The mock gateway uses a durable MongoDB outbox and sends signed HTTP requests to the same webhook endpoint. This keeps local setup small and preserves retry and restart behavior. A real integration would need gateway-specific verification, settlement reconciliation and operational procedures.

## Data and indexes

Every index serves a query or uniqueness invariant. The built-in MongoDB `_id` index supports scoped ID lookups alongside the tenant predicate.

| Collection and index                                              | Purpose                                    |
| ----------------------------------------------------------------- | ------------------------------------------ |
| users · normalizedEmail unique                                    | Unambiguous login and account uniqueness   |
| users · schoolId, role                                            | School role lookups                        |
| users · schoolId, role, createdAt, _id                            | Parent directory cursor pages              |
| schools · createdAt, _id                                          | Platform directory cursor pages            |
| students · schoolId, rollKey unique                               | Normalized roll uniqueness per school      |
| students · schoolId, createdAt, _id                               | Student directory pages                    |
| students · schoolId, parentIds                                    | Linked children lookup                     |
| invoices · schoolId, createdAt, _id                               | Stable school invoice pages                |
| invoices · schoolId, status, createdAt, _id                       | Status-filtered pages                      |
| invoices · schoolId, classKey, createdAt, _id                     | Class-filtered pages                       |
| invoices · schoolId, studentId, createdAt, _id                    | Linked-student invoice access              |
| invoices · schoolId, status, dueDate                              | Overdue filtering and balance reporting    |
| payment_orders · paymentId unique                                 | One gateway payment identity per order     |
| payment_orders · state, expiresAt                                 | Restart-safe expiry sweep                  |
| payment_orders · schoolId, invoiceId, createdAt, _id              | Invoice timeline                           |
| payments · orderId unique                                         | One captured payment per order             |
| payments · schoolId, invoiceId, createdAt, _id                    | Invoice payment lookup                     |
| payments · schoolId, disposition, createdAt, _id                  | Suspense reconciliation pages              |
| payments · schoolId, studentId, createdAt, _id                    | Parent payment history                     |
| refunds · gatewayEventId unique                                   | One stored refund per gateway event        |
| refunds · schoolId, paymentId, createdAt, _id                     | Payment refund history                     |
| ledger · sourceKey unique                                         | Idempotent financial entries               |
| ledger · schoolId, invoiceId, occurredAt, _id                     | Invoice ledger and reconciliation          |
| ledger · schoolId, occurredAt, _id                                | Monthly collection aggregation             |
| gateway_events / gateway_inbox · eventId unique                   | Canonical event and delivery deduplication |
| gateway_inbox / gateway_outbox · state, nextAttemptAt, leaseUntil | Leased work and retry scheduling           |
| gateway_inbox · schoolId, state, createdAt                        | School-scoped gateway issue review         |
| audit · schoolId, createdAt, _id                                  | Audit history pages                        |

Indexes are initialized before serving traffic. Invoice pagination uses creation time and ID cursors bound to the tenant and filters. The load check exercises 100,000 invoices and records query execution statistics. Combined filters can require additional scanning depending on distribution.

## Verification

```bash
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:compose
```

The Compose test command runs the integration suite against a real MongoDB replica set. Tests create uniquely named databases and remove them afterward. For a separate 100,000-invoice pagination check, run

```bash
docker compose --profile test run --build --rm api-tests npm run test:load
```

For host development, use Node 24 and npm 11, run `npm ci`, copy the example environment, start MongoDB with `docker compose up -d mongo-init`, and run `npm run dev`. Host tests use the published MongoDB port and direct connection.

## Assumptions and limits

- One active order per invoice, including partial payments. Eligibility for allocation is checked at processing time. A delayed worker can therefore send a capture to suspense.
- The mock gateway supplies stable event IDs. Reusing an ID with different bytes is rejected. Refund requests use a stored event mapping; unsolicited signed refunds are bounded by unreserved captured funds.
- Reports use school-local calendar dates and net collections. Reconciliation is read-only and can scan school invoices; production would benefit from incremental reconciliation and monitoring.
- Timeline responses are capped at 100 orders. Background jobs share the API process and use MongoDB leases. Redis is deferred because MongoDB already provides durable work storage.
- The local Compose database has no authentication and binds published ports to localhost. The development secrets are public defaults. For deployment use HTTPS, a private authenticated replica set, independent random secrets, backups, shared rate limiting and an independently supervised worker. Disable Swagger as appropriate. Production rejects the example secrets.
- With another day, add operational alerting and dead-letter tooling, load-test webhook latency under sustained traffic, tune report indexes with production distributions, and add browser automation across all roles.

## Project documents

[Architecture](docs/02-architecture.md) · [Money flows](docs/03-money-flows.md) · [API](docs/04-api.md) · [Design](docs/05-design.md) · [Roadmap](docs/06-roadmap.md) · [Demo guide](docs/09-demo.md) · [Progress](progress.md) · [AI log](AI_LOG.md)
