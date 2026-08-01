# PulseFrame

PulseFrame starts with one verifiable system-status path: the React home page calls the Spring Boot API, which confirms its MySQL connection.

## Requirements

- Java 21
- Maven Wrapper 3.9.11
- Node 24.12.0 and npm 11.6.2
- Docker and Docker Compose

## Run locally

1. Copy `.env.example` to `.env` and adjust local credentials if needed.
2. Start MySQL: `docker compose --env-file .env -f infra/compose.yaml up -d`.
3. Start the API: `cd server; ./mvnw spring-boot:run` (PowerShell: `./mvnw.cmd spring-boot:run`).
4. Start the web app: `cd web; npm ci; npm run dev`.

The frontend opens on the Vite URL (normally `http://localhost:5173`) and requests `/api/system/status`. For separate local servers, set `VITE_API_BASE_URL=http://localhost:8080` before starting Vite.

The API is on `http://localhost:8080`; its health check is `http://localhost:8080/actuator/health`. The server runs Flyway before accepting requests, so a bad database connection or failed migration prevents startup.

## Verify

```powershell
cd server; ./mvnw.cmd test
cd ../web; npm run lint; npm test; npm run build
```

Only MySQL is required for this milestone. Redis, object storage, realtime services, and AI configuration are intentionally absent.
