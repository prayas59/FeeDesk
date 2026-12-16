# Architecture

## System view

```mermaid
flowchart LR
  Browser --> Next[Next.js workspace]
  Next --> API[NestJS API]
  API <--> DB[(MongoDB replica set)]
  Worker[In-process leased worker] <--> DB
  Worker -->|Signed HTTP webhook| API
```

The Next.js proxy forwards the browser's session and school context to NestJS. The API modules separate identity, schools, people, invoices, payment orders, payments, ledger, reports and audit. MongoDB transactions require a replica set, initialized by Compose. The worker runs in each API instance and leases durable MongoDB jobs. Multiple instances can claim work safely.

## Request boundary

The global JWT guard verifies the token and current database identity. The tenant guard compares the required school header to the verified school identity and returns 404 on mismatch. The role guard requires explicit route permissions. Identity and platform provisioning routes are explicitly scoped separately. Parent access checks current student links.

The tenant repository adds the school predicate to feature queries and writes. Background processing resolves the order from stored data and derives the school from that order. The signed webhook never supplies a trusted school ID. Global lookups are confined to identity, platform provisioning and gateway resolution.

## Data model

| Collection                     | Main purpose                                                             |
| ------------------------------ | ------------------------------------------------------------------------ |
| schools                        | School name and timezone                                                 |
| users                          | Globally unique email, password hash, role, school and session version   |
| students                       | School-local roll key and up to two parent IDs                           |
| invoices                       | Student and class snapshots, line items, totals, status and active order |
| payment_orders                 | Parent, invoice, payment identity, amount, deadline and state            |
| payments                       | Captured and refunded amounts, reserved refunds and disposition          |
| refunds                        | Request reason, amount, actor, gateway event and state                   |
| ledger                         | Immutable signed money movements with unique source keys                 |
| gateway_events                 | Canonical mock gateway event bytes                                       |
| gateway_inbox / gateway_outbox | Durable delivery, retry and lease state                                  |
| audit                          | Actor, action, entity, timestamp and safe metadata                       |

Amounts are validated integer paise. Invoice-linked ledger entries determine the paid projection. Captures that cannot be allocated are recorded separately as suspense. The [README](../README.md) lists each index and its purpose.

## Operations

The API waits for indexes before accepting requests. Transactions use MongoDB sessions and conditional writes. The worker uses leases and retries after crashes. Local Compose is intended for development and has no database authentication. A production deployment needs private networking, authenticated replicas, HTTPS, independent secrets, backups and monitoring.
