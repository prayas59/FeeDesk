# Delivery phases

Each phase ends with a review of its acceptance checks. Record progress here as work lands. Phases 1–7 are implemented. See the live tracker for verification and submission status. See [progress.md](../progress.md) for evidence.

| Phase                        | Deliverables                                                                                                                                | Exit check                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1 · Foundation               | Monorepo, strict TypeScript, NestJS and Next.js, Compose, MongoDB replica-set initialization, configuration, health checks and test harness | One-command local boot; real MongoDB transaction smoke test passes                      |
| 2 · Identity and tenancy     | JWT login, password hashing, role guards, tenant repositories, school creation, seed users                                                  | Cross-school read/write tests pass for identity and people routes                       |
| 3 · People and invoices      | Student/parent management, links, draft/issue/cancel, cursor lists and audit                                                                | Unique roll numbers, lifecycle and tenant isolation tests pass                          |
| 4 · Payments and ledger      | Atomic pending orders, expiry worker, signed mock gateway, durable inbox, ledger and projections                                            | Parallel order and webhook tests, bad signature, ordering and late capture tests pass   |
| 5 · Refunds and reporting    | Refund reservations and confirmation, dashboard aggregation, reconciliation and audit views                                                 | Parallel refund cap and ledger balance tests pass                                       |
| 6 · Role-based UI            | Login, all role screens, mock gateway, payment history, receipts and resilient states                                                       | Keyboard and mobile walkthrough plus end-to-end core journeys pass                      |
| 7 · Hardening and submission | Load seed, indexes and query plans, security review, API collection, README, CLI and AI log                                                 | Full suite runs against real MongoDB; 100k invoice query plans reviewed; demo rehearsed |

## Optional work

After mandatory checks pass, prioritize CSV import with per-row results, PDF receipts and Redis-backed processing with retries according to available time. Redis must preserve durable idempotency and transaction guarantees. Avoid adding infrastructure solely for bonus points.

## Progress tracking

For each phase, record status, completed acceptance checks, test commands and known gaps in this file or a linked progress log. Do not mark a phase complete until its exit check has evidence.

## Submission checklist

- [ ] GitHub repository accessible to the reviewer
- [ ] README with setup, assumptions, architecture, index explanations, trade-offs, gaps and next-day improvements
- [ ] `docker compose up` starts the complete application and database; `.env.example` included
- [ ] Seed creates one platform admin, two schools, one admin, two parents and five students per school
- [ ] Seed supports `--invoices <n>` for load testing
- [ ] Signed webhook CLI supports duplicate deliveries
- [ ] Exported API collection
- [ ] AI_LOG.md records actual prompts and at least three reviewed weaknesses with corrections
- [ ] Screen recording of main flows, at most five minutes
