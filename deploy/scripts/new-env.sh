#!/usr/bin/env bash
# Makes deploy/.env from .env.example with every empty secret filled with random text.
# Run once on the server; then open deploy/.env and set the domains and emails.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  echo "deploy/.env already exists; not touching it."
  exit 1
fi

SECRETS="POSTGRES_PASSWORD EDU_OWNER_PASSWORD EDU_APP_PASSWORD JWT_SECRET INTERNAL_SECRET SECRETS_KEY SEED_SUPER_ADMIN_PASSWORD"
cp .env.example .env
chmod 600 .env
for name in $SECRETS; do
  # Hex only: safe inside database addresses and shell commands.
  value="$(openssl rand -hex 24)"
  sed -i "s/^${name}=$/${name}=${value}/" .env
done
echo "deploy/.env created with random secrets."
echo "Now edit it: nano deploy/.env  (domains, LETSENCRYPT_EMAIL, SEED_SUPER_ADMIN_EMAIL)"
echo "The first super admin password is: $(grep '^SEED_SUPER_ADMIN_PASSWORD=' .env | cut -d= -f2)"
