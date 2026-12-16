# AI collaboration log

This log records actual prompts, decisions and corrections. It will grow with each phase. Human review and test evidence remain necessary before submission.

## Prompt 1 · Planning

> Hi, Today i am here to build this application, i am starting with this vision and goals, i want you to be my friend and a senior dev to design the application, taking care of the requirements mentioned, focusing on the Evaluation criteria, Bonus Points, Taking Care of The requirements in first priority.
>
> 1. we want the backend API's as per the bussiness logic and secure, covering the edge cases.
> 2. For Frontend Also we want clean and minimal design, making the user experience easy and impressive.
> 3. Roles also play a major role in this application as mentioned in the documentation
> 4. On Features also we want the features to be as per the doc and edge case proof in that.
>
> I don't want you to start building this right now, i want to finalize the things first and create these docs, like the design, architecture, system design, flow, backend api, frontend color schemes and fonts, then the major part is the phases in which we will be building this application in phases 1 by 1, so we can keep the track of the progress.
>
> Lets start, lets build it together.

The supplied FeeDesk specification was used to create the planning documents in docs/.

## Prompt 2 · Foundation

> Let's Start With building phase one which is foundation, keeping the folders and files as industry standards , proper nomenclature, use proper middlewares, DTO's, use Swagger for api docs, add a progress.md which shows what we are building directly in sync with our work and tasks, keep in mind of submission guidlines, Use proper AI _Log for my prompts.

The assistant implemented the workspace, API and web foundations, Compose configuration and integration harness.

### Review notes and corrections

1. The first dependency command used an invalid workspace selector. npm rejected it. The command was corrected to install root tooling at the workspace root.
2. Unpinned tool installation selected TypeScript 6 and Node 26 type declarations while the runtime target is Node 24. The toolchain was aligned to TypeScript 5.9 and Node 24 declarations.
3. The first lint run rejected CommonJS test imports and did not recognize the Node fetch global. The ESLint configuration now permits require in .cjs tests and declares fetch for JavaScript.

4. The first dependency audit reported critical MongoDB driver advisories. Mongoose was upgraded to its compatible major version. The Nest CLI also pulled in vulnerable tooling, so the API now compiles with TypeScript directly. The final npm audit reported zero vulnerabilities.

These are assistant-side corrections. Test results and remaining gaps are tracked in [progress.md](progress.md).

## Prompt 3 · Identity and tenancy

> Continue With building next step with equal correectnes and keeping every points in mind and keep updating the progress

Phase 2 added JWT authentication, tenant and role guards, school provisioning, a local platform bootstrap and real MongoDB tests.

### Review notes and corrections

1. The first typecheck found that the installed Mongoose version exports `QueryFilter` instead of `FilterQuery`. Repository types were corrected and checked again.
2. The initial integration run emitted Mongoose deprecation warnings for `new: true`. Updates now use `returnDocument: 'after'`.
3. The first lint run found an undeclared Buffer in the test file. The test now imports it from Node explicitly.
4. Review caught a missing required-object check on the nested initial-admin DTO. The DTO now requires an object, and the API test verifies a missing admin returns 400.
5. Review added fail-closed route permissions and bounded concurrent scrypt work to reduce accidental exposure and memory pressure.

## Prompt 4 · People and invoices

> Proceed

Phase 3 added scoped student and parent management, invoice lifecycle endpoints, audit reads and a 100,000-invoice pagination check.

### Review notes and corrections

1. The first lint run caught an unused DTO import. It was removed.
2. Review caught Nest's default 201 response on the issue and cancel actions. Both now explicitly return the documented 200.
3. Parent-linked student IDs are sorted before cursor binding so equivalent link sets produce stable cursors.
4. Tests verify unlinking immediately removes parent invoice access and that later student class edits preserve the issued invoice snapshot.

## Prompt 5 · Payments and release

> Proceed with Phase 4, one more thing we need to wrap all phases in just 1 Hr so build fast and keep all security and Payment edge cases in mind for payment webhooks, take care of cancellation, refund and all

The implementation covered payments, reporting, the role-based UI and submission tooling. The deadline made MongoDB-backed durable jobs preferable to adding Redis infrastructure.

### Review findings and corrections

1. Mongoose rejected the first invoice balance update pipeline. The repository now explicitly enables update pipelines, and the capture/refund tests verify the resulting balances.
2. Nullable ledger fields needed explicit schema types. Their declarations now use explicit types and the late-capture tests verify suspense entries.
3. A path-mounted CSV JSON parser caused Nest to skip its default parser for other routes. The first release suite exposed widespread validation failures. An explicit global parser fixed the issue, and all 36 Compose checks passed afterward.
4. The browser walkthrough showed that a refund could be accepted before the refreshed invoice reflected settlement. The invoice screen now refreshes its ledger while confirmation is pending.
5. The seed was checked twice in a temporary database. Stable invoice IDs and insert-only upserts preserved existing records on the second run.

The browser walkthrough used synthetic accounts and an isolated database, which was removed afterward. The [progress tracker](progress.md) records verification and outstanding submission items.

## Account administration follow-up

> See School Admin Page School Email id to be shown, and in Platform Page also should be able to see school Details by clicking on specific School to change password and so platform admin can reset any school password.
>
> for Platform admin also an by default password should be there or a process with env so if in future forgots we can get access through it also

The account update exposes the signed-in email and adds school detail and administrator reset screens. The reset requires the platform password and invalidates the target's sessions. A separately invoked, opt-in environment-based command recovers an existing platform account. No shared default password is embedded in the application.

## Gateway clarification

> which Payment gateway we are using?

The application uses a local simulated gateway with signed webhooks. It does not process real payments.

## Exam submission

> This Was My Exam I am sharing my code, Screen Recording and all i need to submit this code connect with my github, so instructer can download and use exact commnads other then readme file make a proper file so anyone can run, also my prompts file also.
>
> before that i am not able to access platform admin make a default password once so i can use

The local platform account was recovered with a random temporary password. Credentials are excluded from the repository. The submission guide provides a repeatable Docker setup and demo walkthrough.

> How platform password will be reset

The recovery instructions explain the explicit offline reset procedure and session invalidation.
