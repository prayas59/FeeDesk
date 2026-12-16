#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "Install and start Docker with Docker Compose first." >&2
  exit 1
fi

printf 'Platform temporary password (12–128 characters)\n'
read -r -s -p 'Password: ' SEED_PLATFORM_PASSWORD
printf '\n'
printf 'Demo school and parent temporary password (12–128 characters)\n'
read -r -s -p 'Password: ' SEED_DEMO_PASSWORD
printf '\n'

if (( ${#SEED_PLATFORM_PASSWORD} < 12 || ${#SEED_PLATFORM_PASSWORD} > 128 ||
      ${#SEED_DEMO_PASSWORD} < 12 || ${#SEED_DEMO_PASSWORD} > 128 )); then
  echo "Both passwords must contain 12–128 characters." >&2
  exit 1
fi

export SEED_PLATFORM_EMAIL=platform@feedesk.local
export SEED_PLATFORM_PASSWORD SEED_DEMO_PASSWORD

docker compose up --build -d
docker compose --profile tools run --build --rm seed-demo

unset SEED_PLATFORM_PASSWORD SEED_DEMO_PASSWORD
printf '\nOpen http://localhost:3000\nPlatform login: platform@feedesk.local\n'
printf 'School admin: admin.maple@example.test\nParent: parent1.maple@example.test\n'
printf 'Use the passwords entered above. New accounts require a password change.\n'
printf 'Existing accounts retain their passwords when reseeded.\n'
