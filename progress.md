# FeeDesk progress

| Phase                        | Status      | Deliverables                                                                                |
| ---------------------------- | ----------- | ------------------------------------------------------------------------------------------- |
| 1 · Foundation               | Complete    | Strict TypeScript workspaces, NestJS, Next.js, Compose, health checks and Swagger           |
| 2 · Identity and tenancy     | Complete    | JWT, CSRF, roles, school provisioning and scoped repositories                               |
| 3 · People and invoices      | Complete    | Parent links, student management, invoice lifecycle, audit and cursor pagination            |
| 4 · Payments and ledger      | Complete    | Atomic orders, expiry, signed webhooks, durable jobs and append-only ledger                 |
| 5 · Refunds and reporting    | Complete    | Reserved refunds, dashboard aggregation, reconciliation and audit                           |
| 6 · Role-based UI            | Complete    | Role navigation, billing flows, mock gateway, receipts and responsive workspace             |
| 7 · Hardening and submission | Implemented | Demo/load seed, webhook CLI, Postman collection, CSV import, PDF receipts and documentation |

## Verification

- [x] Strict TypeScript, ESLint and Prettier checks pass.
- [x] Compose builds and starts the API, web and MongoDB replica set.
- [x] 36 integration checks pass against real MongoDB.
- [x] Tests cover parallel duplicate webhooks, invalid signatures, event ordering, competing orders, refund caps, late captures, cancellation races and tenant isolation.
- [x] CSV row validation and PDF receipt ownership are tested.
- [x] Seed verified twice in an isolated database with 2 schools, 7 users, 10 students and 11 invoices.
- [x] Browser walkthrough verified login, admin navigation, parent invoice, mock duplicate capture and refund submission.
- [x] Final Compose rebuild passed. API and web started successfully.
- [x] Final 100,000-invoice pagination check passed. All/status/class pages examined 26 documents, combined status/class 39, and the sparse overdue query 667.

## Submission

- [x] Setup, architecture, API, index and security documentation
- [x] Seed, signed-webhook CLI and Postman export
- [x] AI prompt and correction log
- [x] Five-minute demo guide
- [ ] Attach a screen recording of the main flows
- [ ] Provide a reviewer-accessible GitHub repository link

The last two items require a recorded video and a hosted repository. See [the demo guide](docs/09-demo.md).

## Account administration update

- [x] Show the signed-in school admin email.
- [x] Open school details and reset an active school administrator with platform password verification.
- [x] Invalidate reset sessions, require a password change and record the reset in audit.
- [x] Add explicit offline platform password recovery through environment variables.
- [x] All 38 real-MongoDB integration tests passed, including reset authorization and offline recovery.

## Exam submission preparation

- [x] Add a reviewer guide and interactive Docker demo bootstrap.
- [x] Record the submission and recovery prompts in AI_LOG.md.
- [x] Exclude private environment files from Git.
- [ ] Attach the compressed recording and publish the repository for the instructor.
