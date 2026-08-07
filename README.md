# PulseFrame

PulseFrame M0 is a reproducible system-status path: the React page calls the Spring Boot API, and the API verifies its live MySQL connection. It is the engineering baseline for later account and chat milestones, not a business-feature release.

## M0 scope

M0 requires only MySQL. Redis, MinIO, realtime infrastructure, message queues, search, and AI integrations are intentionally absent and do not participate in application startup.

The repository contains four working areas:

- `server`: Java 21 and Spring Boot 3.5.8 API.
- `web`: React, Vite, and TypeScript browser application.
- `infra`: Docker Compose configuration for MySQL 8.4.11.
- `docs`: migration and contributor guidance.

## Requirements

- Java 21.
- Maven Wrapper 3.9.11, included in `server`.
- Node 24.12.0 and npm 11.6.2.
- Docker Desktop or Docker Engine with Docker Compose.

Verify the tools before the first start:

```powershell
java -version
node --version
npm.cmd --version
docker version
docker compose version
```

Expected local ports are MySQL `3306`, API `8080`, and Vite `5173`. All three can be changed through the root `.env` file.

## First start

Run these commands from a new clone. The PowerShell examples are the reference path validated for M0.

1. Create the local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

   The committed example contains local-only placeholder credentials. Do not commit `.env` or replace the placeholders with real credentials in tracked files.

2. Start MySQL and wait for it to become healthy:

   ```powershell
   docker compose --env-file .env -f infra/compose.yaml up -d
   docker compose --env-file .env -f infra/compose.yaml ps
   ```

   The first command may take several minutes while Docker downloads `mysql:8.4.11`. Continue only after `mysql` reports `healthy`.

3. Start the API in a second terminal:

   ```powershell
   Set-Location server
   .\mvnw.cmd spring-boot:run
   ```

   On macOS or Linux, run `./mvnw spring-boot:run`. Spring Boot reads the root `.env` file, connects to MySQL, and runs Flyway before accepting requests. An unavailable database or failed migration intentionally prevents startup.

4. Start the web application in a third terminal:

   ```powershell
   Set-Location web
   npm.cmd ci
   npm.cmd run dev
   ```

5. Open `http://localhost:5173`. A successful first start displays `System available`, `Application: available`, and `Database: available`.

## Verify the running system

The browser uses the same public API as these checks:

```powershell
Invoke-RestMethod http://localhost:8080/api/system/status
Invoke-RestMethod http://localhost:8080/actuator/health
```

The system-status response is:

```json
{
  "status": "UP",
  "application": "UP",
  "database": "UP"
}
```

Every HTTP response includes `X-Trace-Id`. Application errors use RFC 9457 Problem Details with a stable `code` and the same `traceId` used by the server log.

The status page distinguishes these conditions:

- `System available`: the API and MySQL are reachable.
- `System degraded`: the API responds but its runtime MySQL check fails; retry after restoring MySQL.
- `Backend unavailable`: the browser cannot reach the API, so database status is unknown; restart or reconnect the API and retry.
- `Status check failed`: the API returned an error response; use the displayed reference to find the matching server log.

## Quality gates

Run the same commands used by GitHub Actions:

```powershell
Set-Location server
.\mvnw.cmd test

Set-Location ..\web
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build

Set-Location ..
docker compose --env-file .env.example -f infra/compose.yaml config --quiet
docker compose --env-file .env.example -f infra/compose.yaml config --images
```

The backend tests require a running Docker daemon because Testcontainers starts the exact same MySQL 8.4.11 image used by Compose. Tests fail instead of silently skipping when Docker is unavailable. The final Compose command must print only `mysql:8.4.11`.

## Stop and clean up

Stop the API and Vite with `Ctrl+C` in their terminals. Stop MySQL while retaining its named data volume:

```powershell
docker compose --env-file .env -f infra/compose.yaml down
```

To deliberately remove all local PulseFrame MySQL data and restart from an empty database:

```powershell
docker compose --env-file .env -f infra/compose.yaml down --volumes
```

The second command permanently deletes the Compose database volume. Do not use it when local data must be preserved.

## Configuration

The root `.env` file is read by Compose, Spring Boot, and Vite. Database values are the only M0 requirements. Future Redis, MinIO, realtime, session, and AI variables remain blank and unused until their owning milestone is implemented.

- Change `MYSQL_PORT` and the port inside `DB_URL` together when host port `3306` is occupied.
- Change `SERVER_PORT` when `8080` is occupied. Vite derives its proxy target from this value.
- Change `VITE_PORT` when `5173` is occupied.
- Leave `VITE_API_BASE_URL` and `VITE_API_PROXY_TARGET` blank for the standard local setup. They are available for an explicitly configured external API or proxy target.

## Troubleshooting

### Docker daemon is not running

Start Docker Desktop or the Docker Engine, wait for it to report ready, and run `docker version`. Both `Client` and `Server` sections must appear. On Windows, Docker Desktop must be using Linux containers.

### MySQL is still starting or unhealthy

Inspect the container and its logs:

```powershell
docker compose --env-file .env -f infra/compose.yaml ps
docker compose --env-file .env -f infra/compose.yaml logs mysql
```

Wait for the health status before starting Spring Boot. If credentials changed after the named volume was created, either restore the original values or deliberately recreate the local volume.

### A port is already in use

Use `Get-NetTCPConnection -State Listen` on PowerShell to identify the listener. Stop the conflicting process or change `MYSQL_PORT`, `SERVER_PORT`, or `VITE_PORT` in `.env` as described above. When changing the MySQL port, update `DB_URL` to match.

### The wrong JDK is selected

Run `java -version`; it must report Java 21. Point `JAVA_HOME` at a Java 21 installation, prepend its `bin` directory to `PATH`, open a new terminal, and verify again. Do not place a machine-specific JDK path in repository files.

### Testcontainers cannot find Docker

Confirm `docker version` shows a reachable server, then change to `server` and rerun `.\mvnw.cmd test`. Do not disable or skip the integration test: it verifies Flyway and SQL against real MySQL 8.4.11 rather than an in-memory substitute.

### The browser cannot reach the API

Open `http://localhost:8080/api/system/status` directly. If it is unavailable, inspect the API terminal first. If the direct endpoint works, confirm `SERVER_PORT` and `VITE_API_PROXY_TARGET` agree, restart Vite after changing `.env`, and use the page retry action.

### The API stops after MySQL is restored

MySQL must be available during application startup because Flyway is mandatory. Start MySQL, wait for `healthy`, and restart the API. A database loss after successful startup is reported as `System degraded` until the connection recovers.

## M0 fresh-clone acceptance

Final M0 acceptance starts from a new clone with no `.env` and no existing Compose volume. Start a timer, follow `First start`, verify the browser and both HTTP endpoints, run every `Quality gates` command, and confirm completion within 30 minutes. Before accepting the milestone, also confirm:

- GitHub Actions is green for backend, frontend, and infrastructure jobs.
- Redis, MinIO, realtime, session, and AI variables are blank and the application still starts.
- Tracked files and CI logs contain no real passwords, API keys, tokens, personal server addresses, or personal absolute paths.
- No M1 account functionality, future business package, optional middleware, OpenAPI generation, or Playwright dependency has entered M0.
