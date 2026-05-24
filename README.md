# Allo Inventory — Take-Home Assessment

A Next.js 16 inventory reservation platform that solves the checkout race condition: when a customer proceeds to checkout, stock is temporarily held for 10 minutes. If payment succeeds, the reservation is confirmed and stock is permanently decremented. If payment fails or the timer runs out, the hold is automatically released.

---

## Live Demo

> **Deployed URL**: _[Add after deployment]_

Seed data includes 5 products across 3 warehouses, with intentional edge cases:
- **SoundCore Elite ANC** has exactly 1 unit in Delhi — ideal for demoing the concurrency guarantee in two browser tabs simultaneously.
- **ChronoFit Sport Watch** is out of stock in Mumbai — shows the "Out of stock" state.

---

## Local Development

### Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project (free tier)
- An [Upstash Redis](https://upstash.com) database (free tier, for idempotency)

### 1. Clone and install

```bash
git clone <repo-url>
cd 22mic7190_allo_assessment
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in `.env.local` with your real values:

```env
# Supabase — Transaction pooler (port 6543) for runtime
DATABASE_URL="postgresql://postgres.[project-ref]:[pw]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true"

# Supabase — Direct connection (port 5432) for migrations
DIRECT_URL="postgresql://postgres.[project-ref]:[pw]@aws-0-[region].pooler.supabase.com:5432/postgres"

# Upstash Redis (for idempotency keys)
UPSTASH_REDIS_REST_URL="https://your-redis.upstash.io"
UPSTASH_REDIS_REST_TOKEN="your-redis-token"

RESERVATION_EXPIRY_MINUTES=10
MAX_RESERVATION_QUANTITY=10
CRON_SECRET="your-secret"
```

> **Supabase connection strings** are found in your project dashboard under **Settings → Database → Connection string**. Use the "Transaction" pooler for `DATABASE_URL` and the "Direct" string for `DIRECT_URL`.

### 3. Run migrations

```bash
npx prisma migrate dev --name init
```

### 4. Seed the database

```bash
npm run db:seed
```

This creates 3 warehouses and 5 products with realistic stock levels.

### 5. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## How the Expiry Mechanism Works

### In Production (Vercel)

`vercel.json` defines a cron job that runs **every minute**:

```json
{
  "crons": [{ "path": "/api/cron/release-expired", "schedule": "* * * * *" }]
}
```

Vercel invokes this endpoint with an `Authorization: Bearer <CRON_SECRET>` header automatically. The handler:
1. Finds all `PENDING` reservations where `expiresAt < now()`
2. Atomically decrements `reservedUnits` in `StockLevel` for each
3. Sets their status to `RELEASED`

**Maximum delay**: up to 1 minute (cron granularity on Vercel free tier).

### Lazy Cleanup Safety Net

Even without the cron, the system stays correct:
- `GET /api/products` excludes expired holds when computing `availableUnits`
- `POST /api/reservations/:id/confirm` detects expiry, releases the hold, and returns 410
- The checkout page's countdown reaches 00:00 and shows an "Expired" state

So expired reservations **never cause incorrect availability** to be shown, even if the cron is delayed.

---

## Concurrency Guarantee

The critical path is `POST /api/reservations`. Two concurrent requests for the last unit must yield exactly one 201 and one 409.

**Implementation:**

```typescript
await prisma.$transaction(
  async (tx) => {
    // Row-level lock — second concurrent request BLOCKS here until first commits
    const rows = await tx.$queryRaw`
      SELECT id, total_units, reserved_units
      FROM "StockLevel"
      WHERE product_id = ${productId} AND warehouse_id = ${warehouseId}
      FOR UPDATE
    `;

    const available = rows[0].total_units - rows[0].reserved_units;
    if (available < quantity) throw insufficientStock(); // → 409

    await tx.$executeRaw`UPDATE "StockLevel" SET reserved_units = reserved_units + ${quantity} ...`;
    await tx.reservation.create({ ... });
  },
  { isolationLevel: "Serializable" }
);
```

`SELECT ... FOR UPDATE` acquires a row-level exclusive lock. The second concurrent transaction blocks at this line until the first commits. After the first commits, the second re-reads the updated `reserved_units` and correctly returns 409 if stock is exhausted.

**Why not a Redis distributed lock?** Both requests hit the same Postgres instance, so the DB row lock is the correct primitive — it's simpler, has no TTL management, and is guaranteed consistent with the data it's protecting.

---

## Idempotency (Bonus)

`POST /api/reservations` and `POST /api/reservations/:id/confirm` support the `Idempotency-Key` header.

**Implementation:**
1. On request, check Upstash Redis for key `idempotency:<key>`
2. If found: return the cached `{ statusCode, body }` without executing the operation
3. If not found: execute the operation, then store the result with a 24-hour TTL

**Why Redis (not Postgres) for idempotency?** Idempotency keys are ephemeral (24h TTL), high-read, and don't need transactional consistency with the reservation data — Redis is the right tool here. Compare: the reservation transaction uses Postgres row locks for consistency; idempotency uses Redis for speed.

**Graceful degradation:** If Redis is unavailable, the middleware logs a warning and allows the request to proceed without idempotency protection. The app remains functional.

---

## Trade-offs & Things I'd Do Differently

### With more time

- **Auth layer**: Reservations are currently anonymous. In production, each reservation would be tied to a `userId` so users can only confirm/release their own.
- **Payment integration**: The "Confirm" button simulates payment success. A real integration would call Stripe/Razorpay and confirm on webhook, not on button click.
- **Batch expiry**: For thousands of concurrent reservations, the cron would need to be batched (e.g. `LIMIT 100`) to avoid long-running transactions.
- **WebSockets / SSE**: Instead of polling every 30s, use Server-Sent Events to push stock changes to clients in real time.
- **E2E tests**: I'd add a Playwright test that fires two simultaneous reservation requests and asserts exactly one 409.

### Deliberate decisions

- **No auth**: Keeps the scope focused on the concurrency and expiry mechanics, which are the actual brief.
- **Serializable isolation**: Stronger than necessary for this specific lock pattern (READ COMMITTED + FOR UPDATE would suffice), but makes the guarantee explicit and correct under all edge cases including phantom reads.
- **Upstash Redis over self-hosted**: Vercel's serverless model means persistent connections are expensive. Upstash's HTTP REST client works perfectly with short-lived function invocations.

---

## API Reference

| Method | Path | Status Codes |
|--------|------|-------------|
| `GET` | `/api/products` | 200 |
| `GET` | `/api/warehouses` | 200 |
| `POST` | `/api/reservations` | 201, 400, 404, 409 |
| `GET` | `/api/reservations/:id` | 200, 404 |
| `POST` | `/api/reservations/:id/confirm` | 200, 404, 410, 422 |
| `POST` | `/api/reservations/:id/release` | 200, 404, 422 |
| `GET` | `/api/cron/release-expired` | 200, 401 |

**Idempotency-Key header**: Supported on `POST /api/reservations` and `POST /api/reservations/:id/confirm`.

---

## Stack

| Concern | Choice |
|---------|--------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| ORM | Prisma 6 |
| Database | Supabase (hosted PostgreSQL) |
| Cache | Upstash Redis |
| Validation | Zod 4 |
| UI | Tailwind CSS v4 + shadcn/ui |
| Deployment | Vercel |
