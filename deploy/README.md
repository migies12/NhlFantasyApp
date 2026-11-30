# Hosting Rink Lab on Oracle Cloud (free)

Everything runs on one free Oracle Cloud server: Postgres, the site, the sandbox, the live watcher, nightly
backups and the morning data refresh. The public link stays the reserved ngrok address friends already use.

| Piece | How it runs on the server |
| --- | --- |
| Postgres 17 | `db` container, data in a Docker volume, reachable only from the server |
| Site | `web` container (`next start`, port 3000) |
| Sandbox | `sandbox` container (port 3003), reached through "Try the sandbox" |
| Live watcher | `live` container (`pnpm ingest live`), restarts itself if it crashes |
| Public link | `ngrok` container with the reserved domain (Option A) or `caddy` with your own hostname (Option B) |
| Backups | `deploy/backup.sh` nightly at 09:30 UTC, keeps 14 in `deploy/backups/` |
| Morning refresh | `pnpm ingest daily` at 10:00 UTC (cron, `/etc/cron.d/rinklab`) |

Every container restarts on its own after a crash or a server reboot.

## Part 1: what only Mig can do (about 20 minutes)

### 1. Create the Oracle account

1. Go to <https://signup.cloud.oracle.com> and sign up with your email.
2. **Home region: pick "Canada Southeast (Toronto)".** This choice is permanent. Free servers can only be
   created in the home region, and it cannot be changed later.
3. Add a credit card for identity checks. Oracle says the card is not charged unless you upgrade. You may
   see a small temporary hold that goes away.
4. Wait for the "your account is ready" email (minutes, sometimes a few hours).

The account starts with a 30-day trial ($300 of credits). When the trial ends the free server keeps running.

### 2. Upgrade to Pay As You Go (recommended, still $0)

In the console, open the menu (top left) → **Billing & Cost Management** → **Upgrade and Manage Payment** →
**Pay As You Go**. Oracle keeps not charging for anything inside the Always Free limits. Why bother:

- Oracle can reclaim "idle" free servers: CPU, network and memory all under 20% for a week. This site is light
  enough to look idle by that rule. People widely report it only hits free-only accounts (Oracle's docs don't
  spell that out).
- People widely report that "Out of host capacity" errors go away after upgrading.
- Oracle may put a temporary hold on the card during the upgrade (people report about US$100); it is released.

Then set a safety net so you hear about any charge right away: **Billing & Cost Management** → **Budgets** →
**Create Budget**, amount **$1**, alert at 100% to your email.

To stay at $0: only ever create the one server below, keep it at 2 OCPUs / 12 GB, and keep disks under 200 GB.

### 3. Create the server

Menu → **Compute** → **Instances** → **Create instance**.

1. Name: `rinklab`.
2. **Image and shape** → Edit:
   - Image: **Canonical Ubuntu 24.04** (pick the plain one, not "Minimal").
   - Shape: **Ampere** → **VM.Standard.A1.Flex**, **2 OCPUs**, **12 GB memory**. It should say "Always Free-eligible".
3. **Networking**: keep the defaults (new network, "Assign a public IPv4 address" on).
4. **Add SSH keys**: choose **Generate a key pair for me** and click **Save private key**. On the Mac, move it:
   ```bash
   mkdir -p ~/.ssh && mv ~/Downloads/ssh-key-*.key ~/.ssh/oracle-rinklab.key && chmod 600 ~/.ssh/oracle-rinklab.key
   ```
5. **Boot volume**: tick "Specify a custom boot volume size" and enter **100** GB.
6. Click **Create**. After a minute it shows **Running** and a **Public IP address**. Send Claude that IP.

**If it says "Out of capacity" / "Out of host capacity":** that is Oracle running out of free ARM servers in
Toronto for the moment. Upgrade to Pay As You Go (step 2) if you haven't, then try again a few times over the
day. Claude can also run a script that retries for you (needs an Oracle API key; ask).

### 4. Have your ngrok details ready

From <https://dashboard.ngrok.com>: the **Authtoken** (Getting Started → Your Authtoken) and the reserved
domain (Universal Gateway → Domains). Free ngrok allows one connection at a time with that domain, so the Mac's
ngrok must stop when the server takes over. Claude handles that during the move.

## Part 2: set up the server (Claude does this with Mig's OK)

Connect from the Mac: `ssh -i ~/.ssh/oracle-rinklab.key ubuntu@<IP>`, then:

