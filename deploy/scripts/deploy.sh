#!/usr/bin/env bash
# Puts the latest code live (ADR-0041). Run on the server, by hand or by GitHub Actions:
#   /opt/eduplatform/edu_backend/deploy/scripts/deploy.sh
# 1. backs up (if the apps already run), 2. pulls DEPLOY_BRANCH in both repositories,
# 3. builds the images one at a time (the server has 8 GB), 4. starts everything (the
# "migrate" step applies new migrations first), 5. waits until the API says it is healthy.
# The site is down for a minute or two while containers restart: deploy outside school hours.
set -euo pipefail

# Everything is inside main(), so bash reads the whole script before running it: the pull below
# may change this very file.
compose() { docker compose -f docker-compose.prod.yml "$@"; }

main() {
  cd "$(dirname "$0")/.."
  set -a; . ./.env; set +a

  BRANCH="${DEPLOY_BRANCH:-main}"
  FRONTEND="$(cd "${FRONTEND_DIR:-../../edu_frontend}" && pwd)"

  if compose ps --status running --services 2>/dev/null | grep -qx postgres; then
    echo "== Backup before deploying"
    ./scripts/backup.sh
  fi

  echo "== Pulling $BRANCH"
  for repo in .. "$FRONTEND"; do
    git -C "$repo" fetch --quiet origin "$BRANCH"
    git -C "$repo" checkout --quiet "$BRANCH"
    git -C "$repo" merge --ff-only --quiet "origin/$BRANCH"
    echo "$(basename "$(cd "$repo" && pwd)"): $(git -C "$repo" log -1 --format='%h %s')"
  done

  echo "== Building images"
  compose build migrate
  compose build web
  compose build admin

  echo "== Starting"
  compose up -d --remove-orphans

  echo "== Waiting for the API"
  for _ in $(seq 1 60); do
    if curl -fsS http://127.0.0.1:3000/api/v1/health > /dev/null 2>&1; then
      curl -sS http://127.0.0.1:3000/api/v1/health; echo
      docker image prune -f > /dev/null
      echo "Deployed."
      exit 0
    fi
    sleep 5
  done
  echo "The API is not healthy after 5 minutes. Look at: docker compose -f docker-compose.prod.yml ps / logs"
  compose ps
  exit 1
}

main "$@"
