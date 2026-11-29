# User ID Resolution API

## 1. Project overview

- A NestJS API mapping an ordered pair `(id1, id2)` to a persistent UUID v4, repeated requests return the same `userID`. 
- MySQL 8.4 stores permanent data, Redis 7.4 caches lookups. 
- Built with Node.js 24, TypeScript and TypeORM.

## 2. Prerequisites

- Docker with Docker Compose v2.
- Node.js 24 and npm for local development and tests.

## 3. Installation instructions

From the repository root:

```bash
cp .env.example .env
```

For local development or tests, also run `npm ci`.
Docker builds install dependencies automatically.

## 4. Environment/configuration instructions

Edit `.env` and replace `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` with different
local passwords. Do not commit `.env`.

Default host ports: API `3001`, MySQL `3307`, Redis `6380`.
Local development uses `127.0.0.1`; Compose overrides the API connection settings
to `mysql:3306` and `redis:6379`. See `.env.example` for all variables.

## 5. Database setup instructions

On first startup with an empty volume, MySQL creates the configured database and
application account and executes `database/schema.sql`. No manual setup is needed
for the Docker application.

Existing volumes retain data and skip initialization. Changing `.env` passwords
does not change existing database accounts. Schema synchronization is disabled;
subsequent schema changes require explicit SQL. Test database setup is in section 8.

## 6. Instructions for starting the application

Start the API and its dependencies:

```bash
docker compose up -d --build --wait
```

API: `http://localhost:3001`. Stop with `docker compose down`, which retains data.
Adding `-v` deletes the database volume.

Alternatively, run the API locally after `npm ci`:

```bash
docker compose stop api
docker compose up -d --wait mysql redis
npm run start:dev
```

Run only one API on the configured host port. The root route `/` returns 404;
the container health check verifies HTTP responsiveness, not database health.

## 7. API endpoint and example request

**POST `/users/resolve`**, Content-Type: `application/json`.
Both fields are required strings of 1–128 characters. Leading/trailing whitespace
and extra fields are rejected; internal spaces are allowed.

```bash
curl -i http://localhost:3001/users/resolve \
  -H 'Content-Type: application/json' \
  -d '{"id1":"ABC123","id2":"XYZ456"}'
```

HTTP 200 for both new and existing mappings; example response:

```json
{"userID":"550e8400-e29b-41d4-a716-446655440000"}
```

Invalid input returns 400 with field-level validation messages. Unexpected errors
return 500 with `{"statusCode":500,"message":"Internal server error"}`, without
SQL or stack traces in the response.

## 8. Instructions for running tests

After `npm ci`, run unit tests (no services required):

```bash
npm test -- --runInBand
```

For MySQL e2e tests, start MySQL and open a root session using its initialized root
password:

```bash
docker compose up -d --wait mysql
docker compose exec mysql mysql -u root -p
```

Create the test database and grant access; replace the account name if you changed
`MYSQL_USER` from its default:

```sql
CREATE DATABASE IF NOT EXISTS mediconcen_test
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin;
GRANT ALL PRIVILEGES ON mediconcen_test.* TO 'mediconcen_app'@'%';
exit
```

Initialize the test table once (skip if it already exists), then run tests:

```bash
docker compose exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" mediconcen_test' \
  < database/schema.sql
MYSQL_DATABASE=mediconcen_test npm run test:e2e -- --runInBand
```

Unit tests cover validation, resolution, concurrency error branches and cache
failures. E2e tests use real MySQL and a cache-miss stub, covering persistence,
repeated requests, invalid input and 12 concurrent requests. They enforce the test
database name and clean up their own records; they do not test real Redis.

Build and code checks: `npm run build` and `npm run lint` (the latter can fix files).

## 9. Assumptions and important technical decisions

- **Identifiers:** `(A, B)` differs from `(B, A)`.
- **Indexes:** `user_id` is the primary key; `UNIQUE(id1, id2)` creates a composite
  unique index for lookups and duplicate prevention.
- **Concurrency:** if two requests find no record, only one insert can succeed.
  On `ER_DUP_ENTRY`, the other request re-queries and returns the stored UUID.
- **Cache consistency:** The application writes to MySQL first and caches only the final persisted userID. Cache misses or Redis failures fall back to MySQL. No additional cache invalidation mechanism is needed for the current scope because mappings cannot be updated or deleted through the API.
- **Sequence diagram**:

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant R as Redis
    participant D as MySQL
    C->>A: POST id1, id2
    A->>A: Validate (invalid: 400)
    A->>R: GET pair key
    alt Cache hit
        R-->>A: userID
    else Miss or cache unavailable
        A->>D: Find pair
        alt Pair exists
            D-->>A: Stored userID
        else Pair absent
            A->>D: INSERT UUID v4
            alt Insert succeeds
                D-->>A: Saved
            else Duplicate key
                A->>D: Re-query pair
                D-->>A: Winning userID
            end
        end
        A->>R: SET final userID, TTL 3600
        Note over A,R: Cache write failure is ignored
    end
    A-->>C: 200 userID
    Note over A,D: Database failures return generic 500 instead
```
