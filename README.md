docker compose ps
docker compose logs -f api
```
docker compose down
docker compose logs -f api
# Products REST API

<p align="center">
  <a href="https://nodejs.org/">
    <img src="https://img.shields.io/badge/node-%3E=20.0.0-339933?logo=node.js&logoColor=white" alt="Node.js" />
  </a>
  <a href="https://www.prisma.io/">
    <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white" alt="Prisma" />
  </a>
  <a href="https://docs.pmnd.rs/zod">
    <img src="https://img.shields.io/badge/Zod-validation-0C4A6E?logo=zod&logoColor=white" alt="Zod" />
  </a>
</p>

Robust CRUD API for managing products. Built with Express, Prisma, and Zod, it calculates a `final_price` using an intentionally flaky pricing service wrapped with exponential backoff and jitter (via `p-retry`).

---

## Contents

- [Highlights](#highlights)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
  - [Run with Docker](#run-with-docker)
  - [Run Locally](#run-locally)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Validation Rules](#validation-rules)
- [Pricing Service & Retry Logic](#pricing-service--retry-logic)
- [Project Structure](#project-structure)
- [NPM Scripts](#npm-scripts)
- [Future Enhancements](#future-enhancements)
- [License](#license)

---

## Highlights

- CRUD endpoints for product catalog with UUID identifiers.
- Input validation handled by Zod schemas.
- PostgreSQL persistence through Prisma ORM with auto-migrations.
- `final_price` computed on the fly using markup and tax from an external service.
- Resilient pricing fetches using exponential backoff, jitter, and retry caps.
- Docker Compose setup for single-command spin-up (API + Postgres).

## Architecture

| Component         | Details |
|-------------------|---------|
| API               | Express 4 running on Node.js 20 |
| Data layer        | Prisma Client targeting PostgreSQL |
| Validation        | Zod schemas for body and query params |
| Pricing           | External HTTP call wrapped in `p-retry` with jittered exponential backoff |
| Deployment        | Dockerfile + docker-compose for development |

## Getting Started

### Run with Docker

1. Install Docker Engine and Docker Compose.
2. From the project root:

   ```bash
   docker compose up -d
   ```

   This builds the API image, runs database migrations, and exposes the API on `http://localhost:3000`.

3. Tail logs (optional):

   ```bash
   docker compose logs -f api
   ```

4. Stop everything:

   ```bash
   docker compose down
   ```

### Run Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Ensure PostgreSQL 13+ is running. A matching development container can be started with:

   ```bash
   docker run -d -p 5432:5432 \
     -e POSTGRES_USER=postgres \
     -e POSTGRES_PASSWORD=Unread7-Facebook-Jump-Starlet \
     -e POSTGRES_DB=products_db \
     --name products_db postgres:17
   ```

3. Create a `.env` (or set an environment variable) with your connection string:

   ```bash
   set DATABASE_URL=postgresql://postgres:Unread7-Facebook-Jump-Starlet@localhost:5432/products_db
   ```

4. Apply database migrations:

   ```bash
   npx prisma migrate deploy
   ```

5. Start the development server with hot reload:

   ```bash
   npm run dev
   ```

6. Production-style start:

   ```bash
   npm start
   ```

## Configuration

| Variable       | Required | Default (docker) | Purpose |
|----------------|----------|------------------|---------|
| `DATABASE_URL` | Yes      | `postgresql://postgres:Unread7-Facebook-Jump-Starlet@postgres:5432/products_db` | Prisma connection string |
| `PORT`         | No       | `3000`           | HTTP port for the API |

Prisma also respects the standard `.env` file located at the workspace root. When running outside Docker, ensure the `schema.prisma` datasource URL matches your environment or rely on `DATABASE_URL`.

## API Reference

### Endpoint Summary

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/products` | Create a product and return computed `final_price` |
| `GET`  | `/products/:id` | Retrieve a single product with `final_price` |
| `GET`  | `/products` | Paginated list (no `final_price` for efficiency) |
| `PATCH`| `/products/:id` | Update product fields and return new `final_price` |
| `DELETE` | `/products/:id` | Delete a product |
| `GET` | `/health` | Lightweight health check |

### Sample: Create a Product

Request

```bash
curl -X POST http://localhost:3000/products \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "WIDGET-001",
    "name": "Super Widget",
    "baseCost": 99.99,
    "currency": "USD",
    "tags": ["electronics", "gadget"]
  }'
```

Success Response (`201 Created`)

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "sku": "WIDGET-001",
  "name": "Super Widget",
  "baseCost": 99.99,
  "currency": "USD",
  "tags": ["electronics", "gadget"],
  "createdAt": "2024-11-02T12:00:00.000Z",
  "updatedAt": "2024-11-02T12:00:00.000Z",
  "final_price": 131.99
}
```

Errors return structured JSON with `error` and `message` (e.g., `400`, `404`, `502`).

## Validation Rules

| Field | POST | PATCH | Notes |
|-------|------|-------|-------|
| `sku` | required | optional | 3-32 chars, alphanumeric plus `/`, `_`, `-` |
| `name` | required | optional | 1-120 chars |
| `baseCost` | required | optional | Non-negative, two decimal precision |
| `currency` | required | optional | Exactly 3 uppercase letters |
| `tags` | required (can be empty array) | optional | 0-10 strings, each 1-20 chars |
| Query `limit` | — | optional | 1-100 (stringified number) |
| Query `offset` | — | optional | ≥ 0 (stringified number) |
| Query `q` | — | optional | 1-64 chars, searches name/sku/tags |

All validation is enforced via Zod schemas inside `src/validation.js`.

## Pricing Service & Retry Logic

- The API fetches pricing metadata (`markup`, `taxRate`) from an external HTTP endpoint inside `src/pricingService.js`.
- A random-number API intentionally fails roughly 4% of the time to simulate flaky integrations.
- `p-retry` wraps the call, retrying up to 5 total attempts with exponential backoff capped at 2000 ms and jitter to avoid synchronization storms.
- Failures after all retries return a `502` with `error: "pricing_unavailable"`.
- `final_price` is calculated as `round(baseCost * markup * (1 + taxRate), 2)`.

## Project Structure

```
.
├── docker-compose.yml
├── Dockerfile
├── package.json
├── prisma/
│   ├── schema.prisma
│   └── migrations/
└── src/
    ├── index.js
    ├── pricingService.js
    ├── routes.js
    └── validation.js
```

## NPM Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start API with nodemon (hot reload) |
| `npm start` | Start API in production mode |
| `npm run prisma:generate` | Generate Prisma client |
| `npm run prisma:migrate` | Apply migrations in deployment environments |

## Future Enhancements

- Authentication and role-based authorization.
- Rate limiting and structured request logging.
- Automated tests (unit + integration) and CI pipeline.
- API documentation (Swagger/OpenAPI) and Postman collection.
- Caching layer (Redis) for pricing data or frequently accessed products.
- Graceful shutdown hooks and connection pooling tuning.

## License

MIT

"# ritesh-raj-manufac-nodejs" 
