# FeeDesk exam submission guide

## Run the application

Install Docker Desktop or Docker Engine with the Compose plugin, start Docker, and make sure ports 3000, 3001 and 27017 are free. On Windows, use a WSL terminal with Docker integration enabled.

Download the repository using GitHub's **Code → Download ZIP** and extract it, or clone the repository with its GitHub URL. Open a terminal in the extracted project folder and run

```bash
bash scripts/start-demo.sh
```

Enter two temporary passwords when prompted, each 12–128 characters. Input is hidden. The script builds the services, starts MongoDB and creates demo accounts and invoices. The first build downloads dependencies and may take several minutes. Passwords are not committed to the repository.

Open [FeeDesk](http://localhost:3000). The demo accounts are

| Role                | Email                      | Password                |
| ------------------- | -------------------------- | ----------------------- |
| Platform admin      | platform@feedesk.local     | First password entered  |
| School admin        | admin.maple@example.test   | Second password entered |
| Parent              | parent1.maple@example.test | Second password entered |
| Second school admin | admin.river@example.test   | Second password entered |

Change the temporary password on first login. Use separate browser profiles or private windows to inspect multiple roles. Demo accounts are for local evaluation only. Seeding again preserves existing credentials and records.

## Review the demo

1. Sign in as the platform admin and open a school to view its administrators. The reset form requires the platform admin's current password.
2. Sign in as the school admin to manage students, parents and invoices. Issue a draft invoice to make it visible to the linked parent.
3. Sign in as the parent, open an invoice and make a simulated payment. Try duplicate webhook delivery in the mock gateway.
4. Return to the school admin to inspect the ledger, refund, dashboard, reconciliation and audit trail.

The gateway is simulated. No real payment is collected. The recording is in the submission folder when supplied. The [demo outline](docs/09-demo.md) describes the walkthrough.

## API and checks

- Swagger UI is at [http://localhost:3001/api/docs](http://localhost:3001/api/docs).
- Readiness is at [http://localhost:3001/api/health/ready](http://localhost:3001/api/health/ready).
- Import [the Postman collection](postman/FeeDesk.postman_collection.json) for API requests.

Run the integration suite against an isolated test database using Compose

```bash
docker compose --profile test run --build --rm api-tests
```

For development checks, install Node.js 24 and run

```bash
npm ci
npm run typecheck
npm run lint
npm run format:check
```

## Stop and troubleshoot

```bash
docker compose ps
docker compose logs --tail=100 api web
docker compose down
```

The named MongoDB volume persists data across restarts. If you need an entirely fresh local demo, `docker compose down -v` permanently removes that local database. Run the start script again afterward. Only use this command if you no longer need the local data.

If login fails after reseeding, use the password previously set on that account. For platform recovery, follow the offline procedure in [README.md](README.md). Check Docker is running and the listed ports are available if services fail to start.

## Project evidence

- [AI_LOG.md](AI_LOG.md) records the development prompts and corrections.
- [progress.md](progress.md) tracks implementation and verification.
- [Architecture](docs/02-architecture.md), [money flows](docs/03-money-flows.md), [API](docs/04-api.md), [design](docs/05-design.md) and [verification](docs/07-verification.md) describe the implementation.
