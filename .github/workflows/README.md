# Deploy pipeline

```
push to main → CI (typecheck + lint + build + docker build)
             → Deploy (build → push to Nexus → compose pull by digest on the docker VM → health gate)
```

The build runs on **GitHub-hosted runners** and publishes to the self-hosted
**Nexus** registry. The deploy job runs on a **self-hosted runner on the docker
VM** (same setup as source-tracking), because `192.168.1.14` is a private
address no GitHub-hosted runner can reach; that runner only pulls the published
image.

## Registry

`docker-compose.prod.yml` defaults to:

```
nexus.inontz.me/docker-hosted/testops-studio:latest
```

Note the reference has no `/repository/` segment: Docker splits a reference as
`<host>/<repo>/<image>`, so the Nexus UI path `…/repository/docker-hosted/…`
produces a 404.

Pulling from `docker-hosted` is **anonymous** — only pushing needs credentials,
which is why the deploy job does not log in at all.

CI tags each build with `latest` plus `sha-<commit>`. The deploy step pins the
digest (`.../testops-studio@sha256:…`) so a retagged `latest` can never change
what runs on the host.

## Required repository secrets

Settings → Secrets and variables → Actions:

| Secret | Purpose |
| --- | --- |
| `NEXUS_USERNAME` | Nexus user that may push the docker-hosted repo |
| `NEXUS_PASSWORD` | Its password or token |

The deploy job needs no SSH secrets: it runs on the host itself.

## Runtime configuration

Secrets never come from the repository. The host keeps `/opt/testops-studio/.env`:

```bash
cd /opt/testops-studio
cp .env.example .env   # APP_PORT, TESTOPS_DOCKER_SSH, SSH_KEY_DIR
chmod 600 .env
```

The container mounts `$SSH_KEY_DIR` (default `/root/.ssh`) read-only into
`/home/bun/.ssh` so real runs (`src/server/real-runs.ts`) can SSH from the
container to the docker host. Verify once on the VM:

```bash
# host key known for BatchMode (no interactive prompt)
ssh-keyscan -H 192.168.1.14 >> /root/.ssh/known_hosts
```

## Health model

- `GET /api/health` — liveness only; used by the Docker HEALTHCHECK and the
  deploy gate. Never fails because of the docker host.
- `GET /api/real-run/health` — reports SSH reachability to the docker host;
  surfaced in the UI, not used for the deploy gate.

## `production` environment

Settings → Environments → `production`. Add required reviewers to gate deploys.
