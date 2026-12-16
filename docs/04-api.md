# API contract

## Conventions

Base path is `/api`. JSON requests and responses use camelCase. School routes require a valid JWT and `X-School-Id` matching its verified school claim. Platform routes require the platform role. The gateway webhook uses HMAC authentication instead of JWT. Browser mutations using cookies require CSRF protection.

All errors use `{"error":{"code":"CODE","message":"Human-readable message"}}`. Use 400 for invalid input, 401 for missing or invalid credentials or signatures, 403 for a forbidden role, 404 for missing or inaccessible tenant resources, 409 for state or concurrency conflicts, and 429 for rate limits. Avoid leaking resource existence in error messages.

Amounts are integer paise. IDs are opaque strings. Timestamps are ISO 8601 UTC. Due dates are YYYY-MM-DD in the school timezone. Reject unknown fields and invalid IDs. List responses contain `items` and `nextCursor`; cursors are opaque, validated, and bound to the tenant and filter set.

## Required routes

| Method and path                   | Role                   | Request and response                                                                                  |
| --------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------- |
| POST /auth/login                  | Public                 | {email, password} → 200 {token}; set secure session cookie in browser flow                            |
| POST /schools                     | Platform Admin         | {name, timezone, admin: {email, password}} → 201 school and admin identifiers                         |
| POST /students                    | School Admin           | {name, class, rollNumber, parentIds?} → 201 student                                                   |
| GET /students                     | School Admin           | Cursor-paginated own-school students                                                                  |
| POST /invoices                    | School Admin           | {studentId, lineItems: [{description, amountPaise}], dueDate} → 201 draft; total is server-calculated |
| POST /invoices/:id/issue          | School Admin           | 200 invoice; draft only                                                                               |
| POST /invoices/:id/cancel         | School Admin           | 200 invoice; issued with no prior applied capture only                                                |
| GET /invoices                     | School Admin or Parent | status, class, overdue, cursor, limit; 200 scoped list                                                |
| GET /invoices/:id                 | School Admin or Parent | 200 invoice with ledger entries and payment timeline                                                  |
| POST /invoices/:id/payment-orders | Parent                 | {amount} → 201 {orderId, gatewayUrl, expiresAt}; 409 if unavailable or already pending                |
| POST /webhooks/gateway            | Signed gateway         | Raw body per spec → 200 accepted or duplicate; 401 bad signature                                      |
| POST /payments/:paymentId/refunds | School Admin           | {amount, reason} → 202 refund with pending state; 409 if insufficient refundable balance              |
| GET /reports/dashboard            | School Admin           | 200 month net collections, outstanding total, overdue count, collection by class                      |
| GET /reports/reconciliation       | School Admin           | 200 paginated discrepancies and payments needing refund                                               |

The payment and refund request field is exactly `amount`, measured in paise. Invoice status filter values are draft, issued, partially_paid, paid and cancelled. `overdue` is a boolean string. Limit defaults to 25 and is capped at 100. Sort by createdAt and ID descending. Parent list and detail queries restrict results to linked students and hide drafts.

## Supporting routes

| Method and path                  | Role                   | Purpose                                                                             |
| -------------------------------- | ---------------------- | ----------------------------------------------------------------------------------- |
| GET /schools                     | Platform Admin         | Paginated school directory                                                          |
| POST /parents                    | School Admin           | Create parent with email and temporary password                                     |
| GET /parents                     | School Admin           | List own-school parents                                                             |
| PUT /students/:id/parents        | School Admin           | Replace parentIds, maximum two distinct same-school parents                         |
| PATCH /students/:id              | School Admin           | Update student details with unique roll number                                      |
| PATCH /invoices/:id              | School Admin           | Edit draft only                                                                     |
| GET /payments                    | School Admin or Parent | Scoped payment history, with parent ownership enforced                              |
| GET /payments/:paymentId/receipt | School Admin or Parent | Receipt data for a confirmed payment                                                |
| GET /audit                       | School Admin           | Paginated own-school audit trail                                                    |
| GET /gateway/orders/:id          | Parent                 | Read own order and current state                                                    |
| POST /gateway/orders/:id/actions | Parent                 | {action: succeed / fail / duplicate / delay} for own order; queue signed mock event |
| POST /auth/logout                | Authenticated          | Clear browser session cookie                                                        |

The mock gateway creates events server-side. Delay uses a durable scheduled delivery. Duplicate delivers the same event ID and bytes multiple times. The terminal signing CLI is a development tool and never exposes the secret to a browser.

## Webhook body

`{eventId, type, orderId, paymentId, amount, currency: "INR", occurredAt}`

Allowed types are payment.captured, payment.failed and refund.processed. The header `X-Gateway-Signature` contains the hex HMAC-SHA256 of the exact raw body using WEBHOOK_SECRET. A refund event ID maps to its stored refund request. See the event flow for ordering and quarantine behavior.

## Validation limits

Proposed defaults are 100 line items per invoice, 500 characters per refund reason, 64 KiB webhook bodies and a maximum invoice total of 100,000,000 paise. Enforce the same limits in API and UI. Reject zero amounts and totals, invalid dates, repeated parent IDs and cross-school references. Refund and issue operations verify current state inside the transaction.

## Supporting payloads

- POST /parents accepts {email, password, name}. Password is a temporary credential.
- PUT /students/:id/parents accepts {parentIds: [id]}. An empty array unlinks all parents.
- PATCH /students/:id accepts the editable name, class and rollNumber fields.
- PATCH /invoices/:id accepts lineItems and dueDate for drafts.
- POST /auth/change-password accepts {currentPassword, newPassword} and invalidates existing sessions. Temporary accounts must change their password before accessing business routes.
- Refund requests may include an Idempotency-Key header. Store the key and request hash per actor and payment so a retried request returns the original refund. Reusing the key with different input returns 409. The UI generates one key per confirmation intent.

## Additional implemented routes

| Method and path                      | Role          | Purpose                                                |
| ------------------------------------ | ------------- | ------------------------------------------------------ |
| GET /auth/me                         | Authenticated | Identity, school ID and password-change requirement    |
| POST /auth/change-password           | Authenticated | Replace temporary password and invalidate old sessions |
| GET /school                          | School roles  | Current school                                         |
| GET /parents/:id                     | School Admin  | Parent detail                                          |
| GET /students/:id                    | School Admin  | Student detail                                         |
| POST /students/import                | School Admin  | JSON {csv} with up to 1,000 rows and per-row results   |
| GET /payments/:paymentId             | School roles  | Scoped payment detail                                  |
| GET /payments/:paymentId/receipt-pdf | School roles  | Download a PDF receipt                                 |
| GET /audit                           | School Admin  | Cursor-paginated audit entries                         |

Refunds accept an optional Idempotency-Key header of 8–128 letters, digits, underscores or hyphens. Reusing a key with different input returns 409. Parent routes enforce current student links. The CSV header is exactly `name,class,rollNumber`. Valid rows are inserted independently and duplicate roll numbers are reported per row.

Swagger at `/api/docs` provides the live DTO contracts. The [Postman collection](../postman/FeeDesk.postman_collection.json) includes the main workflows.

## School administrator recovery

Platform Admins can call `GET /schools/:id` for school details and administrator emails. Password hashes are never returned. `POST /schools/:id/admins/:adminId/reset-password` accepts `currentPassword` and `temporaryPassword`. The platform password is verified, the target must be an active administrator of that school, existing target sessions are invalidated, and the reset is audited. The target must change the temporary password at next login.

`GET /auth/me` includes the signed-in user's email for workspace display. Offline platform recovery is documented in the [README](../README.md).
