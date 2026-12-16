# Money and event flows

## Invariants

All amounts are integer paise. Rs 0.10 plus Rs 0.20 is 10 plus 20 paise, exactly 30. The invoice's paid amount equals the sum of its invoice-linked signed ledger entries and stays between zero and its total. Suspense entries record unallocated money separately. A unique source key prevents repeated financial effects.

## Invoice lifecycle

A draft can be edited and issued. Confirmed captures move it to partially paid or paid. Confirmed refunds recompute the status from the net paid amount. An issued invoice can be cancelled only if no capture has ever occurred. A pending order is cancelled in the same transaction. A later capture goes to suspense for refund. Issue, cancellation and refund actions are audited.

## Payment sequence

```mermaid
sequenceDiagram
  participant P as Parent
  participant A as API
  participant D as MongoDB
  participant W as Worker
  P->>A: Start payment
  A->>D: Transaction: claim invoice and create order
  A-->>P: 201 and gateway URL
  P->>A: Simulate gateway outcome
  A->>D: Persist outbox delivery
  W->>A: Deliver signed webhook
  A->>D: Persist inbox event
  A-->>W: 200 accepted
  W->>D: Transaction: ledger, projection and inbox completion
  P->>A: Poll order status
```

One pending order can own an invoice at a time. Concurrent claims conflict and the losing request receives 409. The stored deadline is 15 minutes after creation. The worker expires orders and releases matching claims; reads and new orders also enforce expiry after a restart.

## Webhooks and ordering

The endpoint verifies the HMAC-SHA256 of the exact raw body using constant-time comparison. It validates the event before writing a durable inbox entry. Identical concurrent deliveries return 200. Reuse of an event ID with different bytes returns 409. A worker resolves the stored order and checks payment ID and amount before applying changes in a transaction.

| Situation                            | Result                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| Live capture                         | Append capture and update the invoice                                            |
| Failure after capture                | Ignore the failure                                                               |
| Failure before capture               | Release the claim; a later live capture can reclaim it if no newer order owns it |
| Capture after expiry or cancellation | Record suspense and expose Needs refund                                          |
| Refund before capture                | Retry while waiting for the capture                                              |
| Invalid amount or identity           | Quarantine for review                                                            |

Allocation uses processing time to check the deadline. A delayed worker can therefore send a capture to suspense even if the gateway timestamp was earlier. Unknown orders remain unassigned until resolved and are visible in worker storage for operator investigation.

## Refunds

A school admin supplies an amount and reason. A transaction reserves funds only when captured minus refunded and reserved amounts covers the request. The mock gateway emits a signed refund event. Confirmation consumes the reservation, appends a negative ledger entry, and updates the invoice status in one transaction. An optional idempotency key identifies the same request on retry.

The webhook specification has no refund ID. The mock gateway stores a mapping from event ID to refund request. Unsolicited signed refunds can consume only unreserved captured funds. Uncertain delivery retains the reservation and retries.

## Reconciliation

The report independently sums invoice ledger entries and lists mismatched projections. It also lists suspense payments with unrefunded balances and school-attributed gateway issues. The report is read-only. Financial corrections require compensating entries.
