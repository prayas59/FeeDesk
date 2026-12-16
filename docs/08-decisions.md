# Decisions and open questions

## Proposed baseline

| Decision                               | Rationale                                                          |
| -------------------------------------- | ------------------------------------------------------------------ |
| NestJS API and Next.js UI              | Clear module boundaries and required stack                         |
| Header-based school identification     | Works locally without DNS setup; token remains the authority       |
| MongoDB replica set and transactions   | Atomic ledger, invoice and reservation updates                     |
| MongoDB inbox/outbox worker            | Durable processing and expiry without extra infrastructure         |
| One pending order per invoice          | Simple serialization for simultaneous parents and partial payments |
| Suspense for unallocatable captures    | Preserve financial evidence and enable refunds                     |
| Keyset pagination                      | Stable pages without large offset scans                            |
| Integer paise with checked safe bounds | Exact arithmetic and straightforward JSON                          |
| Server-controlled mock signatures      | Repeatable testing without exposing secrets to clients             |

## Review before coding

1. Confirm one pending order per invoice, including partial payments. This prevents simultaneous partial payments while an order is pending.
2. Confirm global email uniqueness and temporary parent credentials. The initial login design uses email without a school selector.
3. Confirm school timezone defaults to Asia/Kolkata and dashboard collection means net confirmed money in the month.
4. Confirm the mock refund event mapping. The required payload has no refund ID, so the gateway will persist a mapping from eventId to its refund request.
5. Confirm the proposed amount and payload limits in the API document.
6. Confirm whether the initial delivery should include any bonus features after the mandatory suite passes.

## Risks to revisit

- A single-node replica set supports local transactions but provides no high availability.
- Large reconciliation scans may need scheduled materialized results as data grows. Start with scoped aggregation and measure.
- Webhook acknowledgement is asynchronous. The UI must represent accepted and processed states separately.
- Platform provisioning and initial platform credentials need a secure bootstrap process. Seed credentials are development-only.
- The mock gateway's signing CLI and simulation controls must be limited to development or authorized test environments.
