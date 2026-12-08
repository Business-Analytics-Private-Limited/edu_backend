# Putting EduPlatform live on a VPS (InterServer "4 Slices")

A step-by-step guide for the first production server (ADR-0041): 2 cores, 8 GB memory, 160 GB SSD, root access. It works the same on any Ubuntu server (DigitalOcean, AWS, a bigger plan).

Plan about half a day for the first time. Commands are run on the server unless a step says "on your PC". Replace `example.com` with your real domain everywhere.

## What you end up with

```
            internet
               │  only ports 22 (SSH), 80, 443 are open (UFW firewall)
               ▼
   Nginx on the server (HTTPS with Let's Encrypt)
     app.example.com    → web app        (127.0.0.1:3001)
     admin.example.com  → super admin    (127.0.0.1:3003)
     api.example.com    → API gateway    (127.0.0.1:3000)
     api.example.com/iclock/ → Attendance service (biometric devices, 127.0.0.1:3105)
               │
   Docker Compose (deploy/docker-compose.prod.yml)
     web, admin, gateway, 9 services, one PostgreSQL with 8 databases
     (eduplatform_tenant, _identity, _academic, _students, _attendance,
      _evaluation, _files, _audit), uploaded files in a Docker volume
```

No Redis or other servers are needed: the services talk to each other over HTTP and keep their events in their own databases.

Memory plan (limits): PostgreSQL 1.5 GB, gateway and six small services 320 MB each, Students 384 MB, Attendance and Evaluation 448 MB each, web 512 MB, admin 320 MB, together about 5.9 GB. At rest everything uses about 0.7 GB; the limits only stop one container from taking the whole server. The remaining 2 GB plus 4 GB of swap are for Ubuntu, Nginx, the disk cache and building new versions.

## The files this guide uses

| File | What it does |
|---|---|
| `deploy/docker-compose.prod.yml` | every container, with memory limits; ports only on 127.0.0.1 |
| `deploy/.env.example` | every setting; copied to `deploy/.env` on the server (never committed) |
| `deploy/scripts/new-env.sh` | makes `deploy/.env` with random passwords and secrets |
| `deploy/scripts/deploy.sh` | backup, pull, build, migrate, start, health check |
| `deploy/scripts/install-nginx.sh` | Nginx sites and the HTTPS certificate |
| `deploy/scripts/backup.sh` / `restore.sh` | nightly backup of every database and the uploaded files, and putting one back |
| `deploy/nginx/*.conf` | the Nginx sites (domains filled in by `install-nginx.sh`) |
| `.github/workflows/deploy.yml` | the "Deploy" button in GitHub Actions |
| frontend repository: `Dockerfile` | builds the web or admin app image |

---

## Step 1. Order the server

1. Order the "4 Slices" plan and choose **Ubuntu 24.04 LTS (64-bit)** as the operating system. If the order form asks for a location, pick the one closest to your users.
2. From the welcome email or the InterServer control panel, note the server's **IP address** (below: `203.0.113.10`) and the **root password**.

## Step 2. Point your domain at the server (DNS)

At the company where you bought the domain (GoDaddy, Hostinger, Cloudflare, ...), add three **A records**:

| Type | Name | Value |
|---|---|---|
| A | `app` | `203.0.113.10` |
| A | `admin` | `203.0.113.10` |
| A | `api` | `203.0.113.10` |

Changes can take from a few minutes to a few hours. Check on your PC: `nslookup app.example.com` must show the server's IP. (On Cloudflare, keep these "DNS only", grey cloud, until HTTPS works.)

## Step 3. First login and updates

On your PC (Windows PowerShell, macOS or Linux terminal):

```bash
ssh root@203.0.113.10
```

Then on the server:

```bash
apt update && apt full-upgrade -y
timedatectl set-timezone Asia/Kolkata      # logs and cron in Indian time
hostnamectl set-hostname eduplatform-prod
reboot                                     # wait a minute, then log in again
```

## Step 4. A user for daily work, and SSH keys instead of passwords

Logging in as root with a password is the most attacked thing on the internet. We make a user `deploy` and log in with a key.

On the server (as root):

```bash
adduser deploy                 # choose a strong password (needed for sudo)
usermod -aG sudo deploy
```

