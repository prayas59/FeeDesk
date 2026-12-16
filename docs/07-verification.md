# Verification plan

Use a real MongoDB replica set in integration tests. Run the suite with one documented command, including isolated test databases and deterministic cleanup. Never use production credentials or databases. Unit tests cover pure arithmetic and state transitions.

| Scenario           | Evidence required                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| Integer arithmetic | 10 + 20 paise = 30; reject fractional and unsafe amounts                                                |
| Duplicate webhook  | Ten simultaneous identical signed requests all return 200; exactly one financial effect                 |
| Signature          | Invalid signature returns 401 and leaves inbox, ledger and invoice unchanged                            |
| Event ordering     | Failure after capture leaves capture intact; refund before capture waits for dependency                 |
| Late capture       | Expired order or cancelled invoice records suspense and appears as needs refund                         |
| Payment race       | Two simultaneous full-payment requests yield one 201 and one 409                                        |
| Refund race        | Parallel requests cannot reserve or refund beyond capture; ledger remains balanced                      |
| Expiry             | Restart worker after deadline; stale order expires and cannot block a new one                           |
| Tenant isolation   | School A cannot read or mutate School B data through IDs, headers or URLs                               |
| Parent access      | Parent cannot view or pay another parent's unlinked student, including within the same school           |
| Lifecycle          | Draft visibility, issue, partial payment, full payment, refund reversal and cancellation restrictions   |
| Recovery           | Worker crash and lease expiry do not lose or double-apply events                                        |
| Performance        | Inbox acknowledgement under 500 ms in a documented local test; cursor plans checked at 100,000 invoices |

## Isolation coverage

Exercise every list, detail, mutation, report, audit, payment, receipt and mock gateway route with two schools. Include forged school headers, valid foreign IDs, missing headers, parent link changes and platform-role misuse. Verify both response shape and unchanged database state.

## Financial assertions

After every race and event sequence, independently aggregate ledger entries and compare with invoice paidPaise. Assert nonnegative balances, paidPaise ≤ totalPaise, refund reservations plus confirmed refunds ≤ capturedPaise, unique financial source keys and visibility of all unapplied captures.

## UI checks

Walk through each role, keyboard navigation, mobile layout, empty and error states, session expiry, slow gateway processing and repeated button clicks. Confirm the server rejects concurrent requests even if the UI is bypassed.

## Phase 2 evidence

The Compose integration suite covers JWT rejection, role and tenant guards, cookie CSRF, forced password changes, session invalidation, scoped repository operations, school provisioning races, cursor validation and idempotent bootstrap. All 15 foundation and identity checks passed against the MongoDB replica set. Student and invoice route coverage remains due in Phase 3.

## Phase 3 evidence

The people and invoice integration suite covers same-school parent links, normalized roll uniqueness, cross-school list/detail/mutation access, parent visibility and unlinking, integer amounts, date validation, concurrent issue, cancellation and audit. The separate load check uses 100,000 invoices and MongoDB execution statistics for the main list filters.

## Release verification

The Compose suite passed 36 checks against a real MongoDB replica set. It covers concurrent orders and webhooks, refund limits, late captures, cancellation races, tenant isolation, CSV import and PDF ownership. The separate 100,000-invoice load check passed. On the local dataset, all/status/class pages examined 26 documents, combined status/class examined 39 and the sparse overdue query examined 667.

The seed was run twice in an isolated database, producing 2 schools, 7 users, 10 students and 11 invoices without duplicates. A browser walkthrough exercised school-admin and parent navigation, partial mock capture and refund submission. The [progress tracker](../progress.md) records the remaining submission items.
