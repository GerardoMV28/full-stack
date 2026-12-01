# Secure Task Manager — Full-Stack Tutorial (Flutter + Node.js + Prisma + PostgreSQL)

## Project Structure

- `backend/` — Layered Node.js/Express REST API (`/api/v1`) with Prisma + PostgreSQL (`compose.yaml`), Zod validation, bcryptjs password hashing, short-lived HS256 JWT access tokens, SHA-256 hashed opaque refresh tokens with rotation & reuse detection, Pino log redaction, Helmet, CORS allowlist, centralized error handling, OpenAPI contract (`openapi.yaml`), and Jest + Supertest suites.
- `mobile/` — Feature-oriented Flutter client with Riverpod, `flutter_secure_storage`, `ApiClient` with single-flight 401 refresh-and-retry, `AuthRepository`, `TaskRepository`, `TaskListView`, and `MockClient` + widget test suites.

---

## Running Locally

### 1. Start PostgreSQL (Local Windows Installation — No Docker Needed)
If you already have PostgreSQL 17 installed locally on Windows (`postgresql-x64-17`), create the `app_user` role and `task_manager` database once using `psql` (it will ask for your local `postgres` password):

```powershell
cd backend
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -h localhost -p 5432 -f prisma\setup_local_postgres.sql
npx prisma migrate dev --name init
npx prisma generate
npm run dev
```

*(Alternatively, if you prefer to connect directly with your `postgres` user, just update `DATABASE_URL` inside `backend/.env` with your credentials and create the `task_manager` database in pgAdmin. Docker Compose in `compose.yaml` remains optional.)*

*(Note: `backend/.env` is pre-configured with local development secrets and ignored by `backend/.gitignore`. Never commit `.env` or reuse local secrets in production.)*

### 2. Run Backend Tests (Jest + Supertest)
```powershell
cd backend
npm test
```
By default, tests run against an isolated in-memory Prisma-compatible store (`USE_IN_MEMORY_DB=true`) so they work without requiring Docker. To run tests against a dedicated local PostgreSQL test database, set `USE_IN_MEMORY_DB=false` and `DATABASE_URL` to your test database.

### 3. Run Flutter Client & Tests
```powershell
cd mobile
flutter test
flutter analyze
# Against local API on Android emulator:
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
# Against local API on Chrome (works offline too):
flutter run -d chrome --no-web-resources-cdn --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

---

## Section 19a — Verification Table & Reflection Answers

| Test | Expected status | Verified via `tests/auth.lifecycle.test.js` | Pass? |
| :--- | :---: | :---: | :---: |
| Refresh with valid token | `200` | `200` (new token != old token) | ✅ Yes |
| Refresh with old token | `401` | `401` (reuse detected, family revoked) | ✅ Yes |
| Refresh with newest token after reuse | `401` | `401` (entire family invalidated) | ✅ Yes |
| Refresh after logout | `401` | `401` (after `204` on `/auth/logout`) | ✅ Yes |
| Refresh after logout-all | `401` | `401` across all sessions (after `204` on `/auth/logout-all`) | ✅ Yes |

### Reflect and Discuss
1. **Why rotate refresh tokens?** Rotation limits the window of usefulness of a stolen refresh token to a single use and enables the server to detect theft when either the legitimate user or the attacker replays an already-rotated token.
2. **What could happen if the server stored raw refresh tokens?** A database leak or SQL backup exposure would immediately allow attackers to mint valid access tokens for every active user. Storing only SHA-256 hashes ensures leaked database rows cannot be presented to `/auth/refresh`.
3. **Why does reuse revoke the whole token family?** When a previously rotated token is presented again, the server cannot tell whether the attacker or the legitimate user holds the newer token; revoking the entire family forces a clean re-authentication and cuts off attacker persistence.
4. **What is the trade-off if a legitimate client retries a refresh after a network timeout?** If the server rotated the token before the response dropped, a naive retry with the old token triggers reuse detection and signs the user out. Mitigating this requires single-flight refresh locking (`_refreshInFlight` in `ApiClient`) and never automatically replaying `/auth/refresh`.
