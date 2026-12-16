# FeeDesk quick start

## 1. Download

Get access to the private [GitHub repository](https://github.com/prayas59/FeeDesk) from the owner. Install Git and Docker Desktop, then start Docker Desktop. On Windows, use WSL with Docker integration enabled.

```bash
git clone https://github.com/prayas59/FeeDesk.git
cd FeeDesk
```

If Git requests authentication, sign in through your Git credential manager. You can also download the ZIP from GitHub and open a terminal in the extracted folder.

## 2. Start and seed

```bash
bash scripts/start-demo.sh
```

Enter a 12–128 character temporary password at each hidden prompt. The first is for the platform admin and the second is for demo school admins and parents. The script runs `docker compose up --build -d` and `docker compose --profile tools run --build --rm seed-demo`. The first build may take several minutes.

## 3. Sign in

Open http://localhost:3000

| Role           | Email                        | Password                          |
| -------------- | ---------------------------- | --------------------------------- |
| Platform admin | `platform@feedesk.local`     | First password entered in step 2  |
| School admin   | `admin.maple@example.test`   | Second password entered in step 2 |
| Parent         | `parent1.maple@example.test` | Second password entered in step 2 |

Change the temporary password when prompted. Passwords are not stored in GitHub. Reseeding preserves existing account passwords. If you forgot the platform password, use the [recovery procedure](README.md#school-administration-and-platform-recovery).

## 4. Check and stop

- Swagger API docs http://localhost:3001/api/docs
- Health check http://localhost:3001/api/health/ready
- AI prompts [AI_LOG.md](AI_LOG.md)

```bash
docker compose ps
docker compose logs --tail=100 api web
docker compose --profile test run --build --rm api-tests
docker compose down
```

If startup fails, check Docker is running and ports 3000, 3001 and 27017 are free. Data persists after stopping. The payment gateway is simulated.
