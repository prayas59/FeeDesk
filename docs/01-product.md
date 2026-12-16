# Product and permissions

## Scope

One platform serves multiple independent schools. A Platform Admin creates schools and their first School Admin. School Admins manage their own students, parents, invoices and refunds. Parents view and pay invoices for linked children. The mock gateway provides controllable payment outcomes and signed webhooks.

## Roles

| Capability                                  | Platform Admin | School Admin | Parent                  |
| ------------------------------------------- | -------------- | ------------ | ----------------------- |
| Create school and first admin; list schools | Yes            | No           | No                      |
| Manage students and parent links            | No             | Own school   | No                      |
| Create, issue, cancel invoices              | No             | Own school   | No                      |
| Read invoices and receipts                  | No             | Own school   | Linked students only    |
| Start payment                               | No             | No           | Linked students only    |
| Request refund                              | No             | Own school   | No                      |
| Reports, reconciliation, audit              | No             | Own school   | No                      |
| Mock gateway actions                        | No             | No           | Own payment orders only |

Platform Admin does not inherit school access. Every school user belongs to exactly one school. Parent links are many-to-many, with at most two active parents per student. A parent may be linked to multiple students in the same school.

## Journeys

- Platform Admin signs in, creates a school and its initial admin, then views the school directory.
- School Admin creates parent accounts and students, links them, drafts an invoice with line items and due date, then issues it. They can cancel an issued invoice only when nothing was captured.
- Parent signs in, selects a child and invoice, chooses an amount up to the outstanding balance, and opens the mock gateway. Payment status and receipt become visible after processing.
- School Admin opens a captured payment, enters an amount and reason, and requests a refund. Reports and the audit trail reflect the confirmed outcome.
- School Admin reviews reconciliation exceptions, including late captures needing refunds.

## Assumptions

- Roll numbers are normalized strings, unique within a school. Class is a required normalized label.
- Parent accounts are created by School Admins with a temporary credential delivered out of band. First-login password change is required.
- Invoice totals are derived from positive line items. Issued invoices are immutable except for status and financial projections.
- Drafts may be edited before issue. No hard deletion of financial records.
- Dates are stored in UTC. Due dates use the school's timezone, initially Asia/Kolkata. Overdue means the local due date has passed and a collectible balance remains.
- Dashboard collection is net captured less confirmed refunds during the school-local calendar month. Collection by class uses the invoice's class snapshot at issue time.
