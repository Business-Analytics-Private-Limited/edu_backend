#!/usr/bin/env bash
# Sets up Nginx and the HTTPS certificate for the three domains in deploy/.env (ADR-0041).
# Safe to repeat: run it again after changing a domain or the files in deploy/nginx/.
#   sudo ./deploy/scripts/install-nginx.sh
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a

: "${APP_DOMAIN:?}" "${ADMIN_DOMAIN:?}" "${API_DOMAIN:?}" "${LETSENCRYPT_EMAIL:?}"
SITES=/etc/nginx/sites-available
ENABLED=/etc/nginx/sites-enabled

# Writes one of our files with the domains filled in.
install_site() {
  sed -e "s/APP_DOMAIN/${APP_DOMAIN}/g" \
      -e "s/ADMIN_DOMAIN/${ADMIN_DOMAIN}/g" \
      -e "s/API_DOMAIN/${API_DOMAIN}/g" \
      "nginx/$1.conf" > "$SITES/$1.conf"
  ln -sf "$SITES/$1.conf" "$ENABLED/$1.conf"
}

mkdir -p /var/www/certbot
rm -f "$ENABLED/default"   # Ubuntu's "Welcome to nginx" page

# 1. Port 80 first: Let's Encrypt needs it to check the domains.
install_site eduplatform-http
nginx -t && systemctl reload nginx

# 2. The certificate (one for all three names). Renewal is automatic (certbot's timer) and
#    reloads Nginx afterwards.
if [ ! -f /etc/letsencrypt/live/eduplatform/fullchain.pem ]; then
  certbot certonly --webroot -w /var/www/certbot \
    --cert-name eduplatform \
    -d "$APP_DOMAIN" -d "$ADMIN_DOMAIN" -d "$API_DOMAIN" \
    --email "$LETSENCRYPT_EMAIL" --agree-tos --no-eff-email \
    --deploy-hook "systemctl reload nginx"
fi

# 3. Port 443.
cp nginx/eduplatform-common.conf /etc/nginx/snippets/eduplatform-common.conf
install_site eduplatform-https
nginx -t && systemctl reload nginx
echo "Nginx is ready: https://$APP_DOMAIN  https://$ADMIN_DOMAIN  https://$API_DOMAIN"