```bash
curl -fsSL https://raw.githubusercontent.com/migies12/NhlFantasyApp/main/deploy/setup-server.sh | bash
nano ~/rinklab/deploy/.env       # PUBLIC_URL, NGROK_AUTHTOKEN, NGROK_DOMAIN; copy BETTER_AUTH_SECRET from the Mac's .env
exit                             # log back in so Docker works without sudo
```

Set `COMPOSE_PROFILES=` (empty) at first, so the server runs without taking over the public link yet. Then
`bash ~/rinklab/deploy/deploy.sh` builds and starts everything (first build about 5 to 10 minutes).

## Part 3: move from the Mac (with Mig's OK; about 5 minutes of downtime)

1. Check the server privately: on the Mac, `ssh -i ~/.ssh/oracle-rinklab.key -L 3100:localhost:3000 ubuntu@<IP>`,
   then open <http://localhost:3100>.
2. On the Mac, stop the live watcher (`pkill -f "cli.ts live"`) and ngrok.
3. Copy the database: `bash deploy/copy-db-from-mac.sh <IP>` (keeps a backup on the Mac too).
4. On the server: `bash ~/rinklab/deploy/restore.sh ~/nhl-from-mac.dump` (it also refreshes the sandbox).
5. On the server: set `COMPOSE_PROFILES=ngrok` in `deploy/.env`, then `bash ~/rinklab/deploy/deploy.sh --no-pull`.
6. Open the usual link. Same address, same accounts. Leave the Mac's site stopped (or keep it as a dev copy).

Because `BETTER_AUTH_SECRET` and the database both come from the Mac, everyone stays signed in.

## Everyday commands (on the server, in `~/rinklab`)

```bash
bash deploy/deploy.sh                                   # update to the latest main (backs up first)
bash deploy/backup.sh                                   # back up now
bash deploy/restore.sh deploy/backups/<file>.dump       # go back to a backup
C="docker compose --env-file deploy/.env -f deploy/docker-compose.yml"
$C ps                                                   # what's running
$C logs -f --tail 100 live                              # live watcher log (or web, sandbox, ngrok, db)
$C restart web                                          # restart one piece
$C run --rm tools pnpm ingest today                     # any ingest command
```

From the Mac, `bash deploy/pull-backup-to-mac.sh <IP>` copies the newest backup off the server. Do it now and
then: nightly backups live on the server itself, so they don't help if the server is lost.

## Option B: your own address instead of ngrok

ngrok's free plan has monthly usage limits and shows a warning page on first visit. To drop it:

1. Get a free hostname at <https://www.duckdns.org> pointing at the server's IP (or use a domain you own).
2. Oracle console → the server → **Subnet** → **Default Security List** → **Add Ingress Rules**: source
   `0.0.0.0/0`, TCP, destination ports `80,443`.
3. On the server, open the same ports in Ubuntu's firewall:
   ```bash
   sudo iptables -I INPUT 6 -p tcp -m multiport --dports 80,443 -j ACCEPT && sudo netfilter-persistent save
   ```
4. In `deploy/.env`: `COMPOSE_PROFILES=caddy`, `SITE_HOSTNAME=<your hostname>`, `PUBLIC_URL=https://<your hostname>`.
   Then `bash deploy/deploy.sh --no-pull`. Caddy gets the HTTPS certificate by itself.

The address changes for friends, and they sign in again once.

## Is it reliable? (researched Nov 2026)

- **Limits:** Always Free gives 2 Ampere OCPUs and 12 GB RAM (Oracle halved it from 4/24 in June 2026), 200 GB
  disk and 10 TB/month traffic. That is plenty: Postgres, two Next.js servers and the watcher fit comfortably.
- **Getting a server:** the common pain is "Out of host capacity" when creating the server. Toronto and Montreal
  each have a single data centre, and there is no reliable public data that either is better. Once a server is
  running, capacity problems don't affect it.
- **Staying up:** the site is light enough to count as "idle" by Oracle's rule, which is the main reason to
  upgrade to Pay As You Go: reclamation is reported to target free-only accounts. There is no uptime guarantee on free resources; expect the odd maintenance reboot, after which
  everything restarts by itself.
- **Fallback:** if Oracle ever fails, the same `deploy/` setup runs on any Ubuntu machine (for example a spare
  home PC), with ngrok or a Cloudflare Tunnel for the link.
