# Interface design

## Visual direction

A quiet, practical finance workspace with generous whitespace, clear numbers and restrained color. Use a responsive sidebar on desktop and a compact navigation drawer on mobile.

| Token      | Value   | Use                            |
| ---------- | ------- | ------------------------------ |
| Background | #F6F8FA | App canvas                     |
| Surface    | #FFFFFF | Cards, tables, dialogs         |
| Text       | #172B4D | Headings and body              |
| Muted      | #526579 | Secondary text                 |
| Primary    | #2457D6 | Main actions and links         |
| Border     | #DCE3EB | Dividers and inputs            |
| Success    | #18794E | Paid and confirmed             |
| Warning    | #946200 | Pending and overdue            |
| Danger     | #B42318 | Errors and destructive actions |

Use Inter for UI text, with system sans-serif fallback. Use tabular numerals for amounts and dates. Headings 24–32 px, section headings 18–20 px, body 14–16 px. Use an 8 px spacing scale, 10 px card radii and visible focus rings. Check contrast in actual combinations.

## Screens

- Login: centered form with email, password, show-password control and inline errors.
- Platform Admin: school directory and create-school form with initial admin details.
- School dashboard: net collection, outstanding, overdue count and class collection chart with an accessible data table.
- Students: paginated list, create/edit form, parent linking and parent account creation.
- Invoices: status, class and overdue filters; cursor pagination; clear amount and status columns. Draft form shows calculated totals.
- Invoice detail: student and due date, total/paid/outstanding summary, ledger and payment timeline, context-sensitive issue, cancel and refund actions.
- Refund dialog: available refundable balance, amount, reason and confirmation. Show pending state until confirmed.
- Reconciliation: separate discrepancy and needs-refund sections with links to records.
- Parent home: child selector, outstanding invoices and payment history. Pay screen offers full or custom amount.
- Mock gateway: order summary, clearly labeled simulation controls and current payment status.
- Receipt: payment details and a downloadable PDF.

## Interaction and accessibility

Use semantic labels, keyboard navigation, focus trapping in dialogs, focus restoration and live announcements for status changes. Never rely on color alone for status. Format INR using paise-to-display conversion only at the UI boundary.

Show loading skeletons, empty states, retryable errors and session-expiry recovery. Disable money-moving buttons while a request is pending and show the result. Server-side concurrency controls remain authoritative. Confirm cancellation and refunds with clear amounts. A gateway return page polls the order status and handles processing delays.

## Navigation by role

Platform Admin sees Schools. School Admin sees Overview, Students, Invoices, Reconciliation and Audit. Parent sees My Children, Invoices and Payment History. Navigation visibility complements server authorization.