On your PC, make a key if you don't have one, and copy it to the server:

```bash
ssh-keygen -t ed25519 -C "your-name"          # press Enter for the default file; set a passphrase
# macOS / Linux:
ssh-copy-id deploy@203.0.113.10
# Windows PowerShell:
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh deploy@203.0.113.10 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

Check that `ssh deploy@203.0.113.10` logs in **without** asking for the server password. Only then, on the server, switch off root login and passwords:

```bash
sudo tee /etc/ssh/sshd_config.d/99-eduplatform.conf > /dev/null <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
EOF
sudo systemctl restart ssh
```

Keep your current window open and test a **new** `ssh deploy@203.0.113.10` before closing it. If you get locked out, use the console in the InterServer control panel.

From now on, log in as `deploy` and use `sudo` for admin commands.

## Step 5. Firewall, ban for password guessers, automatic security updates

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable                      # answer y
sudo ufw status

sudo apt install -y fail2ban unattended-upgrades
sudo systemctl enable --now fail2ban
sudo dpkg-reconfigure -plow unattended-upgrades   # answer Yes
```

Docker can open ports past UFW; our compose file publishes every port on `127.0.0.1` only, so nothing but Nginx is reachable from outside.

## Step 6. Swap (extra memory on disk)

Building new versions needs more memory for a few minutes; swap stops the server from killing a container then.

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swap.conf   # use swap only when needed
sudo sysctl --system
free -h                                  # "Swap: 4.0Gi"
```

(If `swapon` fails with "Operation not permitted", the plan doesn't allow swap; skip this step.)

## Step 7. Docker

The official installation for Ubuntu (https://docs.docker.com/engine/install/ubuntu/):

```bash
sudo apt install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

sudo usermod -aG docker deploy           # run docker without sudo
exit                                     # log out and in again so the group applies
```

After logging in again: `docker run --rm hello-world` must print "Hello from Docker!".

(Being in the `docker` group is as powerful as root: only trusted people get the `deploy` login.)

## Step 8. Nginx and certbot

```bash
sudo apt install -y nginx certbot
```

Opening `http://203.0.113.10` in a browser now shows "Welcome to nginx". `install-nginx.sh` (step 12) replaces that page.

## Step 9. Get the code onto the server

The repositories are private, so the server needs read-only access: one **deploy key** per repository.

On the server:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/edu_backend  -C "vps edu_backend"
ssh-keygen -t ed25519 -N "" -f ~/.ssh/edu_frontend -C "vps edu_frontend"
cat ~/.ssh/edu_backend.pub ~/.ssh/edu_frontend.pub
```

In GitHub, for each repository: **Settings → Deploy keys → Add deploy key**, paste the matching `.pub` line, leave "Allow write access" **off**.

Tell SSH which key belongs to which repository:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github-edu-backend
  HostName github.com
  User git
  IdentityFile ~/.ssh/edu_backend
Host github-edu-frontend
  HostName github.com
  User git
  IdentityFile ~/.ssh/edu_frontend
EOF
chmod 600 ~/.ssh/config
```

Clone both repositories next to each other:

```bash
sudo mkdir -p /opt/eduplatform/backups
sudo chown -R deploy:deploy /opt/eduplatform
cd /opt/eduplatform
git clone -b main git@github-edu-backend:business-analytics-private-limited/edu_backend.git
git clone -b main git@github-edu-frontend:business-analytics-private-limited/edu_frontend.git
```

**Which branch runs in production?** The server runs `DEPLOY_BRANCH` from `deploy/.env` (default `main`). Your flow is `pavan` → `dev` by pull request; for production add one more step: a pull request `dev` → `main` when a version is ready. Today `main` is older than the microservices, so merge `dev` into `main` in both repositories (after this guide's pull request is in `dev`) before the first deploy. To try the server first with `dev`, clone with `-b dev` and set `DEPLOY_BRANCH=dev`.

## Step 10. The settings file (passwords and secrets)

```bash
cd /opt/eduplatform/edu_backend/deploy
./scripts/new-env.sh          # makes .env with random passwords and secrets, prints the super admin password
nano .env
```

In `nano`, set:

- `APP_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN`: your three names from step 2.
- `LETSENCRYPT_EMAIL`: your email (certificate expiry warnings).
- `SEED_SUPER_ADMIN_EMAIL`: the first super admin's email.
- Leave the generated passwords as they are. Save with Ctrl+O, Enter, Ctrl+X.

Copy `.env` to your password manager now: without `SECRETS_KEY` and the database passwords, a backup can't be used on a new server. Never commit or email this file. Never change `SECRETS_KEY` later (two-step login secrets are encrypted with it).

## Step 11. First start

```bash
cd /opt/eduplatform/edu_backend/deploy
./scripts/deploy.sh
```

The first run takes 10–20 minutes (it builds three images). It ends with the health answer, `{"status":"ok",...}`, and "Deployed.".

Check:

```bash
docker compose -f docker-compose.prod.yml ps        # every line "Up ... (healthy)", migrate "Exited (0)"
curl -s http://127.0.0.1:3000/api/v1/health
```

The `migrate` step did the database work: created the eight databases, set the role passwords, applied every service's migrations, added the module list and the first super admin. It runs again on every deploy and only applies what is new.

## Step 12. Nginx and HTTPS

DNS (step 2) must be working first.

```bash
sudo /opt/eduplatform/edu_backend/deploy/scripts/install-nginx.sh
```

It installs the sites with your domains, gets one Let's Encrypt certificate for the three names, and reloads Nginx. The certificate renews by itself (check with `sudo certbot renew --dry-run`).

Open `https://app.example.com`, `https://admin.example.com` and `https://api.example.com/api/docs`: each shows a padlock.

Optional: let only your office open the super admin console or the API docs: uncomment the `allow` / `deny` lines in `deploy/nginx/eduplatform-https.conf`, put your office's IP, and run `install-nginx.sh` again.

## Step 13. First login

1. Open `https://admin.example.com`, log in with `SEED_SUPER_ADMIN_EMAIL` and the password `new-env.sh` printed. The console makes you choose a new password.
2. Turn on **two-step login** on the Account page.
3. Empty `SEED_SUPER_ADMIN_PASSWORD` in `deploy/.env` (it is not used again).
4. Create the first organization, switch on its modules, add its admin, and log in to `https://app.example.com` as that admin.

## Step 14. Backups

A backup holds every `eduplatform_*` database, the database roles and the uploaded files, in `/opt/eduplatform/backups/<date-time>/`. `deploy.sh` also makes one before every deploy.

Every night at 2 AM:

```bash
crontab -e      # choose nano
```

Add this line, save:

```
0 2 * * * /opt/eduplatform/edu_backend/deploy/scripts/backup.sh >> /opt/eduplatform/backups/backup.log 2>&1
```

Test it once by hand: `/opt/eduplatform/edu_backend/deploy/scripts/backup.sh`.

**A copy off the server is a must**: a backup on the same server is lost with the server. The simplest way is rclone (https://rclone.org/) to Google Drive, Backblaze B2, or any S3-compatible storage:

```bash
sudo apt install -y rclone
rclone config                    # create a remote, e.g. "b2"
nano /opt/eduplatform/edu_backend/deploy/.env    # BACKUP_REMOTE=b2:your-bucket/eduplatform
```

**Try a restore once** (on a test server, or before real data arrives), so you know it works:

```bash
/opt/eduplatform/edu_backend/deploy/scripts/restore.sh /opt/eduplatform/backups/2026-12-09_0200
```

It asks you to type RESTORE, stops the apps, replaces every database and the uploaded files, and starts everything again.

## Step 15. Watching the server

Add a short name for the compose command:

```bash
echo "alias dc='docker compose -f /opt/eduplatform/edu_backend/deploy/docker-compose.prod.yml --env-file /opt/eduplatform/edu_backend/deploy/.env'" >> ~/.bashrc
source ~/.bashrc
```

| To see | Command |
|---|---|
| Is everything running? | `dc ps` |
| The API's health, per service | `curl -s http://127.0.0.1:3000/api/v1/health` |
| A service's log (live) | `dc logs -f --tail 100 students` (or gateway, web, attendance, ...) |
| Errors of the last hour | `dc logs --since 1h \| grep -i error` |
| Memory and CPU per container | `docker stats` |
| Memory and disk of the server | `free -h` and `df -h` |
| Who visits, and errors in Nginx | `/var/log/nginx/access.log`, `/var/log/nginx/error.log` |
| Restart one service | `dc restart students` |

Logs are rotated automatically (10 MB × 5 files per container), so they never fill the disk. Every request has a request id that appears in the gateway's and the services' log lines, to follow one request across services.

**Get told when the site is down**: create a free account at UptimeRobot (or Better Stack) and add two HTTPS monitors with email / WhatsApp alerts:

- `https://api.example.com/api/v1/health` (fails when any service or the database is down)
- `https://app.example.com/login`

Once a week, look at `docker stats` during school hours. A container near its limit: raise its `memory:` in `deploy/docker-compose.prod.yml` (and the `--max-old-space-size` next to it, about 70 % of the limit), commit, deploy.

## Step 16. Deploying new versions (CI/CD)

**By hand** (always works): `ssh deploy@203.0.113.10`, then `/opt/eduplatform/edu_backend/deploy/scripts/deploy.sh`.

**From GitHub** (the "Deploy" workflow in both repositories, started with a button):

1. On the server, make a key that GitHub uses to log in:
   ```bash
   ssh-keygen -t ed25519 -N "" -f ~/.ssh/github_actions -C "github actions deploy"
   cat ~/.ssh/github_actions.pub >> ~/.ssh/authorized_keys
   cat ~/.ssh/github_actions          # the PRIVATE key: copy it for the next step, then:
   rm ~/.ssh/github_actions           # it only needs to live in GitHub
   ssh-keyscan -H 203.0.113.10        # copy the output: it is VPS_KNOWN_HOSTS
   ```
2. In GitHub, in **each** repository: **Settings → Secrets and variables → Actions → New repository secret**:
   - `VPS_HOST`: `203.0.113.10`
   - `VPS_USER`: `deploy`
   - `VPS_SSH_KEY`: the private key (all lines, including BEGIN / END)
   - `VPS_KNOWN_HOSTS`: the `ssh-keyscan` output
3. To deploy: **Actions → Deploy → Run workflow**. It runs `deploy.sh` on the server and shows its output; a red run means the health check failed (see Troubleshooting).

The release flow then is: work on `pavan` → pull request into `dev` → test → pull request `dev` → `main` → Run "Deploy". Deploys restart the containers (one or two minutes offline), so run them outside school hours.

## Step 17. Biometric devices

On a ZKTeco / eSSL device in ADMS ("cloud server" / push) mode:

- Server address: `api.example.com`
- Port: `80` (or `443` with HTTPS, if the device supports it)

Register the device in the web app (Attendance → Devices) with its serial number and protocol ICLOCK first: punches from an unknown serial number are refused.

## Troubleshooting

| What you see | What to do |
|---|---|
| **502 Bad Gateway** in the browser | A container is down: `dc ps`, then `dc logs --tail 100 <name>`; `dc up -d` starts it. |
| `deploy.sh` says "not healthy after 5 minutes" | `curl -s http://127.0.0.1:3000/api/v1/health` shows which service is down; read its log. A failed migration shows in `dc logs migrate`. |
| A container restarts again and again, "OOMKilled" in `docker inspect <container>` | It needs more memory: raise its limit (step 15). |
| Build stops with "killed" | Not enough memory while building: check swap (`free -h`), then run `deploy.sh` again. |
| Certificate error in the browser | `sudo certbot certificates`; `sudo certbot renew`; DNS must still point at the server. |
| Disk full | `df -h`; `docker system prune` removes old images; old backups go after `BACKUP_KEEP_DAYS`. |
| Locked out of SSH | InterServer control panel → console, log in as `deploy` with its password. |

## Security checklist

- [ ] Root login and SSH passwords are off (step 4); UFW allows only SSH, 80, 443 (step 5).
- [ ] `deploy/.env` is only readable by `deploy` (`ls -l` shows `-rw-------`) and saved in a password manager.
- [ ] Super admin uses a new password and two-step login (step 13).
- [ ] Nightly backup runs and is copied off the server; a restore was tried (step 14).
- [ ] Uptime monitor sends alerts (step 15).
- [ ] Unattended security upgrades are on (step 5); `sudo apt update && sudo apt full-upgrade` and a reboot once a month, outside school hours.
